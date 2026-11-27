import { assets } from './assets.js';

const panelOrigin = 'https://cardsite-private-briefs.flaredcicada128.chatgpt.site';
const apiOrigin = 'https://cardsite-requests-api.flaredcicada128.chatgpt.site';
const encoder = new TextEncoder();
const scopes = new Set(['read-access', 'rotate-access', 'read-inbox', 'update-request']);

const protectedHeaders = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' " + apiOrigin + "; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

function error(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status, headers: { ...protectedHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function ownerTicket(request, env, url) {
  if (!request.headers.get('oai-authenticated-user-id')) return error(401, 'unauthorized');
  if (request.method !== 'POST') return error(405, 'method_not_allowed');
  if (request.headers.get('Origin') !== panelOrigin || url.origin !== panelOrigin) return error(403, 'forbidden');
  const scope = url.searchParams.get('scope');
  if (!scopes.has(scope)) return error(400, 'invalid_scope');
  if (!/^[a-f0-9]{64}$/.test(env.INBOX_SERVICE_TOKEN ?? '')) return error(503, 'not_configured');

  const key = await crypto.subtle.importKey('raw', encoder.encode(env.INBOX_SERVICE_TOKEN), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const payload = btoa(JSON.stringify({ scope, exp: Date.now() + 45_000, nonce: crypto.randomUUID() })).replace(/=+$/, '');
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode('cardsite-owner-v1.' + payload)));
  const mac = Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join('');
  return new Response(JSON.stringify({ ticket: payload + '.' + mac }), {
    headers: { ...protectedHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/ticket') {
      try { return await ownerTicket(request, env, url); }
      catch (e) {
        console.warn('Owner ticket generation failed', e?.name ?? 'Error');
        return error(503, 'unavailable');
      }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return error(405, 'method_not_allowed');
    if (url.pathname === '/archive') return Response.redirect(new URL('/archive/', url).href, 308);
    const asset = Object.hasOwn(assets, url.pathname) && assets[url.pathname];
    if (!asset) return error(404, 'not_found');
    const [type, content] = asset;
    return new Response(request.method === 'HEAD' ? null : content, {
      headers: { ...protectedHeaders, 'Content-Type': type + '; charset=utf-8' },
    });
  },
};
