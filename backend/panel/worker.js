import { assets } from './assets.js';

const protectedHeaders = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

function error(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status, headers: { ...protectedHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function requests(request, env, url) {
  const access = url.pathname === '/api/access';
  const target = new URL(access ? '/internal/admin-credentials' : '/internal/requests', env.INBOX_API_ORIGIN);
  const cursor = url.searchParams.get('cursor');
  if (cursor) {
    if (cursor.length > 1500) return error(400, 'invalid_cursor');
    target.searchParams.set('cursor', cursor);
  }
  const headers = { Authorization: 'Bearer ' + env.INBOX_SERVICE_TOKEN };
  let body;
  if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) return error(403, 'forbidden');
  if (request.method === 'PATCH' && !access) {
    if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') return error(400, 'invalid_input');
    headers['Content-Type'] = 'application/json';
    if (!request.body) return error(400, 'invalid_input');
    body = request.body;
  } else if (request.method !== 'GET' && !(access && request.method === 'POST')) return error(405, 'method_not_allowed');
  const upstream = await fetch(target, { method: request.method, headers, body, redirect: 'error' });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { ...protectedHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/requests' || url.pathname === '/api/access') {
      if (!request.headers.get('oai-authenticated-user-id')) return error(401, 'unauthorized');
      try { return await requests(request, env, url); }
      catch { return error(503, 'unavailable'); }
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
