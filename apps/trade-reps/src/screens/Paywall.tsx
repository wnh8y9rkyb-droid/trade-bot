import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { C, F } from '../theme';
import { Btn, FadeUp, T } from '../components/ui';
import { Check, Lock } from '../components/icons';
import { LogoMark } from '../components/LogoMark';
import { useStore } from '../store';
import { PAYMENTS_LIVE, Prices, buy, getPrices, restore } from '../payments';
import { LegalDoc, LegalLinks } from './Legal';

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
            <Text style={{ color: '#fff', fontFamily: F.black, fontSize: 10.5 }}>{tag}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const FIX_SHORT: Record<string, string> = {
  emotion: 'Stopping FOMO trades',
  risk: 'Sizing every trade',
  plan: 'Trading with a plan',
  fees: 'Beating the fees',
  start: 'Learning the basics',
};
const FEATS = ['All 8 units and every drill', 'Unlimited sim trades on real replays', 'Live BTC, ETH and SOL charts', 'Journal stats and the weekly league'];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function PlanRow({ on, title, price, sub, tags, onPress }: { on: boolean; title: string; price: string; sub: string; tags?: { t: string; bg: string; fg: string }[]; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: on ? C.accentSoft : C.bg, borderWidth: on ? 2 : 1, borderColor: on ? C.accent : C.line }}>
        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5, borderColor: on ? C.accent : C.faint, backgroundColor: on ? '#fff' : 'transparent' }} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 16 }}>{title}</Text>
            {(tags || []).map((g) => (
              <View key={g.t} style={{ backgroundColor: g.bg, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 }}>
                <Text style={{ color: g.fg, fontFamily: F.bold, fontSize: 9.5, letterSpacing: 0.4 }}>{g.t}</Text>
              </View>
            ))}
          </View>
          <Text style={{ color: C.dim, fontFamily: F.reg, fontSize: 12, marginTop: 2 }}>{sub}</Text>
        </View>
        <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 16 }}>{price}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Paywall (Figma v2). In this test build no real payment happens: real billing needs the App Store build
 * (StoreKit / RevenueCat). "Not now" stays visible, as App Store rules require.
 */
