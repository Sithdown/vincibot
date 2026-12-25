import test from 'node:test';
import assert from 'node:assert/strict';
import { CALIBRATION, learn, estimate, duration } from '../docs/tiempo.js';

let a = 1; const noise = () => ((a = a * 16807 % 2147483647) / 2147483647 - .5) * .1;
const turnTime = (t, v) => .35 + Math.abs(t) * .4 / v, goTime = (mm, v) => .3 + mm * .3 / v;
const real = (moves, v) => moves.reduce((s, [t, mm]) => s + (t ? turnTime(t, v) : 0) + goTime(mm, v), 0);
const run = (moves, v, pace = {}) => {
  for (const [t, mm] of moves) {
    if (t) pace = learn(pace, v, 'turn', t, turnTime(t, v) + noise());
    pace = learn(pace, v, 'go', mm, goTime(mm, v) + noise());
  }
  return pace;
};
const picture = Array.from({ length: 700 }, (_, i) => [(i * 37 % 300) - 150, 2 + i % 9]);
test('tras calibrar acierta la duración a esa velocidad y a otras', () => {
  const pace = JSON.parse(JSON.stringify(run(CALIBRATION, 40)));
  for (const v of [20, 40, 80]) assert.ok(Math.abs(estimate(pace, picture, v) / real(picture, v) - 1) < .1, `${v}`);
});
test('sin medidas suficientes no inventa', () => {
  assert.equal(estimate({}, picture, 40), null);
  assert.equal(estimate(run([[90, 100], [90, 100], [90, 100], [90, 100], [90, 100], [90, 100]], 40), picture, 40), null);
});
test('se adapta si el robot pasa a ir más lento', () => {
  let pace = run(CALIBRATION, 40);
  for (let i = 0; i < 6; i++) for (const [t, mm] of picture) { pace = learn(pace, 40, 'turn', t, 2 * turnTime(t, 40)); pace = learn(pace, 40, 'go', mm, 2 * goTime(mm, 40)); }
  assert.ok(Math.abs(estimate(pace, picture, 40) / real(picture, 40) - 2) < .15);
});
test('duraciones legibles', () => assert.deepEqual([2, 43, 200, 7300].map(duration), ['5 s', '45 s', '3 min', '2 h 2 min']));
