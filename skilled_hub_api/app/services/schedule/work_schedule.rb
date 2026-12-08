# frozen_string_literal: true

module Schedule
  # Shared helpers for skilled-trades work-schedule presets (5/8, 4/10, etc.).
  #
  # Paid hours drive funding estimates via Job#hours_per_day × Job#days.
  # Wall-clock start/end and unpaid break are presentation + shift-window inputs;
  # approved time entries remain authoritative for billing and payouts.
  class WorkSchedule
    TIME_FORMAT = /\A([01]?\d|2[0-3]):([0-5]\d)\z/

    PRESETS = {
      "five_eight" => {
        badge: "5/8",
        label: "5/8 — 5 days/week, 8 hours/day (40 hours)",
        short_label: "Five 8-hour shifts",
        work_days: [1, 2, 3, 4, 5],
        paid_hours_per_day: 8,
        daily_start_time: "08:00",
        daily_end_time: "17:00",
        unpaid_break_minutes: 60
      },
      "four_ten" => {
        badge: "4/10",
        label: "4/10 — 4 days/week, 10 hours/day (40 hours)",
        short_label: "Four 10-hour shifts",
        work_days: [1, 2, 3, 4],
        paid_hours_per_day: 10,
        daily_start_time: "07:00",
        daily_end_time: "17:30",
        unpaid_break_minutes: 30
      },
      "three_twelve" => {
        badge: "3/12",
        label: "3/12 — 3 days/week, 12 hours/day (36 hours)",
        short_label: "Three 12-hour shifts",
        work_days: [1, 2, 3],
        paid_hours_per_day: 12,
        daily_start_time: "06:00",
        daily_end_time: "18:30",
        unpaid_break_minutes: 30
      },
      "four_twelve" => {
        badge: "4/12",
        label: "4/12 — 4 days/week, 12 hours/day (48 hours)",
        short_label: "Four 12-hour shifts",
        work_days: [1, 2, 3, 4],
        paid_hours_per_day: 12,
        daily_start_time: "06:00",
        daily_end_time: "18:30",
        unpaid_break_minutes: 30
      },
      "five_ten" => {
        badge: "5/10",
        label: "5/10 — 5 days/week, 10 hours/day (50 hours)",
        short_label: "Five 10-hour shifts",
        work_days: [1, 2, 3, 4, 5],
        paid_hours_per_day: 10,
        daily_start_time: "07:00",
        daily_end_time: "17:30",
        unpaid_break_minutes: 30
      },
      "six_ten" => {
        badge: "6/10",
        label: "6/10 — 6 days/week, 10 hours/day (60 hours)",
        short_label: "Six 10-hour shifts",
        work_days: [1, 2, 3, 4, 5, 6],
        paid_hours_per_day: 10,
        daily_start_time: "07:00",
        daily_end_time: "17:30",
        unpaid_break_minutes: 30
      },
      "custom" => {
        badge: "Custom",
        label: "Custom Schedule",
        short_label: "Custom schedule",
        work_days: [1, 2, 3, 4, 5],
        paid_hours_per_day: 8,
        daily_start_time: "08:00",
        daily_end_time: "17:00",
        unpaid_break_minutes: 60
      }
    }.freeze

    WEEKDAY_LABELS = {
      1 => "Monday",
      2 => "Tuesday",
      3 => "Wednesday",
      4 => "Thursday",
      5 => "Friday",
      6 => "Saturday",
      7 => "Sunday"
    }.freeze

    class << self
      def valid_type?(value)
        value.blank? || PRESETS.key?(value.to_s)
      end

      def preset_for(schedule_type)
        PRESETS[schedule_type.to_s]
      end

      def badge_for(schedule_type)
        preset_for(schedule_type)&.dig(:badge)
      end

      def short_label_for(schedule_type)
        preset_for(schedule_type)&.dig(:short_label)
      end

      def parse_minutes(value)
        return nil if value.blank?
        return nil unless value.to_s.match?(TIME_FORMAT)

        hours, minutes = value.to_s.split(":").map(&:to_i)
        (hours * 60) + minutes
      end

      def format_time_label(value)
        minutes = parse_minutes(value)
        return nil if minutes.nil?

        hours = minutes / 60
        mins = minutes % 60
        period = hours >= 12 ? "PM" : "AM"
        display_hour = hours % 12
        display_hour = 12 if display_hour.zero?
        format("%d:%02d %s", display_hour, mins, period)
      end

      def wall_clock_hours(start_time, end_time)
        start_minute = parse_minutes(start_time)
        end_minute = parse_minutes(end_time)
        return nil if start_minute.nil? || end_minute.nil?

        span = end_minute - start_minute
        span += 24 * 60 if span <= 0
        BigDecimal(span) / BigDecimal("60")
      end

      def paid_hours_per_day(start_time:, end_time:, unpaid_break_minutes:)
        wall = wall_clock_hours(start_time, end_time)
        return nil if wall.nil?

        break_hours = BigDecimal([unpaid_break_minutes.to_i, 0].max.to_s) / BigDecimal("60")
        paid = wall - break_hours
        return nil if paid <= 0

        paid
      end

      def scheduled_hours_per_week(hours_per_day, work_days)
        return nil if hours_per_day.blank?

        days = Array(work_days).map(&:to_i).select { |d| d.between?(1, 7) }.uniq
        return nil if days.empty?

        BigDecimal(hours_per_day.to_s) * BigDecimal(days.length.to_s)
      end

      # Convenience estimate for a standard two-week funding window based on the
      # weekly schedule pattern. Does not change JobFundingService charge behavior;
      # funding still uses hours_per_day × days for the posted job duration.
      def two_week_funding_hours(hours_per_day, work_days)
        weekly = scheduled_hours_per_week(hours_per_day, work_days)
        return nil if weekly.nil?

        weekly * 2
      end

      def weekday_range_label(work_days)
        days = Array(work_days).map(&:to_i).select { |d| d.between?(1, 7) }.uniq.sort
        return nil if days.empty?

        labels = days.map { |d| WEEKDAY_LABELS[d] }
        return labels.first if labels.length == 1

        consecutive = days.each_cons(2).all? { |a, b| b == a + 1 }
        return "#{labels.first}–#{labels.last}" if consecutive

        labels.join(", ")
      end

      def break_label(unpaid_break_minutes)
        minutes = unpaid_break_minutes.to_i
        return nil if minutes <= 0

        if minutes % 60 == 0
          hours = minutes / 60
          "#{hours}-hour unpaid #{hours == 1 ? 'lunch' : 'break'}"
        elsif minutes > 60
          hours = minutes / 60
          rem = minutes % 60
          "#{hours}h #{rem}m unpaid break"
        else
          "#{minutes}-minute unpaid lunch"
        end
      end

      def compact_summary(job_like)
        type = job_like.try(:schedule_type).presence
        work_days = Array(job_like.try(:standard_work_days)).presence || [1, 2, 3, 4, 5]
        start_time = job_like.try(:daily_start_time)
        end_time = job_like.try(:daily_end_time)
        break_minutes = job_like.try(:unpaid_break_minutes)
        hours_per_day = job_like.try(:hours_per_day)
        weekly = job_like.try(:scheduled_hours_per_week)
        weekly = scheduled_hours_per_week(hours_per_day, work_days) if weekly.blank?

        parts = []
        day_label = weekday_range_label(work_days)
        parts << day_label if day_label.present?

        start_label = format_time_label(start_time)
        end_label = format_time_label(end_time)
        parts << "#{start_label}–#{end_label}" if start_label && end_label

        break_text = break_label(break_minutes)
        parts << break_text if break_text.present?

        if weekly.present?
          weekly_f = BigDecimal(weekly.to_s)
          parts << "#{weekly_f.to_s('F').sub(/\.0+\z/, '')} hours/week"
        end

        return nil if parts.empty? && type.blank?

        parts.join(" | ")
      end

      def display_payload(job)
        type = job.schedule_type.presence
        preset = preset_for(type)
        work_days = Array(job.standard_work_days).map(&:to_i)
        weekly = job.scheduled_hours_per_week
        weekly = scheduled_hours_per_week(job.hours_per_day, work_days) if weekly.blank?
        two_week = two_week_funding_hours(job.hours_per_day, work_days)

        {
          schedule_type: type,
          badge: badge_for(type),
          label: preset&.dig(:label),
          short_label: short_label_for(type),
          work_days: work_days,
          work_days_label: weekday_range_label(work_days),
          daily_start_time: job.daily_start_time,
          daily_end_time: job.daily_end_time,
          hours_label: begin
            start_label = format_time_label(job.daily_start_time)
            end_label = format_time_label(job.daily_end_time)
            start_label && end_label ? "#{start_label}–#{end_label}" : nil
          end,
          unpaid_break_minutes: job.unpaid_break_minutes,
          unpaid_break_label: break_label(job.unpaid_break_minutes),
          hours_per_day: job.hours_per_day,
          scheduled_hours_per_week: weekly&.to_f,
          two_week_funding_hours: two_week&.to_f,
          compact_summary: compact_summary(job),
          confirmed: type.present?
        }
      end
    end
  end
end
