import test from 'node:test';
import assert from 'node:assert/strict';
import { posterize, contours, depth, trace } from '../docs/imagen.js';
import { plan, bounds } from '../docs/trazo.js';

const N = 200, SIZE = 150, K = SIZE / N;
const image = (f, opts = {}) => posterize(Float32Array.from({ length: N * N }, (_, i) => f(i % N, i / N | 0)), N, N, { contrast: 0, ...opts });
const disc = (cx, cy, r) => (x, y) => (Math.hypot(x + .5 - cx, y + .5 - cy) < r ? 0 : 1);
const scenes = {
  disco: disc(100, 100, 60),
  anillo: (x, y) => (disc(100, 100, 80)(x, y) || !disc(100, 100, 40)(x, y) ? 1 : 0),
  separados: (x, y) => Math.min(disc(50, 50, 30)(x, y), disc(150, 60, 25)(x, y), disc(90, 150, 35)(x, y)),
  'hasta el borde': x => (x < 100 ? 0 : 1),
};
const go = (img, style, sep = 4) => {
  const pts = trace(img, { style, size: SIZE, sep, tolerance: 0.6 }), b = bounds(pts);
  return { pts, p: plan(pts, { size: Math.max(b.w, b.h) * K, tolerance: style === 'zigzag' ? 0.2 : 0.6, maxMoves: Infinity, minMove: 2 }) };
};
// Tinta por zona: longitud de línea sobre negro y sobre blanco, por superficie.
const cover = (route, img) => {
  const len = [0, 0], area = [0, 0];
  img.tone.forEach(t => area[t ? 1 : 0]++);
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1], route[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d * 4);
    for (let k = 0; k < n; k++) {
      const x = a[0] + (b[0] - a[0]) * (k + .5) / n | 0, y = a[1] + (b[1] - a[1]) * (k + .5) / n | 0;
      len[img.tone[y * N + x] ? 1 : 0] += d / n;
    }
  }
  return { black: len[1] / area[1], white: len[0] / area[0] };
};
test('los bordes de un círculo miden lo que deben', () => {
  const img = image(scenes.disco), l = contours(img.dark, N, N, 0.5);
  assert.equal(l.length, 1);
  for (const [x, y] of l[0]) assert.ok(Math.abs(Math.hypot(x - 100, y - 100) - 60) < 1.2);
  assert.equal(contours(image(scenes.anillo).dark, N, N, 0.5).length, 2);
  assert.ok(Math.abs(Math.max(...depth(img.tone, N, N)) - 60) < 1.5);
});
for (const [name, f] of Object.entries(scenes)) for (const style of ['zigzag', 'contorno', 'relleno'])
  test(`${style}, ${name}: tinta en lo negro, órdenes válidas y final en su sitio`, () => {
    const img = image(f), { pts, p } = go(img, style), c = cover(p.route, img);
    for (const q of pts) assert.ok(q[0] >= 0 && q[1] >= 0 && q[0] <= N && q[1] <= N, `fuera: ${q}`);
    for (const [t, d] of p.moves) assert.ok(Number.isInteger(t) && Math.abs(t) <= 180 && Number.isInteger(d) && d >= 1 && d < 1600);
    if (style !== 'contorno') assert.ok(c.black > 0.1 && c.black > 5 * c.white, JSON.stringify(c));
    const end = p.route.at(-1), want = pts.at(-1);
    assert.ok(Math.hypot(end[0] - want[0], end[1] - want[1]) * K < 1.5);
  });
test('en zigzag, más oscuro es más tinta', () => {
  const img = image(x => [1, .7, .4, .05][x / 50 | 0], { tones: 4 }), { p } = go(img, 'zigzag', 6);
  const ink = [0, 0, 0, 0];
  p.route.forEach((b, i) => { if (i) { const a = p.route[i - 1]; ink[Math.min(3, (a[0] + b[0]) / 100 | 0)] += Math.hypot(b[0] - a[0], b[1] - a[1]); } });
  assert.ok(ink[0] < ink[1] && ink[1] < ink[2] && ink[2] < ink[3], String(ink));
});
test('punto medio, contraste e invertir cambian el resultado', () => {
  const grad = x => x / N, black = o => image(grad, o).tone.reduce((a, b) => a + b, 0) / N / N;
  assert.ok(Math.abs(black({ mid: .3 }) - .3) < .02 && Math.abs(black({ mid: .7 }) - .7) < .02);
  assert.ok(Math.abs(black({ mid: .3, invert: true }) - .3) < .02);
  assert.equal(image((x, y) => (disc(100, 100, 8)(x, y) ? .6 : .55), { contrast: 0 }).tone.includes(1), false);
  assert.equal(image((x, y) => (disc(100, 100, 8)(x, y) ? .9 : .55), { contrast: .5 }).tone[100 * N + 100], 1);
});
test('imagen vacía o llena de ruido: no se cuelga', () => {
  for (const style of ['zigzag', 'contorno', 'relleno']) assert.equal(trace(image(() => 1), { style, size: SIZE, sep: 4, tolerance: 1 }).length, 0);
  let a = 1; const noise = image(() => (a = a * 16807 % 2147483647) / 2147483647, { smooth: 1 });
  for (const style of ['zigzag', 'contorno', 'relleno']) {
    const t = Date.now(); trace(noise, { style, size: 600, sep: 2, tolerance: .4 });
    assert.ok(Date.now() - t < 5000, `${style} ${Date.now() - t} ms`);
  }
});
