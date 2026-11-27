import { mountInbox } from './inbox.js';

const $ = id => document.getElementById(id);
const origin = 'https://cardsite-requests-api.flaredcicada128.chatgpt.site';

async function ownerFetch(path, scope, options = {}) {
  const access = await fetch('/api/ticket?scope=' + encodeURIComponent(scope), {
    method: 'POST', cache: 'no-store',
  });
  if (!access.ok) throw new Error('Owner authorization unavailable');
  const { ticket } = await access.json();
  return fetch(origin + '/owner' + path, {
    ...options,
    credentials: 'omit',
    headers: { ...options.headers, Authorization: 'Bearer ' + ticket },
  });
}

const inbox = mountInbox((path, options) => ownerFetch(
  path, options?.method === 'PATCH' ? 'update-request' : 'read-inbox', options
));
void inbox.load();

const generate = $('generate-access');
const accessStatus = $('access-status');
const newAccess = $('new-access');
let configured = false;

function hideAccess() {
  $('new-login').value = '';
  $('new-password').value = '';
  newAccess.hidden = true;
}

async function checkAccess() {
  try {
    const result = await ownerFetch('/access', 'read-access', { cache: 'no-store' });
    if (!result.ok) throw new Error('Access status unavailable');
    const data = await result.json();
    configured = data.configured;
    generate.textContent = configured ? 'Сгенерировать новые данные' : 'Сгенерировать логин и пароль';
    accessStatus.textContent = configured ? 'Текущий логин: ' + data.login : '';
    generate.disabled = false;
  } catch {
    accessStatus.textContent = 'Не удалось связаться с сервером. Нажмите «Обновить», чтобы повторить.';
  }
}

generate.addEventListener('click', async () => {
  if (configured && !window.confirm('Создать новые данные? Текущий пароль и открытые сессии перестанут действовать.')) return;
  generate.disabled = true;
  hideAccess();
  try {
    const response = await ownerFetch('/access', 'rotate-access', { method: 'POST', cache: 'no-store' });
    if (!response.ok) throw new Error('Cannot generate credentials');
    const pair = await response.json();
    $('new-login').value = pair.login;
    $('new-password').value = pair.password;
    newAccess.hidden = false;
    accessStatus.textContent = 'Новые данные готовы.';
    configured = true;
    generate.textContent = 'Сгенерировать новые данные';
    $('new-login').focus();
  } catch {
    accessStatus.textContent = 'Не удалось получить данные. Обновите страницу перед повтором.';
  } finally {
    generate.disabled = false;
  }
});
$('hide-access').addEventListener('click', hideAccess);
addEventListener('pagehide', hideAccess);
$('refresh').addEventListener('click', () => { if (generate.disabled) void checkAccess(); });
void checkAccess();
