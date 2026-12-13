import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { C, F } from '../theme';
import { Btn, FadeUp, T } from '../components/ui';
import { Check, Lock } from '../components/icons';
import { LogoMark } from '../components/LogoMark';
import { useStore } from '../store';

export const PRICES = { yearly: 49.99, monthly: 6.99 };

const PERKS = [
  'Your full personal plan, every unit unlocked',
  'Unlimited paper trades on live BTC, ETH and SOL charts',
  'Trade journal with win rate, R and fee stats',
  'Unlimited drills: sizing, fees, backtest judging',
];
const GOAL: Record<string, string> = {
  income: 'build a side income the right way',
  stop: 'stop losing money on bad trades',
  understand: 'finally understand the charts',
  prove: 'prove a strategy before risking money',
  fulltime: 'work toward trading full-time',
};
const FIX: Record<string, string> = {
  emotion: 'Unit 2 drills stop-loss discipline so FOMO trades get smaller',
  risk: 'Position sizing reps keep any one trade from hurting you',
  plan: 'Every sim trade makes you set a stop and target first',
  fees: 'Fee and EV drills show which trades are worth taking',
  start: 'Step-by-step units take you from candles to full trades',
};
export type PaywallReason = 'unit' | 'drills' | 'trade' | 'live' | 'journal' | 'unit1';
const REASON: Record<PaywallReason, string> = {
  unit: 'The next units of your plan are part of Pro.',
  unit1: 'You finished Unit 1. The rest of your plan is part of Pro.',
  drills: 'Unlimited drills are part of Pro.',
  trade: "You've used today's free sim trade.",
  live: 'Live chart trading is part of Pro.',
  journal: 'Full journal stats are part of Pro.',
};

