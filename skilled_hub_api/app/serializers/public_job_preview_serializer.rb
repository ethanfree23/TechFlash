# frozen_string_literal: true

# Anonymous preview for share-token URLs — excludes coordinates, street address, payments, applicants, notes.
class PublicJobPreviewSerializer < ActiveModel::Serializer
  attributes :id,
             :title,
             :description,
             :required_documents,
             :required_certifications,
             :location,
             :city,
             :state,
             :country,
             :status,
             :effective_status,
             :scheduled_start_at,
             :scheduled_end_at,
             :finished_at,
             :hourly_rate_cents,
             :hours_per_day,
             :days,
             :price_cents,
             :skill_class,
             :minimum_years_experience,
             :go_live_at,
             :start_mode,
             :rolling_start_rule_type,
             :rolling_start_exact_start_at,
             :rolling_start_days_after_acceptance,
             :rolling_start_weekday,
             :rolling_start_weekday_time,
             :schedule_type,
             :daily_start_time,
             :daily_end_time,
             :unpaid_break_minutes,
             :scheduled_hours_per_week,
             :standard_work_days,
             :work_schedule_display,
             :timeline,
             :created_at,
             :updated_at

  attribute :company_preview

  def schedule_type
    return nil unless object.has_attribute?(:schedule_type)

    object.schedule_type
  end

  def daily_start_time
    return nil unless object.has_attribute?(:daily_start_time)

    object.daily_start_time
  end

  def daily_end_time
    return nil unless object.has_attribute?(:daily_end_time)

    object.daily_end_time
  end

  def unpaid_break_minutes
    return nil unless object.has_attribute?(:unpaid_break_minutes)

    object.unpaid_break_minutes
  end

  def scheduled_hours_per_week
    return nil unless object.has_attribute?(:scheduled_hours_per_week)

    object.scheduled_hours_per_week
  end

  def standard_work_days
    object.standard_work_days
  end

  def work_schedule_display
    object.work_schedule_display
  end

  def company_preview
    cp = object.company_profile
    return nil unless cp

    { id: cp.id, company_name: cp.company_name }
  end
end
