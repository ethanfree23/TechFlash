import { parseCityState, stripCountryFromAddress, usZip5 } from './usAddress.js';
import { usStateAbbreviation } from './crmUsState.js';
import {
  ACTIVATION_PIPELINE_TABS,
  activationStatusLabel,
  applyActivationPipelineFilter,
  availabilityLabel,
  blockersSummary,
  callOutcomeLabel,
} from './technicianActivation.js';

/** Derived display fields, KPIs, tabs, and filters for Admin Users command center. */

export const USER_TABS = [
  { id: 'all', label: 'All users', apiRole: 'all' },
  { id: 'technicians', label: 'Technicians', apiRole: 'technician' },
  { id: 'focus', label: 'My focus', apiRole: 'technician' },
  { id: 'never_contacted', label: 'Never contacted', apiRole: 'technician' },
  { id: 'due_today', label: 'Follow-ups today', apiRole: 'technician' },
  { id: 'overdue', label: 'Overdue', apiRole: 'technician' },
  { id: 'awaiting_response', label: 'Awaiting response', apiRole: 'technician' },
  { id: 'onboarding_incomplete', label: 'Onboarding incomplete', apiRole: 'technician' },
  { id: 'guided_not_started', label: 'Guided setup not started', apiRole: 'technician' },
  { id: 'guided_in_progress', label: 'Guided setup in progress', apiRole: 'technician' },
  { id: 'guided_completed', label: 'Guided setup complete', apiRole: 'technician' },
  { id: 'ready_available', label: 'Ready / available', apiRole: 'technician' },
  { id: 'has_a_job', label: 'Has a job', apiRole: 'technician' },
  { id: 'unresponsive', label: 'Unresponsive', apiRole: 'technician' },
  { id: 'company', label: 'Company users', apiRole: 'company' },
  { id: 'admins', label: 'Admins', apiRole: null },
  { id: 'pending', label: 'Pending', apiRole: 'all' },
  { id: 'flagged', label: 'Flagged', apiRole: 'all' },
  { id: 'suspended', label: 'Suspended', apiRole: 'all' },
  { id: 'recently_active', label: 'Recently active', apiRole: 'all' },
];

export { ACTIVATION_PIPELINE_TABS };

export const TRADE_LEVEL_SLUGS = ['helper', 'apprentice', 'journeyman', 'master'];
export const TRADE_LEVEL_LABELS = {
  helper: 'Helper',
  apprentice: 'Apprentice',
  journeyman: 'Journeyman',
  master: 'Master',
};
export const TRADE_LEVEL_RANK = {
  helper: 1,
  apprentice: 2,
  journeyman: 3,
  master: 4,
};

export const DEFAULT_TABLE_COLUMNS = [
  { key: 'admin_star', label: 'Focus', visible: true, width: 52 },
  { key: 'user', label: 'User', visible: true, width: 200 },
  { key: 'type', label: 'Type', visible: true, width: 96 },
  { key: 'status', label: 'Status', visible: true, width: 80 },
  { key: 'activation_status', label: 'Activation', visible: true, width: 104 },
  { key: 'last_contacted', label: 'Last contacted', visible: true, width: 104 },
  { key: 'last_call_outcome', label: 'Last call', visible: true, width: 104 },
  { key: 'next_follow_up', label: 'Next follow-up', visible: true, width: 110 },
  { key: 'onboarding_blockers', label: 'Blockers', visible: true, width: 140 },
  { key: 'crm_availability', label: 'Availability', visible: true, width: 100 },
  { key: 'trade_license', label: 'Trade license', visible: true, width: 88 },
  { key: 'references', label: 'References', visible: true, width: 72 },
  { key: 'background_check', label: 'Background check', visible: true, width: 112 },
  { key: 'company_trade', label: 'Company', visible: true, width: 120 },
  { key: 'trade_level', label: 'Level', visible: true, width: 96 },
  { key: 'experience_years', label: 'Years', visible: true, width: 64 },
  { key: 'city', label: 'City', visible: true, width: 104 },
  { key: 'state', label: 'State', visible: true, width: 56 },
  { key: 'zip', label: 'ZIP', visible: false, width: 72 },
  { key: 'membership_tier', label: 'Tier', visible: true, width: 80 },
  { key: 'activity', label: 'Activity', visible: true, width: 120 },
  { key: 'jobs', label: 'Jobs', visible: true, width: 72 },
  { key: 'joined', label: 'Joined', visible: true, width: 80 },
  { key: 'last_login', label: 'Last login', visible: true, width: 104 },
  { key: 'risk', label: 'Risk', visible: true, width: 64 },
];

