import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { jobsAPI, profilesAPI, ratingsAPI, conversationsAPI, jobIssueReportsAPI } from '../api/api';
import MessageModal from './MessageModal';
import AlertModal from './AlertModal';
import ConfirmModal from './ConfirmModal';
import { auth } from '../auth';
import {
  companyChargeFromJobAmount,
  formatPlatformFeePercent,
  resolvedCompanyFeePercentFromJob,
  technicianTakeHomeCents,
  jobAmountCaption,
  payBasisLabel,
} from '../utils/companyPlatformFee';
import { EXPERIENCE_YEAR_OPTIONS, formatExperienceLong } from '../constants/experienceSelect';
import { isTechnicianClass, technicianClassSelectOptions, technicianClassLabel, technicianClassSlug } from '../constants/technicianClass';
import Modal from 'react-modal';
import StarRating from './StarRating';
import JobAddressFields from './JobAddressFields';
import { JOB_STATUS_KEYS, jobStatusLabel, normalizeJobStatusKey } from '../utils/jobStatus';
import { trackTechnicianJobClaimed } from '../utils/metaPixel';
import { FormattedJobDescription } from '../utils/formattedJobText';
import JobStatusBadge from './jobs/JobStatusBadge';
import JobTimeEntriesPanel from './jobs/JobTimeEntriesPanel';
import EndAssignmentModal from './jobs/EndAssignmentModal';
import ScheduleConflictModal from './jobs/ScheduleConflictModal';
import ScheduleProposalSummary from './jobs/ScheduleProposalSummary';
import SaveJobTemplateModal from './jobs/SaveJobTemplateModal';
import { PotentialFullTimeBadge, ScheduleConflictBadge } from './jobs/JobFlagBadges';
import WorkScheduleBadge from './jobs/WorkScheduleBadge';
import WorkScheduleDetails from './jobs/WorkScheduleDetails';
import {
  hasScheduleConflict,
  isScheduleUnavailable,
  scheduleConflictFromError,
  unavailableReasonText,
} from '../utils/scheduleAvailability';
import { confirmStripeCardPayment } from '../utils/confirmStripePayment';
import { parseCoordinatePair } from '../utils/coordinates';
import {
  canTechnicianClaim,
  formatWorkingDays,
  formatWeekendPolicySummary,
  formatOvertimeSummary,
} from '../utils/jobDisplayUtils';

