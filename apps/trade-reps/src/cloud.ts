// Online accounts (Supabase). Off until extra.supabaseUrl + extra.supabaseAnonKey are set in app.json,
// so the app keeps working fully offline / as a guest without them.
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const extra = (Constants.expoConfig?.extra ?? {}) as { supabaseUrl?: string; supabaseAnonKey?: string };
export const CLOUD_ON = !!(extra.supabaseUrl && extra.supabaseAnonKey);

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient | null {
  if (!CLOUD_ON) return null;
  if (!client) {
    client = createClient(extra.supabaseUrl!, extra.supabaseAnonKey!, {
      auth: { storage: AsyncStorage as any, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    });
  }
  return client;
}

export type CloudUser = { id: string; email: string; name: string; via: 'apple' | 'email' };

async function appleAvailable() {
  if (Platform.OS !== 'ios') return false;
  try {
    const A = await import('expo-apple-authentication');
    return await A.isAvailableAsync();
  } catch { return false; }
}
export { appleAvailable };

/** Native Sign in with Apple → Supabase session. Returns null if the user cancelled. */
export async function signInApple(): Promise<CloudUser | null> {
  const c = sb();
  if (!c) throw new Error('Online accounts are not set up yet.');
  const A = await import('expo-apple-authentication');
  let cred;
  try {
    cred = await A.signInAsync({ requestedScopes: [A.AppleAuthenticationScope.FULL_NAME, A.AppleAuthenticationScope.EMAIL] });
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
  if (!cred.identityToken) throw new Error('Apple did not return a sign-in token. Try again.');
  const { data, error } = await c.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken });
  if (error) throw error;
  // Apple only sends the name on the very first sign-in, so save it to the user's metadata.
  const name = cred.fullName?.givenName ?? '';
  if (name) await c.auth.updateUser({ data: { name } }).catch(() => {});
  const u = data.user!;
  return { id: u.id, email: u.email ?? cred.email ?? '', name: name || (u.user_metadata?.name ?? ''), via: 'apple' };
}

/** Email step 1: sends a 6-digit code. */
export async function sendEmailCode(email: string, name: string) {
  const c = sb();
  if (!c) throw new Error('Online accounts are not set up yet.');
  const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: true, data: name ? { name } : undefined } });
  if (error) throw error;
}

/** Email step 2: checks the code. */
export async function verifyEmailCode(email: string, code: string): Promise<CloudUser> {
  const c = sb();
  if (!c) throw new Error('Online accounts are not set up yet.');
  const { data, error } = await c.auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
  const u = data.user!;
  return { id: u.id, email: u.email ?? email, name: u.user_metadata?.name ?? '', via: 'email' };
}

export async function currentUserId(): Promise<string | null> {
  const c = sb();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data.session?.user.id ?? null;
}

/** Progress saved online, or null if none yet. */
export async function pullState(): Promise<{ state: any; updated_at: string } | null> {
  const c = sb();
  const uid = await currentUserId();
  if (!c || !uid) return null;
  const { data, error } = await c.from('progress').select('state, updated_at').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  return data ?? null;
}

export async function pushState(state: any) {
  const c = sb();
  const uid = await currentUserId();
  if (!c || !uid) return;
  await c.from('progress').upsert({ user_id: uid, state, updated_at: new Date().toISOString() });
}

/** Erases the online account and its progress (Apple requires in-app deletion), then signs out. */
export async function deleteCloudAccount() {
  const c = sb();
  if (!c || !(await currentUserId())) return;
  const { error } = await c.rpc('delete_my_account');
  if (error) throw error;
  await c.auth.signOut().catch(() => {});
}

export async function signOutCloud() {
  await sb()?.auth.signOut().catch(() => {});
}
