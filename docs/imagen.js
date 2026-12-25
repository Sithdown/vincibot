// Convierte una imagen en un solo trazo continuo, para dibujarla sin levantar el rotulador.
import { simplify } from './trazo.js?v=6';

function blur(src, w, h, r) {
  if (r < 1) return src;
  const pass = (a, n, m, at) => { // media móvil a lo largo de n, repitiendo los bordes
    const out = new Float32Array(a.length);
    for (let j = 0; j < m; j++) {
      const get = i => a[at(Math.max(0, Math.min(n - 1, i)), j)];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += get(i);
      for (let i = 0; i < n; i++) { out[at(i, j)] = sum / (2 * r + 1); sum += get(i + r + 1) - get(i - r); }
    }
    return out;
  };
  return pass(pass(src, w, h, (i, j) => j * w + i), h, w, (i, j) => i * w + j);
}

// gray: 0 negro … 1 blanco. mid: 0-1, lo más oscuro que esto queda negro. contrast: 0-1, realza
// cada zona frente a lo que la rodea. Devuelve la oscuridad y el tono (0 blanco … tones-1 negro).
export function posterize(gray, w, h, { contrast = 0.3, mid = 0.5, tones = 2, invert = false, smooth = 1 }) {
  const v = blur(invert ? gray.map(x => 1 - x) : gray, w, h, smooth);
  const r = Math.round(Math.max(w, h) / 10), around = blur(blur(v, w, h, r), w, h, r), gain = 2 ** (3 * contrast);
  const dark = v.map((x, i) => 0.5 + gain * (mid - x + 2 * contrast * (around[i] - x)));
  return { w, h, tones, dark, tone: Uint8Array.from(dark, x => Math.max(0, Math.min(tones - 1, Math.ceil(x * tones) - 1))) };
}

// Bordes cerrados de las zonas que superan t (marching squares). Fuera de la imagen cuenta como blanco.
export function contours(field, w, h, t) {
  const W = w + 2, at = (x, y) => x < 1 || y < 1 || x > w || y > h ? Math.min(0, t - 0.01) : field[(y - 1) * w + x - 1];
  const next = new Map(), point = new Map();
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) {
    const c = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], v = c.map(p => at(...p)), on = v.map(a => a > t);
    if (on.every(a => a === on[0])) continue;
    const id = [2 * (y * W + x), 2 * (y * W + x + 1) + 1, 2 * ((y + 1) * W + x), 2 * (y * W + x) + 1];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (!on[i] || on[j]) continue;
      let k = (i + 3) % 4;
      while (on[k]) k = (k + 3) % 4;
      next.set(id[i], id[k]);
      const f = (v[i] - t) / (v[i] - v[j]);
      point.set(id[i], [c[i][0] + f * (c[j][0] - c[i][0]) - 0.5, c[i][1] + f * (c[j][1] - c[i][1]) - 0.5]);
    }
  }
  const loops = [];
  for (const [start] of next) {
    if (!point.has(start)) continue;
    const loop = [];
    for (let e = start; point.has(e); e = next.get(e)) { loop.push(point.get(e)); point.delete(e); }
    loops.push(loop);
  }
  return loops;
}

// Distancia de cada píxel de la zona al blanco más cercano (8SSED: aproximación casi exacta).
export function depth(inside, w, h) {
  const W = w + 2, H = h + 2, dx = new Int16Array(W * H), dy = new Int16Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside[y * w + x]) dx[(y + 1) * W + x + 1] = 9999;
  const look = (i, ox, oy) => {
    const j = i + oy * W + ox, nx = dx[j] + Math.abs(ox), ny = dy[j] + Math.abs(oy);
    if (nx * nx + ny * ny < dx[i] ** 2 + dy[i] ** 2) { dx[i] = nx; dy[i] = ny; }
  };
  const sweep = (y, s) => {
    for (let x = 1; x <= w; x++) { const i = y * W + x; look(i, -1, 0); look(i, 0, s); look(i, -1, s); look(i, 1, s); }
    for (let x = w; x >= 1; x--) look(y * W + x, 1, 0);
  };
  for (let y = 1; y <= h; y++) sweep(y, -1);
  for (let y = h; y >= 1; y--) sweep(y, 1);
  return Float32Array.from({ length: w * h }, (_, i) => { const j = ((i / w | 0) + 1) * W + i % w + 1; return Math.hypot(dx[j], dy[j]); });
}

