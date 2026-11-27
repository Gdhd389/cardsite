const siteOrigin = 'https://gdhd389.github.io';
const types = ['Сайт с нуля', 'Редизайн', '3D и анимация'];
const stages = ['Новая', 'В работе', 'Закрыта'];
const requestId = /^(\d{13})-([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const recent = new Map();

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

function cors(request) {
  return request.headers.get('Origin') === siteOrigin ? {
    'Access-Control-Allow-Origin': siteOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  } : null;
}

async function readJson(request, maxBytes) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json' || !request.body) {
    throw new Error('Invalid request body');
  }
  const reader = request.body.getReader();
  const buffer = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) {
        await reader.cancel();
        throw new Error('Body too large');
      }
      buffer.set(value, size);
      size += value.length;
    }
    return JSON.parse(decoder.decode(buffer.subarray(0, size)));
  } finally {
    reader.releaseLock();
  }
}

function storageKey(id) {
  const match = typeof id === 'string' && requestId.exec(id);
  return match ? 'requests/' + String(9999999999999 - Number(match[1])).padStart(13, '0') + '-' + match[2] : null;
}

function permit(ip, now) {
  if (!ip) return true;
  if (recent.size >= 512) {
    for (const [address, counter] of recent) if (now >= counter.until) recent.delete(address);
    if (recent.size >= 512 && !recent.has(ip)) recent.delete(recent.keys().next().value);
  }
  const counter = recent.get(ip);
  if (!counter || now >= counter.until) {
    recent.set(ip, { count: 1, until: now + 60_000 });
    return true;
  }
  counter.count += 1;
  return counter.count <= 8;
}

async function keyFor(env) {
  if (!/^[0-9a-f]{64}$/.test(env.INBOX_DATA_KEY ?? '')) throw new Error('Missing encryption key');
  return crypto.subtle.importKey('raw', Uint8Array.from(env.INBOX_DATA_KEY.match(/../g), value => parseInt(value, 16)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function seal(key, name, entry) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(name) }, key, encoder.encode(JSON.stringify(entry))
  ));
  const envelope = new Uint8Array(iv.length + cipher.length);
  envelope.set(iv);
  envelope.set(cipher, iv.length);
  return envelope;
}

async function decodeObject(key, object) {
  const envelope = new Uint8Array(await object.arrayBuffer());
  const clear = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv: envelope.subarray(0, 12), additionalData: encoder.encode(object.key),
  }, key, envelope.subarray(12));
  return JSON.parse(decoder.decode(clear));
}

function field(value, limit, minimum = 1) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length >= minimum && text.length <= limit ? text : null;
}

async function receive(request, env, headers) {
  let body;
  try { body = await readJson(request, 12_000); }
  catch { return json({ error: 'invalid_input' }, 400, headers); }

  const key = storageKey(body?.id);
  const name = field(body?.name, 100);
  const contact = field(body?.contact, 130, 3);
  const task = field(body?.task, 1800);
  const now = Date.now();
  if (!key || Math.abs(now - Number(body.id.slice(0, 13))) > 86_400_000
    || !types.includes(body?.service) || !name || !contact || !task || body.agree !== true) {
    return json({ error: 'invalid_input' }, 400, headers);
  }
  if (!permit(request.headers.get('CF-Connecting-IP'), now)) {
    return json({ error: 'rate_limited' }, 429, { ...headers, 'Retry-After': '60' });
  }
  if (typeof body.website === 'string' && body.website.length) {
    return json({ error: 'invalid_input' }, 400, headers);
  }

  const record = { id: body.id, received: now, name, contact, task, service: body.service, stage: stages[0] };
  const encrypted = await seal(await keyFor(env), key, record);
  await env.BUCKET.put(key, encrypted, { onlyIf: { etagDoesNotMatch: '*' } });
  return json({ accepted: true }, 201, headers);
}

async function authorized(request, expected) {
  const value = request.headers.get('Authorization');
  if (!/^[a-f0-9]{64}$/.test(expected ?? '') || !/^Bearer [a-f0-9]{64}$/.test(value ?? '')) return false;
  const pair = await Promise.all([value.slice(7), expected].map(item => crypto.subtle.digest('SHA-256', encoder.encode(item))));
  const first = new Uint8Array(pair[0]);
  const second = new Uint8Array(pair[1]);
  let different = 0;
  for (let i = 0; i < first.length; i += 1) different |= first[i] ^ second[i];
  return different === 0;
}

async function inbox(request, env, url) {
  if (!(await authorized(request, env.INBOX_SERVICE_TOKEN))) return json({ error: 'unauthorized' }, 401);
  if (request.method === 'GET') {
    const cursor = url.searchParams.get('cursor');
    if (cursor && cursor.length > 1500) return json({ error: 'invalid_cursor' }, 400);
    const result = await env.BUCKET.list({ prefix: 'requests/', limit: 25, ...(cursor ? { cursor } : {}) });
    const key = await keyFor(env);
    const records = await Promise.all(result.objects.map(async item => {
      const object = await env.BUCKET.get(item.key);
      return object ? decodeObject(key, object) : null;
    }));
    return json({ requests: records.filter(Boolean), nextCursor: result.truncated ? result.cursor : null });
  }
  if (request.method === 'PATCH') {
    let body;
    try { body = await readJson(request, 2048); }
    catch { return json({ error: 'invalid_input' }, 400); }
    const name = storageKey(body?.id);
    if (!name || !stages.includes(body?.stage)) return json({ error: 'invalid_input' }, 400);
    const object = await env.BUCKET.get(name);
    if (!object) return json({ error: 'not_found' }, 404);
    const key = await keyFor(env);
    const entry = await decodeObject(key, object);
    const changed = await env.BUCKET.put(name, await seal(key, name, { ...entry, stage: body.stage }), {
      onlyIf: { etagMatches: object.etag },
    });
    return changed ? json({ updated: true }) : json({ error: 'conflict' }, 409);
  }
  return json({ error: 'method_not_allowed' }, 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health' && request.method === 'GET') {
      const ready = Boolean(env.BUCKET && env.INBOX_DATA_KEY && env.INBOX_SERVICE_TOKEN);
      return json({ ready }, ready ? 200 : 503);
    }
    if (url.pathname === '/internal/requests') {
      try { return await inbox(request, env, url); }
      catch { return json({ error: 'unavailable' }, 503); }
    }
    if (url.pathname !== '/requests') return json({ error: 'not_found' }, 404);
    const headers = cors(request);
    if (!headers) return json({ error: 'forbidden' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, headers);
    try { return await receive(request, env, headers); }
    catch { return json({ error: 'unavailable' }, 503, headers); }
  },
};
