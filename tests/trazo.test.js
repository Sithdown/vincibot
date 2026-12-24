import test from 'node:test';
import assert from 'node:assert/strict';
import { plan, bounds } from '../docs/trazo.js';

const drive = moves => {
  let x = 0, y = 0, h = Math.PI / 2; const at = [[0, 0]];
  for (const [t, d] of moves) { h += t * Math.PI / 180; x += d * Math.cos(h); y += d * Math.sin(h); at.push([x, y]); }
  return at; // y hacia arriba
};
test('cuadrado: giros y lados exactos', () => {
  const p = plan([[10, 90], [10, 10], [90, 10], [90, 90], [10, 90]], { size: 100 });
  assert.deepEqual(p.moves, [[0, 100], [-90, 100], [-90, 100], [-90, 100]]);
});
test('un círculo dibujado con el dedo se cierra y tiene el tamaño pedido', () => {
  const pts = Array.from({ length: 300 }, (_, i) => [200 + 80 * Math.cos(i / 299 * 2 * Math.PI), 200 + 80 * Math.sin(i / 299 * 2 * Math.PI)]);
  for (const size of [50, 150, 400]) {
    const at = drive(plan(pts, { size }).moves), b = bounds(at);
    assert.ok(Math.hypot(...at.at(-1)) < 2, `cierra (${at.at(-1)})`);
    assert.ok(Math.abs(b.w - size) < 6 && Math.abs(b.h - size) < 6, `${b.w} x ${b.h}`);
  }
});
test('garabato largo: órdenes enteras, giro corto y recorrido fiel', () => {
  let a = 1; const rnd = () => (a = a * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 50; n++) {
    let x = 0, y = 0, h = 0;
    const pts = Array.from({ length: 1500 }, () => { h += (rnd() - .5) * .5; return [x += 2 * Math.cos(h), y += 2 * Math.sin(h)]; });
    const size = 200, p = plan(pts, { size }), b = bounds(pts), k = size / Math.max(b.w, b.h);
    assert.ok(p.moves.length <= 200);
    for (const [t, d] of p.moves) assert.ok(Number.isInteger(t) && Number.isInteger(d) && Math.abs(t) <= 180 && d >= 1);
    const end = drive(p.moves).at(-1);
    assert.ok(Math.hypot(end[0] - (pts.at(-1)[0] - pts[0][0]) * k, end[1] + (pts.at(-1)[1] - pts[0][1]) * k) < 3);
  }
});
test('la corrección de giro no acumula redondeos', () => {
  const pts = Array.from({ length: 200 }, (_, i) => [Math.cos(i / 199 * 2 * Math.PI), Math.sin(i / 199 * 2 * Math.PI)]);
  const sum = f => plan(pts, { size: 200, turnFactor: f }).moves.slice(1).reduce((s, m) => s + m[0], 0);
  assert.ok(Math.abs(sum(1.05) - sum(1) * 1.05) <= 1.5);
});
test('un toque sin arrastrar no es un dibujo', () => assert.equal(plan([[5, 5]], { size: 100 }), null));