function Plan({ on, title, price, sub, tag, onPress }: { on: boolean; title: string; price: string; sub: string; tag?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flex: 1 }}>
      <View style={{ borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? C.accent : C.line, backgroundColor: on ? C.accentSoft : C.card, paddingVertical: 12, paddingHorizontal: 12, minHeight: 92 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 15 }}>{title}</Text>
          <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: on ? 6 : 1.5, borderColor: on ? C.accent : C.faint }} />
        </View>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 19, marginTop: 6 }}>{price}</Text>
        <Text style={[T.dim, { fontSize: 12, lineHeight: 16, marginTop: 2 }]}>{sub}</Text>
        {tag ? (
          <View style={{ position: 'absolute', top: -10, right: 10, backgroundColor: C.green, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
            <Text style={{ color: '#06140D', fontFamily: F.black, fontSize: 10.5 }}>{tag}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * Paywall. In this test build no real payment happens: real billing needs the App Store build
 * (StoreKit / RevenueCat). "Not now" stays visible at the bottom, as App Store rules require.
 */
export default function Paywall({ expired, onTrial, onBuy, onClose, name, reason }: { expired?: boolean; onTrial: () => void; onBuy: () => void; onClose: () => void; name?: string; reason?: PaywallReason }) {
  const ins = useSafeAreaInsets();
  const { s: st } = useStore();
  const pf = st.profile;
  const goal = pf?.goal ? GOAL[pf.goal] : null;
  const fix = pf?.struggles?.[0] ? FIX[pf.struggles[0]] : null;
  const trialUsed = !!st.trialStart;
  const [plan, setPlan] = useState<'yearly' | 'monthly'>('yearly');
  const yearly = plan === 'yearly';
  const trial = yearly && !expired && !trialUsed;
  const go = () => {
    if (trial) onTrial();
    else
      Alert.alert('Payments open at launch', "This is a test build, so nothing is charged. You're unlocked for testing.", [{ text: 'OK', onPress: onBuy }]);
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 24, paddingBottom: 28, paddingHorizontal: 22 }}>
        <FadeUp>
          <LinearGradient colors={['#262A6B', '#121419']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 22, padding: 20, borderWidth: 1, borderColor: '#2E3370' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <LogoMark size={34} />
              <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 16 }}>Trade Reps Pro</Text>
            </View>
            <Text style={[T.h1, { marginTop: 14 }]}>{expired ? 'Your free trial ended' : name ? `${name}, your plan is ready to start` : 'Your plan is ready to start'}</Text>
            <Text style={[T.dim, { fontSize: 15, marginTop: 6 }]}>{reason ? REASON[reason] + ' ' : ''}{expired ? 'Keep your streak, rank and full plan with Pro.' : trialUsed ? 'Unlock everything with Pro.' : 'Try everything free for 2 days.'}</Text>
          </LinearGradient>
        </FadeUp>

        {goal || fix ? (
          <FadeUp delay={60} style={{ marginTop: 16, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 14 }}>
            <Text style={T.label}>Built from your answers</Text>
            {goal ? <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15, marginTop: 6 }}>You want to {goal}.</Text> : null}
            {fix ? <Text style={[T.dim, { marginTop: 4 }]}>{fix}.</Text> : null}
          </FadeUp>
        ) : null}
        <FadeUp delay={100} style={{ gap: 12, marginTop: 20 }}>
          {PERKS.map((p) => (
            <View key={p} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Check size={13} color={C.green} />
              </View>
              <Text style={{ color: C.txt, fontFamily: F.med, fontSize: 15, flex: 1 }}>{p}</Text>
            </View>
          ))}
        </FadeUp>

        {!expired && !trialUsed ? (
          <FadeUp delay={180} style={{ marginTop: 24, paddingLeft: 4 }}>
            {[
              ['Today', 'Full Pro access starts. Nothing charged.', C.accent],
              ['In 1 day', "We'll remind you before the trial ends.", C.accent],
              ['In 2 days', `Billed $${PRICES.yearly}/year. Cancel any time before.`, C.faint],
            ].map(([t, d, col], i, arr) => (
              <View key={t} style={{ flexDirection: 'row', gap: 14 }}>
                <View style={{ alignItems: 'center' }}>
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: col as string, marginTop: 3 }} />
                  {i < arr.length - 1 ? <View style={{ width: 2, flex: 1, backgroundColor: C.line, marginVertical: 2 }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: i < arr.length - 1 ? 16 : 0 }}>
                  <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15 }}>{t}</Text>
                  <Text style={T.dim}>{d}</Text>
                </View>
              </View>
            ))}
          </FadeUp>
        ) : null}

        <Text style={[T.dim, { textAlign: 'center', marginTop: 24, fontSize: 13 }]}>Practice with no real money. Not financial advice.</Text>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 26 }}>
          {['Restore purchases', 'Terms', 'Privacy'].map((l) => (
            <Pressable key={l} onPress={() => l === 'Restore purchases' && Alert.alert('Nothing to restore', 'No purchases found on this account yet.')}>
              <Text style={{ color: C.faint, fontFamily: F.med, fontSize: 12.5 }}>{l}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={onClose} hitSlop={12} style={{ marginTop: 22, alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16 }}>
          <Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 15 }}>{expired ? 'Continue with the free plan' : 'Not now'}</Text>
        </Pressable>
      </ScrollView>
      <View style={{ borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.bg2, paddingTop: 18, paddingHorizontal: 22, paddingBottom: ins.bottom + 12 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Plan on={yearly} onPress={() => setPlan('yearly')} title="Yearly" tag="SAVE 40%" price="$4.17/mo" sub={`$${PRICES.yearly}/year${expired || trialUsed ? '' : ' · 2 days free'}`} />
          <Plan on={!yearly} onPress={() => setPlan('monthly')} title="Monthly" price={`$${PRICES.monthly}/mo`} sub="Billed monthly" />
        </View>
        <Btn style={{ marginTop: 12 }} label={trial ? 'Start my 2-day free trial' : yearly ? `Subscribe · $${PRICES.yearly}/year` : `Subscribe · $${PRICES.monthly}/month`} onPress={go} />
        <Text style={[T.dim, { textAlign: 'center', fontSize: 11.5, lineHeight: 15, marginTop: 8 }]}>
          {trial ? `2 days free, then $${PRICES.yearly}/year. ` : ''}Cancel any time in App Store settings.
        </Text>
      </View>
    </View>
  );
}

export function ProLock({ size = 14 }: { size?: number }) {
  return <Lock size={size} color={C.gold} />;
}
