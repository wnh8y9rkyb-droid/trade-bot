// Turns on Sign in with Apple for com.tradereps.app through the App Store Connect API,
// When it has to turn it on, it also deletes the old App Store provisioning profiles, which no longer match.
// EAS then needs one interactive run to make a new profile (done for build 7 on 2026-12-16).
// Needs EXPO_ASC_API_KEY_PATH, EXPO_ASC_KEY_ID, EXPO_ASC_ISSUER_ID. Safe to run again.
import crypto from 'node:crypto';
import fs from 'node:fs';

const BUNDLE = 'com.tradereps.app';
const key = fs.readFileSync(process.env.EXPO_ASC_API_KEY_PATH, 'utf8');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = b64({ alg: 'ES256', kid: process.env.EXPO_ASC_KEY_ID, typ: 'JWT' });
const body = b64({ iss: process.env.EXPO_ASC_ISSUER_ID, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const jwt = `${head}.${body}.${sig}`;

async function api(method, path, data) {
  const r = await fetch('https://api.appstoreconnect.apple.com/v1' + path, {
    method,
    headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  });
  const text = await r.text();
  return { status: r.status, json: text ? JSON.parse(text) : null };
}

const b = await api('GET', `/bundleIds?filter[identifier]=${BUNDLE}&include=bundleIdCapabilities,profiles&limit=5`);
const bundle = (b.json.data || []).find((x) => x.attributes.identifier === BUNDLE);
if (!bundle) throw new Error('bundle id not found: ' + JSON.stringify(b.json).slice(0, 300));
const included = b.json.included || [];
const caps = included.filter((x) => x.type === 'bundleIdCapabilities').map((x) => x.attributes.capabilityType);
console.log('capabilities before:', caps.join(', ') || '(none)');

if (!caps.includes('APPLE_ID_AUTH')) {
  const r = await api('POST', '/bundleIdCapabilities', {
    data: {
      type: 'bundleIdCapabilities',
      attributes: {
        capabilityType: 'APPLE_ID_AUTH',
        settings: [{ key: 'APPLE_ID_AUTH_APP_CONSENT', options: [{ key: 'PRIMARY_APP_CONSENT' }] }],
      },
      relationships: { bundleId: { data: { type: 'bundleIds', id: bundle.id } } },
    },
  });
  console.log('enable Sign in with Apple:', r.status, r.status >= 300 ? JSON.stringify(r.json).slice(0, 500) : 'OK');
  if (r.status >= 300) process.exit(1);
  for (const p of included.filter((x) => x.type === 'profiles')) {
    const a = p.attributes;
    if (a.profileType !== 'IOS_APP_STORE') continue;
    const d = await api('DELETE', `/profiles/${p.id}`);
    console.log('deleted old profile', a.name, a.profileState, d.status);
  }
} else {
  console.log('Sign in with Apple already on');
}
