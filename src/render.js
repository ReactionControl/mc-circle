'use strict';

function planBounds(model, isArc) {
  const d = model.d,
    end = model.steps.at(-1);
  return isArc
    ? { x: Math.floor(d / 2), y: 0, w: model.part, h: end.y + 1 }
    : { x: 0, y: 0, w: d, h: d };
}

function pngLayout(model, isArc) {
  const b = planBounds(model, isArc);
  const scale = Math.min(96, Math.max(4, Math.floor(3000 / b.w)));
  return {
    w: b.w * scale + 100,
    h: b.h * scale + 100,
    mx: b.x + b.w / 2,
    my: b.y + b.h / 2,
    scale,
  };
}

// World coordinates denote block edges. The live view adds a highlight and
// adapts grid density, while exported images always retain individual cells.
function drawPlan(c, model, { w, h, mx, my, scale: s }, { isArc, grid, axes, current }) {
  const live = current !== undefined;
  const d = model.d,
    ox = w / 2 - mx * s,
    oy = h / 2 - my * s;
  const X = (x) => ox + x * s,
    Y = (y) => oy + y * s;
  c.fillStyle = '#fafcfb';
  c.fillRect(0, 0, w, h);
  let unit = 1;
  if (grid) {
    while (unit * s < (live ? 5 : 4)) unit *= 2;
    for (const major of [false, true]) {
      c.beginPath();
      for (const [size, o, vertical] of [
        [w, ox, true],
        [h, oy, false],
      ]) {
        const step = s * unit;
        for (let i = Math.ceil(-o / step); i <= (size - o) / step; i++) {
          if ((i % 5 === 0) !== major) continue;
          const p = Math.floor(o + i * step) + 0.5;
          c.moveTo(vertical ? p : 0, vertical ? 0 : p);
          c.lineTo(vertical ? p : w, vertical ? h : p);
        }
      }
      c.strokeStyle = major ? '#d6e4e1' : '#e8efed';
      c.lineWidth = 1;
      c.stroke();
    }
  }
  if (axes) {
    const a = X(d / 2),
      b = Y(d / 2),
      l = (d * s) / 2;
    c.fillStyle = '#f1ab3814';
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(a, b - l);
    c.arc(a, b, l, -Math.PI / 2, -Math.PI / 4);
    c.closePath();
    c.fill();
    c.beginPath();
    for (const [u, v] of [
      [1, 0],
      [0, 1],
      [Math.SQRT1_2, Math.SQRT1_2],
      [Math.SQRT1_2, -Math.SQRT1_2],
    ]) {
      c.moveTo(a - u * (l + 20), b - v * (l + 20));
      c.lineTo(a + u * (l + 20), b + v * (l + 20));
    }
    c.strokeStyle = '#93b6b0';
    c.lineWidth = 1;
    c.setLineDash([5, 5]);
    c.stroke();
    c.setLineDash([]);
    if (d > 3 && !isArc) {
      c.fillStyle = '#fafcfb';
      c.beginPath();
      c.arc(a, b, 5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#568f85';
      c.lineWidth = 1.5;
      c.stroke();
      c.fillStyle = '#568f85';
      c.fillRect(a - 1.5, b - 1.5, 3, 3);
    }
  }
  const pad = grid && s >= (live ? 5 : 4) ? Math.min(1, s * 0.048) : 0;
  for (const cell of model.blocks.values()) {
    if (isArc && !cell.primary) continue;
    const x = X(cell.x),
      y = Y(cell.y);
    if (x + s < 0 || y + s < 0 || x > w || y > h) continue;
    const active = live && cell.primary && cell.index === current;
    c.fillStyle = active ? '#bd500c' : cell.primary ? '#f09a33' : '#168573';
    const size = Math.max(live ? 1.45 : 0, s - 2 * pad);
    c.fillRect(x + (s - size) / 2, y + (s - size) / 2, size, size);
  }
  if (live) {
    const e = model.steps[current],
      x = X(e.x),
      y = Y(e.y);
    const gap = s < 4 ? 3 : 2;
    c.lineWidth = 2;
    c.strokeStyle = '#973e08';
    c.strokeRect(x - gap, y - gap, s * e.n + gap * 2, s + gap * 2);
  }
  return unit;
}

function svgPlan(model, { isArc, grid, axes }) {
  const { x, y, w, h } = planBounds(model, isArc);
  const pad = Math.max(1, Math.ceil(w * 0.025));
  const box = [x - pad, y - pad, w + 2 * pad, h + 2 * pad];
  const background = (fill) =>
    `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="${fill}"/>`;
  const markup = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${box[2] * 10}" height="${box[3] * 10}">`,
    `<title>MC 方块圆 · 直径 ${model.d}</title>`,
    background('#fafcfb'),
  ];
  if (grid) {
    markup.push(
      '<defs><pattern id="g" width="5" height="5" patternUnits="userSpaceOnUse">',
      '<path d="M1 0v5M2 0v5M3 0v5M4 0v5M0 1h5M0 2h5M0 3h5M0 4h5" fill="none" stroke="#e0eae8" stroke-width=".07"/>',
      '<path d="M0 5V0H5V5Z" fill="none" stroke="#cfdfdc" stroke-width=".09"/>',
      '</pattern></defs>',
      background('url(#g)'),
    );
  }
  if (axes) {
    const d = model.d;
    const r = d / 2;
    const t = r * Math.SQRT1_2;
    const lines = [
      `M0 ${r}H${d}M${r} 0V${d}`,
      `M${r - t} ${r - t}l${2 * t} ${2 * t}`,
      `M${r - t} ${r + t}l${2 * t} ${-2 * t}`,
    ];
    markup.push(
      `<path d="${lines.join(' ')}" stroke="#8caea8" stroke-dasharray=".45 .4" stroke-width=".09" fill="none"/>`,
    );
  }
  const stroke = grid ? ' stroke="#fafcfb" stroke-width=".07"' : '';
  for (const cell of model.blocks.values()) {
    if (isArc && !cell.primary) continue;
    const fill = cell.primary ? '#f09a33' : '#168573';
    markup.push(`<rect x="${cell.x}" y="${cell.y}" width="1" height="1" fill="${fill}"${stroke}/>`);
  }
  return markup.join('\n') + '\n</svg>';
}

if (typeof module !== 'undefined') module.exports = { planBounds, pngLayout, svgPlan, drawPlan };
