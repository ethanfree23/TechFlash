class User < ApplicationRecord
  PASSWORD_RESET_EXPIRY = 72.hours
  EMAIL_NOTIFICATION_CATEGORIES = %w[messages job_lifecycle reviews membership_updates].freeze

  has_secure_password
  attr_accessor :password_set_actor

  validates :email, presence: true, uniqueness: { case_sensitive: false }
  validates :phone, presence: true, if: :admin?, on: :update
  validates :ghl_contact_id, uniqueness: true, allow_nil: true, allow_blank: true
  before_validation :normalize_stored_phone
  before_save :stamp_password_metadata, if: :will_save_change_to_password_digest?

  enum role: { technician: 0, company: 1, admin: 2 }

  # Temporary password when an admin provisions an account (has_secure_password min length 6).
  def self.initial_password_from_email(email)
    e = email.to_s.strip
    raise ArgumentError, 'email required' if e.blank?

    e.length >= 6 ? e : "#{e}!TF26"
  end

  def generate_password_reset_token!
    self.password_reset_token = SecureRandom.urlsafe_base64(32)
    self.password_reset_sent_at = Time.current
    save!(validate: false)
  end

  def clear_password_reset_token!
    update_columns(password_reset_token: nil, password_reset_sent_at: nil, updated_at: Time.current)
  end

  def password_reset_token_active?
    password_reset_token.present? &&
      password_reset_sent_at.present? &&
      password_reset_sent_at > PASSWORD_RESET_EXPIRY.ago
  end

  has_one :technician_profile, dependent: :destroy
  has_one :technician_onboarding, dependent: :destroy
  has_one :technician_activation, dependent: :destroy
  has_many :technician_interactions, dependent: :destroy
  has_many :technician_follow_ups, dependent: :destroy
  has_one :company_profile, foreign_key: :user_id, inverse_of: :user, dependent: :destroy
  has_one :verification_profile, dependent: :destroy
  has_many :background_checks, dependent: :destroy
  has_one :background_check_intake, dependent: :destroy
  has_many :verification_badges, dependent: :destroy
  has_many :verification_references_as_technician, class_name: "VerificationReference", foreign_key: :technician_user_id, dependent: :destroy
  has_many :verification_reference_reviews, class_name: "VerificationReference", foreign_key: :reviewed_by_user_id, dependent: :nullify
  has_many :verification_audit_logs, dependent: :destroy
  has_many :verification_audit_actions, class_name: "VerificationAuditLog", foreign_key: :actor_user_id, dependent: :destroy
  belongs_to :shared_company_profile, class_name: "CompanyProfile", foreign_key: :company_profile_id, optional: true, inverse_of: :company_users

  has_many :messages, foreign_key: :sender_id, dependent: :destroy
  has_many :ratings_given, class_name: 'Rating', foreign_key: :reviewer_id, dependent: :destroy
  has_many :ratings_received, class_name: 'Rating', foreign_key: :reviewee_id, dependent: :destroy
  has_many :feedback_submissions, dependent: :destroy
  has_many :crm_leads, foreign_key: :linked_user_id, dependent: :nullify, inverse_of: :linked_user
  has_many :user_login_events, dependent: :delete_all
  has_many :email_delivery_logs, dependent: :delete_all
  has_many :job_issue_reports, dependent: :destroy
  has_one :job_alert_preference, dependent: :destroy
  has_many :app_notifications, dependent: :destroy
  has_many :sms_delivery_logs, dependent: :destroy
  has_many :ai_sms_sessions, dependent: :destroy
  has_many :ghl_webhook_events, dependent: :nullify
  has_many :password_setup_challenges, dependent: :delete_all
  has_many :sent_referrals, class_name: "ReferralSubmission", foreign_key: :referrer_user_id, dependent: :destroy, inverse_of: :referrer_user
  has_many :received_referrals, class_name: "ReferralSubmission", foreign_key: :referred_user_id, dependent: :nullify, inverse_of: :referred_user

  # Accounts provisioned by the system with an unusable password, which the owner claims via
  # /create-password: GHL-onboarded technicians, and companies created by the GHL company
  # onboarding webhook. Companies from any other path (self-signup, admin) never qualify.
  def first_time_password_setup_eligible?
    return false unless password_set_by == "system"

    technician? || ghl_onboarded_company?
  end

  def ghl_onboarded_company?
    company? && ghl_onboarded_at.present?
  end

  def password_already_established?
    password_digest.present? && password_set_by != "system"
  end

  def masked_email
    raw = email.to_s.strip
    local, domain = raw.split("@", 2)
    return raw if local.blank? || domain.blank?

    if local.length <= 1
      "#{local}***@#{domain}"
    else
      "#{local[0]}***#{local[-1]}@#{domain}"
    end
  end

  def company_profile
    shared_company_profile || super
  end

  def email_notifications_enabled?
    self[:email_notifications_enabled] != false
  end

  def email_notification_preferences_hash
    raw = self[:email_notification_preferences]
    parsed =
      case raw
      when Hash
        raw
      else
        JSON.parse(raw.to_s)
      end
    normalized = default_email_notification_preferences.merge(parsed.stringify_keys)
    normalized.transform_values { |v| ActiveModel::Type::Boolean.new.cast(v) }
  rescue JSON::ParserError
    default_email_notification_preferences
  end

  def email_notification_enabled_for?(category)
    key = category.to_s
    return true unless EMAIL_NOTIFICATION_CATEGORIES.include?(key)

    email_notification_preferences_hash[key] != false
  end

  # This preference is reserved for future saved-search/new-job digest sends.
  def job_alert_notifications_enabled?
    self[:job_alert_notifications_enabled] != false
  end

  def ui_preferences_hash
    raw = self[:ui_preferences]
    h =
      case raw
      when Hash
        raw
      when nil
        {}
      else
        JSON.parse(raw.to_s)
      end
    h.is_a?(Hash) ? h.deep_stringify_keys : {}
  rescue JSON::ParserError
    {}
  end

  def blocked_user_ids
    Array(ui_preferences_hash["blocked_user_ids"]).map(&:to_i).uniq
  end

  def blocked_user?(other_user_id)
    blocked_user_ids.include?(other_user_id.to_i)
  end

  def update_blocked_user_ids!(ids)
    cleaned = Array(ids).map(&:to_i).reject(&:zero?).uniq
    merged = ui_preferences_hash.deep_merge("blocked_user_ids" => cleaned)
    update_columns(ui_preferences: merged, updated_at: Time.current)
  end

  private

  def default_email_notification_preferences
    {
      "messages" => true,
      "job_lifecycle" => true,
      "reviews" => true,
      "membership_updates" => true
    }
  end

  def stamp_password_metadata
    actor = password_set_actor.to_s.presence
    actor = "user" unless %w[admin user system].include?(actor)
    self.password_set_by = actor
    self.password_set_at = Time.current
  end

  def normalize_stored_phone
    self.ghl_contact_id = ghl_contact_id.to_s.strip.presence if has_attribute?(:ghl_contact_id)
    self.phone_normalized = GhlPhoneNormalizer.normalize(phone)
  end
end
