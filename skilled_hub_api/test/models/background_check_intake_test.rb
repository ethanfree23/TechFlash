# frozen_string_literal: true

require "test_helper"

class BackgroundCheckIntakeTest < ActiveSupport::TestCase
  setup do
    @user = User.create!(
      email: "intake-#{SecureRandom.hex(4)}@example.com",
      password: "password123",
      password_confirmation: "password123",
      role: :technician,
      first_name: "Alex",
      last_name: "Tech"
    )
  end

  def build_intake(overrides = {})
    BackgroundCheckIntake.new({
      user: @user,
      first_name: "Alex",
      middle_name: "Jordan",
      last_name: "Tech",
      email: "Alex@Example.com",
      phone: "(555) 111-2222",
      zip_code: "78701",
      ssn: "123-45-6789",
      submitted_at: Time.current
    }.merge(overrides))
  end

  test "valid intake normalizes fields and stores only encrypted SSN" do
    intake = build_intake
    assert intake.save, intake.errors.full_messages.to_sentence
    assert_equal "alex@example.com", intake.email
    assert_equal "6789", intake.ssn_last4
    assert_equal "***-**-6789", intake.masked_ssn
    assert_equal "123456789", intake.decrypted_ssn
    assert_not_includes intake.ssn_ciphertext, "123456789"
    raw = BackgroundCheckIntake.connection.select_value("SELECT ssn_ciphertext FROM background_check_intakes WHERE id = #{intake.id}")
    assert_not_includes raw.to_s, "123456789"
  end

  test "technician json never includes the full SSN" do
    intake = build_intake
    intake.save!
    json = intake.as_technician_json
    assert_equal "6789", json[:ssn_last4]
    assert_not_includes json.to_s, "123456789"
    assert_nil intake.as_admin_json[:ssn]
    assert_equal "123456789", intake.as_admin_json(reveal_ssn: true)[:ssn]
  end

  test "requires name, email, phone, zip and SSN" do
    intake = BackgroundCheckIntake.new(user: @user, submitted_at: Time.current)
    refute intake.valid?
    %i[first_name last_name email phone zip_code ssn middle_name].each do |attr|
      assert intake.errors[attr].any?, "expected error on #{attr}"
    end
  end

  test "middle name optional only when no_middle_name is set" do
    assert build_intake(middle_name: nil, no_middle_name: true).valid?
    refute build_intake(middle_name: nil, no_middle_name: false).valid?
    intake = build_intake(middle_name: "Q", no_middle_name: true)
    intake.valid?
    assert_nil intake.middle_name
  end

  test "rejects malformed zip, phone, email and SSN" do
    refute build_intake(zip_code: "1234").valid?
    refute build_intake(phone: "555").valid?
    refute build_intake(email: "nope").valid?
    refute build_intake(ssn: "12345").valid?
    refute build_intake(ssn: "000-12-3456").valid?
    refute build_intake(ssn: "987-65-4321").valid?
  end

  test "updating without re-sending the SSN keeps the one on file" do
    intake = build_intake
    intake.save!

    reloaded = BackgroundCheckIntake.find(intake.id)
    reloaded.ssn = ""
    reloaded.first_name = "Alexander"
    assert reloaded.save, reloaded.errors.full_messages.to_sentence
    assert_equal "123456789", reloaded.reload.decrypted_ssn
    assert_equal "6789", reloaded.ssn_last4
  end

  test "submitted_for? reflects presence of an intake" do
    refute BackgroundCheckIntake.submitted_for?(@user)
    build_intake.save!
    assert BackgroundCheckIntake.submitted_for?(@user)
  end
end
