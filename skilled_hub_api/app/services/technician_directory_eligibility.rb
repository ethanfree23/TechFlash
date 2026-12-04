# frozen_string_literal: true

# Decides which technicians a company may discover in the technician directory.
#
# A technician is listed only when they are:
#   A) fully verified / onboarded (TechnicianOnboardingReadiness is complete) and
#      active (admin activation status is ready, available or placed), and
#   B) in a trade the company works in (any of the technician's trades matches any of the
#      company's service trades).
class TechnicianDirectoryEligibility
  ACTIVE_ACTIVATION_STATUSES = %w[ready available placed].freeze

  def self.active_user_ids
    TechnicianActivation.where(status: ACTIVE_ACTIVATION_STATUSES).select(:user_id)
  end

  def self.company_trade_labels(company_profile)
    TradeCatalog.matchable_labels_for(company_profile&.effective_service_trades)
  end

  def self.trade_match?(technician_profile, company_labels)
    technician_trades = technician_profile.effective_trade_qualifications.map { |qual| qual[:trade_type] }
    (TradeCatalog.matchable_labels_for(technician_trades) & company_labels).any?
  end

  # Returns the subset of `profiles` (TechnicianProfile records) a company with the given
  # profile may see. Verification readiness is only computed for trade matches.
  def self.visible_profile_ids(profiles, company_profile:)
    company_labels = company_trade_labels(company_profile)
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
