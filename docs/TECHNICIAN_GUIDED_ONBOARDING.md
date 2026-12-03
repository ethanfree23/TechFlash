# Technician Guided Onboarding

Mandatory TurboTax-style account setup for technicians. Feature-flagged and off by default.

## Feature flag

```bash
cd skilled_hub_api
bundle exec rake technician_onboarding:set_flag ENABLED=true   # enable
bundle exec rake technician_onboarding:set_flag ENABLED=false  # disable / rollback
```

Or via API (admin):

- `GET /api/v1/admin/technician_onboarding/settings`
- `PATCH /api/v1/admin/technician_onboarding/settings` `{ "enabled": true, "assessment_reminder_days": 3 }`

## Dry-run grandfathering report

```bash
bundle exec rake technician_onboarding:dry_run
# or GET /api/v1/admin/technician_onboarding/dry_run
```

Apply grandfathering only after review:

```bash
CONFIRM=1 bundle exec rake technician_onboarding:apply_grandfathering
```

### Grandfathering rules

**Unverified technicians are never grandfathered.** If `background_verified` is
false, the technician must finish their profile through onboarding — even with
completed jobs or an established activation status (reason:
`not_background_verified_require_profile` in dry-run samples).

**Grandfather (mark complete without wizard):** every `background_verified` technician, regardless of jobs, payout setup, activation status or profile completeness. The dry-run reason is `has_completed_jobs`, `verified_payout_ready_complete_profile`, `activation_*` or `background_verified`, whichever applies first.

**Require onboarding:** every technician who is not background-check verified, plus anyone an admin requires again.

Admin “Require onboarding again” always wins and does not delete profile, Checkr, Stripe, membership, or assessment data.

## What an incomplete technician sees (web)

Any technician with onboarding required (flag on, not grandfathered/completed) who signs in, refreshes, or deep-links to any app page sees that page **blurred and locked** behind a non-dismissable popup: “Finish your profile to go live” (you must finish setup before you're live and able to see jobs), with a **Finish My Profile / Resume Setup** button into `/technician/onboarding` and a Log out option. This applies to existing accounts too (e.g. password-reset or admin-created techs who never finished). Technicians who are grandfathered/completed, and company/admin users, never see it.

**Server-side job lock.** The blur is not the only protection. While onboarding is required, `JobsController`, `JobApplicationsController` and `JobCounterOffersController` return `403 { "error": "onboarding_required" }` for that technician, so job data is not available by calling the API directly. The check is read-only, applies only when the flag is on, and never applies to companies or admins.

**Mobile.** `GuidedOnboardingGateScreen` mirrors the web popup: skeleton backdrop (no blur library is installed), same copy, progress bar, “Finish My Profile / Resume Setup” (opens the web wizard), “I've finished setup” (re-check), and Log out. It cannot be dismissed, and it re-checks every 8 seconds. No purchase flow is added; the iOS membership guard is unchanged.

## Completion requirements (technician actions)

| Section | Technician must |
|--------|------------------|
| Profile | First/last name, phone, trade, skill class, location (city/ZIP), availability. **Required to finish while background check is not verified** (`profile_must_finish` in API payload; completer returns “Profile must be finished…” if incomplete) |
| Verification | 3 professional references; license upload if credential claimed; start background check (external review may remain pending) |
| Notifications | Confirm preferences (optional channels may be declined) |
| Billing | Start/acknowledge Stripe Connect payout setup (external Stripe review may remain pending) |
| Membership | Confirm current tier (paid upgrades optional + explicit confirm) |

Pending Checkr/admin/Stripe review does **not** block finishing the wizard. Completing the wizard never marks a technician verified.

## Assessment reminders

After onboarding completion, an in-app assessment prompt is sent once when trade assessments remain incomplete. Reminders go **only to background-check-verified technicians**, at most one per technician, and are deduplicated by `assessment_reminder_sent_at`. Nothing is sent until the task is run or scheduled (see `CRON_JOBS.md`).

```bash
bundle exec rake technician_onboarding:assessment_reminders
```

## Admin CRM

- Users list tabs: Guided setup not started / in progress / complete
- Filter: Guided setup
- Technician detail → Profile: Guided onboarding panel + “Require onboarding again”

## Rollback

1. `ENABLED=false bundle exec rake technician_onboarding:set_flag`
2. Routing returns to prior behavior (no wizard gate)
3. Onboarding rows remain for audit; no destructive cleanup required
