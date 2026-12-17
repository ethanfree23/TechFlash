# frozen_string_literal: true

# Decides which technicians a company may discover in the technician directory.
#
# A technician is listed only when they are:
#   A) fully verified / onboarded and active, and
#   B) in a trade the company works in (any technician trade matches any company trade).
#
# Verification mirrors TechnicianOnboardingReadiness' required items, but uses SQL joins
# against attachment/reference rows instead of ActiveStorage service.exists? probes so a
# directory page load cannot hang or blow the connection pool.
class TechnicianDirectoryEligibility
  ACTIVE_ACTIVATION_STATUSES = %w[ready available placed].freeze
  TRADE_LICENSE_DOC_TYPES = TechnicianVerificationInventory::TRADE_LICENSE_DOC_TYPES

  def self.apply(scope, company_profile:)
    company_labels = TradeCatalog.matchable_labels_for(company_profile&.effective_service_trades)
    return scope.none if company_labels.empty?

    scoped = active(scope)
    scoped = fully_verified(scoped)
    filter_by_company_trades(scoped, company_labels)
  end

  def self.active(scope)
    scope.where(user_id: TechnicianActivation.where(status: ACTIVE_ACTIVATION_STATUSES).select(:user_id))
  end

  def self.fully_verified(scope)
    avatar_ids = ActiveStorage::Attachment
      .where(record_type: "TechnicianProfile", name: "avatar")
      .select(:record_id)

    license_ids = Document
      .where(uploadable_type: "TechnicianProfile", doc_type: TRADE_LICENSE_DOC_TYPES)
      .where("TRIM(COALESCE(issuer, '')) <> ''")
      .where(
        "EXISTS (SELECT 1 FROM active_storage_attachments " \
        "WHERE active_storage_attachments.record_type = 'Document' " \
        "AND active_storage_attachments.record_id = documents.id " \
        "AND active_storage_attachments.name = 'file')"
      )
      .select(:uploadable_id)

    reference_user_ids = VerificationReference
      .group(:technician_user_id)
      .having("COUNT(*) >= ?", TechnicianVerificationInventory::COMPLETE_REFERENCE_COUNT)
      .select(:technician_user_id)

    scope
      .joins(:user)
      .where(background_verified: true)
      .where.not(stripe_account_id: [nil, ""])
      .where("technician_profiles.stripe_payouts_enabled = ? OR technician_profiles.stripe_details_submitted = ?", true, true)
      .where(id: avatar_ids)
      .where(id: license_ids)
      .where(user_id: reference_user_ids)
      .where.not(users: { first_name: [nil, ""] })
      .where.not(users: { last_name: [nil, ""] })
      .where(
        "(COALESCE(technician_profiles.phone, '') <> '' OR COALESCE(users.phone, '') <> '')"
      )
      .where.not(trade_type: [nil, ""])
      .where(
        "COALESCE(technician_profiles.city, '') <> '' OR COALESCE(technician_profiles.location, '') <> '' OR COALESCE(technician_profiles.zip_code, '') <> ''"
      )
  end

  def self.filter_by_company_trades(scope, company_labels)
    profiles = scope.includes(:user).to_a
    ids = profiles.select { |profile| trade_match?(profile, company_labels) }.map(&:id)
    TechnicianProfile.where(id: ids)
  end

  def self.trade_match?(technician_profile, company_labels)
    technician_trades = technician_profile.effective_trade_qualifications.map { |qual| qual[:trade_type] }
    (TradeCatalog.matchable_labels_for(technician_trades) & company_labels).any?
  end
end
