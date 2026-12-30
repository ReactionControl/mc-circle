'use strict';
const $ = (id) => document.getElementById(id);
// Inline icons keep the file usable offline.
const paths = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14M12 17h.01',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  down: 'M6 9l6 6 6-6',
  list: 'M9 5h12M9 12h12M9 19h12M3 4h2v2H3zM3 11h2v2H3zM3 18h2v2H3z',
  copy: 'M9 9H21V21H9zM15 6V3H3v12h3',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
  image: 'M3 3h18v18H3zM3 16l5-5 5 5 3-3 5 5M17 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  arc: 'M5 21V3a18 18 0 0 1 12.73 5.27Z',
  grid: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  axes: 'M12 2v20M2 12h20M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  full: 'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6',
  fit: 'M3 8V3h5M16 3h5v5M3 16v5h5M16 21h5v-5M8 8h8v8H8z',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12M6 18 18 6',
};
for (const el of document.querySelectorAll('[data-icon]')) {
  el.insertAdjacentHTML(
    'afterbegin',
    '<svg aria-hidden="true" class="ico" viewBox="0 0 24 24"><path d="' +
      paths[el.dataset.icon] +
      '"/></svg>',
  );
}

// Page state and construction sequence
const canvas = $('plot'),
  stage = $('stage'),
  input = $('diameter'),
  seq = $('sequence');
let model,
  current,
  tokens,
  isArc = false,
  grid = true,
  axes = true,
  toastTimer;
let W = 0,
  H = 0,
  cx = 0,
  cy = 0,
  scale = 1,
  base = 1,
  frame = 0;
const pressed = (id, on) => $(id).setAttribute('aria-pressed', String(on));
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 2200);
}
function setDiameter(d) {
  if (model?.d === d) return;
  model = circle(d);
  $('dec').disabled = d === 1;
  $('inc').disabled = d === MAX_DIAMETER;
  $('total').textContent = model.blocks.size;
  $('part').textContent = model.part;
  $('stacks').textContent = Math.floor(model.blocks.size / 64) + '+' + (model.blocks.size % 64);
  seq.replaceChildren();
  tokens = [];
  const long = model.rows.length > 8;
  seq.classList.toggle('long', long);
  $('tip').textContent = long ? '点击数字定位 · 行号' : '点击数字定位';
  for (const row of model.rows) {
    const line = document.createElement('div');
    line.className = 'line';
    line.style.setProperty('--i', row.indent);
    for (const e of row.items) {
      const btn = document.createElement('button');
      btn.className = 'token' + (e.kind ? ' flag' : '');
      btn.textContent = e.n;
      btn.disabled = e.index === undefined;
      if (!btn.disabled) {
        tokens.push(btn);
        btn.title = '第 ' + (e.index + 1) + ' 段 · ' + locationOf(e);
        btn.onclick = () => select(e.index, true);
      }
      line.append(btn);
      if (e.kind) {
        const note = document.createElement('span');
        note.className = 'note';
        note.textContent =
          e.kind === 'start'
            ? e.n
              ? '起点 · 顶边正中'
              : '起点 · 中线右侧起铺'
            : d === 1
              ? '45° · 与起点重合'
              : e.n
                ? '45° · 加一块'
                : '45° · 直接镜像';
        line.append(note);
      }
    }
    if (long && !row.items[0].kind) {
      const label = document.createElement('span');
      label.className = 'row-label';
      label.textContent =
        row.items[0].y + 1 + (row.items.length > 1 ? '–' + (row.items.at(-1).y + 1) : '');
      line.append(label);
    }
    seq.append(line);
  }
  seq.scrollTop = 0;
  current = -1;
  select(0);
  fit();
}
function locationOf(e) {
  return '第 ' + (e.y + 1) + ' 行 · 第 ' + (e.x + 1) + (e.n > 1 ? '–' + (e.x + e.n) : '') + ' 列';
}
function select(i, reveal = false) {
  if (i < 0 || i >= tokens.length) return;
  tokens[current]?.removeAttribute('aria-current');
  current = i;
  const e = model.steps[i],
    btn = tokens[i];
  btn.setAttribute('aria-current', 'step');
  $('instruction').textContent =
    e.kind === 'start'
      ? '顶边正中放 1 块'
      : e.kind === 'end'
        ? '45° 对称线上放 1 块'
        : (i === 0 ? '中线右侧放 ' : e.y === 0 ? '向右接着放 ' : '换行向右放 ') + e.n + ' 块';
  $('progress').textContent = i + 1 + ' / ' + tokens.length;
  $('location').textContent = locationOf(e);
  $('prev').disabled = i === 0;
  $('next').disabled = i === tokens.length - 1;
  const a = seq.getBoundingClientRect(),
    b = btn.getBoundingClientRect();
  if (b.top < a.top + 2 || b.bottom > a.bottom - 2)
    seq.scrollTop += b.top - a.top - a.height / 2 + b.height / 2;
  if (reveal) {
    const x = e.x + e.n / 2,
      y = e.y + 0.5;
    if (
      scale < 5 ||
      (Math.abs(x - cx) + e.n / 2) * scale > W / 2 - 46 ||
      (Math.abs(y - cy) + 0.5) * scale > H / 2 - 54
    ) {
      scale = Math.min(Math.max(scale, 16), (W - 68) / e.n);
      cx = x;
      cy = y;
      constrain();
    }
  }
  redraw();
}
function change(d) {
  d = Math.max(1, Math.min(MAX_DIAMETER, d));
  input.value = d;
  setDiameter(d);
}
input.oninput = () => {
  if (input.value && input.validity.valid) setDiameter(input.valueAsNumber);
};
function commit() {
  if (!input.value || !input.validity.valid) toast('请输入 1 至 ' + MAX_DIAMETER + ' 之间的整数');
  input.value = model.d;
}
input.onblur = commit;
input.onkeydown = (e) => {
  if (e.key === 'Enter') {
    input.blur();
  }
};
$('dec').onclick = () => change(model.d - 1);
$('inc').onclick = () => change(model.d + 1);
$('prev').onclick = () => select(current - 1, true);
$('next').onclick = () => select(current + 1, true);

