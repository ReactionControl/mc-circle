'use strict';

const MAX_DIAMETER = 1600;
const DEFAULT_DIAMETER = 45;
const GROUP_LIMIT = 6;
const INDENT_CYCLE = 6;

/**
 * Measure cell centres in the enclosing square, from zero at the top left.
 * A step {x, y, n} starts at column x, row y and covers n cells to the right.
 * Keep the axis and diagonal markers separate even when their value is zero.
 */
function traceOctant(d) {
  const edge = d - 1;
  const radius = edge / 2;
  const runs = [];
  let diagonal = d <= 2 ? 1 : 0;

  for (let x = Math.floor(radius) + 1; x < d; x++) {
    const height = Math.sqrt(radius ** 2 - (x - radius) ** 2);
    // Round a tie towards the outside, including for half-integer centres.
    const y = edge - Math.round(radius + height);
    if (x + y >= edge) {
      diagonal = Number(x + y === edge);
      break;
    }
    if (runs.at(-1)?.y !== y) runs.push({ x, y, n: 0 });
    runs.at(-1).n++;
    // The reflected cell already touches this cell. Don't add a corner.
    if (x + y === edge - 1) break;
  }

  const start = { x: Math.ceil(radius), y: 0, n: d % 2, kind: 'start' };
  const end = { x: edge - runs.length, y: runs.length, n: diagonal, kind: 'end' };
  return { start, runs, end };
}

// Smaller penalties favour regular patterns and avoid splitting repeated runs.
function groupPenalty(values, following) {
  const k = values.length;
  const same = values.every((value) => value === values[0]);
  const delta = values.slice(1).map((value, i) => value - values[i]);
  const progression = delta.every((diff) => diff === delta[0]);
  const alternating = k >= 4 && values.every((value, i) => value === values[i % 2]);
  const monotone = delta.every((diff) => diff >= 0) || delta.every((diff) => diff <= 0);
  let penalty;
  if (k === 1) penalty = 24;
  else if (same) penalty = 6;
  else if (progression) penalty = 9;
  else if (alternating) penalty = 10;
  else if (monotone && k <= 4) penalty = 12;
  else penalty = 13 + 3 * k;

  if (k > 3 && !alternating && !progression) penalty += 9;
  if (!same && values.at(-1) === following) penalty += 4;
  return penalty;
}

// Find the lowest-cost partition by solving each suffix once.
function groupRuns(runs) {
  const count = runs.length;
  const cost = Array(count + 1).fill(Infinity);
  const next = [];
  cost[count] = 0;
  for (let i = count - 1; i >= 0; i--) {
    const values = [];
    for (let k = 1; k <= Math.min(count - i, GROUP_LIMIT); k++) {
      values.push(runs[i + k - 1].n);
      const penalty = groupPenalty(values, runs[i + k]?.n);
      const score = penalty + (Math.abs(4 - k) * 0.3 + cost[i + k]);
      if (score < cost[i]) {
        cost[i] = score;
        next[i] = i + k;
      }
    }
  }
  const groups = [];
  for (let i = 0; i < count; i = next[i]) groups.push(runs.slice(i, next[i]));
  return groups;
}

function reflectSteps(steps, d) {
  const edge = d - 1;
  const blocks = new Map();
  for (const [index, step] of steps.entries()) {
    step.index = index;
    const y = step.y;
    for (let x = step.x; x < step.x + step.n; x++) {
      // Swapping coordinates and flipping either axis gives all eight copies.
      // A numeric key merges coincident cells along symmetry lines.
      for (const [a, b] of [
        [x, y],
        [y, x],
      ]) {
        for (const i of [a, edge - a]) {
          for (const j of [b, edge - b]) {
            blocks.set(j * d + i, { x: i, y: j, index, primary: i === x && j === y });
          }
        }
      }
    }
  }
  return blocks;
}

function circle(d) {
  if (!Number.isInteger(d) || d < 1 || d > MAX_DIAMETER) {
    throw new RangeError('直径应为 1 至 ' + MAX_DIAMETER + ' 的整数');
  }
  const { start, runs, end } = traceOctant(d);
  // For diameter one, both flags describe the same physical cell.
  const steps = [start, ...runs, end].filter((e) => e.n && !(d === 1 && e === end));
  const blocks = reflectSteps(steps, d);
  const part = steps.reduce((sum, step) => sum + step.n, 0);
  const rows = [
    { items: [start], indent: 0 },
    ...groupRuns(runs).map((items, i) => ({ items, indent: 1 + (i % INDENT_CYCLE) })),
    { items: [end], indent: 0 },
  ];
  const text = rows
    .map(({ items, indent }) => ' '.repeat(indent) + items.map((step) => step.n).join(' '))
    .join('\n');
  return { d, steps, blocks, rows, text, part };
}

if (typeof module !== 'undefined') module.exports = { circle, MAX_DIAMETER, DEFAULT_DIAMETER };
