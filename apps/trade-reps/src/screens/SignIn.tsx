import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from '../theme';
import { Btn, FadeUp, T } from '../components/ui';
import { Account } from '../store';
import { LogoMark } from '../components/LogoMark';

export default function SignIn({ onDone }: { onDone: (a: Account) => void }) {
  const ins = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  // Email only for v1. Apple/Google sign-in come with online accounts. Signing up is optional.
  const input = { height: 54, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, color: C.txt, paddingHorizontal: 16, fontFamily: F.med, fontSize: 16 } as const;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: ins.top + 40, paddingBottom: ins.bottom + 24, paddingHorizontal: 22 }} keyboardShouldPersistTaps="handled">
        <FadeUp>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <LogoMark size={52} />
            <Pressable onPress={() => onDone({ name: '', email: '', via: 'guest', at: Date.now() })} hitSlop={12}>
              <Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 15 }}>Skip</Text>
            </Pressable>
          </View>
          <Text style={[T.h1, { marginTop: 22 }]}>Save your plan</Text>
          <Text style={[T.dim, { fontSize: 15, marginTop: 6 }]}>Add your name and email so your plan feels like yours. Optional, and it stays on this phone.</Text>
        </FadeUp>
        <View style={{ flex: 1, minHeight: 30 }} />
        <FadeUp delay={120} style={{ gap: 12 }}>
          <TextInput value={name} onChangeText={setName} placeholder="First name" placeholderTextColor={C.faint} style={input} autoCapitalize="words" textContentType="givenName" />
          <TextInput value={email} onChangeText={setEmail} placeholder="you@email.com" placeholderTextColor={C.faint} style={input} autoCapitalize="none" keyboardType="email-address" textContentType="emailAddress" autoCorrect={false} />
          <Btn label="Continue" disabled={!ok} onPress={() => onDone({ name: name.trim(), email: email.trim().toLowerCase(), via: 'email', at: Date.now() })} />
          <Pressable onPress={() => onDone({ name: name.trim(), email: '', via: 'guest', at: Date.now() })} hitSlop={8}>
            <Text style={[T.dim, { textAlign: 'center', marginTop: 4 }]}>Skip for now</Text>
          </Pressable>
        </FadeUp>
        <Text style={[T.dim, { textAlign: 'center', fontSize: 12, marginTop: 18 }]}>By continuing you agree to the Terms and Privacy Policy.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
