import { createOffice } from './office.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function createFlight(flight) {
  const stage = flight.firstElementChild;
  const stories = [...flight.querySelectorAll('[data-scene]')];
  const jumps = [...flight.querySelectorAll('[data-jump]')];
  const spacing = 0.94 / (stories.length - 1);
  let scene = -1;
  let selectedStop = 0;
  let visual;

  function update() {
    const rect = flight.getBoundingClientRect();
    const distance = Math.max(1, rect.height - stage.offsetHeight);
    const progress = reduced.matches ? selectedStop * spacing : Math.min(1, Math.max(0, -rect.top / distance));
    const active = Math.min(stories.length - 1, Math.floor(progress / spacing + 0.49));
    if (active !== scene) {
      const focused = document.activeElement?.closest('.story');
      if (focused && flight.contains(focused) && focused !== stories[active]) {
        jumps[active].focus({ preventScroll: true });
      }
      scene = active;
      stage.dataset.activeScene = String(active);
      stories.forEach((story, index) => {
        story.inert = index !== active;
        story.classList.toggle('is-active', index === active);
      });
      jumps.forEach((jump, index) => jump.setAttribute('aria-pressed', String(index === active)));
    }
    visual?.seek(progress, active);
  }

  function jumpTo(index) {
    selectedStop = index;
    if (reduced.matches) {
      update();
      return;
    }
    const start = flight.getBoundingClientRect().top + scrollY;
    const distance = flight.offsetHeight - stage.offsetHeight;
    scrollTo({ top: start + distance * spacing * index, behavior: 'smooth' });
  }

  jumps.forEach((button, index) => button.addEventListener('click', () => jumpTo(index)));
  flight.querySelector('[data-start-tour]').addEventListener('click', () => jumpTo(1));
  reduced.addEventListener('change', () => {
    selectedStop = Math.max(0, scene);
    visual?.setReduced(reduced.matches);
    update();
  });
  update();
  return {
    update,
    setVisual(next) {
      visual = next;
      update();
    },
  };
}

const office = createFlight(document.querySelector('.office-flight'));
const assembly = createFlight(document.querySelector('.assembly-flight'));
let frame;
function requestUpdate() {
  frame ??= requestAnimationFrame(() => {
    frame = undefined;
    office.update();
    assembly.update();
  });
}
addEventListener('scroll', requestUpdate, { passive: true });
addEventListener('resize', requestUpdate);
office.setVisual(createOffice(document.querySelector('#office'), reduced.matches));

const canvas = document.querySelector('#world');
const stage = canvas.parentElement;
const loadAssembly = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  loadAssembly.disconnect();
  import('./world.js').then(({ createWorld }) => {
    assembly.setVisual(createWorld(canvas, reduced.matches));
    stage.classList.add('has-world');
  }).catch(() => {
    // The page preview stays visible where WebGL is unavailable.
  });
}, { rootMargin: '320px' });
loadAssembly.observe(stage);
canvas.addEventListener('webglcontextlost', () => {
  stage.classList.remove('has-world');
  assembly.setVisual(undefined);
});

const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(index, focus = false) {
  tabs.forEach((tab, i) => {
    const selected = index === i;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
  });
  if (focus) tabs[index].focus();
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(index));
  tab.addEventListener('keydown', event => {
    const next = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowDown: (index + 1) % tabs.length,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowUp: (index + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(next, true);
  });
});

const brief = document.querySelector('#brief-form');
document.querySelectorAll('[data-pick]').forEach(link => link.addEventListener('click', () => {
  brief.elements.service.value = link.dataset.pick;
}));
const submissionURL = 'https://cardsite-requests-api.flaredcicada128.chatgpt.site/requests';
const submit = document.querySelector('#brief-submit');
const briefStatus = document.querySelector('#brief-status');
const task = document.querySelector('#brief-task');
const briefName = document.querySelector('#brief-name');
const briefContact = document.querySelector('#brief-contact');
let pending;
let submitting = false;

for (const input of [task, briefName, briefContact]) {
  input.addEventListener('input', () => input.setCustomValidity(''));
}

function readDraft() {
  return {
    service: brief.elements.service.value,
    name: briefName.value.trim(),
    contact: briefContact.value.trim(),
    task: task.value.trim(),
    agree: document.querySelector('#brief-agree').checked,
    website: document.querySelector('#brief-website').value,
  };
}

brief.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting) return;
  const fields = readDraft();
  const invalid = !fields.name ? briefName : fields.contact.length < 3 ? briefContact : !fields.task ? task : null;
  if (invalid) {
    invalid.setCustomValidity(invalid === briefName ? 'Укажите ваше имя.'
      : invalid === briefContact ? 'Укажите контакт для ответа.' : 'Опишите задачу для сайта.');
    invalid.reportValidity();
    return;
  }
  const fingerprint = JSON.stringify(fields);
  if (pending?.fingerprint !== fingerprint || Date.now() - pending.created > 20 * 60 * 60 * 1000) {
    const created = Date.now();
    pending = { created, fingerprint, id: created + '-' + crypto.randomUUID() };
  }

  submit.disabled = true;
  submitting = true;
  briefStatus.textContent = 'Отправляем заявку…';
  try {
    const response = await fetch(submissionURL, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, id: pending.id }),
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 429) {
      briefStatus.textContent = 'Слишком много попыток. Подождите минуту и повторите.';
      return;
    }
    if (!response.ok || (await response.json()).accepted !== true) throw new Error('Submission failed');
    if (JSON.stringify(readDraft()) === fingerprint) brief.reset();
    pending = undefined;
    briefStatus.textContent = 'Заявка отправлена. Команда свяжется с вами по указанному контакту.';
  } catch {
    briefStatus.textContent = 'Не удалось подтвердить отправку. Проверьте интернет и попробуйте ещё раз.';
  } finally {
    submitting = false;
    submit.disabled = false;
  }
});
submit.disabled = false;
