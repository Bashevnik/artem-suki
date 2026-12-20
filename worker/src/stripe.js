// Stripe без SDK: нужны один запрос и проверка подписи.
const enc = new TextEncoder();

function flatten(o, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(o)) {
    if (v === null || v === undefined || v === '') continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') flatten(v, key, out); else out.append(key, String(v));
  }
  return out;
}

export async function createSession(env, params, idempotencyKey) {
  const r = await fetch((env.STRIPE_API || 'https://api.stripe.com') + '/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': idempotencyKey },
    body: flatten(params),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(`Stripe ${r.status} ${j.error?.type || ''} ${j.error?.code || ''} ${j.error?.param || ''}`);
  return j;
}

// Подпись webhook: HMAC-SHA256 от «время.тело». Сравнение через crypto.subtle.verify — постоянное по времени.
export async function verifySignature(raw, header, secret, now = Date.now() / 1000, tolerance = 300) {
  if (!header || !secret) return false;
  let t = null; const sigs = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('='), k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === 't') t = v;
    if (k === 'v1' && /^[0-9a-f]{64}$/.test(v)) sigs.push(v);
  }
  if (!/^\d+$/.test(t || '') || Math.abs(now - Number(t)) > tolerance) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const data = enc.encode(`${t}.${raw}`);
  for (const s of sigs) {
    if (await crypto.subtle.verify('HMAC', key, Uint8Array.from(s.match(/../g), h => parseInt(h, 16)), data)) return true;
  }
  return false;
}
