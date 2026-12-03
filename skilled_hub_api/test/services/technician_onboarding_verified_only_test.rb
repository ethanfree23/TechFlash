# frozen_string_literal: true

require "test_helper"

class TechnicianOnboardingVerifiedOnlyTest < ActiveSupport::TestCase
  def build_tech(verified:, completed_onboarding: false)
    user = User.create!(
      email: "vo-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :technician,
      first_name: "Vee",
      last_name: "Rified",
      phone: "5559990000",
      password_set_by: "user"
    )
    TechnicianProfile.create!(
      user: user,
      trade_type: "HVAC Technician",
      skill_class: "journeyman",
      availability: "Full-time",
      city: "Austin",
      zip_code: "78701",
      phone: "5559990000",
      bio: "Bio",
      membership_level: "basic",
      background_verified: verified,
      stripe_account_id: verified ? "acct_test_#{SecureRandom.hex(3)}" : nil,
      stripe_payouts_enabled: verified
    )
    if completed_onboarding
      record = TechnicianOnboarding.ensure_for!(user)
      record.mark_completed!
    end
    user.reload
  end

  test "verified established technician is grandfathered; unverified is not" do
    verified = build_tech(verified: true)
    unverified = build_tech(verified: false)

    grandfather = TechnicianOnboardingGrandfathering.new
    assert_equal :grandfather, grandfather.decision_for(verified)[:action]
    assert_equal :require, grandfather.decision_for(unverified)[:action]
  end

  test "every verified technician is grandfathered, even with a thin profile" do
    thin = build_tech(verified: true)
    thin.technician_profile.update_columns(
      stripe_account_id: nil, stripe_payouts_enabled: false, bio: nil, city: nil, zip_code: nil
    )
    thin.reload

    decision = TechnicianOnboardingGrandfathering.new.decision_for(thin)
    assert_equal :grandfather, decision[:action]
    assert_equal "background_verified", decision[:reason]

    result = TechnicianOnboardingGrandfathering.dry_run(limit_samples: 50)
    assert_equal 0, result.ambiguous
    assert result.samples[:grandfather].any? { |row| row[:user_id] == thin.id }
  end

  test "apply grandfathers only verified technicians" do
    verified = build_tech(verified: true)
    unverified = build_tech(verified: false)

    TechnicianOnboardingGrandfathering.apply_grandfathering!(dry_run: false)

    assert TechnicianOnboarding.find_by(user_id: verified.id).completed?
    assert TechnicianOnboarding.find_by(user_id: verified.id).grandfathered_at.present?
    refute TechnicianOnboarding.find_by(user_id: unverified.id)&.completed?
  end

  test "manual grandfather refuses unverified technicians" do
    unverified = build_tech(verified: false)
    assert_nil TechnicianOnboardingGrandfathering.grandfather_eligible!(unverified, reason: "manual")
    refute TechnicianOnboarding.find_by(user_id: unverified.id)&.completed?
  end

  test "manual grandfather never overrides admin re-require" do
    verified = build_tech(verified: true, completed_onboarding: true)
    admin = User.create!(
      email: "vo-admin-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :admin,
      first_name: "Ad",
      last_name: "Min",
      phone: "5550003333"
    )
    TechnicianOnboarding.ensure_for!(verified).require_again!(admin: admin)
    assert_nil TechnicianOnboardingGrandfathering.grandfather_eligible!(verified, reason: "manual")
    assert TechnicianOnboarding.find_by(user_id: verified.id).required_by_admin_at.present?
  end

  test "assessment reminders only go to verified technicians" do
    TechnicianGuidedOnboarding.update_settings!(enabled: true, assessment_reminder_days: 1)
    verified = build_tech(verified: true, completed_onboarding: true)
    unverified = build_tech(verified: false, completed_onboarding: true)
    [verified, unverified].each do |u|
      TechnicianOnboarding.find_by(user_id: u.id).update_columns(completed_at: 5.days.ago)
    end

    fake_progress = { assessments: { incomplete_count: 2, incomplete_slugs: %w[a b] } }
    result = TechnicianOnboardingProgress.stub(:for, fake_progress) do
      TechnicianOnboardingAssessmentReminders.call
    end

    assert_equal 1, result[:sent]
    assert AppNotification.where(user_id: verified.id).exists?
    refute AppNotification.where(user_id: unverified.id).exists?

    again = TechnicianOnboardingProgress.stub(:for, fake_progress) do
      TechnicianOnboardingAssessmentReminders.call
    end
    assert_equal 0, again[:sent], "reminder must be sent at most once"
  ensure
    TechnicianGuidedOnboarding.update_settings!(enabled: false, assessment_reminder_days: 3)
  end
end
