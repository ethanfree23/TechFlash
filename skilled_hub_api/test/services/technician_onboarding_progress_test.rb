# frozen_string_literal: true

require "test_helper"

class TechnicianOnboardingProgressTest < ActiveSupport::TestCase
  setup do
    TechnicianGuidedOnboarding.update_settings!(enabled: true)
    @user = User.create!(
      email: "tech-onboard-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :technician,
      first_name: "Alex",
      last_name: "Tech",
      phone: "5551112222",
      password_set_by: "user"
    )
    @profile = TechnicianProfile.create!(
      user: @user,
      trade_type: "HVAC Technician",
      skill_class: "journeyman",
      experience_years: 5,
      city: "Austin",
      state: "TX",
      zip_code: "78701",
      phone: "5551112222",
      membership_level: "basic"
    )
    attach_avatar!(@profile)
    # Creating the profile already provisions a default preference (rate 0, radius 200).
    @user.reload.job_alert_preference.update!(min_hourly_rate_cents: 3500, max_distance_miles: 40)
  end

  def attach_avatar!(profile)
    profile.avatar.attach(
      io: StringIO.new("\x89PNG\r\n\x1a\nfake"),
      filename: "avatar.png",
      content_type: "image/png"
    )
  end

  teardown do
    TechnicianGuidedOnboarding.update_settings!(enabled: false)
  end

  test "feature flag off means onboarding not required" do
    TechnicianGuidedOnboarding.update_settings!(enabled: false)
    progress = TechnicianOnboardingProgress.for(@user)
    assert_equal false, progress[:required]
    assert_equal false, progress[:feature_enabled]
  end

  test "incomplete technician is required when flag enabled" do
    progress = TechnicianOnboardingProgress.for(@user)
    assert progress[:feature_enabled]
    assert progress[:required]
    assert_equal "not_started", progress[:status]
  end

  test "company and admin are never required" do
    company = User.create!(
      email: "co-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :company,
      first_name: "Co",
      last_name: "Mpany"
    )
    assert_equal false, TechnicianOnboardingProgress.for(company)[:required]
  end

  test "notifications and membership require section review marks" do
    progress = TechnicianOnboardingProgress.for(@user)
    refute progress.dig(:sections, :notifications, :technician_complete)
    refute progress.dig(:sections, :membership, :technician_complete)

    record = TechnicianOnboarding.ensure_for!(@user)
    record.mark_progress!(section: "notifications", completed_section: "notifications")
    record.mark_progress!(section: "membership", completed_section: "membership")
    record.mark_progress!(section: "billing", completed_section: "billing")

    3.times do |i|
      VerificationReference.create!(
        technician_user: @user,
        full_name: "Ref #{i}",
        email: "ref#{i}-#{SecureRandom.hex(3)}@example.com",
        relationship: "Supervisor",
        status: :requested
      )
    end

    progress = TechnicianOnboardingProgress.for(@user.reload)
    assert progress.dig(:sections, :profile, :technician_complete)
    assert progress.dig(:sections, :notifications, :technician_complete)
    assert progress.dig(:sections, :membership, :technician_complete)
    assert progress.dig(:sections, :billing, :technician_complete)
  end

  test "completion is idempotent and unlocks access" do
    record = TechnicianOnboarding.ensure_for!(@user)
    %w[profile verification notifications billing membership].each do |section|
      record.mark_progress!(section: section, completed_section: section)
    end
    3.times do |i|
      VerificationReference.create!(
        technician_user: @user,
        full_name: "Ref #{i}",
        email: "refb#{i}-#{SecureRandom.hex(3)}@example.com",
        relationship: "Supervisor",
        status: :requested
      )
    end
    @profile.update!(background_verified: true)

    first = TechnicianOnboardingCompleter.call(user: @user)
    assert first.ok, first.error.to_s
    assert_equal false, first.already_complete

    second = TechnicianOnboardingCompleter.call(user: @user)
    assert second.ok
    assert second.already_complete

    progress = TechnicianOnboardingProgress.for(@user.reload)
    assert_equal false, progress[:required]
    assert_equal "completed", progress[:status]
  end

  test "admin require onboarding does not wipe profile data" do
    record = TechnicianOnboarding.ensure_for!(@user)
    record.mark_completed!
    admin = User.create!(
      email: "admin-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :admin,
      first_name: "Ada",
      last_name: "Min",
      phone: "5550001111"
    )
    record.require_again!(admin: admin)
    @user.reload
    assert_equal "Alex", @user.first_name
    assert_equal "HVAC Technician", @user.technician_profile.trade_type
    assert_equal "in_progress", record.reload.status
    assert record.required_by_admin_at.present?
    assert TechnicianOnboardingProgress.for(@user)[:required]
  end

  test "grandfathering dry run returns counts" do
    result = TechnicianOnboardingGrandfathering.dry_run(limit_samples: 5)
    assert result.total_technicians >= 1
    assert result.would_require + result.would_grandfather >= 1
  end

  test "unverified technician must finish profile before completing onboarding" do
    @profile.update!(trade_type: nil)
    @user.reload

    progress = TechnicianOnboardingProgress.for(@user)
    refute progress.dig(:sections, :profile, :technician_complete)
    assert progress.dig(:sections, :profile, :must_finish_profile)
    assert progress[:profile_must_finish]
    assert_equal false, progress[:background_verified]
    refute progress[:can_complete]

    result = TechnicianOnboardingCompleter.call(user: @user)
    refute result.ok
    assert_includes result.error, "Profile must be finished"
    assert_includes result.onboarding[:incomplete_sections], :profile
  end

  test "verified technician with complete profile is not blocked by profile gate" do
    @profile.update!(background_verified: true)
    @user.reload

    progress = TechnicianOnboardingProgress.for(@user)
    assert progress.dig(:sections, :profile, :technician_complete)
    refute progress.dig(:sections, :profile, :must_finish_profile)
    refute progress[:profile_must_finish]
    assert progress[:background_verified]
  end

  test "unverified technician is never grandfathered" do
    decision = TechnicianOnboardingGrandfathering.new.decision_for(@user)
    assert_equal :require, decision[:action]
    assert_equal "not_background_verified_require_profile", decision[:reason]

    result = TechnicianOnboardingGrandfathering.dry_run(limit_samples: 5)
    sample = result.samples[:require].find { |row| row[:user_id] == @user.id }
    assert sample, "expected unverified tech in require samples"
    assert_equal "not_background_verified_require_profile", sample[:reason]
  end

  test "profile requires avatar, minimum hourly rate and travel radius but not availability" do
    @profile.avatar.purge
    @user.job_alert_preference.destroy
    @profile.update!(availability: nil)
    @user.reload

    missing = TechnicianOnboardingProgress.for(@user).dig(:sections, :profile, :missing)
    assert_includes missing, "avatar"
    assert_includes missing, "min_hourly_rate"
    assert_includes missing, "max_distance_miles"
    refute_includes missing, "availability"
  end

  test "profile is complete without availability when avatar and preferences are set" do
    @profile.update!(availability: nil)
    progress = TechnicianOnboardingProgress.for(@user.reload)
    assert progress.dig(:sections, :profile, :technician_complete)
    assert_empty progress.dig(:sections, :profile, :missing)
  end

  test "zero minimum hourly rate does not satisfy the profile requirement" do
    @user.job_alert_preference.update!(min_hourly_rate_cents: 0)
    missing = TechnicianOnboardingProgress.for(@user.reload).dig(:sections, :profile, :missing)
    assert_includes missing, "min_hourly_rate"
  end

  test "background check action needs acknowledgements and submitted intake, not a Checkr start" do
    section = TechnicianOnboardingProgress.for(@user).dig(:sections, :verification)
    assert_includes section[:missing], "background_check"
    assert_equal false, section.dig(:background, :intake_submitted)

    BackgroundCheckIntake.create!(
      user: @user, first_name: "Alex", no_middle_name: true, last_name: "Tech",
      email: @user.email, phone: "5551112222", zip_code: "78701",
      ssn: "123-45-6789", submitted_at: Time.current
    )
    section = TechnicianOnboardingProgress.for(@user.reload).dig(:sections, :verification)
    assert_includes section[:missing], "background_check", "intake without acknowledgements is not enough"

    BackgroundCheckAcknowledgement::TYPES.each do |type|
      BackgroundCheckAcknowledgementService.upsert!(user: @user, acknowledgement_type: type, accepted: true, actor_user: @user)
    end
    section = TechnicianOnboardingProgress.for(@user.reload).dig(:sections, :verification)
    refute_includes section[:missing], "background_check"
    assert_equal true, section.dig(:background, :intake_submitted)
    assert_equal true, section[:external_pending]
  end
end
