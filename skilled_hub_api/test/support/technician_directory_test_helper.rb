# frozen_string_literal: true

# Builds the data TechnicianOnboardingReadiness needs to report a technician as
# complete and an active activation status, which the company technician directory requires.
module TechnicianDirectoryTestHelper
  MINI_PNG = Base64.decode64(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII="
  ).b

  def make_directory_ready!(user)
    profile = user.technician_profile
    user.update!(first_name: user.first_name.presence || "Tess", last_name: user.last_name.presence || "Tech",
                 phone: user.phone.presence || "713-555-0111")
    profile.update!(
      phone: profile.phone.presence || "713-555-0111",
      city: profile.city.presence || "Houston",
      background_verified: true,
      stripe_account_id: "acct_#{SecureRandom.hex(6)}",
      stripe_payouts_enabled: true
    )
    profile.avatar.attach(io: StringIO.new(MINI_PNG), filename: "avatar.png", content_type: "image/png")

    document = Document.create!(
      uploadable: profile, doc_type: "license", issuer: "State License Board", document_number: "LIC-#{SecureRandom.hex(3)}"
    )
    document.file.attach(io: StringIO.new(MINI_PNG), filename: "license.png", content_type: "image/png")

    3.times do |index|
      VerificationReference.create!(
        technician_user: user, full_name: "Reference #{index}", email: "ref#{index}-#{SecureRandom.hex(4)}@example.com"
      )
    end
    TechnicianActivation.ensure_for!(user).update!(status: "available")
    user
  end
end
