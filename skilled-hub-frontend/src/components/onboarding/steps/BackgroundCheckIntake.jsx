import React, { useEffect, useMemo, useState } from 'react';
import { verificationAPI } from '../../../api/api';

const ACK_TYPES = ['platform_notice', 'screening_process'];

const DEFAULT_ACK_COPY = {
  platform_notice:
    'I understand TechFlash uses Checkr for background verification, and that Checkr will collect required legal authorizations, disclosures, and identity information in its secure Apply Flow.',
  screening_process:
    'I confirm my TechFlash profile information is accurate and I am ready to complete Checkr\u2019s hosted background-check application when I start the process.',
};

const inputClass =
  'w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-tf-orange focus:ring-2 focus:ring-tf-orange/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400';

function formatSsn(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 9);
  if (digits.length <= 3) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
}

function validateIntake(form, { ssnOnFile }) {
  const errors = {};
  if (!form.first_name.trim()) errors.first_name = 'First name is required.';
  if (!form.no_middle_name && !form.middle_name.trim()) {
    errors.middle_name = 'Enter your middle name or check “I have no middle name”.';
  }
  if (!form.last_name.trim()) errors.last_name = 'Last name is required.';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) errors.email = 'Enter a valid email address.';
  let phoneDigits = form.phone.replace(/\D/g, '');
  if (phoneDigits.length === 11 && phoneDigits.startsWith('1')) phoneDigits = phoneDigits.slice(1);
  if (phoneDigits.length !== 10) errors.phone = 'Enter a 10-digit phone number.';
  if (!/^\d{5}(-\d{4})?$/.test(form.zip_code.trim())) errors.zip_code = 'Enter a 5-digit ZIP code.';
  const ssnDigits = form.ssn.replace(/\D/g, '');
  if (ssnDigits.length === 0) {
    if (!ssnOnFile) errors.ssn = 'Social Security number is required.';
  } else if (ssnDigits.length !== 9) {
    errors.ssn = 'Social Security number must be 9 digits.';
  }
  return errors;
}

function FieldShell({ label, error, children, hint }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-800">
        {label}
        <span className="text-tf-orange"> *</span>
      </span>
      <div className="mt-1.5">{children}</div>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
      {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : null}
    </label>
  );
}

function buildInitialForm({ intake, user, profile }) {
  const source = intake?.submitted ? intake : null;
  return {
    first_name: source?.first_name || user?.first_name || '',
    middle_name: source?.middle_name || '',
    no_middle_name: source ? Boolean(source.no_middle_name) : false,
    last_name: source?.last_name || user?.last_name || '',
    email: source?.email || user?.email || '',
    phone: source?.phone || user?.phone || profile?.phone || '',
    zip_code: source?.zip_code || profile?.zip_code || '',
    ssn: '',
  };
}

