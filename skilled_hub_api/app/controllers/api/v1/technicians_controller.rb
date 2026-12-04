module Api
  module V1
    class TechniciansController < ApplicationController
      before_action :authenticate_user
      before_action :require_technician, only: [:profile]
      before_action :require_admin, only: [:merge]
      
      def index
        technicians = TechnicianProfile.includes(:user, technician_assessment_results: %i[assessment assessment_version])
        technicians = filter_by_query(technicians)
        technicians = filter_by_trade(technicians)
        technicians = filter_by_rating(technicians)
        technicians = filter_by_verification(technicians)
        technicians = filter_by_badges(technicians)
        technicians = filter_by_assessment(technicians)
        technicians = restrict_to_company_directory(technicians)
        render json: technicians, each_serializer: TechnicianProfileSerializer, status: :ok
      end
      
      def show
        technician = TechnicianProfile.find(params[:id])
        render json: technician, serializer: TechnicianProfileDetailSerializer, include: [:user, :documents, :ratings_received], status: :ok
      rescue ActiveRecord::RecordNotFound
        render json: { error: "Technician not found" }, status: :not_found
      end

      def create
        attrs = technician_params.to_h.with_indifferent_access
        technician = TechnicianProfile.new
        apply_client_coordinates!(technician, attrs)
        technician.assign_attributes(attrs)
        if technician.save
          render json: technician, serializer: TechnicianProfileSerializer, status: :created
        else
          render json: { errors: technician.errors.full_messages }, status: :unprocessable_entity
        end
      end

      def update
        technician = TechnicianProfile.find(params[:id])
        return render json: { error: 'Access denied' }, status: :forbidden unless technician.user_id == @current_user.id

        attrs = technician_params.to_h.with_indifferent_access
        apply_client_coordinates!(technician, attrs)
        avatar_changed = attach_profile_avatar!(technician)
        technician.assign_attributes(attrs.except(:avatar))
        technician.updated_at = Time.current if avatar_changed
        if technician.save
          render json: technician.reload, serializer: TechnicianProfileSerializer, status: :ok
        else
          render json: { errors: technician.errors.full_messages }, status: :unprocessable_entity
        end
      rescue ActiveRecord::RecordNotFound
        render json: { error: "Technician not found" }, status: :not_found
      end

      def destroy
        technician = TechnicianProfile.find(params[:id])
        technician.destroy
        head :no_content
      rescue ActiveRecord::RecordNotFound
        render json: { error: "Technician not found" }, status: :not_found
      end

      # POST /api/v1/technicians/:id/merge
      # Admin only: merges the source technician profile into a target technician profile.
      def merge
        current = TechnicianProfile.find(params[:id])
        selected = TechnicianProfile.find(params[:target_technician_profile_id])
        merge_direction = params[:merge_direction].to_s
        source, target =
          if merge_direction == "into_current"
            [selected, current]
          else
            [current, selected]
          end
        return render json: { error: "Target must be different from source" }, status: :unprocessable_entity if source.id == target.id

        now = Time.current
        ActiveRecord::Base.transaction do
          JobApplication.where(technician_profile_id: source.id).update_all(technician_profile_id: target.id, updated_at: now)
          Conversation.where(technician_profile_id: source.id).update_all(technician_profile_id: target.id, updated_at: now)
          Rating.where(reviewee_type: "TechnicianProfile", reviewee_id: source.id).update_all(reviewee_id: target.id, updated_at: now)
          Document.where(uploadable_type: "TechnicianProfile", uploadable_id: source.id).update_all(uploadable_id: target.id, updated_at: now)

          source.favorite_technician_entries.find_each do |fav|
            FavoriteTechnician.find_or_create_by!(
              company_profile_id: fav.company_profile_id,
              technician_profile_id: target.id
            )
          end
          source.favorite_technician_entries.delete_all

          source.saved_job_searches.find_each do |saved|
            SavedJobSearch.find_or_create_by!(
              technician_profile_id: target.id,
              keyword: saved.keyword,
              location: saved.location,
              skill_class: saved.skill_class
            )
          end
          source.saved_job_searches.delete_all

          source.destroy!
        end

        render json: {
          message: "Technician profile merged",
          source_technician_profile_id: source.id,
          target_technician_profile_id: target.id,
          merge_direction: merge_direction.presence || "into_target"
        }, status: :ok
      rescue ActiveRecord::RecordNotFound
        render json: { error: "Technician profile not found" }, status: :not_found
      end

      def profile
        profile = @current_user.technician_profile
        if profile
          profile.ensure_map_placement!
          payload = TechnicianProfileSerializer.new(profile.reload, scope: @current_user).as_json
          # Profile strength is informational only and never gates job access;
          # see TechnicianProfileStrength.
          payload[:profile_strength] = TechnicianProfileStrength.call(profile)
          render json: payload, status: :ok
        else
          render json: { error: "Technician profile not found" }, status: :not_found
        end
      end

      # GET /api/v1/technicians/:id/assessment_results
      # Company-facing read of a technician's designated public results.
      # Authorization and payload shape are owned by ProfileResultsPresenter so
      # this endpoint can never expose more than the profile serializers do.
      def assessment_results
        technician = TechnicianProfile.find(params[:id])
        presenter = Assessments::ProfileResultsPresenter.new(
          technician_profile: technician,
          viewer: @current_user
        )
        return render json: { error: "Access denied" }, status: :forbidden unless presenter.visible?

        render json: presenter.payload(include_categories: true), status: :ok
      rescue ActiveRecord::RecordNotFound
        render json: { error: "Technician not found" }, status: :not_found
      end

      private

      def technician_params
        params.permit(:trade_type, :skill_class, :experience_years, :availability, :bio, :phone, :location, :user_id,
                     :address, :city, :state, :zip_code, :country, :latitude, :longitude, :place_id, specialties: [],
                     trade_qualifications: [:trade_type, :skill_class, :experience_years])
      end

      def apply_client_coordinates!(technician, attrs)
        country = attrs[:country].presence || technician.country
        if CoordinateValidator.valid?(attrs[:latitude], attrs[:longitude], country: country)
          technician.client_coordinates_provided = true
        else
          technician.client_coordinates_provided = false
          attrs.delete(:latitude)
          attrs.delete(:longitude)
        end
      end

      def attach_profile_avatar!(record)
        return false unless params[:avatar].present?

        record.avatar.purge if record.avatar.attached?
        record.avatar.attach(params[:avatar])
        true
      end

      # Companies only discover active, fully verified technicians in their own trades.
      # Admins and other roles keep the unrestricted list.
      def restrict_to_company_directory(scope)
        return scope unless @current_user.company?

        company_profile = @current_user.company_profile
        scope = scope.where.not(user_id: TechnicianDirectoryEligibility.inactive_user_ids)
        visible_ids = TechnicianDirectoryEligibility.visible_profile_ids(scope.to_a, company_profile: company_profile)
        TechnicianProfile.where(id: visible_ids).includes(:user, technician_assessment_results: %i[assessment assessment_version])
      end

      def filter_by_query(scope)
        q = params[:q].to_s.strip
        return scope if q.blank?

        like = "%#{q.downcase}%"
        scope.joins(:user).where(
          "LOWER(COALESCE(technician_profiles.trade_type, '')) LIKE :q OR LOWER(COALESCE(technician_profiles.bio, '')) LIKE :q OR LOWER(COALESCE(users.first_name, '')) LIKE :q OR LOWER(COALESCE(users.last_name, '')) LIKE :q OR LOWER(COALESCE(users.email, '')) LIKE :q",
          q: like
        )
      end

      def filter_by_trade(scope)
        trade = params[:trade_type].to_s.strip
        return scope if trade.blank?

        scope.where("LOWER(technician_profiles.trade_type) = ?", trade.downcase)
      end

      def filter_by_rating(scope)
        min_rating = params[:min_rating].to_f
        return scope unless min_rating.positive?

        scoped = scope.joins("LEFT JOIN ratings ON ratings.reviewee_type = 'TechnicianProfile' AND ratings.reviewee_id = technician_profiles.id")
          .group("technician_profiles.id")
          .having("COALESCE(AVG(ratings.score), 0) >= ?", min_rating)
        TechnicianProfile.where(id: scoped.select(:id))
      end

      def filter_by_verification(scope)
        bool = ActiveModel::Type::Boolean.new
        if bool.cast(params[:background_verified])
          scope = scope.where(background_verified: true)
        end

        profile_ids = nil
        profile_ids = VerificationProfile.where(identity_status: :verified).pluck(:user_id) if bool.cast(params[:identity_verified])
        if bool.cast(params[:references_verified])
          refs = VerificationProfile.where(references_status: :verified).pluck(:user_id)
          profile_ids = profile_ids.nil? ? refs : profile_ids & refs
        end
        scope = scope.where(user_id: profile_ids) if profile_ids
        scope
      end

      def filter_by_badges(scope)
        cert = params[:certification].to_s.strip
        return scope if cert.blank?

        normalized = cert.downcase.gsub(/\s+/, "_")
        user_ids = VerificationBadge.active_now
          .where("LOWER(badge_type) = ? OR LOWER(badge_type) = ?", "cert_#{normalized}", normalized)
          .pluck(:user_id)
        scope.where(user_id: user_ids)
      end

      # Assessment filters operate on technician_assessment_results, the
      # denormalized projection of each technician's designated public result,
      # so every filter here is an indexed join rather than a scan of attempts.
      #
      # All filters are opt-in: with no assessment params, technicians without
      # assessments are returned exactly as before.
      def filter_by_assessment(scope)
        bool = ActiveModel::Type::Boolean.new
        results = TechnicianAssessmentResult.all
        applied = false

        if params[:assessment_slug].present?
          results = results.joins(:assessment).where(assessments: { slug: params[:assessment_slug].to_s.strip })
          applied = true
        end

        if params[:assessment_trade].present?
          results = results.for_trade(params[:assessment_trade])
          applied = true
        end

        if params[:min_assessment_score].present?
          results = results.min_score(params[:min_assessment_score])
          applied = true
        end

        if params[:assessment_band].present?
          results = results.for_band(params[:assessment_band])
          applied = true
        end

        if params[:assessment_category_slug].present? && params[:min_assessment_category_score].present?
          results = results
            .joins("INNER JOIN assessment_attempt_category_results acr " \
                   "ON acr.assessment_attempt_id = technician_assessment_results.assessment_attempt_id")
            .where("acr.category_slug = ? AND acr.score >= ?",
                   params[:assessment_category_slug].to_s.strip,
                   params[:min_assessment_category_score].to_i)
          applied = true
        end

        applied = true if bool.cast(params[:assessment_completed])
        return scope unless applied

        scope.where(id: results.select(:technician_profile_id))
      end
    end
  end
end 