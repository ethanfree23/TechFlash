# frozen_string_literal: true

require "test_helper"

class Api::V1::TechnicianOnboardingJobLockTest < ActionDispatch::IntegrationTest
  include AuthTestHelper

  setup do
    TechnicianGuidedOnboarding.update_settings!(enabled: true)
    @tech = User.create!(
      email: "joblock-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :technician,
      first_name: "Jo",
      last_name: "Lock",
      phone: "5557778888",
      password_set_by: "user"
    )
    @profile = TechnicianProfile.create!(
      user: @tech,
      trade_type: "Electrician",
      skill_class: "journeyman",
      availability: "Full-time",
      city: "Austin",
      zip_code: "78701",
      phone: "5557778888",
      membership_level: "basic"
    )
    @headers = auth_header_for(@tech)
  end

  teardown do
    TechnicianGuidedOnboarding.update_settings!(enabled: false)
  end

  test "incomplete technician is locked out of jobs endpoints" do
    get api_v1_jobs_url, headers: @headers
    assert_response :forbidden
    body = JSON.parse(response.body)
    assert_equal "onboarding_required", body["code"]

    get api_v1_job_applications_url, headers: @headers
    assert_response :forbidden
    assert_equal "onboarding_required", JSON.parse(response.body)["code"]

    get "/api/v1/dashboard/technician_jobs", headers: @headers
    assert_response :forbidden
  end

  test "technician with no onboarding row yet is locked, and the check does not create one" do
    TechnicianOnboarding.where(user_id: @tech.id).delete_all

    get api_v1_jobs_url, headers: @headers
    assert_response :forbidden
    assert_equal 0, TechnicianOnboarding.where(user_id: @tech.id).count
  end

  test "concurrent first-load creation of the onboarding row is race safe" do
    TechnicianOnboarding.where(user_id: @tech.id).delete_all
    first = TechnicianOnboarding.ensure_for!(@tech)
    original = TechnicianOnboarding.method(:find_or_create_by!)
    TechnicianOnboarding.define_singleton_method(:find_or_create_by!) { |*_args, &_blk| raise ActiveRecord::RecordNotUnique, "race" }
    begin
      assert_equal first.id, TechnicianOnboarding.ensure_for!(@tech).id
    ensure
      TechnicianOnboarding.define_singleton_method(:find_or_create_by!, original)
    end
  end

  test "onboarding endpoint stays reachable while locked out of jobs" do
    get api_v1_technician_onboarding_url, headers: @headers
    assert_response :success
  end

  test "completed technician can use jobs endpoints" do
    TechnicianOnboarding.ensure_for!(@tech).mark_completed!
    get api_v1_jobs_url, headers: @headers
    assert_response :success
  end

  test "admin re-require locks a completed technician again" do
    record = TechnicianOnboarding.ensure_for!(@tech)
    record.mark_completed!
    admin = User.create!(
      email: "joblock-admin-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :admin,
      first_name: "Ad",
      last_name: "Min",
      phone: "5550002222"
    )
    record.require_again!(admin: admin)
    get api_v1_jobs_url, headers: @headers
    assert_response :forbidden
  end

  test "flag off never locks jobs" do
    TechnicianGuidedOnboarding.update_settings!(enabled: false)
    get api_v1_jobs_url, headers: @headers
    assert_response :success
  end

  test "companies are never locked out of jobs" do
    company = User.create!(
      email: "joblock-co-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :company,
      first_name: "Co",
      last_name: "Mp"
    )
    get api_v1_jobs_url, headers: auth_header_for(company)
    assert_response :success
  end
end
