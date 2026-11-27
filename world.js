import * as T from './assets/three.module.min.js';

const GREEN = 0xadff3e;
const WIDTH = 4.9;
const blocks = [
  { type: 'nav', y: 2.27, h: .51, from: [-2.1, 1.48, 2.35], turn: [.2, -.72, .15] },
  { type: 'hero', y: .91, h: 2.06, from: [2.8, .48, 2.50], turn: [-.25, .68, -.19] },
  { type: 'services', y: -.89, h: 1.27, from: [-2.4, -.34, 2.52], turn: [.17, -.61, -.12] },
  { type: 'form', y: -2.16, h: 1.03, from: [1.7, -1.45, 2.45], turn: [.38, .3, .23] },
];
const mix = T.MathUtils.lerp;

function texture(width, height, draw) {
  const page = document.createElement('canvas');
  page.width = width;
  page.height = height;
  draw(page.getContext('2d'), width, height);
  const map = new T.CanvasTexture(page);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function letter(ctx, value, x, y, size, color = '#eef8ec', weight = 800) {
  ctx.font = weight + ' ' + size + 'px Arial, sans-serif';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function paintBlock(spec, photo) {
  return texture(1024, Math.round(1024 * spec.h / WIDTH), (ctx, w, h) => {
    ctx.fillStyle = '#151d17';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#5c8051';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    if (spec.type === 'nav') {
      letter(ctx, 'ТОЧКА', 27, 66, 34);
      letter(ctx, '•', 155, 66, 34, '#adff3e');
      letter(ctx, 'СЕРВИСА', 176, 66, 34);
      letter(ctx, 'Услуги        О сервисе', 555, 63, 22, '#c6d3c0', 600);
      ctx.fillStyle = '#adff3e';
      ctx.fillRect(843, 29, 147, 52);
      letter(ctx, 'Записаться', 861, 61, 19, '#152010');
    }

    if (spec.type === 'hero') {
      ctx.fillStyle = '#233427';
      ctx.fillRect(300, 0, w - 300, h);
      if (photo) {
        const imageHeight = w * photo.height / photo.width;
        ctx.drawImage(photo, 0, (h - imageHeight) * .53, w, imageHeight);
      }
      const shade = ctx.createLinearGradient(10, 0, 780, 0);
      shade.addColorStop(0, '#101a11');
      shade.addColorStop(.46, '#101a11d3');
      shade.addColorStop(1, '#101a1100');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
      letter(ctx, 'ТОЧКА СЕРВИСА', 34, 77, 23, '#adff3e');
      letter(ctx, 'Ходовая', 31, 166, 84);
      letter(ctx, 'в порядке.', 31, 251, 84);
      ctx.fillStyle = '#adff3e';
      ctx.fillRect(37, 309, 267, 56);
      letter(ctx, 'Запись на диагностику', 52, 344, 20, '#112010');
    }

    if (spec.type === 'services') {
      letter(ctx, 'Услуги сервиса', 29, 58, 39);
      ['Диагностика', 'Ремонт подвески', 'Сход-развал'].forEach((title, index) => {
        const x = 29 + index * 326;
        ctx.fillStyle = '#233228';
        ctx.fillRect(x, 91, 305, 130);
        ctx.fillStyle = '#adff3e';
        ctx.fillRect(x + 19, 118, 23, 3);
        letter(ctx, title, x + 19, 153, 26);
        letter(ctx, 'Состав и стоимость', x + 19, 185, 20, '#aebbad', 500);
      });
    }

    if (spec.type === 'form') {
      ctx.fillStyle = '#2b4227';
      ctx.fillRect(2, 2, w - 4, h - 4);
      letter(ctx, 'Запись на диагностику', 30, 65, 44);
      letter(ctx, 'Выберите услугу и оставьте номер телефона', 33, 103, 21, '#dce6d8', 500);
      ctx.fillStyle = '#141e17';
      ctx.fillRect(33, 133, 337, 49);
      ctx.fillRect(389, 133, 293, 49);
      ctx.fillStyle = '#adff3e';
      ctx.fillRect(707, 133, 266, 49);
      letter(ctx, 'Услуга', 46, 165, 19, '#bfd4bb', 600);
      letter(ctx, 'Телефон', 403, 165, 19, '#bfd4bb', 600);
      letter(ctx, 'Записаться', 760, 165, 21, '#142510');
    }
  });
}

function slab(w, h, d, material) {
  return new T.Mesh(new T.BoxGeometry(w, h, d), material);
}
function edges(object, geometry, material) {
  const line = new T.LineSegments(new T.EdgesGeometry(geometry), material);
  object.add(line);
  return line;
}

function makeBlock(spec, metal) {
  const group = new T.Group();
  const box = slab(WIDTH, spec.h, .155, metal);
  const edge = new T.LineBasicMaterial({ color: GREEN, transparent: true, opacity: .43 });
  edges(box, box.geometry, edge);
  group.add(box);
  const face = new T.MeshBasicMaterial({ map: paintBlock(spec), toneMapped: false, transparent: true });
  const flat = new T.Mesh(new T.PlaneGeometry(WIDTH, spec.h), face);
  flat.position.z = .08;
  group.add(flat);
  group.visible = false;
  return { group, face, edge };
}

export function createWorld(canvas, reduced) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38, 1, .1, 42);
  const page = new T.Group();
  scene.add(page, new T.HemisphereLight(0xf1ffec, 0x31502f, 2.55));
  const key = new T.DirectionalLight(0xafff76, 2.3);
  key.position.set(4, 5, 5);
  scene.add(key);
  const metal = new T.MeshStandardMaterial({ color: 0x526c50, roughness: .31, metalness: .27 });
  const baseMaterial = new T.MeshStandardMaterial({ color: 0x121c16, metalness: .26, roughness: .6 });
  const frameGeometry = new T.BoxGeometry(5.22, 5.55, .20);
  const frameModel = new T.Mesh(frameGeometry, baseMaterial);
  const frameLine = new T.LineBasicMaterial({ color: 0x6fa764, transparent: true, opacity: .74 });
  edges(frameModel, frameGeometry, frameLine);
  frameModel.position.z = -.16;
  page.add(frameModel);

  const guideMaterial = new T.LineBasicMaterial({ color: 0x416944, transparent: true, opacity: .66 });
  for (const spec of blocks) {
    const guide = new T.Group();
    guide.position.set(0, spec.y, -.035);
    const guideGeometry = new T.BoxGeometry(WIDTH, spec.h, .015);
    edges(guide, guideGeometry, guideMaterial);
    guideGeometry.dispose();
    page.add(guide);
  }
  const items = blocks.map(spec => {
    const item = makeBlock(spec, metal);
    page.add(item.group);
    return item;
  });
  const photo = new Image();
  photo.onload = () => {
    const hero = items[1].face;
    hero.map.dispose();
    hero.map = paintBlock(blocks[1], photo);
    hero.needsUpdate = true;
    request();
  };
  photo.src = 'assets/garage.webp';

  let current = 0, target = 0, tilt = 0, aim = 0, frame = 0, last = 0;
  let isPhone = false, visible = true, lost = false;
  let drag;

  function request() {
    if (!frame && visible && !lost) frame = requestAnimationFrame(render);
  }
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    isPhone = w <= 760;
    camera.fov = isPhone ? 46 : 38;
    camera.setViewOffset(w, h, 0, isPhone ? h * .211 : 0, w, h);
    camera.position.set(0, 0, isPhone ? 15.5 : 13.7);
    page.position.x = isPhone ? 0 : Math.min(3.15, w / h * 1.68);
    page.scale.setScalar(isPhone ? Math.min(.88, w / h * 1.6) : 1);
    renderer.setPixelRatio(Math.min(devicePixelRatio, isPhone ? 1.3 : 1.6));
    renderer.setSize(w, h, false);
    request();
  }

  function render(now) {
    frame = 0;
    if (lost || !visible) return;
    const dt = Math.min(40, now - last);
    last = now;
    const weight = 1 - Math.exp(-dt / 92);
    current = reduced ? target : mix(current, target, weight);
    tilt = reduced ? 0 : mix(tilt, aim, weight * .62);
    page.rotation.set(mix(.17, .06, current), mix(-.32, -.1, current) + tilt, mix(-.09, -.015, current));

    items.forEach(({ group, face, edge }, i) => {
      const spec = blocks[i];
      const start = i * .235 + .045;
      const progress = T.MathUtils.smoothstep(current, start, start + .185);
      group.visible = progress > .004;
      const remain = 1 - progress;
      group.position.set(spec.from[0] * remain, spec.y + spec.from[1] * remain, .09 + spec.from[2] * remain);
      group.rotation.set(...spec.turn.map(angle => angle * remain));
      group.scale.setScalar(mix(.53, 1, progress));
      face.opacity = Math.min(1, progress * 2.8);
      edge.opacity = .45 + Math.sin(progress * Math.PI) * .5;
    });

    renderer.render(scene, camera);
    if (!reduced && (Math.abs(current - target) > .0001 || Math.abs(tilt - aim) > .001)) request();
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || reduced) return;
    drag = { x: event.clientX, id: event.pointerId };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    aim = T.MathUtils.clamp((event.clientX - drag.x) / 165, -.66, .66);
    request();
  });
  canvas.addEventListener('lostpointercapture', () => {
    drag = undefined;
    aim = 0;
    canvas.classList.remove('dragging');
    request();
  });
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    cancelAnimationFrame(frame);
  });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) request();
  }).observe(canvas);
  resize();
  return {
    seek(progress) { target = progress; request(); },
    setReduced(value) { reduced = value; aim = 0; request(); },
  };
}
