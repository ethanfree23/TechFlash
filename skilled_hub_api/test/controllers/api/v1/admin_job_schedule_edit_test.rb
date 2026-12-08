# frozen_string_literal: true

require "test_helper"

module Api
  module V1
    class AdminJobScheduleEditTest < ActionDispatch::IntegrationTest
      include AuthTestHelper

      def setup
        @admin = User.create!(
          email: "admin-sched-#{SecureRandom.hex(4)}@example.com",
          password: "password123",
          password_confirmation: "password123",
          role: :admin
        )
        @company_user = User.create!(
          email: "company-sched-#{SecureRandom.hex(4)}@example.com",
          password: "password123",
          password_confirmation: "password123",
          role: :company
        )
        @company = CompanyProfile.create!(
          user: @company_user,
          membership_level: "premium",
          membership_fee_waived: true,
          job_funding_waived: true
        )
        @company_user.update_column(:company_profile_id, @company.id)
      end

      def create_funded_job(**attrs)
        Job.create!({
          company_profile: @company,
          title: "Funded schedule job",
          description: "desc",
          status: :open,
          skill_class: "Journeyman",
          hourly_rate_cents: 5000,
          hours_per_day: 8,
          days: 10,
          pay_basis: :actual_hours_worked,
          funding_status: :funded,
          agreed_hourly_rate_cents: 5000,
          estimated_hours: 80,
          agreed_labor_cents: 400_000,
          company_commission_percent_snapshot: 10,
          financial_revision: 1,
          schedule_type: "five_eight",
          standard_work_days: [1, 2, 3, 4, 5],
          daily_start_time: "08:00",
          daily_end_time: "17:00",
          unpaid_break_minutes: 60,
          scheduled_hours_per_week: 40,
          weekend_work_policy: :prohibited,
          saturday_work_policy: :unavailable,
          sunday_work_policy: :unavailable,
          scheduled_start_at: 1.day.from_now,
          scheduled_end_at: 14.days.from_now,
          posted_under_funding_waiver: true
        }.merge(attrs))
      end

      test "company cannot change work schedule on funded job" do
        job = create_funded_job
        patch "/api/v1/jobs/#{job.id}",
              params: {
                schedule_type: "four_ten",
                standard_work_days: [1, 2, 3, 4],
                daily_start_time: "07:00",
                daily_end_time: "17:30",
                unpaid_break_minutes: 30
              },
              headers: auth_header_for(@company_user),
              as: :json

        assert_response :unprocessable_entity
        assert_match(/Funded job pay terms/i, response.parsed_body["error"].to_s)
        job.reload
        assert_equal "five_eight", job.schedule_type
        assert_equal 8, job.hours_per_day
      end

      test "admin can change funded job to four_ten and recalculate paid hours" do
        job = create_funded_job
        patch "/api/v1/jobs/#{job.id}",
              params: {
                schedule_type: "four_ten",
                standard_work_days: [1, 2, 3, 4],
                daily_start_time: "07:00",
                daily_end_time: "17:30",
                unpaid_break_minutes: 30,
                scheduled_hours_per_week: 40
              },
              headers: auth_header_for(@admin),
              as: :json

        assert_response :success, response.body
        job.reload
        assert_equal "four_ten", job.schedule_type
        assert_equal [1, 2, 3, 4], job.standard_work_days.map(&:to_i)
        assert_equal 10, job.hours_per_day
        assert_equal BigDecimal("40.0"), job.scheduled_hours_per_week
        assert_equal BigDecimal("100.0"), job.estimated_hours
        assert_equal 500_000, job.agreed_labor_cents
      end

      test "admin can set schedule metadata without changing hours when times match" do
        job = create_funded_job(hours_per_day: 10, estimated_hours: 100, agreed_labor_cents: 500_000)
        previous_revision = job.financial_revision

        patch "/api/v1/jobs/#{job.id}",
              params: {
                schedule_type: "four_ten",
                standard_work_days: [1, 2, 3, 4],
                daily_start_time: "07:00",
                daily_end_time: "17:30",
                unpaid_break_minutes: 30
              },
              headers: auth_header_for(@admin),
              as: :json

        assert_response :success, response.body
        job.reload
        assert_equal "four_ten", job.schedule_type
        assert_equal 10, job.hours_per_day
        assert_equal previous_revision, job.financial_revision
      end
    end
  end
end
