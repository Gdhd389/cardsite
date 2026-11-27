// The office is an axonometric line drawing on a 2D canvas.
const ink = ['#344d3b', '#7fa789', '#beff6d'];
const paths = [];
const desks = [
  { x: 3.23, z: 1.2, screens: 2, label: 'Маркетолог и дизайнер' },
  { x: 6.06, z: 1.18, screens: 1, label: 'Программист' },
  { x: 8.73, z: 1.25, screens: 1, label: 'Тестировщик' },
];
const lastStop = .94;
let drawingDesk;

function point([x, y, z]) {
  return [x * 58 - z * 37, x * 23 + z * 27 - y * 62];
}

function outline(vertices, style = 1) {
  paths.push({ points: vertices.map(point), style, desk: drawingDesk });
}

function contour(x, y, z, w, h, d, style = 1) {
  const a = [x, y, z], b = [x + w, y, z], c = [x + w, y, z + d], e = [x, y, z + d];
  const top = ([px, , pz]) => [px, y + h, pz];
  outline([a, b, c, e, a], style);
  if (!h) return;
  outline([top(a), top(b), top(c), top(e), top(a)], style);
  for (const corner of [a, b, c, e]) outline([corner, top(corner)], style);
}

function desk(x, z, screens, station) {
  contour(x, .94, z, 2.14, .11, 1.03);
  outline([[x, .92, z + 1.03], [x + 2.14, .92, z + 1.03]], 2);
  for (const a of [x + .08, x + 1.93]) {
    for (const b of [z + .08, z + .82]) contour(a, 0, b, .11, .94, .11, 0);
  }
  for (let i = 0; i < screens; i += 1) {
    const left = x + .32 + i * .94;
    contour(left, 1.29, z + .26, .85, .51, .055, 2);
    outline([[left + .07, 1.41, z + .32], [left + .07, 1.73, z + .32], [left + .75, 1.73, z + .32]], 0);
    const front = z + .32;
    for (let row = 0; row < 3; row += 1) {
      const y = 1.64 - row * .084;
      if (station === 2) {
        outline([[left + .15, y, front], [left + .2, y - .027, front], [left + .28, y + .031, front]], 2);
        outline([[left + .33, y, front], [left + .69, y, front]], 1);
      } else if (station === 1) {
        outline([[left + .14 + row * .09, y, front], [left + .61 - row * .047, y, front]], row === 1 ? 2 : 1);
      } else if (i === 0) {
        outline([[left + .14, y, front], [left + .55 + row * .04, y, front]], row === 0 ? 2 : 1);
      }
    }
    if (station === 0 && i === 1) {
      outline([[left + .16, 1.66, front], [left + .68, 1.66, front], [left + .68, 1.5, front], [left + .16, 1.5, front], [left + .16, 1.66, front]], 2);
      outline([[left + .16, 1.468, front], [left + .45, 1.468, front]], 1);
    }
    outline([[left + .41, 1.29, z + .26], [left + .41, 1.05, z + .26]], 1);
  }
  contour(x + .54, 1.06, z + .63, .57, .045, .19);
  contour(x + .77, .46, z + 1.39, .68, .11, .61);
  contour(x + .77, .57, z + 1.93, .68, .65, .10);
  outline([[x + 1.09, .46, z + 1.7], [x + 1.09, .12, z + 1.7]], 1);
  outline([[x + .7, .07, z + 1.68], [x + 1.47, .07, z + 1.68]], 1);
  outline([[x + 1.09, .07, z + 1.32], [x + 1.09, .07, z + 2.09]], 1);
}

function plant(x, z) {
  contour(x - .22, 0, z - .22, .44, .46, .44);
  outline([[x, .46, z], [x, 1.55, z]], 1);
  for (const [dx, dz, h] of [[-.4, .1, .9], [.37, .06, 1.02], [.16, -.33, 1.27], [-.29, .28, 1.44], [.24, .18, 1.58]]) {
    outline([[x, h - .31, z], [x + dx * .51, h + .05, z + dz * .5], [x + dx, h, z + dz], [x + dx * .49, h - .25, z + dz * .6], [x, h - .31, z]], 2);
  }
}

function buildOutline() {
  contour(0, -.2, 0, 11, .2, 6.5, 1);
  for (let x = 1; x < 11; x += 1) outline([[x, 0, 0], [x, 0, 6.5]], 0);
  for (let z = 1; z <= 6; z += 1) outline([[0, 0, z], [11, 0, z]], 0);
  outline([[0, 0, 0], [0, 3.1, 0], [11, 3.1, 0], [11, 0, 0]]);
  outline([[11, 3.1, 0], [11, 3.1, 4.3], [11, 0, 4.3]]);
  for (let x = 2.55; x < 10.4; x += .55) outline([[x, 0, 0], [x, 3.1, 0]], 0);
  contour(.45, .86, -.015, 1.68, 1.78, .035, 2);
  contour(.58, .98, .037, 1.43, 1.52, .02, 0);
  contour(3.15, 1.32, .02, 3.2, 1.23, .035);
  outline([[3.17, 1.97, .07], [6.31, 1.97, .07]], 0);
  outline([[4.76, 1.36, .07], [4.76, 2.51, .07]], 0);
  contour(7.02, 1.32, .02, 3.37, 1.23, .035);
  outline([[8.68, 1.36, .07], [8.68, 2.51, .07]], 0);
  outline([[11, .43, .02], [11, .43, 4.18]], 2);
  outline([[.24, .015, 4.95], [2.36, .015, 4.95], [2.36, .015, 4.24], [10.7, .015, 4.24]], 2);
  contour(.62, .43, 1.46, 1.72, .17, .88, 1);
  contour(.62, .60, 1.46, 1.72, .48, .16, 1);
  contour(.62, .60, 1.61, .16, .23, .73, 1);
  contour(2.18, .60, 1.61, .16, .23, .73, 1);
  contour(1.08, 0, 2.79, 1.25, .42, .55, 0);
  plant(.75, .63);
  desks.forEach((item, index) => {
    drawingDesk = index;
    desk(item.x, item.z, item.screens, index);
  });
  drawingDesk = undefined;
  plant(10.34, 3.85);
  for (const x of [3.36, 6.21, 8.86]) {
    outline([[x, 3.1, 0], [x, 2.58, 1.65], [x + 1.78, 2.58, 1.65]], 0);
    outline([[x, 2.54, 1.65], [x + 1.78, 2.54, 1.65]], 2);
  }
}
buildOutline();