const TECH_PIPELINE_TABS = new Set(ACTIVATION_PIPELINE_TABS.map((t) => t.id));

export function defaultColumnsForTab(tab) {
  const techOriented =
    tab === 'technicians' ||
    tab === 'focus' ||
    TECH_PIPELINE_TABS.has(tab) ||
    ['guided_not_started', 'guided_in_progress', 'guided_completed'].includes(tab);
  return DEFAULT_TABLE_COLUMNS.map((col) => {
    if (col.key === 'company_trade') {
      return { ...col, label: techOriented ? 'Trade' : 'Company' };
    }
    if (
      [
        'activation_status',
        'last_contacted',
        'last_call_outcome',
        'next_follow_up',
        'onboarding_blockers',
        'crm_availability',
      ].includes(col.key)
    ) {
      return { ...col, visible: techOriented ? col.visible : false };
    }
    return { ...col };
  });
}

export function normalizeTradeLevel(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const slug = raw.toLowerCase().replace(/[\s-]+/g, '_');
  if (TRADE_LEVEL_SLUGS.includes(slug)) return slug;
  const matched = TRADE_LEVEL_SLUGS.find((s) => TRADE_LEVEL_LABELS[s].toLowerCase() === raw.toLowerCase());
  return matched || slug;
}

export function tradeLevelLabel(value) {
  const slug = normalizeTradeLevel(value);
  if (!slug) return '';
  return TRADE_LEVEL_LABELS[slug] || String(value || '').trim();
}

export function formatExperienceYears(years) {
  if (years == null || years === '') return '';
  const n = Number(years);
  if (!Number.isFinite(n)) return '';
  if (n >= 50) return '50+ yrs';
  return n === 1 ? '1 yr' : `${n} yrs`;
}

export const SAVED_VIEW_PRESETS = [
  { id: 'all', label: 'All users', tab: 'all', filters: {} },
  { id: 'my_focus', label: 'My focus technicians', tab: 'focus', filters: {} },
  { id: 'new_this_week', label: 'New this week', tab: 'all', filters: { joinedPreset: 'week' } },
  { id: 'pending_verification', label: 'Pending verification', tab: 'pending', filters: {} },
  { id: 'inactive_technicians', label: 'Inactive technicians', tab: 'technicians', filters: { loginActivity: 'inactive_30d' } },
  { id: 'companies_without_jobs', label: 'Companies without jobs', tab: 'company', filters: { loginActivity: 'inactive_30d' } },
  { id: 'techs_no_jobs', label: 'Techs with no accepted jobs', tab: 'technicians', filters: { hasAcceptedJob: 'no' } },
  { id: 'flagged_accounts', label: 'Flagged accounts', tab: 'flagged', filters: {} },
  { id: 'high_value', label: 'High-value users', tab: 'all', filters: { loginActivity: 'active_30d' } },
  { id: 'trial_ending', label: 'Trial ending soon', tab: 'all', filters: { subscriptionTier: 'trial' } },
  { id: 'subscription_failed', label: 'Subscription failed', tab: 'all', filters: { subscriptionTier: 'past_due' } },
];

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/** Safe display helper — never surfaces raw null/undefined in UI. */
export function displayOrFallback(value, fallback = 'Not provided') {
  const s = value == null ? '' : String(value).trim();
  if (!s || s === '—' || s === '-') return fallback;
  return s;
}

function firstPresent(...values) {
  for (const value of values) {
    const s = value == null ? '' : String(value).trim();
    if (s) return s;
  }
  return '';
}

function deriveCityState(profile, row = {}) {
  let city = firstPresent(profile?.city, row.city);
  let state = firstPresent(profile?.state, row.state);
  const loc = firstPresent(profile?.location, row.location);
  const zip = firstPresent(profile?.zip_code, row.zip_code);
  const serviceCities = Array.isArray(profile?.service_cities)
    ? profile.service_cities
    : Array.isArray(row.service_cities)
      ? row.service_cities
      : [];

  if ((!city || !state) && loc) {
    const parsed = parseCityState(loc);
    city = city || parsed.city;
    state = state || parsed.state;
  }
  if (!city) {
    const cityBits = serviceCities.map((c) => String(c || '').trim()).filter(Boolean);
    if (cityBits.length) city = cityBits[0];
  }

  const stateAbbr = usStateAbbreviation(state) || stripCountryFromAddress(state);
  return {
    city: city || '',
    state: stateAbbr || '',
    zip: zip || '',
  };
}

