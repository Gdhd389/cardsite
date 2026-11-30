const siteOrigin = 'https://card-site.deploya.ru';
const panelOrigin = 'https://cardsite-private-briefs.flaredcicada128.chatgpt.site';
const types = ['Сайт с нуля', 'Редизайн', '3D и анимация'];
const stages = ['Новая', 'В работе', 'Закрыта'];
const requestId = /^(\d{13})-([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const recent = new Map();
const loginAttempts = new Map();
const credentialKey = 'admin/credentials';
const sessionLifetime = 20 * 60 * 1000;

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

function cors(request, admin = false, origin = siteOrigin) {
  return request.headers.get('Origin') === origin ? {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': admin ? 'GET, POST, PATCH, DELETE, OPTIONS' : 'POST, OPTIONS',
    'Access-Control-Allow-Headers': admin ? 'Content-Type, Authorization' : 'Content-Type',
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

function permit(recent, ip, now, duration, limit) {
  if (!ip) return true;
  if (recent.size >= 512) {
    for (const [address, counter] of recent) if (now >= counter.until) recent.delete(address);
    if (recent.size >= 512 && !recent.has(ip)) recent.delete(recent.keys().next().value);
  }
  const counter = recent.get(ip);
  if (!counter || now >= counter.until) {
    recent.set(ip, { count: 1, until: now + duration });
    return true;
  }
  counter.count += 1;
  return counter.count <= limit;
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
  if (!permit(recent, request.headers.get('CF-Connecting-IP'), now, 60_000, 8)) {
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

function toHex(bytes) {
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

function randomHex(size) {
  return toHex(crypto.getRandomValues(new Uint8Array(size)));
}

async function digest(text) {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text))));
}

function sameDigest(a, b) {
  if (a.length !== b.length) return false;
  let different = 0;
  for (let i = 0; i < a.length; i += 1) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
}

function bearer(request) {
  return /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization') ?? '')?.[1];
}

function authorized(request, expected) {
  const value = bearer(request);
  return Boolean(value && /^[a-f0-9]{64}$/.test(expected ?? '') && sameDigest(value, expected));
}

async function credentials(env) {
  const object = await env.BUCKET.get(credentialKey);
  return object ? { object, data: await decodeObject(await keyFor(env), object) } : null;
}

async function credentialAdmin(request, env) {
  const current = await credentials(env);
  if (request.method === 'GET') return json({ configured: Boolean(current), login: current?.data.login ?? null });
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const login = 'cardsite-' + randomHex(5);
  const password = 'cs_' + randomHex(24);
  const salt = randomHex(16);
  const auth = { login, salt, passwordHash: await digest(salt + ':' + password), epoch: randomHex(16) };
  const written = await env.BUCKET.put(credentialKey, await seal(await keyFor(env), credentialKey, auth), {
    onlyIf: current ? { etagMatches: current.object.etag } : { etagDoesNotMatch: '*' },
  });
  return written ? json({ login, password }, 201) : json({ error: 'conflict' }, 409);
}

async function login(request, env) {
  const now = Date.now();
  if (!permit(loginAttempts, request.headers.get('CF-Connecting-IP'), now, 600_000, 7)) {
    return json({ error: 'rate_limited' }, 429, { 'Retry-After': '600' });
  }
  let form;
  try { form = await readJson(request, 2048); }
  catch { return json({ error: 'invalid_credentials' }, 401); }
  const user = field(form?.login, 70);
  const password = typeof form?.password === 'string' && form.password.length <= 128 ? form.password : '';
  const configured = (await credentials(env))?.data;
  const hash = await digest((configured?.salt ?? 'missing') + ':' + password);
  if (!configured || !sameDigest(configured.passwordHash, hash) || user !== configured.login) {
    return json({ error: 'invalid_credentials' }, 401);
  }
  const token = randomHex(32);
  const record = { expires: now + sessionLifetime, epoch: configured.epoch };
  await env.BUCKET.put('sessions/' + await digest(token), JSON.stringify(record));
  return json({ token, expires: record.expires });
}

async function findSession(request, env) {
  const token = bearer(request);
  if (!token) return null;
  const key = 'sessions/' + await digest(token);
  const object = await env.BUCKET.get(key);
  if (!object) return null;
  const session = JSON.parse(decoder.decode(await object.arrayBuffer()));
  const configured = (await credentials(env))?.data;
  if (!configured || session.epoch !== configured.epoch || Date.now() >= session.expires) {
    await env.BUCKET.delete(key);
    return null;
  }
  return key;
}

async function adminRoute(request, env, url) {
  if (url.pathname === '/admin/login') {
    return request.method === 'POST' ? login(request, env) : json({ error: 'method_not_allowed' }, 405);
  }
  const session = await findSession(request, env);
  if (!session) return json({ error: 'unauthorized' }, 401);
  if (url.pathname === '/admin/requests') return inbox(request, env, url);
  if (url.pathname === '/admin/session' && request.method === 'DELETE') {
    await env.BUCKET.delete(session);
    return json({ ended: true });
  }
  return json({ error: 'method_not_allowed' }, 405);
}

const ownerScopes = {
  '/owner/access': { GET: 'read-access', POST: 'rotate-access' },
  '/owner/requests': { GET: 'read-inbox', PATCH: 'update-request' },
};

async function readOwnerTicket(request, env, scope) {
  const ticket = /^Bearer ([a-zA-Z0-9+/]{20,220})\.([a-f0-9]{64})$/.exec(request.headers.get('Authorization') ?? '');
  if (!ticket || !/^[a-f0-9]{64}$/.test(env.INBOX_SERVICE_TOKEN ?? '')) return null;
  const [, payload, hex] = ticket;
  const signature = Uint8Array.from(hex.match(/../g), value => parseInt(value, 16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(env.INBOX_SERVICE_TOKEN), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('HMAC', key, signature, encoder.encode('cardsite-owner-v1.' + payload)))) return null;
  const ticketData = JSON.parse(atob(payload));
  const now = Date.now();
  if (ticketData.scope !== scope || !Number.isSafeInteger(ticketData.exp) || ticketData.exp <= now
    || ticketData.exp > now + 60_000 || !/^[0-9a-f-]{36}$/.test(ticketData.nonce)) return null;
  return ticketData;
}

async function ownerRoute(request, env, url) {
  const scope = ownerScopes[url.pathname][request.method];
  if (!scope || typeof scope !== 'string') return json({ error: 'method_not_allowed' }, 405);
  const ticket = await readOwnerTicket(request, env, scope);
  if (!ticket) return json({ error: 'unauthorized' }, 401);
  if (request.method !== 'GET') {
    // Consume mutation tickets atomically before performing the operation.
    const claim = await env.BUCKET.put('owner-tickets/' + ticket.nonce, '', { onlyIf: { etagDoesNotMatch: '*' } });
    if (!claim) return json({ error: 'conflict' }, 409);
  }
  return url.pathname === '/owner/access' ? credentialAdmin(request, env) : inbox(request, env, url);
}

async function inbox(request, env, url) {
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
    if (url.pathname === '/internal/requests' || url.pathname === '/internal/admin-credentials') {
      try {
        if (!authorized(request, env.INBOX_SERVICE_TOKEN)) return json({ error: 'unauthorized' }, 401);
        if (url.pathname === '/internal/admin-credentials') return await credentialAdmin(request, env);
        return await inbox(request, env, url);
      } catch { return json({ error: 'unavailable' }, 503); }
    }
    const owner = Object.hasOwn(ownerScopes, url.pathname);
    if (owner || ['/admin/login', '/admin/requests', '/admin/session'].includes(url.pathname)) {
      const headers = cors(request, true, owner ? panelOrigin : siteOrigin);
      if (!headers) return json({ error: 'forbidden' }, 403);
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
      try {
        const response = await (owner ? ownerRoute(request, env, url) : adminRoute(request, env, url));
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
        return response;
      } catch (e) {
        console.warn('Inbox API request failed', url.pathname, e?.name ?? 'Error');
        return json({ error: 'unavailable' }, 503, headers);
      }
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
