import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TRADE_OPTIONS } from '../../../constants/trades';
import {
  TECHNICIAN_CLASS_SLUGS,
  technicianClassLabel,
  technicianClassSlug,
} from '../../../constants/technicianClass';
import { authAPI, profilesAPI } from '../../../api/api';
import { OnboardingActions } from '../OnboardingShell';
import { PROFILE_SUBSTEPS } from '../onboardingSteps';

function Field({ label, required, children, hint }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-800">
        {label}
        {required ? <span className="text-tf-orange"> *</span> : <span className="text-slate-400 font-normal"> (optional)</span>}
      </span>
      <div className="mt-1.5">{children}</div>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </label>
  );
}

function SpecialtiesInput({ value, onChange, primaryTrade }) {
  const [draft, setDraft] = useState('');

  const has = (name) => value.some((v) => v.toLowerCase() === name.toLowerCase());

  const add = (raw) => {
    const name = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!name || has(name)) return;
    onChange([...value, name]);
  };

  const commitDraft = () => {
    draft
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .forEach(add);
    setDraft('');
  };

  const suggestions = useMemo(
    () =>
      TRADE_OPTIONS.filter(
        (t) => t.toLowerCase() !== String(primaryTrade || '').toLowerCase() && !has(t),
      ).slice(0, 8),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [primaryTrade, value],
  );

  return (
    <div>
      {value.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label="Additional specialties">
          {value.map((item) => (
            <li
              key={item}
              className="inline-flex items-center gap-1 rounded-full bg-slate-900 py-1 pl-3 pr-1.5 text-sm font-medium text-white"
            >
              {item}
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(value.filter((v) => v !== item))}
                className="flex h-5 w-5 items-center justify-center rounded-full text-white/80 hover:bg-white/20 hover:text-white"
              >
                &times;
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <input
          className={inputClass}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              commitDraft();
            } else if (e.key === 'Backspace' && !draft && value.length > 0) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={commitDraft}
          placeholder="Type a specialty and press Enter (e.g. VRF, boilers)"
          aria-label="Add a specialty"
        />
        <button
          type="button"
          onClick={commitDraft}
          className="shrink-0 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Add
        </button>
      </div>
      {suggestions.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500">Quick add:</span>
          {suggestions.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => add(t)}
              className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-tf-orange hover:text-tf-orange"
            >
              + {t}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const inputClass =
  'w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-tf-orange focus:ring-2 focus:ring-tf-orange/20';

export default function ProfileSteps({
  profile,
  user,
  substep = 'personal',
  onSubstepChange,
  onSaved,
  onBack,
  onContinue,
  backgroundVerified,
}) {
  const unverified = backgroundVerified === false;
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zip_code: '',
    trade_type: '',
    skill_class: '',
    experience_years: '',
    specialties: [],
    bio: '',
    min_hourly_rate: '',
    max_distance_miles: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const [avatarUploaded, setAvatarUploaded] = useState(false);
  const avatarInputRef = useRef(null);

  useEffect(() => {
    const pref = user?.job_alert_preference || {};
    setForm({
      first_name: user?.first_name || '',
      last_name: user?.last_name || '',
      email: user?.email || '',
      phone: user?.phone || profile?.phone || '',
      address: profile?.address || '',
      city: profile?.city || '',
      state: profile?.state || '',
      zip_code: profile?.zip_code || '',
      trade_type: profile?.trade_type || '',
      skill_class: technicianClassSlug(profile?.skill_class || ''),
      experience_years: profile?.experience_years ?? '',
      specialties: Array.isArray(profile?.specialties) ? profile.specialties : [],
      bio: profile?.bio || '',
      min_hourly_rate:
        Number(pref.min_hourly_rate_cents) > 0 ? String(Math.round(pref.min_hourly_rate_cents / 100)) : '',
      max_distance_miles: pref.max_distance_miles != null ? String(pref.max_distance_miles) : '',
    });
  }, [profile, user]);

  useEffect(
    () => () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    },
    [avatarPreview],
  );

  const hasAvatar = Boolean(profile?.avatar_url) || avatarUploaded;

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('Please choose an image file (JPEG, PNG, etc.).');
      return;
    }
    if (!profile?.id) {
      setAvatarError('Your profile is still loading. Try again in a moment.');
      return;
    }
    setAvatarError('');
    setAvatarPreview(URL.createObjectURL(file));
    setAvatarUploading(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      await profilesAPI.updateTechnicianProfile(profile.id, fd);
      setAvatarUploaded(true);
      setError('');
      await onSaved?.();
    } catch (err) {
      setAvatarPreview(null);
      setAvatarError(err?.message || 'Could not upload your photo. Try again.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const validate = () => {
    if (substep === 'personal') {
      if (avatarUploading) return 'Wait for your profile photo to finish uploading.';
      if (!hasAvatar) return 'A profile photo is required.';
      if (!form.first_name.trim() || !form.last_name.trim()) return 'First and last name are required.';
      if (!form.phone.trim()) return 'Phone number is required.';
      if (!form.city.trim() && !form.zip_code.trim()) return 'City or ZIP code is required.';
    }
    if (substep === 'professional') {
      if (!form.trade_type.trim()) return 'Primary trade is required.';
      if (!form.skill_class.trim()) return 'Experience level is required.';
    }
    if (substep === 'preferences') {
      const rate = Number(form.min_hourly_rate);
      if (!form.min_hourly_rate.trim() || !Number.isFinite(rate) || rate <= 0) {
        return 'Minimum hourly rate is required and must be greater than $0.';
      }
      const radius = Number(form.max_distance_miles);
      if (!form.max_distance_miles.trim() || !Number.isFinite(radius) || radius <= 0) {
        return 'Travel radius is required and must be greater than 0 miles.';
      }
    }
    return '';
  };

  const save = async () => {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return false;
    }
    setError('');
    setSaving(true);
    try {
      const profileId = profile?.id;
      const mePayload = {
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
      };
      if (substep === 'preferences') {
        mePayload.job_alert_preference = {
          min_hourly_rate_cents: Math.round(Number(form.min_hourly_rate) * 100),
          max_distance_miles: Number(form.max_distance_miles),
          trade_label: form.trade_type || undefined,
        };
      }
      await authAPI.updateMe(mePayload);

      if (profileId) {
        const specialties = form.specialties;
        await profilesAPI.updateTechnicianProfile(profileId, {
          phone: form.phone.trim(),
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          zip_code: form.zip_code.trim(),
          trade_type: form.trade_type,
          skill_class: form.skill_class,
          experience_years: form.experience_years === '' ? null : Number(form.experience_years),
          specialties,
          bio: form.bio.trim(),
          location: [form.city, form.state].filter(Boolean).join(', '),
        });
      }
      await onSaved?.();
      setSaving(false);
      return true;
    } catch (e) {
      setError(e.message || 'Could not save profile.');
      setSaving(false);
      return false;
    }
  };

  const handleContinue = async () => {
    const ok = await save();
    if (!ok) return;
    const idx = PROFILE_SUBSTEPS.findIndex((s) => s.key === substep);
    if (idx < PROFILE_SUBSTEPS.length - 1) {
      onSubstepChange(PROFILE_SUBSTEPS[idx + 1].key);
    } else {
      onContinue();
    }
  };

  const handleBack = () => {
    const idx = PROFILE_SUBSTEPS.findIndex((s) => s.key === substep);
    if (idx > 0) onSubstepChange(PROFILE_SUBSTEPS[idx - 1].key);
    else onBack();
  };

  return (
    <div>
      {unverified ? (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
          <p className="text-sm font-semibold">Finish your profile to continue</p>
          <p className="mt-1 text-sm text-amber-900/85">
            Your background check isn&apos;t verified yet, so finishing your profile is required before you can complete setup. Your verification status won&apos;t change until the background check itself is reviewed.
          </p>
        </div>
      ) : null}

      <div className="mb-5 flex gap-2 overflow-x-auto">
        {PROFILE_SUBSTEPS.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => onSubstepChange(s.key)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
              substep === s.key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {substep === 'personal' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2 flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div
              className={`flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-white ${
                hasAvatar ? 'border-emerald-500' : 'border-dashed border-tf-orange'
              }`}
              data-testid="avatar-preview"
            >
              {avatarPreview || profile?.avatar_url ? (
                <img
                  src={avatarPreview || profile.avatar_url}
                  alt="Your profile"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="px-2 text-center text-xs font-semibold text-slate-500">No photo</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-800">
                Profile photo<span className="text-tf-orange"> *</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Required. Use a clear, recent photo of your face so companies know who is showing up.
              </p>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
                data-testid="avatar-input"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={avatarUploading}
                className="mt-2 min-h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {avatarUploading ? 'Uploading\u2026' : hasAvatar ? 'Change photo' : 'Upload photo'}
              </button>
              {avatarError ? <p className="mt-1 text-xs font-medium text-red-600">{avatarError}</p> : null}
            </div>
          </div>
          <Field label="First name" required>
            <input className={inputClass} value={form.first_name} onChange={set('first_name')} autoComplete="given-name" />
          </Field>
          <Field label="Last name" required>
            <input className={inputClass} value={form.last_name} onChange={set('last_name')} autoComplete="family-name" />
          </Field>
          <Field label="Email" hint="Contact support to change your login email." required>
            <input className={`${inputClass} bg-slate-50`} value={form.email} disabled readOnly />
          </Field>
          <Field label="Phone" required>
            <input className={inputClass} value={form.phone} onChange={set('phone')} autoComplete="tel" inputMode="tel" />
          </Field>
          <Field label="Street address">
            <input className={inputClass} value={form.address} onChange={set('address')} autoComplete="street-address" />
          </Field>
          <Field label="City" required>
            <input className={inputClass} value={form.city} onChange={set('city')} autoComplete="address-level2" />
          </Field>
          <Field label="State">
            <input className={inputClass} value={form.state} onChange={set('state')} autoComplete="address-level1" />
          </Field>
          <Field label="ZIP code" required>
            <input className={inputClass} value={form.zip_code} onChange={set('zip_code')} autoComplete="postal-code" />
          </Field>
        </div>
      ) : null}

      {substep === 'professional' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Primary trade" required>
            <select className={inputClass} value={form.trade_type} onChange={set('trade_type')}>
              <option value="">Select a trade</option>
              {TRADE_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
              {form.trade_type && !TRADE_OPTIONS.includes(form.trade_type) ? (
                <option value={form.trade_type}>{form.trade_type}</option>
              ) : null}
            </select>
          </Field>
          <Field label="Experience level" required>
            <select className={inputClass} value={form.skill_class} onChange={set('skill_class')}>
              <option value="">Select level</option>
              {TECHNICIAN_CLASS_SLUGS.map((slug) => (
                <option key={slug} value={slug}>{technicianClassLabel(slug)}</option>
              ))}
            </select>
          </Field>
          <Field label="Years of experience">
            <input
              className={inputClass}
              type="number"
              min="0"
              max="60"
              value={form.experience_years}
              onChange={set('experience_years')}
            />
          </Field>
          <div className="sm:col-span-2">
            <span className="text-sm font-semibold text-slate-800">
              Additional specialties <span className="text-slate-400 font-normal">(optional)</span>
            </span>
            <p className="mb-1.5 mt-0.5 text-xs text-slate-500">
              Add other skills or trades you work in beyond your primary trade.
            </p>
            <SpecialtiesInput
              value={form.specialties}
              onChange={(next) => setForm((prev) => ({ ...prev, specialties: next }))}
              primaryTrade={form.trade_type}
            />
          </div>
          <div className="sm:col-span-2">
            <Field label="About you">
              <textarea
                className={`${inputClass} min-h-[120px] py-3`}
                value={form.bio}
                onChange={set('bio')}
                placeholder="Briefly describe your experience and the work you do best."
              />
            </Field>
          </div>
        </div>
      ) : null}

      {substep === 'preferences' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Minimum hourly rate ($)" required hint="Jobs paying less than this won't be prioritized for you.">
            <input className={inputClass} type="number" min="1" inputMode="decimal" placeholder="e.g. 35" value={form.min_hourly_rate} onChange={set('min_hourly_rate')} />
          </Field>
          <Field label="Travel radius (miles)" required hint="The farthest you're willing to travel for a job.">
            <input className={inputClass} type="number" min="1" inputMode="numeric" placeholder="e.g. 50" value={form.max_distance_miles} onChange={set('max_distance_miles')} />
          </Field>
        </div>
      ) : null}

      {error ? <p className="mt-4 text-sm font-medium text-red-600">{error}</p> : null}

      <div className="mt-8">
        <OnboardingActions onBack={handleBack} onContinue={handleContinue} loading={saving} />
      </div>
    </div>
  );
}