const gap = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
const around = loop => loop.reduce((s, p, i) => s + Math.sqrt(gap(p, loop[(i + 1) % loop.length])), 0);

// Une los bordes con los puentes más cortos (árbol mínimo). Cada puente se recorre de ida y vuelta
// por la misma línea, así que todo sale en un solo trazo.
export function join(loops, step) {
  if (!loops.length) return [];
  step = Math.max(step, loops.reduce((s, l) => s + around(l), 0) / 3000);
  const nodes = loops.map(loop => ({ kids: [], pts: loop.flatMap((p, i) => {
    const q = loop[(i + 1) % loop.length], n = Math.max(1, Math.ceil(Math.sqrt(gap(p, q)) / step));
    return Array.from({ length: n }, (_, k) => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
  }) }));
  const root = nodes.reduce((a, b) => (b.pts.length > a.pts.length ? b : a));
  const left = new Set(nodes); left.delete(root);
  for (const n of left) n.best = Infinity;
  for (let last = root; left.size;) {
    let near = null;
    for (const n of left) {
      last.pts.forEach((p, i) => n.pts.forEach((q, j) => { const d = gap(p, q); if (d < n.best) { n.best = d; n.link = [last, i, j]; } }));
      if (!near || n.best < near.best) near = n;
    }
    left.delete(near); near.link[0].kids.push(near); last = near;
  }
  const path = [], stack = [{ n: root, start: 0, k: 0, kids: null }];
  while (stack.length) {
    const s = stack.at(-1), { pts, kids } = s.n;
    if (s.k > pts.length) { stack.pop(); continue; }
    const i = (s.start + s.k) % pts.length;
    s.kids ??= s.k < pts.length ? kids.filter(c => c.link[1] === i) : [];
    path.push(pts[i]);
    const c = s.kids.pop();
    if (c) stack.push({ n: c, start: c.link[2], k: 0, kids: null });
    else { s.k++; s.kids = null; }
  }
  return path;
}

// Recorre la imagen por líneas, de ida y vuelta. Cuanto más oscuro, más alto el zigzag.
function zigzag({ w, h, tones, tone }, mm, sep) {
  const half = Math.max(2, sep * 0.4), path = [];
  let back = false;
  for (let y = sep / 2; y < h * mm; y += sep) {
    const row = [];
    for (let x = half / 2; x < w * mm; x += half) row.push([x, tone[Math.min(h - 1, y / mm | 0) * w + Math.min(w - 1, x / mm | 0)]]);
    const first = row.findIndex(c => c[1]);
    if (first < 0) continue; // nada que dibujar en esta línea
    const line = row.slice(first, row.findLastIndex(c => c[1]) + 1)
      .map(([x, t], i) => [x, y + (i % 2 ? 1 : -1) * sep * 0.45 * t / (tones - 1)]);
    path.push(...(back ? line.reverse() : line)); back = !back;
  }
  return path.map(p => [p[0] / mm, p[1] / mm]);
}

// Devuelve el trazo en píxeles de la imagen. size: lado mayor en mm. sep: separación entre líneas en mm.
export function trace(image, { style, size, sep, tolerance }) {
  const { w, h, tones, dark } = image, mm = size / Math.max(w, h);
  if (style === 'zigzag') return zigzag(image, mm, sep);
  let loops = [];
  if (style === 'relleno') {
    loops = contours(dark, w, h, 0.5);
    const deep = depth(dark.map(x => (x > 0.5 ? 1 : 0)), w, h), max = deep.reduce((a, b) => Math.max(a, b), 0);
    for (let d = sep / mm + 0.5; d < max; d += sep / mm) loops.push(...contours(deep, w, h, d));
  } else for (let k = 1; k < tones; k++) loops.push(...contours(dark, w, h, k / tones));
  loops = loops.filter(l => around(l) * mm >= Math.max(6, 8 * tolerance)) // motas
    .map(l => simplify([...l, l[0]], tolerance / mm).slice(0, -1)).filter(l => l.length > 2);
  return join(loops, 3 / mm);
}
