'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const { circle, MAX_DIAMETER } = require('../src/geometry');
const { planBounds, pngLayout, svgPlan } = require('../src/render');

test('standalone page contains a single valid inline script and the full license', () => {
  const read = (file) =>
    fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replaceAll('\r\n', '\n');
  const html = read('index.html');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new Function(scripts[0][1]));
  assert.ok(html.includes(read('LICENSE').trim()));
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet|\{\{[A-Z_]+\}\}/);
  assert.ok(html.includes('max="' + MAX_DIAMETER + '"'));
});

test('rejects unsupported diameters', () => {
  for (const d of [0, -1, 1.5, 1601, NaN]) assert.throws(() => circle(d), RangeError);
});
test('matches the 45-block reference including indentation', () => {
  assert.equal(circle(45).text, '1\n 4 3 3\n  1 2\n   1 1\n0');
  assert.equal(circle(45).blocks.size, 124);
});
test('handles a shared endpoint, an even centre and diagonal joins', () => {
  assert.equal(circle(1).text, '1\n1');
  assert.equal(circle(1).part, 1);
  assert.equal(circle(2).text, '0\n1');
  assert.equal(circle(2).blocks.size, 4);
  assert.equal(circle(9).text, '1\n 1 1\n0');
  assert.equal(circle(7).text, '1\n 1\n1');
});
test('matches the largest supported plan and PNG layout', () => {
  const model = circle(1600);
  assert.equal(model.blocks.size, 4524);
  assert.equal(model.part, 566);
  assert.equal(model.steps.length, 235);
  assert.equal(pngLayout(model, false).w, 6500);
  assert.equal(pngLayout(model, false).h, 6500);
});
test('SVG contains one rectangle per visible cell in both views', () => {
  for (const d of [1, 2, 9, 45, 401, 1600]) {
    const model = circle(d);
    for (const isArc of [false, true]) {
      const svg = svgPlan(model, { isArc, grid: false, axes: false });
      const cells = svg.match(/<rect [^>]*width="1" height="1"/g);
      assert.equal(cells.length, isArc ? model.part : model.blocks.size);
      assert.doesNotMatch(svg, /<pattern|<path/);
      const b = planBounds(model, isArc);
      for (const cell of model.blocks.values()) {
        if (isArc && !cell.primary) continue;
        assert.ok(cell.x >= b.x && cell.x < b.x + b.w && cell.y >= b.y && cell.y < b.y + b.h);
      }
    }
  }
});
test('all supported diameters reconstruct from TXT and preserve dimensions and symmetry', () => {
  for (let d = 1; d <= MAX_DIAMETER; d++) {
    const { blocks, part, text } = circle(d),
      lines = text.split('\n');
    assert.equal(lines[0], String(d % 2));
    assert.match(lines.at(-1), /^[01]$/);
    lines.slice(1, -1).forEach((line, i) => {
      assert.equal(line.length - line.trimStart().length, (i % 6) + 1);
      assert.match(line, /^[ ]+\d+( \d+){0,5}$/);
    });
    const seq = text.split(/\s+/).map(Number);
    const start = seq.shift(),
      end = seq.pop();
    // Reconstruct the primary arc from just the exported numbers.
    let x = Math.floor(d / 2),
      y = 0;
    function place() {
      assert.ok(blocks.get(y * d + x)?.primary, 'sequence mismatch at d=' + d);
      assert.ok(x + y <= d - 1);
      x++;
    }
    if (start) place();
    for (const length of seq) {
      assert.ok(length > 0);
      for (let i = 0; i < length; i++) place();
      y++;
    }
    if (d > 1) {
      if (end) {
        assert.equal(x + y, d - 1);
        place();
      } else assert.equal(x + y + (seq.length === 0 ? 1 : 0), d);
      assert.equal(blocks.size, 8 * part - 4 * (start + end));
    }
    assert.equal(x - Math.floor(d / 2), part);
    let primary = 0,
      edges = 0;
    for (const cell of blocks.values()) {
      const { x, y } = cell;
      assert.ok(x >= 0 && y >= 0 && x < d && y < d);
      edges |= (x === 0) | ((x === d - 1) << 1) | ((y === 0) << 2) | ((y === d - 1) << 3);
      if (cell.primary) primary++;
      assert.ok(blocks.has(x * d + y) && blocks.has(y * d + d - 1 - x));
      // Each cell centre is within half a block of the mathematical radius.
      assert.ok(Math.abs(Math.hypot(2 * x - d + 1, 2 * y - d + 1) - (d - 1)) <= 1.000001);
    }
    assert.equal(edges, 15);
    assert.equal(primary, part);
  }
});
