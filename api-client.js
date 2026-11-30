const BRIDGE_URL = 'https://gdhd389.github.io/cardsite/api-bridge.html';
const BRIDGE_ORIGIN = 'https://gdhd389.github.io';
const CHANNEL = 'cardsite-api-v1';
let frame;
let ready;
const pending = new Map();

function ensureBridge() {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    frame = document.createElement('iframe');
    frame.src = BRIDGE_URL;
    frame.hidden = true;
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    const timeout = setTimeout(() => reject(new Error('Bridge unavailable')), 12000);
    function onMessage(event) {
      if (event.origin !== BRIDGE_ORIGIN || event.source !== frame.contentWindow) return;
      const msg = event.data;
      if (!msg || msg.channel !== CHANNEL) return;
      if (msg.ready) {
        clearTimeout(timeout);
        resolve(frame.contentWindow);
        return;
      }
      if (typeof msg.id !== 'string') return;
      const item = pending.get(msg.id);
      if (!item) return;
      pending.delete(msg.id);
      clearTimeout(item.timer);
      if (!msg.ok) item.reject(new Error('Bridge request failed'));
      else item.resolve(new Response(msg.text, {
        status: msg.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }));
    }
    addEventListener('message', onMessage);
    frame.addEventListener('error', () => {
      clearTimeout(timeout);
      reject(new Error('Bridge unavailable'));
    }, { once: true });
    document.documentElement.append(frame);
  });
  return ready;
}

export async function apiFetch(path, options = {}) {
  if (location.origin === BRIDGE_ORIGIN) {
    return fetch('https://cardsite-requests-api.flaredcicada128.chatgpt.site' + path, options);
  }
  const target = await ensureBridge();
  const id = crypto.randomUUID();
  const headers = {};
  const sourceHeaders = new Headers(options.headers || {});
  for (const name of ['Content-Type', 'Authorization']) {
    const value = sourceHeaders.get(name);
    if (value) headers[name] = value;
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Bridge timeout'));
    }, 12000);
    pending.set(id, { resolve, reject, timer });
    target.postMessage({
      channel: CHANNEL,
      id,
      path,
      method: options.method || 'GET',
      headers,
      body: options.body,
    }, BRIDGE_ORIGIN);
  });
}
