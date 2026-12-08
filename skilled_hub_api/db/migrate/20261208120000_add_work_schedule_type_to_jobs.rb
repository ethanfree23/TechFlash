# frozen_string_literal: true

class AddWorkScheduleTypeToJobs < ActiveRecord::Migration[7.1]
  def change
    add_column :jobs, :schedule_type, :string
    add_column :jobs, :daily_start_time, :string
    add_column :jobs, :daily_end_time, :string
    add_column :jobs, :unpaid_break_minutes, :integer
    add_column :jobs, :scheduled_hours_per_week, :decimal, precision: 8, scale: 2

    add_index :jobs, :schedule_type
  end
end
