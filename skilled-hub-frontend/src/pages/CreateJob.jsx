import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { jobsAPI, profilesAPI, crmAPI } from '../api/api';
import DateTimeInput from '../components/DateTimeInput';
import JobAddressFields from '../components/JobAddressFields';
import AlertModal from '../components/AlertModal';
import WorkScheduleCalendarPopup from '../components/WorkScheduleCalendarPopup';
import JobTemplatePanel from '../components/jobs/JobTemplatePanel';
import JobCompanyContactsPicker, { employeeDisplayName } from '../components/jobs/JobCompanyContactsPicker';
import PotentialFullTimeToggle from '../components/jobs/PotentialFullTimeToggle';
import ScheduleFlexibilityField from '../components/jobs/ScheduleFlexibilityField';
import WorkScheduleFields from '../components/jobs/WorkScheduleFields';
import { EXPERIENCE_YEAR_OPTIONS } from '../constants/experienceSelect';
import { TRADE_OPTIONS } from '../constants/trades';
import { isTechnicianClass, technicianClassSelectOptions, technicianClassLabel, technicianClassSlug } from '../constants/technicianClass';
import { auth } from '../auth';
import { companyChargeFromJobAmount, formatPlatformFeePercent, parseLoadedCommissionPercent } from '../utils/companyPlatformFee';
import { confirmStripeCardPayment } from '../utils/confirmStripePayment';
import { trackCompanyJobPosted } from '../utils/metaPixel';
import {
  WEEKEND_WORK_OPTIONS,
  DAY_WORK_POLICY_OPTIONS,
  DEFAULT_STANDARD_WORK_DAYS,
  SCHEDULE_TYPE_PRESETS,
  applyScheduleTypePreset,
  buildScheduleSummary,
  computeExpectedCompletion,
  paidHoursPerDay,
  scheduledHoursPerWeek,
} from '../utils/workSchedule';

const DEFAULT_SCHEDULE = applyScheduleTypePreset('five_eight');

const toDatetimeLocal = (d) => {
  if (!d) return '';
  const date = new Date(d);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const LUNCH_HOURS = 1;
const ROLLING_WEEKDAY_OPTIONS = [
  { value: '0', label: 'Sunday' },
  { value: '1', label: 'Monday' },
  { value: '2', label: 'Tuesday' },
  { value: '3', label: 'Wednesday' },
  { value: '4', label: 'Thursday' },
  { value: '5', label: 'Friday' },
  { value: '6', label: 'Saturday' },
];

const fieldClass =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none';
const sectionCardClass = 'rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3';
const labelClass = 'block text-sm font-semibold text-slate-800 mb-1.5';

const getDefaultStart = () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(8, 0, 0, 0);
  return tomorrow;
};

const isWeekend = (date) => {
  const day = date.getDay();
  return day === 0 || day === 6;
};

const addBusinessDays = (date, businessDays) => {
  const result = new Date(date);
  let remaining = Math.max(0, businessDays);
  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    if (!isWeekend(result)) remaining -= 1;
  }
  return result;
};

const normalizedCompanyTrades = (profile) => {
  const raw = Array.isArray(profile?.service_trades) ? profile.service_trades : [];
  const normalized = raw
    .map((value) => TRADE_OPTIONS.find((opt) => opt.toLowerCase() === String(value || '').toLowerCase()))
    .filter(Boolean);
  if (normalized.length > 0) return [...new Set(normalized)];
  const fallback = TRADE_OPTIONS.find((opt) => opt.toLowerCase() === String(profile?.industry || '').toLowerCase());
  return fallback ? [fallback] : [];
};

/**
 * Compute end date/time from start + days + hours per day.
 * Each day: hours_per_day of work + 1 hour lunch.
 * E.g. Start 8 AM, 3 days, 8 hrs/day → ends 5 PM on day 3 (8+8+1=17)
 */
