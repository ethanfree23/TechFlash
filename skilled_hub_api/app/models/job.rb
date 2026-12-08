class Job < ApplicationRecord
  include ContentSafetyValidations
  include JobEffectiveStatus

  has_secure_token :share_token

  enum :status, { open: 0, reserved: 1, accepted: 2, completed: 3, filled: 4, finished: 5, pending_funding: 6, draft: 7 }
  enum :pay_basis, { actual_hours_worked: 0, guaranteed_job_pay: 1 }
  # funding_status=funded means verified collections cover company_required
  # (JobLedger.fully_funded), OR the vacuous unpriced case where
  # company_required_cents == 0 (!priced?) and no cash is owed.
  # Admin posting exemptions must NOT use :funded — stamp :unfunded and set
  # posted_under_funding_waiver. Priced jobs with unpaid required funding
  # cannot claim the zero-funding exception.
  enum :funding_status, { unfunded: 0, funded: 1, adjustment_required: 2, funding_failed: 3 }, prefix: :funding
  enum :settlement_status, { unsettled: 0, settling: 1, settled: 2, settlement_blocked: 3 }, prefix: :settlement
  enum :start_mode, { hard_start: 0, rolling_start: 1 }
  enum :rolling_start_rule_type, {
    none: 0,
    exact_datetime: 1,
    days_after_acceptance: 2,
    following_weekday: 3
  }, scopes: false
  enum :weekend_work_policy, {
    prohibited: 0,
    optional: 1,
    required: 2
  }, scopes: false
  enum :saturday_work_policy, {
    unavailable: 0,
    normal_rate: 1,
    premium_rate: 2
  }, scopes: false, prefix: :saturday
  enum :sunday_work_policy, {
    unavailable: 0,
    normal_rate: 1,
    premium_rate: 2
  }, scopes: false, prefix: :sunday
  enum :premium_combination_rule, {
    highest_applicable: 0,
    stacked: 1
  }, scopes: false
  # How much room a technician has to propose a different schedule.
  #   flexible_start - may start later while completing the full requested duration
  #   hard_end       - must finish by the end date; may work only the remaining days
  # Derived from hard_deadline_at for jobs created before this setting existed.
  enum :schedule_flexibility, {
    flexible_start: 0,
    hard_end: 1
  }, scopes: false, prefix: :schedule

  # Skilled-trades schedule pattern. Nil means legacy/unset — do not infer 5/8.
  SCHEDULE_TYPES = Schedule::WorkSchedule::PRESETS.keys.freeze

  # Admin schedule edits on funded jobs may recalculate paid hours from daily times.
  # Accrued cash is reconciled afterward via JobFundingAdjustmentService.
  attr_accessor :allow_funded_schedule_update

  # Not a guarantee of employment. See POTENTIAL_FULL_TIME_DISCLAIMER.
  POTENTIAL_FULL_TIME_DISCLAIMER =
    "This position may lead to a permanent role with the company. Permanent employment is not guaranteed."

  belongs_to :company_profile
  belongs_to :primary_contact_user, class_name: "User", optional: true
  belongs_to :company_membership_tier_config, class_name: "MembershipTierConfig", optional: true
  belongs_to :technician_membership_tier_config, class_name: "MembershipTierConfig", optional: true

  before_validation :normalize_additional_contact_user_ids
  validate :contact_users_belong_to_company

  has_many :job_applications, dependent: :destroy
  has_many :payments, dependent: :destroy
  has_many :job_payment_transactions, dependent: :destroy
  has_many :job_financial_revisions, dependent: :destroy
  has_many :job_counter_offers, dependent: :destroy
  has_many :weekend_work_requests, dependent: :destroy
  has_many :time_entries, dependent: :destroy
  has_many :job_term_change_audits, dependent: :destroy
  has_one :job_termination, dependent: :destroy
  # No dependent: :destroy — financial rows must survive; before_destroy aborts
  # and the FK also blocks cascade when risk events exist.
  has_many :payment_risk_events, inverse_of: :job

  # Blocks hard-delete / company-profile cascade when financial evidence exists so
  # dependent: :destroy on payments/JPTs/revisions cannot erase ledger history.
  # prepend: true so this runs before association dependent: :destroy callbacks.
  before_destroy :abort_destroy_if_financially_significant!, prepend: true

  # Total job amount (before platform fees): hourly_rate * hours_per_day * days
  # Falls back to price_cents for legacy jobs
  def job_amount_cents
    JobMoney.labor_cents(
      hourly_rate_cents: hourly_rate_cents,
      hours_per_day: hours_per_day,
      days: days,
      fallback_cents: price_cents || 0
    )
  end

  def company_commission_percent
    return company_commission_percent_snapshot.to_d unless company_commission_percent_snapshot.nil?

    MembershipPolicy.company_commission_percent(company_profile)
  end

  def technician_commission_percent
    return technician_commission_percent_snapshot.to_d unless technician_commission_percent_snapshot.nil?

    accepted_app = job_applications.find_by(status: :accepted)
    MembershipPolicy.technician_commission_percent(accepted_app&.technician_profile)
  end

  def company_charge_cents
    JobMoney.company_charge_cents(job_amount_cents, company_commission_percent)
  end

  def tech_payout_cents
    JobMoney.technician_payout_cents(job_amount_cents, technician_commission_percent)
  end

  def financial_ledger
    JobLedger.for(self)
  end

  def transfer_group
    "TECHFLASH_JOB_#{id}"
  end

  def priced?
    job_amount_cents.positive?
  end

  # LIVE company admin flag — governs NEW posting eligibility / card requirements only.
  # Do not use this for claim, adjustment, or historical exemption of already-posted jobs.
  def job_funding_waived?
    !!company_profile&.job_funding_waived?
  end

  # Persisted per-job marker set at publish when the company held a posting exemption.
  def posted_under_funding_waiver?
    has_attribute?(:posted_under_funding_waiver) && !!self[:posted_under_funding_waiver]
  end

  # Succeeded inbound company collections for this job (cash evidence).
  def succeeded_company_collected_cents
    job_payment_transactions.company_collections.status_succeeded.sum(:amount_cents).to_i
  end

  # Diagnostic only: priced job stamped :funded with zero succeeded collections.
  # This is NOT admin-authorization evidence. Do not use it to invent a posting
  # exemption or skip financial adjustments — ambiguous rows need admin review.
  # Unpriced vacuous :funded (!priced?, required=0) is excluded by priced?.
  def legacy_funded_without_collections?
    funding_funded? && priced? && succeeded_company_collected_cents.zero?
  end

  # Historical posting exemption for an already-posted job.
  # ONLY the persisted admin marker authorizes exemption. Inconsistent
  # funded-without-cash stamps must not auto-stamp posted_under_funding_waiver
  # or waive adjustments.
  def historically_funding_exempt?
    posted_under_funding_waiver?
  end

  # Claim / visibility eligibility for paywalled jobs. Distinct from payout authorization
  # (PaymentService / JobLedger). Does NOT authorize Stripe transfers.
  # Never consults live company.job_funding_waived.
  # funding_funded? preserves claim/visibility for legacy mislabeled rows without
  # inventing waiver authorization (adjustment still requires the marker).
  # Waiver still allows claim WITHOUT cash — work-start uses funding_allows_work?.
  def funding_allows_claim?
    funding_funded? || posted_under_funding_waiver? || !priced?
  end

  # Work-start / time-entry-create / schedule-activation gate.
  # Priced jobs require verified collected funds (JobLedger.fully_funded with cash).
  # ACH processing, open disputes/returns, and stale funding_status labels are NOT funded.
  # Unpriced / zero-required jobs need no cash. Does NOT authorize Stripe transfers.
  def funding_allows_work?
    return true unless priced?

    if job_payment_transactions.company_collections.status_processing.exists?
      return false
    end
    if job_payment_transactions.company_collections.status_succeeded.any?(&:disputed?)
      return false
    end

    ledger = JobLedger.for(self)
    ledger.fully_funded && ledger.net_funded_cents.positive?
  rescue JobLedger::MissingCommissionSnapshotError
    false
  end

  def work_funding_blocked_message
    return nil if funding_allows_work?

    "This job cannot start or record work until the company funds the outstanding balance. ACH processing does not count as funded."
  end

  # Shared hard-delete guard for controller destroy and association cascades.
  def financial_undeletable_reason
    if job_payment_transactions.exists?
      return "This job has payment activity and cannot be deleted. Unpublish/refund first if eligible."
    end
    if payments.exists?
      return "This job has payment records and cannot be deleted."
    end
    if job_financial_revisions.exists?
      return "This job has financial revision history and cannot be deleted."
    end
    if payment_risk_events.exists?
      return "This job has payment risk records and cannot be deleted."
    end
    begin
      if JobLedger.for(self).net_funded_cents.positive?
        return "This job is funded. Unpublish it to refund the company before removing it."
      end
    rescue JobLedger::MissingCommissionSnapshotError
      # ignore — other checks already cover financial rows
    end
    nil
  end

  def abort_destroy_if_financially_significant!
    reason = financial_undeletable_reason
    return if reason.blank?

    errors.add(:base, reason)
    throw :abort
  end

  def funded_terms_locked?
    # Exempt-posted jobs keep the same pay-term lock they had when mislabeled as funded.
    funding_funded? || posted_under_funding_waiver? || funding_adjustment_required?
  end

  # How many accepted claims this job can hold. Single-technician today; centralised so
  # capacity checks have one definition.
  def claim_capacity
    1
  end

  def accepted_claim_count
    job_applications.accepted.count
  end

  def capacity_remaining
    [claim_capacity - accepted_claim_count, 0].max
  end

  def capacity_available?
    capacity_remaining.positive?
  end

  # ISO weekday (1=Mon .. 7=Sun) the job is actually worked on.
  def working_weekday?(cwday)
    Array(standard_work_days).map(&:to_i).include?(cwday.to_i)
  end

  def work_schedule_display
    return nil unless has_attribute?(:schedule_type)

    Schedule::WorkSchedule.display_payload(self)
  end

  def two_week_funding_hours
    JobMoney.two_week_funding_hours(hours_per_day, standard_work_days)
  end

  # The date/time the work must be finished by, when the company declared a hard end.
  def hard_end_boundary_at
    return nil unless has_attribute?(:schedule_flexibility) && schedule_hard_end?

    hard_deadline_at || scheduled_end_at
  end

  def potential_full_time_details_hash
    return {} unless has_attribute?(:potential_full_time_details)

    raw = potential_full_time_details
    return {} if raw.blank?
    return raw.to_h if raw.respond_to?(:to_h) && !raw.is_a?(String)

    JSON.parse(raw.to_s)
  rescue JSON::ParserError, TypeError
    {}
  end

  # Company people who should hear about this job: primary first, then additional.
  # Falls back to the company profile owner when no contacts were chosen.
  def company_contact_users
    return [company_profile&.user].compact unless has_attribute?(:primary_contact_user_id)

    allowed = company_profile&.login_users || []
    allowed_by_id = allowed.index_by(&:id)
    ordered_ids = []
    ordered_ids << primary_contact_user_id if primary_contact_user_id.present?
    Array(additional_contact_user_ids).each { |id| ordered_ids << id.to_i }
    users = ordered_ids.uniq.filter_map { |id| allowed_by_id[id] }
    users.presence || [company_profile&.user].compact
  end

  def additional_contact_user_ids_list
    return [] unless has_attribute?(:additional_contact_user_ids)

    Array(additional_contact_user_ids).map { |id| id.to_i }.select(&:positive?).uniq
  end

  before_validation :normalize_job_display_fields
  before_validation :normalize_schedule_fields
  before_validation :normalize_trade_type
  before_validation :fill_city_state_from_zip

  before_save :sync_price_cents
  before_save :sync_location_from_address
  before_save :geocode_address

  validates :minimum_years_experience, numericality: { only_integer: true, greater_than_or_equal_to: 0, allow_nil: true }
  validates :minimum_verified_references, numericality: { only_integer: true, greater_than_or_equal_to: 0 }
  validates :overtime_multiplier, numericality: { greater_than_or_equal_to: 1.0, less_than_or_equal_to: 3.0 }, allow_nil: true
  validates :saturday_multiplier, numericality: { greater_than_or_equal_to: 1.0, less_than_or_equal_to: 3.0 }, allow_nil: true
  validates :sunday_multiplier, numericality: { greater_than_or_equal_to: 1.0, less_than_or_equal_to: 3.0 }, allow_nil: true
  validates :unpaid_break_minutes, numericality: { only_integer: true, greater_than_or_equal_to: 0, less_than_or_equal_to: 240 }, allow_nil: true
  validates :schedule_type, inclusion: { in: SCHEDULE_TYPES }, allow_nil: true
  validates_safe_text :title, :description, :notes, :skill_class, max_length: 4_000
  has_many :conversations, dependent: :destroy
  has_many :ratings, dependent: :destroy
  has_many :job_issue_reports, dependent: :destroy
  validate :validate_schedule_rules
  validate :validate_trade_type
  validate :validate_skill_class
  validate :validate_rolling_start_rule
  validate :validate_weekend_policy_rules
  validate :validate_overtime_fields
  validate :validate_shift_time_windows
  validate :validate_daily_work_schedule_times

  # In-progress jobs whose scheduled end has passed and which are therefore due for
  # auto-completion. Auto-completion itself is an explicit, locked, settling lifecycle
  # transition — see Jobs::AutoCompleteExpiredService. Never mutate lifecycle state from
  # a read request.
  def self.due_for_auto_completion(now: Time.current)
    rel = where(status: [:reserved, :filled])
      .where('scheduled_end_at IS NOT NULL AND scheduled_end_at <= ?', now)
    rel = rel.where(terminated_at: nil) if column_names.include?("terminated_at")
    rel
  end

  def self.publicly_visible
    where.not(status: [:pending_funding, :draft])
  end

  # Unpublished company-owned posting. Hidden from technicians; no funding yet.
  def draft_posting?
    draft?
  end

  scope :potential_full_time_only, -> {
    column_names.include?("potential_full_time") ? where(potential_full_time: true) : none
  }

  private

  def normalize_additional_contact_user_ids
    return unless has_attribute?(:additional_contact_user_ids)

    ids = Array(additional_contact_user_ids).map { |id| id.to_i }.select(&:positive?).uniq
    primary_id = primary_contact_user_id.to_i
    ids.reject! { |id| id == primary_id } if primary_id.positive?
    self.additional_contact_user_ids = ids
  end

  def contact_users_belong_to_company
    return if company_profile.blank?
    return unless has_attribute?(:primary_contact_user_id)

    allowed = company_profile.login_user_ids
    if primary_contact_user_id.present? && !allowed.include?(primary_contact_user_id.to_i)
      errors.add(:primary_contact_user_id, "must be a login on this company account")
    end
    unknown = additional_contact_user_ids_list - allowed
    return if unknown.empty?

    errors.add(:additional_contact_user_ids, "must be logins on this company account")
  end

  def normalize_job_display_fields
    normalized_class = TechnicianClassCatalog.normalized_label(skill_class)
    self.skill_class = normalized_class.presence || skill_class.to_s.strip.presence
    self.notes = notes.to_s.strip.presence
    if minimum_years_experience.to_s.strip.blank?
      self.minimum_years_experience = nil
    elsif minimum_years_experience.is_a?(String)
      self.minimum_years_experience = minimum_years_experience.to_i
    end
  end

  def normalize_trade_type
    normalized = TradeCatalog.normalized_label(trade_type)
    self.trade_type = normalized if normalized.present?
  end

  def normalize_schedule_fields
    self.standard_work_days = normalize_weekday_list(standard_work_days.presence || [1, 2, 3, 4, 5])
    self.standard_day_shifts = normalize_shift_map(standard_day_shifts)
    self.weekend_day_shifts = normalize_shift_map(weekend_day_shifts)
    self.job_timezone = job_timezone.to_s.strip.presence || "UTC"
    self.daily_overtime_threshold_hours = daily_overtime_threshold_hours.presence&.to_d
    self.weekly_overtime_threshold_hours = weekly_overtime_threshold_hours.presence&.to_d
    self.overtime_multiplier = overtime_multiplier.presence&.to_d
    self.saturday_multiplier = saturday_multiplier.presence&.to_d
    self.sunday_multiplier = sunday_multiplier.presence&.to_d
    self.potential_full_time_details = {} unless potential_full_time_details.is_a?(Hash)
    normalize_work_schedule_pattern_fields
  end

  def normalize_work_schedule_pattern_fields
    return unless has_attribute?(:schedule_type)

    self.schedule_type = schedule_type.to_s.strip.presence
    self.daily_start_time = normalize_hhmm(daily_start_time)
    self.daily_end_time = normalize_hhmm(daily_end_time)
    if unpaid_break_minutes.present?
      self.unpaid_break_minutes = unpaid_break_minutes.to_i
    end

    # When wall-clock times are provided, derive paid hours/day so funding uses
    # scheduled paid hours rather than an assumed 8-hour day. Funded jobs keep
    # paid hours frozen unless an admin explicitly allows a schedule update
    # (followed by funding reconciliation).
    can_recalc_paid_hours = !funded_terms_locked? || allow_funded_schedule_update
    if can_recalc_paid_hours
      paid = Schedule::WorkSchedule.paid_hours_per_day(
        start_time: daily_start_time,
        end_time: daily_end_time,
        unpaid_break_minutes: unpaid_break_minutes
      )
      if paid.present?
        rounded = paid.round(0, BigDecimal::ROUND_HALF_UP).to_i
        self.hours_per_day = [[rounded, 1].max, 24].min
      end
    end

    sync_standard_day_shifts_from_daily_times! if can_recalc_paid_hours
    weekly = Schedule::WorkSchedule.scheduled_hours_per_week(hours_per_day, standard_work_days)
    self.scheduled_hours_per_week = weekly if has_attribute?(:scheduled_hours_per_week)
  end

  def normalize_hhmm(value)
    raw = value.to_s.strip
    return nil if raw.blank?

    match = raw.match(Schedule::WorkSchedule::TIME_FORMAT)
    return nil unless match

    format("%02d:%02d", match[1].to_i, match[2].to_i)
  end

  def sync_standard_day_shifts_from_daily_times!
    return if daily_start_time.blank? || daily_end_time.blank?

    shift = { "start_time" => daily_start_time, "end_time" => daily_end_time }
    next_map = (standard_day_shifts || {}).dup
    Array(standard_work_days).each do |day|
      next_map[day.to_s] = shift
    end
    self.standard_day_shifts = normalize_shift_map(next_map)
  end

  def sync_price_cents
    return unless hourly_rate_cents.present? && hours_per_day.present? && days.present?
    self.price_cents = (hourly_rate_cents * hours_per_day * days).to_i
  end

  def fill_city_state_from_zip
    filled_city, filled_state = UsZipLookup.fill(city: city, state: state, zip_code: zip_code)
    self.city = filled_city if city.blank? && filled_city.present?
    self.state = filled_state if state.blank? && filled_state.present?
  end

  def sync_location_from_address
    return unless city.present? || state.present?
    parts = [city, state].compact.reject(&:blank?)
    self.location = parts.join(', ') if parts.any?
  end

  def geocode_address
    return unless address.present? || city.present?
    coords_valid = CoordinateValidator.valid?(latitude, longitude, country: country)
    return unless !coords_valid || new_record? || address_changed? || city_changed? || state_changed? || zip_code_changed? || country_changed?
    coords = GeocodingService.geocode(
      address: address,
      city: city,
      state: state,
      zip_code: zip_code,
      country: country
    )
    pair = coords && CoordinateValidator.pair(coords[0], coords[1], country: country)
    if pair&.valid?
      self.latitude = pair.latitude
      self.longitude = pair.longitude
    elsif !coords_valid
      self.latitude = nil
      self.longitude = nil
    end
  rescue StandardError => e
    Rails.logger.warn("Job geocoding failed: #{e.message}")
  end

  def normalize_weekday_list(raw_days)
    list = Array(raw_days).map { |d| d.to_i }.select { |d| d.between?(1, 7) }.uniq.sort
    list.presence || [1, 2, 3, 4, 5]
  end

  def normalize_shift_map(raw_map)
    (raw_map || {}).to_h.each_with_object({}) do |(day_key, shift), acc|
      day = day_key.to_i
      next unless day.between?(1, 7)
      next unless shift.is_a?(Hash)

      start_at = shift["start_time"].to_s
      end_at = shift["end_time"].to_s
      next unless start_at.match?(/\A\d{2}:\d{2}\z/) && end_at.match?(/\A\d{2}:\d{2}\z/)

      acc[day.to_s] = { "start_time" => start_at, "end_time" => end_at }
    end
  end

  def validate_schedule_rules
    return if standard_work_days.blank?

    invalid = standard_work_days.reject { |d| d.to_i.between?(1, 7) }
    errors.add(:standard_work_days, "must use weekdays Monday through Sunday.") if invalid.any?
  end

  def validate_trade_type
    return if trade_type.blank?
    return if TradeCatalog.valid_label?(trade_type)

    errors.add(:trade_type, "must be selected from the approved trade list.")
  end

  def validate_skill_class
    return if skill_class.blank?
    return if new_record?
    return unless will_save_change_to_skill_class?
    return if TechnicianClassCatalog.valid_label?(skill_class)

    errors.add(:skill_class, "must be Apprentice, Journeyman, or Master.")
  end

  def validate_rolling_start_rule
    return unless rolling_start?
    return if rolling_start_rule_type.present? && rolling_start_rule_type != "none"

    errors.add(:rolling_start_rule_type, "must be configured by the company for rolling start jobs.")
  end

  def validate_weekend_policy_rules
    if prohibited?
      if standard_work_days.include?(6) || standard_work_days.include?(7)
        errors.add(:standard_work_days, "cannot include Saturday or Sunday when weekend work is not allowed.")
      end
      if !saturday_unavailable? || !sunday_unavailable?
        errors.add(:base, "Saturday and Sunday must be unavailable when weekend work is prohibited.")
      end
    end

    if required? && saturday_unavailable? && sunday_unavailable?
      errors.add(:base, "Choose Saturday, Sunday, or both when weekend work is required.")
    end

    if optional? && saturday_unavailable? && sunday_unavailable?
      errors.add(:base, "Choose at least one weekend day that may be offered.")
    end

    if saturday_premium_rate? && saturday_multiplier.blank?
      errors.add(:saturday_multiplier, "is required when Saturday premium pay is selected.")
    end
    if sunday_premium_rate? && sunday_multiplier.blank?
      errors.add(:sunday_multiplier, "is required when Sunday premium pay is selected.")
    end
  end

  def validate_overtime_fields
    if overtime_enabled
      if daily_overtime_threshold_hours.blank? && weekly_overtime_threshold_hours.blank?
        errors.add(:base, "Set a daily or weekly overtime threshold when overtime is enabled.")
      end
      if overtime_multiplier.blank?
        errors.add(:overtime_multiplier, "is required when overtime is enabled.")
      end
    end
  end

  def validate_shift_time_windows
    merged = standard_day_shifts.merge(weekend_day_shifts)
    merged.each_value do |shift|
      start_at = shift["start_time"]
      end_at = shift["end_time"]
      next if start_at.blank? || end_at.blank?
      next if end_at > start_at

      errors.add(:base, "Shift end time must be after shift start time.")
      break
    end
  end

  def validate_daily_work_schedule_times
    return unless has_attribute?(:daily_start_time)

    if daily_start_time.present? && Schedule::WorkSchedule.parse_minutes(daily_start_time).nil?
      errors.add(:daily_start_time, "must be a valid time (HH:MM).")
    end
    if daily_end_time.present? && Schedule::WorkSchedule.parse_minutes(daily_end_time).nil?
      errors.add(:daily_end_time, "must be a valid time (HH:MM).")
    end

    return if daily_start_time.blank? || daily_end_time.blank?

    paid = Schedule::WorkSchedule.paid_hours_per_day(
      start_time: daily_start_time,
      end_time: daily_end_time,
      unpaid_break_minutes: unpaid_break_minutes
    )
    return if paid.present?

    errors.add(:base, "Daily working hours must leave positive paid time after the unpaid break.")
  end
end