// Viewport transforms and rendering
function fit() {
  const b = planBounds(model, isArc);
  cx = b.x + b.w / 2;
  cy = b.y + b.h / 2;
  base = scale = Math.min((W - (W < 500 ? 54 : 100)) / b.w, (H - (H < 420 ? 74 : 94)) / b.h);
  base = scale = Math.max(0.05, scale);
  redraw();
}
function resize() {
  W = stage.clientWidth;
  H = stage.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(W * ratio);
  canvas.height = Math.round(H * ratio);
  fit();
}
function constrain() {
  const b = planBounds(model, isArc);
  cx = Math.min(b.x + b.w, Math.max(cx, b.x));
  cy = Math.min(b.y + b.h, Math.max(cy, b.y));
}
function zoomAt(f, x = W / 2, y = H / 2) {
  const old = scale;
  scale = Math.min(Math.max(base * 2, 80), Math.max(base * 0.6, old * f));
  cx += (x - W / 2) * (1 / old - 1 / scale);
  cy += (y - H / 2) * (1 / old - 1 / scale);
  constrain();
  redraw();
}
function redraw() {
  if (!frame)
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!W || !H) return;
      const c = canvas.getContext('2d');
      c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      const unit = drawPlan(
        c,
        model,
        { w: W, h: H, mx: cx, my: cy, scale },
        { isArc, grid, axes, current },
      );
      $('interval').hidden = unit === 1;
      $('interval').textContent = '网格间距 ' + unit + ' 格';
      $('percent').textContent = Math.round((100 * scale) / base) + '%';
    });
}

// View controls, mouse and touch input
for (const id of ['whole', 'arc'])
  $(id).onclick = () => {
    isArc = id === 'arc';
    pressed('whole', !isArc);
    pressed('arc', isArc);
    fit();
  };
