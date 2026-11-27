import { mountInbox } from './inbox.js';

const $ = id => document.getElementById(id);
const inbox = mountInbox((path, options) => fetch('/api' + path, options));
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
    const result = await fetch('/api/access', { cache: 'no-store' });
    if (!result.ok) throw new Error('Access status unavailable');
    const data = await result.json();
    configured = data.configured;
    generate.textContent = configured ? 'Сгенерировать новые данные' : 'Сгенерировать логин и пароль';
    accessStatus.textContent = configured ? 'Текущий логин: ' + data.login : '';
    generate.disabled = false;
  } catch {
    accessStatus.textContent = 'Не удалось проверить доступ. Обновите страницу.';
  }
}

generate.addEventListener('click', async () => {
  if (configured && !window.confirm('Создать новые данные? Текущий пароль и открытые сессии перестанут действовать.')) return;
  generate.disabled = true;
  hideAccess();
  try {
    const response = await fetch('/api/access', { method: 'POST', cache: 'no-store' });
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
void checkAccess();
