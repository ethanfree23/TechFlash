Rails.application.routes.draw do
  # Health check endpoint (useful for uptime monitors)
  get "up" => "rails/health#show", as: :rails_health_check

  # API routes
  namespace :api do
    namespace :v1 do
      get "meta", to: "meta#show"
      post "sessions", to: "sessions#create"
      post "auth/login", to: "sessions#create"
      post "auth/register", to: "users#create"
      post "password_resets", to: "password_resets#create"
      patch "password_resets", to: "password_resets#update"
      post "auth/password_setup/start", to: "password_setup#start"
      post "auth/password_setup/verify", to: "password_setup#verify"
      post "auth/password_setup/complete", to: "password_setup#complete"
      post "auth/password-setup/start", to: "password_setup#start"
      post "auth/password-setup/verify", to: "password_setup#verify"
      post "auth/password-setup/complete", to: "password_setup#complete"
      get "public/jobs/:share_token", to: "public_jobs#show", constraints: { share_token: %r{[^/]+} }
      post "marketing_leads", to: "marketing_leads#create"
      get "membership_tier_configs", to: "membership_tier_configs#index"
      get "licensing_settings", to: "licensing_settings#show"
      get 'technicians/profile', to: 'technicians#profile'
      get 'company_profiles/profile', to: 'company_profiles#profile'
      patch 'users/me', to: 'users#update_me'
      delete 'users/me', to: 'users#destroy_me'
      get 'users/me/login_history', to: 'users#login_history'
      get 'users/blocks', to: 'users#blocked_users'
      post 'users/blocks', to: 'users#block_user'
      delete 'users/blocks/:id', to: 'users#unblock_user'
      get 'feedback', to: 'feedback_submissions#index'
      post 'feedback', to: 'feedback_submissions#create'
      get 'address_suggestions', to: 'addresses#suggestions'
      get 'address_resolve', to: 'addresses#resolve'
      get 'zip_lookup', to: 'addresses#zip_lookup'
      get 'tech_presence_markers', to: 'tech_presence_markers#index'
      resources :users
      resources :jobs do
        collection do
          get :locations
        end
        member do
          patch :claim
          patch :deny
          patch :finish
          patch :extend
          patch :terminate
          get :termination_preview
          post :confirm_funding
          get :fund_preview
          post :fund
          post :unpublish
          get :schedule_availability
        end
        resources :counter_offers, only: [:index, :create], controller: :job_counter_offers
        resources :weekend_work_requests, only: [:index, :create, :update]
        resources :time_entries, only: [:index, :create] do
          member do
            patch :approve
            patch :reject
          end
        end
      end
      resources :counter_offers, only: [] do
        member do
          patch :accept, controller: :job_counter_offers
          patch :decline, controller: :job_counter_offers
          patch :counter, controller: :job_counter_offers
        end
      end
      resources :job_templates, only: %i[index show create update destroy] do
        member do
          post :apply
        end
      end
      post 'stripe/webhook', to: 'stripe_webhooks#create'
      get 'settings/payment_methods', to: 'settings#payment_methods'
      post 'settings/create_setup_intent', to: 'settings#create_setup_intent'
      post 'settings/set_default_payment_method', to: 'settings#set_default_payment_method'
      delete 'settings/payment_methods/:id', to: 'settings#destroy_payment_method'
      post 'settings/create_connect_account_link', to: 'settings#create_connect_account_link'
      resource :membership, only: %i[show update], controller: :memberships
      resources :job_applications do
        member do
          patch :accept
          patch :deny
        end
      end
      resources :conversations, only: %i[index show update] do
        resources :messages, only: [:index, :create]
      end
      post 'jobs/:job_id/conversations', to: 'conversations#create', as: :job_conversations
      resources :documents
      resources :ratings do
        collection do
          get :review_categories
          get :reviewed_job_ids
          get :moderation_queue
        end
        member do
          patch :hide
          patch :restore
        end
      end
      resources :company_profiles do
        member do
          post :merge
        end
      end
      resources :technicians do
        member do
          post :merge
          get :assessment_results
        end
      end
      resources :job_seekers
      resources :auth, only: [:index]
      resources :referrals, only: [:create]
      get 'dashboard/jobs', to: 'jobs#dashboard_jobs'
      get 'dashboard/technician_jobs', to: 'jobs#technician_dashboard_jobs'
      get 'dashboard/analytics', to: 'analytics#show'

      post 'jobs/:job_id/issue_reports', to: 'job_issue_reports#create'
      resources :saved_job_searches, only: %i[index create destroy]
      get 'favorite_technicians', to: 'favorite_technicians#index'
      post 'favorite_technicians', to: 'favorite_technicians#create'
      delete 'favorite_technicians/:id', to: 'favorite_technicians#destroy'
      get "billing_history", to: "billing_history#show"
      post "internal/payments/release_eligible", to: "internal_payments#release_eligible"
      post 'checkr/webhook', to: 'checkr_webhooks#create'
      post 'webhooks/checkr', to: 'checkr_webhooks#create'
      post 'webhooks/ghl/technician_onboarding', to: 'ghl_webhooks#create'
      post 'webhooks/ghl/company_onboarding', to: 'ghl_webhooks#company_onboarding'
      post 'webhooks/ghl/inbound_sms', to: 'ghl_webhooks#inbound_sms'
      resource :verification, only: [:show], controller: :verifications do
        post :start_background_check
        post :create_background_check_checkout
        post :reset_demo_background_check
        post :background_check_acknowledgements
        post :background_check_intake
        get :background_check_options
      end
      resources :verification_references, only: [:index, :create]
      post "verification_references/respond/:token", to: "verification_references#respond"
      post "coupons/redeem", to: "coupons#redeem"
      resource :job_alert_preference, only: %i[show update]
      resource :technician_onboarding, only: %i[show update], controller: :technician_onboardings do
        post :complete
        post :start
      end
      resources :app_notifications, only: %i[index] do
        member do
          patch :mark_read
        end
      end

      # Technician skills assessments. Catalog and attempts are technician-only;
      # companies read results through the technician profile endpoints.
      resources :assessments, only: %i[index show] do
        resources :attempts, only: [:create], controller: :assessment_attempts
      end
      resources :assessment_attempts, only: %i[index show] do
        member do
          patch :answers
          post :submit
        end
      end

      namespace :admin do
        resources :reviews, only: [:index] do
          collection do
            get :flags
            get :analytics
          end
        end
        get "trust_safety/dashboard", to: "trust_safety#dashboard"
        patch "trust_safety/background_checks/:id/override", to: "trust_safety#override_background_check"
        patch "trust_safety/references/:id/review", to: "trust_safety#review_reference"
        patch "trust_safety/documents/:id/review", to: "trust_safety#review_document"
        get "trust_safety/summary", to: "trust_safety#summary"
        get "trust_safety/queue", to: "trust_safety#queue"
        get "trust_safety/technicians", to: "trust_safety#technicians"
        get "trust_safety/technicians/:user_id", to: "trust_safety#technician"
        get "trust_safety/technicians/:user_id/background_check_intake", to: "trust_safety#background_check_intake"
        get "trust_safety/items/:item_type/:id", to: "trust_safety#item", constraints: { item_type: /background_check|document|reference/ }
        post "trust_safety/items/:item_type/:id/notes", to: "trust_safety#create_note", constraints: { item_type: /background_check|document|reference/ }
        get "trust_safety/documents/:id/file", to: "trust_safety#document_file"
        patch "trust_safety/documents/:id/request_info", to: "trust_safety#request_document_info"
        patch "trust_safety/references/:id/request_info", to: "trust_safety#request_reference_info"
        patch "trust_safety/references/:id/contact_attempt", to: "trust_safety#record_reference_contact_attempt"
        post "trust_safety/technicians/:user_id/references", to: "trust_safety#create_reference"
        patch "trust_safety/references/:id", to: "trust_safety#update_reference"
        delete "trust_safety/references/:id", to: "trust_safety#destroy_reference"
        post "trust_safety/technicians/:user_id/credentials", to: "trust_safety#create_credential"
        patch "trust_safety/documents/:id", to: "trust_safety#update_credential"
        get "trust_safety/audit", to: "trust_safety#audit"
        patch "review_flags/:id", to: "reviews#update_flag"
        resources :membership_tier_configs, only: %i[index create update destroy] do
          member do
            post :provision_stripe
            post :transfer_assignments
          end
        end
        resources :simulated_technician_markers, only: %i[index create update destroy]
        resources :coupons, only: %i[index show create update destroy]
        resources :coupon_assignments, only: %i[create update destroy]
        get "masquerade/demo_accounts", to: "masquerades#demo_accounts"
        post "masquerade", to: "masquerades#create"
        get "location_suggestions", to: "location_suggestions#index"
        post "company_accounts", to: "company_accounts#create"
        post "company_accounts/bulk_crm", to: "company_accounts#bulk_crm_create"
        get "company_accounts/search", to: "company_accounts#search"
        get "company_accounts/search_companies", to: "company_accounts#search_companies"
        get "platform_insights", to: "platform_insights#show"
        get "technician_onboarding/settings", to: "technician_onboardings#settings"
        patch "technician_onboarding/settings", to: "technician_onboardings#update_settings"
        get "technician_onboarding/dry_run", to: "technician_onboardings#dry_run"
        resources :users, only: %i[index show create destroy] do
          member do
            post :password_setup
            post :ensure_profile
            post :sms, action: :send_sms
            patch :password, action: :set_password
            patch :company_membership
            patch :membership_pricing
            patch :profile, action: :update_profile
            patch :admin_star
            post :log_call, to: "technician_activations#log_call"
          end
          resource :technician_onboarding, only: %i[show], controller: "technician_onboardings" do
            post :require_onboarding
          end
          resource :technician_activation, only: %i[show update], controller: "technician_activations"
          resources :technician_interactions, only: %i[index create], controller: "technician_interactions" do
            collection do
              post :import_local
            end
          end
          resources :technician_follow_ups, only: %i[index create], controller: "technician_follow_ups"
          resource :ai_sms_session, only: %i[show create], controller: "ai_sms_sessions" do
            post :pause
            post :end_session
          end
        end
        get "technician_activation/pipeline_counts", to: "technician_activations#pipeline_counts"
        resources :technician_follow_ups, only: %i[index update], controller: "technician_follow_ups"
        resources :crm_leads, only: %i[index show create update destroy] do
          member do
            post :merge
            post :send_email
            post :preview_email
          end
          collection do
            post :import
            post :import_notes
            post :bulk_destroy
            post :enrich_from_url
            get :reminders
          end
          resources :crm_notes, only: %i[create update]
        end
        patch "referrals/:id/issue_reward", to: "referrals#issue_reward"
        get "licensing_settings", to: "licensing_settings#show"
        patch "licensing_settings", to: "licensing_settings#update"
        get "mailtrap_audit", to: "mailtrap_audits#show"
        resources :job_payments, only: %i[index show] do
          member do
            post :resolve_risk
            post :reconcile_transfer
            post :reconcile_collection
          end
        end
        post "payment_risk_events/:id/resolve", to: "job_payments#resolve_risk_event"
        get "ach_settings", to: "ach_settings#show"
        patch "ach_settings/global", to: "ach_settings#update_global"
        patch "ach_settings/pilot", to: "ach_settings#update_pilot"
        patch "ach_settings/companies/:company_profile_id", to: "ach_settings#update_company"
        get "ach_settings/audits", to: "ach_settings#audits"
        get "ach_settings/monitoring", to: "ach_settings#monitoring"
        get "storage_diagnostic/check", to: "storage_diagnostics#check"
        get "storage_diagnostic", to: "storage_diagnostics#show"
        get "email_qa/templates", to: "email_qa#templates"
        post "email_qa/preview", to: "email_qa#preview"
        post "email_qa/send", to: "email_qa#send_one"
        post "email_qa/send_all", to: "email_qa#send_all"
        post "demo_reset", to: "demo_resets#create"

        # Assessment content management. Question content is only ever editable
        # on a draft version; publishing freezes it.
        resources :assessments, only: %i[index show create update destroy] do
          resources :versions, only: %i[index create], controller: :assessment_versions
        end
        resources :assessment_versions, only: %i[show update destroy] do
          member do
            post :publish
            post :retire
            post :clone
          end
          resources :categories, only: %i[index create], controller: :assessment_categories
          resources :questions, only: %i[index create], controller: :assessment_questions
        end
        resources :assessment_categories, only: %i[update destroy]
        resources :assessment_questions, only: %i[show update destroy]
        get "assessment_imports/schema", to: "assessment_imports#schema"
        resources :assessment_imports, only: [:create]
      end
    end
  end
end
