const API_ORIGIN = 'https://cardsite-requests-api.flaredcicada128.chatgpt.site';
const BRIDGE_URL = 'https://gdhd389.github.io/cardsite/api-bridge.html';
const BRIDGE_ORIGIN = 'https://gdhd389.github.io';
const CHANNEL = 'cardsite-api-v1';

let bridgeFrame;
let bridgeReady;
const pending = new Map();

function ensureBridge() {
  if (bridgeReady) return bridgeReady;

  bridgeReady = new Promise((resolve, reject) => {
    bridgeFrame = document.createElement('iframe');
    bridgeFrame.src = BRIDGE_URL;
    bridgeFrame.hidden = true;
    bridgeFrame.tabIndex = -1;
    bridgeFrame.setAttribute('aria-hidden', 'true');

    const timer = setTimeout(() => reject(new Error('Bridge unavailable')), 12000);

    function onMessage(event) {
      if (event.origin !== BRIDGE_ORIGIN || event.source !== bridgeFrame.contentWindow) return;
      const msg = event.data;
      if (!msg || msg.channel !== CHANNEL) return;

      if (msg.ready) {
        clearTimeout(timer);
        resolve(bridgeFrame.contentWindow);
        return;
      }

      if (typeof msg.id !== 'string') return;
      const item = pending.get(msg.id);
      if (!item) return;

      pending.delete(msg.id);
      clearTimeout(item.timer);

      if (!msg.ok) {
        item.reject(new Error('Bridge request failed'));
        return;
      }

      item.resolve(new Response(msg.body, {
        status: msg.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      }));
    }

    addEventListener('message', onMessage);
    bridgeFrame.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new Error('Bridge unavailable'));
    }, { once: true });

    document.documentElement.append(bridgeFrame);
  });

  return bridgeReady;
}

async function bridgeFetch(path, options = {}) {
  const target = await ensureBridge();
  const id = crypto.randomUUID();
  const sourceHeaders = new Headers(options.headers || {});
  const headers = {};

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
      body: options.body
    }, BRIDGE_ORIGIN);
  });
}

export async function apiFetch(path, options = {}) {
  try {
    return await fetch(API_ORIGIN + path, options);
  } catch {
    return bridgeFetch(path, options);
  }
}