function formatLocation(profile, row = {}) {
  const { city, state, zip } = deriveCityState(profile, row);
  if (city && state) return zip ? `${city}, ${state} ${zip}` : `${city}, ${state}`;
  if (city && zip) return `${city} ${zip}`;
  if (city) return city;
  if (state) return state;
  if (zip) return zip;
  return null;
}

export function getFullName(row) {
  const parts = [row.first_name, row.last_name].map((s) => String(s || '').trim()).filter(Boolean);
  return parts.join(' ') || row.user_name || row.email || 'Unknown';
}

export function getInitials(row) {
  const name = getFullName(row);
  const bits = name.split(/\s+/).filter(Boolean);
  if (bits.length >= 2) return (bits[0][0] + bits[1][0]).toUpperCase();
  if (bits.length === 1 && bits[0].length >= 2) return bits[0].slice(0, 2).toUpperCase();
  return '?';
}

function contactPhone(row, profile) {
  return firstPresent(row.phone, profile?.phone, row.profile_phone);
}

function isIncompleteProfile(row, profile = null) {
  const hasName = !!(row.first_name?.trim() && row.last_name?.trim());
  const hasPhone = !!contactPhone(row, profile);
  const hasRoleData =
    row.role === 'technician'
      ? !!row.label?.trim()
      : row.role === 'company'
        ? !!(row.company_name?.trim() || row.label?.trim())
        : true;
  return !hasName || !hasPhone || !hasRoleData;
}

function deriveAccountStatus(row, detail) {
  // TODO(admin-users): wire real account status when backend adds suspend/deactivate fields
  const pwd = detail?.user?.password_status;
  if (pwd && !pwd.has_password) return 'Invited';
  if (isIncompleteProfile(row, detail?.user?.profile)) return 'Incomplete profile';
  return 'Active';
}

// Auto-flag heuristics are parked. Keep Flagged tab / KPI / column for a later
// review workflow. When a row is flagged, populate reasons + a resolution path.
function deriveFlagState(_row, _detail) {
  return {
    riskLevel: 'Low',
    isFlagged: false,
    flagReasons: [],
    flagResolution: [],
  };
}

function deriveSubscription(row, detail) {
  const profile = detail?.user?.profile;
  const level = displayOrFallback(profile?.membership_level || row.membership_level, 'Free');
  const status = profile?.membership_status || row.membership_status;
  if (status === 'past_due') return { tier: level, status: 'Past due' };
  if (status === 'trialing') return { tier: level, status: 'Trial' };
  return { tier: level, status: status || null };
}

