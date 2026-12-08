class JobSerializer < ActiveModel::Serializer
  attributes :id, :title, :description, :required_documents, :required_certifications, :location, :status, :effective_status, :company_profile_id, :created_at, :updated_at, :timeline,
             :share_token,
             :scheduled_start_at, :scheduled_end_at, :finished_at, :price_cents, :hourly_rate_cents, :hours_per_day, :days,
             :job_amount_cents, :company_charge_cents, :tech_payout_cents,
             :pay_basis, :agreed_hourly_rate_cents, :estimated_hours, :agreed_labor_cents,
             :funding_status, :posted_under_funding_waiver, :settlement_status, :financial_revision,
             :address, :city, :state, :zip_code, :country, :latitude, :longitude,
             :skill_class, :trade_type, :minimum_years_experience, :notes, :go_live_at, :start_mode,
             :require_background_check, :require_identity_verification, :minimum_verified_references,
             :rolling_start_rule_type, :rolling_start_exact_start_at, :rolling_start_days_after_acceptance,
             :rolling_start_weekday, :rolling_start_weekday_time,
             :weekend_work_policy, :standard_work_days, :saturday_work_policy, :sunday_work_policy,
             :saturday_multiplier, :sunday_multiplier, :weekend_requires_company_approval, :weekend_requires_technician_acceptance,
             :premium_combination_rule, :overtime_enabled, :daily_overtime_threshold_hours, :weekly_overtime_threshold_hours,
             :overtime_multiplier, :hard_deadline_at, :job_timezone, :standard_day_shifts, :weekend_day_shifts,
             :schedule_type, :daily_start_time, :daily_end_time, :unpaid_break_minutes, :scheduled_hours_per_week,
             :work_schedule_display, :two_week_funding_hours,
             :potential_full_time, :potential_full_time_details, :potential_full_time_disclaimer,
             :schedule_flexibility, :technicians_needed,
             :primary_contact_user_id, :additional_contact_user_ids,
             :schedule_and_pay_summary,
             :timeline_events, :pending_counter_offer,
             :terminated_at, :ended_early

  belongs_to :company_profile
  has_many :job_applications

  attribute :payment_summary, if: :participant_on_job?
  attribute :certification_match, if: :cert_match_requested?
  attribute :termination, if: :participant_on_job?
  attribute :schedule_availability, if: :schedule_availability_visible?

  def ended_early
    object.has_attribute?(:terminated_at) && object.terminated_at.present?
  end

  def terminated_at
    object.has_attribute?(:terminated_at) ? object[:terminated_at] : nil
  end

  def potential_full_time
    return false unless object.has_attribute?(:potential_full_time)

    object.potential_full_time
  end

  def schedule_flexibility
    return nil unless object.has_attribute?(:schedule_flexibility)

    object.schedule_flexibility
  end

  def termination
    return nil unless object.class.reflect_on_association(:job_termination)
    return nil unless JobTermination.table_exists?

    record = object.job_termination
    return nil if record.blank?

    JobTerminationSerializer.new(record).as_json
  rescue StandardError
    nil
  end

  def potential_full_time_details
    object.potential_full_time_details_hash
  end

  # Always sent alongside the designation so no client can present it as a firm job offer.
  def potential_full_time_disclaimer
    potential_full_time ? Job::POTENTIAL_FULL_TIME_DISCLAIMER : nil
  end

  # Capacity is one accepted claim today; exposed so clients read it from the API rather
  # than hard-coding the assumption.
  def technicians_needed
    object.claim_capacity
  end

  def primary_contact_user_id
    return nil unless object.has_attribute?(:primary_contact_user_id)

    object.primary_contact_user_id
  end

  def additional_contact_user_ids
    return [] unless object.has_attribute?(:additional_contact_user_ids)

    object.additional_contact_user_ids_list
  end

  # available / schedule_conflict / unavailable for the viewing technician, with the
  # alternate schedules TechFlash can offer.
  def schedule_availability
    Schedule::JobAvailabilityClassifier.payload(
      job: object,
      technician_profile: scope.technician_profile
    )
  rescue StandardError
    {
      classification: "available",
      reason: nil,
      requested_start_at: object.scheduled_start_at,
      requested_end_at: object.scheduled_end_at,
      requested_days: object.days,
      conflicting_job_ids: [],
      conflicting_dates: [],
      committed_through_at: nil,
      schedule_flexibility: object.has_attribute?(:schedule_flexibility) ? object.schedule_flexibility : nil,
      options: []
    }
  end

  # Only meaningful for jobs the technician could still claim.
  def schedule_availability_visible?
    return false unless scope&.technician?
    return false if scope.technician_profile.blank?

    object.open?
  end

  def timeline_events
    ev = []
    ev << { key: 'posted', label: 'Posted', at: object.created_at&.iso8601 }
    app = object.job_applications.find_by(status: :accepted)
    ev << { key: 'claimed', label: 'Claimed', at: app&.created_at&.iso8601 } if app

    pay = object.payments.min_by(&:created_at)
    if pay&.held_at
      ev << { key: 'payment_secured', label: 'Payment secured (escrow)', at: pay.held_at.iso8601 }
    end

    if object.terminated_at
      ev << { key: 'ended_early', label: 'Assignment ended early', at: object.terminated_at.iso8601 }
    elsif object.finished_at
      ev << { key: 'completed', label: 'Marked complete', at: object.finished_at.iso8601 }
    end

    released = object.payments.find { |p| p.status == 'released' }
    if released&.released_at
      ev << { key: 'payout', label: 'Payout released to technician', at: released.released_at.iso8601 }
    end

    ev.compact
  end

  def payment_summary
    ledger = object.financial_ledger
    processing_txns = object.job_payment_transactions.status_processing.to_a
    latest_collection = object.job_payment_transactions.company_collections.order(:id).last
    {
      state: object.funding_status,
      settlement_status: object.settlement_status,
      pay_basis: object.pay_basis,
      labor_cents: ledger.labor_cents,
      collected_cents: ledger.collected_cents,
      refunded_cents: ledger.refunded_cents,
      net_funded_cents: ledger.net_funded_cents,
      company_required_cents: ledger.company_required_cents,
      amount_due_cents: ledger.amount_due_cents,
      technician_net_payout_cents: ledger.technician_net_payout_cents,
      transferred_cents: ledger.transferred_cents,
      fully_funded: ledger.fully_funded,
      tech_payout_cents: object.tech_payout_cents,
      company_charge_cents: object.company_charge_cents,
      company_commission_percent: ledger.company_commission_percent,
      technician_commission_percent: ledger.technician_commission_percent,
      ach_processing: processing_txns.any?(&:ach?),
      processing_amount_cents: processing_txns.sum(&:amount_cents),
      latest_payment_method_type: latest_collection&.payment_method_type,
      latest_payment_method_display: latest_collection&.payment_method_display,
      latest_payment_status: latest_collection&.status,
      post_publish_funding_enabled: PostPublishFundingAccess.enabled?
    }
  rescue JobLedger::MissingCommissionSnapshotError
    {
      state: object.try(:funding_status),
      settlement_status: object.try(:settlement_status),
      snapshot_missing: true,
      post_publish_funding_enabled: PostPublishFundingAccess.enabled?
    }
  rescue StandardError
    {
      state: object.try(:funding_status),
      snapshot_missing: true,
      post_publish_funding_enabled: PostPublishFundingAccess.enabled?
    }
  end

  def certification_match
    CertificateMatchingService.score_for_job_and_technician(object, scope.technician_profile)
  end

  def cert_match_requested?
    instance_options[:include_certification_match] && scope&.technician? && scope.technician_profile.present?
  end

  def participant_on_job?
    u = scope
    return false unless u
    return true if u.admin?
    return true if u.company? && object.company_profile&.user_id == u.id

    if u.technician?
      app = object.job_applications.find_by(status: :accepted)
      app&.technician_profile&.user_id == u.id
    else
      false
    end
  end

  def pending_counter_offer
    offer = object.job_counter_offers.where(status: [:pending_company, :pending_technician]).order(created_at: :desc).first
    return nil unless offer

    JobCounterOfferSerializer.new(offer, scope: scope).as_json
  rescue StandardError
    nil
  end

  def schedule_type
    return nil unless object.has_attribute?(:schedule_type)

    object.schedule_type
  end

  def daily_start_time
    return nil unless object.has_attribute?(:daily_start_time)

    object.daily_start_time
  end

  def daily_end_time
    return nil unless object.has_attribute?(:daily_end_time)

    object.daily_end_time
  end

  def unpaid_break_minutes
    return nil unless object.has_attribute?(:unpaid_break_minutes)

    object.unpaid_break_minutes
  end

  def scheduled_hours_per_week
    return nil unless object.has_attribute?(:scheduled_hours_per_week)

    object.scheduled_hours_per_week
  end

  def work_schedule_display
    object.work_schedule_display
  end

  def two_week_funding_hours
    return nil unless object.has_attribute?(:hours_per_day)

    object.two_week_funding_hours
  end

  def schedule_and_pay_summary
    compact = Schedule::WorkSchedule.compact_summary(object) if object.has_attribute?(:schedule_type)
    badge = Schedule::WorkSchedule.badge_for(object.schedule_type) if object.has_attribute?(:schedule_type)
    short = Schedule::WorkSchedule.short_label_for(object.schedule_type) if object.has_attribute?(:schedule_type)

    schedule_lead =
      if badge.present? && badge != "Custom"
        "Work schedule: #{badge} (#{short}). #{compact}."
      elsif compact.present?
        "#{compact}."
      else
        "Work is expected on #{weekday_labels(object.standard_work_days)}."
      end

    weekend_line =
      case object.weekend_work_policy
      when "prohibited"
        "No work will take place Saturday or Sunday. If unfinished on Friday, work resumes on the next scheduled workday."
      when "optional"
        "Weekend work may be offered if needed and requires acceptance before weekend hours can be submitted."
      else
        "Weekend work is required based on configured Saturday/Sunday availability."
      end

    overtime_line =
      if object.overtime_enabled?
        rule = object.premium_combination_rule&.humanize&.downcase || "highest applicable"
        "Overtime is enabled at #{object.overtime_multiplier || 1.5}x. When overtime and weekend premium overlap, TechFlash applies the #{rule} rule."
      else
        "Overtime is not enabled for this job."
      end

    "#{schedule_lead} #{weekend_line} #{overtime_line}"
  end

  def address
    return object.address if participant_on_job?
    return object.address if scope&.admin?

    nil
  end

  def zip_code
    return object.zip_code if participant_on_job?
    return object.zip_code if scope&.admin?

    nil
  end

  def latitude
    return object.latitude if participant_on_job? || scope&.admin?

    blurred_coordinates[0]
  end

  def longitude
    return object.longitude if participant_on_job? || scope&.admin?

    blurred_coordinates[1]
  end

  def blurred_coordinates
    @blurred_coordinates ||= MapPrivacyService.blurred_coordinates(
      latitude: object.latitude,
      longitude: object.longitude,
      seed_key: "#{object.share_token}:#{object.id}"
    )
  end

  def weekday_labels(days)
    labels = {
      1 => "Monday",
      2 => "Tuesday",
      3 => "Wednesday",
      4 => "Thursday",
      5 => "Friday",
      6 => "Saturday",
      7 => "Sunday"
    }
    Array(days).map { |d| labels[d.to_i] }.compact.join(", ")
  end
end
