# frozen_string_literal: true

module Api
  module V1
    module Admin
      class UsersController < ApplicationController
        include ActiveStorageUrlHelper

        before_action :authenticate_user
        before_action :require_admin

        # GET /api/v1/admin/users?q=&role=
        # role: all | technician | company (default all)
        def index
          scope = User.where(role: %i[technician company]).includes(
            :technician_activation,
            :technician_onboarding,
            technician_profile: { avatar_attachment: :blob },
            company_profile: { avatar_attachment: :blob },
            shared_company_profile: { avatar_attachment: :blob }
          ).order(:email)
          scope = filter_by_role(scope)
          scope = filter_by_search(scope)
          scope = filter_by_activation_pipeline(scope)
          scope = filter_by_guided_onboarding(scope)

          users = scope.to_a
          ids = users.map(&:id)
          since = 30.days.ago
          login_scope = UserLoginEvent.where(user_id: ids).where(via_masquerade: false)
          counts =
            login_scope
              .where("user_login_events.created_at >= ?", since)
              .group(:user_id)
              .count
          last_logins = login_scope.group(:user_id).maximum(:created_at)
          inventories = TechnicianVerificationInventory.preload_for(users)
          activations = users.each_with_object({}) do |user, hash|
            hash[user.id] = user.technician_activation if user.technician?
          end
          onboardings = TechnicianOnboardingReadiness.preload_for(
            users.select(&:technician?),
            inventories: inventories,
            activations: activations
          )
          sessions = AiSmsSession.live.where(user_id: ids).order(created_at: :desc, id: :desc)
          session_by_user = {}
          sessions.each { |session| session_by_user[session.user_id] ||= session }
          guided_enabled = TechnicianGuidedOnboarding.enabled?
          payload = users.map do |user|
            list_item(user).merge(
              logins_last_30_days: counts[user.id].to_i,
              last_login_at: last_logins[user.id]&.iso8601,
              verification: inventories[user.id],
              activation: activation_list_payload(user, activations[user.id], onboardings[user.id]),
              guided_onboarding: guided_onboarding_list_payload(user, enabled: guided_enabled),
              ai_sms_session: session_by_user[user.id]&.as_admin_json
            )
          end
          render json: {
            users: payload,
            activation_pipeline_counts: TechnicianActivationPipeline.counts
          }, status: :ok
        end

        # GET /api/v1/admin/users/:id?period=7d
        def show
          result = AdminUserDetail.call(user_id: params[:id].to_i, period: params[:period])
          if result[:error]
            status = result[:error] == "User not found" ? :not_found : :unprocessable_entity
            render json: { error: result[:error] }, status: status
          else
            render json: result, status: :ok
          end
        end

        # POST /api/v1/admin/users/:id/sms
        def send_sms
          user = User.includes(:technician_profile, :company_profile).find_by(id: params[:id])
          return render json: { error: "User not found" }, status: :not_found unless user
          return render json: { error: "User is an admin account" }, status: :unprocessable_entity if user.admin?

          outcome = Ghl::SmsSender.call(
            user: user,
            message: params[:message],
            context: params[:context].presence || "admin_manual"
          )
          render json: outcome.as_json, status: outcome.http_status || :unprocessable_entity
        end

        # POST /api/v1/admin/users — JSON or multipart (company + logo)
        def create
          role = params[:role].to_s
          begin
            case role
            when "company"
              result =
                if params[:company_profile_id].present?
                  AdminAccountProvisioner.provision_company_login!(
                    email: params[:email],
                    company_profile_id: params[:company_profile_id],
                    phone: params[:phone],
                    first_name: params[:first_name],
                    last_name: params[:last_name],
                    password: params[:password],
                    password_confirmation: params[:password_confirmation]
                  )
                else
                  AdminAccountProvisioner.provision_company!(
                    email: params[:email],
                    company_name: params[:company_name],
                    industry: params[:industry],
                    service_trades: parse_service_trades_param,
                    bio: params[:bio],
                    state: params[:state],
                    electrical_license_number: params[:electrical_license_number],
                    website_url: params[:website_url],
                    facebook_url: params[:facebook_url],
                    instagram_url: params[:instagram_url],
                    linkedin_url: params[:linkedin_url],
                    service_cities: parse_service_cities_param,
                    logo: params[:logo],
                    contact_name: params[:contact_name],
                    phone: params[:phone],
                    first_name: params[:first_name],
                    last_name: params[:last_name],
                    password: params[:password],
                    password_confirmation: params[:password_confirmation]
                  )
                end
            when "technician"
              result = AdminAccountProvisioner.provision_technician!(
                email: params[:email],
                trade_type: params[:trade_type],
                skill_class: params[:skill_class],
                location: params[:location],
                address: params[:address],
                city: params[:city],
                state: params[:state],
                zip_code: params[:zip_code],
                country: params[:country],
                experience_years: params[:experience_years],
                availability: params[:availability],
                bio: params[:bio],
                phone: params[:phone],
                first_name: params[:first_name],
                last_name: params[:last_name],
                password: params[:password],
                password_confirmation: params[:password_confirmation]
              )
            else
              return render json: { errors: ["role must be company or technician"] }, status: :unprocessable_entity
            end
          rescue AdminAccountProvisioner::Error => e
            return render json: { errors: [e.message] }, status: :unprocessable_entity
          end

          user = result[:user]
          profile = result[:profile]
          payload =
            if role == "company"
              {
                user: UserSerializer.new(user).as_json,
                company_profile: profile.as_json(
                  only: %i[
                    id company_name industry location bio phone website_url facebook_url instagram_url linkedin_url
                    service_cities service_trades state electrical_license_number user_id created_at updated_at
                  ]
                ).merge("avatar_url" => profile_avatar_url(profile))
              }
            else
              {
                user: UserSerializer.new(user).as_json,
                technician_profile: profile.as_json(
                  only: %i[id trade_type skill_class location experience_years availability bio user_id created_at updated_at]
                )
              }
            end

          render json: payload, status: :created
        rescue ActiveRecord::RecordInvalid => e
          render json: { errors: e.record.errors.full_messages }, status: :unprocessable_entity
        end

        # POST /api/v1/admin/users/:id/password_setup
        # Generates a new password setup link and optionally emails it.
        def password_setup
          user = provisioned_user!
          return if user.nil?
          user.generate_password_reset_token!
          send_email = ActiveModel::Type::Boolean.new.cast(params.fetch(:send_email, true))

          if send_email
            MailDelivery.safe_deliver do
              UserMailer.admin_account_setup_email(user).deliver_now
            end
          end

          render json: {
            message: send_email ? "Password setup email sent" : "Password setup link generated",
            reset_url: frontend_reset_password_url(user.password_reset_token),
            expires_in_hours: (User::PASSWORD_RESET_EXPIRY / 1.hour).to_i
          }, status: :ok
        end

        # PATCH /api/v1/admin/users/:id/password
        # Directly sets a new password for a provisioned account.
        def set_password
          user = provisioned_user!
          return if user.nil?
          password = params[:password].to_s
          password_confirmation = params[:password_confirmation].to_s

          unless PasswordStrength.valid?(password)
            return render json: { errors: [PasswordStrength::REQUIREMENT_TEXT] }, status: :unprocessable_entity
          end

          user.password = password
          user.password_confirmation = password_confirmation
          user.password_set_actor = "admin"
          if user.save
            user.clear_password_reset_token!
            render json: { message: "Password updated for #{user.email}" }, status: :ok
          else
            render json: { errors: user.errors.full_messages }, status: :unprocessable_entity
          end
        end

        # PATCH /api/v1/admin/users/:id/admin_star
        # Marks a technician as a personal admin focus (spoken with / worth helping).
        def admin_star
          user = User.find_by(id: params[:id])
          return render json: { error: "User not found" }, status: :not_found unless user
          return render json: { errors: ["Only technician accounts can be starred"] }, status: :unprocessable_entity unless user.technician?

          starred =
            if params.key?(:admin_starred)
              ActiveModel::Type::Boolean.new.cast(params[:admin_starred])
            else
              !user.admin_starred?
            end

          user.update!(admin_starred: starred)
          render json: {
            message: starred ? "Technician starred" : "Star removed",
            user: list_item(user.reload)
          }, status: :ok
        rescue ActiveRecord::RecordInvalid => e
          render json: { errors: e.record.errors.full_messages }, status: :unprocessable_entity
        end

        # PATCH /api/v1/admin/users/:id/company_membership
        # Links a company contact account to an existing company profile.
        def company_membership
          user = provisioned_user!
          return if user.nil?
          return render json: { errors: ["Only company users can be linked"] }, status: :unprocessable_entity unless user.company?

          profile_id = params[:company_profile_id].to_i
          profile = CompanyProfile.find_by(id: profile_id)
          return render json: { errors: ["Company profile not found"] }, status: :not_found unless profile

          user.update!(company_profile_id: profile.id)
          sync_company_user_to_crm_contacts(user, company_profile: profile)
          render json: {
            message: "Company membership updated",
            user: list_item(user.reload),
            company_profile: {
              id: profile.id,
              company_name: profile.company_name
            }
          }, status: :ok
        rescue ActiveRecord::RecordInvalid => e
          render json: { errors: e.record.errors.full_messages }, status: :unprocessable_entity
        end

        # PATCH /api/v1/admin/users/:id/profile
        # Updates company or technician profile fields (admin only).
        def update_profile
          user = provisioned_user!
          return if user.nil?

          p_user = user_admin_params
          user_attrs = {}
          %i[first_name last_name email].each do |k|
            next unless p_user.key?(k)

            v = p_user[k]
            cleaned = v.is_a?(String) ? v.strip.presence : v
            cleaned = cleaned.downcase if k == :email && cleaned.is_a?(String)
            user_attrs[k] = cleaned
          end
          if p_user.key?(:account_phone)
            v = p_user[:account_phone]
            user_attrs[:phone] = v.is_a?(String) ? v.strip.presence : v
          end

          if user.company?
            user.update!(user_attrs) if user_attrs.any?
            cp = user.company_profile
            return render json: { errors: ["Company profile not found"] }, status: :not_found unless cp

            unless cp.update(company_profile_admin_params)
              return render json: { errors: cp.errors.full_messages }, status: :unprocessable_entity
            end
          elsif user.technician?
            result = AdminTechnicianProfileUpdater.call(user: user, params: params, user_attrs: user_attrs)
            unless result[:ok]
              return render json: { errors: result[:errors] }, status: :unprocessable_entity
            end
          else
            user.update!(user_attrs) if user_attrs.any?
            return render json: { errors: ["This account has no editable profile"] }, status: :unprocessable_entity
          end

          if user.company? && params.key?(:job_alert_trade_label)
            label = params.permit(:job_alert_trade_label)[:job_alert_trade_label].to_s.strip
            pref = user.job_alert_preference || JobAlertDispatcher.default_preference_for(user)
            pref.update!(trade_label: label.presence)
          end

          sync_company_user_to_crm_contacts(user) if user.company?
          detail = AdminUserDetail.call(user_id: user.id, period: params[:period].presence || "30d")
          render json: detail.merge(message: "Profile updated"), status: :ok
        rescue ActiveRecord::RecordInvalid => e
          render json: { errors: e.record.errors.full_messages }, status: :unprocessable_entity
        end

        # POST /api/v1/admin/users/:id/ensure_profile
        # Creates a missing technician/company profile and links it.
        def ensure_profile
          user = provisioned_user!
          return if user.nil?

          profile =
            if user.company?
              ensure_company_profile_for(user)
            elsif user.technician?
              user.technician_profile || TechnicianProfile.create!(user_id: user.id)
            else
              return render json: { errors: ["This account has no editable profile"] }, status: :unprocessable_entity
            end

          render json: {
            message: "Profile is ready",
            profile_type: user.company? ? "company" : "technician",
            profile_id: profile.id
          }, status: :ok
        rescue ActiveRecord::RecordInvalid => e
          render json: { errors: e.record.errors.full_messages }, status: :unprocessable_entity
        end

        # PATCH /api/v1/admin/users/:id/membership_pricing
        def membership_pricing
          user = provisioned_user!
          return if user.nil?

          profile =
            if user.company?
              user.company_profile
            elsif user.technician?
              user.technician_profile
            end
          return render json: { errors: ["Membership profile not found"] }, status: :not_found if profile.blank?

          attrs = {}
          if params.key?(:membership_level)
            aud = user.company? ? :company : :technician
            level = MembershipPolicy.normalized_level(params[:membership_level], audience: aud)
            unless MembershipPolicy.level_valid?(level, audience: aud)
              allowed = MembershipPolicy.slugs_for_audience(aud).join(", ")
              return render json: { errors: ["membership_level must be one of: #{allowed}"] }, status: :unprocessable_entity
            end
            attrs[:membership_level] = level
          end
          if params.key?(:membership_fee_override_cents)
            value = params[:membership_fee_override_cents]
            attrs[:membership_fee_override_cents] = value.present? ? value.to_i : nil
          end
          if params.key?(:commission_override_percent)
            value = params[:commission_override_percent]
            parsed = value.present? ? value.to_f : nil
            # Legacy 0 meant "use the chart"; do not persist a zero override.
            attrs[:commission_override_percent] = parsed.nil? || parsed.zero? ? nil : parsed
          end
          if params.key?(:membership_fee_waived)
            attrs[:membership_fee_waived] = ActiveModel::Type::Boolean.new.cast(params[:membership_fee_waived])
          end
          if user.company? && params.key?(:job_funding_waived)
            attrs[:job_funding_waived] = ActiveModel::Type::Boolean.new.cast(params[:job_funding_waived])
          end

          profile.update!(attrs) if attrs.any?

          if user.company? && params.key?(:ach_payments_enabled)
            AchAccess.set_company!(
              profile.reload,
              enabled: params[:ach_payments_enabled],
              actor: @current_user,
              source: "admin_membership_pricing"
            )
          end

          render json: {
            message: "Membership pricing updated",
            user: list_item(user.reload),
            membership: membership_payload(user: user, profile: profile.reload)
          }, status: :ok
        rescue ActiveRecord::RecordInvalid => e
          render json: { errors: e.record.errors.full_messages }, status: :unprocessable_entity
        end

        # DELETE /api/v1/admin/users/:id
        def destroy
          target = User.find_by(id: params[:id].to_i)
          if target.present? && target.id == @current_user.id
            return render json: { errors: ["Cannot delete your own account"] }, status: :unprocessable_entity
          end

          user = provisioned_user!
          return if user.nil?

          owned_profile = CompanyProfile.find_by(user_id: user.id)
          if owned_profile.present?
            others_linked =
              User.where(company_profile_id: owned_profile.id).where.not(id: user.id).exists?
            if others_linked
              return render json: {
                errors: [
                  "Cannot delete this account while other company logins are linked to the same company profile. Remove or reassign those users first."
                ]
              }, status: :unprocessable_entity
            end
          end

          ActiveRecord::Base.transaction do
            user.destroy!
          end
          head :no_content
        rescue ActiveRecord::InvalidForeignKey, ActiveRecord::DeleteRestrictionError => e
          Rails.logger.warn("Admin user destroy failed: #{e.class}: #{e.message}")
          render json: { errors: ["Unable to delete this user due to related records."] }, status: :unprocessable_entity
        rescue ActiveRecord::RecordNotDestroyed => e
          Rails.logger.warn("Admin user destroy failed: #{e.class}: #{e.message}")
          render json: { errors: ["Unable to delete this user."] }, status: :unprocessable_entity
        end

        private

        def company_profile_admin_params
          params.permit(
            :company_name, :industry, :location, :bio, :phone,
            :website_url, :facebook_url, :instagram_url, :linkedin_url,
            :state, :electrical_license_number,
            service_cities: [],
            service_trades: []
          )
        end

        def user_admin_params
          # Technician job alerts follow technician_profiles.trade_type automatically.
          # account_phone maps to users.phone (see update_profile); distinct from company_profile :phone.
          params.permit(:first_name, :last_name, :email, :account_phone)
        end

        def technician_profile_admin_params
          p = params.permit(
            :trade_type,
            :skill_class,
            :location,
            :availability,
            :bio,
            :phone,
            :experience_years,
            :address,
            :city,
            :state,
            :zip_code,
            :country,
            :latitude,
            :longitude,
            :place_id,
            :background_verified
          )
          if p.key?(:experience_years)
            raw = p[:experience_years]
            p[:experience_years] = raw.present? ? raw.to_i : nil
          end
          if p.key?(:background_verified)
            p[:background_verified] = ActiveModel::Type::Boolean.new.cast(p[:background_verified])
          end
          p
        end

        def provisioned_user!
          user = User.find_by(id: params[:id].to_i)
          if user.blank? || user.admin?
            render json: { errors: ["User not found"] }, status: :not_found
            return
          end
          user
        end

        def ensure_company_profile_for(user)
          profile = user.company_profile || CompanyProfile.create!(user_id: user.id)
          if user.company_profile_id != profile.id
            user.update_column(:company_profile_id, profile.id)
          end
          profile
        end

        def frontend_reset_password_url(token)
          base = ENV.fetch("FRONTEND_URL", "http://localhost:5173").chomp("/")
          "#{base}/reset-password?token=#{CGI.escape(token)}"
        end

        def profile_avatar_url(profile)
          return nil unless profile&.respond_to?(:avatar)

          absolute_blob_url(profile.avatar)
        end

        def parse_service_cities_param
          raw = params[:service_cities]
          return [] if raw.blank?

          if raw.is_a?(Array)
            return raw.map(&:to_s).map(&:strip).reject(&:blank?).uniq
          end

          if raw.is_a?(ActionController::Parameters)
            return raw.to_unsafe_h.sort_by { |k, _| k.to_s.to_i }.map { |_, v| v.to_s.strip }.reject(&:blank?).uniq
          end

          if raw.is_a?(String)
            begin
              parsed = JSON.parse(raw)
              return parsed.is_a?(Array) ? parsed.map(&:to_s).map(&:strip).reject(&:blank?).uniq : []
            rescue JSON::ParserError
              return raw.split(",").map(&:strip).reject(&:blank?).uniq
            end
          end

          []
        end

        def parse_service_trades_param
          raw = params[:service_trades]
          values =
            case raw
            when Array
              raw
            when ActionController::Parameters
              raw.to_unsafe_h.sort_by { |k, _| k.to_s.to_i }.map { |_, v| v }
            when String
              begin
                parsed = JSON.parse(raw)
                parsed.is_a?(Array) ? parsed : raw.split(",")
              rescue JSON::ParserError
                raw.split(",")
              end
            else
              []
            end

          normalized = values.map { |value| TradeCatalog.normalized_label(value) }.compact.uniq
          fallback = TradeCatalog.normalized_label(params[:industry])
          if normalized.blank? && fallback.present?
            normalized = [fallback]
          end
          normalized
        end

        def filter_by_role(scope)
          case params[:role].to_s
          when "technician"
            scope.where(role: :technician)
          when "company"
            scope.where(role: :company)
          else
            scope
          end
        end

        def filter_by_search(scope)
          AdminUserSearch.apply(scope, params[:q])
        end

        def list_item(user)
          company_name = user.company_profile&.company_name
          membership_profile = user.company? ? user.company_profile : user.technician_profile
          tech_profile = user.technician_profile
          company_profile = user.company_profile
          city, state = resolved_city_state(user)
          latitude, longitude = technician_list_coordinates(tech_profile)
          user_name = [user.first_name, user.last_name].map(&:to_s).map(&:strip).reject(&:blank?).join(" ")
          {
            id: user.id,
            email: user.email,
            first_name: user.first_name,
            last_name: user.last_name,
            phone: user.phone.presence || tech_profile&.phone.presence || company_profile&.phone,
            zip_code: tech_profile&.zip_code,
            latitude: latitude,
            longitude: longitude,
            city: city,
            state: state,
            location: UsAddress.strip_country(tech_profile&.location.presence || company_profile&.location),
            service_cities: user.company? ? Array(company_profile&.service_cities) : nil,
            user_name: user_name.presence,
            role: user.role,
            created_at: user.created_at&.iso8601,
            label: user_list_label(user),
            company_name: company_name,
            technician_profile_id: tech_profile&.id,
            company_profile_id: company_profile&.id,
            membership_level: membership_profile&.membership_level,
            membership_status: membership_profile&.membership_status,
            skill_class: tech_profile&.skill_class,
            experience_years: tech_profile&.experience_years,
            admin_starred: user.technician? ? !!user.admin_starred : false,
            avatar_url: profile_avatar_url(user.technician? ? tech_profile : company_profile),
            avatar_updated_at: (user.technician? ? tech_profile : company_profile)&.updated_at&.iso8601,
            profile_availability: tech_profile&.availability
          }
        end

        def activation_list_payload(user, activation, onboarding)
          return nil unless user.technician?

          {
            status: activation&.status || "new",
            last_contacted_at: activation&.last_contacted_at&.iso8601,
            last_interaction_type: activation&.last_interaction_type,
            last_call_outcome: activation&.last_call_outcome,
            next_follow_up_at: activation&.next_follow_up_at&.iso8601,
            current_availability: activation&.current_availability || "unknown",
            onboarding_complete: onboarding ? !!onboarding[:complete] : nil,
            onboarding_blockers: onboarding ? Array(onboarding[:blocker_labels]) : [],
            onboarding_blocker_keys: onboarding ? Array(onboarding[:blocker_keys]) : [],
            onboarding_percent: onboarding&.dig(:percent)
          }
        end

        # Cheap list payload derived only from the preloaded technician_onboarding
        # row. The full TechnicianOnboardingProgress.summary_for does a
        # find_or_create write, a non-preloaded verification inventory (3 queries),
        # assessment/catalog and job-alert lookups, and PlatformSetting reads —
        # per user, for 400+ rows. The list UI only uses `status` (tab counts /
        # filters); the detail page loads the full summary for one user.
        def guided_onboarding_list_payload(user, enabled: nil)
          return nil unless user.technician?

          record = user.technician_onboarding
          enabled = TechnicianGuidedOnboarding.enabled? if enabled.nil?
          sections = %w[profile verification notifications billing membership]
          completed = Array(record&.completed_sections).map(&:to_s) & sections
          sections_complete = completed.size
          required =
            if !enabled || record.blank?
              false
            elsif record.required_by_admin_at.present?
              true
            elsif record.status == "completed" && record.completed_at.present?
              false
            else
              true
            end
          {
            status: record&.status.presence || "not_started",
            required: required,
            percent: ((sections_complete.to_f / sections.size) * 100).round,
            current_section: record&.current_section.presence || "welcome",
            completed_at: record&.completed_at&.iso8601,
            last_activity_at: record&.last_activity_at&.iso8601,
            grandfathered: record&.grandfathered_at.present?,
            required_by_admin: record&.required_by_admin_at.present?,
            sections_complete: sections_complete,
            sections_total: sections.size
          }
        rescue StandardError => e
          Rails.logger.warn("guided_onboarding_list_payload user=#{user.id}: #{e.class} #{e.message}")
          nil
        end

        def filter_by_activation_pipeline(scope)
          pipeline = params[:activation_pipeline].to_s.strip
          return scope if pipeline.blank?
          return scope unless TechnicianActivationPipeline::SCOPES.include?(pipeline)

          ids = TechnicianActivationPipeline.user_ids_for(pipeline)
          scope.where(id: ids)
        end

        def filter_by_guided_onboarding(scope)
          filter = params[:guided_onboarding].to_s.strip
          return scope if filter.blank?

          case filter
          when "not_started"
            scope.technician.left_outer_joins(:technician_onboarding)
              .where("technician_onboardings.id IS NULL OR technician_onboardings.status = ?", "not_started")
          when "in_progress"
            scope.technician.joins(:technician_onboarding).where(technician_onboardings: { status: "in_progress" })
          when "completed"
            scope.technician.joins(:technician_onboarding)
              .where(technician_onboardings: { status: "completed" })
              .where(technician_onboardings: { required_by_admin_at: nil })
          when "awaiting_verification"
            # Technicians with incomplete CRM verification readiness.
            tech_ids = User.technician.pluck(:id)
            inventories = TechnicianVerificationInventory.preload_for(User.where(id: tech_ids).includes(:technician_profile))
            awaiting = inventories.select { |_id, inv| inv && (inv[:pending] || inv[:technician_actionable]) }.keys
            scope.where(id: awaiting)
          when "outstanding_assessments"
            # Technicians who completed onboarding but still have incomplete assessments.
            completed_ids = TechnicianOnboarding.where(status: "completed").where(required_by_admin_at: nil).pluck(:user_id)
            outstanding = User.where(id: completed_ids).includes(technician_profile: :technician_assessment_results).select do |u|
              next false unless u.technician_profile

              progress = TechnicianOnboardingProgress.for(u)
              progress.dig(:assessments, :incomplete_count).to_i.positive?
            end.map(&:id)
            scope.where(id: outstanding)
          else
            scope
          end
        end

        def membership_payload(user:, profile:)
          monthly_fee_cents =
            if user.company?
              MembershipPolicy.company_monthly_fee_cents(profile)
            else
              MembershipPolicy.technician_monthly_fee_cents(profile)
            end

          commission_percent =
            if user.company?
              MembershipPolicy.company_commission_percent(profile)
            else
              MembershipPolicy.technician_commission_percent(profile)
            end

          {
            membership_level: profile.membership_level,
            monthly_fee_cents: monthly_fee_cents,
            commission_percent: commission_percent,
            membership_fee_override_cents: profile.membership_fee_override_cents,
            commission_override_percent: profile.commission_override_percent,
            membership_fee_waived: profile.membership_fee_waived,
            job_funding_waived: user.company? ? !!profile.try(:job_funding_waived) : nil,
            ach_payments_enabled: user.company? ? !!profile.try(:ach_payments_enabled) : nil,
            effective_ach_payments_enabled: user.company? ? AchAccess.allowed?(profile) : nil,
            membership_status: profile.membership_status,
            membership_current_period_end_at: profile.membership_current_period_end_at,
            active_coupon_assignment: serialize_coupon_assignment(user)
          }
        end

        def serialize_coupon_assignment(user)
          assignment = CouponApplicationService.resolve_active_assignment(user: user)
          return nil if assignment.blank?

          {
            coupon_id: assignment.coupon_id,
            coupon_code: assignment.coupon&.code,
            status: assignment.status,
            starts_at: assignment.starts_at,
            expires_at: assignment.expires_at,
            auto_renew: assignment.auto_renew
          }
        end

        def technician_list_coordinates(profile)
          return [nil, nil] unless profile

          pair = CoordinateValidator.pair(
            profile.latitude,
            profile.longitude,
            country: profile.country.presence || "United States"
          )
          return [pair.latitude, pair.longitude] if pair.valid?

          UsZipLookup.coordinates_for(profile.zip_code) || [nil, nil]
        end

        def resolved_city_state(user)
          if user.technician?
            tp = user.technician_profile
            city = tp&.city.to_s.strip.presence
            state = tp&.state.to_s.strip.presence
            if tp&.zip_code.present? && (city.blank? || state.blank?)
              place = UsZipLookup.place_for(tp.zip_code)
              city ||= place&.dig(:city)
              state ||= place&.dig(:state)
            end
            if (city.blank? || state.blank?) && tp&.location.present?
              parsed = UsAddress.parse_city_state(tp.location)
              city ||= parsed[:city]
              state ||= parsed[:state]
            end
            [city, UsAddress.state_abbreviation(state).presence || state]
          else
            cp = user.company_profile
            state = cp&.state.to_s.strip.presence
            parsed = UsAddress.parse_city_state(cp&.location)
            city = parsed[:city]
            state ||= parsed[:state]
            if city.blank?
              cities = Array(cp&.service_cities).map { |c| c.to_s.strip }.reject(&:blank?)
              city = cities.first
            end
            [city, UsAddress.state_abbreviation(state).presence || state]
          end
        end

        def user_list_label(user)
          if user.company?
            user.company_profile&.company_name.presence || "Company"
          elsif user.technician?
            user.technician_profile&.trade_type.presence || "Technician"
          else
            user.role
          end
        end

        def sync_company_user_to_crm_contacts(user, company_profile: nil)
          CrmCompanyContactSync.sync_user_safely!(user: user, company_profile: company_profile)
        end
      end
    end
  end
end
