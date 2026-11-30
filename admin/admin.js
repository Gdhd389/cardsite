import { mountInbox } from './inbox.js?v=2';

const $ = id => document.getElementById(id);
const form = $('login-form');
const submit = $('login-submit');
const status = $('login-status');
const login = $('login');
const password = $('password');
const logout = $('logout');

let token;
let expires = 0;
let timer;
let authentication = 0;

const inbox = mountInbox(async (path, options) => {
  const session = token;
  if (!session) throw new Error('No active session');
  const response = await fetch('https://cardsite-requests-api.flaredcicada128.chatgpt.site/admin' + path, {
    ...options,
    credentials: 'omit',
    headers: { ...options?.headers, Authorization: 'Bearer ' + session },
  });
  if (response.status === 401 && token === session) clearSession('Сессия завершена. Войдите снова.');
  return response;
});

function clearSession(message = '', focus = true) {
  authentication += 1;
  token = undefined;
  expires = 0;
  clearTimeout(timer);
  inbox.clear();
  $('gate').hidden = false;
  $('dashboard').hidden = true;
  logout.hidden = true;
  form.reset();
  submit.disabled = window.top !== window.self;
  status.textContent = message;
  if (focus) login.focus();
}

function closeSession(message, focus = true) {
  const active = token;
  clearSession(message, focus);
  if (active) void fetch('https://cardsite-requests-api.flaredcicada128.chatgpt.site/admin/session', {
    method: 'DELETE',
    credentials: 'omit',
    headers: { Authorization: 'Bearer ' + active },
    keepalive: true,
  }).catch(() => {});
}

if (window.top !== window.self) {
  status.textContent = 'Откройте админку в отдельной вкладке.';
} else {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const attempt = ++authentication;
    submit.disabled = true;
    status.textContent = 'Проверяем данные…';
    const body = JSON.stringify({ login: login.value.trim(), password: password.value });
    password.value = '';
    try {
      const response = await fetch('https://cardsite-requests-api.flaredcicada128.chatgpt.site/admin/login', {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(12000),
      });
      if (authentication !== attempt) return;
      if (response.status === 401) {
        status.textContent = 'Логин или пароль не подошли.';
        password.focus();
        return;
      }
      if (response.status === 429) {
        status.textContent = 'Слишком много попыток. Повторите через несколько минут.';
        return;
      }
      if (!response.ok) throw new Error('Login unavailable');
      const session = await response.json();
      if (!/^[a-f0-9]{64}$/.test(session.token) || !Number.isFinite(session.expires)) throw new Error('Invalid session');
      if (authentication !== attempt) return;
      token = session.token;
      expires = session.expires;
      timer = setTimeout(() => closeSession('Сессия завершена. Войдите снова.'), Math.max(0, expires - Date.now()));
      $('gate').hidden = true;
      $('dashboard').hidden = false;
      logout.hidden = false;
      $('dashboard-title').focus();
      void inbox.load();
    } catch {
      if (authentication === attempt) status.textContent = 'Не удалось войти. Проверьте интернет и повторите.';
    } finally {
      if (authentication === attempt) submit.disabled = false;
    }
  });
  submit.disabled = false;
  logout.addEventListener('click', () => closeSession('Вы вышли из админки.'));
  addEventListener('pagehide', () => closeSession('', false));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && token && Date.now() >= expires) closeSession('Сессия завершена. Войдите снова.');
  });
}
