# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[7.1].define(version: 2026_12_08_120000) do
  create_table "ach_feature_audits", force: :cascade do |t|
    t.string "scope", null: false
    t.integer "company_profile_id"
    t.integer "actor_user_id"
    t.string "actor_email"
    t.boolean "old_value"
    t.boolean "new_value", null: false
    t.string "source", default: "admin", null: false
    t.json "metadata_json", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["company_profile_id"], name: "index_ach_feature_audits_on_company_profile_id"
    t.index ["created_at"], name: "index_ach_feature_audits_on_created_at"
    t.index ["scope"], name: "index_ach_feature_audits_on_scope"
  end

  create_table "active_storage_attachments", force: :cascade do |t|
    t.string "name", null: false
    t.string "record_type", null: false
    t.bigint "record_id", null: false
    t.bigint "blob_id", null: false
    t.datetime "created_at", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", force: :cascade do |t|
    t.string "key", null: false
    t.string "filename", null: false
    t.string "content_type"
    t.text "metadata"
    t.string "service_name", null: false
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.datetime "created_at", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
  end

  create_table "ai_sms_sessions", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "ghl_contact_id"
    t.string "ghl_conversation_id"
    t.string "purpose", default: "technician_verification", null: false
    t.string "status", default: "active", null: false
    t.datetime "started_at", null: false
    t.datetime "last_inbound_at"
    t.datetime "last_outbound_at"
    t.datetime "completed_at"
    t.datetime "paused_at"
    t.text "failure_reason"
    t.json "metadata", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["ghl_contact_id"], name: "index_ai_sms_sessions_on_ghl_contact_id"
    t.index ["status"], name: "index_ai_sms_sessions_on_status"
    t.index ["user_id", "purpose"], name: "idx_ai_sms_sessions_one_live_per_user_purpose", unique: true, where: "status IN ('active', 'waiting_for_reply')"
    t.index ["user_id", "purpose"], name: "index_ai_sms_sessions_on_user_id_and_purpose"
    t.index ["user_id"], name: "index_ai_sms_sessions_on_user_id"
  end

  create_table "ai_sms_turns", force: :cascade do |t|
    t.integer "ai_sms_session_id", null: false
    t.string "direction", null: false
    t.string "ghl_message_id"
    t.text "body"
    t.json "attachments", default: [], null: false
    t.json "inventory_before"
    t.json "inventory_after"
    t.json "actions_proposed", default: [], null: false
    t.json "actions_accepted", default: [], null: false
    t.json "actions_rejected", default: [], null: false
    t.text "error"
    t.json "metadata", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "inbound_fingerprint"
    t.datetime "received_at"
    t.index ["ai_sms_session_id", "created_at"], name: "index_ai_sms_turns_on_ai_sms_session_id_and_created_at"
    t.index ["ai_sms_session_id"], name: "index_ai_sms_turns_on_ai_sms_session_id"
    t.index ["ghl_message_id"], name: "index_ai_sms_turns_on_ghl_message_id", unique: true, where: "ghl_message_id IS NOT NULL"
    t.index ["inbound_fingerprint", "received_at"], name: "index_ai_sms_turns_on_fingerprint_and_received_at"
  end

  create_table "app_notifications", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "category", null: false
    t.string "title", null: false
    t.text "body"
    t.json "metadata", default: {}, null: false
    t.datetime "read_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_app_notifications_on_user_id"
  end

  create_table "assessment_answer_choices", force: :cascade do |t|
    t.integer "assessment_question_id", null: false
    t.string "external_key"
    t.text "body", null: false
    t.boolean "correct", default: false, null: false
    t.integer "position", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assessment_question_id", "correct"], name: "index_assessment_answer_choices_on_question_and_correct"
    t.index ["assessment_question_id", "position"], name: "index_assessment_answer_choices_on_question_and_position"
    t.index ["assessment_question_id"], name: "index_assessment_answer_choices_on_assessment_question_id"
  end

  create_table "assessment_attempt_category_results", force: :cascade do |t|
    t.integer "assessment_attempt_id", null: false
    t.integer "assessment_category_id", null: false
    t.string "category_slug", null: false
    t.string "category_name", null: false
    t.integer "questions_count", default: 0, null: false
    t.integer "correct_count", default: 0, null: false
    t.integer "score", default: 0, null: false
    t.integer "position", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assessment_attempt_id", "assessment_category_id"], name: "index_attempt_category_results_on_attempt_and_category", unique: true
    t.index ["assessment_attempt_id"], name: "idx_on_assessment_attempt_id_2ad31dfcc5"
    t.index ["assessment_category_id"], name: "idx_on_assessment_category_id_2e75ad9f64"
    t.index ["category_slug", "score"], name: "index_attempt_category_results_on_slug_and_score"
  end

  create_table "assessment_attempt_questions", force: :cascade do |t|
    t.integer "assessment_attempt_id", null: false
    t.integer "assessment_question_id", null: false
    t.integer "assessment_category_id", null: false
    t.integer "position", null: false
    t.json "choice_order", default: [], null: false
    t.integer "selected_answer_choice_id"
    t.boolean "correct"
    t.datetime "answered_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assessment_attempt_id", "assessment_question_id"], name: "index_assessment_attempt_questions_on_attempt_and_question", unique: true
    t.index ["assessment_attempt_id", "position"], name: "index_assessment_attempt_questions_on_attempt_and_position", unique: true
    t.index ["assessment_attempt_id"], name: "index_assessment_attempt_questions_on_assessment_attempt_id"
    t.index ["assessment_category_id"], name: "index_assessment_attempt_questions_on_assessment_category_id"
    t.index ["assessment_question_id"], name: "index_assessment_attempt_questions_on_assessment_question_id"
  end

  create_table "assessment_attempts", force: :cascade do |t|
    t.integer "technician_profile_id", null: false
    t.integer "user_id", null: false
    t.integer "assessment_id", null: false
    t.integer "assessment_version_id", null: false
    t.integer "attempt_number", default: 1, null: false
    t.integer "status", default: 0, null: false
    t.datetime "started_at", null: false
    t.datetime "expires_at"
    t.datetime "submitted_at"
    t.datetime "completed_at"
    t.datetime "last_activity_at"
    t.integer "duration_seconds"
    t.integer "total_questions", default: 0, null: false
    t.integer "answered_questions", default: 0, null: false
    t.integer "correct_answers", default: 0, null: false
    t.integer "score"
    t.decimal "raw_score", precision: 9, scale: 4
    t.string "score_band_slug"
    t.string "score_band_label"
    t.boolean "passed"
    t.integer "time_limit_minutes"
    t.string "selection_seed"
    t.json "config_snapshot", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assessment_id", "status", "score"], name: "index_assessment_attempts_on_assessment_status_score"
    t.index ["assessment_id"], name: "index_assessment_attempts_on_assessment_id"
    t.index ["assessment_version_id", "status"], name: "index_assessment_attempts_on_version_and_status"
    t.index ["assessment_version_id"], name: "index_assessment_attempts_on_assessment_version_id"
    t.index ["completed_at"], name: "index_assessment_attempts_on_completed_at"
    t.index ["technician_profile_id", "assessment_id", "attempt_number"], name: "index_assessment_attempts_on_tech_assessment_number", unique: true
    t.index ["technician_profile_id", "assessment_id", "status"], name: "index_assessment_attempts_on_tech_assessment_status"
    t.index ["technician_profile_id", "assessment_id"], name: "index_assessment_attempts_one_in_progress_per_assessment", unique: true, where: "status = 0"
    t.index ["technician_profile_id"], name: "index_assessment_attempts_on_technician_profile_id"
    t.index ["user_id"], name: "index_assessment_attempts_on_user_id"
  end

  create_table "assessment_categories", force: :cascade do |t|
    t.integer "assessment_version_id", null: false
    t.string "slug", null: false
    t.string "name", null: false
    t.text "description"
    t.integer "question_count", default: 0, null: false
    t.decimal "weight", precision: 8, scale: 4, default: "1.0", null: false
    t.integer "position", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assessment_version_id", "position"], name: "index_assessment_categories_on_version_and_position"
    t.index ["assessment_version_id", "slug"], name: "index_assessment_categories_on_version_and_slug", unique: true
    t.index ["assessment_version_id"], name: "index_assessment_categories_on_assessment_version_id"
  end

  create_table "assessment_questions", force: :cascade do |t|
    t.integer "assessment_version_id", null: false
    t.integer "assessment_category_id", null: false
    t.string "external_key"
    t.text "prompt", null: false
    t.text "explanation"
    t.integer "difficulty", default: 1, null: false
    t.boolean "active", default: true, null: false
    t.integer "position", default: 0, null: false
    t.string "media_url"
    t.string "media_type"
    t.string "media_alt_text"
    t.json "metadata", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assessment_category_id", "active"], name: "index_assessment_questions_on_category_and_active"
    t.index ["assessment_category_id"], name: "index_assessment_questions_on_assessment_category_id"
    t.index ["assessment_version_id", "active"], name: "index_assessment_questions_on_version_and_active"
    t.index ["assessment_version_id", "external_key"], name: "index_assessment_questions_on_version_and_external_key", unique: true, where: "external_key IS NOT NULL"
    t.index ["assessment_version_id"], name: "index_assessment_questions_on_assessment_version_id"
  end

  create_table "assessment_versions", force: :cascade do |t|
    t.integer "assessment_id", null: false
    t.integer "version_number", default: 1, null: false
    t.integer "status", default: 0, null: false
    t.text "instructions"
    t.integer "question_count", default: 0, null: false
    t.integer "time_limit_minutes"
    t.integer "passing_score"
    t.integer "max_attempts"
    t.integer "retake_wait_hours"
    t.boolean "randomize_questions", default: true, null: false
    t.boolean "randomize_answer_choices", default: true, null: false
    t.boolean "allow_resume", default: true, null: false
    t.boolean "allow_back_navigation", default: true, null: false
    t.string "scoring_strategy", default: "normalized_percent", null: false
    t.json "score_bands", default: [], null: false
    t.datetime "published_at"
    t.datetime "retired_at"
    t.json "metadata", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assessment_id", "status"], name: "index_assessment_versions_on_assessment_id_and_status"
    t.index ["assessment_id", "version_number"], name: "index_assessment_versions_on_assessment_id_and_version_number", unique: true
    t.index ["assessment_id"], name: "index_assessment_versions_on_assessment_id"
  end

  create_table "assessments", force: :cascade do |t|
    t.string "slug", null: false
    t.string "title", null: false
    t.text "description"
    t.text "company_disclaimer"
    t.string "trade_type"
    t.boolean "active", default: true, null: false
    t.string "public_result_rule", default: "best_valid", null: false
    t.integer "position", default: 0, null: false
    t.json "metadata", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["active"], name: "index_assessments_on_active"
    t.index ["slug"], name: "index_assessments_on_slug", unique: true
    t.index ["trade_type"], name: "index_assessments_on_trade_type"
  end

  create_table "auth_rate_limits", force: :cascade do |t|
    t.string "scope", null: false
    t.string "bucket", null: false
    t.integer "count", default: 0, null: false
    t.datetime "window_starts_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["scope", "bucket", "window_starts_at"], name: "index_auth_rate_limits_on_scope_bucket_window"
  end

  create_table "background_check_acknowledgements", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "acknowledgement_type", null: false
    t.string "document_version", null: false
    t.boolean "accepted", default: false, null: false
    t.datetime "accepted_at"
    t.integer "actor_user_id", null: false
    t.string "ip_address"
    t.string "user_agent"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["actor_user_id"], name: "index_background_check_acknowledgements_on_actor_user_id"
    t.index ["user_id", "acknowledgement_type"], name: "idx_bg_ack_on_user_and_type", unique: true
  end

  create_table "background_check_intakes", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "first_name", null: false
    t.string "middle_name"
    t.boolean "no_middle_name", default: false, null: false
    t.string "last_name", null: false
    t.string "email", null: false
    t.string "phone", null: false
    t.string "zip_code", null: false
    t.text "ssn_ciphertext", null: false
    t.string "ssn_last4", null: false
    t.datetime "submitted_at", null: false
    t.string "ip_address"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_background_check_intakes_on_user_id", unique: true
  end

  create_table "background_checks", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "provider", default: "checkr", null: false
    t.string "provider_candidate_id"
    t.string "provider_invitation_id"
    t.string "provider_report_id"
    t.string "package_name"
    t.integer "status", default: 0, null: false
    t.string "result"
    t.integer "payment_status", default: 0, null: false
    t.string "paid_by", default: "technician", null: false
    t.datetime "started_at"
    t.datetime "completed_at"
    t.datetime "expires_at"
    t.integer "admin_override_status", default: 0, null: false
    t.text "admin_notes"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "payment_amount_cents"
    t.string "stripe_checkout_session_id"
    t.string "stripe_payment_intent_id"
    t.datetime "paid_at"
    t.string "normalized_status", default: "not_started"
    t.string "provider_status"
    t.string "provider_assess_status"
    t.text "invitation_url"
    t.string "node_custom_id"
    t.string "work_location_country"
    t.string "work_location_state"
    t.string "work_location_city"
    t.datetime "report_eta_at"
    t.string "report_url"
    t.string "dashboard_url"
    t.string "last_webhook_event_id"
    t.integer "job_id"
    t.integer "job_application_id"
    t.integer "company_profile_id"
    t.datetime "disclosure_accepted_at"
    t.datetime "authorization_accepted_at"
    t.string "consent_ip"
    t.boolean "provider_includes_canceled", default: false, null: false
    t.string "provider_adjudication"
    t.datetime "provider_updated_at"
    t.string "provider_object_type"
    t.index ["company_profile_id"], name: "index_background_checks_on_company_profile_id"
    t.index ["expires_at"], name: "index_background_checks_on_expires_at"
    t.index ["job_application_id"], name: "index_background_checks_on_job_application_id"
    t.index ["job_id"], name: "index_background_checks_on_job_id"
    t.index ["last_webhook_event_id"], name: "index_background_checks_on_last_webhook_event_id"
    t.index ["node_custom_id"], name: "index_background_checks_on_node_custom_id"
    t.index ["normalized_status"], name: "index_background_checks_on_normalized_status"
    t.index ["provider_candidate_id"], name: "index_background_checks_on_provider_candidate_id"
    t.index ["provider_includes_canceled"], name: "index_background_checks_on_provider_includes_canceled"
    t.index ["provider_invitation_id"], name: "index_background_checks_on_provider_invitation_id"
    t.index ["provider_report_id"], name: "index_background_checks_on_provider_report_id"
    t.index ["provider_updated_at"], name: "index_background_checks_on_provider_updated_at"
    t.index ["status"], name: "index_background_checks_on_status"
    t.index ["stripe_checkout_session_id"], name: "index_background_checks_on_stripe_checkout_session_id"
    t.index ["stripe_payment_intent_id"], name: "index_background_checks_on_stripe_payment_intent_id"
    t.index ["user_id"], name: "index_background_checks_on_user_id"
  end

  create_table "checkr_webhook_events", force: :cascade do |t|
    t.string "checkr_event_id", null: false
    t.string "event_type"
    t.text "payload"
    t.datetime "processed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "received_at"
    t.datetime "processing_started_at"
    t.text "processing_error"
    t.integer "attempt_count", default: 0, null: false
    t.string "object_type"
    t.string "object_id"
    t.integer "background_check_id"
    t.boolean "hydrated", default: false, null: false
    t.boolean "duplicate", default: false, null: false
    t.index ["attempt_count"], name: "index_checkr_webhook_events_on_attempt_count"
    t.index ["background_check_id"], name: "index_checkr_webhook_events_on_background_check_id"
    t.index ["checkr_event_id"], name: "index_checkr_webhook_events_on_checkr_event_id", unique: true
    t.index ["object_type", "object_id"], name: "index_checkr_webhook_events_on_object_type_and_object_id"
    t.index ["processed_at"], name: "index_checkr_webhook_events_on_processed_at"
    t.index ["processing_started_at"], name: "index_checkr_webhook_events_on_processing_started_at"
    t.index ["received_at"], name: "index_checkr_webhook_events_on_received_at"
  end

  create_table "company_profiles", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "company_name"
    t.string "industry"
    t.string "location"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.text "bio"
    t.string "phone"
    t.string "website_url"
    t.string "facebook_url"
    t.string "instagram_url"
    t.string "linkedin_url"
    t.json "service_cities", default: []
    t.string "membership_level", default: "basic", null: false
    t.integer "membership_fee_override_cents"
    t.decimal "commission_override_percent", precision: 5, scale: 2
    t.boolean "membership_fee_waived", default: false, null: false
    t.string "stripe_membership_subscription_id"
    t.string "membership_status"
    t.datetime "membership_current_period_end_at"
    t.string "state"
    t.string "electrical_license_number"
    t.string "primary_hiring_need"
    t.json "service_trades", default: [], null: false
    t.string "pending_membership_level"
    t.boolean "job_funding_waived", default: false, null: false
    t.string "business_zip_code"
    t.string "staffing_intent"
    t.json "hiring_context", default: {}, null: false
    t.json "acquisition_attribution", default: {}, null: false
    t.boolean "ach_payments_enabled", default: true, null: false
    t.index ["ach_payments_enabled"], name: "index_company_profiles_on_ach_payments_enabled"
    t.index ["membership_level"], name: "index_company_profiles_on_membership_level"
    t.index ["staffing_intent"], name: "index_company_profiles_on_staffing_intent"
    t.index ["state"], name: "index_company_profiles_on_state"
    t.index ["stripe_membership_subscription_id"], name: "index_company_profiles_on_stripe_membership_subscription_id", unique: true
    t.index ["user_id"], name: "index_company_profiles_on_user_id"
  end

  create_table "conversations", force: :cascade do |t|
    t.integer "job_id"
    t.integer "technician_profile_id"
    t.integer "company_profile_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "conversation_type", default: "job", null: false
    t.integer "feedback_submission_id"
    t.string "inbox_status", default: "open", null: false
    t.string "priority", default: "normal", null: false
    t.integer "assigned_to_id"
    t.datetime "admin_read_at"
    t.index ["assigned_to_id"], name: "index_conversations_on_assigned_to_id"
    t.index ["company_profile_id"], name: "index_conversations_on_company_profile_id"
    t.index ["conversation_type", "admin_read_at"], name: "index_conversations_on_type_and_admin_read_at"
    t.index ["conversation_type"], name: "index_conversations_on_conversation_type"
    t.index ["feedback_submission_id"], name: "index_conversations_on_feedback_submission_id", unique: true
    t.index ["inbox_status"], name: "index_conversations_on_inbox_status"
    t.index ["job_id"], name: "index_conversations_on_job_id"
    t.index ["technician_profile_id"], name: "index_conversations_on_technician_profile_id"
  end

  create_table "coupon_assignments", force: :cascade do |t|
    t.integer "coupon_id", null: false
    t.integer "user_id", null: false
    t.integer "assigned_by_id"
    t.string "status", default: "active", null: false
    t.boolean "auto_renew", default: false, null: false
    t.datetime "activated_at"
    t.datetime "starts_at"
    t.datetime "expires_at"
    t.datetime "last_extended_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assigned_by_id"], name: "index_coupon_assignments_on_assigned_by_id"
    t.index ["coupon_id", "user_id"], name: "index_coupon_assignments_on_coupon_id_and_user_id"
    t.index ["coupon_id"], name: "index_coupon_assignments_on_coupon_id"
    t.index ["user_id"], name: "index_coupon_assignments_on_user_id"
  end

  create_table "coupons", force: :cascade do |t|
    t.string "name", null: false
    t.string "code", null: false
    t.string "discount_kind", default: "percent", null: false
    t.integer "discount_value", default: 0, null: false
    t.boolean "active", default: true, null: false
    t.datetime "starts_at"
    t.datetime "ends_at"
    t.string "duration_template", default: "fixed_window", null: false
    t.integer "duration_days"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["code"], name: "index_coupons_on_code", unique: true
  end

  create_table "crm_leads", force: :cascade do |t|
    t.string "name", null: false
    t.string "contact_name"
    t.string "email"
    t.string "phone"
    t.string "website"
    t.string "status", default: "lead", null: false
    t.text "notes"
    t.integer "linked_user_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "linked_company_profile_id"
    t.json "company_types", default: [], null: false
    t.string "street_address"
    t.string "city"
    t.string "state"
    t.string "zip"
    t.string "instagram_url"
    t.string "facebook_url"
    t.string "linkedin_url"
    t.json "contacts", default: [], null: false
    t.text "bio"
    t.string "company_email"
    t.string "company_phone"
    t.index ["linked_company_profile_id"], name: "index_crm_leads_on_linked_company_profile_id"
    t.index ["linked_user_id"], name: "index_crm_leads_on_linked_user_id"
    t.index ["status"], name: "index_crm_leads_on_status"
  end

  create_table "crm_notes", force: :cascade do |t|
    t.integer "crm_lead_id", null: false
    t.integer "parent_note_id"
    t.string "contact_method", default: "note", null: false
    t.string "title"
    t.text "body", null: false
    t.boolean "made_contact", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "remind_at"
    t.index ["crm_lead_id", "created_at"], name: "index_crm_notes_on_crm_lead_id_and_created_at"
    t.index ["crm_lead_id"], name: "index_crm_notes_on_crm_lead_id"
    t.index ["parent_note_id"], name: "index_crm_notes_on_parent_note_id"
    t.index ["remind_at"], name: "index_crm_notes_on_remind_at"
  end

  create_table "documents", force: :cascade do |t|
    t.string "uploadable_type", null: false
    t.integer "uploadable_id", null: false
    t.string "file"
    t.string "doc_type"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "status", default: 0, null: false
    t.integer "reviewed_by_user_id"
    t.datetime "reviewed_at"
    t.text "rejection_reason"
    t.datetime "expires_at"
    t.string "issuer"
    t.string "document_number"
    t.date "issued_on"
    t.date "valid_until"
    t.json "metadata", default: {}
    t.index ["reviewed_by_user_id"], name: "index_documents_on_reviewed_by_user_id"
    t.index ["status"], name: "index_documents_on_status"
    t.index ["uploadable_type", "uploadable_id"], name: "index_documents_on_uploadable"
    t.index ["valid_until"], name: "index_documents_on_valid_until"
  end

  create_table "email_delivery_logs", force: :cascade do |t|
    t.integer "user_id"
    t.string "to_email", null: false
    t.string "mailer_class", null: false
    t.string "mailer_action", null: false
    t.text "subject"
    t.datetime "created_at", null: false
    t.index ["to_email"], name: "index_email_delivery_logs_on_to_email"
    t.index ["user_id", "created_at"], name: "index_email_delivery_logs_on_user_id_and_created_at"
    t.index ["user_id"], name: "index_email_delivery_logs_on_user_id"
  end

  create_table "favorite_technicians", force: :cascade do |t|
    t.integer "company_profile_id", null: false
    t.integer "technician_profile_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["company_profile_id", "technician_profile_id"], name: "index_favorites_company_tech_unique", unique: true
    t.index ["company_profile_id"], name: "index_favorite_technicians_on_company_profile_id"
    t.index ["technician_profile_id"], name: "index_favorite_technicians_on_technician_profile_id"
  end

  create_table "feedback_submissions", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "kind", null: false
    t.text "body", null: false
    t.string "page_path"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_feedback_submissions_on_user_id"
  end

  create_table "ghl_webhook_events", force: :cascade do |t|
    t.string "idempotency_key", null: false
    t.string "ghl_contact_id"
    t.string "event_type", default: "technician_onboarding"
    t.json "payload"
    t.integer "user_id"
    t.datetime "processed_at"
    t.text "processing_error"
    t.integer "attempt_count", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["ghl_contact_id"], name: "index_ghl_webhook_events_on_ghl_contact_id"
    t.index ["idempotency_key"], name: "index_ghl_webhook_events_on_idempotency_key", unique: true
    t.index ["user_id"], name: "index_ghl_webhook_events_on_user_id"
  end

  create_table "internal_financial_smoke_tests", force: :cascade do |t|
    t.string "public_id", null: false
    t.integer "company_profile_id", null: false
    t.integer "operator_user_id", null: false
    t.string "operator_email"
    t.string "authorization_reference", null: false
    t.datetime "authorized_at", null: false
    t.text "authorization_reason", null: false
    t.integer "amount_cents", null: false
    t.string "currency", default: "usd", null: false
    t.string "stripe_customer_id", null: false
    t.string "stripe_payment_method_id", null: false
    t.string "idempotency_key", null: false
    t.string "stripe_payment_intent_id"
    t.string "stripe_charge_id"
    t.string "status", default: "authorized", null: false
    t.string "reconciliation_status", default: "none", null: false
    t.string "dispute_status"
    t.string "stripe_dispute_id"
    t.boolean "livemode"
    t.text "error_message"
    t.string "error_class"
    t.json "webhook_event_ids", default: [], null: false
    t.json "history_json", default: [], null: false
    t.datetime "first_attempted_at"
    t.datetime "last_attempted_at"
    t.datetime "processing_at"
    t.datetime "succeeded_at"
    t.datetime "failed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["authorization_reference"], name: "idx_ifst_on_authorization_reference", unique: true
    t.index ["company_profile_id"], name: "idx_ifst_on_company_profile_id"
    t.index ["idempotency_key"], name: "idx_ifst_on_idempotency_key", unique: true
    t.index ["public_id"], name: "idx_ifst_on_public_id", unique: true
    t.index ["status"], name: "idx_ifst_on_status"
    t.index ["stripe_charge_id"], name: "idx_ifst_on_stripe_charge_id"
    t.index ["stripe_payment_intent_id"], name: "idx_ifst_on_stripe_payment_intent_id"
  end

  create_table "job_alert_preferences", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "trade_label"
    t.integer "min_hourly_rate_cents", default: 0, null: false
    t.integer "max_distance_miles", default: 200, null: false
    t.boolean "email_enabled", default: true, null: false
    t.boolean "sms_enabled", default: true, null: false
    t.boolean "app_enabled", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "min_duration_weeks"
    t.integer "max_duration_weeks"
    t.index ["user_id"], name: "index_job_alert_preferences_on_user_id", unique: true
  end

  create_table "job_applications", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "technician_profile_id", null: false
    t.integer "status"
    t.text "notes"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["job_id"], name: "index_job_applications_on_job_id"
    t.index ["technician_profile_id"], name: "index_job_applications_on_technician_profile_id"
  end

  create_table "job_counter_offers", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "technician_profile_id", null: false
    t.integer "company_profile_id", null: false
    t.integer "parent_offer_id"
    t.integer "status", default: 0, null: false
    t.integer "created_by_role", null: false
    t.integer "proposed_hourly_rate_cents"
    t.integer "proposed_hours_per_day"
    t.integer "proposed_days"
    t.datetime "proposed_start_at"
    t.datetime "proposed_end_at"
    t.integer "proposed_start_mode", default: 0, null: false
    t.datetime "responded_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "proposal_kind", default: 0, null: false
    t.integer "proposal_reason", default: 0, null: false
    t.integer "schedule_option"
    t.datetime "original_start_at"
    t.datetime "original_end_at"
    t.integer "original_days"
    t.json "proposed_working_dates", default: [], null: false
    t.json "unavailable_working_dates", default: [], null: false
    t.json "conflicting_job_ids", default: [], null: false
    t.datetime "committed_through_at"
    t.boolean "full_duration_offered", default: false, null: false
    t.boolean "partial_duration", default: false, null: false
    t.string "schedule_signature"
    t.datetime "invalidated_at"
    t.string "invalidated_reason"
    t.index ["company_profile_id"], name: "index_job_counter_offers_on_company_profile_id"
    t.index ["job_id", "created_at"], name: "index_job_counter_offers_on_job_id_and_created_at"
    t.index ["job_id", "status"], name: "index_job_counter_offers_on_job_id_and_status"
    t.index ["job_id"], name: "index_job_counter_offers_on_job_id"
    t.index ["parent_offer_id"], name: "index_job_counter_offers_on_parent_offer_id"
    t.index ["proposal_kind"], name: "index_job_counter_offers_on_proposal_kind"
    t.index ["status"], name: "index_job_counter_offers_on_status"
    t.index ["technician_profile_id"], name: "index_job_counter_offers_on_technician_profile_id"
  end

  create_table "job_financial_revisions", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "revision_number", null: false
    t.string "source", null: false
    t.integer "hourly_rate_cents"
    t.decimal "estimated_hours", precision: 10, scale: 2
    t.integer "labor_cents", default: 0, null: false
    t.integer "company_required_cents", default: 0, null: false
    t.integer "technician_payout_cents", default: 0, null: false
    t.decimal "company_commission_percent", precision: 6, scale: 3
    t.decimal "technician_commission_percent", precision: 6, scale: 3
    t.integer "job_payment_transaction_id"
    t.json "metadata_json", default: {}
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["job_id", "revision_number"], name: "index_job_financial_revisions_on_job_id_and_revision_number", unique: true
    t.index ["job_id"], name: "index_job_financial_revisions_on_job_id"
  end

  create_table "job_issue_reports", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "user_id", null: false
    t.string "category", default: "general"
    t.text "body", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["job_id"], name: "index_job_issue_reports_on_job_id"
    t.index ["user_id"], name: "index_job_issue_reports_on_user_id"
  end

  create_table "job_payment_transactions", force: :cascade do |t|
    t.integer "payment_id", null: false
    t.integer "job_id", null: false
    t.integer "transaction_type", null: false
    t.integer "direction", null: false
    t.integer "amount_cents", null: false
    t.string "currency", default: "usd", null: false
    t.integer "status", default: 0, null: false
    t.string "stripe_payment_intent_id"
    t.string "stripe_charge_id"
    t.string "stripe_refund_id"
    t.string "stripe_transfer_id"
    t.string "idempotency_key", null: false
    t.integer "revision", default: 1, null: false
    t.json "metadata_json", default: {}
    t.text "error_message"
    t.datetime "succeeded_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "payment_method_type"
    t.string "payment_method_last4"
    t.string "payment_method_brand"
    t.string "payment_method_bank_name"
    t.string "stripe_payment_method_id"
    t.datetime "processing_at"
    t.string "dispute_status"
    t.string "stripe_dispute_id"
    t.boolean "investigation_required", default: false, null: false
    t.string "source_charge_id"
    t.string "bank_payout_status"
    t.datetime "transfer_first_attempted_at"
    t.datetime "collection_first_attempted_at"
    t.index ["collection_first_attempted_at"], name: "idx_jpt_on_collection_first_attempted_at"
    t.index ["dispute_status"], name: "index_job_payment_transactions_on_dispute_status"
    t.index ["idempotency_key"], name: "index_job_payment_transactions_on_idempotency_key", unique: true
    t.index ["job_id", "transaction_type"], name: "index_job_payment_transactions_on_job_id_and_transaction_type"
    t.index ["job_id"], name: "index_job_payment_transactions_on_job_id"
    t.index ["payment_id"], name: "index_job_payment_transactions_on_payment_id"
    t.index ["payment_method_type"], name: "index_job_payment_transactions_on_payment_method_type"
    t.index ["status"], name: "index_job_payment_transactions_on_status"
    t.index ["stripe_payment_intent_id"], name: "index_job_payment_transactions_on_stripe_payment_intent_id"
    t.index ["stripe_refund_id"], name: "index_job_payment_transactions_on_stripe_refund_id"
    t.index ["stripe_transfer_id"], name: "index_job_payment_transactions_on_stripe_transfer_id"
  end

  create_table "job_templates", force: :cascade do |t|
    t.integer "company_profile_id", null: false
    t.integer "created_by_user_id"
    t.string "name", null: false
    t.string "trade_type"
    t.string "skill_class"
    t.json "configuration", default: {}, null: false
    t.integer "use_count", default: 0, null: false
    t.datetime "last_used_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["company_profile_id", "name"], name: "index_job_templates_on_company_profile_id_and_name"
    t.index ["company_profile_id", "updated_at"], name: "index_job_templates_on_company_profile_id_and_updated_at"
    t.index ["company_profile_id"], name: "index_job_templates_on_company_profile_id"
    t.index ["created_by_user_id"], name: "index_job_templates_on_created_by_user_id"
  end

  create_table "job_term_change_audits", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "actor_user_id", null: false
    t.string "change_type", null: false
    t.text "reason"
    t.json "previous_values", default: {}, null: false
    t.json "new_values", default: {}, null: false
    t.boolean "requires_technician_acknowledgement", default: false, null: false
    t.datetime "acknowledged_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["actor_user_id"], name: "index_job_term_change_audits_on_actor_user_id"
    t.index ["change_type"], name: "index_job_term_change_audits_on_change_type"
    t.index ["job_id", "created_at"], name: "index_job_term_change_audits_on_job_id_and_created_at"
    t.index ["job_id"], name: "index_job_term_change_audits_on_job_id"
  end

  create_table "job_terminations", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "job_application_id"
    t.integer "technician_profile_id"
    t.integer "initiated_by_user_id", null: false
    t.integer "initiated_by_role", default: 0, null: false
    t.integer "reason", default: 0, null: false
    t.text "notes"
    t.datetime "terminated_at", null: false
    t.datetime "effective_end_at", null: false
    t.date "last_worked_on_date"
    t.datetime "original_scheduled_start_at"
    t.datetime "original_scheduled_end_at"
    t.decimal "original_estimated_hours", precision: 10, scale: 2
    t.integer "original_agreed_labor_cents"
    t.integer "original_net_funded_cents"
    t.integer "original_company_required_cents"
    t.integer "pay_basis", default: 0, null: false
    t.decimal "approved_hours", precision: 8, scale: 2, default: "0.0", null: false
    t.integer "approved_gross_labor_cents", default: 0, null: false
    t.decimal "rejected_hours", precision: 8, scale: 2, default: "0.0", null: false
    t.decimal "canceled_scheduled_hours", precision: 8, scale: 2
    t.boolean "work_performed", default: false, null: false
    t.boolean "zero_hour_termination", default: false, null: false
    t.integer "refund_cents"
    t.integer "technician_payout_cents"
    t.string "settlement_status"
    t.text "settlement_error"
    t.json "settlement_result", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["initiated_by_user_id"], name: "index_job_terminations_on_initiated_by_user_id"
    t.index ["job_application_id"], name: "index_job_terminations_on_job_application_id"
    t.index ["job_id"], name: "index_job_terminations_on_job_id", unique: true
    t.index ["reason"], name: "index_job_terminations_on_reason"
    t.index ["technician_profile_id"], name: "index_job_terminations_on_technician_profile_id"
    t.index ["terminated_at"], name: "index_job_terminations_on_terminated_at"
  end

  create_table "jobs", force: :cascade do |t|
    t.integer "company_profile_id", null: false
    t.string "title"
    t.text "description"
    t.text "required_documents"
    t.string "location"
    t.integer "status"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.text "timeline"
    t.datetime "finished_at"
    t.datetime "scheduled_start_at"
    t.datetime "scheduled_end_at"
    t.integer "price_cents"
    t.integer "hourly_rate_cents"
    t.integer "hours_per_day", default: 8
    t.integer "days"
    t.string "address"
    t.string "city"
    t.string "state"
    t.string "zip_code"
    t.string "country"
    t.decimal "latitude", precision: 10, scale: 7
    t.decimal "longitude", precision: 10, scale: 7
    t.text "required_certifications"
    t.string "skill_class"
    t.integer "minimum_years_experience"
    t.text "notes"
    t.datetime "go_live_at"
    t.integer "start_mode", default: 0, null: false
    t.integer "rolling_start_rule_type", default: 0, null: false
    t.datetime "rolling_start_exact_start_at"
    t.integer "rolling_start_days_after_acceptance"
    t.integer "rolling_start_weekday"
    t.string "rolling_start_weekday_time"
    t.string "share_token", null: false
    t.boolean "require_background_check", default: false, null: false
    t.boolean "require_identity_verification", default: false, null: false
    t.integer "minimum_verified_references", default: 0, null: false
    t.integer "weekend_work_policy", default: 0, null: false
    t.json "standard_work_days", default: [1, 2, 3, 4, 5], null: false
    t.integer "saturday_work_policy", default: 0, null: false
    t.integer "sunday_work_policy", default: 0, null: false
    t.decimal "saturday_multiplier", precision: 3, scale: 1
    t.decimal "sunday_multiplier", precision: 3, scale: 1
    t.boolean "weekend_requires_company_approval", default: true, null: false
    t.boolean "weekend_requires_technician_acceptance", default: true, null: false
    t.integer "premium_combination_rule", default: 0, null: false
    t.boolean "overtime_enabled", default: false, null: false
    t.decimal "daily_overtime_threshold_hours", precision: 5, scale: 2
    t.decimal "weekly_overtime_threshold_hours", precision: 5, scale: 2
    t.decimal "overtime_multiplier", precision: 3, scale: 1
    t.datetime "hard_deadline_at"
    t.string "job_timezone", default: "UTC", null: false
    t.json "standard_day_shifts", default: {}, null: false
    t.json "weekend_day_shifts", default: {}, null: false
    t.string "trade_type"
    t.integer "pay_basis", default: 0, null: false
    t.integer "agreed_hourly_rate_cents"
    t.decimal "estimated_hours", precision: 10, scale: 2
    t.integer "agreed_labor_cents"
    t.decimal "company_commission_percent_snapshot", precision: 6, scale: 3
    t.decimal "technician_commission_percent_snapshot", precision: 6, scale: 3
    t.integer "company_membership_tier_config_id"
    t.integer "technician_membership_tier_config_id"
    t.integer "funding_status", default: 0, null: false
    t.integer "settlement_status", default: 0, null: false
    t.integer "financial_revision", default: 1, null: false
    t.boolean "potential_full_time", default: false, null: false
    t.json "potential_full_time_details", default: {}, null: false
    t.integer "schedule_flexibility", default: 0, null: false
    t.datetime "terminated_at"
    t.integer "primary_contact_user_id"
    t.json "additional_contact_user_ids", default: [], null: false
    t.boolean "posted_under_funding_waiver", default: false, null: false
    t.string "schedule_type"
    t.string "daily_start_time"
    t.string "daily_end_time"
    t.integer "unpaid_break_minutes"
    t.decimal "scheduled_hours_per_week", precision: 8, scale: 2
    t.index ["company_membership_tier_config_id"], name: "index_jobs_on_company_membership_tier_config_id"
    t.index ["company_profile_id"], name: "index_jobs_on_company_profile_id"
    t.index ["funding_status"], name: "index_jobs_on_funding_status"
    t.index ["pay_basis"], name: "index_jobs_on_pay_basis"
    t.index ["potential_full_time"], name: "index_jobs_on_potential_full_time"
    t.index ["primary_contact_user_id"], name: "index_jobs_on_primary_contact_user_id"
    t.index ["rolling_start_rule_type"], name: "index_jobs_on_rolling_start_rule_type"
    t.index ["schedule_flexibility"], name: "index_jobs_on_schedule_flexibility"
    t.index ["schedule_type"], name: "index_jobs_on_schedule_type"
    t.index ["share_token"], name: "index_jobs_on_share_token", unique: true
    t.index ["start_mode"], name: "index_jobs_on_start_mode"
    t.index ["technician_membership_tier_config_id"], name: "index_jobs_on_technician_membership_tier_config_id"
    t.index ["terminated_at"], name: "index_jobs_on_terminated_at"
    t.index ["trade_type"], name: "index_jobs_on_trade_type"
  end

  create_table "marketing_leads", force: :cascade do |t|
    t.string "email", null: false
    t.string "role_view", default: "technician", null: false
    t.string "source", default: "landing_page", null: false
    t.boolean "honeypot_triggered", default: false, null: false
    t.datetime "blocked_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["email"], name: "index_marketing_leads_on_email", unique: true
  end

  create_table "membership_tier_configs", force: :cascade do |t|
    t.string "audience", null: false
    t.string "slug", null: false
    t.string "display_name"
    t.integer "monthly_fee_cents", default: 0, null: false
    t.decimal "commission_percent", precision: 6, scale: 3, null: false
    t.integer "early_access_delay_hours"
    t.integer "sort_order", default: 0, null: false
    t.string "stripe_price_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "job_access_min_experience_years"
    t.integer "job_access_min_jobs_completed"
    t.integer "job_access_min_successful_jobs"
    t.integer "job_access_min_profile_completeness_percent"
    t.boolean "job_access_requires_verified_background", default: false, null: false
    t.integer "yearly_fee_cents", default: 0, null: false
    t.string "yearly_savings_label"
    t.json "feature_bullets", default: [], null: false
    t.text "job_access_summary"
    t.text "commission_summary"
    t.boolean "is_highlighted", default: false, null: false
    t.boolean "active", default: true, null: false
    t.boolean "waives_background_check_fee", default: false, null: false
    t.index ["audience", "slug"], name: "index_membership_tier_configs_on_audience_and_slug", unique: true
    t.index ["audience", "sort_order"], name: "index_membership_tier_configs_on_audience_and_sort_order"
  end

  create_table "messages", force: :cascade do |t|
    t.integer "conversation_id", null: false
    t.string "sender_type", null: false
    t.integer "sender_id", null: false
    t.text "content"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "internal", default: false, null: false
    t.index ["conversation_id"], name: "index_messages_on_conversation_id"
    t.index ["sender_type", "sender_id"], name: "index_messages_on_sender"
  end

  create_table "password_setup_challenges", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "public_id", null: false
    t.string "code_digest", null: false
    t.string "verification_token_digest"
    t.datetime "expires_at", null: false
    t.datetime "verified_at"
    t.datetime "consumed_at"
    t.integer "attempt_count", default: 0, null: false
    t.datetime "last_sent_at"
    t.string "request_ip"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["consumed_at"], name: "index_password_setup_challenges_on_consumed_at"
    t.index ["expires_at"], name: "index_password_setup_challenges_on_expires_at"
    t.index ["public_id"], name: "index_password_setup_challenges_on_public_id", unique: true
    t.index ["user_id"], name: "index_password_setup_challenges_on_user_id"
  end

  create_table "payment_risk_events", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "job_payment_transaction_id"
    t.string "risk_kind", null: false
    t.string "investigation_status", default: "open", null: false
    t.integer "amount_cents"
    t.string "currency", default: "usd", null: false
    t.string "stripe_event_id"
    t.string "stripe_payment_intent_id"
    t.string "stripe_charge_id"
    t.string "stripe_refund_id"
    t.string "stripe_dispute_id"
    t.string "stripe_transfer_id"
    t.string "stripe_connected_account_id"
    t.string "stripe_payout_id"
    t.string "bank_payout_status", default: "unknown", null: false
    t.boolean "investigation_required", default: true, null: false
    t.text "admin_note"
    t.json "metadata_json", default: {}, null: false
    t.datetime "detected_at", null: false
    t.datetime "resolved_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "correlation_key"
    t.string "lifecycle_state"
    t.integer "confirmed_loss_cents"
    t.boolean "exposure_confirmed", default: false, null: false
    t.boolean "transfer_already_executed", default: false, null: false
    t.datetime "last_stripe_event_created_at"
    t.string "resolved_by"
    t.datetime "reopened_at"
    t.string "reopened_by_event_id"
    t.index ["correlation_key"], name: "index_payment_risk_events_on_correlation_key_unique", unique: true
    t.index ["investigation_status"], name: "index_payment_risk_events_on_investigation_status"
    t.index ["job_id", "investigation_status"], name: "index_payment_risk_events_on_job_id_and_investigation_status"
    t.index ["job_id"], name: "index_payment_risk_events_on_job_id"
    t.index ["job_payment_transaction_id"], name: "index_payment_risk_events_on_job_payment_transaction_id"
    t.index ["lifecycle_state"], name: "index_payment_risk_events_on_lifecycle_state"
    t.index ["risk_kind"], name: "index_payment_risk_events_on_risk_kind"
    t.index ["stripe_dispute_id"], name: "index_payment_risk_events_on_stripe_dispute_id"
    t.index ["stripe_event_id"], name: "index_payment_risk_events_on_stripe_event_id"
    t.index ["stripe_payment_intent_id"], name: "index_payment_risk_events_on_stripe_payment_intent_id"
  end

  create_table "payments", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "amount_cents", null: false
    t.string "status", default: "pending", null: false
    t.string "stripe_payment_intent_id"
    t.string "stripe_transfer_id"
    t.datetime "held_at"
    t.datetime "released_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "currency", default: "usd", null: false
    t.string "transfer_group"
    t.index ["job_id"], name: "index_payments_on_job_id"
    t.index ["status"], name: "index_payments_on_status"
    t.index ["stripe_payment_intent_id"], name: "index_payments_on_stripe_payment_intent_id"
  end

  create_table "platform_settings", force: :cascade do |t|
    t.string "key", null: false
    t.json "value_json", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["key"], name: "index_platform_settings_on_key", unique: true
  end

  create_table "ratings", force: :cascade do |t|
    t.integer "job_id", null: false
    t.string "reviewer_type", null: false
    t.integer "reviewer_id", null: false
    t.string "reviewee_type", null: false
    t.integer "reviewee_id", null: false
    t.decimal "score", precision: 3, scale: 2
    t.text "comment"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.json "category_scores", default: {}
    t.boolean "would_hire_again"
    t.boolean "would_recommend"
    t.integer "on_time_status"
    t.boolean "request_again"
    t.boolean "would_work_again"
    t.boolean "payment_on_time"
    t.integer "job_description_match"
    t.datetime "review_window_expires_at"
    t.datetime "visible_at"
    t.integer "moderation_status", default: 0, null: false
    t.datetime "hidden_at"
    t.integer "hidden_by_user_id"
    t.text "moderation_notes"
    t.decimal "review_quality_weight", precision: 4, scale: 2, default: "1.0", null: false
    t.index ["hidden_by_user_id"], name: "index_ratings_on_hidden_by_user_id"
    t.index ["job_id", "reviewer_type"], name: "index_ratings_on_job_and_reviewer_type"
    t.index ["job_id"], name: "index_ratings_on_job_id"
    t.index ["moderation_status"], name: "index_ratings_on_moderation_status"
    t.index ["reviewee_type", "reviewee_id"], name: "index_ratings_on_reviewee"
    t.index ["reviewer_type", "reviewer_id"], name: "index_ratings_on_reviewer"
    t.index ["visible_at"], name: "index_ratings_on_visible_at"
  end

  create_table "referral_submissions", force: :cascade do |t|
    t.integer "referrer_user_id", null: false
    t.integer "referred_user_id"
    t.integer "crm_lead_id"
    t.string "first_name", null: false
    t.string "last_name", null: false
    t.string "cell_phone"
    t.string "referred_type", null: false
    t.string "email", null: false
    t.string "location"
    t.text "extra_info"
    t.datetime "reward_eligible_at"
    t.datetime "reward_issued_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["crm_lead_id"], name: "index_referral_submissions_on_crm_lead_id"
    t.index ["email"], name: "index_referral_submissions_on_email"
    t.index ["referred_type"], name: "index_referral_submissions_on_referred_type"
    t.index ["referred_user_id"], name: "index_referral_submissions_on_referred_user_id"
    t.index ["referrer_user_id"], name: "index_referral_submissions_on_referrer_user_id"
    t.index ["reward_eligible_at"], name: "index_referral_submissions_on_reward_eligible_at"
  end

  create_table "review_flags", force: :cascade do |t|
    t.integer "rating_id", null: false
    t.string "reason", null: false
    t.integer "risk_score", default: 0, null: false
    t.json "details", default: {}, null: false
    t.integer "status", default: 0, null: false
    t.integer "reviewed_by_id"
    t.datetime "reviewed_at"
    t.text "review_notes"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["rating_id"], name: "index_review_flags_on_rating_id"
    t.index ["reason"], name: "index_review_flags_on_reason"
    t.index ["reviewed_by_id"], name: "index_review_flags_on_reviewed_by_id"
    t.index ["status"], name: "index_review_flags_on_status"
  end

  create_table "saved_job_searches", force: :cascade do |t|
    t.integer "technician_profile_id", null: false
    t.string "keyword"
    t.string "location"
    t.string "skill_class"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "max_distance_miles"
    t.integer "min_hourly_rate_cents"
    t.integer "max_required_years_experience"
    t.text "required_certifications"
    t.index ["technician_profile_id", "keyword", "location", "skill_class", "max_distance_miles", "min_hourly_rate_cents", "max_required_years_experience", "required_certifications"], name: "index_saved_searches_on_tech_and_template_criteria", unique: true
    t.index ["technician_profile_id"], name: "index_saved_job_searches_on_technician_profile_id"
  end

  create_table "simulated_technician_markers", force: :cascade do |t|
    t.string "name", null: false
    t.decimal "latitude", precision: 10, scale: 7, null: false
    t.decimal "longitude", precision: 10, scale: 7, null: false
    t.string "trade_label"
    t.boolean "active", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  create_table "sms_delivery_logs", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "category", null: false
    t.string "destination", null: false
    t.text "message"
    t.string "status", default: "queued", null: false
    t.text "error_message"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "provider"
    t.string "provider_message_id"
    t.string "provider_conversation_id"
    t.index ["provider"], name: "index_sms_delivery_logs_on_provider"
    t.index ["provider_message_id"], name: "index_sms_delivery_logs_on_provider_message_id"
    t.index ["user_id"], name: "index_sms_delivery_logs_on_user_id"
  end

  create_table "stripe_setup_records", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "stripe_setup_intent_id", null: false
    t.string "stripe_customer_id"
    t.string "stripe_payment_method_id"
    t.string "payment_method_type"
    t.string "status", default: "requires_action", null: false
    t.string "error_message"
    t.json "metadata_json", default: {}, null: false
    t.datetime "succeeded_at"
    t.datetime "failed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["stripe_payment_method_id"], name: "index_stripe_setup_records_on_stripe_payment_method_id"
    t.index ["stripe_setup_intent_id"], name: "index_stripe_setup_records_on_stripe_setup_intent_id", unique: true
    t.index ["user_id", "status"], name: "index_stripe_setup_records_on_user_id_and_status"
    t.index ["user_id"], name: "index_stripe_setup_records_on_user_id"
  end

  create_table "stripe_webhook_events", force: :cascade do |t|
    t.string "stripe_event_id", null: false
    t.string "event_type"
    t.text "payload"
    t.datetime "processed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["stripe_event_id"], name: "index_stripe_webhook_events_on_stripe_event_id", unique: true
  end

  create_table "technician_activations", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "status", default: "new", null: false
    t.datetime "last_contacted_at"
    t.string "last_interaction_type"
    t.string "last_call_outcome"
    t.datetime "next_follow_up_at"
    t.string "current_availability", default: "unknown", null: false
    t.datetime "status_updated_at"
    t.integer "status_updated_by_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["current_availability"], name: "index_technician_activations_on_current_availability"
    t.index ["last_call_outcome"], name: "index_technician_activations_on_last_call_outcome"
    t.index ["last_contacted_at"], name: "index_technician_activations_on_last_contacted_at"
    t.index ["next_follow_up_at"], name: "index_technician_activations_on_next_follow_up_at"
    t.index ["status"], name: "index_technician_activations_on_status"
    t.index ["status_updated_by_id"], name: "index_technician_activations_on_status_updated_by_id"
    t.index ["user_id"], name: "index_technician_activations_on_user_id", unique: true
  end

  create_table "technician_assessment_results", force: :cascade do |t|
    t.integer "technician_profile_id", null: false
    t.integer "assessment_id", null: false
    t.integer "assessment_attempt_id", null: false
    t.integer "assessment_version_id", null: false
    t.string "selection_rule", default: "best_valid", null: false
    t.integer "score", null: false
    t.string "score_band_slug"
    t.string "score_band_label"
    t.boolean "passed"
    t.datetime "completed_at", null: false
    t.integer "attempts_count", default: 0, null: false
    t.integer "best_score"
    t.integer "latest_score"
    t.datetime "latest_completed_at"
    t.json "category_scores", default: [], null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assessment_attempt_id"], name: "index_technician_assessment_results_on_assessment_attempt_id"
    t.index ["assessment_id", "score"], name: "index_technician_assessment_results_on_assessment_and_score"
    t.index ["assessment_id"], name: "index_technician_assessment_results_on_assessment_id"
    t.index ["assessment_version_id"], name: "index_technician_assessment_results_on_assessment_version_id"
    t.index ["score"], name: "index_technician_assessment_results_on_score"
    t.index ["score_band_slug"], name: "index_technician_assessment_results_on_score_band_slug"
    t.index ["technician_profile_id", "assessment_id"], name: "index_technician_assessment_results_on_tech_and_assessment", unique: true
    t.index ["technician_profile_id"], name: "index_technician_assessment_results_on_technician_profile_id"
  end

  create_table "technician_follow_ups", force: :cascade do |t|
    t.integer "user_id", null: false
    t.integer "assigned_admin_id", null: false
    t.integer "created_by_id", null: false
    t.datetime "due_at", null: false
    t.string "status", default: "open", null: false
    t.text "description"
    t.datetime "completed_at"
    t.integer "technician_interaction_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["assigned_admin_id", "status"], name: "index_technician_follow_ups_on_assigned_admin_id_and_status"
    t.index ["assigned_admin_id"], name: "index_technician_follow_ups_on_assigned_admin_id"
    t.index ["created_by_id"], name: "index_technician_follow_ups_on_created_by_id"
    t.index ["status", "due_at"], name: "index_technician_follow_ups_on_status_and_due_at"
    t.index ["technician_interaction_id"], name: "index_technician_follow_ups_on_technician_interaction_id"
    t.index ["user_id", "status"], name: "index_technician_follow_ups_on_user_id_and_status"
    t.index ["user_id"], name: "index_technician_follow_ups_on_user_id"
  end

  create_table "technician_interactions", force: :cascade do |t|
    t.integer "user_id", null: false
    t.integer "author_id", null: false
    t.string "interaction_type", default: "note", null: false
    t.string "outcome"
    t.text "body"
    t.datetime "follow_up_at"
    t.datetime "occurred_at", null: false
    t.string "client_key"
    t.json "metadata", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["author_id"], name: "index_technician_interactions_on_author_id"
    t.index ["interaction_type"], name: "index_technician_interactions_on_interaction_type"
    t.index ["outcome"], name: "index_technician_interactions_on_outcome"
    t.index ["user_id", "client_key"], name: "index_technician_interactions_on_user_and_client_key", unique: true
    t.index ["user_id", "occurred_at"], name: "index_technician_interactions_on_user_and_occurred_at"
    t.index ["user_id"], name: "index_technician_interactions_on_user_id"
  end

  create_table "technician_onboardings", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "status", default: "not_started", null: false
    t.string "current_section"
    t.string "current_substep"
    t.json "completed_sections", default: [], null: false
    t.json "section_statuses", default: {}, null: false
    t.integer "onboarding_version", default: 1, null: false
    t.datetime "started_at"
    t.datetime "completed_at"
    t.datetime "last_activity_at"
    t.datetime "grandfathered_at"
    t.string "grandfather_reason"
    t.datetime "required_by_admin_at"
    t.integer "required_by_admin_id"
    t.datetime "assessment_prompt_sent_at"
    t.datetime "assessment_reminder_sent_at"
    t.boolean "welcome_banner_dismissed", default: false, null: false
    t.json "metadata", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["completed_at"], name: "index_technician_onboardings_on_completed_at"
    t.index ["required_by_admin_at"], name: "index_technician_onboardings_on_required_by_admin_at"
    t.index ["status"], name: "index_technician_onboardings_on_status"
    t.index ["user_id"], name: "index_technician_onboardings_on_user_id", unique: true
  end

  create_table "technician_profiles", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "trade_type"
    t.integer "experience_years"
    t.string "availability"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "stripe_account_id"
    t.text "bio"
    t.string "location"
    t.string "address"
    t.string "city"
    t.string "state"
    t.string "zip_code"
    t.string "country"
    t.decimal "latitude", precision: 10, scale: 7
    t.decimal "longitude", precision: 10, scale: 7
    t.string "membership_level", default: "basic", null: false
    t.integer "membership_fee_override_cents"
    t.decimal "commission_override_percent", precision: 5, scale: 2
    t.boolean "membership_fee_waived", default: false, null: false
    t.string "stripe_membership_subscription_id"
    t.string "membership_status"
    t.datetime "membership_current_period_end_at"
    t.string "phone"
    t.boolean "background_verified", default: false, null: false
    t.json "specialties", default: [], null: false
    t.boolean "stripe_charges_enabled", default: false, null: false
    t.boolean "stripe_payouts_enabled", default: false, null: false
    t.boolean "stripe_details_submitted", default: false, null: false
    t.string "stripe_transfers_capability_status"
    t.json "stripe_connect_requirements_due", default: {}
    t.datetime "stripe_connect_synced_at"
    t.string "pending_membership_level"
    t.string "skill_class"
    t.string "geocode_status"
    t.datetime "geocoded_at"
    t.string "place_id"
    t.json "trade_qualifications", default: [], null: false
    t.boolean "has_trade_credential"
    t.index ["geocode_status"], name: "index_technician_profiles_on_geocode_status"
    t.index ["membership_level"], name: "index_technician_profiles_on_membership_level"
    t.index ["stripe_membership_subscription_id"], name: "index_technician_profiles_on_stripe_membership_subscription_id", unique: true
    t.index ["user_id"], name: "index_technician_profiles_on_user_id"
  end

  create_table "time_entries", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "technician_profile_id", null: false
    t.integer "weekend_work_request_id"
    t.integer "submitted_by_user_id", null: false
    t.integer "approved_by_user_id"
    t.integer "status", default: 0, null: false
    t.datetime "worked_start_at", null: false
    t.datetime "worked_end_at", null: false
    t.date "worked_on_date", null: false
    t.decimal "worked_hours", precision: 6, scale: 2, null: false
    t.string "job_timezone", default: "UTC", null: false
    t.boolean "override_applied", default: false, null: false
    t.text "override_reason"
    t.integer "override_by_user_id"
    t.datetime "approved_at"
    t.datetime "paid_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["approved_by_user_id"], name: "index_time_entries_on_approved_by_user_id"
    t.index ["job_id", "status"], name: "index_time_entries_on_job_id_and_status"
    t.index ["job_id", "worked_on_date"], name: "index_time_entries_on_job_id_and_worked_on_date"
    t.index ["job_id"], name: "index_time_entries_on_job_id"
    t.index ["override_by_user_id"], name: "index_time_entries_on_override_by_user_id"
    t.index ["submitted_by_user_id"], name: "index_time_entries_on_submitted_by_user_id"
    t.index ["technician_profile_id"], name: "index_time_entries_on_technician_profile_id"
    t.index ["weekend_work_request_id"], name: "index_time_entries_on_weekend_work_request_id"
  end

  create_table "time_entry_pay_lines", force: :cascade do |t|
    t.integer "time_entry_id", null: false
    t.integer "job_id", null: false
    t.integer "base_hourly_rate_cents", null: false
    t.decimal "overtime_multiplier", precision: 3, scale: 1
    t.decimal "weekend_multiplier", precision: 3, scale: 1
    t.decimal "applied_multiplier", precision: 3, scale: 1, null: false
    t.integer "effective_hourly_rate_cents", null: false
    t.decimal "worked_hours", precision: 6, scale: 2, null: false
    t.integer "gross_pay_cents", null: false
    t.integer "premium_combination_rule", default: 0, null: false
    t.json "calculation_details", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["job_id"], name: "index_time_entry_pay_lines_on_job_id"
    t.index ["time_entry_id"], name: "index_time_entry_pay_lines_on_time_entry_id"
  end

  create_table "transfer_retry_authorization_audits", force: :cascade do |t|
    t.integer "job_payment_transaction_id", null: false
    t.integer "transfer_retry_authorization_id"
    t.integer "actor_user_id"
    t.string "actor_email"
    t.string "event", null: false
    t.text "reason"
    t.boolean "acknowledged_prior_timeout_risk"
    t.string "lookup_outcome"
    t.string "decision"
    t.string "final_outcome"
    t.json "metadata_json", default: {}, null: false
    t.datetime "created_at", null: false
    t.index ["created_at"], name: "idx_xfer_retry_audit_on_created"
    t.index ["job_payment_transaction_id"], name: "idx_xfer_retry_audit_on_txn"
    t.index ["transfer_retry_authorization_id"], name: "idx_xfer_retry_audit_on_auth"
  end

  create_table "transfer_retry_authorizations", force: :cascade do |t|
    t.integer "job_payment_transaction_id", null: false
    t.integer "granted_by_user_id"
    t.string "granted_by_email"
    t.text "reason", null: false
    t.boolean "acknowledged_prior_timeout_risk", default: false, null: false
    t.datetime "granted_at", null: false
    t.datetime "expires_at", null: false
    t.datetime "consumed_at"
    t.integer "consumed_by_user_id"
    t.string "status", default: "granted", null: false
    t.string "lookup_outcome_at_grant"
    t.string "token", null: false
    t.json "metadata_json", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["job_payment_transaction_id", "status"], name: "idx_xfer_retry_auth_on_txn_status"
    t.index ["job_payment_transaction_id"], name: "idx_xfer_retry_auth_on_txn"
    t.index ["token"], name: "idx_xfer_retry_auth_on_token", unique: true
  end

  create_table "user_login_events", force: :cascade do |t|
    t.integer "user_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "via_masquerade", default: false, null: false
    t.index ["user_id", "created_at"], name: "index_user_login_events_on_user_id_and_created_at"
    t.index ["user_id"], name: "index_user_login_events_on_user_id"
  end

  create_table "users", force: :cascade do |t|
    t.string "email"
    t.string "password_digest"
    t.integer "role"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "stripe_customer_id"
    t.string "password_reset_token"
    t.datetime "password_reset_sent_at"
    t.integer "company_profile_id"
    t.string "first_name"
    t.string "last_name"
    t.string "phone"
    t.datetime "password_set_at"
    t.string "password_set_by"
    t.boolean "email_notifications_enabled", default: true, null: false
    t.boolean "job_alert_notifications_enabled", default: true, null: false
    t.text "email_notification_preferences", default: "{\"messages\":true,\"job_lifecycle\":true,\"reviews\":true,\"membership_updates\":true}", null: false
    t.json "ui_preferences", default: {}, null: false
    t.string "ghl_contact_id"
    t.string "ghl_location_id"
    t.string "ghl_conversation_id"
    t.datetime "ghl_onboarded_at"
    t.string "phone_normalized"
    t.text "ghl_intake_contact_info"
    t.text "ghl_intake_references"
    t.boolean "admin_starred", default: false, null: false
    t.index ["admin_starred"], name: "index_users_on_admin_starred"
    t.index ["company_profile_id"], name: "index_users_on_company_profile_id"
    t.index ["ghl_contact_id"], name: "index_users_on_ghl_contact_id", unique: true
    t.index ["password_reset_token"], name: "index_users_on_password_reset_token", unique: true
    t.index ["password_set_by"], name: "index_users_on_password_set_by"
    t.index ["phone_normalized"], name: "index_users_on_phone_normalized"
  end

  create_table "verification_audit_logs", force: :cascade do |t|
    t.integer "user_id", null: false
    t.integer "actor_user_id", null: false
    t.string "entity_type", null: false
    t.bigint "entity_id", null: false
    t.string "action", null: false
    t.json "details", default: {}
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["action"], name: "index_verification_audit_logs_on_action"
    t.index ["actor_user_id"], name: "index_verification_audit_logs_on_actor_user_id"
    t.index ["created_at"], name: "index_verification_audit_logs_on_created_at"
    t.index ["entity_type", "entity_id"], name: "index_verification_audit_logs_on_entity_type_and_entity_id"
    t.index ["user_id"], name: "index_verification_audit_logs_on_user_id"
  end

  create_table "verification_badges", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "badge_type", null: false
    t.string "source_type"
    t.bigint "source_id"
    t.integer "status", default: 0, null: false
    t.datetime "earned_at"
    t.datetime "expires_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["expires_at"], name: "index_verification_badges_on_expires_at"
    t.index ["source_type", "source_id"], name: "index_verification_badges_on_source_type_and_source_id"
    t.index ["status"], name: "index_verification_badges_on_status"
    t.index ["user_id", "badge_type"], name: "index_verification_badges_on_user_id_and_badge_type", unique: true
    t.index ["user_id"], name: "index_verification_badges_on_user_id"
  end

  create_table "verification_profiles", force: :cascade do |t|
    t.integer "user_id", null: false
    t.boolean "email_verified", default: false, null: false
    t.boolean "phone_verified", default: false, null: false
    t.integer "identity_status", default: 0, null: false
    t.integer "background_status", default: 0, null: false
    t.integer "references_status", default: 0, null: false
    t.integer "licenses_status", default: 0, null: false
    t.integer "insurance_status", default: 0, null: false
    t.datetime "last_verified_at"
    t.integer "overall_completion_percentage", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_verification_profiles_on_user_id", unique: true
  end

  create_table "verification_references", force: :cascade do |t|
    t.integer "technician_user_id", null: false
    t.string "full_name", null: false
    t.string "email"
    t.string "phone"
    t.string "company_name"
    t.string "relationship"
    t.integer "status", default: 0, null: false
    t.string "request_token", null: false
    t.datetime "requested_at"
    t.datetime "responded_at"
    t.integer "reviewed_by_user_id"
    t.datetime "reviewed_at"
    t.text "review_notes"
    t.json "answers", default: {}
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "email_normalized"
    t.string "phone_normalized"
    t.index ["request_token"], name: "index_verification_references_on_request_token", unique: true
    t.index ["reviewed_by_user_id"], name: "index_verification_references_on_reviewed_by_user_id"
    t.index ["status"], name: "index_verification_references_on_status"
    t.index ["technician_user_id", "email_normalized"], name: "index_verification_references_on_tech_and_email_normalized", unique: true
    t.index ["technician_user_id", "phone_normalized"], name: "index_verification_references_on_tech_and_phone_normalized", unique: true
    t.index ["technician_user_id"], name: "index_verification_references_on_technician_user_id"
  end

  create_table "weekend_work_requests", force: :cascade do |t|
    t.integer "job_id", null: false
    t.integer "technician_profile_id", null: false
    t.integer "requested_by_user_id", null: false
    t.integer "status", default: 0, null: false
    t.date "requested_date", null: false
    t.datetime "requested_start_at", null: false
    t.datetime "requested_end_at", null: false
    t.decimal "estimated_hours", precision: 5, scale: 2, null: false
    t.decimal "applicable_multiplier", precision: 3, scale: 1, default: "1.0", null: false
    t.text "company_note"
    t.text "technician_response_note"
    t.datetime "responded_at"
    t.datetime "cancelled_at"
    t.datetime "completed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["job_id", "requested_date"], name: "index_weekend_work_requests_on_job_id_and_requested_date"
    t.index ["job_id", "status"], name: "index_weekend_work_requests_on_job_id_and_status"
    t.index ["job_id"], name: "index_weekend_work_requests_on_job_id"
    t.index ["requested_by_user_id"], name: "index_weekend_work_requests_on_requested_by_user_id"
    t.index ["technician_profile_id"], name: "index_weekend_work_requests_on_technician_profile_id"
  end

  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "ai_sms_sessions", "users"
  add_foreign_key "ai_sms_turns", "ai_sms_sessions"
  add_foreign_key "app_notifications", "users"
  add_foreign_key "assessment_answer_choices", "assessment_questions"
  add_foreign_key "assessment_attempt_category_results", "assessment_attempts"
  add_foreign_key "assessment_attempt_category_results", "assessment_categories"
  add_foreign_key "assessment_attempt_questions", "assessment_attempts"
  add_foreign_key "assessment_attempt_questions", "assessment_categories"
  add_foreign_key "assessment_attempt_questions", "assessment_questions"
  add_foreign_key "assessment_attempts", "assessment_versions"
  add_foreign_key "assessment_attempts", "assessments"
  add_foreign_key "assessment_attempts", "technician_profiles"
  add_foreign_key "assessment_attempts", "users"
  add_foreign_key "assessment_categories", "assessment_versions"
  add_foreign_key "assessment_questions", "assessment_categories"
  add_foreign_key "assessment_questions", "assessment_versions"
  add_foreign_key "assessment_versions", "assessments"
  add_foreign_key "background_check_acknowledgements", "users"
  add_foreign_key "background_check_acknowledgements", "users", column: "actor_user_id"
  add_foreign_key "background_check_intakes", "users"
  add_foreign_key "background_checks", "company_profiles"
  add_foreign_key "background_checks", "job_applications"
  add_foreign_key "background_checks", "jobs"
  add_foreign_key "background_checks", "users"
  add_foreign_key "company_profiles", "users"
  add_foreign_key "conversations", "company_profiles"
  add_foreign_key "conversations", "feedback_submissions"
  add_foreign_key "conversations", "jobs"
  add_foreign_key "conversations", "technician_profiles"
  add_foreign_key "conversations", "users", column: "assigned_to_id"
  add_foreign_key "coupon_assignments", "coupons"
  add_foreign_key "coupon_assignments", "users"
  add_foreign_key "coupon_assignments", "users", column: "assigned_by_id"
  add_foreign_key "crm_leads", "company_profiles", column: "linked_company_profile_id"
  add_foreign_key "crm_leads", "users", column: "linked_user_id"
  add_foreign_key "crm_notes", "crm_leads"
  add_foreign_key "crm_notes", "crm_notes", column: "parent_note_id"
  add_foreign_key "documents", "users", column: "reviewed_by_user_id"
  add_foreign_key "email_delivery_logs", "users"
  add_foreign_key "favorite_technicians", "company_profiles"
  add_foreign_key "favorite_technicians", "technician_profiles"
  add_foreign_key "feedback_submissions", "users"
  add_foreign_key "ghl_webhook_events", "users"
  add_foreign_key "job_alert_preferences", "users"
  add_foreign_key "job_applications", "jobs"
  add_foreign_key "job_applications", "technician_profiles"
  add_foreign_key "job_counter_offers", "company_profiles"
  add_foreign_key "job_counter_offers", "job_counter_offers", column: "parent_offer_id"
  add_foreign_key "job_counter_offers", "jobs"
  add_foreign_key "job_counter_offers", "technician_profiles"
  add_foreign_key "job_financial_revisions", "jobs"
  add_foreign_key "job_issue_reports", "jobs"
  add_foreign_key "job_issue_reports", "users"
  add_foreign_key "job_payment_transactions", "jobs"
  add_foreign_key "job_payment_transactions", "payments"
  add_foreign_key "job_templates", "company_profiles"
  add_foreign_key "job_templates", "users", column: "created_by_user_id"
  add_foreign_key "job_term_change_audits", "jobs"
  add_foreign_key "job_term_change_audits", "users", column: "actor_user_id"
  add_foreign_key "job_terminations", "job_applications"
  add_foreign_key "job_terminations", "jobs"
  add_foreign_key "job_terminations", "technician_profiles"
  add_foreign_key "job_terminations", "users", column: "initiated_by_user_id"
  add_foreign_key "jobs", "company_profiles"
  add_foreign_key "messages", "conversations"
  add_foreign_key "password_setup_challenges", "users"
  add_foreign_key "payment_risk_events", "job_payment_transactions"
  add_foreign_key "payment_risk_events", "jobs"
  add_foreign_key "payments", "jobs"
  add_foreign_key "ratings", "jobs"
  add_foreign_key "ratings", "users", column: "hidden_by_user_id"
  add_foreign_key "referral_submissions", "crm_leads"
  add_foreign_key "referral_submissions", "users", column: "referred_user_id"
  add_foreign_key "referral_submissions", "users", column: "referrer_user_id"
  add_foreign_key "review_flags", "ratings"
  add_foreign_key "review_flags", "users", column: "reviewed_by_id"
  add_foreign_key "saved_job_searches", "technician_profiles"
  add_foreign_key "sms_delivery_logs", "users"
  add_foreign_key "stripe_setup_records", "users"
  add_foreign_key "technician_activations", "users"
  add_foreign_key "technician_activations", "users", column: "status_updated_by_id"
  add_foreign_key "technician_assessment_results", "assessment_attempts"
  add_foreign_key "technician_assessment_results", "assessment_versions"
  add_foreign_key "technician_assessment_results", "assessments"
  add_foreign_key "technician_assessment_results", "technician_profiles"
  add_foreign_key "technician_follow_ups", "technician_interactions"
  add_foreign_key "technician_follow_ups", "users"
  add_foreign_key "technician_follow_ups", "users", column: "assigned_admin_id"
  add_foreign_key "technician_follow_ups", "users", column: "created_by_id"
  add_foreign_key "technician_interactions", "users"
  add_foreign_key "technician_interactions", "users", column: "author_id"
  add_foreign_key "technician_onboardings", "users"
  add_foreign_key "technician_onboardings", "users", column: "required_by_admin_id"
  add_foreign_key "technician_profiles", "users"
  add_foreign_key "time_entries", "jobs"
  add_foreign_key "time_entries", "technician_profiles"
  add_foreign_key "time_entries", "users", column: "approved_by_user_id"
  add_foreign_key "time_entries", "users", column: "override_by_user_id"
  add_foreign_key "time_entries", "users", column: "submitted_by_user_id"
  add_foreign_key "time_entries", "weekend_work_requests"
  add_foreign_key "time_entry_pay_lines", "jobs"
  add_foreign_key "time_entry_pay_lines", "time_entries"
  add_foreign_key "user_login_events", "users"
  add_foreign_key "users", "company_profiles"
  add_foreign_key "verification_audit_logs", "users"
  add_foreign_key "verification_audit_logs", "users", column: "actor_user_id"
  add_foreign_key "verification_badges", "users"
  add_foreign_key "verification_profiles", "users"
  add_foreign_key "verification_references", "users", column: "reviewed_by_user_id"
  add_foreign_key "verification_references", "users", column: "technician_user_id"
  add_foreign_key "weekend_work_requests", "jobs"
  add_foreign_key "weekend_work_requests", "technician_profiles"
  add_foreign_key "weekend_work_requests", "users", column: "requested_by_user_id"
end