const closeups = [
  { center: [201, 119], zoom: 1 },
  ...desks.map(item => ({ center: point([item.x + 1.06, .96, item.z + .99]), zoom: 1.82 })),
];
const lerp = (a, b, t) => a + (b - a) * t;
const unit = value => Math.max(0, Math.min(1, value));
const smooth = value => value * value * (3 - 2 * value);

function viewpoint(progress, mobile) {
  const position = Math.min(3, progress / lastStop * 3);
  const index = Math.min(2, Math.floor(position));
  const ease = smooth(unit((position - index - .10) / .80));
  const from = closeups[index], to = closeups[index + 1];
  const retreat = index === 0 ? 0 : .31 * 4 * ease * (1 - ease);
  const zoom = lerp(from.zoom, to.zoom, ease) - retreat;
  return {
    x: lerp(from.center[0], to.center[0], ease),
    y: lerp(from.center[1], to.center[1], ease),
    zoom: Math.max(.91, zoom) * (mobile ? lerp(1, 1.3, Math.min(1, position)) : 1),
    focus: Math.round(position) - 1,
    arrival: smooth(unit(1 - Math.abs(position - Math.round(position)) * 3)),
  };
}

function labelDesk(ctx, width, x, y, title, mobile, alpha) {
  const fontSize = mobile ? 13 : 15;
  ctx.globalAlpha = alpha;
  ctx.shadowBlur = 0;
  ctx.font = '700 ' + fontSize + 'px Manrope, Arial, sans-serif';
  const boxWidth = ctx.measureText(title).width + 24;
  const left = Math.min(width - boxWidth - 12, Math.max(12, x - boxWidth / 2));
  const top = Math.max(mobile ? 72 : 93, y - (mobile ? 89 : 121));
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#a5d288';
  ctx.beginPath();
  ctx.moveTo(x, y - 25);
  ctx.lineTo(x, top + 27);
  ctx.stroke();
  ctx.fillStyle = '#111a13';
  ctx.fillRect(left, top, boxWidth, 27);
  ctx.strokeRect(left, top, boxWidth, 27);
  ctx.fillStyle = '#e0ffce';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, left + 12, top + 13.5);
  ctx.globalAlpha = 1;
}

export function createOffice(canvas, reduced) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  let width, height, dpr;
  let target = 0, current = 0, intro = reduced ? 1 : 0.4;
  let frame = 0, last = 0, visible = true;

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    dpr = Math.min(devicePixelRatio, 1.7);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    request();
  }

  function request() {
    if (!frame && visible) frame = requestAnimationFrame(draw);
  }

  function draw(time) {
    frame = 0;
    if (!visible || !width || !height) return;
    const dt = Math.min(40, time - last);
    last = time;
    current = reduced ? target : current + (target - current) * (1 - Math.exp(-dt / 132));
    intro = Math.min(1, intro + dt / 1350);
    const mobile = width <= 760;
    const base = mobile ? width / 795 : Math.min(width / 1250, height / 620);
    const view = viewpoint(current, mobile);
    const zoom = base * view.zoom;
    const centerX = width * (mobile ? .51 : .755);
    const centerY = height * (mobile ? .27 : .48);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.translate(centerX, centerY);
    ctx.scale(zoom, zoom);
    ctx.translate(-view.x, -view.y);

    const reveal = reduced ? 1 : Math.min(1, .46 + intro * .32 + current * .67);
    const accent = 'rgb(' + [lerp(127, 208, view.arrival), lerp(167, 246, view.arrival),
      lerp(137, 197, view.arrival)].map(Math.round).join(',') + ')';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < paths.length; i += 1) {
      const { points, style, desk } = paths[i];
      const fraction = Math.max(0, Math.min(1, (reveal - i / paths.length * .90) * 9));
      if (!fraction) continue;
      ctx.strokeStyle = desk === view.focus && style === 1 ? accent : ink[style];
      ctx.lineWidth = (style === 2 ? 1.65 : 1.03) / Math.max(.66, zoom);
      ctx.shadowColor = style === 2 ? '#9fff51' : 'transparent';
      ctx.shadowBlur = style === 2 ? 7 : 0;
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      let amount = fraction * (points.length - 1);
      for (let j = 1; j < points.length && amount > 0; j += 1, amount -= 1) {
        const [x, y] = points[j], [px, py] = points[j - 1];
        ctx.lineTo(px + (x - px) * Math.min(1, amount), py + (y - py) * Math.min(1, amount));
      }
      ctx.stroke();
    }
    if (view.focus >= 0 && view.arrival > 0.015) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      labelDesk(ctx, width, centerX, centerY, desks[view.focus].label, mobile, view.arrival);
    }
    if (!reduced && (intro < 1 || Math.abs(target - current) > .001)) request();
  }

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) request();
  }).observe(canvas);
  resize();
  return {
    seek(progress) { target = progress; request(); },
    setReduced(value) { reduced = value; request(); },
  };
}
