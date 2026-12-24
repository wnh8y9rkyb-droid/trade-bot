import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from '../theme';
import { Btn, FadeUp, T } from '../components/ui';
import { Account } from '../store';
import { LogoMark } from '../components/LogoMark';
import { CLOUD_ON, CloudUser, appleAvailable, sendEmailCode, signInApple, verifyEmailCode } from '../cloud';

// Sign-in is optional. With online accounts set up (CLOUD_ON): Sign in with Apple, or email + 6-digit code,
// and progress is backed up online. Without them: name + email saved on this phone only.
// EMAIL_CODE: Supabase's free default emails send a link, not a 6-digit code (editing templates needs custom SMTP),
// so online email sign-in is off. Apple is the only online sign-in; without Apple, email stays on this phone.
const EMAIL_CODE = false;
export default function SignIn({ onDone, backup, onClose }: { onDone: (a: Account) => void | Promise<void>; backup?: boolean; onClose?: () => void }) {
  const ins = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'start' | 'code'>('start');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [apple, setApple] = useState(false);
  useEffect(() => { if (CLOUD_ON) appleAvailable().then(setApple); }, []);

  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const mail = email.trim().toLowerCase();
  const input = { height: 54, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, color: C.txt, paddingHorizontal: 16, fontFamily: F.med, fontSize: 16 } as const;

  const finish = async (u: CloudUser) => onDone({ name: u.name || name.trim(), email: u.email, via: u.via, at: Date.now(), uid: u.id });
  const run = async (f: () => Promise<void>) => {
    setErr(''); setBusy(true);
    try { await f(); } catch (e: any) {
      const m = String(e?.message ?? '');
      setErr(/fetch|network/i.test(m) ? 'No connection. Check your internet and try again.' : /expired|invalid/i.test(m) ? 'That code is wrong or expired. Check it or send a new one.' : m || 'Something went wrong. Try again.');
    }
    setBusy(false);
  };
  const guest = () => (onClose ? onClose() : onDone({ name: name.trim(), email: '', via: 'guest', at: Date.now() }));

  let AppleButton: any = null;
  if (apple) {
    try { AppleButton = require('expo-apple-authentication'); } catch {}
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: ins.top + 40, paddingBottom: ins.bottom + 24, paddingHorizontal: 22 }} keyboardShouldPersistTaps="handled">
        <FadeUp>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <LogoMark size={52} />
            <Pressable onPress={guest} hitSlop={12}>
              <Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 15 }}>{onClose ? 'Close' : 'Skip'}</Text>
            </Pressable>
          </View>
          <Text style={[T.h1, { marginTop: 22 }]}>{step === 'code' ? 'Check your email' : backup ? 'Back up your progress' : 'Save your plan'}</Text>
          <Text style={[T.dim, { fontSize: 15, marginTop: 6 }]}>
            {step === 'code'
              ? `We sent a 6-digit code to ${mail}. Enter it below.`
              : CLOUD_ON && (apple || EMAIL_CODE)
                ? 'Sign in to keep your streak, rank and lessons safe, and pick up on any phone. Optional.'
                : 'Add your name and email so your plan feels like yours. Optional, and it stays on this phone.'}
          </Text>
        </FadeUp>
        <View style={{ flex: 1, minHeight: 30 }} />

        {step === 'start' ? (
          <FadeUp delay={120} style={{ gap: 12 }}>
            {AppleButton ? (
              <>
                <AppleButton.AppleAuthenticationButton
                  buttonType={AppleButton.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={AppleButton.AppleAuthenticationButtonStyle.BLACK}
                  cornerRadius={16}
                  style={{ height: 56, width: '100%' }}
                  onPress={() => run(async () => { const u = await signInApple(); if (u) await finish(u); })}
                />
                {EMAIL_CODE ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 }}>
                    <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
                    <Text style={[T.dim, { fontSize: 13 }]}>or use email</Text>
                    <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
                  </View>
                ) : null}
              </>
            ) : null}
            {AppleButton && CLOUD_ON && !EMAIL_CODE ? null : (<>
            <TextInput value={name} onChangeText={setName} placeholder="First name" placeholderTextColor={C.faint} style={input} autoCapitalize="words" textContentType="givenName" />
            <TextInput value={email} onChangeText={setEmail} placeholder="you@email.com" placeholderTextColor={C.faint} style={input} autoCapitalize="none" keyboardType="email-address" textContentType="emailAddress" autoCorrect={false} />
            <Btn
              label={CLOUD_ON && EMAIL_CODE ? 'Send code' : 'Continue'}
              disabled={!ok || busy}
              onPress={() =>
                CLOUD_ON && EMAIL_CODE
                  ? run(async () => { await sendEmailCode(mail, name.trim()); setStep('code'); })
                  : onDone({ name: name.trim(), email: mail, via: 'email', at: Date.now() })
              }
            />
            </>)}
            {!onClose ? (
              <Pressable onPress={guest} hitSlop={8}>
                <Text style={[T.dim, { textAlign: 'center', marginTop: 4 }]}>Skip for now</Text>
              </Pressable>
            ) : null}
          </FadeUp>
        ) : (
          <FadeUp style={{ gap: 12 }}>
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              placeholderTextColor={C.faint}
              style={[input, { fontSize: 24, letterSpacing: 8, textAlign: 'center', fontFamily: F.bold }]}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              autoFocus
            />
            <Btn label="Verify" disabled={code.length !== 6 || busy} onPress={() => run(async () => { await finish(await verifyEmailCode(mail, code)); })} />
            <Pressable onPress={() => { setStep('start'); setCode(''); setErr(''); }} hitSlop={8}>
              <Text style={[T.dim, { textAlign: 'center', marginTop: 4 }]}>Use a different email</Text>
            </Pressable>
          </FadeUp>
        )}

        {busy ? <ActivityIndicator color={C.accent} style={{ marginTop: 14 }} /> : null}
        {err ? <Text style={{ color: C.red, fontFamily: F.med, fontSize: 13.5, textAlign: 'center', marginTop: 12 }}>{err}</Text> : null}
        <Text style={[T.dim, { textAlign: 'center', fontSize: 12, marginTop: 18 }]}>By continuing you agree to the Terms and Privacy Policy.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
