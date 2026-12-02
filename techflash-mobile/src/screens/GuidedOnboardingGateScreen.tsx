import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { colors } from '../theme';
import { fetchGuidedOnboarding, webOnboardingUrl } from '../onboarding/guidedOnboarding';
import { useAuth } from '../auth/AuthContext';

function SoftBar({ width, height = 12, tint = '#CBD5E1' }: { width: number | string; height?: number; tint?: string }) {
  return (
    <View
      style={{
        width: width as any,
        height,
        borderRadius: height / 2,
        backgroundColor: tint,
        marginBottom: 8,
      }}
    />
  );
}

/**
 * Stand-in for the blurred jobs list. Expo's managed workflow has no built-in native blur
 * (expo-blur would require a new native build), so we render soft, low-contrast placeholder
 * cards under a dim overlay. No real job data is ever shown behind the popup.
 */
function BlurredBackdrop() {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ ...absoluteFill, backgroundColor: '#E2E8F0', padding: 16, paddingTop: 64, opacity: 0.9 }}
    >
      <SoftBar width="45%" height={22} tint="#94A3B8" />
      <View style={{ height: 12 }} />
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={{
            backgroundColor: '#F1F5F9',
            borderRadius: 18,
            padding: 16,
            marginBottom: 14,
            shadowColor: '#0F172A',
            shadowOpacity: 0.12,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 6 },
            elevation: 3,
          }}
        >
          <SoftBar width="70%" height={16} tint="#94A3B8" />
          <SoftBar width="50%" tint="#CBD5E1" />
          <SoftBar width="85%" tint="#CBD5E1" />
          <SoftBar width="30%" height={18} tint="#FDBA74" />
        </View>
      ))}
    </View>
  );
}

const absoluteFill = { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 };

/**
 * Blocks technicians with incomplete guided onboarding from the native app shell.
 * Mirrors the web experience: a blurred-style background with a popup that cannot be dismissed.
 * Completing setup happens in the hosted web wizard (Stripe/Checkr compatible).
 */
export default function GuidedOnboardingGateScreen({ onFinished }: { onFinished: () => void }) {
  const { user, logout } = useAuth();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [percent, setPercent] = useState(0);
  const [started, setStarted] = useState(false);

  const applySummary = useCallback((summary: any) => {
    if (!summary) return;
    setPercent(Number(summary.percent) || 0);
    setStarted(summary.status === 'in_progress');
  }, []);

  useEffect(() => {
    fetchGuidedOnboarding().then(applySummary);
  }, [applySummary]);

  const recheck = useCallback(async () => {
    setChecking(true);
    setError('');
    try {
      const summary = await fetchGuidedOnboarding();
      applySummary(summary);
      if (summary && summary.feature_enabled && summary.required) {
        setError('Finish your profile in the browser, then tap I’ve finished setup.');
        return;
      }
      onFinished();
    } catch (e: any) {
      setError(e?.message || 'Could not refresh setup status.');
    } finally {
      setChecking(false);
    }
  }, [onFinished, applySummary]);

  useEffect(() => {
    const id = setInterval(() => {
      fetchGuidedOnboarding().then((summary) => {
        applySummary(summary);
        if (summary && !(summary.feature_enabled && summary.required)) onFinished();
      });
    }, 8000);
    return () => clearInterval(id);
  }, [onFinished, applySummary]);

  const openWizard = async () => {
    const url = webOnboardingUrl();
    try {
      await Linking.openURL(url);
    } catch {
      setError(`Open ${url} in your browser to continue.`);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#E2E8F0' }}>
      <BlurredBackdrop />
      <View style={{ ...absoluteFill, backgroundColor: 'rgba(15,23,42,0.45)' }} />

      <View style={{ flex: 1, padding: 20, justifyContent: 'center' }}>
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.white,
            borderRadius: 24,
            padding: 24,
            shadowColor: '#000',
            shadowOpacity: 0.25,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 10 },
            elevation: 10,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1, color: colors.primaryOrange }}>
            TECHFLASH
          </Text>
          <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text, marginTop: 6 }}>
            Finish your profile to go live
          </Text>
          <Text style={{ fontSize: 16, color: colors.muted, lineHeight: 23, marginTop: 10 }}>
            {user?.first_name ? `Hi ${user.first_name}. ` : ''}
            You need to finish setting up your profile before you’re live on TechFlash and able to see jobs. It only
            takes a few minutes, and your progress is saved. Setup opens in your browser so Stripe and your
            background check work properly.
          </Text>

          {percent > 0 ? (
            <View style={{ marginTop: 18 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted }}>Setup progress</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted }}>{percent}%</Text>
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                <View style={{ height: 8, width: `${percent}%`, backgroundColor: colors.primaryOrange }} />
              </View>
            </View>
          ) : null}

          <Pressable
            onPress={openWizard}
            style={{
              backgroundColor: colors.primaryOrange,
              borderRadius: 14,
              minHeight: 52,
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 22,
            }}
          >
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>
              {started ? 'Resume Setup' : 'Finish My Profile'}
            </Text>
          </Pressable>

          <Pressable
            onPress={recheck}
            disabled={checking}
            style={{
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 14,
              minHeight: 52,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.white,
              marginTop: 12,
            }}
          >
            {checking ? (
              <ActivityIndicator color={colors.primaryOrange} />
            ) : (
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>I’ve finished setup</Text>
            )}
          </Pressable>

          <Pressable onPress={() => logout()} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
            <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 14 }}>Log out</Text>
          </Pressable>

          {error ? <Text style={{ marginTop: 8, color: '#b45309', fontSize: 14 }}>{error}</Text> : null}
        </View>
      </View>
    </View>
  );
}
