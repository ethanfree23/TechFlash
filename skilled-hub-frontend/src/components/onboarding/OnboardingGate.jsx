import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { auth } from '../../auth';
import { technicianOnboardingAPI } from '../../api/technicianOnboardingApi';

const ALLOWED_PREFIXES = [
  '/technician/onboarding',
  '/login',
  '/reset-password',
  '/create-password',
  '/legal',
  '/terms-of-service',
  '/privacy-policy',
  '/cookie-policy',
  '/payment-terms',
  '/dmca-ip-policy',
  '/references/respond',
  '/download',
];

function pathAllowed(pathname, search) {
  if (ALLOWED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return true;
  if (pathname.startsWith('/technician/onboarding')) return true;
  // Settings deep-links used mid-onboarding for Stripe callbacks that still land on settings
  if (pathname === '/settings' && /connect=|membership=/.test(search || '')) return true;
  return false;
}

function SetupRequiredOverlay({ percent, resuming, onContinue, onLogout }) {
  const primaryRef = useRef(null);
  useEffect(() => {
    primaryRef.current?.focus();
  }, []);

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/40 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tf-setup-required-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-tf-orange">TechFlash</p>
        <h2 id="tf-setup-required-title" className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Finish your profile to go live
        </h2>
        <p className="mt-3 text-base leading-relaxed text-slate-600">
          You need to finish setting up your profile before you&apos;re live on TechFlash and able to see jobs.
          It only takes a few minutes, and we&apos;ll save your progress as you go.
        </p>
        {percent > 0 ? (
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Setup progress</span>
              <span>{percent}%</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-tf-orange" style={{ width: `${percent}%` }} />
            </div>
          </div>
        ) : null}
        <button
          ref={primaryRef}
          type="button"
          onClick={onContinue}
          className="mt-6 min-h-12 w-full rounded-xl bg-tf-orange px-4 text-base font-semibold text-white hover:opacity-95"
        >
          {resuming ? 'Resume Setup' : 'Finish My Profile'}
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="mt-3 min-h-10 w-full rounded-xl px-4 text-sm font-semibold text-slate-500 hover:text-slate-700"
        >
          Log out
        </button>
      </div>
    </div>
  );
}

/**
 * For technicians whose guided onboarding is incomplete, keeps the page visible but blurred and
 * locked behind a non-dismissable "finish your profile" popup. No-ops when the feature flag is
 * off, the user is not a technician, or onboarding is complete.
 */
export default function OnboardingGate({ user, children }) {
  const location = useLocation();
  const navigate = useNavigate();
  // React 18 does not render the `inert` attribute, so set it directly: it removes the blurred
  // page from the tab order and from assistive tech, so nothing behind the popup is reachable.
  const lockedRef = useCallback((node) => {
    if (node) node.setAttribute('inert', '');
  }, []);
  const [state, setState] = useState({
    loading: true,
    required: false,
    checked: false,
    percent: 0,
    started: false,
  });

  useEffect(() => {
    let cancelled = false;

    async function check() {
      const current = user || auth.getUser();
      if (!current || current.role !== 'technician') {
        if (!cancelled) setState((s) => ({ ...s, loading: false, required: false, checked: true }));
        return;
      }

      const cached = current.guided_onboarding;
      if (cached && cached.feature_enabled === false) {
        if (!cancelled) setState((s) => ({ ...s, loading: false, required: false, checked: true }));
        return;
      }
      if (cached && cached.required === false && cached.status === 'completed') {
        if (!cancelled) setState((s) => ({ ...s, loading: false, required: false, checked: true }));
      }

      try {
        const progress = await technicianOnboardingAPI.get();
        if (cancelled) return;
        const required = !!(progress?.feature_enabled && progress?.required);
        const nextUser = {
          ...current,
          guided_onboarding: {
            applicable: true,
            feature_enabled: !!progress?.feature_enabled,
            required,
            status: progress?.status,
            percent: progress?.percent,
            current_section: progress?.current_section,
          },
        };
        auth.setUser(nextUser);
        setState({
          loading: false,
          required,
          checked: true,
          percent: Number(progress?.percent) || 0,
          started: progress?.status === 'in_progress',
        });
      } catch {
        if (!cancelled) {
          // Fail open to avoid locking technicians out if the endpoint errors.
          setState((s) => ({ ...s, loading: false, required: false, checked: true }));
        }
      }
    }

    check();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role, location.pathname]);

  if (!user || user.role !== 'technician') return children;

  if (pathAllowed(location.pathname, location.search)) return children;

  if (state.loading && !state.checked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-tf-orange border-t-transparent" />
          <p className="text-sm text-slate-600">Checking account setup…</p>
        </div>
      </div>
    );
  }

  if (state.required) {
    return (
      <>
        <div
          ref={lockedRef}
          aria-hidden="true"
          className="pointer-events-none select-none blur-md"
          style={{ height: '100vh', overflow: 'hidden' }}
        >
          {children}
        </div>
        <SetupRequiredOverlay
          percent={state.percent}
          resuming={state.started}
          onContinue={() =>
            navigate('/technician/onboarding', { replace: true, state: { from: location.pathname } })
          }
          onLogout={() => {
            auth.logout();
            window.location.assign('/login');
          }}
        />
      </>
    );
  }

  return children;
}