const computeEndFromPricing = (startStr, days, hoursPerDay) => {
  if (!startStr) return '';
  const start = new Date(startStr);
  if (isNaN(start.getTime())) return '';
  const hpd = Math.max(1, parseInt(hoursPerDay, 10) || 8);
  const d = Math.max(1, parseInt(days, 10) || 1);
  const end = addBusinessDays(start, d - 1);
  const endHour = start.getHours() + hpd + LUNCH_HOURS;
  end.setHours(endHour, start.getMinutes(), 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}T${pad(end.getHours())}:${pad(end.getMinutes())}`;
};

const CreateJob = () => {
  const DRAFT_KEY = 'web_create_job_draft_v1';
  const user = auth.getUser();
  const isAdmin = user?.role === 'admin';
  const defaultStart = useMemo(() => getDefaultStart(), []);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [skillClass, setSkillClass] = useState("");
  const [tradeType, setTradeType] = useState("");
  const [minimumYearsExperience, setMinimumYearsExperience] = useState("");
  const [notes, setNotes] = useState("");
  const [requiredCertifications, setRequiredCertifications] = useState([""]);
  const [requireBackgroundCheck, setRequireBackgroundCheck] = useState(false);
  const [requireIdentityVerification, setRequireIdentityVerification] = useState(false);
  const [minimumVerifiedReferences, setMinimumVerifiedReferences] = useState("0");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("Texas");
  const [zipCode, setZipCode] = useState("");
  const [country, setCountry] = useState("United States");
  const [hourlyRate, setHourlyRate] = useState("");
  const [hoursPerDay, setHoursPerDay] = useState(DEFAULT_SCHEDULE.hoursPerDay);
  const [days, setDays] = useState("");
  const [payBasis, setPayBasis] = useState("actual_hours_worked");
  const [status, setStatus] = useState("open");
  const [potentialFullTime, setPotentialFullTime] = useState(false);
  const [scheduleFlexibility, setScheduleFlexibility] = useState("flexible_start");
  const [startMode, setStartMode] = useState("hard_start");
  const [rollingStartRuleType, setRollingStartRuleType] = useState('days_after_acceptance');
  const [rollingStartExactStartAt, setRollingStartExactStartAt] = useState('');
  const [rollingStartDaysAfterAcceptance, setRollingStartDaysAfterAcceptance] = useState('1');
  const [rollingStartWeekday, setRollingStartWeekday] = useState('1');
  const [rollingStartWeekdayTime, setRollingStartWeekdayTime] = useState('08:00');
  const [scheduledStartAt, setScheduledStartAt] = useState(toDatetimeLocal(defaultStart));
  const [scheduledEndAt, setScheduledEndAt] = useState(
    computeEndFromPricing(toDatetimeLocal(defaultStart), 1, DEFAULT_SCHEDULE.hoursPerDay)
  );
  const [hardDeadlineAt, setHardDeadlineAt] = useState('');
  const [jobTimezone, setJobTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [scheduleType, setScheduleType] = useState(DEFAULT_SCHEDULE.scheduleType);
  const [dailyStartTime, setDailyStartTime] = useState(DEFAULT_SCHEDULE.dailyStartTime);
  const [dailyEndTime, setDailyEndTime] = useState(DEFAULT_SCHEDULE.dailyEndTime);
  const [unpaidBreakMinutes, setUnpaidBreakMinutes] = useState(DEFAULT_SCHEDULE.unpaidBreakMinutes);
  const [standardWorkDays, setStandardWorkDays] = useState(DEFAULT_SCHEDULE.standardWorkDays);
  const [standardDayShifts, setStandardDayShifts] = useState(DEFAULT_SCHEDULE.standardDayShifts);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [weekendWorkPolicy, setWeekendWorkPolicy] = useState('prohibited');
  const [saturdayWorkPolicy, setSaturdayWorkPolicy] = useState('unavailable');
  const [sundayWorkPolicy, setSundayWorkPolicy] = useState('unavailable');
  const [saturdayMultiplier, setSaturdayMultiplier] = useState('1.5');
  const [sundayMultiplier, setSundayMultiplier] = useState('1.5');
  const [weekendRequiresCompanyApproval, setWeekendRequiresCompanyApproval] = useState(true);
  const [weekendRequiresTechnicianAcceptance, setWeekendRequiresTechnicianAcceptance] = useState(true);
  const [overtimeEnabled, setOvertimeEnabled] = useState(false);
  const [dailyOvertimeThresholdHours, setDailyOvertimeThresholdHours] = useState('');
  const [weeklyOvertimeThresholdHours, setWeeklyOvertimeThresholdHours] = useState('');
  const [overtimeMultiplier, setOvertimeMultiplier] = useState('1.5');
  const [premiumCombinationRule, setPremiumCombinationRule] = useState('highest_applicable');
  const [useCustomGoLiveAt, setUseCustomGoLiveAt] = useState(false);
  const [goLiveAt, setGoLiveAt] = useState(toDatetimeLocal(new Date()));
  const [saving, setSaving] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftJobId, setDraftJobId] = useState(null);
  const [draftSavedNotice, setDraftSavedNotice] = useState('');
  const [companyProfileId, setCompanyProfileId] = useState(null);
  const [companyQuery, setCompanyQuery] = useState('');
  const [companyOptions, setCompanyOptions] = useState([]);
  const [companySearchLoading, setCompanySearchLoading] = useState(false);
  const [selectedCompanyName, setSelectedCompanyName] = useState('');
  const [companySelectionLocked, setCompanySelectionLocked] = useState(false);
  const [companyEmployees, setCompanyEmployees] = useState([]);
  const [companyEmployeesLoading, setCompanyEmployeesLoading] = useState(false);
  const [primaryContactUserId, setPrimaryContactUserId] = useState(null);
  const [additionalContactUserIds, setAdditionalContactUserIds] = useState([]);
  const [enforceCardValidation, setEnforceCardValidation] = useState(true);
  const [platformFeePercent, setPlatformFeePercent] = useState(null);
  const [companyServiceTrades, setCompanyServiceTrades] = useState([]);
  const [successModal, setSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState(
    'Your job has been posted. Technicians can now discover and claim it. Priced jobs are already funded.'
  );
  const [successTitle, setSuccessTitle] = useState('Job created!');
  const [errorModal, setErrorModal] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const duplicateFrom = location.state?.duplicateFrom;
  const draftIdFromUrl = searchParams.get('draftId');

  // Fills the form from anything shaped like a job: a job being duplicated, or the
  // attributes a saved template produces for a new start date.
  const hydrateFromJobShape = useCallback((job, { title: titleOverride } = {}) => {
    setTitle(titleOverride !== undefined ? titleOverride : String(job.title || ''));
    setDescription(String(job.description || ''));
    setSkillClass(technicianClassSlug(job.skill_class));
    setTradeType(String(job.trade_type || ''));
    setMinimumYearsExperience(
      job.minimum_years_experience != null ? String(job.minimum_years_experience) : ''
    );
    setNotes(String(job.notes || ''));
    const certs = job.required_certifications;
    if (Array.isArray(certs) && certs.length > 0) {
      setRequiredCertifications(certs);
    } else if (typeof certs === 'string' && certs.trim()) {
      setRequiredCertifications(certs.split(',').map((c) => c.trim()).filter(Boolean));
    } else {
      setRequiredCertifications(['']);
    }
    setAddress(String(job.address || ''));
    setCity(String(job.city || ''));
    setState(String(job.state || 'Texas'));
    setZipCode(String(job.zip_code || ''));
    setCountry(String(job.country || 'United States'));
    setHourlyRate(
      job.hourly_rate_cents != null ? String((job.hourly_rate_cents / 100).toFixed(2)) : ''
    );
    setHoursPerDay(String(job.hours_per_day ?? DEFAULT_SCHEDULE.hoursPerDay));
    setDays(job.days != null ? String(job.days) : '');
    setPayBasis(job.pay_basis === 'guaranteed_job_pay' ? 'guaranteed_job_pay' : 'actual_hours_worked');
    setStatus('open');
    setPotentialFullTime(Boolean(job.potential_full_time));
    setScheduleFlexibility(job.schedule_flexibility === 'hard_end' ? 'hard_end' : 'flexible_start');
    setRequireBackgroundCheck(Boolean(job.require_background_check));
    setRequireIdentityVerification(Boolean(job.require_identity_verification));
    setMinimumVerifiedReferences(String(job.minimum_verified_references ?? 0));
    setStartMode(String(job.start_mode || 'hard_start'));
    // Posting-instance datetimes are never reusable. Clear leftovers so a draft
    // cannot keep an old go-live or exact rolling timestamp after apply/duplicate.
    setUseCustomGoLiveAt(false);
    setGoLiveAt(toDatetimeLocal(new Date()));
    setRollingStartExactStartAt('');
    if (job.rolling_start_rule_type && job.rolling_start_rule_type !== 'none') {
      setRollingStartRuleType(String(job.rolling_start_rule_type));
    }
    if (job.rolling_start_days_after_acceptance != null) {
      setRollingStartDaysAfterAcceptance(String(job.rolling_start_days_after_acceptance));
    }
    if (job.rolling_start_weekday != null) {
      setRollingStartWeekday(String(job.rolling_start_weekday));
    }
    if (job.rolling_start_weekday_time) {
      setRollingStartWeekdayTime(String(job.rolling_start_weekday_time));
    }
    setWeekendWorkPolicy(String(job.weekend_work_policy || 'prohibited'));
    const nextScheduleType = SCHEDULE_TYPE_PRESETS[job.schedule_type] ? job.schedule_type : (job.schedule_type ? 'custom' : 'five_eight');
    setScheduleType(nextScheduleType);
    setDailyStartTime(job.daily_start_time || DEFAULT_SCHEDULE.dailyStartTime);
    setDailyEndTime(job.daily_end_time || DEFAULT_SCHEDULE.dailyEndTime);
    setUnpaidBreakMinutes(
      job.unpaid_break_minutes != null ? String(job.unpaid_break_minutes) : DEFAULT_SCHEDULE.unpaidBreakMinutes
    );
    setStandardWorkDays(Array.isArray(job.standard_work_days) && job.standard_work_days.length ? job.standard_work_days : DEFAULT_STANDARD_WORK_DAYS);
    setStandardDayShifts(job.standard_day_shifts || {});
    setSaturdayWorkPolicy(String(job.saturday_work_policy || 'unavailable'));
    setSundayWorkPolicy(String(job.sunday_work_policy || 'unavailable'));
    setSaturdayMultiplier(job.saturday_multiplier != null ? String(job.saturday_multiplier) : '1.5');
    setSundayMultiplier(job.sunday_multiplier != null ? String(job.sunday_multiplier) : '1.5');
    setWeekendRequiresCompanyApproval(Boolean(job.weekend_requires_company_approval ?? true));
    setWeekendRequiresTechnicianAcceptance(Boolean(job.weekend_requires_technician_acceptance ?? true));
    setOvertimeEnabled(Boolean(job.overtime_enabled));
    setDailyOvertimeThresholdHours(job.daily_overtime_threshold_hours != null ? String(job.daily_overtime_threshold_hours) : '');
    setWeeklyOvertimeThresholdHours(job.weekly_overtime_threshold_hours != null ? String(job.weekly_overtime_threshold_hours) : '');
    setOvertimeMultiplier(job.overtime_multiplier != null ? String(job.overtime_multiplier) : '1.5');
    setPremiumCombinationRule(String(job.premium_combination_rule || 'highest_applicable'));
    setHardDeadlineAt(job.hard_deadline_at ? toDatetimeLocal(job.hard_deadline_at) : '');
    setJobTimezone(String(job.job_timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'));
    if (job.scheduled_start_at) {
      setScheduledStartAt(toDatetimeLocal(job.scheduled_start_at));
    }
    if (job.scheduled_end_at) {
      setScheduledEndAt(toDatetimeLocal(job.scheduled_end_at));
    } else if (job.scheduled_start_at && job.days && job.hours_per_day) {
      setScheduledEndAt(
        computeEndFromPricing(toDatetimeLocal(job.scheduled_start_at), job.days, job.hours_per_day)
      );
    }
    if (isAdmin && job.company_profile_id) {
      setCompanyProfileId(job.company_profile_id);
      setSelectedCompanyName(job.company_profile?.company_name || '');
      setCompanySelectionLocked(true);
    }
    if (job.primary_contact_user_id != null) {
      setPrimaryContactUserId(Number(job.primary_contact_user_id));
    }
    if (Array.isArray(job.additional_contact_user_ids)) {
      setAdditionalContactUserIds(
        job.additional_contact_user_ids.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
      );
    } else {
      setAdditionalContactUserIds([]);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!duplicateFrom) return;
    hydrateFromJobShape(duplicateFrom, {
      title: duplicateFrom.title ? `Copy of ${duplicateFrom.title}` : '',
    });
  }, [duplicateFrom, hydrateFromJobShape]);

  useEffect(() => {
    if (!draftIdFromUrl || duplicateFrom) return;
    let cancelled = false;
    (async () => {
      try {
        const job = await jobsAPI.getById(draftIdFromUrl);
        if (cancelled || !job) return;
        if (String(job.status) !== 'draft' && job.effective_status !== 'draft') {
          navigate(`/jobs/${job.id}/edit`, { replace: true });
          return;
        }
        hydrateFromJobShape(job);
        setDraftJobId(job.id);
        setStatus('draft');
      } catch (err) {
        if (!cancelled) setErrorModal(err.message || 'Could not load draft job.');
      }
    })();
    return () => { cancelled = true; };
  }, [draftIdFromUrl, duplicateFrom, hydrateFromJobShape, navigate]);

  useEffect(() => {
    if (duplicateFrom || draftIdFromUrl) return;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      setTitle(String(draft.title || ''));
      setDescription(String(draft.description || ''));
      setSkillClass(technicianClassSlug(draft.skillClass));
      setTradeType(String(draft.tradeType || ''));
      setMinimumYearsExperience(String(draft.minimumYearsExperience || ''));
      setNotes(String(draft.notes || ''));
      setRequiredCertifications(
        Array.isArray(draft.requiredCertifications) && draft.requiredCertifications.length > 0
          ? draft.requiredCertifications
          : ['']
      );
      setAddress(String(draft.address || ''));
      setCity(String(draft.city || ''));
      setState(String(draft.state || 'Texas'));
      setZipCode(String(draft.zipCode || ''));
      setCountry(String(draft.country || 'United States'));
      setHourlyRate(String(draft.hourlyRate || ''));
      setHoursPerDay(String(draft.hoursPerDay || DEFAULT_SCHEDULE.hoursPerDay));
      setDays(String(draft.days || ''));
      setPayBasis(draft.payBasis === 'guaranteed_job_pay' ? 'guaranteed_job_pay' : 'actual_hours_worked');
      setStatus(String(draft.status || 'open'));
      setPotentialFullTime(Boolean(draft.potentialFullTime));
      setScheduleFlexibility(draft.scheduleFlexibility === 'hard_end' ? 'hard_end' : 'flexible_start');
      setRequireBackgroundCheck(Boolean(draft.requireBackgroundCheck));
      setRequireIdentityVerification(Boolean(draft.requireIdentityVerification));
      setMinimumVerifiedReferences(String(draft.minimumVerifiedReferences ?? '0'));
      setStartMode(String(draft.startMode || 'hard_start'));
      setWeekendWorkPolicy(String(draft.weekendWorkPolicy || 'prohibited'));
      setScheduleType(SCHEDULE_TYPE_PRESETS[draft.scheduleType] ? draft.scheduleType : DEFAULT_SCHEDULE.scheduleType);
      setDailyStartTime(String(draft.dailyStartTime || DEFAULT_SCHEDULE.dailyStartTime));
      setDailyEndTime(String(draft.dailyEndTime || DEFAULT_SCHEDULE.dailyEndTime));
      setUnpaidBreakMinutes(String(draft.unpaidBreakMinutes ?? DEFAULT_SCHEDULE.unpaidBreakMinutes));
      setStandardWorkDays(Array.isArray(draft.standardWorkDays) && draft.standardWorkDays.length ? draft.standardWorkDays : DEFAULT_SCHEDULE.standardWorkDays);
      setStandardDayShifts(draft.standardDayShifts || DEFAULT_SCHEDULE.standardDayShifts);
      setSaturdayWorkPolicy(String(draft.saturdayWorkPolicy || 'unavailable'));
      setSundayWorkPolicy(String(draft.sundayWorkPolicy || 'unavailable'));
      setSaturdayMultiplier(String(draft.saturdayMultiplier || '1.5'));
      setSundayMultiplier(String(draft.sundayMultiplier || '1.5'));
      setWeekendRequiresCompanyApproval(Boolean(draft.weekendRequiresCompanyApproval ?? true));
      setWeekendRequiresTechnicianAcceptance(Boolean(draft.weekendRequiresTechnicianAcceptance ?? true));
      setOvertimeEnabled(Boolean(draft.overtimeEnabled));
      setDailyOvertimeThresholdHours(String(draft.dailyOvertimeThresholdHours || ''));
      setWeeklyOvertimeThresholdHours(String(draft.weeklyOvertimeThresholdHours || ''));
      setOvertimeMultiplier(String(draft.overtimeMultiplier || '1.5'));
      setPremiumCombinationRule(String(draft.premiumCombinationRule || 'highest_applicable'));
      setHardDeadlineAt(String(draft.hardDeadlineAt || ''));
      setJobTimezone(String(draft.jobTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'));
      setScheduledStartAt(String(draft.scheduledStartAt || toDatetimeLocal(defaultStart)));
      setScheduledEndAt(String(draft.scheduledEndAt || computeEndFromPricing(toDatetimeLocal(defaultStart), 1, 8)));
      setUseCustomGoLiveAt(Boolean(draft.useCustomGoLiveAt));
      setGoLiveAt(String(draft.goLiveAt || toDatetimeLocal(new Date())));
    } catch {
      /* ignore bad draft */
    }
  }, [defaultStart, duplicateFrom, draftIdFromUrl]);

  useEffect(() => {
    if (draftJobId) return;
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          title,
          description,
          skillClass,
          tradeType,
          minimumYearsExperience,
          notes,
          requiredCertifications,
          address,
          city,
          state,
          zipCode,
          country,
          hourlyRate,
          hoursPerDay,
          days,
          payBasis,
          status,
          potentialFullTime,
          scheduleFlexibility,
          requireBackgroundCheck,
          requireIdentityVerification,
          minimumVerifiedReferences,
          startMode,
          weekendWorkPolicy,
          scheduleType,
          dailyStartTime,
          dailyEndTime,
          unpaidBreakMinutes,
          standardWorkDays,
          standardDayShifts,
          saturdayWorkPolicy,
          sundayWorkPolicy,
          saturdayMultiplier,
          sundayMultiplier,
          weekendRequiresCompanyApproval,
          weekendRequiresTechnicianAcceptance,
          overtimeEnabled,
          dailyOvertimeThresholdHours,
          weeklyOvertimeThresholdHours,
          overtimeMultiplier,
          premiumCombinationRule,
          hardDeadlineAt,
          jobTimezone,
          scheduledStartAt,
          scheduledEndAt,
          useCustomGoLiveAt,
          goLiveAt,
        })
      );
    } catch {
      /* storage full or blocked */
    }
  }, [
    title,
    description,
    skillClass,
    tradeType,
    minimumYearsExperience,
    notes,
    requiredCertifications,
    address,
    city,
    state,
    zipCode,
    country,
    hourlyRate,
    hoursPerDay,
    days,
    payBasis,
    status,
    potentialFullTime,
    scheduleFlexibility,
    requireBackgroundCheck,
    requireIdentityVerification,
    minimumVerifiedReferences,
    startMode,
    weekendWorkPolicy,
    scheduleType,
    dailyStartTime,
    dailyEndTime,
    unpaidBreakMinutes,
    standardWorkDays,
    standardDayShifts,
    saturdayWorkPolicy,
    sundayWorkPolicy,
    saturdayMultiplier,
    sundayMultiplier,
    weekendRequiresCompanyApproval,
    weekendRequiresTechnicianAcceptance,
    overtimeEnabled,
    dailyOvertimeThresholdHours,
    weeklyOvertimeThresholdHours,
    overtimeMultiplier,
    premiumCombinationRule,
    hardDeadlineAt,
    jobTimezone,
    scheduledStartAt,
    scheduledEndAt,
    useCustomGoLiveAt,
    goLiveAt,
    draftJobId,
  ]);

  useEffect(() => {
    if (isAdmin) return;

    const fetchProfile = async () => {
      try {
        const profile = await profilesAPI.getCompanyProfile();
        setCompanyProfileId(profile.id);
        setPlatformFeePercent(parseLoadedCommissionPercent(profile.effective_commission_percent));
        const trades = normalizedCompanyTrades(profile);
        setCompanyServiceTrades(trades);
        if (trades.length === 1) setTradeType((prev) => prev || trades[0]);
        const users = Array.isArray(profile.company_users) ? profile.company_users : [];
        setCompanyEmployees(users);
        setPrimaryContactUserId((prev) => {
          if (prev && users.some((u) => Number(u.id) === Number(prev))) return prev;
          return users[0]?.id != null ? Number(users[0].id) : null;
        });
      } catch {
        setCompanyProfileId(null);
        setPlatformFeePercent(null);
        setCompanyServiceTrades([]);
        setCompanyEmployees([]);
      }
    };
    fetchProfile();
  }, [isAdmin]);

  useEffect(() => {
    if (!companyProfileId) {
      if (isAdmin) {
        setPlatformFeePercent(null);
        setCompanyEmployees([]);
      }
      return;
    }
    let cancelled = false;
    (async () => {
      setCompanyEmployeesLoading(true);
      try {
        const profile = isAdmin
          ? await profilesAPI.getCompanyById(companyProfileId)
          : await profilesAPI.getCompanyProfile();
        if (cancelled) return;
        if (isAdmin) {
          setPlatformFeePercent(parseLoadedCommissionPercent(profile?.effective_commission_percent));
          const trades = normalizedCompanyTrades(profile);
          setCompanyServiceTrades(trades);
          if (trades.length === 1) setTradeType((prev) => prev || trades[0]);
          if (profile?.company_name) {
            setSelectedCompanyName((prev) => prev || profile.company_name);
          }
        }
        const users = Array.isArray(profile?.company_users) ? profile.company_users : [];
        setCompanyEmployees(users);
        setPrimaryContactUserId((prev) => {
          if (prev && users.some((u) => Number(u.id) === Number(prev))) return prev;
          return users[0]?.id != null ? Number(users[0].id) : null;
        });
        setAdditionalContactUserIds((prev) =>
          (prev || []).filter((id) => users.some((u) => Number(u.id) === Number(id)))
        );
      } catch {
        if (!cancelled) {
          if (isAdmin) {
            setPlatformFeePercent(null);
            setCompanyServiceTrades([]);
          }
          setCompanyEmployees([]);
        }
      } finally {
        if (!cancelled) setCompanyEmployeesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, companyProfileId]);

  useEffect(() => {
    if (!isAdmin) return;
    if (companySelectionLocked) return;
    const q = companyQuery.trim();
    if (q.length < 2) {
      setCompanyOptions([]);
      return;
    }

    let cancelled = false;
    const t = setTimeout(async () => {
      setCompanySearchLoading(true);
      try {
        const res = await crmAPI.searchCompanies(q);
        if (!cancelled) {
          setCompanyOptions(Array.isArray(res?.companies) ? res.companies : []);
        }
      } catch {
        if (!cancelled) setCompanyOptions([]);
      } finally {
        if (!cancelled) setCompanySearchLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [companyQuery, isAdmin, companySelectionLocked]);

  // Auto-compute end date/time from start + days + paid hours + unpaid break
  useEffect(() => {
    if (startMode === 'rolling_start') return;
    const computedIso = computeExpectedCompletion({
      startAt: scheduledStartAt,
      workDaysCount: days,
      hoursPerDay,
      standardWorkDays,
      unpaidBreakMinutes,
    });
    if (computedIso) {
      setScheduledEndAt(toDatetimeLocal(computedIso));
    }
  }, [scheduledStartAt, days, hoursPerDay, startMode, standardWorkDays, unpaidBreakMinutes]);

  const applyWorkSchedulePatch = (patch) => {
    if (patch.scheduleType !== undefined) setScheduleType(patch.scheduleType);
    if (patch.standardWorkDays !== undefined) setStandardWorkDays(patch.standardWorkDays);
    if (patch.hoursPerDay !== undefined) setHoursPerDay(String(patch.hoursPerDay));
    if (patch.dailyStartTime !== undefined) setDailyStartTime(patch.dailyStartTime);
    if (patch.dailyEndTime !== undefined) setDailyEndTime(patch.dailyEndTime);
    if (patch.unpaidBreakMinutes !== undefined) setUnpaidBreakMinutes(String(patch.unpaidBreakMinutes));
    if (patch.standardDayShifts !== undefined) setStandardDayShifts(patch.standardDayShifts);
    if (patch.weekendWorkPolicy !== undefined) setWeekendWorkPolicy(patch.weekendWorkPolicy);
    if (patch.saturdayWorkPolicy !== undefined) setSaturdayWorkPolicy(patch.saturdayWorkPolicy);
    if (patch.sundayWorkPolicy !== undefined) setSundayWorkPolicy(patch.sundayWorkPolicy);
  };

  const hr = parseFloat(hourlyRate) || 0;
  const hpd = parseInt(hoursPerDay, 10) || 8;
  const d = parseInt(days, 10) || 0;
  const jobAmount = hr * hpd * d;
  const feeReady = Number.isFinite(platformFeePercent) && (!isAdmin || companyProfileId);
  const companyCharge = feeReady && jobAmount > 0
    ? companyChargeFromJobAmount(jobAmount, platformFeePercent)
    : null;
  const feeLabel = feeReady ? formatPlatformFeePercent(platformFeePercent) : null;
  const scheduleSummary = buildScheduleSummary({
    standardWorkDays,
    weekendWorkPolicy,
    saturdayWorkPolicy,
    sundayWorkPolicy,
    saturdayMultiplier,
    sundayMultiplier,
    overtimeEnabled,
    overtimeMultiplier,
  });

  // The reusable half of the form, keyed the way the API keys job attributes. Dates,
  // status, go-live and anything else unique to one posting are deliberately absent -
  // the template carries the duration and the time of day, and the company picks the
  // calendar start when they apply it.
  const templateConfiguration = useCallback(() => {
    const years = minimumYearsExperience.trim() === '' ? null : parseInt(minimumYearsExperience, 10);
    const certs = requiredCertifications.filter((c) => c.trim());
    const startTime = scheduledStartAt ? scheduledStartAt.slice(11, 16) : '08:00';
    return {
      title,
      description,
      notes: notes.trim() || null,
      trade_type: tradeType || null,
      skill_class: skillClass.trim() || null,
      minimum_years_experience: years != null && !Number.isNaN(years) ? years : null,
      required_certifications: certs.length ? certs.join(', ') : null,
      require_background_check: requireBackgroundCheck,
      require_identity_verification: requireIdentityVerification,
      minimum_verified_references: Math.max(0, parseInt(minimumVerifiedReferences, 10) || 0),
      hourly_rate_cents: hr > 0 ? Math.round(hr * 100) : null,
      hours_per_day: hpd,
      days: d > 0 ? d : null,
      pay_basis: payBasis,
      potential_full_time: potentialFullTime,
      schedule_flexibility: scheduleFlexibility,
      start_mode: startMode,
      rolling_start_rule_type: startMode === 'rolling_start' ? rollingStartRuleType : 'none',
      rolling_start_days_after_acceptance: startMode === 'rolling_start' && rollingStartRuleType === 'days_after_acceptance'
        ? Math.max(1, parseInt(rollingStartDaysAfterAcceptance, 10) || 1)
        : null,
      rolling_start_weekday: startMode === 'rolling_start' && rollingStartRuleType === 'following_weekday'
        ? parseInt(rollingStartWeekday, 10)
        : null,
      rolling_start_weekday_time: startMode === 'rolling_start' && rollingStartRuleType === 'following_weekday'
        ? rollingStartWeekdayTime
        : null,
      standard_work_days: standardWorkDays,
      standard_day_shifts: standardDayShifts,
      schedule_type: scheduleType || null,
      daily_start_time: dailyStartTime || null,
      daily_end_time: dailyEndTime || null,
      unpaid_break_minutes: unpaidBreakMinutes === '' || unpaidBreakMinutes == null
        ? null
        : Math.max(0, parseInt(unpaidBreakMinutes, 10) || 0),
      scheduled_hours_per_week: scheduledHoursPerWeek(hpd, standardWorkDays),
      weekend_work_policy: weekendWorkPolicy,
      saturday_work_policy: saturdayWorkPolicy,
      sunday_work_policy: sundayWorkPolicy,
      saturday_multiplier: saturdayWorkPolicy === 'premium_rate' ? Number(saturdayMultiplier) : null,
      sunday_multiplier: sundayWorkPolicy === 'premium_rate' ? Number(sundayMultiplier) : null,
      weekend_requires_company_approval: weekendRequiresCompanyApproval,
      weekend_requires_technician_acceptance: weekendRequiresTechnicianAcceptance,
      premium_combination_rule: premiumCombinationRule,
      overtime_enabled: overtimeEnabled,
      daily_overtime_threshold_hours: overtimeEnabled && dailyOvertimeThresholdHours ? Number(dailyOvertimeThresholdHours) : null,
      weekly_overtime_threshold_hours: overtimeEnabled && weeklyOvertimeThresholdHours ? Number(weeklyOvertimeThresholdHours) : null,
      overtime_multiplier: overtimeEnabled ? Number(overtimeMultiplier || 1.5) : null,
      job_timezone: jobTimezone || 'UTC',
      address,
      city,
      state,
      zip_code: zipCode,
      country,
      schedule_start_time: dailyStartTime || startTime,
      schedule_working_day_span: d > 0 ? d : null,
      primary_contact_user_id: primaryContactUserId || null,
      additional_contact_user_ids: (additionalContactUserIds || [])
        .map((id) => Number(id))
        .filter((id) => Number.isFinite(id) && id > 0 && id !== Number(primaryContactUserId)),
    };
  }, [
    title, description, notes, tradeType, skillClass, minimumYearsExperience,
    requiredCertifications, requireBackgroundCheck, requireIdentityVerification,
    minimumVerifiedReferences, hr, hpd, d, payBasis,
    potentialFullTime, scheduleFlexibility, startMode, rollingStartRuleType,
    rollingStartDaysAfterAcceptance, rollingStartWeekday, rollingStartWeekdayTime,
    standardWorkDays, standardDayShifts, scheduleType, dailyStartTime, dailyEndTime, unpaidBreakMinutes,
    weekendWorkPolicy, saturdayWorkPolicy, sundayWorkPolicy, saturdayMultiplier,
    sundayMultiplier, weekendRequiresCompanyApproval, weekendRequiresTechnicianAcceptance,
    premiumCombinationRule, overtimeEnabled, dailyOvertimeThresholdHours,
    weeklyOvertimeThresholdHours, overtimeMultiplier, jobTimezone, address, city, state,
    zipCode, country, scheduledStartAt, primaryContactUserId, additionalContactUserIds,
  ]);

  const patchAddress = (patch) => {
    if (patch.address !== undefined) setAddress(patch.address);
    if (patch.city !== undefined) setCity(patch.city);
    if (patch.state !== undefined) setState(patch.state);
    if (patch.zip_code !== undefined) setZipCode(patch.zip_code);
    if (patch.country !== undefined) setCountry(patch.country);
  };

  const buildJobPayload = (statusOverride) => {
    const years = minimumYearsExperience.trim() === '' ? null : parseInt(minimumYearsExperience, 10);
    const payload = {
      title,
      description,
      trade_type: tradeType || null,
      skill_class: skillClass.trim(),
      minimum_years_experience: years != null && !Number.isNaN(years) ? years : null,
      notes: notes.trim() || null,
      required_certifications: requiredCertifications.filter((c) => c.trim()).length
        ? requiredCertifications.filter((c) => c.trim()).join(", ")
        : null,
      require_background_check: requireBackgroundCheck,
      require_identity_verification: requireIdentityVerification,
      minimum_verified_references: Math.max(0, parseInt(minimumVerifiedReferences, 10) || 0),
      address,
      city,
      state,
      zip_code: zipCode,
      country,
      status: statusOverride,
      start_mode: startMode,
      company_profile_id: companyProfileId,
      scheduled_start_at: startMode === 'rolling_start' ? null : (scheduledStartAt ? new Date(scheduledStartAt).toISOString() : null),
      scheduled_end_at: scheduledEndAt ? new Date(scheduledEndAt).toISOString() : null,
      go_live_at: useCustomGoLiveAt && goLiveAt ? new Date(goLiveAt).toISOString() : null,
      rolling_start_rule_type: startMode === 'rolling_start' ? rollingStartRuleType : 'none',
      rolling_start_exact_start_at: startMode === 'rolling_start' && rollingStartRuleType === 'exact_datetime' && rollingStartExactStartAt
        ? new Date(rollingStartExactStartAt).toISOString()
        : null,
      rolling_start_days_after_acceptance: startMode === 'rolling_start' && rollingStartRuleType === 'days_after_acceptance'
        ? Math.max(1, parseInt(rollingStartDaysAfterAcceptance, 10) || 1)
        : null,
      rolling_start_weekday: startMode === 'rolling_start' && rollingStartRuleType === 'following_weekday'
        ? parseInt(rollingStartWeekday, 10)
        : null,
      rolling_start_weekday_time: startMode === 'rolling_start' && rollingStartRuleType === 'following_weekday'
        ? rollingStartWeekdayTime
        : null,
      weekend_work_policy: weekendWorkPolicy,
      standard_work_days: standardWorkDays,
      standard_day_shifts: standardDayShifts,
      schedule_type: scheduleType || null,
      daily_start_time: dailyStartTime || null,
      daily_end_time: dailyEndTime || null,
      unpaid_break_minutes: unpaidBreakMinutes === '' || unpaidBreakMinutes == null
        ? null
        : Math.max(0, parseInt(unpaidBreakMinutes, 10) || 0),
      scheduled_hours_per_week: scheduledHoursPerWeek(hpd, standardWorkDays),
      saturday_work_policy: saturdayWorkPolicy,
      sunday_work_policy: sundayWorkPolicy,
      saturday_multiplier: saturdayWorkPolicy === 'premium_rate' ? Number(saturdayMultiplier) : null,
      sunday_multiplier: sundayWorkPolicy === 'premium_rate' ? Number(sundayMultiplier) : null,
      weekend_requires_company_approval: weekendRequiresCompanyApproval,
      weekend_requires_technician_acceptance: weekendRequiresTechnicianAcceptance,
      overtime_enabled: overtimeEnabled,
      daily_overtime_threshold_hours: overtimeEnabled && dailyOvertimeThresholdHours ? Number(dailyOvertimeThresholdHours) : null,
      weekly_overtime_threshold_hours: overtimeEnabled && weeklyOvertimeThresholdHours ? Number(weeklyOvertimeThresholdHours) : null,
      overtime_multiplier: overtimeEnabled ? Number(overtimeMultiplier || 1.5) : null,
      premium_combination_rule: premiumCombinationRule,
      hard_deadline_at: hardDeadlineAt ? new Date(hardDeadlineAt).toISOString() : null,
      job_timezone: jobTimezone || 'UTC',
      potential_full_time: potentialFullTime,
      schedule_flexibility: scheduleFlexibility,
      primary_contact_user_id: primaryContactUserId || null,
      additional_contact_user_ids: (additionalContactUserIds || [])
        .map((id) => Number(id))
        .filter((id) => Number.isFinite(id) && id > 0 && id !== Number(primaryContactUserId)),
    };
    if (isAdmin) {
      payload.skip_card_validation = !enforceCardValidation;
    }
    if (jobAmount > 0) {
      payload.hourly_rate_cents = Math.round(hr * 100);
      payload.hours_per_day = hpd;
      payload.days = d;
      payload.pay_basis = payBasis;
    }
    return payload;
  };

  const validateForPublish = () => {
    const hasCity = Boolean(String(city || '').trim());
    const hasState = Boolean(String(state || '').trim());
    const hasStreetAddress = Boolean(String(address || '').trim());
    if (!(hasState && (hasCity || hasStreetAddress))) {
      return 'Please provide a state and either a city or street address.';
    }
    if (startMode !== 'rolling_start' && scheduledStartAt && scheduledEndAt) {
      const startMs = new Date(scheduledStartAt).getTime();
      const endMs = new Date(scheduledEndAt).getTime();
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs < startMs) {
        return 'End date/time cannot be before start date/time.';
      }
    }
    if (companyServiceTrades.length > 1 && !tradeType) {
      return 'Select the trade for this job. This company has multiple service trades.';
    }
    if (!isTechnicianClass(skillClass)) {
      return 'Select a class (Apprentice, Journeyman, or Master).';
    }
    if (weekendWorkPolicy === 'required' && saturdayWorkPolicy === 'unavailable' && sundayWorkPolicy === 'unavailable') {
      return 'Weekend-required jobs must include Saturday or Sunday availability.';
    }
    if (weekendWorkPolicy === 'optional' && saturdayWorkPolicy === 'unavailable' && sundayWorkPolicy === 'unavailable') {
      return 'Select at least one weekend day that may be offered.';
    }
    if (weekendWorkPolicy === 'prohibited' && standardWorkDays.some((day) => Number(day) === 6 || Number(day) === 7)) {
      return 'Remove Saturday and Sunday from standard working days when weekend work is prohibited.';
    }
    if (saturdayWorkPolicy === 'premium_rate' && !saturdayMultiplier) {
      return 'Saturday multiplier is required when Saturday premium pay is selected.';
    }
    if (sundayWorkPolicy === 'premium_rate' && !sundayMultiplier) {
      return 'Sunday multiplier is required when Sunday premium pay is selected.';
    }
    return null;
  };

  // Persists the current form as a draft job for this company. Does not create or
  // update job templates — only the job row for this draft id.
  const handleSaveDraft = async () => {
    if (!companyProfileId) {
      setErrorModal('Select a company before saving a draft.');
      return;
    }
    if (!String(title || '').trim()) {
      setErrorModal('Add a job title before saving a draft.');
      return;
    }
    setSavingDraft(true);
    setDraftSavedNotice('');
    try {
      const payload = buildJobPayload('draft');
      let saved;
      if (draftJobId) {
        saved = await jobsAPI.update(draftJobId, payload);
      } else {
        saved = await jobsAPI.create(payload);
      }
      const id = saved?.id || saved?.job?.id;
      if (id) {
        setDraftJobId(id);
        setStatus('draft');
        setSearchParams({ draftId: String(id) }, { replace: true });
        localStorage.removeItem(DRAFT_KEY);
        setDraftSavedNotice(`Draft saved (job #${id}). Templates were not changed.`);
      }
    } catch (err) {
      setErrorModal(err.message || 'Failed to save draft');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validateForPublish();
    if (validationError) {
      setErrorModal(validationError);
      return;
    }
    setSaving(true);
    try {
      // Always publish from this button. Drafts are saved via Save Draft only.
      const payload = buildJobPayload('open');
      let created;
      if (draftJobId) {
        created = await jobsAPI.update(draftJobId, payload);
      } else {
        created = await jobsAPI.create(payload);
      }
      if (created?.payment_adjustment_required && created.client_secret) {
        await confirmStripeCardPayment(created.client_secret);
        const jobId = created.job?.id || created.id || draftJobId;
        await jobsAPI.confirmFunding(jobId);
        setSuccessTitle('Job created!');
        setSuccessMessage(
          'Your job has been posted. Technicians can now discover and claim it. Priced jobs are already funded.'
        );
      } else if (created?.payment_processing) {
        setSuccessTitle('Bank debit started');
        setSuccessMessage(
          created.message ||
            'Your ACH payment is processing. This job will stay unpublished until the bank debit succeeds (usually 1–5 business days). You will see it go live automatically.'
        );
      } else {
        setSuccessTitle('Job created!');
        setSuccessMessage(
          'Your job has been posted. Technicians can now discover and claim it. Priced jobs are already funded.'
        );
      }
      localStorage.removeItem(DRAFT_KEY);
      setDraftJobId(null);
      if (!isAdmin && !created?.payment_processing) {
        trackCompanyJobPosted();
      }
      setSuccessModal(true);
    } catch (err) {
      setErrorModal(err.message || 'Failed to create job');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto mt-8 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="mb-5 text-blue-600 hover:text-blue-800 text-sm font-medium"
      >
        ← Back
      </button>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 mb-2">
        {draftJobId ? `Edit Draft Job #${draftJobId}` : 'Create New Job'}
      </h1>
      <p className="text-sm text-slate-500 mb-6">
        {draftJobId
          ? 'This draft is saved for this job only. Saving a draft never changes your templates.'
          : 'Apply a template, tweak the details, then save a draft or post the job. Drafts do not change templates.'}
      </p>
      {draftSavedNotice ? (
        <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {draftSavedNotice}
        </p>
      ) : null}
      <form onSubmit={handleSubmit} className="space-y-6">
        <JobTemplatePanel
          companyProfileId={companyProfileId}
          getConfiguration={templateConfiguration}
          onApply={(jobAttributes) => hydrateFromJobShape(jobAttributes)}
        />
        <div>
          <label className={labelClass}>Title</label>
          <input
            className={fieldClass}
            value={title}
            onChange={e => setTitle(e.target.value)}
            required
          />
        </div>
        <div>
          {isAdmin && (
            <div className={`${sectionCardClass} mb-4`}>
              <h3 className="font-semibold text-slate-900">Company Account</h3>
              <p className="text-xs text-slate-500">
                Search by company or employee name, pick the company, then choose a primary contact
                and anyone else to loop in. Jobs still post to the shared company account.
              </p>
              <input
                className={fieldClass}
                value={companyQuery}
                onChange={(e) => {
                  setCompanyQuery(e.target.value);
                  if (companySelectionLocked || selectedCompanyName) {
                    setCompanySelectionLocked(false);
                    setSelectedCompanyName('');
                    setCompanyProfileId(null);
                    setCompanyEmployees([]);
                    setPrimaryContactUserId(null);
                    setAdditionalContactUserIds([]);
                  }
                }}
                placeholder="Search by company or employee name..."
                disabled={companySelectionLocked}
              />
              {companySelectionLocked && (
                <p className="text-xs text-blue-700">
                  Company locked. Click Change to pick a different company.
                </p>
              )}
              {companySearchLoading && (
                <p className="text-xs text-slate-500">Searching companies...</p>
              )}
              {!companySelectionLocked && !companySearchLoading && companyOptions.length > 0 && (
                <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg bg-white">
                  {companyOptions.map((company) => {
                    const companyLabel = company.company_name || `Company #${company.id}`;
                    const users = Array.isArray(company.company_users) ? company.company_users : [];
                    const selectCompany = (preferredUserId = null) => {
                      setCompanyProfileId(company.id);
                      setSelectedCompanyName(companyLabel);
                      setCompanyQuery(companyLabel);
                      setCompanyOptions([]);
                      setCompanySelectionLocked(true);
                      if (users.length > 0) {
                        setCompanyEmployees(users);
                        const preferred = preferredUserId
                          ? users.find((u) => Number(u.id) === Number(preferredUserId))
                          : null;
                        setPrimaryContactUserId(Number((preferred || users[0]).id));
                        setAdditionalContactUserIds([]);
                      } else {
                        setCompanyEmployees([]);
                        setPrimaryContactUserId(null);
                        setAdditionalContactUserIds([]);
                      }
                    };
                    return (
                      <div key={company.id} className="border-b border-slate-100 last:border-b-0">
                        <button
                          type="button"
                          onClick={() => selectCompany()}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-blue-50"
                        >
                          <div className="font-semibold text-slate-900">{companyLabel}</div>
                          <div className="text-xs text-slate-500">
                            {users.length > 0
                              ? `${users.length} employee login${users.length === 1 ? '' : 's'}`
                              : company.company_users_count > 0
                                ? `${company.company_users_count} login(s) — select to load employees`
                                : 'No employee logins listed'}
                          </div>
                        </button>
                        {users.length > 0 && (
                          <div className="pb-1">
                            {users.map((user) => (
                              <button
                                key={`${company.id}-user-${user.id}`}
                                type="button"
                                onClick={() => selectCompany(user.id)}
                                className="w-full text-left px-3 py-1.5 pl-6 text-sm hover:bg-blue-50"
                              >
                                <div className="font-medium text-slate-800">
                                  {employeeDisplayName(user)}
                                </div>
                                {user.email ? (
                                  <div className="text-xs text-slate-500">{user.email}</div>
                                ) : null}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {selectedCompanyName && (
                <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 flex items-center justify-between gap-3">
                  <p className="text-sm text-blue-900">
                    Company: <span className="font-semibold">{selectedCompanyName}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCompanySelectionLocked(false);
                      setCompanyOptions([]);
                      setCompanyProfileId(null);
                      setSelectedCompanyName('');
                      setCompanyEmployees([]);
                      setPrimaryContactUserId(null);
                      setAdditionalContactUserIds([]);
                    }}
                    className="shrink-0 text-xs px-2.5 py-1 rounded border border-blue-300 text-blue-800 bg-white hover:bg-blue-100"
                  >
                    Change
                  </button>
                </div>
              )}
              {companyProfileId && (
                <JobCompanyContactsPicker
                  employees={companyEmployees}
                  loading={companyEmployeesLoading}
                  primaryContactUserId={primaryContactUserId}
                  additionalContactUserIds={additionalContactUserIds}
                  onPrimaryChange={(id) => {
                    setPrimaryContactUserId(Number(id));
                    setAdditionalContactUserIds((prev) =>
                      (prev || []).filter((x) => Number(x) !== Number(id))
                    );
                  }}
                  onAdditionalChange={setAdditionalContactUserIds}
                />
              )}
            </div>
          )}

          {!isAdmin && companyProfileId && companyEmployees.length > 0 && (
            <div className={`${sectionCardClass} mb-4`}>
              <h3 className="font-semibold text-slate-900">Job contacts</h3>
              <p className="text-xs text-slate-500">
                Choose who this post is associated with, and anyone else on your account to loop in.
                These preferences are saved with the template when you save one.
              </p>
              <JobCompanyContactsPicker
                employees={companyEmployees}
                loading={companyEmployeesLoading}
                primaryContactUserId={primaryContactUserId}
                additionalContactUserIds={additionalContactUserIds}
                onPrimaryChange={(id) => {
                  setPrimaryContactUserId(Number(id));
                  setAdditionalContactUserIds((prev) =>
                    (prev || []).filter((x) => Number(x) !== Number(id))
                  );
                }}
                onAdditionalChange={setAdditionalContactUserIds}
              />
            </div>
          )}

          {isAdmin && (
            <div className={`${sectionCardClass} mb-4`}>
              <h3 className="font-semibold text-slate-900">Card Validation</h3>
              <p className="text-xs text-slate-500">
                Toggle whether to require a saved card on the selected company before posting.
              </p>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={enforceCardValidation}
                  onChange={(e) => setEnforceCardValidation(e.target.checked)}
                />
                Validate card on file before posting
              </label>
            </div>
          )}

          <label className={labelClass}>Description</label>
          <textarea
            className={`${fieldClass} min-h-[120px]`}
            value={description}
            onChange={e => setDescription(e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Trade</label>
            {companyServiceTrades.length > 1 ? (
              <select
                className={fieldClass}
                value={tradeType}
                onChange={(e) => setTradeType(e.target.value)}
                required
              >
                <option value="">Select trade</option>
                {companyServiceTrades.map((trade) => (
                  <option key={trade} value={trade}>{trade}</option>
                ))}
              </select>
            ) : (
              <input
                className={fieldClass}
                value={tradeType || companyServiceTrades[0] || ''}
                onChange={(e) => setTradeType(e.target.value)}
                list="job-trade-suggestions"
                placeholder="Select trade"
                disabled={companyServiceTrades.length === 1}
              />
            )}
            <datalist id="job-trade-suggestions">
              {TRADE_OPTIONS.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
            {companyServiceTrades.length === 1 && (
              <p className="text-xs text-slate-500 mt-1">Auto-selected from company service trades.</p>
            )}
          </div>
          <div>
            <label className={labelClass}>Class</label>
            <select
              className={fieldClass}
              value={skillClass}
              onChange={(e) => setSkillClass(e.target.value)}
              required
            >
              <option value="">Select class</option>
              {technicianClassSelectOptions(skillClass).map((value) => (
                <option key={value} value={value} disabled={!isTechnicianClass(value)}>
                  {technicianClassLabel(value)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Experience</label>
            <select
              className={fieldClass}
              value={minimumYearsExperience}
              onChange={(e) => setMinimumYearsExperience(e.target.value)}
            >
              {EXPERIENCE_YEAR_OPTIONS.map(({ value, label }) => (
                <option key={value === '' ? 'any' : value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <PotentialFullTimeToggle
          checked={potentialFullTime}
          onChange={setPotentialFullTime}
          className={sectionCardClass}
        />
        <div className={sectionCardClass}>
          <h3 className="font-semibold text-slate-900">Go Live</h3>
          <p className="text-xs text-slate-500">
            By default, this job goes live when you post it.
          </p>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={useCustomGoLiveAt}
              onChange={(e) => setUseCustomGoLiveAt(e.target.checked)}
            />
            Set different go-live date
          </label>
          {useCustomGoLiveAt && (
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">Go live date & time</label>
              <DateTimeInput
                id="create-job-go-live-at"
                value={goLiveAt}
                onChange={(e) => setGoLiveAt(e.target.value)}
                timeZone={jobTimezone}
                className="w-full"
              />
            </div>
          )}
        </div>
        <div>
          <label className={labelClass}>Notes and conditions</label>
          <p className="text-xs text-slate-500 mb-2">
            Safety, certifications, site conditions, or other requirements—shown on the job listing like a referral sheet.
          </p>
          <textarea
            className={`${fieldClass} min-h-[100px]`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. OSHA 30 required, drug screening, crawl spaces, etc."
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-2">Verification requirements</label>
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/70 space-y-3">
            <label className="flex items-center justify-between text-sm gap-4">
              <span>Require background check</span>
              <input
                type="checkbox"
                checked={requireBackgroundCheck}
                onChange={(e) => setRequireBackgroundCheck(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between text-sm gap-4">
              <span>Require identity verification</span>
              <input
                type="checkbox"
                checked={requireIdentityVerification}
                onChange={(e) => setRequireIdentityVerification(e.target.checked)}
              />
            </label>
            <div className="flex items-center justify-between text-sm gap-4">
              <label htmlFor="minimum-verified-references">Minimum verified references</label>
              <input
                id="minimum-verified-references"
                type="number"
                min="0"
                max="10"
                className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                value={minimumVerifiedReferences}
                onChange={(e) => setMinimumVerifiedReferences(e.target.value)}
              />
            </div>
          </div>
        </div>
        <div>
          <label className={labelClass}>Required Certifications</label>
          <p className="text-xs text-slate-500 mb-2">List certifications the tech must have. Techs upload certificate images; you verify they match.</p>
          <div className="space-y-2">
            {requiredCertifications.map((cert, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  className={`${fieldClass} flex-1`}
                  value={cert}
                  onChange={(e) => {
                    const next = [...requiredCertifications];
                    next[idx] = e.target.value;
                    setRequiredCertifications(next);
                  }}
                  placeholder="e.g. OSHA 10, EPA 608"
                />
                <button
                  type="button"
                  onClick={() => setRequiredCertifications((prev) => prev.filter((_, i) => i !== idx))}
                  className="px-3 py-2 text-red-600 hover:bg-red-50 rounded border border-red-200"
                  title="Remove"
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setRequiredCertifications((prev) => [...prev, ""])}
              className="flex items-center gap-2 px-4 py-2 text-blue-600 hover:bg-blue-50 rounded border border-blue-200 font-medium"
            >
              + Add certification
            </button>
          </div>
        </div>
        <JobAddressFields
          address={address}
          city={city}
          state={state}
          zipCode={zipCode}
          country={country}
          onChange={patchAddress}
        />
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <h3 className="font-semibold text-slate-900">Pricing</h3>
          <p className="text-sm text-slate-600">
            {feeLabel != null
              ? `Priced jobs are charged when you post them. You pay the ${payBasis === 'guaranteed_job_pay' ? 'guaranteed' : 'estimated'} job total plus a ${feeLabel}% platform fee (your company tier).`
              : isAdmin
                ? 'Priced jobs are charged when you post them. The platform fee comes from the selected company’s membership tier.'
                : 'Loading your company’s platform fee…'}
          </p>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">Pay basis</label>
            <select className={fieldClass} value={payBasis} onChange={(e) => setPayBasis(e.target.value)}>
              <option value="actual_hours_worked">Actual Hours Worked</option>
              <option value="guaranteed_job_pay">Guaranteed Job Pay</option>
            </select>
            <p className="text-xs text-slate-500 mt-1">
              {payBasis === 'guaranteed_job_pay'
                ? 'The posted amount is guaranteed. Time entries are operational only and do not change payout.'
                : 'Hours below are an estimate. Final pay uses approved time entries (including overtime/weekend premiums), then membership commissions.'}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">Hourly rate (USD)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 50"
                className={fieldClass}
                value={hourlyRate}
                onChange={e => setHourlyRate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">Hours per day (paid)</label>
              <input
                type="number"
                min="1"
                max="24"
                className={fieldClass}
                value={hoursPerDay}
                onChange={e => setHoursPerDay(e.target.value)}
                readOnly={Boolean(dailyStartTime && dailyEndTime)}
              />
              <p className="text-xs text-slate-500 mt-0.5">
                {dailyStartTime && dailyEndTime
                  ? 'Calculated from Work schedule start, end, and unpaid break.'
                  : 'Default follows the selected work schedule.'}
              </p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">Number of days</label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 3"
                className={fieldClass}
                value={days}
                onChange={e => setDays(e.target.value)}
              />
            </div>
          </div>
          {jobAmount > 0 && (
            <div className="text-sm space-y-1 pt-2 border-t border-slate-200">
              <p><span className="font-medium">{payBasis === 'guaranteed_job_pay' ? 'Guaranteed job pay:' : 'Estimated job total:'}</span> ${jobAmount.toFixed(2)}</p>
              {companyCharge != null && feeLabel != null ? (
                <p>
                  <span className="font-medium">You pay (incl. {feeLabel}% fee):</span> ${companyCharge.toFixed(2)}
                </p>
              ) : (
                <p className="text-slate-500">
                  {isAdmin && !companyProfileId
                    ? 'Select a company account to preview the total you pay (includes tier-based fee).'
                    : 'Could not load fee rate yet.'}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="space-y-3">
          <div>
            <label className={labelClass}>Start Mode</label>
            <select
              className={fieldClass}
              value={startMode}
              onChange={(e) => setStartMode(e.target.value)}
            >
              <option value="hard_start">Hard start date/time</option>
              <option value="rolling_start">Rolling start (starts when accepted)</option>
            </select>
          </div>
          {startMode === 'rolling_start' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">For rolling start jobs, start scheduling is set at claim time using the rule below.</p>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">Rolling start rule</label>
                <select
                  className={fieldClass}
                  value={rollingStartRuleType}
                  onChange={(e) => setRollingStartRuleType(e.target.value)}
                >
                  <option value="exact_datetime">Exact date/time required</option>
                  <option value="days_after_acceptance">X days after acceptance</option>
                  <option value="following_weekday">Following weekday at time</option>
                </select>
              </div>
              {rollingStartRuleType === 'exact_datetime' && (
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">Exact start date & time</label>
                  <DateTimeInput
                    id="create-job-rolling-exact-start"
                    value={rollingStartExactStartAt}
                    onChange={(e) => setRollingStartExactStartAt(e.target.value)}
                    timeZone={jobTimezone}
                    className="w-full"
                  />
                </div>
              )}
              {rollingStartRuleType === 'days_after_acceptance' && (
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">Days after acceptance</label>
                  <input
                    type="number"
                    min="1"
                    className={fieldClass}
                    value={rollingStartDaysAfterAcceptance}
                    onChange={(e) => setRollingStartDaysAfterAcceptance(e.target.value)}
                  />
                </div>
              )}
              {rollingStartRuleType === 'following_weekday' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1.5">Following weekday</label>
                    <select
                      className={fieldClass}
                      value={rollingStartWeekday}
                      onChange={(e) => setRollingStartWeekday(e.target.value)}
                    >
                    {ROLLING_WEEKDAY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1.5">Start time</label>
                    <input
                      type="time"
                      className={fieldClass}
                      value={rollingStartWeekdayTime}
                      onChange={(e) => setRollingStartWeekdayTime(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Start Date & Time</label>
            <DateTimeInput
              id="create-job-start-at"
              value={scheduledStartAt}
              onChange={(e) => setScheduledStartAt(e.target.value)}
              timeZone={jobTimezone}
              className="w-full"
              disabled={startMode === 'rolling_start'}
            />
          </div>
          <div>
            <label className={labelClass}>End Date & Time</label>
            <DateTimeInput
              id="create-job-end-at"
              value={scheduledEndAt}
              onChange={(e) => setScheduledEndAt(e.target.value)}
              timeZone={jobTimezone}
              className="w-full"
            />
            <p className="text-xs text-slate-500 mt-0.5">Auto-calculated from days and hours (incl. 1 hr lunch/day). Adjust if needed.</p>
          </div>
        </div>
        <div className={sectionCardClass}>
          <WorkScheduleFields
            scheduleType={scheduleType}
            standardWorkDays={standardWorkDays}
            dailyStartTime={dailyStartTime}
            dailyEndTime={dailyEndTime}
            unpaidBreakMinutes={unpaidBreakMinutes}
            hoursPerDay={hoursPerDay}
            labelClass={labelClass}
            fieldClass={fieldClass}
            onChange={applyWorkSchedulePatch}
            onOpenCalendar={() => setCalendarOpen(true)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
            <div>
              <label className={labelClass}>Hard deadline</label>
              <DateTimeInput
                id="create-job-hard-deadline"
                value={hardDeadlineAt}
                onChange={(e) => setHardDeadlineAt(e.target.value)}
                timeZone={jobTimezone}
                className="w-full"
              />
            </div>
            <div>
              <label className={labelClass}>Job timezone</label>
              <input className={fieldClass} value={jobTimezone} onChange={(e) => setJobTimezone(e.target.value)} placeholder="America/Chicago" />
            </div>
          </div>
          <ScheduleFlexibilityField
            value={scheduleFlexibility}
            onChange={setScheduleFlexibility}
            labelClass={labelClass}
            fieldClass={fieldClass}
          />
        </div>
        <div className={sectionCardClass}>
          <h3 className="font-semibold text-slate-900">Weekend work</h3>
          <select className={fieldClass} value={weekendWorkPolicy} onChange={(e) => setWeekendWorkPolicy(e.target.value)}>
            {WEEKEND_WORK_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          {weekendWorkPolicy !== 'prohibited' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Saturday availability</label>
                <select className={fieldClass} value={saturdayWorkPolicy} onChange={(e) => setSaturdayWorkPolicy(e.target.value)}>
                  {DAY_WORK_POLICY_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
                {saturdayWorkPolicy === 'premium_rate' && (
                  <input type="number" min="1" max="3" step="0.1" className={`${fieldClass} mt-2`} value={saturdayMultiplier} onChange={(e) => setSaturdayMultiplier(e.target.value)} />
                )}
              </div>
              <div>
                <label className={labelClass}>Sunday availability</label>
                <select className={fieldClass} value={sundayWorkPolicy} onChange={(e) => setSundayWorkPolicy(e.target.value)}>
                  {DAY_WORK_POLICY_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
                {sundayWorkPolicy === 'premium_rate' && (
                  <input type="number" min="1" max="3" step="0.1" className={`${fieldClass} mt-2`} value={sundayMultiplier} onChange={(e) => setSundayMultiplier(e.target.value)} />
                )}
              </div>
            </div>
          )}
          {weekendWorkPolicy === 'optional' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between text-sm">
                Technician acceptance required
                <input type="checkbox" checked={weekendRequiresTechnicianAcceptance} onChange={(e) => setWeekendRequiresTechnicianAcceptance(e.target.checked)} />
              </label>
              <label className="flex items-center justify-between text-sm">
                Company approval required
                <input type="checkbox" checked={weekendRequiresCompanyApproval} onChange={(e) => setWeekendRequiresCompanyApproval(e.target.checked)} />
              </label>
            </div>
          )}
          {weekendWorkPolicy === 'prohibited' && (
            <p className="text-xs text-slate-600">If the job is unfinished at the end of Friday, it will resume on the next scheduled workday.</p>
          )}
        </div>
        <div className={sectionCardClass}>
          <h3 className="font-semibold text-slate-900">Overtime</h3>
          <label className="flex items-center justify-between text-sm">
            Overtime eligibility
            <input type="checkbox" checked={overtimeEnabled} onChange={(e) => setOvertimeEnabled(e.target.checked)} />
          </label>
          {overtimeEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Daily threshold (hours)</label>
                <input type="number" min="1" step="0.5" className={fieldClass} value={dailyOvertimeThresholdHours} onChange={(e) => setDailyOvertimeThresholdHours(e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Weekly threshold (hours)</label>
                <input type="number" min="1" step="0.5" className={fieldClass} value={weeklyOvertimeThresholdHours} onChange={(e) => setWeeklyOvertimeThresholdHours(e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Overtime multiplier</label>
                <input type="number" min="1" max="3" step="0.1" className={fieldClass} value={overtimeMultiplier} onChange={(e) => setOvertimeMultiplier(e.target.value)} />
              </div>
            </div>
          )}
          <div>
            <label className={labelClass}>Overtime and weekend premium interaction</label>
            <select className={fieldClass} value={premiumCombinationRule} onChange={(e) => setPremiumCombinationRule(e.target.value)}>
              <option value="highest_applicable">Pay highest applicable rate</option>
              <option value="stacked">Stack multipliers</option>
            </select>
            <p className="text-xs text-slate-600 mt-1">Weekend premium pay applies because of day worked. Overtime applies after hour thresholds.</p>
          </div>
        </div>
        <div className={sectionCardClass}>
          <h3 className="font-semibold text-slate-900">Schedule and pay summary</h3>
          <p className="text-sm text-slate-700">{scheduleSummary}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:opacity-50"
            disabled={saving || savingDraft || !companyProfileId}
          >
            {savingDraft ? 'Saving draft...' : draftJobId ? 'Update Draft' : 'Save Draft'}
          </button>
          <button
            type="submit"
            className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:opacity-50"
            disabled={saving || savingDraft || !companyProfileId}
          >
            {saving ? 'Posting...' : draftJobId ? 'Post Job' : 'Create Job'}
          </button>
          {isAdmin && (
            <p className="text-xs text-slate-600 w-full sm:w-auto">
              Card validation:{" "}
              <span className={enforceCardValidation ? "font-semibold text-green-700" : "font-semibold text-amber-700"}>
                {enforceCardValidation ? "ON" : "OFF"}
              </span>
            </p>
          )}
        </div>
        <p className="text-xs text-slate-500">
          Save Draft keeps this posting for job{draftJobId ? ` #${draftJobId}` : ' id'} without publishing or changing templates.
          Create/Post Job publishes it for technicians.
        </p>
      </form>

      <WorkScheduleCalendarPopup
        isOpen={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        selectedDays={standardWorkDays}
        shiftsByDay={standardDayShifts}
        onApply={({ selectedDays, shiftsByDay }) => {
          const firstDay = selectedDays?.[0];
          const sample = firstDay != null ? shiftsByDay?.[String(firstDay)] : null;
          const nextStart = sample?.start_time || dailyStartTime;
          const nextEnd = sample?.end_time || dailyEndTime;
          const paid = paidHoursPerDay({
            startTime: nextStart,
            endTime: nextEnd,
            unpaidBreakMinutes,
          });
          applyWorkSchedulePatch({
            scheduleType: 'custom',
            standardWorkDays: selectedDays,
            standardDayShifts: shiftsByDay,
            dailyStartTime: nextStart,
            dailyEndTime: nextEnd,
            unpaidBreakMinutes,
            hoursPerDay: paid != null ? String(Math.round(paid)) : hoursPerDay,
          });
          setCalendarOpen(false);
        }}
      />

      <AlertModal
        isOpen={successModal}
        onClose={() => {
          setSuccessModal(false);
          navigate('/dashboard');
        }}
        title={successTitle}
        message={successMessage}
        variant="success"
      />

      <AlertModal
        isOpen={!!errorModal}
        onClose={() => setErrorModal(null)}
        title="Unable to create job"
        message={errorModal || ''}
        variant="error"
      />
    </div>
  );
};

export default CreateJob;
