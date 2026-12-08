# frozen_string_literal: true

require "test_helper"

class JobWorkScheduleTest < ActiveSupport::TestCase
  def build_company
    user = User.create!(
      email: "company-work-sched-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :company
    )
    profile = CompanyProfile.create!(user: user, membership_level: "premium", membership_fee_waived: true)
    user.update_column(:company_profile_id, profile.id)
    profile
  end

  def build_job(attrs = {})
    Job.new({
      company_profile: build_company,
      title: "Work schedule job",
      description: "desc",
      status: :open,
      hourly_rate_cents: 5000,
      hours_per_day: 8,
      days: 10,
      scheduled_start_at: 1.day.from_now,
      scheduled_end_at: 14.days.from_now,
      weekend_work_policy: :prohibited,
      saturday_work_policy: :unavailable,
      sunday_work_policy: :unavailable
    }.merge(attrs))
  end

  test "four_ten schedule derives 10 paid hours and 40 weekly hours" do
    job = build_job(
      schedule_type: "four_ten",
      standard_work_days: [1, 2, 3, 4],
      daily_start_time: "07:00",
      daily_end_time: "17:30",
      unpaid_break_minutes: 30,
      days: 8
    )
    assert job.valid?, job.errors.full_messages.join(", ")
    assert_equal 10, job.hours_per_day
    assert_equal BigDecimal("40.0"), job.scheduled_hours_per_week
    assert_equal BigDecimal("80"), job.two_week_funding_hours
    assert_equal 400_000, job.job_amount_cents # 50/hr * 10h * 8 days
  end

  test "custom schedule persists selected days and calculated weekly hours" do
    job = build_job(
      schedule_type: "custom",
      standard_work_days: [2, 3, 4],
      daily_start_time: "08:00",
      daily_end_time: "16:00",
      unpaid_break_minutes: 0,
      days: 6
    )
    assert job.valid?, job.errors.full_messages.join(", ")
    assert_equal 8, job.hours_per_day
    assert_equal BigDecimal("24.0"), job.scheduled_hours_per_week
    assert_equal({ "2" => { "start_time" => "08:00", "end_time" => "16:00" },
                   "3" => { "start_time" => "08:00", "end_time" => "16:00" },
                   "4" => { "start_time" => "08:00", "end_time" => "16:00" } }, job.standard_day_shifts)
  end

  test "legacy jobs without schedule_type remain valid and do not invent a badge" do
    job = build_job(schedule_type: nil, daily_start_time: nil, daily_end_time: nil, unpaid_break_minutes: nil)
    assert job.valid?, job.errors.full_messages.join(", ")
    display = job.work_schedule_display
    assert_equal false, display[:confirmed]
    assert_nil display[:badge]
  end

  test "rejects unpaid break that eliminates paid hours" do
    job = build_job(
      schedule_type: "custom",
      daily_start_time: "08:00",
      daily_end_time: "09:00",
      unpaid_break_minutes: 90
    )
    assert_not job.valid?
    assert_includes job.errors.full_messages.join(" "), "positive paid time"
  end

  test "rejects invalid schedule type" do
    job = build_job(schedule_type: "not_a_real_schedule")
    assert_not job.valid?
    assert_includes job.errors.attribute_names, :schedule_type
  end

  test "changing schedule on unfunded job updates estimate without inventing accrued obligations" do
    job = build_job(
      schedule_type: "five_eight",
      standard_work_days: [1, 2, 3, 4, 5],
      daily_start_time: "08:00",
      daily_end_time: "17:00",
      unpaid_break_minutes: 60,
      days: 5,
      funding_status: :unfunded
    )
    assert job.save!, job.errors.full_messages.join(", ")
    original_amount = job.job_amount_cents
    assert_equal 200_000, original_amount # 50/hr * 8h * 5 days

    job.assign_attributes(
      schedule_type: "four_ten",
      standard_work_days: [1, 2, 3, 4],
      daily_start_time: "07:00",
      daily_end_time: "17:30",
      unpaid_break_minutes: 30,
      days: 8
    )
    assert job.save!, job.errors.full_messages.join(", ")
    assert_equal 10, job.hours_per_day
    assert_equal BigDecimal("40.0"), job.scheduled_hours_per_week
    assert_equal 400_000, job.job_amount_cents # 50/hr * 10h * 8 days
    refute_equal original_amount, job.job_amount_cents
    assert_equal 0, job.job_payment_transactions.count
  end
end
