# frozen_string_literal: true

# Builds the DB state TechnicianDirectoryEligibility requires for a technician to
# appear in the company directory. Attachments are created as rows only (no upload
# analyze jobs) so transactional fixtures stay on one connection.
module TechnicianDirectoryTestHelper
  MINI_PNG = Base64.decode64(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII="
  ).b

  def make_directory_ready!(user)
    profile = user.technician_profile
    user.update!(
      first_name: user.first_name.presence || "Tess",
      last_name: user.last_name.presence || "Tech",
      phone: user.phone.presence || "713-555-0111"
    )
    profile.update!(
      phone: profile.phone.presence || "713-555-0111",
      city: profile.city.presence || "Houston",
      background_verified: true,
      stripe_account_id: "acct_#{SecureRandom.hex(6)}",
      stripe_payouts_enabled: true
    )

    attach_bytes!(profile, name: "avatar", filename: "avatar.png")
    document = Document.create!(
      uploadable: profile,
      doc_type: "license",
      issuer: "State License Board",
      document_number: "LIC-#{SecureRandom.hex(3)}"
    )
    attach_bytes!(document, name: "file", filename: "license.png")

    existing = VerificationReference.where(technician_user_id: user.id).count
    (TechnicianVerificationInventory::COMPLETE_REFERENCE_COUNT - existing).times do |index|
      VerificationReference.create!(
        technician_user: user,
        full_name: "Reference #{index}",
        email: "ref#{index}-#{SecureRandom.hex(4)}@example.com"
      )
    end

    TechnicianActivation.ensure_for!(user).update!(status: "available")
    user
  end

  private

  def attach_bytes!(record, name:, filename:)
    blob = ActiveStorage::Blob.create_and_upload!(
      io: StringIO.new(MINI_PNG),
      filename: filename,
      content_type: "image/png",
      identify: false
    )
    ActiveStorage::Attachment.create!(
      name: name,
      record: record,
      blob: blob
    )
  end
end