$('grid').onclick = () => {
  grid = !grid;
  pressed('grid', grid);
  redraw();
};
$('axes').onclick = () => {
  axes = !axes;
  pressed('axes', axes);
  redraw();
};
$('in').onclick = () => {
  const e = model.steps[current];
  const x = W / 2 + (e.x + e.n / 2 - cx) * scale,
    y = H / 2 + (e.y + 0.5 - cy) * scale;
  if (x >= 0 && x <= W && y >= 0 && y <= H) zoomAt(1.4, x, y);
  else zoomAt(1.4);
};
$('out').onclick = () => zoomAt(1 / 1.4);
$('fit').onclick = canvas.ondblclick = fit;
$('full').onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (stage.classList.contains('expanded')) stage.classList.remove('expanded');
  else
    try {
      await stage.requestFullscreen();
    } catch {
      stage.classList.add('expanded');
    }
};
function point(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function cellAt(p) {
  return { x: Math.floor(cx + (p.x - W / 2) / scale), y: Math.floor(cy + (p.y - H / 2) / scale) };
}
canvas.onwheel = (e) => {
  e.preventDefault();
  const p = point(e);
  zoomAt(Math.exp(-Math.sign(e.deltaY) * 0.19), p.x, p.y);
};
const pointers = new Map();
let origin;
const distance = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, point(e));
  origin = pointers.size === 1 ? point(e) : null;
  canvas.classList.add('moving');
};
canvas.onpointermove = (e) => {
  const p = point(e),
    q = pointers.get(e.pointerId);
  if (q) {
    const old = [...pointers.values()];
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) {
      const pair = [...pointers.values()];
      zoomAt(
        distance(pair) / Math.max(1, distance(old)),
        (pair[0].x + pair[1].x) / 2,
        (pair[0].y + pair[1].y) / 2,
      );
    } else if (pointers.size === 1) {
      if (origin && distance([origin, p]) < 4) return;
      origin = null;
      cx -= (p.x - q.x) / scale;
      cy -= (p.y - q.y) / scale;
      constrain();
      redraw();
    }
  }
  const { x, y } = cellAt(p);
  $('position').textContent =
    x >= 0 && y >= 0 && x < model.d && y < model.d
      ? locationOf({ x, y, n: 1 })
      : '滚轮缩放 · 拖动平移';
};
canvas.onpointerleave = () => ($('position').textContent = '滚轮缩放 · 拖动平移');
canvas.onpointerup = (e) => {
  if (origin && distance([origin, point(e)]) < 4) {
    const { x, y } = cellAt(origin);
    const cell = x >= 0 && x < model.d && model.blocks.get(y * model.d + x);
    if (cell && (!isArc || cell.primary)) select(cell.index);
  }
};
canvas.onlostpointercapture = (e) => {
  pointers.delete(e.pointerId);
  origin = null;
  if (!pointers.size) canvas.classList.remove('moving');
};

// File exports, clipboard and keyboard shortcuts
function download(blob, ext, diameter = model.d, arc = isArc) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download =
    'MC-圆-' + diameter + (ext === 'txt' ? '-序列' : arc ? '-八分之一' : '-整圆') + '.' + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function saveText() {
  download(new Blob([model.text], { type: 'text/plain;charset=utf-8' }), 'txt');
}
$('txt').onclick = $('save').onclick = saveText;
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(model.text);
  } catch {
    const field = document.createElement('textarea');
    field.value = model.text;
    document.body.append(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    if (!ok) {
      toast('无法访问剪贴板，请使用 TXT 导出');
      return;
    }
  }
  toast('已复制施工序列');
};
$('svg').onclick = () =>
  download(
    new Blob([svgPlan(model, { isArc, grid, axes })], { type: 'image/svg+xml;charset=utf-8' }),
    'svg',
  );
$('png').onclick = () => {
  // Capture the file name before asynchronous PNG encoding finishes.
  const diameter = model.d,
    arc = isArc;
  const layout = pngLayout(model, arc);
  const c = document.createElement('canvas');
  const failed = () => toast('图片过大，请使用 SVG 导出');
  try {
    c.width = layout.w;
    c.height = layout.h;
    const ctx = c.getContext('2d');
    if (!ctx) return failed();
    drawPlan(ctx, model, layout, { isArc, grid, axes });
    c.toBlob((blob) => {
      if (blob) download(blob, 'png', diameter, arc);
      else failed();
    });
  } catch {
    failed();
  }
};
function menu(show) {
  $('menu').hidden = !show;
  $('export').setAttribute('aria-expanded', String(show));
}
$('export').onclick = () => menu($('menu').hidden);
document.addEventListener('click', (e) => {
  if (!e.target.closest('#export')) menu(false);
});
$('help').onclick = () => $('manual').showModal();
$('close').onclick = () => $('manual').close();
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    menu(false);
    stage.classList.remove('expanded');
  }
  if (e.target === input || $('manual').open || e.altKey || e.metaKey || e.ctrlKey) return;
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    select(current + (e.key === 'ArrowRight' ? 1 : -1), true);
  }
});
change(DEFAULT_DIAMETER);
resize();
new ResizeObserver(resize).observe(stage);