export default function Paywall({ expired, onTrial, onBuy, onClose, name, reason, onLegal }: { expired?: boolean; onTrial: () => void; onBuy: () => void; onClose: () => void; name?: string; reason?: PaywallReason; onLegal?: (d: LegalDoc) => void }) {
  const ins = useSafeAreaInsets();
  const { s: st } = useStore();
  const pf = st.profile;
  const goal = pf?.goal ? GOAL[pf.goal] : null;
  const fix = pf?.struggles?.[0] ? FIX_SHORT[pf.struggles[0]] : null;
  const trialUsed = !!st.trialStart;
  const [plan, setPlan] = useState<'yearly' | 'monthly'>('yearly');
  const yearly = plan === 'yearly';
  const canTrial = !expired && !trialUsed;
  const trial = yearly && canTrial;
  // Real App Store prices when payments are live; fallback text otherwise
  const [px, setPx] = useState<Prices | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (PAYMENTS_LIVE) getPrices().then(setPx); }, []);
  const Y = px?.yearly || `$${PRICES.yearly}`, M = px?.monthly || `$${PRICES.monthly}`, YM = px?.yearlyPerMonth || '$4.17';
  const go = async () => {
    if (!PAYMENTS_LIVE) {
      if (trial) onTrial();
      else Alert.alert('Payments open at launch', "This is a test build, so nothing is charged. You're unlocked for testing.", [{ text: 'OK', onPress: onBuy }]);
      return;
    }
    setBusy(true);
    const r = await buy(plan);
    setBusy(false);
    if (r === 'ok') { if (trial) onTrial(); onBuy(); }
    else if (r === 'error') Alert.alert('Purchase did not go through', 'Nothing was charged. Please try again in a moment.');
  };
  const doRestore = async () => {
    if (!PAYMENTS_LIVE) return Alert.alert('Nothing to restore', 'No purchases found on this account yet.');
    setBusy(true);
    const ok = await restore();
    setBusy(false);
    if (ok) onBuy();
    else Alert.alert('Nothing to restore', 'No active Trade Reps subscription was found for this Apple ID.');
  };
  const tags = [...(canTrial ? [{ t: '3-DAY TRIAL', bg: C.accent, fg: '#fff' }] : []), { t: 'SAVE 40%', bg: C.greenSoft, fg: C.green }];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <LinearGradient colors={['#2F5BFF', '#1A36D9']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 268 + ins.top, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 }} />
      <Svg width="100%" height={360} style={{ position: 'absolute', top: 0 }}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="40%" r="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.18} />
            <Stop offset="1" stopColor="#2453FF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="360" fill="url(#glow)" />
      </Svg>
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 16, paddingBottom: ins.bottom + 24, paddingHorizontal: 24, gap: 18 }}>
        <Pressable onPress={doRestore} hitSlop={10} style={{ alignSelf: 'flex-end' }}>
          <Text style={{ color: 'rgba(255,255,255,0.85)', fontFamily: F.med, fontSize: 14 }}>Restore</Text>
        </Pressable>
        <FadeUp style={{ alignItems: 'center', gap: 6 }}>
          <View style={{ shadowColor: '#2453FF', shadowOpacity: 0.5, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, marginBottom: 12 }}>
            <LogoMark size={64} />
          </View>
          <Text style={{ color: '#FFB27A', fontFamily: F.bold, fontSize: 11, letterSpacing: 0.9 }}>TRADE REPS PRO</Text>
          <Text style={[T.h1, { textAlign: 'center', color: '#fff' }]}>{expired ? 'Your free trial ended' : name ? `${name}, your plan is ready` : 'Your plan is ready to start'}</Text>
          {reason || expired ? <Text style={[T.dim, { textAlign: 'center', fontSize: 14, color: 'rgba(255,255,255,0.8)' }]}>{reason ? REASON[reason] : 'Keep your streak, rank and full plan with Pro.'}</Text> : null}
        </FadeUp>

        {goal || fix ? (
          <View style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 14, gap: 10 }}>
            <Text style={{ color: C.faint, fontFamily: F.bold, fontSize: 10, letterSpacing: 0.6 }}>BUILT FROM YOUR ANSWERS</Text>
            {goal ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ color: C.dim, fontFamily: F.reg, fontSize: 13 }}>Goal</Text>
                <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 13, flex: 1, textAlign: 'right' }}>{cap(goal)}</Text>
              </View>
            ) : null}
            {fix ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ color: C.dim, fontFamily: F.reg, fontSize: 13 }}>First fix</Text>
                <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 13 }}>{fix}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={{ gap: 11 }}>
          {FEATS.map((f) => (
            <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Check size={12} color={C.accent} />
              </View>
              <Text style={{ color: C.txt, fontFamily: F.med, fontSize: 15 }}>{f}</Text>
            </View>
          ))}
        </View>

        <View style={{ gap: 10 }}>
          <PlanRow on={yearly} onPress={() => setPlan('yearly')} title="Yearly" tags={tags} price={`${YM}/mo`} sub={`${Y} a year${canTrial ? ' after the trial' : ''}`} />
          <PlanRow on={!yearly} onPress={() => setPlan('monthly')} title="Monthly" price={`${M}/mo`} sub="Billed monthly, cancel anytime" />
        </View>

        <View style={{ alignItems: 'center', gap: 10 }}>
          <Btn style={{ alignSelf: 'stretch' }} label={busy ? 'One moment…' : trial ? 'Start my 3-day free trial' : yearly ? `Subscribe · ${Y}/year` : `Subscribe · ${M}/month`} disabled={busy} onPress={go} />
          <Text style={{ color: C.faint, fontFamily: F.reg, fontSize: 12, textAlign: 'center' }}>
            {trial ? `Nothing charged today. Then ${Y}/year. Allow notifications and we'll remind you 12 hours before it ends. Cancel anytime.` : 'Cancel anytime in App Store settings.'}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} style={{ paddingVertical: 6, paddingHorizontal: 16 }}>
            <Text style={{ color: C.dim, fontFamily: F.med, fontSize: 14 }}>{expired ? 'Continue with the free plan' : 'Not now'}</Text>
          </Pressable>
        </View>
        <Text style={{ color: C.faint, fontFamily: F.reg, fontSize: 11, textAlign: 'center' }}>Practice with no real money. Not financial advice.</Text>
        {onLegal ? <LegalLinks onOpen={onLegal} /> : null}
      </ScrollView>
    </View>
  );
}
