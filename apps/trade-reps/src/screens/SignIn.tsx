import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { C, F } from '../theme';
import { Btn, FadeUp, T } from '../components/ui';
import { Account } from '../store';
import { LogoMark } from '../components/LogoMark';

function AppleIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path fill="#000" d="M16.4 12.6c0-2.5 2-3.7 2.1-3.8-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.3.8 1.4 0 2.3-1.2 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.8-1.1-2.8-4.1zM13.9 5.1c.7-.9 1.2-2 1.1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.1.1 2.3-.6 3-1.5z" />
    </Svg>
  );
}
function GoogleIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9c-.3 1.4-1 2.5-2.2 3.3v2.7h3.5c2.1-1.9 3.4-4.7 3.4-8z" />
      <Path fill="#34A853" d="M12 23c3 0 5.4-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8C4 20.6 7.7 23 12 23z" />
      <Path fill="#FBBC05" d="M5.8 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V7H2.2C1.4 8.5 1 10.2 1 12s.4 3.5 1.2 5l3.6-2.8z" />
      <Path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1C17.4 2.2 15 1 12 1 7.7 1 4 3.4 2.2 7l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
    </Svg>
  );
}

function SocialBtn({ label, icon, light, onPress }: { label: string; icon: React.ReactNode; light?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <View style={{ height: 54, borderRadius: 14, backgroundColor: light ? '#fff' : C.card, borderWidth: light ? 0 : 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        {icon}
        <Text style={{ color: light ? '#000' : C.txt, fontFamily: F.bold, fontSize: 16 }}>{label}</Text>
      </View>
    </Pressable>
  );
}

export default function SignIn({ onDone }: { onDone: (a: Account) => void }) {
  const ins = useSafeAreaInsets();
  const [mode, setMode] = useState<'pick' | 'email'>('pick');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  // Apple and Google sign-in need the App Store build (native config + a backend). Until then, email only.
  const soon = (who: string) => Alert.alert(`${who} sign-in is coming`, 'It turns on in the App Store version. Use your email for now.', [{ text: 'Use email', onPress: () => setMode('email') }]);
  const input = { height: 54, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, color: C.txt, paddingHorizontal: 16, fontFamily: F.med, fontSize: 16 } as const;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: ins.top + 40, paddingBottom: ins.bottom + 24, paddingHorizontal: 22 }} keyboardShouldPersistTaps="handled">
        <FadeUp>
          <LogoMark size={52} />
          <Text style={[T.h1, { marginTop: 22 }]}>{mode === 'pick' ? 'Create your account to save your plan' : 'Sign up with email'}</Text>
          <Text style={[T.dim, { fontSize: 15, marginTop: 6 }]}>Your plan, streak and rank stay with you on any phone.</Text>
        </FadeUp>
        <View style={{ flex: 1, minHeight: 30 }} />
        {mode === 'pick' ? (
          <FadeUp delay={150} style={{ gap: 12 }}>
            <SocialBtn light label="Continue with Apple" icon={<AppleIcon />} onPress={() => soon('Apple')} />
            <SocialBtn label="Continue with Google" icon={<GoogleIcon />} onPress={() => soon('Google')} />
            <Btn label="Continue with email" onPress={() => setMode('email')} />
          </FadeUp>
        ) : (
          <FadeUp style={{ gap: 12 }}>
            <TextInput value={name} onChangeText={setName} placeholder="First name" placeholderTextColor={C.faint} style={input} autoCapitalize="words" textContentType="givenName" />
            <TextInput value={email} onChangeText={setEmail} placeholder="you@email.com" placeholderTextColor={C.faint} style={input} autoCapitalize="none" keyboardType="email-address" textContentType="emailAddress" autoCorrect={false} />
            <Btn label="Create account" disabled={!ok} onPress={() => onDone({ name: name.trim(), email: email.trim().toLowerCase(), via: 'email', at: Date.now() })} />
            <Pressable onPress={() => setMode('pick')} hitSlop={8}>
              <Text style={[T.dim, { textAlign: 'center', marginTop: 4 }]}>Other sign-in options</Text>
            </Pressable>
          </FadeUp>
        )}
        <Text style={[T.dim, { textAlign: 'center', fontSize: 12, marginTop: 18 }]}>By continuing you agree to the Terms and Privacy Policy.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
