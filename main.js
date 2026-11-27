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
const briefDialog = document.querySelector('#brief-dialog');
const briefResult = document.querySelector('#brief-result');
const briefStatus = document.querySelector('#brief-status');
const task = document.querySelector('#brief-task');
task.addEventListener('input', () => task.setCustomValidity(''));
brief.addEventListener('submit', event => {
  event.preventDefault();
  if (!task.value.trim()) {
    task.setCustomValidity('Опишите задачу для сайта.');
    task.reportValidity();
    return;
  }
  briefResult.value = 'Бриф на разработку сайта\n\nЗадача: ' + brief.elements.service.value + '\n\n' + task.value.trim();
  briefStatus.textContent = '';
  briefDialog.showModal();
});
document.querySelector('#brief-submit').disabled = false;
document.querySelector('#copy-brief').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(briefResult.value);
    briefStatus.textContent = 'Бриф скопирован.';
  } catch {
    briefResult.focus();
    briefResult.select();
    briefStatus.textContent = 'Текст выделен. Скопируйте его через меню или сочетание клавиш.';
  }
});
document.querySelector('#download-brief').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([briefResult.value], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'brief-cardsite.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  briefStatus.textContent = 'Файл брифа подготовлен.';
});
