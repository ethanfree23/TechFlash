# frozen_string_literal: true

require "test_helper"

module Schedule
  class WorkScheduleTest < ActiveSupport::TestCase
    test "four_ten preset is 40 hours per week and 80 for two weeks" do
      preset = WorkSchedule.preset_for("four_ten")
      assert_equal [1, 2, 3, 4], preset[:work_days]
      assert_equal 10, preset[:paid_hours_per_day]

      weekly = WorkSchedule.scheduled_hours_per_week(10, [1, 2, 3, 4])
      assert_equal BigDecimal("40"), weekly
      assert_equal BigDecimal("80"), WorkSchedule.two_week_funding_hours(10, [1, 2, 3, 4])
    end

    test "five_eight preset defaults monday through friday at 40 hours" do
      weekly = WorkSchedule.scheduled_hours_per_week(8, [1, 2, 3, 4, 5])
      assert_equal BigDecimal("40"), weekly
      assert_equal BigDecimal("80"), WorkSchedule.two_week_funding_hours(8, [1, 2, 3, 4, 5])
    end

    test "paid hours subtract unpaid break from wall clock" do
      paid = WorkSchedule.paid_hours_per_day(
        start_time: "07:00",
        end_time: "17:30",
        unpaid_break_minutes: 30
      )
      assert_equal BigDecimal("10"), paid
    end

    test "invalid time windows yield nil paid hours" do
      paid = WorkSchedule.paid_hours_per_day(
        start_time: "09:00",
        end_time: "09:30",
        unpaid_break_minutes: 60
      )
      assert_nil paid
    end

    test "compact summary includes days hours and break" do
      job = Job.new(
        schedule_type: "four_ten",
        standard_work_days: [1, 2, 3, 4],
        daily_start_time: "07:00",
        daily_end_time: "17:30",
        unpaid_break_minutes: 30,
        hours_per_day: 10,
        scheduled_hours_per_week: 40
      )
      summary = WorkSchedule.compact_summary(job)
      assert_includes summary, "Monday–Thursday"
      assert_includes summary, "7:00 AM–5:30 PM"
      assert_includes summary, "30-minute unpaid lunch"
      assert_includes summary, "40 hours/week"
    end

    test "JobMoney weekly helpers match schedule math" do
      assert_equal BigDecimal("40"), JobMoney.scheduled_hours_per_week(10, [1, 2, 3, 4])
      assert_equal BigDecimal("80"), JobMoney.two_week_funding_hours(10, [1, 2, 3, 4])
    end
  end
end