export function enrichUserRow(row, detail = null) {
  const profile = detail?.user?.profile;
  const accountStatus = deriveAccountStatus(row, detail);
  const inventory = detail?.user?.verification || row.verification || null;
  const verificationStatus = inventory?.pending
    ? 'Pending'
    : inventory && inventory.pending === false
      ? 'Verified'
      : row.role === 'company'
        ? 'Not applicable'
        : 'Pending';
  const flagState = deriveFlagState(row, detail);
  const subscription = deriveSubscription(row, detail);
  const logins30d = Number(row.logins_last_30_days ?? 0);
  const lastLoginAt = detail?.logins?.last_login_at || row.last_login_at || null;

  const companyTrade =
    row.role === 'technician'
      ? displayOrFallback(row.label || profile?.trade_type, 'Not provided')
      : displayOrFallback(row.company_name || row.label || profile?.company_name, 'Not provided');

  const place = deriveCityState(profile, row);
  const location = formatLocation(profile, row) || 'Not provided';
  const skillClass = row.skill_class || profile?.skill_class || null;
  const experienceYearsRaw = row.experience_years ?? profile?.experience_years;
  const experienceYears =
    experienceYearsRaw == null || experienceYearsRaw === '' ? null : Number(experienceYearsRaw);

  return {
    ...row,
    displayName: getFullName(row),
    initials: getInitials(row),
    avatarUrl: firstPresent(row.avatar_url, profile?.avatar_url),
    avatarUpdatedAt: firstPresent(row.avatar_updated_at, profile?.updated_at),
    accountStatus,
    verification: inventory,
    verificationStatus,
    riskLevel: flagState.riskLevel,
    flagReasons: flagState.flagReasons,
    flagResolution: flagState.flagResolution,
    subscriptionTier: subscription.tier,
    subscriptionStatus: subscription.status,
    membershipTier: subscription.tier,
    tradeLevel: skillClass,
    tradeLevelSlug: normalizeTradeLevel(skillClass),
    tradeLevelLabel: row.role === 'technician' ? tradeLevelLabel(skillClass) : '',
    experienceYears: Number.isFinite(experienceYears) ? experienceYears : null,
    experienceYearsLabel: row.role === 'technician' ? formatExperienceYears(experienceYears) : '',
    logins30d,
    lastLoginAt,
    lastLoginDisplay: lastLoginAt ? formatRelativeTime(lastLoginAt) : '—',
    isPendingVerification: row.role === 'technician' && inventory?.pending === true,
    isFlagged: flagState.isFlagged,
    // TODO(admin-users): wire real suspended state when backend adds account status
    isSuspended: false,
    isRecentlyActive: logins30d > 0,
    adminStarred: row.role === 'technician' && !!(row.admin_starred ?? detail?.user?.admin_starred),
    companyTradeLabel: companyTrade,
    cityLabel: place.city,
    stateLabel: place.state,
    zipLabel: place.zip,
    locationLabel: location,
    profileCompleteness: computeProfileCompleteness(row, detail),
    jobsSummary: detail ? buildJobsSummary(row, detail) : null,
    activityLabel: buildActivityLabel(logins30d, lastLoginAt),
    activation: deriveActivation(row, detail),
    guidedOnboarding: row.guided_onboarding || detail?.user?.guided_onboarding || null,
  };
}

function deriveActivation(row, detail) {
  if (row.role !== 'technician') return null;
  const fromDetail = detail?.user?.activation || null;
  const fromRow = row.activation || null;
  const merged = {
    status: 'new',
    current_availability: 'unknown',
    ...(fromRow || {}),
    ...(fromDetail || {}),
  };
  return {
    ...merged,
    statusLabel: activationStatusLabel(merged.status),
    lastContactedDisplay: merged.last_contacted_at ? formatRelativeTime(merged.last_contacted_at) : 'Never',
    lastCallOutcomeLabel: callOutcomeLabel(merged.last_call_outcome),
    nextFollowUpDisplay: merged.next_follow_up_at ? formatRelativeTime(merged.next_follow_up_at) : '—',
    nextFollowUpAt: merged.next_follow_up_at || null,
    availabilityLabel: availabilityLabel(merged.current_availability),
    blockersLabel: blockersSummary(merged),
    onboarding: merged.onboarding || null,
  };
}

export function computeProfileCompleteness(row, detail) {
  const profile = detail?.user?.profile;
  const items = [
    { key: 'phone', label: 'Phone', done: !!contactPhone(row, profile) },
    { key: 'name', label: 'Full name', done: !!(row.first_name?.trim() && row.last_name?.trim()) },
    { key: 'email', label: 'Email', done: !!row.email?.trim() },
  ];

  if (row.role === 'technician') {
    const licenses = profile?.trade_licenses || [];
    const hasLicense = licenses.some((doc) => doc?.file_url || doc?.document_number);
    items.push(
      { key: 'trade', label: 'Trade specialty', done: !!(profile?.trade_type || row.label?.trim()) },
      {
        key: 'location',
        label: 'Location',
        done: !!(profile?.city || profile?.location || profile?.zip_code || row.city || row.location || row.zip_code),
      },
      { key: 'license', label: 'License', done: hasLicense },
      { key: 'payment', label: 'Payment setup', done: !!profile?.stripe_account_id },
      { key: 'photo', label: 'Profile photo', done: !!profile?.avatar_url }
    );
  } else if (row.role === 'company') {
    items.push(
      { key: 'company', label: 'Company name', done: !!(row.company_name || profile?.company_name) },
      {
        key: 'location',
        label: 'Location',
        done: !!(
          profile?.location ||
          profile?.service_cities?.length ||
          row.location ||
          row.service_cities?.length
        ),
      },
      { key: 'payment', label: 'Payment setup', done: !!profile?.stripe_customer_id }
    );
  }

  const done = items.filter((i) => i.done).length;
  const percent = items.length ? Math.round((done / items.length) * 100) : 0;
  const missing = items.filter((i) => !i.done).map((i) => i.label);
  return { percent, missing, items };
}

