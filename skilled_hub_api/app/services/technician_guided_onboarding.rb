# frozen_string_literal: true

# Feature flag + gate for the technician guided onboarding wizard.
# Disabled by default; enable via PlatformSetting key technician_guided_onboarding.
class TechnicianGuidedOnboarding
  SETTING_KEY = "technician_guided_onboarding"
  DEFAULTS = {
    "enabled" => false,
    "assessment_reminder_days" => 3
  }.freeze

  class << self
    def settings
      raw = PlatformSetting.find_by(key: SETTING_KEY)&.value_json
      merged = DEFAULTS.merge(raw.is_a?(Hash) ? raw.stringify_keys : {})
      merged["enabled"] = ActiveModel::Type::Boolean.new.cast(merged["enabled"])
      merged["assessment_reminder_days"] = merged["assessment_reminder_days"].to_i
      merged["assessment_reminder_days"] = 3 if merged["assessment_reminder_days"] <= 0
      merged
    end

    def enabled?
      settings["enabled"] == true
    end

    def update_settings!(attrs)
      cleaned = settings.merge(attrs.stringify_keys)
      cleaned["enabled"] = ActiveModel::Type::Boolean.new.cast(cleaned["enabled"])
      cleaned["assessment_reminder_days"] = cleaned["assessment_reminder_days"].to_i
      cleaned["assessment_reminder_days"] = 3 if cleaned["assessment_reminder_days"] <= 0
      record = PlatformSetting.find_or_initialize_by(key: SETTING_KEY)
      record.value_json = cleaned
      record.save!
      cleaned
    end

    # Cheap server-side check used to lock job access until a technician finishes setup.
    # Mirrors TechnicianOnboardingProgress#compute_required? without building the full payload.
    # Fails open on unexpected errors so a bug here can never lock technicians out.
    def blocks_job_access?(user)
      return false unless enabled?
      return false unless user&.technician?
      return false unless user.technician_profile

      # Read-only on purpose: no row yet means onboarding has not been completed, and avoiding a
      # create here keeps parallel first-load requests from racing (and failing open).
      record = TechnicianOnboarding.find_by(user_id: user.id)
      return true if record.nil?
      return true if record.required_by_admin_at.present?

      !record.completed?
    rescue StandardError => e
      Rails.logger.warn("TechnicianGuidedOnboarding.blocks_job_access? user=#{user&.id}: #{e.class} #{e.message}")
      false
    end

    def required_for?(user)
      return false unless enabled?
      return false unless user&.technician?
      return false if user.admin? || user.company?

      state = TechnicianOnboardingProgress.for(user)
      state[:required] == true
    end
  end
end
