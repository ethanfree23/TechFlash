# frozen_string_literal: true

# Identity details a technician submits so TechFlash staff can order their
# background check. The SSN is stored encrypted and is never serialized to the
# technician after submission (only the last four digits are exposed).
class BackgroundCheckIntake < ApplicationRecord
  EMAIL_FORMAT = /\A[^@\s]+@[^@\s]+\.[^@\s]+\z/.freeze

  belongs_to :user

  validates :first_name, :last_name, :email, :phone, :zip_code, presence: true
  validates :middle_name, presence: true, unless: :no_middle_name?
  validates :email, format: { with: EMAIL_FORMAT, message: "is not a valid email address" }, allow_blank: true
  validates :zip_code, format: { with: /\A\d{5}(-\d{4})?\z/, message: "must be a 5-digit ZIP code" }, allow_blank: true
  validates :user_id, uniqueness: true
  validate :phone_has_ten_digits
  validate :ssn_input_valid
  validate :ssn_present

  before_validation :normalize_fields

  def self.encryptor
    key = Rails.application.key_generator.generate_key(
      "background_check_intake/ssn",
      ActiveSupport::MessageEncryptor.key_len("aes-256-gcm")
    )
    ActiveSupport::MessageEncryptor.new(key, cipher: "aes-256-gcm")
  end

  def self.submitted_for?(user)
    return false unless user

    exists?(user_id: user.id)
  end

  # Accepts "123-45-6789" / "123456789". A blank value on an existing record keeps
  # the SSN already on file so technicians can correct other fields without retyping it.
  def ssn=(value)
    digits = value.to_s.gsub(/\D/, "")
    return if digits.empty?

    @ssn_input = digits
    return unless valid_ssn_digits?(digits)

    self.ssn_ciphertext = self.class.encryptor.encrypt_and_sign(digits)
    self.ssn_last4 = digits[-4, 4]
  end

  def decrypted_ssn
    return nil if ssn_ciphertext.blank?

    self.class.encryptor.decrypt_and_verify(ssn_ciphertext)
  rescue ActiveSupport::MessageEncryptor::InvalidMessage, ActiveSupport::MessageVerifier::InvalidSignature
    nil
  end

  def masked_ssn
    "***-**-#{ssn_last4}"
  end

  def as_technician_json
    {
      submitted: true,
      first_name: first_name,
      middle_name: middle_name,
      no_middle_name: no_middle_name,
      last_name: last_name,
      email: email,
      phone: phone,
      zip_code: zip_code,
      ssn_last4: ssn_last4,
      submitted_at: submitted_at
    }
  end

  def as_admin_json(reveal_ssn: false)
    as_technician_json.merge(
      id: id,
      user_id: user_id,
      ssn_masked: masked_ssn,
      ssn: reveal_ssn ? decrypted_ssn : nil
    )
  end

  private

  def normalize_fields
    self.first_name = first_name.to_s.strip
    self.middle_name = middle_name.to_s.strip.presence
    self.last_name = last_name.to_s.strip
    self.email = email.to_s.strip.downcase
    self.phone = phone.to_s.strip
    self.zip_code = zip_code.to_s.strip
    self.middle_name = nil if no_middle_name?
  end

  def phone_has_ten_digits
    return if phone.blank?

    digits = phone.gsub(/\D/, "")
    digits = digits[1..] if digits.length == 11 && digits.start_with?("1")
    errors.add(:phone, "must be a 10-digit phone number") unless digits.length == 10
  end

  def ssn_present
    errors.add(:ssn, "is required") if ssn_ciphertext.blank? && @ssn_input.nil?
  end

  def ssn_input_valid
    return if @ssn_input.nil?
    return if valid_ssn_digits?(@ssn_input)

    errors.add(:ssn, "must be a valid 9-digit Social Security number")
  end

  def valid_ssn_digits?(digits)
    return false unless digits.match?(/\A\d{9}\z/)
    return false if digits.start_with?("000", "666") || digits.start_with?("9")
    return false if digits[3, 2] == "00" || digits[5, 4] == "0000"

    true
  end
end
