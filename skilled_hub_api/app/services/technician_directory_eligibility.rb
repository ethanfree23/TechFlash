# frozen_string_literal: true

# Decides which technicians a company may discover in the technician directory.
#
# A technician is listed only when they are:
#   A) fully verified / onboarded (TechnicianOnboardingReadiness is complete) and
#      still active (admin has not parked them as disqualified, unresponsive or nurture), and
#   B) in a trade the company works in (any of the technician's trades matches any of the
#      company's service trades).
class TechnicianDirectoryEligibility
  INACTIVE_ACTIVATION_STATUSES = %w[disqualified unresponsive nurture].freeze

  def self.inactive_user_ids
    TechnicianActivation.where(status: INACTIVE_ACTIVATION_STATUSES).select(:user_id)
  end

  def self.company_trade_labels(company_profile)
    TradeCatalog.matchable_labels_for(company_profile&.effective_service_trades)
  end

  def self.trade_match?(technician_profile, company_labels)
    return false if company_labels.blank?

    technician_trades = technician_profile.effective_trade_qualifications.map { |qual| qual[:trade_type] }
    (TradeCatalog.matchable_labels_for(technician_trades) & company_labels).any?
  end

  # Returns the subset of `profiles` (TechnicianProfile records) a company with the given
  # profile may see. Verification readiness is only computed for trade matches.
  def self.visible_profile_ids(profiles, company_profile:)
    company_labels = company_trade_labels(company_profile)
    return [] if company_labels.empty?

    matching = profiles.select { |profile| trade_match?(profile, company_labels) }
    return [] if matching.empty?

    users = User.technician
      .where(id: matching.map(&:user_id))
      .includes(technician_profile: :avatar_attachment)
      .to_a
    readiness = TechnicianOnboardingReadiness.preload_for(users)
    ready_user_ids = users.select { |user| readiness[user.id]&.dig(:complete) }.map(&:id).to_set

    matching.select { |profile| ready_user_ids.include?(profile.user_id) }.map(&:id)
  end
end