export default function BackgroundCheckIntake({ center, user, profile, onStatusChange, onSubmitted }) {
  const [acks, setAcks] = useState(() => center?.background_check_acknowledgements || []);
  const [ackSaving, setAckSaving] = useState('');
  const [ackError, setAckError] = useState('');
  const [intake, setIntake] = useState(() => center?.background_check_intake || { submitted: false });
  const [form, setForm] = useState(() =>
    buildInitialForm({ intake: center?.background_check_intake, user, profile }),
  );
  const [touchedPrefill, setTouchedPrefill] = useState(false);
  const [showSsn, setShowSsn] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const ackByType = useMemo(
    () => Object.fromEntries(acks.map((row) => [row.acknowledgement_type, row])),
    [acks],
  );
  const acceptedCount = ACK_TYPES.filter((type) => ackByType[type]?.accepted === true).length;
  const allAccepted = acceptedCount === ACK_TYPES.length;
  const ssnOnFile = Boolean(intake?.submitted && intake?.ssn_last4);

  useEffect(() => {
    if (touchedPrefill || intake?.submitted) return;
    setForm((prev) => {
      const next = buildInitialForm({ intake, user, profile });
      return { ...next, ssn: prev.ssn };
    });
  }, [user, profile, intake, touchedPrefill]);

  useEffect(() => {
    onStatusChange?.({
      acksAccepted: allAccepted,
      intakeSubmitted: Boolean(intake?.submitted),
      acks,
      intake,
    });
  }, [allAccepted, intake, acks, onStatusChange]);

  const toggleAck = async (type, checked) => {
    const previous = acks;
    setAckError('');
    setAckSaving(type);
    setAcks((rows) => {
      const exists = rows.some((row) => row.acknowledgement_type === type);
      if (exists) {
        return rows.map((row) => (row.acknowledgement_type === type ? { ...row, accepted: checked } : row));
      }
      return [...rows, { acknowledgement_type: type, accepted: checked }];
    });
    try {
      const res = await verificationAPI.saveBackgroundCheckAcknowledgement({
        acknowledgement_type: type,
        accepted: checked,
      });
      if (Array.isArray(res?.background_check_acknowledgements)) {
        setAcks(res.background_check_acknowledgements);
      }
    } catch (err) {
      setAcks(previous);
      setAckError(err?.message || 'Could not save your confirmation. Try again.');
    } finally {
      setAckSaving('');
    }
  };

  const setField = (key) => (e) => {
    const value = e.target.value;
    setTouchedPrefill(true);
    setJustSubmitted(false);
    setForm((prev) => ({ ...prev, [key]: key === 'ssn' ? formatSsn(value) : value }));
  };

  const toggleNoMiddle = (e) => {
    const checked = e.target.checked;
    setTouchedPrefill(true);
    setJustSubmitted(false);
    setForm((prev) => ({ ...prev, no_middle_name: checked, middle_name: checked ? '' : prev.middle_name }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!allAccepted) {
      setSubmitError('Check both required confirmations above before submitting your information.');
      return;
    }
    const errors = validateIntake(form, { ssnOnFile });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSubmitError('Fix the highlighted fields and try again.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await verificationAPI.submitBackgroundCheckIntake({
        first_name: form.first_name.trim(),
        middle_name: form.no_middle_name ? '' : form.middle_name.trim(),
        no_middle_name: form.no_middle_name,
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        zip_code: form.zip_code.trim(),
        ssn: form.ssn.replace(/\D/g, ''),
      });
      setIntake(res?.background_check_intake || { submitted: true });
      setForm((prev) => ({ ...prev, ssn: '' }));
      setShowSsn(false);
      setJustSubmitted(true);
      await onSubmitted?.();
    } catch (err) {
      setSubmitError(err?.message || 'Could not submit your information. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyFor = (type) => ackByType[type]?.copy || DEFAULT_ACK_COPY[type];

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        You don&apos;t start the background check yourself. Confirm the statements below and send us the
        details we need &mdash; TechFlash staff will then order the check through Checkr and may email you
        if Checkr needs anything more. You can keep finishing account setup while it&apos;s reviewed.
      </p>

      <section
        aria-labelledby="bg-confirmations-heading"
        className={`rounded-2xl border-4 p-4 sm:p-5 ${
          allAccepted ? 'border-emerald-500 bg-emerald-50' : 'border-tf-orange bg-orange-50'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="bg-confirmations-heading" className="text-lg font-extrabold text-slate-900">
            Required: confirm before you continue
          </h3>
          <span
            className={`rounded-full px-3 py-1 text-sm font-bold ${
              allAccepted ? 'bg-emerald-600 text-white' : 'bg-tf-orange text-white'
            }`}
            data-testid="ack-progress"
          >
            {acceptedCount} of {ACK_TYPES.length} confirmed
          </span>
        </div>
        <p className="mt-1 text-sm font-medium text-slate-700">
          Check both boxes to unlock the information form.
        </p>
        <div className="mt-4 space-y-3">
          {ACK_TYPES.map((type) => {
            const checked = ackByType[type]?.accepted === true;
            return (
              <label
                key={type}
                className={`flex cursor-pointer items-start gap-4 rounded-xl border-2 bg-white p-4 ${
                  checked ? 'border-emerald-500' : 'border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 h-6 w-6 shrink-0 cursor-pointer accent-tf-orange"
                  checked={checked}
                  disabled={ackSaving === type}
                  onChange={(e) => toggleAck(type, e.target.checked)}
                  data-testid={`ack-${type}`}
                />
                <span className="text-base font-semibold leading-snug text-slate-900">{copyFor(type)}</span>
              </label>
            );
          })}
        </div>
        {ackError ? <p className="mt-3 text-sm font-semibold text-red-600">{ackError}</p> : null}
      </section>

      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">Your background check information</h3>
          <p className="mt-0.5 text-sm text-slate-600">
            Enter your legal name and details exactly as they appear on your government ID.
          </p>
        </div>

        {intake?.submitted ? (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
            {justSubmitted
              ? 'Information submitted \u2014 TechFlash will start your background check.'
              : 'Information on file \u2014 TechFlash will start your background check. You can update it below.'}
          </div>
        ) : null}

        <fieldset disabled={!allAccepted || submitting} className={`space-y-4 ${allAccepted ? '' : 'opacity-50'}`}>
          {!allAccepted ? (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
              Confirm both statements above to enter your information.
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldShell label="First name" error={fieldErrors.first_name}>
              <input className={inputClass} value={form.first_name} onChange={setField('first_name')} autoComplete="given-name" />
            </FieldShell>
            <div>
              <FieldShell label="Middle name" error={fieldErrors.middle_name}>
                <input
                  className={inputClass}
                  value={form.middle_name}
                  onChange={setField('middle_name')}
                  autoComplete="additional-name"
                  disabled={form.no_middle_name || !allAccepted}
                />
              </FieldShell>
              <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={form.no_middle_name}
                  onChange={toggleNoMiddle}
                />
                I have no middle name
              </label>
            </div>
            <FieldShell label="Last name" error={fieldErrors.last_name}>
              <input className={inputClass} value={form.last_name} onChange={setField('last_name')} autoComplete="family-name" />
            </FieldShell>
            <FieldShell label="Email" error={fieldErrors.email}>
              <input className={inputClass} type="email" value={form.email} onChange={setField('email')} autoComplete="email" />
            </FieldShell>
            <FieldShell label="Phone" error={fieldErrors.phone}>
              <input className={inputClass} type="tel" inputMode="tel" value={form.phone} onChange={setField('phone')} autoComplete="tel" />
            </FieldShell>
            <FieldShell label="ZIP code" error={fieldErrors.zip_code}>
              <input className={inputClass} inputMode="numeric" value={form.zip_code} onChange={setField('zip_code')} autoComplete="postal-code" maxLength={10} />
            </FieldShell>
            <div className="sm:col-span-2">
              <FieldShell
                label="Social Security number"
                error={fieldErrors.ssn}
                hint={
                  ssnOnFile
                    ? `On file (***-**-${intake.ssn_last4}). Leave blank to keep it, or enter a new number to replace it. Encrypted and only used for your background check.`
                    : 'Encrypted and only used for your background check. It is never shown back to you.'
                }
              >
                <div className="flex gap-2">
                  <input
                    className={inputClass}
                    type={showSsn ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={ssnOnFile ? `***-**-${intake.ssn_last4}` : '###-##-####'}
                    value={form.ssn}
                    onChange={setField('ssn')}
                    maxLength={11}
                    data-testid="ssn-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSsn((v) => !v)}
                    className="shrink-0 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    aria-pressed={showSsn}
                  >
                    {showSsn ? 'Hide' : 'Show'}
                  </button>
                </div>
              </FieldShell>
            </div>
          </div>
          {submitError ? <p className="text-sm font-medium text-red-600">{submitError}</p> : null}
          <button
            type="submit"
            className="min-h-12 rounded-xl bg-tf-orange px-5 text-sm font-bold text-white hover:bg-tf-orange-hover disabled:opacity-50"
          >
            {submitting ? 'Submitting\u2026' : intake?.submitted ? 'Update information' : 'Submit information'}
          </button>
        </fieldset>
        {!allAccepted && submitError ? <p className="text-sm font-medium text-red-600">{submitError}</p> : null}
      </form>
    </div>
  );
}