const toDatetimeLocal = (d) => {
  if (!d) return '';
  const date = new Date(d);
  if (!Number.isFinite(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

import { sanitizeDemoJobNotes, isFlagshipDemoJob } from '../utils/demoMode';

const sanitizeJobNotesForDisplay = (notes) => sanitizeDemoJobNotes(notes);

const hasCustomGoLiveAt = (job) => {
  if (!job?.go_live_at || !job?.created_at) return false;
  const goLiveMs = new Date(job.go_live_at).getTime();
  const createdMs = new Date(job.created_at).getTime();
  if (!Number.isFinite(goLiveMs) || !Number.isFinite(createdMs)) return false;
  return Math.abs(goLiveMs - createdMs) > 60 * 1000;
};

const buildCounterDefaultsFromJob = (job) => ({
  proposed_hourly_rate_cents: job?.hourly_rate_cents != null ? (job.hourly_rate_cents / 100).toFixed(2) : '',
  proposed_hours_per_day: job?.hours_per_day != null ? String(job.hours_per_day) : '',
  proposed_days: job?.days != null ? String(job.days) : '',
  proposed_start_at: toDatetimeLocal(job?.scheduled_start_at),
  proposed_end_at: toDatetimeLocal(job?.scheduled_end_at),
});

const normalizeCounterFieldValue = (field, value) => {
  const raw = value == null ? '' : String(value).trim();
  if (!raw) return '';
  if (field === 'proposed_hourly_rate_cents') {
    const num = Number(raw);
    return Number.isFinite(num) ? String(Math.round(num * 100)) : raw;
  }
  if (field === 'proposed_hours_per_day' || field === 'proposed_days') {
    const num = parseInt(raw, 10);
    return Number.isFinite(num) ? String(num) : raw;
  }
  return raw;
};

const formatCounterOriginalValue = (field, value) => {
  const normalized = normalizeCounterFieldValue(field, value);
  if (!normalized) return 'not set';
  if (field === 'proposed_hourly_rate_cents') return `$${(Number(normalized) / 100).toFixed(2)}/hr`;
  if (field === 'proposed_hours_per_day') return `${normalized} hr/day`;
  if (field === 'proposed_days') return `${normalized} days`;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return String(value);
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

const rollingRuleSummary = (job) => {
  if (!job || job.start_mode !== 'rolling_start') return null;
  const rule = job.rolling_start_rule_type || 'none';
  if (rule === 'exact_datetime') {
    if (!job.rolling_start_exact_start_at) return 'Rolling start: exact date/time required by company.';
    return `Rolling start: company requires exact start at ${new Date(job.rolling_start_exact_start_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.`;
  }
  if (rule === 'days_after_acceptance') {
    return `Rolling start: begins ${job.rolling_start_days_after_acceptance || 1} day(s) after acceptance.`;
  }
  if (rule === 'following_weekday') {
    const weekdayLabels = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const weekday = Number.isFinite(Number(job.rolling_start_weekday))
      ? weekdayLabels[Number(job.rolling_start_weekday)] || 'selected weekday'
      : 'selected weekday';
    const timeLabel = job.rolling_start_weekday_time || 'configured time';
    return `Rolling start: begins the following ${weekday} at ${timeLabel} (never same-day).`;
  }
  return 'Rolling start: schedule rule is not configured correctly by the company.';
};

const buildMapEmbedUrl = (job) => {
  const pair = parseCoordinatePair(job?.latitude, job?.longitude);
  if (pair) {
    return `https://www.google.com/maps?q=${pair.lat},${pair.lng}&z=13&output=embed`;
  }
  const query = [job?.address, job?.city, job?.state, job?.zip_code, job?.country, job?.location]
    .filter(Boolean)
    .join(', ')
    .trim();
  if (!query) return '';
  return `https://www.google.com/maps?q=${encodeURIComponent(query)}&z=13&output=embed`;
};

const JobDetail = () => {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [scheduleConflict, setScheduleConflict] = useState(null);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [user, setUser] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showClaimedModal, setShowClaimedModal] = useState(false);
  const [editData, setEditData] = useState({
    description: '',
    skill_class: '',
    minimum_years_experience: '',
    notes: '',
    required_certifications: [''],
    address: '',
    city: '',
    state: 'Texas',
    zip_code: '',
    country: 'United States',
    hourly_rate_cents: '',
    hours_per_day: '8',
    days: '',
    scheduled_start_at: '',
    scheduled_end_at: '',
    go_live_at: '',
    use_custom_go_live_at: false,
    status: 'open',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [claimedBy, setClaimedBy] = useState(null);
  const [loadingClaimed, setLoadingClaimed] = useState(false);
  const [claimedTechnicianData, setClaimedTechnicianData] = useState(null);
  const [technicianProfileId, setTechnicianProfileId] = useState(null);
  /** Set when technician profile fetch completes; number includes 0% */
  const [viewerTechCommissionPercent, setViewerTechCommissionPercent] = useState(null);
  const [viewerTechCommissionKnown, setViewerTechCommissionKnown] = useState(false);
  const [companyProfileId, setCompanyProfileId] = useState(null);
  const [ratings, setRatings] = useState([]);
  const [otherPartyHasReviewed, setOtherPartyHasReviewed] = useState(false);
  const [currentUserHasReviewed, setCurrentUserHasReviewed] = useState(false);
  const [reviewedJobIds, setReviewedJobIds] = useState(new Set());
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewCategories, setReviewCategories] = useState({});
  const [reviewData, setReviewData] = useState({
    category_scores: {},
    comment: '',
    would_hire_again: null,
    would_recommend: null,
    on_time_status: '',
    request_again: null,
    would_work_again: null,
    payment_on_time: null,
    job_description_match: '',
  });
  const [submittingReview, setSubmittingReview] = useState(false);
  const [showEndAssignment, setShowEndAssignment] = useState(false);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [denying, setDenying] = useState(false);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [messageConversationId, setMessageConversationId] = useState(null);
  const [alertModal, setAlertModal] = useState({ isOpen: false, title: '', message: '', variant: 'error' });
  const [showDenyConfirm, setShowDenyConfirm] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportBody, setReportBody] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [deletingJob, setDeletingJob] = useState(false);
  const [fundingJob, setFundingJob] = useState(false);
  const [fundPreview, setFundPreview] = useState(null);
  const [counterOffers, setCounterOffers] = useState([]);
  const [loadingCounterOffers, setLoadingCounterOffers] = useState(false);
  const [submittingCounter, setSubmittingCounter] = useState(false);
  const [counterForm, setCounterForm] = useState(buildCounterDefaultsFromJob(null));
  const [counterOriginalValues, setCounterOriginalValues] = useState(buildCounterDefaultsFromJob(null));
  const [showCounterModal, setShowCounterModal] = useState(false);
  const [counterFieldEditor, setCounterFieldEditor] = useState(null);
  const [counterFieldDraftValue, setCounterFieldDraftValue] = useState('');
  const [weekendRequests, setWeekendRequests] = useState([]);
  const [loadingWeekendRequests, setLoadingWeekendRequests] = useState(false);
  const [weekendRequestDate, setWeekendRequestDate] = useState('');
  const [weekendRequestStartTime, setWeekendRequestStartTime] = useState('08:00');
  const [weekendRequestEndTime, setWeekendRequestEndTime] = useState('16:00');
  const [weekendRequestNote, setWeekendRequestNote] = useState('');
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
  const copyShareFeedbackTimerRef = useRef(null);

  useEffect(() => () => {
    if (copyShareFeedbackTimerRef.current) clearTimeout(copyShareFeedbackTimerRef.current);
  }, []);

  useEffect(() => {
    setUser(auth.getUser());
  }, []);

  useEffect(() => {
    if (searchParams.get('endAssignment') !== '1') return;
    if (!job) return;
    setShowEndAssignment(true);
    const next = new URLSearchParams(searchParams);
    next.delete('endAssignment');
    setSearchParams(next, { replace: true });
  }, [job, searchParams, setSearchParams]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!job?.id || !(job.payment_summary?.amount_due_cents > 0)) {
        setFundPreview(null);
        return;
      }
      // Server feature flag defaults OFF until Task B C-1/C-2; do not call fund APIs when disabled.
      if (job.payment_summary?.post_publish_funding_enabled === false) {
        setFundPreview(null);
        return;
      }
      const manage =
        user?.role === 'admin' ||
        auth.isAdmin() ||
        (user?.role === 'company' && (
          (companyProfileId && String(job.company_profile_id) === String(companyProfileId)) ||
          (user?.id && String(job.company_profile?.user_id) === String(user.id))
        ));
      if (!manage) {
        setFundPreview(null);
        return;
      }
      try {
        const preview = await jobsAPI.fundPreview(job.id);
        if (!cancelled) setFundPreview(preview);
      } catch {
        if (!cancelled) setFundPreview(null);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [job, user, companyProfileId]);

  const fetchJobDetails = useCallback(async () => {
    try {
      setLoading(true);
      const data = await jobsAPI.getById(id);
      setJob({ ...data, status: normalizeJobStatusKey(data) });
      setError(null);
    } catch (err) {
      setError('Failed to load job details');
      console.error('Error fetching job details:', err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchCounterOffers = useCallback(async () => {
    try {
      setLoadingCounterOffers(true);
      const data = await jobsAPI.getCounterOffers(id);
      setCounterOffers(Array.isArray(data) ? data : []);
    } catch {
      setCounterOffers([]);
    } finally {
      setLoadingCounterOffers(false);
    }
  }, [id]);

  const fetchWeekendRequests = useCallback(async () => {
    try {
      setLoadingWeekendRequests(true);
      const data = await jobsAPI.listWeekendRequests(id);
      setWeekendRequests(Array.isArray(data) ? data : []);
    } catch {
      setWeekendRequests([]);
    } finally {
      setLoadingWeekendRequests(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      fetchJobDetails();
      fetchCounterOffers();
      fetchWeekendRequests();
    }
  }, [id, fetchJobDetails, fetchCounterOffers, fetchWeekendRequests]);

  useEffect(() => {
    if (user?.role === 'technician') {
      setViewerTechCommissionKnown(false);
      profilesAPI
        .getTechnicianProfile()
        .then((p) => {
          setTechnicianProfileId(p?.id ?? null);
          const raw = p?.effective_commission_percent;
          setViewerTechCommissionPercent(
            raw != null && Number.isFinite(Number(raw)) ? Number(raw) : null
          );
          setViewerTechCommissionKnown(true);
        })
        .catch(() => {
          setTechnicianProfileId(null);
          setViewerTechCommissionPercent(null);
          setViewerTechCommissionKnown(true);
        });
    } else {
      setTechnicianProfileId(null);
      setViewerTechCommissionPercent(null);
      setViewerTechCommissionKnown(false);
    }
    if (user?.role === 'company') {
      profilesAPI.getCompanyProfile()
        .then(p => setCompanyProfileId(p?.id))
        .catch(() => setCompanyProfileId(null));
    } else {
      setCompanyProfileId(null);
    }
  }, [user]);

  useEffect(() => {
    const jobComplete = job?.status === 'finished' || job?.status === 'filled';
    if (jobComplete && auth.isAuthenticated()) {
      ratingsAPI.getReviewedJobIds()
        .then((res) => setReviewedJobIds(new Set((res.job_ids || []).map(Number))))
        .catch(() => setReviewedJobIds(new Set()));
    } else {
      setReviewedJobIds(new Set());
    }
  }, [job?.status, id]);

  useEffect(() => {
    const jobComplete = job?.status === 'finished' || job?.status === 'filled';
    if (jobComplete && id) {
      ratingsAPI.getByJob(id)
        .then((res) => {
          if (Array.isArray(res)) {
            setRatings(res);
            setOtherPartyHasReviewed(false);
            setCurrentUserHasReviewed(false);
          } else {
            setRatings(res.ratings || []);
            setOtherPartyHasReviewed(res.other_party_has_reviewed ?? false);
            setCurrentUserHasReviewed(res.current_user_has_reviewed ?? false);
          }
        })
        .catch(() => {
          setRatings([]);
          setOtherPartyHasReviewed(false);
          setCurrentUserHasReviewed(false);
        });
    } else {
      setRatings([]);
      setOtherPartyHasReviewed(false);
    }
  }, [job?.status, id]);

  useEffect(() => {
    const complete = job?.status === 'finished' || job?.status === 'filled';
    if (showReviewForm && user && complete) {
      const as = user.role === 'technician' ? 'technician' : 'company';
      ratingsAPI.getReviewCategories(as)
        .then(res => {
          const cats = res.categories || {};
          setReviewCategories(cats);
          setReviewData(prev => ({
            ...prev,
            category_scores: Object.keys(cats).reduce((acc, k) => ({ ...acc, [k]: 5 }), {}),
            comment: '',
            would_hire_again: null,
            would_recommend: null,
            on_time_status: '',
            request_again: null,
            would_work_again: null,
            payment_on_time: null,
            job_description_match: '',
          }));
        })
        .catch(() => setReviewCategories({}));
    }
  }, [showReviewForm, user, job?.status]);

  useEffect(() => {
    const accepted = job?.job_applications?.find(app => app.status === 'accepted' || app.status === 1);
    const techFromJob = accepted?.technician_profile;
    const techId = accepted?.technician_profile_id ?? techFromJob?.id;
    if (techFromJob?.user != null) {
      setClaimedTechnicianData(techFromJob);
    } else if (techId && (job?.status === 'reserved' || job?.status === 'finished' || job?.status === 'filled')) {
      profilesAPI.getTechnicianById(techId)
        .then((t) => setClaimedTechnicianData(t))
        .catch(() => setClaimedTechnicianData(null));
    } else {
      setClaimedTechnicianData(null);
    }
  }, [job?.job_applications, job?.status]);

  const handleClaimJob = async () => {
    if (!user || user.role !== 'technician') return;
    try {
      setClaiming(true);
      await jobsAPI.claim(id);
      trackTechnicianJobClaimed();
      await fetchJobDetails();
    } catch (err) {
      // A clash with existing work is not a refusal: offer the alternate schedules instead.
      const conflict = scheduleConflictFromError(err);
      if (conflict) {
        setScheduleConflict(conflict);
        return;
      }
      const reasons = Array.isArray(err?.details?.verification_reasons) ? err.details.verification_reasons : [];
      const reasonText = reasons.map((r) => `- ${r.message || r.code}`).join('\n');
      const message = reasonText
        ? `This job has verification requirements you still need to complete:\n${reasonText}`
        : (err.message || 'Failed to claim job');
      setAlertModal({ isOpen: true, title: 'Unable to claim job', message, variant: 'error' });
    } finally {
      setClaiming(false);
    }
  };

  const submitWeekendRequest = async () => {
    if (!weekendRequestDate) return;
    const startAt = `${weekendRequestDate}T${weekendRequestStartTime}`;
    const endAt = `${weekendRequestDate}T${weekendRequestEndTime}`;
    try {
      await jobsAPI.createWeekendRequest(id, {
        requested_date: weekendRequestDate,
        requested_start_at: new Date(startAt).toISOString(),
        requested_end_at: new Date(endAt).toISOString(),
        estimated_hours: 8,
        applicable_multiplier: 1.5,
        company_note: weekendRequestNote || null,
      });
      setWeekendRequestDate('');
      setWeekendRequestNote('');
      await fetchWeekendRequests();
      setAlertModal({ isOpen: true, title: 'Weekend request created', message: 'Weekend request was sent to the technician.', variant: 'success' });
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Unable to create weekend request', message: err.message || 'Failed to create weekend request', variant: 'error' });
    }
  };

  const respondToWeekendRequest = async (requestId, status) => {
    try {
      await jobsAPI.updateWeekendRequest(id, requestId, { status });
      await fetchWeekendRequests();
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Unable to update weekend request', message: err.message || 'Failed to update weekend request', variant: 'error' });
    }
  };

  const buildCounterPayload = () => ({
    proposed_hourly_rate_cents: counterForm.proposed_hourly_rate_cents
      ? Math.round(parseFloat(counterForm.proposed_hourly_rate_cents) * 100)
      : null,
    proposed_hours_per_day: counterForm.proposed_hours_per_day ? parseInt(counterForm.proposed_hours_per_day, 10) : null,
    proposed_days: counterForm.proposed_days ? parseInt(counterForm.proposed_days, 10) : null,
    // Keep backend contract stable while removing start-mode choice in UI.
    proposed_start_mode: 'hard_start',
    proposed_start_at: counterForm.proposed_start_at ? new Date(counterForm.proposed_start_at).toISOString() : null,
    proposed_end_at: counterForm.proposed_end_at ? new Date(counterForm.proposed_end_at).toISOString() : null,
  });

  const submitCounterOffer = async (e) => {
    e?.preventDefault?.();
    try {
      setSubmittingCounter(true);
      await jobsAPI.createCounterOffer(id, buildCounterPayload());
      await fetchCounterOffers();
      setAlertModal({ isOpen: true, title: 'Counter sent', message: 'Counter offer sent successfully.', variant: 'success' });
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Unable to send counter', message: err.message || 'Failed to send counter offer', variant: 'error' });
    } finally {
      setSubmittingCounter(false);
    }
  };

  const respondToCounter = async (action, offerId) => {
    try {
      setSubmittingCounter(true);
      if (action === 'accept') {
        try {
          await jobsAPI.acceptCounterOffer(offerId);
        } catch (err) {
          if (err.details?.payment_adjustment_required && err.details?.client_secret) {
            await confirmStripeCardPayment(err.details.client_secret);
            await jobsAPI.confirmFunding(id);
            await jobsAPI.acceptCounterOffer(offerId);
          } else {
            throw err;
          }
        }
      }
      if (action === 'decline') await jobsAPI.declineCounterOffer(offerId);
      if (action === 'counter') await jobsAPI.counterCounterOffer(offerId, buildCounterPayload());
      await Promise.all([fetchCounterOffers(), fetchJobDetails()]);
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Unable to respond', message: err.message || 'Failed to respond to counter offer', variant: 'error' });
    } finally {
      setSubmittingCounter(false);
    }
  };

  useEffect(() => {
    if (!job) return;
    const defaults = buildCounterDefaultsFromJob(job);
    setCounterForm(defaults);
    setCounterOriginalValues(defaults);
  }, [job]);

  const isCounterFieldEdited = (field) =>
    normalizeCounterFieldValue(field, counterForm[field]) !== normalizeCounterFieldValue(field, counterOriginalValues[field]);

  const renderCounterLedger = (field) => {
    if (!isCounterFieldEdited(field)) return null;
    return (
      <p className="text-xs text-red-600 mt-1">
        Edited from: {formatCounterOriginalValue(field, counterOriginalValues[field])}
      </p>
    );
  };

  const openCounterModal = () => {
    const defaults = buildCounterDefaultsFromJob(job);
    setCounterForm(defaults);
    setCounterOriginalValues(defaults);
    setCounterFieldEditor(null);
    setCounterFieldDraftValue('');
    setShowCounterModal(true);
  };

  const openCounterFieldEditor = (field) => {
    setCounterFieldEditor(field);
    setCounterFieldDraftValue(counterForm[field] ?? '');
  };

  const saveCounterFieldEdit = () => {
    if (!counterFieldEditor) return;
    setCounterForm((prev) => ({ ...prev, [counterFieldEditor]: counterFieldDraftValue }));
    setCounterFieldEditor(null);
    setCounterFieldDraftValue('');
  };

  const isJobClaimedByMe = () => {
    if (!technicianProfileId || !job?.job_applications) return false;
    return job.job_applications.some(
      app => String(app.technician_profile_id) === String(technicianProfileId) && (app.status === 'accepted' || app.status === 1)
    );
  };

  const handleBackToList = () => {
    navigate('/jobs');
  };

  const openEditModal = () => {
    const hasNewPricing = job.hourly_rate_cents != null && job.days != null;
    setEditData({
      description: job.description || '',
      skill_class: technicianClassSlug(job.skill_class),
      minimum_years_experience: job.minimum_years_experience != null ? String(job.minimum_years_experience) : '',
      notes: job.notes || '',
      required_certifications: (() => {
        const raw = job.required_certifications?.trim();
        const arr = raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : [];
        return arr.length ? arr : [''];
      })(),
      address: job.address || job.location || '',
      city: job.city || '',
      state: job.state || 'Texas',
      zip_code: job.zip_code || '',
      country: job.country || 'United States',
      hourly_rate_cents: hasNewPricing ? (job.hourly_rate_cents / 100).toFixed(2) : '',
      hours_per_day: String(job.hours_per_day ?? 8),
      days: job.days != null ? String(job.days) : '',
      scheduled_start_at: toDatetimeLocal(job.scheduled_start_at),
      scheduled_end_at: toDatetimeLocal(job.scheduled_end_at),
      go_live_at: toDatetimeLocal(job.go_live_at || new Date()),
      use_custom_go_live_at: hasCustomGoLiveAt(job),
      status: normalizeJobStatusKey(job),
    });
    setShowEditModal(true);
  };
  const closeEditModal = () => setShowEditModal(false);

  const openClaimedModal = async () => {
    setShowClaimedModal(true);
    setLoadingClaimed(true);
    try {
      const apps = job?.job_applications || [];
      const accepted = apps.find(app => app.status === 'accepted' || app.status === 1);
      let tech = accepted?.technician_profile || null;
      if (!tech && accepted?.technician_profile_id) {
        try {
          tech = await profilesAPI.getTechnicianById(accepted.technician_profile_id);
        } catch {
          tech = null;
        }
      }
      setClaimedBy(tech);
    } catch {
      setClaimedBy(null);
    } finally {
      setLoadingClaimed(false);
    }
  };
  const closeClaimedModal = () => setShowClaimedModal(false);

  const handleEditChange = (e) => {
    const { name, value } = e.target;
    setEditData(prev => ({ ...prev, [name]: value }));
  };

  const patchEditAddress = (patch) => {
    setEditData((prev) => ({
      ...prev,
      ...(patch.address !== undefined ? { address: patch.address } : {}),
      ...(patch.city !== undefined ? { city: patch.city } : {}),
      ...(patch.state !== undefined ? { state: patch.state } : {}),
      ...(patch.zip_code !== undefined ? { zip_code: patch.zip_code } : {}),
      ...(patch.country !== undefined ? { country: patch.country } : {}),
    }));
  };

  const handleEditCertChange = (idx, value) => {
    setEditData(prev => {
      const next = [...(prev.required_certifications || [''])];
      next[idx] = value;
      return { ...prev, required_certifications: next };
    });
  };

  const handleEditCertRemove = (idx) => {
    setEditData(prev => ({
      ...prev,
      required_certifications: (prev.required_certifications || ['']).filter((_, i) => i !== idx),
    }));
  };

  const handleEditCertAdd = () => {
    setEditData(prev => ({
      ...prev,
      required_certifications: [...(prev.required_certifications || ['']), ''],
    }));
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!isTechnicianClass(editData.skill_class)) {
      setAlertModal({
        isOpen: true,
        title: 'Class required',
        message: 'Select a class (Apprentice, Journeyman, or Master).',
        variant: 'error',
      });
      return;
    }
    setSavingEdit(true);
    try {
      const hr = parseFloat(editData.hourly_rate_cents) || 0;
      const hpd = parseInt(editData.hours_per_day, 10) || 8;
      const d = parseInt(editData.days, 10) || 0;
      const jobAmount = hr * hpd * d;

      const years = (editData.minimum_years_experience || '').toString().trim() === ''
        ? null
        : parseInt(editData.minimum_years_experience, 10);
      const payload = {
        description: editData.description,
        skill_class: (editData.skill_class || '').trim(),
        minimum_years_experience: years != null && !Number.isNaN(years) ? years : null,
        notes: (editData.notes || '').trim() || null,
        required_certifications: Array.isArray(editData.required_certifications) && editData.required_certifications.filter((c) => c?.trim()).length
          ? editData.required_certifications.filter((c) => c?.trim()).join(", ")
          : null,
        address: editData.address,
        city: editData.city,
        state: editData.state,
        zip_code: editData.zip_code,
        country: editData.country,
        location: [editData.city, editData.state].filter(Boolean).join(', '),
        scheduled_start_at: editData.scheduled_start_at ? new Date(editData.scheduled_start_at).toISOString() : null,
        scheduled_end_at: editData.scheduled_end_at ? new Date(editData.scheduled_end_at).toISOString() : null,
        go_live_at: editData.use_custom_go_live_at && editData.go_live_at ? new Date(editData.go_live_at).toISOString() : null,
      };
      if (jobAmount > 0) {
        payload.hourly_rate_cents = Math.round(hr * 100);
        payload.hours_per_day = hpd;
        payload.days = d;
      } else {
        payload.hourly_rate_cents = null;
        payload.hours_per_day = null;
        payload.days = null;
      }
      payload.status = editData.status;
      await jobsAPI.update(job.id, payload);
      await fetchJobDetails();
      closeEditModal();
    } catch (err) {
      setAlertModal({
        isOpen: true,
        title: 'Unable to update job',
        message: err?.message || 'Failed to update job',
        variant: 'error',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDenyTechnician = () => {
    setShowDenyConfirm(true);
  };

  const confirmDenyTechnician = async () => {
    setShowDenyConfirm(false);
    setDenying(true);
    try {
      await jobsAPI.deny(job.id);
      await fetchJobDetails();
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Unable to deny', message: err.message || 'Failed to deny', variant: 'error' });
    } finally {
      setDenying(false);
    }
  };

  const handleMessageCompany = async () => {
    if (!user || !id) return;
    try {
      const techId = user.role === 'company' ? (acceptedApp?.technician_profile_id ?? claimedTechnician?.id) : null;
      const conv = await conversationsAPI.createForJob(id, techId);
      setMessageConversationId(conv.id);
      setShowMessageModal(true);
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Unable to start conversation', message: err.message || 'Failed to start conversation', variant: 'error' });
    }
  };

  const handleMarkComplete = async () => {
    setMarkingComplete(true);
    try {
      await jobsAPI.finish(job.id);
      await fetchJobDetails();
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Unable to complete', message: err.message || 'Failed to mark complete', variant: 'error' });
    } finally {
      setMarkingComplete(false);
    }
  };

  const handleDeleteJob = async () => {
    if (!job?.id) return;
    if (!window.confirm('Delete this job post? This cannot be undone.')) return;
    setDeletingJob(true);
    try {
      await jobsAPI.delete(job.id);
      navigate('/jobs');
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Unable to delete job', message: err.message || 'Failed to delete job', variant: 'error' });
    } finally {
      setDeletingJob(false);
    }
  };

  const submitJobIssueReport = async (e) => {
    e.preventDefault();
    if (!reportBody.trim()) {
      setAlertModal({ isOpen: true, title: 'Describe the issue', message: 'Please enter a short description.', variant: 'error' });
      return;
    }
    setReportSubmitting(true);
    try {
      await jobIssueReportsAPI.create(job.id, { body: reportBody.trim(), category: 'job_issue' });
      setShowReportModal(false);
      setReportBody('');
      setAlertModal({ isOpen: true, title: 'Report sent', message: 'Thanks — we will review this and follow up if needed.', variant: 'success' });
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Could not send report', message: err.message || 'Try again later.', variant: 'error' });
    } finally {
      setReportSubmitting(false);
    }
  };

  const canLeaveReview = () => {
    if (!user || !job) return false;
    const concluded = job.status === 'finished' || job.ended_early || job.effective_status === 'ended_early' || job.effective_status === 'completed';
    if (!concluded) return false;
    if (user.role === 'company' && job.company_profile_id === companyProfileId) return true;
    if (user.role === 'technician') return true;
    return false;
  };

  const hasAlreadyReviewed = () => {
    if (currentUserHasReviewed) return true;
    const jobIdNum = parseInt(id, 10);
    if (!isNaN(jobIdNum) && reviewedJobIds.has(jobIdNum)) return true;
    if (!ratings.length) return false;
    const reviewerType = user?.role === 'company' ? 'CompanyProfile' : 'TechnicianProfile';
    const reviewerId = user?.role === 'company' ? companyProfileId : technicianProfileId;
    return ratings.some(r =>
      r.reviewer_type === reviewerType &&
      String(r.reviewer_id) === String(reviewerId)
    );
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    const { category_scores } = reviewData;
    const keys = Object.keys(reviewCategories);
    if (!keys.length || !keys.every(k => category_scores[k] >= 1 && category_scores[k] <= 5)) {
      setAlertModal({ isOpen: true, title: 'Complete your rating', message: 'Please rate all categories (1-5 stars each).', variant: 'error' });
      return;
    }
    if ((reviewData.comment || '').trim().length < 40) {
      setAlertModal({ isOpen: true, title: 'Add more detail', message: 'Please write at least 40 characters so the review is useful.', variant: 'error' });
      return;
    }
    if (user?.role === 'company') {
      if (reviewData.would_hire_again == null || reviewData.would_recommend == null || reviewData.request_again == null || !reviewData.on_time_status) {
        setAlertModal({ isOpen: true, title: 'Complete required questions', message: 'Please answer all required follow-up questions.', variant: 'error' });
        return;
      }
    } else if (user?.role === 'technician') {
      if (reviewData.would_work_again == null || reviewData.payment_on_time == null || !reviewData.job_description_match) {
        setAlertModal({ isOpen: true, title: 'Complete required questions', message: 'Please answer all required follow-up questions.', variant: 'error' });
        return;
      }
    }
    try {
      setSubmittingReview(true);
      const payload = {
        category_scores: { ...category_scores },
        comment: reviewData.comment || '',
        would_hire_again: reviewData.would_hire_again,
        would_recommend: reviewData.would_recommend,
        on_time_status: reviewData.on_time_status || undefined,
        request_again: reviewData.request_again,
        would_work_again: reviewData.would_work_again,
        payment_on_time: reviewData.payment_on_time,
        job_description_match: reviewData.job_description_match || undefined,
      };
      await ratingsAPI.create(job.id, payload);
      setCurrentUserHasReviewed(true);
      setReviewedJobIds((prev) => new Set([...prev, job.id]));
      const updated = await ratingsAPI.getByJob(job.id);
      const ratingsList = Array.isArray(updated) ? updated : (updated.ratings || []);
      setRatings(ratingsList);
      setOtherPartyHasReviewed(Array.isArray(updated) ? false : (updated.other_party_has_reviewed ?? false));
      setCurrentUserHasReviewed(Array.isArray(updated) ? true : (updated.current_user_has_reviewed ?? true));
      setShowReviewForm(false);
      setReviewData({
        category_scores: {},
        comment: '',
        would_hire_again: null,
        would_recommend: null,
        on_time_status: '',
        request_again: null,
        would_work_again: null,
        payment_on_time: null,
        job_description_match: '',
      });
    } catch (err) {
      setAlertModal({ isOpen: true, title: 'Unable to submit review', message: err.message || 'Failed to submit review', variant: 'error' });
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto mt-10 max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
          <div className="text-base font-semibold text-slate-700">Loading job details...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto mt-10 max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-12 text-center shadow-sm">
          <div className="text-base font-semibold text-red-700">{error}</div>
        </div>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="mx-auto mt-10 max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-12 text-center shadow-sm">
          <div className="text-base font-semibold text-red-700">Job not found</div>
        </div>
      </div>
    );
  }

  const currentUser = user || auth.getUser();
  const pendingCounter = counterOffers.find((o) => o.status === 'pending_company' || o.status === 'pending_technician');
  const canRespondToPendingCounter = !!pendingCounter && (
    (currentUser?.role === 'company' && pendingCounter.status === 'pending_company') ||
    (currentUser?.role === 'technician' && pendingCounter.status === 'pending_technician') ||
    currentUser?.role === 'admin'
  );
  const acceptedApp = job?.job_applications?.find(app => app.status === 'accepted' || app.status === 1);
  const hasAcceptedApplication = Boolean(acceptedApp);
  const claimedTechnician = claimedTechnicianData || acceptedApp?.technician_profile;
  const isCompanyViewingOwnClaimedJob = currentUser?.role === 'company' && job?.company_profile_id === companyProfileId && (job?.status === 'reserved' || job?.status === 'finished' || job?.status === 'filled') && (claimedTechnician || acceptedApp?.technician_profile_id);
  const isAdmin = currentUser?.role === 'admin' || auth.isAdmin();
  const isCompanyOwner = currentUser?.role === 'company' && (
    (companyProfileId && String(job?.company_profile_id) === String(companyProfileId)) ||
    (currentUser?.id && String(job?.company_profile?.user_id) === String(currentUser.id))
  );
  const canManageJob = isAdmin || isCompanyOwner;

  const confirmFundJob = async () => {
    if (!job?.id || !fundPreview?.payment_method_id) return;
    try {
      setFundingJob(true);
      const result = await jobsAPI.fundJob(job.id, {
        confirmed_amount_cents: fundPreview.amount_due_cents,
        confirmed_payment_method_id: fundPreview.payment_method_id,
      });
      if (result?.payment_adjustment_required && result?.client_secret) {
        await confirmStripeCardPayment(result.client_secret);
        await jobsAPI.confirmFunding(job.id);
      }
      await fetchJobDetails();
      if (result?.payment_processing) {
        setAlertModal({
          isOpen: true,
          title: 'Bank debit processing',
          message: result.message || 'ACH payment is processing. Work stays blocked until the bank debit succeeds.',
          variant: 'info',
        });
      } else {
        setAlertModal({
          isOpen: true,
          title: 'Job funded',
          message: 'The outstanding balance was collected. Work can proceed once funding shows as funded.',
          variant: 'success',
        });
      }
    } catch (err) {
      setAlertModal({
        isOpen: true,
        title: 'Unable to fund job',
        message: err.message || 'Funding failed',
        variant: 'error',
      });
    } finally {
      setFundingJob(false);
    }
  };

  const assignmentInProgress = ['reserved', 'filled', 'accepted'].includes(job.status) && !job.ended_early && job.effective_status !== 'ended_early' && job.effective_status !== 'completed' && job.status !== 'finished';
  const assignmentEndedEarly = Boolean(job.ended_early || job.terminated_at || job.effective_status === 'ended_early');
  const showTopTechOpenActions = currentUser?.role === 'technician' && canTechnicianClaim(job);
  const technicianScheduleConflict = currentUser?.role === 'technician' && hasScheduleConflict(job);
  const technicianScheduleBlocked = currentUser?.role === 'technician' && isScheduleUnavailable(job);
  const rollingSummaryText = rollingRuleSummary(job);
  const jobMapUrl = buildMapEmbedUrl(job);
  const workingDaysText = formatWorkingDays(job) || 'Monday, Tuesday, Wednesday, Thursday, Friday';
  const weekendPolicyText = formatWeekendPolicySummary(job) || 'No weekend policy specified';
  const overtimePolicyText = formatOvertimeSummary(job);

  const canReportIssue =
    currentUser &&
    (currentUser.role === 'admin' ||
      (currentUser.role === 'company' && companyProfileId && job.company_profile_id === companyProfileId) ||
      (currentUser.role === 'technician' && isJobClaimedByMe()));

  const getPublicJobShareUrl = () => {
    if (!job?.share_token) return '';
    return `${window.location.origin}/jobs/shared/${job.share_token}`;
  };

  const handleCopyPublicJobLink = async () => {
    const url = getPublicJobShareUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      if (copyShareFeedbackTimerRef.current) clearTimeout(copyShareFeedbackTimerRef.current);
      setShareLinkCopied(true);
      copyShareFeedbackTimerRef.current = setTimeout(() => setShareLinkCopied(false), 2500);
    } catch {
      setAlertModal({
        isOpen: true,
        title: 'Could not copy',
        message: 'Copy the link manually or try again.',
        variant: 'error',
      });
    }
  };

  const handleNativeShareJob = async () => {
    const url = getPublicJobShareUrl();
    if (!url || typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: job.title || 'TechFlash job',
        text: job.title ? `Job on TechFlash: ${job.title}` : 'Job on TechFlash',
        url,
      });
    } catch (e) {
      if (e?.name !== 'AbortError') await handleCopyPublicJobLink();
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-10" data-demo="job-detail-card">
      <div className="mb-8">
        <div className="mb-5 flex items-center gap-4">
          <Link to="/dashboard" className="text-blue-600 hover:text-blue-800 text-sm font-medium">Dashboard</Link>
          <span className="text-slate-400">|</span>
          <button 
            onClick={handleBackToList} 
            className="flex items-center text-blue-600 hover:text-blue-800 text-sm font-medium"
          >
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Jobs
          </button>
        </div>
        
        <div className="flex flex-wrap justify-between items-start mb-6 gap-4">
          <div className="min-w-0 flex-1">
            {isFlagshipDemoJob(job) && (
              <span className="inline-flex items-center gap-1 mb-2 rounded-md bg-orange-50 border border-orange-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-orange-800">
                Featured job · Houston
              </span>
            )}
            <h1 className="text-3xl font-bold text-gray-900 leading-tight">{job.title}</h1>
            {(job.potential_full_time || technicianScheduleConflict) && (
              <div className="mt-2 flex flex-wrap gap-1">
                <WorkScheduleBadge job={job} />
                {job.potential_full_time && <PotentialFullTimeBadge />}
                {technicianScheduleConflict && <ScheduleConflictBadge />}
              </div>
            )}
          </div>
          <div className="flex items-center gap-3 flex-wrap justify-end shrink-0">
            <JobStatusBadge job={job} size="md" />
            {job.share_token && (
              <>
                <button
                  type="button"
                  onClick={handleCopyPublicJobLink}
                className="px-3 py-1.5 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40"
                >
                  {shareLinkCopied ? 'Copied!' : 'Copy public link'}
                </button>
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={handleNativeShareJob}
                    className="px-3 py-1.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                  >
                    Share
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {job.potential_full_time && (
          <div className="mb-6 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
            <h2 className="text-sm font-semibold text-indigo-900">Potential full-time opportunity</h2>
            <p className="mt-1 text-sm text-indigo-900">
              {job.potential_full_time_disclaimer
                || 'This position may lead to a permanent role with the company. Permanent employment is not guaranteed.'}
            </p>
          </div>
        )}

        {showTopTechOpenActions && (
          <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            {rollingSummaryText && (
              <p className="text-sm text-slate-700 mb-3">{rollingSummaryText}</p>
            )}
            {technicianScheduleConflict && (
              <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                This job overlaps work you have already claimed. Claiming will show you the
                schedules you could actually work and send your choice to the company as a
                counter offer.
              </div>
            )}
            {technicianScheduleBlocked && (
              <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                {unavailableReasonText(job)
                  || 'This job cannot be claimed because it overlaps work you have already committed to.'}
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleClaimJob}
                disabled={claiming}
                className="px-4 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              >
                {claiming ? 'Claiming...' : 'Claim'}
              </button>
              <button
                onClick={openCounterModal}
                className="px-4 py-2.5 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
              >
                Counter
              </button>
              <button
                onClick={handleMessageCompany}
                className="px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              >
                Message
              </button>
            </div>
          </div>
        )}

        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-800">Schedule and compensation</h2>
            <WorkScheduleBadge job={job} />
          </div>
          <WorkScheduleDetails job={job} />
          <p className="text-sm text-slate-700"><span className="font-medium">Standard working days:</span> {workingDaysText}</p>
          <p className="text-sm text-slate-700"><span className="font-medium">Weekend work:</span> {weekendPolicyText}</p>
          <p className="text-sm text-slate-700"><span className="font-medium">Overtime:</span> {overtimePolicyText}</p>
          {job?.schedule_and_pay_summary && (
            <p className="text-xs text-slate-600 mt-2">{job.schedule_and_pay_summary}</p>
          )}
        </div>

        {(job?.weekend_work_policy === 'optional' || (Array.isArray(weekendRequests) && weekendRequests.length > 0)) && (
          <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-800 mb-2">Optional weekend requests</h2>
            {isCompanyOwner && job?.weekend_work_policy === 'optional' && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-3">
                <input type="date" className="rounded border border-slate-300 px-2 py-1 text-sm" value={weekendRequestDate} onChange={(e) => setWeekendRequestDate(e.target.value)} />
                <input type="time" className="rounded border border-slate-300 px-2 py-1 text-sm" value={weekendRequestStartTime} onChange={(e) => setWeekendRequestStartTime(e.target.value)} />
                <input type="time" className="rounded border border-slate-300 px-2 py-1 text-sm" value={weekendRequestEndTime} onChange={(e) => setWeekendRequestEndTime(e.target.value)} />
                <button type="button" className="rounded bg-blue-600 text-white text-sm px-3 py-2" onClick={submitWeekendRequest}>
                  Request weekend work
                </button>
              </div>
            )}
            {isCompanyOwner && job?.weekend_work_policy === 'optional' && (
              <textarea
                className="w-full rounded border border-slate-300 px-2 py-1 text-sm mb-3"
                placeholder="Company note (optional)"
                value={weekendRequestNote}
                onChange={(e) => setWeekendRequestNote(e.target.value)}
              />
            )}
            {loadingWeekendRequests ? (
              <p className="text-sm text-slate-500">Loading weekend requests...</p>
            ) : weekendRequests.length === 0 ? (
              <p className="text-sm text-slate-500">No weekend requests yet.</p>
            ) : (
              <div className="space-y-2">
                {weekendRequests.map((request) => (
                  <div key={request.id} className="rounded border border-slate-200 p-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span>{new Date(request.requested_start_at).toLocaleString()} - {new Date(request.requested_end_at).toLocaleTimeString()}</span>
                      <span className="text-xs uppercase tracking-wide text-slate-600">{request.status?.replaceAll('_', ' ')}</span>
                    </div>
                    {request.company_note ? <p className="text-xs text-slate-600 mt-1">{request.company_note}</p> : null}
                    {currentUser?.role === 'technician' && request.status === 'requested_by_company' && (
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={() => respondToWeekendRequest(request.id, 'accepted_by_technician')} className="rounded bg-emerald-600 text-white text-xs px-2 py-1">Accept</button>
                        <button type="button" onClick={() => respondToWeekendRequest(request.id, 'declined_by_technician')} className="rounded bg-red-600 text-white text-xs px-2 py-1">Decline</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {(job.go_live_at || (Array.isArray(job.timeline_events) && job.timeline_events.length > 0)) && (
        <div className="mb-6 bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-800 mb-3">Job and payment timeline</h2>
          <div className="flex gap-2 overflow-x-auto pb-1 snap-x">
            {job.go_live_at && (
              <div className="min-w-[148px] snap-start rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
                <p className="text-xs font-medium text-blue-900">Go Live</p>
                <p className="text-xs text-gray-600 mt-1">
                  {new Date(job.go_live_at).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
            )}
            {Array.isArray(job.timeline_events) && job.timeline_events.map((ev, evIdx) => (
              <div
                key={`${ev.key ?? 'event'}-${ev.at ?? ''}-${evIdx}`}
                className="min-w-[148px] snap-start rounded-lg bg-gray-50 border border-gray-100 px-3 py-2"
              >
                <p className="text-xs font-medium text-blue-900">{ev.label}</p>
                <p className="text-xs text-gray-500 mt-1">
                  {ev.at
                    ? new Date(ev.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                    : '—'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {job.certification_match && currentUser?.role === 'technician' && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-900">Certificate match (estimate)</p>
          <p className="text-2xl font-bold text-amber-800 mt-1">{job.certification_match.percent}%</p>
          <p className="text-xs text-amber-900/80 mt-1">
            {job.certification_match.total === 0
              ? 'No certifications required for this job.'
              : `${job.certification_match.matched} of ${job.certification_match.total} required items matched from your uploaded certificates.`}
          </p>
          {job.certification_match.missing_labels?.length > 0 && (
            <p className="text-xs text-amber-900 mt-2">Not clearly matched: {job.certification_match.missing_labels.join(', ')}</p>
          )}
        </div>
      )}

      {job.payment_summary && (
        <div className="mb-6 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700 space-y-1">
          <p>
            <span className="font-medium">Pay basis: </span>
            {payBasisLabel(job.pay_basis || job.payment_summary.pay_basis)}
          </p>
          <p>
            <span className="font-medium">Funding: </span>
            {job.funding_status === 'funded' && (job.payment_summary.fully_funded ? 'Funded.' : 'Partially funded.')}
            {job.posted_under_funding_waiver && job.funding_status !== 'funded' &&
              'Posted under funding exemption — no company payment collected.'}
            {job.funding_status === 'adjustment_required' &&
              (job.payment_summary?.ach_processing
                ? 'ACH bank debit is processing. This job stays unpublished until the payment succeeds.'
                : 'Additional payment is required before these terms can proceed.')}
            {job.funding_status === 'funding_failed' && 'The last collection attempt failed. This job is not listed until payment succeeds.'}
            {job.funding_status === 'unfunded' && !job.posted_under_funding_waiver && 'Not funded yet.'}
            {!job.funding_status && 'Funding status unavailable.'}
            {job.payment_summary?.latest_payment_method_display && (
              <span className="block text-xs text-slate-500 mt-1">
                Method: {job.payment_summary.latest_payment_method_display}
                {job.payment_summary.latest_payment_status
                  ? ` · ${job.payment_summary.latest_payment_status}`
                  : ''}
              </span>
            )}
          </p>
          {job.payment_summary.amount_due_cents > 0 && (
            <p className="text-amber-800">Amount still due: ${((job.payment_summary.amount_due_cents) / 100).toFixed(2)}</p>
          )}
          {job.payment_summary.transferred_cents > 0 && <p>Released to technician.</p>}
          {canManageJob && job.payment_summary?.post_publish_funding_enabled !== false && fundPreview?.amount_due_cents > 0 && (
            <div className="mt-3 rounded border border-amber-200 bg-white px-3 py-2 space-y-2">
              <p className="font-medium text-amber-950">Fund remaining balance</p>
              <p>
                Exact amount: ${((fundPreview.amount_due_cents || 0) / 100).toFixed(2)}
                {fundPreview.payment_method_type ? ` · Method: ${fundPreview.payment_method_type}` : ''}
              </p>
              <p className="text-xs text-slate-600">
                Confirming charges your default payment method. ACH processing does not unlock work until the bank debit succeeds.
              </p>
              <button
                type="button"
                disabled={fundingJob || !fundPreview.payment_method_id}
                onClick={confirmFundJob}
                className="rounded bg-amber-800 px-3 py-1.5 text-white text-sm disabled:opacity-50"
              >
                {fundingJob ? 'Funding…' : 'Confirm and fund'}
              </button>
            </div>
          )}
        </div>
      )}
      {job.status === 'pending_funding' && canManageJob && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This job is unpublished until funding is completed.
        </div>
      )}
      {assignmentEndedEarly && (
        <div className="mb-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800">
          This assignment ended early{job.termination?.effective_end_at ? ` on ${new Date(job.termination.effective_end_at).toLocaleString()}` : ''}.
          {job.termination?.reason_label ? ` Reason: ${job.termination.reason_label}.` : ''}
          {' '}Approved work remains payable. Remaining scheduled work was canceled.
        </div>
      )}

      {['filled', 'reserved', 'accepted', 'finished'].includes(job.status) && (canManageJob || isJobClaimedByMe()) && (
        <JobTimeEntriesPanel
          job={job}
          canManage={canManageJob}
          canSubmit={canManageJob || isJobClaimedByMe()}
          onChanged={fetchJobDetails}
        />
      )}

      {canReportIssue && (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="text-sm font-medium text-orange-700 hover:text-orange-900 underline"
          >
            Report an issue with this job
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2">
          <div className="bg-white border border-gray-200 rounded-lg p-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div className="flex items-center">
                <svg className="w-5 h-5 text-gray-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                </svg>
                <div>
                  <p className="text-sm text-gray-500">Location</p>
                  <p className="font-medium">{job.location}</p>
                </div>
              </div>
              {((job?.job_amount_cents ?? job?.price_cents ?? 0) > 0) && (
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-gray-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M8.433 7.418c.155-.103.346-.196.567-.267v1.698a2.305 2.305 0 01-.567-.267C8.07 8.34 8 8.114 8 8c0-.114.07-.34.433-.582zM11 12.849v-1.698c.22.071.412.164.567.267.364.243.433.468.433.582 0 .114-.07.34-.433.582a2.305 2.305 0 01-.567.267z" />
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-13a1 1 0 10-2 0v.092a4.535 4.535 0 00-1.676.662C6.602 6.234 6 7.009 6 8c0 .99.602 1.765 1.324 2.246.48.32 1.054.545 1.676.662v1.941c-.391-.127-.68-.317-.843-.504a1 1 0 10-1.51 1.31c.562.649 1.413 1.076 2.353 1.253V15a1 1 0 102 0v-.092a4.535 4.535 0 001.676-.662C13.398 13.766 14 12.991 14 12c0-.99-.602-1.765-1.324-2.246A4.535 4.535 0 0011 9.092V7.151c.391.127.68.317.843.504a1 1 0 101.511-1.31c-.563-.649-1.413-1.076-2.354-1.253V5z" clipRule="evenodd" />
                  </svg>
                  <div>
                    <p className="text-sm text-gray-500">{jobAmountCaption(job.pay_basis)}</p>
                    <p className="font-medium">${((job?.job_amount_cents ?? job?.price_cents ?? 0) / 100).toFixed(2)}</p>
                    {currentUser?.role === 'technician' && !viewerTechCommissionKnown && (
                      <p className="text-xs text-gray-400">Loading your payout estimate…</p>
                    )}
                    {currentUser?.role === 'technician' &&
                      viewerTechCommissionKnown &&
                      viewerTechCommissionPercent != null &&
                      (() => {
                        const jobAmountCents = job?.job_amount_cents ?? job?.price_cents ?? 0;
                        const takeHomeCents = technicianTakeHomeCents(jobAmountCents, viewerTechCommissionPercent);
                        const earnLabel = (takeHomeCents / 100).toFixed(2);
                        const pctLabel = formatPlatformFeePercent(viewerTechCommissionPercent);
                        return (
                          <p className="text-xs text-gray-500">
                            You earn ${earnLabel}
                            {` (includes ${pctLabel}% platform fee)`}
                          </p>
                        );
                      })()}
                    {currentUser?.role !== 'technician' &&
                      (job?.company_charge_cents ?? 0) > 0 &&
                      (() => {
                        const pct = resolvedCompanyFeePercentFromJob(job);
                        const pctLabel = pct != null ? formatPlatformFeePercent(pct) : null;
                        return (
                          <p className="text-xs text-gray-500">
                            You pay ${((job.company_charge_cents) / 100).toFixed(2)}
                            {pctLabel != null ? ` (incl. ${pctLabel}% platform fee)` : ' (incl. platform fee)'}
                          </p>
                        );
                      })()}
                  </div>
                </div>
              )}
              <div className="flex items-center md:col-span-2">
                <svg className="w-5 h-5 text-gray-400 mr-3 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                </svg>
                <div className="flex-1 min-w-0">
                  {isCompanyViewingOwnClaimedJob && claimedTechnician ? (
                    <>
                      <p className="text-sm text-gray-500">Technician</p>
                      <p className="font-medium flex items-center gap-2">
                        {claimedTechnician.user?.email || claimedTechnician.trade_type || 'Technician'}
                        {claimedTechnician.average_rating != null && (
                          <span className="inline-flex items-center text-amber-600 text-sm">
                            ★ {Number(claimedTechnician.average_rating).toFixed(1)}
                          </span>
                        )}
                      </p>
                      <Link
                        to={`/technicians/${claimedTechnician.id}`}
                        className="inline-block mt-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-md hover:bg-blue-700 transition-colors"
                      >
                        View Technician Profile
                      </Link>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-gray-500">Company</p>
                      <p className="font-medium flex items-center gap-2">
                        {job.company_profile?.company_name || 'Company'}
                        {job.company_profile?.average_rating != null && (
                          <span className="inline-flex items-center text-amber-600 text-sm">
                            ★ {Number(job.company_profile.average_rating).toFixed(1)}
                          </span>
                        )}
                      </p>
                      {job.company_profile?.electrical_license_number && (
                        <p className="text-sm text-gray-600 mt-1">
                          License #: {job.company_profile.electrical_license_number}
                        </p>
                      )}
                      {currentUser?.role === 'technician' && (
                        <Link
                          to={`/companies/${job.company_profile_id ?? job.company_profile?.id ?? ''}`}
                          className="inline-block mt-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-md hover:bg-blue-700 transition-colors"
                        >
                          View Company Profile
                        </Link>
                      )}
                    </>
                  )}
                </div>
              </div>
              
              <div className="flex items-center">
                <svg className="w-5 h-5 text-gray-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
                </svg>
                <div>
                  <p className="text-sm text-gray-500">Industry</p>
                  <p className="font-medium">{job.company_profile?.industry || 'N/A'}</p>
                </div>
              </div>
              
              <div className="flex items-center">
                <svg className="w-5 h-5 text-gray-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
                </svg>
                <div>
                  <p className="text-sm text-gray-500">Posted</p>
                  <p className="font-medium">
                    {new Date(job.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
              {job.go_live_at && (
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-gray-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                  </svg>
                  <div>
                    <p className="text-sm text-gray-500">Go Live</p>
                    <p className="font-medium">
                      {new Date(job.go_live_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                </div>
              )}
              <div className="flex items-center">
                <svg className="w-5 h-5 text-gray-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                </svg>
                <div>
                  <p className="text-sm text-gray-500">Start</p>
                  <p className="font-medium">
                    {job.scheduled_start_at
                      ? new Date(job.scheduled_start_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
                      : 'Not scheduled'}
                  </p>
                </div>
              </div>
              <div className="flex items-center">
                <svg className="w-5 h-5 text-gray-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 6a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 6a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
                </svg>
                <div>
                  <p className="text-sm text-gray-500">Start mode</p>
                  <p className="font-medium">{job.start_mode === 'rolling_start' ? 'Rolling start' : 'Hard start'}</p>
                </div>
              </div>
              <div className="flex items-center">
                <svg className="w-5 h-5 text-gray-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                </svg>
                <div>
                  <p className="text-sm text-gray-500">Finish</p>
                  <p className="font-medium">
                    {job.scheduled_end_at
                      ? new Date(job.scheduled_end_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
                      : 'Not scheduled'}
                  </p>
                </div>
              </div>
            </div>

            {jobMapUrl && (
              <div className="mb-6">
                <h3 className="text-xl font-semibold text-gray-900 mb-3">Job Map</h3>
                <div className="overflow-hidden rounded-lg border border-gray-200">
                  <iframe
                    title="Job map"
                    src={jobMapUrl}
                    width="100%"
                    height="260"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              </div>
            )}

            {counterOffers.length > 0 || loadingCounterOffers ? (
              <div className="mb-6 rounded-lg border border-gray-200 p-4">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Counter offers</h3>
                {loadingCounterOffers ? (
                  <p className="text-sm text-gray-500 mb-3">Loading...</p>
                ) : (
                  <div className="space-y-2 mb-3">
                    {counterOffers.slice(0, 4).map((offer) => (
                      <div key={offer.id} className="text-sm bg-gray-50 border border-gray-200 rounded p-2">
                        <span className="font-medium">{offer.created_by_role === 'technician' ? 'Tech' : 'Company'}</span>
                        {offer.created_by_role === 'technician' && offer.technician_profile_id ? (
                          <Link
                            to={`/technicians/${offer.technician_profile_id}`}
                            className="ml-2 text-blue-700 hover:underline"
                          >
                            View profile
                          </Link>
                        ) : null}
                        {offer.created_by_role === 'company' && offer.company_profile_id ? (
                          <Link
                            to={`/companies/${offer.company_profile_id}`}
                            className="ml-2 text-blue-700 hover:underline"
                          >
                            View profile
                          </Link>
                        ) : null}
                        {offer.proposal_kind === 'schedule' ? (
                          <>{' '}proposed a different schedule ({offer.status})</>
                        ) : (
                          <>{' '}offered ${offer.proposed_hourly_rate_cents ? (offer.proposed_hourly_rate_cents / 100).toFixed(2) : '—'}/hr, {offer.proposed_hours_per_day || '—'}h/day, {offer.proposed_days || '—'} days ({offer.status})</>
                        )}
                        <ScheduleProposalSummary offer={offer} />
                      </div>
                    ))}
                    {counterOffers.length === 0 && <p className="text-sm text-gray-500">No counter offers yet.</p>}
                  </div>
                )}
                {((currentUser?.role === 'technician' && canTechnicianClaim(job)) || canRespondToPendingCounter) && (
                  <form onSubmit={submitCounterOffer} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <input className="border rounded p-2 text-sm w-full" type="number" min="0" step="0.01" placeholder="$/hr" value={counterForm.proposed_hourly_rate_cents} onChange={(e) => setCounterForm((p) => ({ ...p, proposed_hourly_rate_cents: e.target.value }))} />
                        {renderCounterLedger('proposed_hourly_rate_cents')}
                      </div>
                      <div>
                        <input className="border rounded p-2 text-sm w-full" type="number" min="1" max="24" placeholder="hr/day" value={counterForm.proposed_hours_per_day} onChange={(e) => setCounterForm((p) => ({ ...p, proposed_hours_per_day: e.target.value }))} />
                        {renderCounterLedger('proposed_hours_per_day')}
                      </div>
                      <div>
                        <input className="border rounded p-2 text-sm w-full" type="number" min="1" placeholder="days" value={counterForm.proposed_days} onChange={(e) => setCounterForm((p) => ({ ...p, proposed_days: e.target.value }))} />
                        {renderCounterLedger('proposed_days')}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <input className="border rounded p-2 text-sm w-full" type="datetime-local" value={counterForm.proposed_start_at} onChange={(e) => setCounterForm((p) => ({ ...p, proposed_start_at: e.target.value }))} />
                        {renderCounterLedger('proposed_start_at')}
                      </div>
                      <div>
                        <input className="border rounded p-2 text-sm w-full" type="datetime-local" value={counterForm.proposed_end_at} onChange={(e) => setCounterForm((p) => ({ ...p, proposed_end_at: e.target.value }))} />
                        {renderCounterLedger('proposed_end_at')}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {currentUser?.role === 'technician' && (
                        <button type="submit" disabled={submittingCounter} className="px-3 py-2 bg-indigo-600 text-white rounded text-sm disabled:opacity-50">
                          {submittingCounter ? 'Sending...' : 'Send counter'}
                        </button>
                      )}
                      {canRespondToPendingCounter && pendingCounter && (
                        <>
                          <button type="button" disabled={submittingCounter} onClick={() => respondToCounter('accept', pendingCounter.id)} className="px-3 py-2 bg-green-600 text-white rounded text-sm disabled:opacity-50">Accept</button>
                          <button type="button" disabled={submittingCounter} onClick={() => respondToCounter('decline', pendingCounter.id)} className="px-3 py-2 bg-red-600 text-white rounded text-sm disabled:opacity-50">Decline</button>
                          <button type="button" disabled={submittingCounter} onClick={() => respondToCounter('counter', pendingCounter.id)} className="px-3 py-2 bg-amber-600 text-white rounded text-sm disabled:opacity-50">Counter</button>
                        </>
                      )}
                    </div>
                  </form>
                )}
              </div>
            ) : null}

            <div className="mb-6">
              <h3 className="text-xl font-semibold text-gray-900 mb-3">Job Description</h3>
              {job.description ? <FormattedJobDescription text={job.description} /> : null}
            </div>

            {(job.skill_class || job.minimum_years_experience != null) && (
              <div className="mb-6 flex flex-wrap gap-6 text-sm">
                {job.skill_class && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Class</p>
                    <p className="font-medium text-gray-900">{technicianClassLabel(job.skill_class)}</p>
                  </div>
                )}
                {job.minimum_years_experience != null && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Experience</p>
                    <p className="font-medium text-gray-900">{formatExperienceLong(job.minimum_years_experience)}</p>
                  </div>
                )}
              </div>
            )}

            {sanitizeJobNotesForDisplay(job.notes) && (
              <div className="mb-6 p-4 bg-gray-50 border border-gray-200 rounded-lg">
                <h3 className="text-sm font-bold uppercase tracking-wide text-gray-800 mb-2">Notes and conditions</h3>
                <FormattedJobDescription text={sanitizeJobNotesForDisplay(job.notes)} className="[&_p]:text-gray-800 [&_li]:text-gray-800" />
              </div>
            )}

            {job.required_documents && (
              <div className="mb-6">
                <h3 className="text-xl font-semibold text-gray-900 mb-3">Required Documents</h3>
                <p className="text-gray-700">{job.required_documents}</p>
              </div>
            )}

            {job.required_certifications && (
              <div className="mb-6">
                <h3 className="text-xl font-semibold text-gray-900 mb-3">Required Certifications</h3>
                <p className="text-gray-700">{job.required_certifications}</p>
                <p className="text-sm text-gray-500 mt-1">Techs must have certificate images posted. Companies verify they match job requirements.</p>
              </div>
            )}

            {(job.status === 'finished' || job.status === 'filled') && (
              <div className="mt-6 pt-6 border-t border-gray-200" data-demo="reviews-section">
                <h3 className="text-xl font-semibold text-gray-900 mb-3">Reviews</h3>
                {canLeaveReview() && !hasAlreadyReviewed() && (
                  <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2 mb-4">
                    {otherPartyHasReviewed
                      ? `${user?.role === 'technician' ? 'Company' : 'Technician'} has left a review. Complete yours to view theirs.`
                      : 'Reviews are hidden until you submit yours or 14 days have passed—so your feedback stays independent.'}
                  </p>
                )}
                <div className="space-y-4">
                  {ratings?.map((r, rIdx) => (
                    <div key={r.id ?? `rating-${rIdx}`} className="bg-gray-50 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-medium text-gray-700">
                          {r.reviewer_type === 'CompanyProfile' ? 'Company' : 'Technician'} review
                        </span>
                        <span className="inline-flex items-center text-amber-600 font-medium">
                          ★ {r.score != null ? Number(r.score).toFixed(1) : '—'} overall
                        </span>
                      </div>
                      {r.category_scores && Object.keys(r.category_scores).length > 0 && r.category_labels ? (
                        <div className="space-y-2 mb-3">
                          {Object.entries(r.category_scores).map(([k, v]) => (
                            <div key={k} className="flex justify-between items-center text-sm">
                              <span className="text-gray-600">{r.category_labels[k] || k}</span>
                              <span className="inline-flex items-center text-amber-600 font-medium">
                                {v}/5 ★
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-gray-500 mb-2">Overall rating only (legacy review)</p>
                      )}
                      {r.comment && <p className="text-gray-700 text-sm border-t border-gray-200 pt-2 mt-2">{r.comment}</p>}
                    </div>
                  ))}
                </div>
                {canLeaveReview() && (
                  <div className="mt-6 p-4 bg-blue-50 border border-blue-100 rounded-lg">
                    {hasAlreadyReviewed() ? (
                      <p className="text-sm text-gray-600">You have already reviewed for this job.</p>
                    ) : showReviewForm ? (
                      <form onSubmit={handleReviewSubmit} className="space-y-4">
                        <h4 className="font-medium text-gray-900">Leave your review for {user?.role === 'company' ? 'the technician' : 'the company'}</h4>
                        <p className="text-sm text-gray-600">Step 1: Rate each aspect from 1 to 5 stars.</p>
                        <div className="space-y-4">
                          {Object.entries(reviewCategories).map(([key, label]) => (
                            <div key={key}>
                              <label className="block text-sm font-medium text-gray-700 mb-2">{label}</label>
                              <StarRating
                                value={reviewData.category_scores[key] ?? 5}
                                onChange={(v) => setReviewData(prev => ({
                                  ...prev,
                                  category_scores: { ...prev.category_scores, [key]: v },
                                }))}
                              />
                            </div>
                          ))}
                        </div>
                        <div className="rounded-md border border-gray-200 bg-gray-50 p-3 space-y-3">
                          <p className="text-sm font-medium text-gray-800">Step 2: Quick follow-up questions</p>
                          {user?.role === 'company' ? (
                            <>
                              <label className="block text-sm text-gray-700">
                                Would hire again?
                                <select
                                  value={reviewData.would_hire_again == null ? '' : String(reviewData.would_hire_again)}
                                  onChange={(e) => setReviewData((prev) => ({ ...prev, would_hire_again: e.target.value === '' ? null : e.target.value === 'true' }))}
                                  className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2 bg-white"
                                  required
                                >
                                  <option value="">Select</option>
                                  <option value="true">Yes</option>
                                  <option value="false">No</option>
                                </select>
                              </label>
                              <label className="block text-sm text-gray-700">
                                Would recommend?
                                <select
                                  value={reviewData.would_recommend == null ? '' : String(reviewData.would_recommend)}
                                  onChange={(e) => setReviewData((prev) => ({ ...prev, would_recommend: e.target.value === '' ? null : e.target.value === 'true' }))}
                                  className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2 bg-white"
                                  required
                                >
                                  <option value="">Select</option>
                                  <option value="true">Yes</option>
                                  <option value="false">No</option>
                                </select>
                              </label>
                              <label className="block text-sm text-gray-700">
                                Was technician on time?
                                <select
                                  value={reviewData.on_time_status || ''}
                                  onChange={(e) => setReviewData((prev) => ({ ...prev, on_time_status: e.target.value }))}
                                  className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2 bg-white"
                                  required
                                >
                                  <option value="">Select</option>
                                  <option value="early">Early</option>
                                  <option value="on_time">On Time</option>
                                  <option value="late">Late</option>
                                </select>
                              </label>
                              <label className="block text-sm text-gray-700">
                                Request this technician specifically in future?
                                <select
                                  value={reviewData.request_again == null ? '' : String(reviewData.request_again)}
                                  onChange={(e) => setReviewData((prev) => ({ ...prev, request_again: e.target.value === '' ? null : e.target.value === 'true' }))}
                                  className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2 bg-white"
                                  required
                                >
                                  <option value="">Select</option>
                                  <option value="true">Yes</option>
                                  <option value="false">No</option>
                                </select>
                              </label>
                            </>
                          ) : (
                            <>
                              <label className="block text-sm text-gray-700">
                                Would work for this company again?
                                <select
                                  value={reviewData.would_work_again == null ? '' : String(reviewData.would_work_again)}
                                  onChange={(e) => setReviewData((prev) => ({ ...prev, would_work_again: e.target.value === '' ? null : e.target.value === 'true' }))}
                                  className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2 bg-white"
                                  required
                                >
                                  <option value="">Select</option>
                                  <option value="true">Yes</option>
                                  <option value="false">No</option>
                                </select>
                              </label>
                              <label className="block text-sm text-gray-700">
                                Was payment made on time?
                                <select
                                  value={reviewData.payment_on_time == null ? '' : String(reviewData.payment_on_time)}
                                  onChange={(e) => setReviewData((prev) => ({ ...prev, payment_on_time: e.target.value === '' ? null : e.target.value === 'true' }))}
                                  className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2 bg-white"
                                  required
                                >
                                  <option value="">Select</option>
                                  <option value="true">Yes</option>
                                  <option value="false">No</option>
                                </select>
                              </label>
                              <label className="block text-sm text-gray-700">
                                Did actual work match job posting?
                                <select
                                  value={reviewData.job_description_match || ''}
                                  onChange={(e) => setReviewData((prev) => ({ ...prev, job_description_match: e.target.value }))}
                                  className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2 bg-white"
                                  required
                                >
                                  <option value="">Select</option>
                                  <option value="yes">Yes</option>
                                  <option value="partially">Partially</option>
                                  <option value="no">No</option>
                                </select>
                              </label>
                            </>
                          )}
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">Step 3: Written review (min 40 characters)</label>
                          <textarea
                            value={reviewData.comment}
                            onChange={e => setReviewData(prev => ({ ...prev, comment: e.target.value }))}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md"
                            rows={3}
                            placeholder="How did the job go?"
                            minLength={40}
                            required
                          />
                          <p className="text-xs text-gray-500 mt-1">{(reviewData.comment || '').trim().length} / 40 minimum</p>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setShowReviewForm(false)} className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300">Cancel</button>
                          <button type="submit" disabled={submittingReview} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
                            {submittingReview ? 'Submitting...' : 'Submit Review'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <p className="text-sm text-gray-600 mb-3">
                          Rate your experience with {user?.role === 'company' ? 'the technician' : 'the company'}.
                        </p>
                        <button onClick={() => setShowReviewForm(true)} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors">
                          Leave Review
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-1">
          {currentUser?.role === 'technician' && (job.status === 'reserved' || job.status === 'filled') && isJobClaimedByMe() && (
            <div className="bg-white border border-gray-200 rounded-lg p-6 sticky top-6">
              <h3 className="text-xl font-semibold text-gray-900 mb-4">Your Job</h3>
              <p className="text-sm text-gray-600 mb-4">
                You claimed this job. When you finish the work, mark it complete below—or the company can mark it.
              </p>
              <div className="space-y-3">
                <button
                  onClick={handleMessageCompany}
                  className="w-full px-4 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors font-medium"
                >
                  Message Company
                </button>
                <button
                  onClick={handleMarkComplete}
                  disabled={markingComplete}
                  className="w-full px-4 py-3 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors disabled:opacity-50 font-medium"
                >
                  {markingComplete ? 'Marking...' : 'Mark Job Complete'}
                </button>
              </div>
            </div>
          )}

          {currentUser?.role === 'technician' && job.status === 'finished' && isJobClaimedByMe() && (
            <div className="bg-white border border-gray-200 rounded-lg p-6 sticky top-6">
              <button
                onClick={handleMessageCompany}
                className="w-full px-4 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors font-medium"
              >
                Message Company
              </button>
            </div>
          )}

          {(job.status === 'finished' || assignmentEndedEarly) && canLeaveReview() && !hasAlreadyReviewed() && (
            <div className="bg-white border border-gray-200 rounded-lg p-6 sticky top-6">
              <h3 className="text-xl font-semibold text-gray-900 mb-4">Leave a Review</h3>
              {otherPartyHasReviewed && (
                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2 mb-4">
                  {user?.role === 'technician' ? 'Company' : 'Technician'} has left a review. Complete yours to view theirs.
                </p>
              )}
              <button
                onClick={() => setShowReviewForm(true)}
                className="w-full px-4 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors font-medium"
              >
                Leave a Review
              </button>
            </div>
          )}

          {currentUser && canManageJob && (
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-gray-900 mb-4">{isAdmin ? 'Admin Actions' : 'Company Actions'}</h3>
              <div className="space-y-3">
                {!isAdmin && (job.status === 'reserved' || job.status === 'filled' || job.status === 'finished') && claimedTechnician && (
                  <>
                    <button onClick={handleMessageCompany} className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors">
                      Message Technician
                    </button>
                    <button onClick={openClaimedModal} className="w-full px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors">
                      View Claimed By
                    </button>
                    {job.status !== 'finished' && !assignmentEndedEarly && (
                      <>
                        <button onClick={() => setShowEndAssignment(true)} className="w-full px-4 py-2 bg-slate-800 text-white rounded-md hover:bg-slate-900 transition-colors">
                          End Assignment
                        </button>
                        <button onClick={handleDenyTechnician} disabled={denying} className="w-full px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors disabled:opacity-50">
                          {denying ? 'Denying...' : 'Deny Technician'}
                        </button>
                        <button onClick={handleMarkComplete} disabled={markingComplete} className="w-full px-4 py-2 bg-amber-600 text-white rounded-md hover:bg-amber-700 transition-colors disabled:opacity-50">
                          {markingComplete ? 'Marking...' : 'Mark Job Complete'}
                        </button>
                        <Link
                          to={`/jobs/${job.id}/edit`}
                          className="block w-full px-4 py-2 bg-amber-600 text-white rounded-md hover:bg-amber-700 transition-colors text-center"
                        >
                          Extend Job
                        </Link>
                      </>
                    )}
                  </>
                )}
                {isAdmin && assignmentInProgress && (
                  <button onClick={() => setShowEndAssignment(true)} className="w-full px-4 py-2 bg-slate-800 text-white rounded-md hover:bg-slate-900 transition-colors">
                    End Assignment
                  </button>
                )}
                <button onClick={openEditModal} className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors">
                  Edit Job
                </button>
                <button
                  type="button"
                  onClick={() => setShowSaveTemplate(true)}
                  className="w-full px-4 py-2 bg-white border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 transition-colors"
                >
                  Save as template
                </button>
                <button
                  onClick={handleDeleteJob}
                  disabled={deletingJob}
                  className="w-full px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  {deletingJob ? 'Deleting...' : 'Delete Job'}
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
      {/* Edit Job Modal */}
      <Modal
        isOpen={showEditModal}
        onRequestClose={closeEditModal}
        ariaHideApp={false}
        shouldCloseOnOverlayClick
        overlayClassName="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        className="bg-white p-8 rounded shadow-lg w-full max-w-lg max-h-[90vh] overflow-y-auto outline-none"
      >
        <div>
          <h2 className="text-xl font-bold mb-4">Edit Job</h2>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Status</label>
              <select
                name="status"
                value={editData.status}
                onChange={handleEditChange}
                className="w-full border rounded p-2 bg-white"
              >
                {JOB_STATUS_KEYS.map((key) => (
                  <option
                    key={key}
                    value={key}
                    disabled={key === 'open' && hasAcceptedApplication && !isAdmin}
                  >
                    {jobStatusLabel(key)}
                  </option>
                ))}
              </select>
              {hasAcceptedApplication && !isAdmin ? (
                <p className="text-xs text-amber-800 mt-1">
                  To set the listing back to Open, use Deny Technician first (or contact an admin).
                </p>
              ) : null}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea name="description" value={editData.description} onChange={handleEditChange} className="w-full border rounded p-2" rows={4} required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Class</label>
                <select
                  name="skill_class"
                  value={editData.skill_class}
                  onChange={handleEditChange}
                  className="w-full border rounded p-2 bg-white"
                  required
                >
                  <option value="">Select class</option>
                  {technicianClassSelectOptions(editData.skill_class).map((value) => (
                    <option key={value} value={value} disabled={!isTechnicianClass(value)}>
                      {technicianClassLabel(value)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Experience</label>
                <select
                  name="minimum_years_experience"
                  value={editData.minimum_years_experience}
                  onChange={handleEditChange}
                  className="w-full border rounded p-2 bg-white"
                >
                  {EXPERIENCE_YEAR_OPTIONS.map(({ value, label }) => (
                    <option key={value === '' ? 'any' : value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Notes and conditions</label>
              <textarea name="notes" value={editData.notes} onChange={handleEditChange} className="w-full border rounded p-2 min-h-[80px]" rows={4} placeholder="Safety, site requirements, etc." />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Required Certifications</label>
              <div className="space-y-2">
                {(editData.required_certifications || ['']).map((cert, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      className="flex-1 border rounded p-2"
                      value={cert}
                      onChange={(e) => handleEditCertChange(idx, e.target.value)}
                      placeholder="e.g. OSHA 10, EPA 608"
                    />
                    <button
                      type="button"
                      onClick={() => handleEditCertRemove(idx)}
                      className="px-3 py-2 text-red-600 hover:bg-red-50 rounded border border-red-200 text-sm"
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleEditCertAdd}
                  className="flex items-center gap-2 px-4 py-2 text-blue-600 hover:bg-blue-50 rounded border border-blue-200 font-medium text-sm"
                >
                  + Add certification
                </button>
              </div>
            </div>
            <JobAddressFields
              sectionTitle="Address"
              address={editData.address}
              city={editData.city}
              state={editData.state}
              zipCode={editData.zip_code}
              country={editData.country}
              onChange={patchEditAddress}
            />
            <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-4">
              <h3 className="font-medium text-gray-900">Price</h3>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Hourly rate ($)</label>
                  <input type="number" name="hourly_rate_cents" value={editData.hourly_rate_cents} onChange={handleEditChange} className="w-full border rounded p-2" min="0" step="0.01" placeholder="e.g. 25.00" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Hours/day</label>
                  <input type="number" name="hours_per_day" value={editData.hours_per_day} onChange={handleEditChange} className="w-full border rounded p-2" min="1" max="24" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Days</label>
                  <input type="number" name="days" value={editData.days} onChange={handleEditChange} className="w-full border rounded p-2" min="0" placeholder="e.g. 3" />
                </div>
              </div>
              {(() => {
                const hr = parseFloat(editData.hourly_rate_cents) || 0;
                const hpd = parseInt(editData.hours_per_day, 10) || 8;
                const d = parseInt(editData.days, 10) || 0;
                const amt = hr * hpd * d;
                const pct = resolvedCompanyFeePercentFromJob(job);
                const pctNum = pct != null ? pct : 0;
                const youPay = amt > 0 ? companyChargeFromJobAmount(amt, pctNum) : 0;
                const pctLabel = pct != null ? formatPlatformFeePercent(pct) : null;
                return amt > 0 ? (
                  <p className="text-sm text-gray-600">
                    Job amount: ${amt.toFixed(2)}
                    {pctLabel != null
                      ? ` (you pay $${youPay.toFixed(2)} incl. ${pctLabel}% fee)`
                      : ` (you pay $${youPay.toFixed(2)} incl. platform fee)`}
                  </p>
                ) : null;
              })()}
            </div>
            <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-4">
              <h3 className="font-medium text-gray-900">Schedule</h3>
              <div>
                <label className="block text-sm font-medium mb-1">Start date & time</label>
                <input type="datetime-local" name="scheduled_start_at" value={editData.scheduled_start_at} onChange={handleEditChange} className="w-full border rounded p-2" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">End date & time</label>
                <input type="datetime-local" name="scheduled_end_at" value={editData.scheduled_end_at} onChange={handleEditChange} className="w-full border rounded p-2" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Go Live</label>
                <p className="text-xs text-gray-500 mb-2">By default, this job goes live when posted/opened.</p>
                <label className="inline-flex items-center gap-2 text-sm mb-2">
                  <input
                    type="checkbox"
                    name="use_custom_go_live_at"
                    checked={!!editData.use_custom_go_live_at}
                    onChange={(e) => setEditData((prev) => ({ ...prev, use_custom_go_live_at: e.target.checked }))}
                  />
                  Set different go-live date
                </label>
                {editData.use_custom_go_live_at && (
                  <input
                    type="datetime-local"
                    name="go_live_at"
                    value={editData.go_live_at}
                    onChange={handleEditChange}
                    className="w-full border rounded p-2"
                  />
                )}
              </div>
            </div>
            <div className="flex justify-end space-x-2">
              <button type="button" onClick={closeEditModal} className="px-4 py-2 bg-gray-200 rounded">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded" disabled={savingEdit}>{savingEdit ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      </Modal>
      <Modal
        isOpen={showCounterModal}
        onRequestClose={() => setShowCounterModal(false)}
        ariaHideApp={false}
        className="fixed inset-0 flex items-center justify-center z-50 px-4"
        overlayClassName="fixed inset-0 bg-black/40 z-40"
      >
        <div className="bg-white p-6 rounded-lg shadow-lg w-full max-w-xl max-h-[90vh] overflow-y-auto border border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Submit Counter Offer</h2>
          <p className="text-sm text-gray-600 mb-4">
            Original values are prefilled. Click a value to edit it.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
            <button type="button" onClick={() => openCounterFieldEditor('proposed_hourly_rate_cents')} className="text-left border border-gray-200 rounded-lg p-3 hover:border-amber-400 transition-colors">
              <p className="text-xs text-gray-500">$/hr</p>
              <p className="font-semibold text-gray-900">{counterForm.proposed_hourly_rate_cents || '—'}</p>
              {renderCounterLedger('proposed_hourly_rate_cents')}
            </button>
            <button type="button" onClick={() => openCounterFieldEditor('proposed_hours_per_day')} className="text-left border border-gray-200 rounded-lg p-3 hover:border-amber-400 transition-colors">
              <p className="text-xs text-gray-500">hr/day</p>
              <p className="font-semibold text-gray-900">{counterForm.proposed_hours_per_day || '—'}</p>
              {renderCounterLedger('proposed_hours_per_day')}
            </button>
            <button type="button" onClick={() => openCounterFieldEditor('proposed_days')} className="text-left border border-gray-200 rounded-lg p-3 hover:border-amber-400 transition-colors">
              <p className="text-xs text-gray-500">days</p>
              <p className="font-semibold text-gray-900">{counterForm.proposed_days || '—'}</p>
              {renderCounterLedger('proposed_days')}
            </button>
            <button type="button" onClick={() => openCounterFieldEditor('proposed_start_at')} className="text-left border border-gray-200 rounded-lg p-3 hover:border-amber-400 transition-colors">
              <p className="text-xs text-gray-500">Start date</p>
              <p className="font-semibold text-gray-900">{counterForm.proposed_start_at || '—'}</p>
              {renderCounterLedger('proposed_start_at')}
            </button>
            <button type="button" onClick={() => openCounterFieldEditor('proposed_end_at')} className="text-left border border-gray-200 rounded-lg p-3 hover:border-amber-400 transition-colors sm:col-span-2">
              <p className="text-xs text-gray-500">End date</p>
              <p className="font-semibold text-gray-900">{counterForm.proposed_end_at || '—'}</p>
              {renderCounterLedger('proposed_end_at')}
            </button>
          </div>
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-gray-800 mb-2">Recent counters</h3>
            {loadingCounterOffers ? (
              <p className="text-sm text-gray-500">Loading...</p>
            ) : counterOffers.length ? (
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {counterOffers.slice(0, 6).map((offer) => (
                  <div key={offer.id} className="text-sm bg-gray-50 border border-gray-200 rounded p-2">
                    <span className="font-medium">{offer.created_by_role === 'technician' ? 'Tech' : 'Company'}</span>
                    {' '}offered ${offer.proposed_hourly_rate_cents ? (offer.proposed_hourly_rate_cents / 100).toFixed(2) : '—'}/hr, {offer.proposed_hours_per_day || '—'}h/day, {offer.proposed_days || '—'} days ({offer.status})
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">No counter offers yet.</p>
            )}
          </div>
          {canRespondToPendingCounter && pendingCounter && (
            <div className="mb-4 flex flex-wrap gap-2">
              <button type="button" disabled={submittingCounter} onClick={() => respondToCounter('accept', pendingCounter.id)} className="px-3 py-2 bg-green-600 text-white rounded text-sm disabled:opacity-50">Accept</button>
              <button type="button" disabled={submittingCounter} onClick={() => respondToCounter('decline', pendingCounter.id)} className="px-3 py-2 bg-red-600 text-white rounded text-sm disabled:opacity-50">Decline</button>
              <button type="button" disabled={submittingCounter} onClick={() => respondToCounter('counter', pendingCounter.id)} className="px-3 py-2 bg-amber-600 text-white rounded text-sm disabled:opacity-50">Counter Back</button>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="px-4 py-2 rounded bg-gray-100 text-gray-800"
              onClick={() => setShowCounterModal(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submittingCounter}
              onClick={submitCounterOffer}
              className="px-4 py-2 rounded bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-50"
            >
              {submittingCounter ? 'Sending...' : 'Send Counter'}
            </button>
          </div>
        </div>
      </Modal>
      <Modal
        isOpen={!!counterFieldEditor}
        onRequestClose={() => setCounterFieldEditor(null)}
        ariaHideApp={false}
        className="fixed inset-0 flex items-center justify-center z-50 px-4"
        overlayClassName="fixed inset-0 bg-black/40 z-40"
      >
        <div className="bg-white rounded-lg shadow-xl w-full max-w-md border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Edit value</h3>
          {(counterFieldEditor === 'proposed_start_at' || counterFieldEditor === 'proposed_end_at') ? (
            <input
              type="datetime-local"
              value={counterFieldDraftValue}
              onChange={(e) => setCounterFieldDraftValue(e.target.value)}
              className="w-full border rounded p-2"
            />
          ) : (
            <input
              type="number"
              min={counterFieldEditor === 'proposed_hourly_rate_cents' ? 0 : 1}
              max={counterFieldEditor === 'proposed_hours_per_day' ? 24 : undefined}
              step={counterFieldEditor === 'proposed_hourly_rate_cents' ? '0.01' : '1'}
              value={counterFieldDraftValue}
              onChange={(e) => setCounterFieldDraftValue(e.target.value)}
              className="w-full border rounded p-2"
            />
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setCounterFieldEditor(null)} className="px-4 py-2 rounded bg-gray-100 text-gray-800">
              Cancel
            </button>
            <button type="button" onClick={saveCounterFieldEdit} className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700">
              Save
            </button>
          </div>
        </div>
      </Modal>
      <MessageModal
        isOpen={showMessageModal}
        onClose={() => { setShowMessageModal(false); setMessageConversationId(null); }}
        conversationId={messageConversationId}
        jobTitle={job?.title}
        currentUserRole={user?.role}
      />
      {/* View Claimed By Modal */}
      <Modal isOpen={showClaimedModal} onRequestClose={closeClaimedModal} ariaHideApp={false} className="fixed inset-0 flex items-center justify-center z-50">
        <div className="bg-white p-8 rounded shadow-lg w-full max-w-lg">
          <h2 className="text-xl font-bold mb-4">Claimed By</h2>
          {loadingClaimed ? <div>Loading...</div> : (
            <div className="space-y-4">
              {claimedBy ? (
                <div className="border rounded p-4">
                  <div className="font-semibold flex items-center gap-2">
                    <Link
                      to={`/technicians/${claimedBy.id}`}
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                    >
                      {claimedBy.user?.email || 'Technician'}
                    </Link>
                    {claimedBy.average_rating != null && (
                      <span className="text-amber-600 text-sm">★ {Number(claimedBy.average_rating).toFixed(1)}</span>
                    )}
                  </div>
                  <div className="text-sm text-gray-600 mt-1">{claimedBy.trade_type || '—'} • {claimedBy.experience_years ?? '—'} years experience</div>
                  <Link
                    to={`/technicians/${claimedBy.id}`}
                    className="inline-block mt-3 text-sm text-blue-600 hover:text-blue-800 font-medium"
                  >
                    View full profile & reviews →
                  </Link>
                </div>
              ) : (
                <p className="text-gray-500">No one has claimed this job yet.</p>
              )}
            </div>
          )}
          <div className="flex justify-end mt-4">
            <button onClick={closeClaimedModal} className="px-4 py-2 bg-gray-200 rounded">Close</button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={showReportModal}
        onRequestClose={() => { setShowReportModal(false); setReportBody(''); }}
        ariaHideApp={false}
        className="fixed inset-0 flex items-center justify-center z-50 px-4"
        overlayClassName="fixed inset-0 bg-black/40 z-40"
      >
        <form
          onSubmit={submitJobIssueReport}
          className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6 border border-gray-200"
        >
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Report an issue</h3>
          <p className="text-sm text-gray-600 mb-3">Describe what went wrong. Our team is notified by email.</p>
          <textarea
            value={reportBody}
            onChange={(e) => setReportBody(e.target.value)}
            className="w-full border border-gray-300 rounded-md p-3 text-sm min-h-[120px]"
            placeholder="What should we know?"
          />
          <div className="flex justify-end gap-2 mt-4">
            <button
              type="button"
              className="px-4 py-2 rounded-md bg-gray-100 text-gray-800"
              onClick={() => { setShowReportModal(false); setReportBody(''); }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reportSubmitting}
              className="px-4 py-2 rounded-md bg-orange-600 text-white disabled:opacity-50"
            >
              {reportSubmitting ? 'Sending…' : 'Submit'}
            </button>
          </div>
        </form>
      </Modal>

      <SaveJobTemplateModal
        isOpen={showSaveTemplate}
        onClose={() => setShowSaveTemplate(false)}
        job={job}
        onSaved={(created) => {
          setAlertModal({
            isOpen: true,
            title: 'Template saved',
            message: `"${created.name}" is ready to reuse from Create Job.`,
            variant: 'success',
          });
        }}
      />

      <ScheduleConflictModal
        isOpen={Boolean(scheduleConflict)}
        onClose={() => setScheduleConflict(null)}
        job={job}
        conflict={scheduleConflict}
        onProposalSent={async () => {
          setScheduleConflict(null);
          await fetchCounterOffers();
          await fetchJobDetails();
          setAlertModal({
            isOpen: true,
            title: 'Schedule sent to the company',
            message:
              'The company can accept the schedule you offered, decline it, or come back with '
              + 'different dates. Their answer will appear under Counter offers.',
            variant: 'success',
          });
        }}
      />

      <AlertModal
        isOpen={alertModal.isOpen}
        onClose={() => setAlertModal((p) => ({ ...p, isOpen: false }))}
        title={alertModal.title}
        message={alertModal.message}
        variant={alertModal.variant}
      />

      <EndAssignmentModal
        job={job}
        isOpen={showEndAssignment}
        onClose={() => setShowEndAssignment(false)}
        onEnded={async () => {
          setShowEndAssignment(false);
          await fetchJobDetails();
          setShowReviewForm(true);
          setAlertModal({
            isOpen: true,
            title: 'Assignment ended',
            message: 'Future work is canceled. Approved hours remain payable. You can leave a review for the technician now.',
            variant: 'success',
          });
        }}
      />
      <ConfirmModal
        isOpen={showDenyConfirm}
        onClose={() => setShowDenyConfirm(false)}
        onConfirm={confirmDenyTechnician}
        title="Deny technician?"
        message="Are you sure you want to deny this technician? The job will be reopened and any payment will be refunded."
        confirmLabel="Yes, deny"
        cancelLabel="Cancel"
        variant="destructive"
      />
    </div>
  );
};

export default JobDetail; 