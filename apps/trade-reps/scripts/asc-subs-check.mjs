// Read-only: prints the app's subscription groups/subscriptions and their App Store Connect state,
// plus agreements-relevant hints. Needs EXPO_ASC_API_KEY_PATH, EXPO_ASC_KEY_ID, EXPO_ASC_ISSUER_ID, ASC_APP_ID.
import crypto from 'node:crypto';
import fs from 'node:fs';

const key = fs.readFileSync(process.env.EXPO_ASC_API_KEY_PATH, 'utf8');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = b64({ alg: 'ES256', kid: process.env.EXPO_ASC_KEY_ID, typ: 'JWT' });
const body = b64({ iss: process.env.EXPO_ASC_ISSUER_ID, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const jwt = `${head}.${body}.${sig}`;
const get = async (path) => { const r = await fetch('https://api.appstoreconnect.apple.com' + path, { headers: { Authorization: `Bearer ${jwt}` } }); const t = await r.text(); return { status: r.status, json: t ? JSON.parse(t) : null }; };

const app = process.env.ASC_APP_ID;
const g = await get(`/v1/apps/${app}/subscriptionGroups?include=subscriptions&limit=10`);
if (g.status !== 200) { console.log('SUBS groups error', g.status, JSON.stringify(g.json).slice(0, 400)); process.exit(0); }
for (const grp of g.json.data) console.log('SUBS group', grp.id, grp.attributes.referenceName);
for (const s of (g.json.included || []).filter((x) => x.type === 'subscriptions')) {
  const a = s.attributes;
  console.log('SUBS sub', a.productId, 'state=' + a.state, 'period=' + a.subscriptionPeriod, 'name=' + a.name);
  const loc = await get(`/v1/subscriptions/${s.id}/subscriptionLocalizations`);
  console.log('SUBS   localizations', (loc.json?.data || []).map((l) => `${l.attributes.locale}:${l.attributes.state}`).join(', ') || 'NONE');
  const pr = await get(`/v1/subscriptions/${s.id}/prices?limit=200&include=territory`);
  console.log('SUBS   prices', pr.status, (pr.json?.data || []).length, 'total', pr.json?.meta?.paging?.total ?? '?');
  const av = await get(`/v1/subscriptions/${s.id}/subscriptionAvailability?include=availableTerritories`);
  console.log('SUBS   availability', av.status, av.json?.data ? 'newTerritories=' + av.json.data.attributes?.availableInNewTerritories + ' territories=' + (av.json.data.relationships?.availableTerritories?.meta?.paging?.total ?? (av.json.included || []).length) : 'NONE ' + JSON.stringify(av.json?.errors?.[0]?.detail || ''));
  console.log('SUBS   attrs', JSON.stringify(a));
  const shot = await get(`/v1/subscriptions/${s.id}/appStoreReviewScreenshot`);
  console.log('SUBS   review screenshot', shot.status, shot.json?.data ? shot.json.data.attributes?.assetDeliveryState?.state : 'NONE');
  const ofr = await get(`/v1/subscriptions/${s.id}/introductoryOffers?limit=200&include=territory`);
  const offers = ofr.json?.data || [];
  const terr = offers.map((o) => o.relationships?.territory?.data?.id).filter(Boolean);
  console.log('SUBS   intro offers', offers.length, offers[0] ? offers[0].attributes.offerMode + '/' + offers[0].attributes.duration + ' start=' + offers[0].attributes.startDate + ' end=' + offers[0].attributes.endDate : 'none', 'USA=' + terr.includes('USA'));
}
for (const grp of g.json.data) {
  const gl = await get(`/v1/subscriptionGroups/${grp.id}/subscriptionGroupLocalizations`);
  console.log('SUBS group localizations', (gl.json?.data || []).map((l) => `${l.attributes.locale}:${l.attributes.state}`).join(', ') || 'NONE');
}

// Review status (read-only): app versions, review submissions + their items.
const vers = await get(`/v1/apps/${app}/appStoreVersions?limit=5&include=build`);
for (const v of vers.json?.data || []) {
  const a = v.attributes;
  const b = (vers.json.included || []).find((x) => x.type === 'builds' && x.id === v.relationships?.build?.data?.id);
  console.log('REVIEW version', a.versionString, a.platform, 'appStoreState=' + a.appStoreState, 'appVersionState=' + a.appVersionState, 'created=' + a.createdDate, 'build=' + (b ? b.attributes.version : 'none'));
}
if (vers.status !== 200) console.log('REVIEW versions error', vers.status, JSON.stringify(vers.json).slice(0, 300));
const subsR = await get(`/v1/reviewSubmissions?filter[app]=${app}&limit=10`);
if (subsR.status !== 200) console.log('REVIEW submissions error', subsR.status, JSON.stringify(subsR.json).slice(0, 300));
for (const r of subsR.json?.data || []) {
  const a = r.attributes;
  console.log('REVIEW submission', r.id, 'state=' + a.state, 'submitted=' + a.submittedDate, 'platform=' + a.platform);
  const it = await get(`/v1/reviewSubmissions/${r.id}/items?limit=20`);
  for (const i of it.json?.data || []) console.log('REVIEW   item', i.id, 'state=' + i.attributes.state, 'rel=' + Object.keys(i.relationships || {}).filter((k) => i.relationships[k]?.data).join(','));
}
