// Convierte un trazo dibujado en la pantalla en giros y avances para el robot.
// El rotulador va en el eje de giro, así que girar en el sitio no desplaza la punta.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function toSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy;
  const t = n ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / n)) : 0;
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

// Ramer-Douglas-Peucker: conserva los puntos que se apartan más que la tolerancia.
export function simplify(pts, tolerance) {
  const keep = new Set([0, pts.length - 1]), stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let far = 0, at = -1;
    for (let k = i + 1; k < j; k++) {
      const d = toSegment(pts[k], pts[i], pts[j]);
      if (d > far) { far = d; at = k; }
    }
    if (far > tolerance) { keep.add(at); stack.push([i, at], [at, j]); }
  }
  return pts.filter((_, k) => keep.has(k));
}

export function bounds(pts) {
  let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity;
  for (const p of pts) { x = Math.min(x, p[0]); r = Math.max(r, p[0]); y = Math.min(y, p[1]); b = Math.max(b, p[1]); }
  return { x, y, w: r - x, h: b - y };
}

export const MAX_MOVES = 200;
// size: lado mayor en mm. tolerance: detalle en mm. turnFactor: corrección de los giros.
// El robot empieza mirando hacia arriba. Giro positivo = izquierda.
export function plan(points, { size, tolerance = 1.5, turnFactor = 1, maxMoves = MAX_MOVES, minMove = 3 }) {
  const box = bounds(points), side = Math.max(box.w, box.h);
  if (!(side > 0)) return null;
  const k = size / side, mm = points.map(([x, y]) => [(x - box.x) * k, (y - box.y) * k]);
  let path;
  do { path = simplify(mm, tolerance); tolerance *= 1.3; } while (path.length > maxMoves + 1);
  let [x, y] = path[0], heading = 90, owed = 0;
  const moves = [], route = [[x, y]];
  path.slice(1).forEach((target, i, all) => {
    // Se apunta desde donde acaba de verdad, para que los redondeos no se acumulen.
    const mmLeft = Math.round(dist([x, y], target));
    if (mmLeft < minMove && (i < all.length - 1 || mmLeft < 1)) return;
    const want = Math.atan2(y - target[1], target[0] - x) * 180 / Math.PI;
    const turn = Math.round(((want - heading) % 360 + 540) % 360 - 180);
    heading += turn;
    const exact = turn * turnFactor + owed, sent = Math.round(exact);
    owed = exact - sent;
    x += mmLeft * Math.cos(heading * Math.PI / 180);
    y -= mmLeft * Math.sin(heading * Math.PI / 180);
    moves.push([sent, mmLeft]); route.push([x, y]);
  });
  // De vuelta a las coordenadas de la pantalla, para enseñar lo que dibujará.
  const screen = route.map(p => [p[0] / k + box.x, p[1] / k + box.y]);
  return moves.length ? { moves, route: screen, width: box.w * k, height: box.h * k, length: moves.reduce((s, m) => s + m[1], 0) } : null;
}
