# frozen_string_literal: true

class CreateBackgroundCheckIntakes < ActiveRecord::Migration[7.1]
  def change
    create_table :background_check_intakes do |t|
      t.integer :user_id, null: false
      t.string :first_name, null: false
      t.string :middle_name
      t.boolean :no_middle_name, null: false, default: false
      t.string :last_name, null: false
      t.string :email, null: false
      t.string :phone, null: false
      t.string :zip_code, null: false
      t.text :ssn_ciphertext, null: false
      t.string :ssn_last4, null: false
      t.datetime :submitted_at, null: false
      t.string :ip_address
      t.timestamps
    end

    add_index :background_check_intakes, :user_id, unique: true
    add_foreign_key :background_check_intakes, :users
  end
end
