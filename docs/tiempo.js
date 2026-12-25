// Aprende cuánto tarda el robot en cada giro y avance, y calcula cuánto durará un dibujo.
// Por cada velocidad guarda las sumas de una recta: segundos = fijo + ritmo × (grados o mm).
export const CALIBRATION = [
  [0, 100], [-90, 100], [-90, 100], [-90, 100], [-90, 50], [-90, 50], [-90, 50], [-90, 50], [-90, 20], [-90, 20], [-90, 20], [-90, 20],
  [0, 30], [-30, 10], [60, 10], [-60, 10], [60, 10], [-30, 5], [-150, 10], [150, 5],
];
const add = (s = [0, 0, 0, 0, 0], x, y) => {
  if (s[0] > 1000) s = s.map(v => v / 2); // lo reciente pesa más
  return [s[0] + 1, s[1] + x, s[2] + y, s[3] + x * x, s[4] + x * y];
};
const line = s => {
  if (!s || s[0] < 5) return null;
  const [n, x, y, xx, xy] = s, spread = n * xx - x * x;
  if (spread < 0.04 * x * x) return null; // todos casi iguales: no se distingue lo fijo de lo variable
  const k = Math.max(0, (n * xy - x * y) / spread), fixed = (y - k * x) / n;
  return fixed < 0 ? [0, xy / xx] : [fixed, k];
};
export function learn(pace, v, kind, amount, seconds) {
  const now = pace[v] ?? {};
  return { ...pace, [v]: { ...now, [kind]: add(now[kind], Math.abs(amount), seconds) } };
}
// Segundos que tardarán los tramos, o null si aún no hay medidas.
export function estimate(pace, moves, v) {
  const near = Object.keys(pace).map(Number).filter(k => line(pace[k].turn) && line(pace[k].go))
    .sort((a, b) => Math.abs(Math.log(a / v)) - Math.abs(Math.log(b / v)))[0];
  if (!near) return null;
  const turn = line(pace[near].turn), go = line(pace[near].go), k = near / v;
  return moves.reduce((s, [t, mm]) => s + (t ? turn[0] + turn[1] * k * Math.abs(t) : 0) + go[0] + go[1] * k * mm, 0);
}
export function duration(s) {
  if (s < 90) return `${Math.max(5, Math.round(s / 5) * 5)} s`;
  const min = Math.round(s / 60);
  return min < 90 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}
