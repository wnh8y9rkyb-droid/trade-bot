import { CLOUD_ON } from '../cloud';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from '../theme';
import { T } from '../components/ui';

export type LegalDoc = 'terms' | 'privacy';
const UPDATED = 'December 14, 2026';

type Sec = [string, string];
const TERMS: Sec[] = [
  ['What Trade Reps is', 'Trade Reps is an education and practice app for crypto spot trading. Every trade in the app uses paper (pretend) money. You cannot deposit, withdraw, buy or sell real crypto in Trade Reps.'],
  ['Not financial advice', 'Lessons, drills, charts and scores are for learning only. Nothing in the app is investment, financial, tax or legal advice, and nothing is a recommendation to buy or sell any asset. Trading real crypto is risky and you can lose all of the money you put in. Talk to a licensed professional before you make real financial decisions.'],
  ['Practice results are not real results', 'Paper trading leaves out real-world things like emotions, outages and exchange-specific fees and fills. The app simulates spreads, fees and slippage, but your practice results, rank, badges and league place do not mean you will make money with real trades.'],
  ['Market data', 'Replay charts use real past prices. Live charts use public market data from third parties, which can be delayed, wrong or unavailable. Leagues use simulated rivals until online accounts launch, and the app labels them that way.'],
  ['Your account', 'You must be at least 13 years old to use Trade Reps (18 or the age of majority where you live to buy a subscription). Keep your sign-in details to yourself. ' + (CLOUD_ON ? 'If you sign in, your progress is backed up online; guests keep it on the device only.' : 'Progress is stored on your device for now, so deleting the app or resetting progress erases it.')],
  ['Subscriptions', 'Trade Reps Pro is an optional subscription. When it is sold through the App Store or Google Play, that store handles billing, free trials, renewals and refunds under its own terms. A subscription renews automatically unless you cancel at least 24 hours before the period ends, in your store account settings. Prices are shown before you buy.'],
  ['Fair use', "Don't copy, resell or reverse-engineer the app or its content, and don't use it to break any law."],
  ['No warranty', 'The app is provided "as is". We work to keep it accurate and running, but we do not promise it will be error-free or always available. To the extent the law allows, we are not liable for any trading losses or other damages from using the app.'],
  ['Changes', 'We may update these terms. If a change is important, we will tell you in the app. Using the app after a change means you accept the new terms.'],
  ['Contact', 'Questions? Email traderepsupport@gmail.com.'],
];
const PRIVACY: Sec[] = [
  ['Short version', 'Trade Reps keeps your progress on your phone. We do not sell your data, we do not run ads, and we do not track you across other apps or websites.'],
  ['What stays on your device', CLOUD_ON ? 'Your quiz answers, level, lessons done, XP, streak, rank points, paper balance, trade journal and reminder settings are saved on your phone. If you sign in, your learning progress is also backed up to our database (hosted by Supabase) so you can use it on another phone. Guests stay on the phone only.' : 'Your quiz answers, level, lessons done, XP, streak, rank points, paper balance, trade journal and reminder settings are saved in the app storage on your phone. Right now this data is not uploaded to our servers.'],
  ['Name and email', CLOUD_ON ? 'If you sign in with Apple or email, we store your email address, first name and an account id so you can sign in again. With Sign in with Apple you can choose to hide your email. We use this only to run your account, never for ads.' : 'The name and email you sign in with are saved on your device to personalize the app. When online accounts launch, we will ask before syncing anything and update this page first.'],
  ['Market data requests', 'To show live charts, the app asks a public market data service (Coinbase) for prices. That request includes normal internet details like your IP address, as with any website. It does not include your name or email.'],
  ['Notifications', 'If you turn on reminders, they are scheduled on your phone. No push server is involved. You can turn them off in the app or in your phone settings at any time.'],
  ['Purchases', 'If you subscribe, Apple or Google processes the payment. We never see your card details.'],
  ['Children', 'Trade Reps is not meant for children under 13, and we do not knowingly collect data from them.'],
  ['Deleting your data', CLOUD_ON ? 'Use Profile > Delete account to erase your account and progress from this phone and from our database. Deleting the app only clears this phone.' : 'Use Profile > Reset progress, or delete the app, to erase everything stored on this phone.'],
  ['Changes', 'If this policy changes, we will update the date at the top and tell you in the app if the change is important.'],
  ['Contact', 'Privacy questions or requests: email traderepsupport@gmail.com.'],
];

export default function Legal({ doc, onClose }: { doc: LegalDoc; onClose: () => void }) {
  const ins = useSafeAreaInsets();
  const secs = doc === 'terms' ? TERMS : PRIVACY;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
      <Pressable onPress={onClose} hitSlop={10} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
        <Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 15 }}>‹ Back</Text>
      </Pressable>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: ins.bottom + 40 }}>
        <Text style={{ color: C.txt, fontFamily: F.serif, fontSize: 28, lineHeight: 34 }}>{doc === 'terms' ? 'Terms of Use' : 'Privacy Policy'}</Text>
        <Text style={[T.dim, { marginTop: 4 }]}>Last updated {UPDATED}</Text>
        {secs.map(([h, b]) => (
          <View key={h} style={{ marginTop: 20 }}>
            <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 16 }}>{h}</Text>
            <Text style={{ color: C.dim, fontFamily: F.reg, fontSize: 14.5, lineHeight: 22, marginTop: 6 }}>{b}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function LegalLinks({ onOpen, style }: { onOpen: (d: LegalDoc) => void; style?: object }) {
  const st = { color: C.faint, fontFamily: F.med, fontSize: 12, textDecorationLine: 'underline' as const };
  return (
    <View style={[{ flexDirection: 'row', justifyContent: 'center', gap: 18 }, style]}>
      <Pressable onPress={() => onOpen('terms')} hitSlop={8}><Text style={st}>Terms of Use</Text></Pressable>
      <Pressable onPress={() => onOpen('privacy')} hitSlop={8}><Text style={st}>Privacy Policy</Text></Pressable>
    </View>
  );
}