function buildJobsSummary(row, detail) {
  if (row.role === 'technician') {
    const jobs = detail.jobs || {};
    const ratings = detail.ratings?.received;
    return {
      accepted: jobs.accepted_total ?? '—',
      completed: jobs.completed_total ?? '—',
      rating: ratings?.average ?? ratings?.count ? ratings : null,
    };
  }
  if (row.role === 'company') {
    const jobs = detail.jobs || {};
    return {
      posted: jobs.total ?? '—',
      filled: jobs.by_status?.filled ?? jobs.by_status?.completed ?? '—',
      spend: detail.payments?.total_cents != null ? detail.payments.total_cents : null,
    };
  }
  return null;
}

function buildActivityLabel(logins30d, lastLoginAt) {
  if (logins30d === 0 && !lastLoginAt) {
    return { logins: 'No activity yet', lastActive: null, isEmpty: true };
  }
  const loginText = `${logins30d} login${logins30d === 1 ? '' : 's'}`;
  if (!lastLoginAt) return { logins: loginText, lastActive: null, isEmpty: false };
  return { logins: loginText, lastActive: formatRelativeTime(lastLoginAt), isEmpty: false };
}

export function formatRelativeTime(iso) {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  const diffMs = Date.now() - then;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function computeKpis(enriched, techInsights = null) {
  const total = enriched.length;
  const technicians = enriched.filter((u) => u.role === 'technician');
  const companies = enriched.filter((u) => u.role === 'company');
  const active30d = enriched.filter((u) => u.logins30d > 0).length;
  const pending = enriched.filter((u) => u.isPendingVerification).length;
  const flagged = enriched.filter((u) => u.isFlagged).length;
  const suspended = enriched.filter((u) => u.isSuspended).length;

  const now = Date.now();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const newThisMonth = enriched.filter((u) => u.created_at && new Date(u.created_at) >= monthStart).length;

  const uniqueCompanies = new Set(
    companies.map((u) => u.company_profile_id).filter(Boolean)
  ).size;

  let techVerified = null;
  let techPending = null;
  if (techInsights?.items) {
    const items = techInsights.items;
    techVerified = items.filter((t) => t.background_verified).length;
    techPending = items.length - techVerified;
  } else {
    // Derived from the list payload already loaded — fetching
    // platform_insights for this (thousands of per-tech queries on the server)
    // made the page load slowly just to count verified technicians.
    techPending = technicians.filter((u) => u.isPendingVerification).length;
    techVerified = technicians.filter(
      (u) => u.verification && u.verification.pending === false
    ).length;
  }

  return {
    total,
    newThisMonth,
    technicians: technicians.length,
    techVerified,
    techPending,
    companies: companies.length,
    uniqueCompanies,
    active30d,
    activePercent: total ? Math.round((active30d / total) * 100) : 0,
    pending,
    flagged,
    suspended,
  };
}

export function computeTabCounts(enriched) {
  const counts = {
    all: enriched.length,
    technicians: enriched.filter((u) => u.role === 'technician').length,
    focus: enriched.filter((u) => u.role === 'technician' && u.adminStarred).length,
    company: enriched.filter((u) => u.role === 'company').length,
    admins: 0,
    pending: enriched.filter((u) => u.isPendingVerification).length,
    flagged: enriched.filter((u) => u.isFlagged).length,
    suspended: enriched.filter((u) => u.isSuspended).length,
    recently_active: enriched.filter((u) => u.isRecentlyActive).length,
  };
  ACTIVATION_PIPELINE_TABS.forEach((tab) => {
    counts[tab.id] = applyActivationPipelineFilter(enriched, tab.id).length;
  });
  counts.guided_not_started = enriched.filter(
    (u) => u.role === 'technician' && (!u.guidedOnboarding?.status || u.guidedOnboarding.status === 'not_started')
  ).length;
  counts.guided_in_progress = enriched.filter(
    (u) => u.role === 'technician' && u.guidedOnboarding?.status === 'in_progress'
  ).length;
  counts.guided_completed = enriched.filter(
    (u) => u.role === 'technician' && u.guidedOnboarding?.status === 'completed'
  ).length;
  return counts;
}

export function getApiRoleForTab(tabId) {
  const tab = USER_TABS.find((t) => t.id === tabId);
  if (!tab || tab.id === 'admins') return tab?.apiRole ?? 'all';
  if (['pending', 'flagged', 'suspended', 'recently_active', 'focus'].includes(tabId)) {
    return tabId === 'focus' ? 'technician' : 'all';
  }
  if (
    TECH_PIPELINE_TABS.has(tabId) ||
    ['guided_not_started', 'guided_in_progress', 'guided_completed'].includes(tabId)
  ) {
    return 'technician';
  }
  return tab.apiRole || 'all';
}

export function applyTabFilter(enriched, tabId) {
  switch (tabId) {
    case 'technicians':
      return enriched.filter((u) => u.role === 'technician');
    case 'focus':
      return enriched.filter((u) => u.role === 'technician' && u.adminStarred);
    case 'never_contacted':
    case 'due_today':
    case 'overdue':
    case 'awaiting_response':
    case 'onboarding_incomplete':
    case 'ready_available':
    case 'has_a_job':
    case 'unresponsive':
      return applyActivationPipelineFilter(enriched, tabId);
    case 'guided_not_started':
      return enriched.filter(
        (u) => u.role === 'technician' && (!u.guidedOnboarding?.status || u.guidedOnboarding.status === 'not_started')
      );
    case 'guided_in_progress':
      return enriched.filter(
        (u) => u.role === 'technician' && u.guidedOnboarding?.status === 'in_progress'
      );
    case 'guided_completed':
      return enriched.filter(
        (u) => u.role === 'technician' && u.guidedOnboarding?.status === 'completed'
      );
    case 'company':
      return enriched.filter((u) => u.role === 'company');
    case 'admins':
      return [];
    case 'pending':
      return enriched.filter((u) => u.isPendingVerification);
    case 'flagged':
      return enriched.filter((u) => u.isFlagged);
    case 'suspended':
      return enriched.filter((u) => u.isSuspended);
    case 'recently_active':
      return enriched.filter((u) => u.isRecentlyActive);
    default:
      return enriched;
  }
}

export function applyAdvancedFilters(rows, filters = {}, proximity = null) {
  let result = rows;

  if (filters.userType) {
    result = result.filter((u) => u.role === filters.userType);
  }
  if (filters.status) {
    result = result.filter((u) => u.accountStatus === filters.status);
  }
  if (filters.guidedOnboarding) {
    result = result.filter((u) => {
      if (u.role !== 'technician') return false;
      const status = u.guidedOnboarding?.status || 'not_started';
      return status === filters.guidedOnboarding;
    });
  }
  if (filters.activationStatus) {
    result = result.filter(
      (u) => u.role === 'technician' && (u.activation?.status || 'new') === filters.activationStatus
    );
  }
  if (filters.availability) {
    result = result.filter(
      (u) =>
        u.role === 'technician' &&
        (u.activation?.current_availability || 'unknown') === filters.availability
    );
  }
  if (filters.verificationStatus) {
    result = result.filter((u) => u.verificationStatus === filters.verificationStatus);
  }
  if (filters.riskLevel) {
    result = result.filter((u) => u.riskLevel === filters.riskLevel);
  }
  if (filters.company?.trim()) {
    const q = filters.company.trim().toLowerCase();
    result = result.filter((u) => (u.company_name || '').toLowerCase().includes(q));
  }
  if (filters.location?.trim()) {
    const q = filters.location.trim().toLowerCase();
    result = result.filter((u) =>
      [u.locationLabel, u.cityLabel, u.stateLabel, u.label].filter(Boolean).join(' ').toLowerCase().includes(q)
    );
  }
  if (filters.trade?.trim()) {
    const q = filters.trade.trim().toLowerCase();
    result = result.filter((u) => {
      const values = [u.label, u.trade_type]
        .map((value) => String(value || '').trim().toLowerCase())
        .filter((value) => value && value !== 'not provided');
      return values.includes(q);
    });
  }
  if (filters.tradeLevel) {
    const want = normalizeTradeLevel(filters.tradeLevel);
    result = result.filter((u) => u.role === 'technician' && normalizeTradeLevel(u.tradeLevel || u.skill_class) === want);
  }
  if (filters.minExperienceYears) {
    const min = Number(filters.minExperienceYears);
    result = result.filter((u) => u.role === 'technician' && Number(u.experienceYears) >= min);
  }
  if (filters.loginActivity === 'active_30d') {
    result = result.filter((u) => u.logins30d > 0);
  }
  if (filters.loginActivity === 'inactive_30d') {
    result = result.filter((u) => u.logins30d === 0);
  }
  if (filters.joinedPreset === 'week') {
    const cutoff = Date.now() - SEVEN_DAYS_MS;
    result = result.filter((u) => u.created_at && new Date(u.created_at).getTime() >= cutoff);
  }
  if (filters.subscriptionTier === 'trial') {
    result = result.filter((u) => u.subscriptionStatus === 'Trial');
  }
  if (filters.subscriptionTier === 'past_due') {
    result = result.filter((u) => u.subscriptionStatus === 'Past due');
  }
  if (filters.hasAcceptedJob === 'no') {
    // TODO(admin-users): filter by accepted job count when index exposes job metrics
    result = result.filter((u) => u.role === 'technician' && u.logins30d === 0);
  }

  return applyZipProximity(result, filters, proximity);
}

function haversineMiles(lat1, lon1, lat2, lon2) {
  const R = 3959;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function positiveMiles(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

export function formatDistanceMiles(miles) {
  if (miles == null || !Number.isFinite(miles)) return '';
  if (miles < 10) return `${(Math.round(miles * 10) / 10).toFixed(1)} mi`;
  return `${Math.round(miles)} mi`;
}

/** Keep technicians near a ZIP. Blank miles orders everyone; a mile value drops anyone farther. */
export function applyZipProximity(rows, filters = {}, proximity = null) {
  const zip = usZip5(filters.nearZip);
  if (!zip) return rows;
  if (!proximity || proximity.zip !== zip || proximity.status !== 'ready') return rows;

  const originLat = Number(proximity.latitude);
  const originLng = Number(proximity.longitude);
  if (!Number.isFinite(originLat) || !Number.isFinite(originLng)) return rows;

  const maxMiles = positiveMiles(filters.withinMiles);
  const next = [];
  for (const row of rows) {
    if (row.role !== 'technician') continue;
    const lat = Number(row.latitude);
    const lng = Number(row.longitude);
    const known = Number.isFinite(lat) && Number.isFinite(lng);
    const miles = known ? haversineMiles(originLat, originLng, lat, lng) : null;
    if (maxMiles != null && (miles == null || miles > maxMiles)) continue;
    next.push({ ...row, distanceMiles: miles });
  }
  next.sort((a, b) => {
    const aMissing = a.distanceMiles == null;
    const bMissing = b.distanceMiles == null;
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;
    return a.distanceMiles - b.distanceMiles;
  });
  return next;
}

function searchDigitVariants(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return [];
  const variants = [digits];
  if (digits.length >= 11 && digits.startsWith('1')) variants.push(digits.slice(1));
  if (digits.length === 10) variants.push(`1${digits}`);
  return [...new Set(variants.filter(Boolean))];
}

export function applyClientSearch(rows, searchQ) {
  const q = (searchQ || '').trim().toLowerCase();
  if (!q) return rows;
  const phoneVariants = searchDigitVariants(searchQ);
  return rows.filter((u) => {
    const hay = [
      u.displayName,
      u.first_name,
      u.last_name,
      u.email,
      u.phone,
      u.company_name,
      u.label,
      u.tradeLevelLabel,
      u.experienceYearsLabel,
      u.zip_code,
      u.zipLabel,
      u.cityLabel,
      u.stateLabel,
      u.locationLabel,
      u.role,
      String(u.id),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (hay.includes(q)) return true;
    if (!phoneVariants.length) return false;
    const storedDigits = [u.phone, u.zip_code]
      .filter(Boolean)
      .map((value) => String(value).replace(/\D/g, ''))
      .join(' ');
    return phoneVariants.some((variant) => storedDigits.includes(variant));
  });
}

export function buildActivityTimeline(detail) {
  const events = [];
  const push = (at, type, label) => {
    if (!at) return;
    events.push({ at: new Date(at).getTime(), type, label, iso: at });
  };

  (detail?.logins?.recent || []).forEach((e) => push(e.at, 'login', 'Logged in'));
  (detail?.email_deliveries?.recent || []).slice(0, 5).forEach((e) =>
    push(e.sent_at || e.at, 'email', `Email sent: ${e.subject || e.template || 'message'}`)
  );
  (detail?.jobs?.recent || []).slice(0, 5).forEach((j) => {
    const label =
      detail.role_key === 'technician'
        ? `Job activity: ${j.title || j.status || 'update'}`
        : `Posted job: ${j.title || 'listing'}`;
    push(j.created_at || j.updated_at, 'job', label);
  });
  (detail?.referrals?.recent || []).slice(0, 3).forEach((r) =>
    push(r.created_at, 'referral', 'Referral sent')
  );

  return events.sort((a, b) => b.at - a.at).slice(0, 20);
}

export function getFilterChips(filters) {
  const chips = [];
  const add = (key, label) => chips.push({ key, label, filterKey: key });

  if (filters.userType) add('userType', filters.userType === 'technician' ? 'Technician' : filters.userType === 'company' ? 'Company' : 'Admin');
  if (filters.status) add('status', filters.status);
  if (filters.activationStatus) add('activationStatus', activationStatusLabel(filters.activationStatus));
  if (filters.availability) add('availability', availabilityLabel(filters.availability));
  if (filters.verificationStatus) add('verificationStatus', filters.verificationStatus);
  if (filters.riskLevel) add('riskLevel', `${filters.riskLevel} risk`);
  if (filters.company) add('company', filters.company);
  if (filters.location) add('location', filters.location);
  if (usZip5(filters.nearZip) || String(filters.nearZip || '').trim()) {
    const zip = usZip5(filters.nearZip) || String(filters.nearZip).trim();
    const miles = positiveMiles(filters.withinMiles);
    add('nearZip', miles != null ? `Within ${miles} mi of ${zip}` : `Closest to ${zip}`);
  }
  if (filters.trade) add('trade', filters.trade);
  if (filters.tradeLevel) add('tradeLevel', tradeLevelLabel(filters.tradeLevel) || filters.tradeLevel);
  if (filters.minExperienceYears) add('minExperienceYears', `${filters.minExperienceYears}+ years`);
  if (filters.loginActivity === 'active_30d') add('loginActivity', 'Logged in last 30 days');
  if (filters.loginActivity === 'inactive_30d') add('loginActivity', 'Inactive 30 days');
  if (filters.joinedPreset === 'week') add('joinedPreset', 'New this week');
  if (filters.subscriptionTier === 'trial') add('subscriptionTier', 'Trial');
  if (filters.subscriptionTier === 'past_due') add('subscriptionTier', 'Past due');
  if (filters.hasAcceptedJob === 'no') add('hasAcceptedJob', 'No accepted jobs');

  return chips;
}

export const STATUS_BADGE_VARIANT = {
  Active: 'success',
  Pending: 'warning',
  Invited: 'info',
  'Incomplete profile': 'warning',
  'Verification required': 'warning',
  Suspended: 'danger',
  Deactivated: 'neutral',
  Banned: 'danger',
  Deleted: 'neutral',
};

export const TYPE_BADGE_VARIANT = {
  technician: 'info',
  company: 'orange',
  admin: 'default',
};

export const VERIFICATION_BADGE_VARIANT = {
  Verified: 'success',
  'Pending docs': 'warning',
  'License missing': 'warning',
  'Company not verified': 'warning',
  'Not verified': 'warning',
  'Identity review': 'warning',
};

/** Resolve empty-state variant from page context. */
export function resolveEmptyVariant({ loadError, hasSearch, hasFilters, activeTab, totalLoaded }) {
  if (loadError) return 'error';
  if (hasSearch) return 'search';
  if (hasFilters) return 'filtered';
  if (activeTab === 'technicians') return 'technicians';
  if (activeTab === 'focus') return 'focus';
  if (activeTab === 'pending') return 'pending';
  if (activeTab === 'flagged') return 'flagged';
  if (activeTab === 'admins') return 'admins';
  if (totalLoaded === 0) return 'no_users';
  return 'default';
}

export const RISK_BADGE_VARIANT = {
  Low: 'success',
  Medium: 'warning',
  High: 'danger',
  Flagged: 'danger',
};
