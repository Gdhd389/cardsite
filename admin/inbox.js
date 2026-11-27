const $ = id => document.getElementById(id);

export function mountInbox(send) {
  const records = $('records');
  const status = $('status');
  const more = $('more');
  const refresh = $('refresh');
  const stages = ['Новая', 'В работе', 'Закрыта'];
  const date = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
  let cursor = null;
  let busy = false;
  let generation = 0;

  function paragraph(className, text) {
    const line = document.createElement('p');
    line.className = className;
    line.textContent = text;
    return line;
  }

  function render(record) {
    const detail = document.createElement('details');
    detail.className = 'record';
    const summary = document.createElement('summary');
    const line = document.createElement('span');
    line.className = 'summary-line';
    const name = document.createElement('strong');
    name.textContent = record.name;
    const service = document.createElement('span');
    service.textContent = record.service;
    const state = document.createElement('span');
    state.textContent = record.stage;
    line.append(name, service, state);
    summary.append(line);
    const row = document.createElement('div');
    row.className = 'record-head';
    const time = document.createElement('time');
    time.dateTime = new Date(record.received).toISOString();
    time.textContent = date.format(record.received);
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Статус заявки');
    for (const stage of stages) select.add(new Option(stage, stage, false, record.stage === stage));
    select.addEventListener('change', async () => {
      select.disabled = true;
      const next = select.value;
      const attempt = generation;
      try {
        const result = await send('/requests', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: record.id, stage: next }),
        });
        if (generation !== attempt) return;
        if (!result.ok) throw new Error('Status update failed');
        record.stage = next;
        state.textContent = next;
        status.textContent = 'Статус сохранён.';
      } catch {
        select.value = record.stage;
        if (generation === attempt) status.textContent = 'Статус не сохранился. Обновите список и повторите.';
      } finally {
        select.disabled = false;
      }
    });
    row.append(time, select);
    detail.append(summary, row, paragraph('contact', record.contact), paragraph('task', record.task));
    return detail;
  }

  async function load(append = false) {
    if (busy || (append && !cursor)) return;
    const attempt = generation;
    busy = true;
    refresh.disabled = true;
    more.disabled = true;
    status.textContent = 'Загружаем заявки…';
    try {
      const url = '/requests' + (append ? '?cursor=' + encodeURIComponent(cursor) : '');
      const response = await send(url, { cache: 'no-store' });
      if (!response.ok) throw new Error('Inbox unavailable');
      const result = await response.json();
      if (generation !== attempt) return;
      const cards = result.requests.map(render);
      if (append) records.append(...cards);
      else records.replaceChildren(...cards);
      cursor = result.nextCursor;
      more.hidden = !cursor;
      $('empty').hidden = records.childElementCount > 0;
      $('count').textContent = String(records.childElementCount);
      status.textContent = '';
    } catch {
      if (generation === attempt) status.textContent = 'Не удалось загрузить заявки. Попробуйте обновить список.';
    } finally {
      if (generation === attempt) {
        busy = false;
        refresh.disabled = false;
        more.disabled = false;
      }
    }
  }

  refresh.addEventListener('click', () => void load());
  more.addEventListener('click', () => void load(true));
  return {
    load,
    clear() {
      generation += 1;
      busy = false;
      cursor = null;
      records.replaceChildren();
      status.textContent = '';
      $('count').textContent = '';
      $('empty').hidden = true;
      more.hidden = true;
      refresh.disabled = false;
      more.disabled = false;
    },
  };
}
