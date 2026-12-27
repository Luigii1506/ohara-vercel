// Reglas de «El expreso del tesoro», sin nada de dibujo. Misma semilla + mismos movimientos = misma partida: el servidor la repite para
// saber cuántos berries juntó y si de verdad se ganó la carta, y el live la ve igual. SOLO sumas, restas, multiplicar, dividir y
// floor/abs/min/max/imul (sin/pow/sqrt cambian entre navegadores). Cambiar algo aquí cambia las repeticiones: se hace una versión nueva.
//
// Dos formas de jugar (dueño 2026-12-26: «deja las dos formas y cada una con su dificultad»):
//   CLASICO (versión 4, tren-clasico.js): la vía se elige antes de cada cruce y ahí cambia. Ahí mismo viven las versiones 1 a 3, de antes.
//   LIBRE (versión 5, este archivo): el tren cambia de vía AL INSTANTE con un brinco y también salta.
//   · Movimientos: −1 izquierda · 1 derecha · SALTO brinca · SALIDA se salió de la página a media partida (cuesta un farol).
//   · La distancia se arma por FILAS de tres vías. Siempre hay un camino (`path`) que se mueve máximo una vía entre fila y fila; en él solo
//     puede haber algo bajo (`tope`) que se brinca, y nunca dos brincos más seguidos de lo que tarda uno.
//   · Lo que separa una fila de otra es TIEMPO, no distancia: así la velocidad se siente y la dificultad la decide la curva (`DIF`).
//   · Cola (Rocketman): TURBO segundos rompiendo todo lo que estorba y jalando las monedas de las tres vías.
import * as V from "./tren-clasico.js";
export const DT = 1 / 60, LANE = 2.5, VIDAS = 3, SALIDA = 9, SALTO = 2, CLASICO = 4, LIBRE = 5, MONEDAS = 10;
/** Cuadros: cambiar de vía · en el aire · qué tan antes vale pedir el siguiente brinco. ALTO = lo más alto (metros). */
export const HOP = 10, AIRE = 38, ANTES = 10, ALTO = 2.2, TURBO = 4.2;
const CABE = 1.15, BAJO = 0.8; // de cerca de cuánto pega (metros a los lados) y qué tan alto hay que ir para librar lo bajo
/** Qué tan largo es cada estorbo sobre la vía (antes de `at`, después de `at`). */
const LARGO = { tope: [0.5, 0.5], roca: [1, 1], cangrejo: [0.6, 2.6], bomba: [0.7, 0.7] };
/**
 * Dificultad que elige el dueño: vel = [al salir, cuánto sube, qué tan lejos llega, sin límite] · gap = segundos entre filas [al salir, al
 * final, qué tan lejos] · lleno = qué tan seguido se tapan las otras dos vías [al salir, al final] · mueve = qué tan seguido cambia el camino
 * · salta = brincos obligados · farol/cola = metros entre uno y otro.
 */
const DIF = {
  1: { vel: [16, 17, 1300, 700], gap: [1.05, 0.5, 900], lleno: [0.45, 0.92], mueve: [0.5, 0.75], salta: 0.2, farol: 850, cola: 620 },
  2: { vel: [18, 20, 1050, 480], gap: [0.88, 0.4, 720], lleno: [0.55, 0.95], mueve: [0.58, 0.82], salta: 0.24, farol: 1150, cola: 760 },
  3: { vel: [20, 23, 850, 340], gap: [0.74, 0.33, 560], lleno: [0.65, 0.98], mueve: [0.64, 0.88], salta: 0.28, farol: 1600, cola: 900 },
  4: { vel: [22, 27, 700, 250], gap: [0.62, 0.28, 420], lleno: [0.75, 1], mueve: [0.7, 0.92], salta: 0.32, farol: 2300, cola: 1100 },
};
/** La ruta de la carta (un premio de verdad): filas seguidas sin chocar · segundos entre filas · cuántos segundos adelante se ve. */
export const RUTA = { 1: { filas: 22, gap: 0.48, ve: 1.5 }, 2: { filas: 32, gap: 0.38, ve: 1.15 }, 3: { filas: 44, gap: 0.31, ve: 0.95 } };
const PRIMERA = 420, OTRA = 620, HORIZONTE = 200;

/** Dónde empieza la zona (= nivel) n: 0, 432, 960, 1584… cada una más larga, porque se va más rápido. Siempre múltiplo de 48. */
export const inicioZona = (n) => 48 * n * (n + 8);
export const zonaEn = (d) => { let n = 0; while (inicioZona(n + 1) <= d) n++; return n; };
const mix = ([a, b], f) => a + (b - a) * f, soft = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const velocidad = (d, dif = 3) => { const [a, b, c, e] = DIF[dif].vel; return a + (b * d) / (d + c) + d / e; };
const separa = (d, dif) => { const [a, b, c] = DIF[dif].gap; return Math.max(0.23, b + ((a - b) * c) / (d + c) - d / 60000); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** level: 1–3 = hay una carta de verdad en juego; 0 = no hay (nunca sale la vía dorada). `chances` solo lo usa la versión 1. */
export function createRun(seed, level = 0, chances = 1, v = LIBRE, dif = 3) {
  if (!(v >= 5)) return V.createRun(seed, level, chances, v, dif);
  const s = {
    v: 5, seed, level: RUTA[level] ? level : 0, dif: DIF[dif] ? dif : 3, rand: rng(seed), tick: 0, dist: 0, speed: 8, over: false, events: [], log: [],
    lane: 0, x: 0, from: 0, hop: HOP, air: -1, y: 0, wish: 0, // dónde va
    lives: VIDAS, coins: 0, berries: 0, hurt: 0, turbo: 0, nivel: 1,
    rows: [], next: 40, path: 1, left: 3, fig: null, since: 9, busy: [0, 0, 0], attack: 3, lamp: 500, cola: 330, // cómo se arma la vía
    gate: Infinity, route: null, won: false, tries: 0,
  };
  if (s.level) s.gate = PRIMERA + Math.floor(s.rand() * 90);
  return s;
}

// ---------- Armar la vía ----------
/** Monedas en una vía, terminando en `to`. */
const fila = (row, s, lane, n, to, step) => { for (let i = 0; i < n; i++) row.items.push({ type: "berry", lane, at: to - (n - 1 - i) * step, y: 0, got: false }); };
/** La figura que sigue: cuántas filas y con qué humor. */
function figura(s, f) {
  const r = s.rand, L = s.nivel;
  if (--s.attack <= 0) { s.attack = Math.max(2, 5 - Math.floor(L / 3)) + Math.floor(r() * 2); return { tipo: "bombas", n: 5 + Math.min(7, L) }; }
  const x = r();
  if (x < 0.2) return { tipo: "zigzag", n: 4 + Math.floor(r() * (2 + f * 4)) };
  if (x < 0.38) return { tipo: "trenes", n: 3 + Math.floor(r() * 3) };
  if (x < 0.55) return { tipo: "brincos", n: 3 + Math.floor(r() * (1 + f * 3)) };
  return { tipo: "suelta", n: 4 + Math.floor(r() * 3) };
}
function arma(s) {
  const r = s.rand, c = DIF[s.dif], at = s.next, sp = velocidad(at, s.dif), f = at / (at + 1400), row = { at, block: [null, null, null], items: [], witch: false, gate: -1, route: false, seen: false };
  const tapa = (l, type) => { row.block[l] = { type, hit: false }; };
  const tira = Math.max(1.9, sp * 0.1);
  s.rows.push(row);
  if (s.route) { // la tormenta: una sola vía libre por fila y hay que brincar de vez en cuando
    const q = RUTA[s.level], R = s.route; row.route = row.witch = true; R.made++; const last = R.made >= R.filas;
    const near = [s.path - 1, s.path + 1].filter((l) => l >= 0 && l < 3); if (r() < 0.82) s.path = near[Math.floor(r() * near.length)];
    for (let l = 0; l < 3; l++) if (l !== s.path) tapa(l, r() < 0.55 ? "bomba" : "roca");
    s.since += q.gap; if (!last && s.since > 1 && r() < 0.28) { tapa(s.path, "tope"); s.since = 0; }
    if (last) { row.items.push({ type: "premio", lane: s.path, at: at + 5, y: 0, got: false }); R.last = at; s.next = Infinity; return; }
    s.next += R.sp * q.gap; return;
  }
  if (at >= s.gate) { // el desvío: la vía dorada lleva a la carta; otra, un cofre
    row.gate = Math.floor(r() * 3); row.witch = true; const rich = (row.gate + 1 + Math.floor(r() * 2)) % 3; fila(row, s, rich, 5, at - tira, tira); row.items.push({ type: "tesoro", lane: rich, at, y: 0, got: false });
    s.gate = at + OTRA; s.left = 0; s.fig = null; s.next += sp * 2; s.since = 9; return;
  }
  if (!s.fig || s.left <= 0) { s.fig = figura(s, f); s.left = s.fig.n; row.start = s.fig.tipo; }
  const tipo = s.fig.tipo, gap = separa(at, s.dif); s.left--; row.witch = tipo === "bombas";
  // El camino
  const move = tipo === "zigzag" ? 0.95 : tipo === "brincos" ? 0.25 : mix(c.mueve, f);
  if (r() < move) { const near = [s.path - 1, s.path + 1].filter((l) => l >= 0 && l < 3); s.path = near[Math.floor(r() * near.length)]; }
  const lleno = tipo === "zigzag" || tipo === "brincos" ? 0.95 : mix(c.lleno, f); s.since += gap;
  const jump = s.since > 1.05 && s.busy[s.path] <= at && r() < (tipo === "brincos" ? 0.9 : c.salta * (0.4 + f)); if (jump) { tapa(s.path, "tope"); s.since = 0; }
  const full = jump && r() < 0.4; // de lado a lado: a fuerza se brinca
  let any = jump;
  for (let l = 0; l < 3; l++) if (l !== s.path) {
    if (full) { if (s.busy[l] <= at) tapa(l, "tope"); continue; }
    if (!(r() < lleno)) continue; any = true;
    if (s.busy[l] > at) { if (tipo === "bombas") tapa(l, "bomba"); continue; } // por ahí viene un tren: no puede haber algo tirado
    const x = r(), type = tipo === "bombas" ? "bomba" : x < (tipo === "trenes" ? 0.85 : 0.22 + 0.2 * f) && s.gate - at > 90 ? "cangrejo" : x < 0.72 ? "roca" : "tope";
    if (type === "cangrejo") s.busy[l] = at + 58; tapa(l, type);
  }
  if (!any) { const l = (s.path + 1 + Math.floor(r() * 2)) % 3; if (s.busy[l] <= at) tapa(l, tipo === "bombas" ? "bomba" : "roca"); } // ninguna fila vacía
  // Monedas: van por el camino y enseñan por dónde; las de una vía tapada son la tentación.
  const n = Math.max(3, Math.min(6, Math.floor((sp * gap * 0.62) / tira)));
  if (jump) { const w = (sp * AIRE) / 60; for (let i = 0; i < 5; i++) { const p = 0.18 + i * 0.16; row.items.push({ type: "berry", lane: s.path, at: at + (p - 0.5) * w, y: 4 * ALTO * p * (1 - p), got: false }); } }
  else if (r() < 0.62) fila(row, s, s.path, n, at + tira, tira);
  s.next += sp * gap * (0.94 + r() * 0.16);
  if (s.left <= 0) { // fin de la figura: un respiro, y ahí salen los premios
    const w = sp * (0.55 + 0.5 * (1 - f)), mid = s.next - sp * gap * 0.4 + w * 0.5, put = (type) => row.items.push({ type, lane: Math.floor(r() * 3), at: mid, y: 0, got: false });
    s.next += w;
    if (at > s.lamp) { put("farol"); s.lamp = at + c.farol * (1 + 0.12 * s.nivel); } else if (at > s.cola && s.gate - at > 260) { put("cola"); s.cola = at + c.cola * (0.9 + r() * 0.4); } else if (r() < 0.3) put("tesoro");
  }
}
/** Lo que sigue se vuelve a armar desde más adelante (empieza o acaba la tormenta). */
function rebuild(s, secs) { s.rows = s.rows.filter((row) => row.at <= s.dist); s.next = s.dist + s.speed * secs; s.path = s.lane + 1; s.fig = null; s.left = 0; s.since = 9; s.busy = [0, 0, 0]; s.attack = Math.max(s.attack, 2); }
function endRoute(s, won) { s.route = null; s.won = won; s.gate = won ? Infinity : s.dist + OTRA + 160 * s.tries; rebuild(s, 2.2); s.cola = Math.max(s.cola, s.dist + 200); s.events.push({ type: "ruta-fin", won }); }
function lose(s) { s.lives--; s.hurt = 1.9; s.turbo = 0; if (s.route) endRoute(s, false); if (s.lives <= 0) { s.over = true; s.events.push({ type: "fin" }); } }
const gana = (s, n) => { s.coins += n; s.berries = Math.floor(s.coins / MONEDAS); };

// ---------- Mover ----------
export function steer(s, dir) {
  if (s.v < 5) return V.steer(s, dir); if (s.over) return;
  s.log.push([s.tick, dir]);
  if (dir === SALIDA) { s.events.push({ type: "salida" }); return lose(s); }
  if (dir === SALTO) { if (s.air < 0) brinca(s); else s.wish = AIRE - s.air <= ANTES ? 1 : 0; return; }
  if (Math.abs(s.lane + dir) > 1) { s.events.push({ type: "tope-lado", dir }); return; }
  // Por un pelo: se quitó cuando ya casi lo tenía encima.
  if (s.hurt <= 0 && s.turbo <= 0) for (const row of s.rows) { const b = row.block[s.lane + 1], far = row.at - s.dist; if (far > 0 && far < s.speed * 0.3 && b && !b.hit && b.type !== "tope") { b.near = true; } }
  s.from = s.x; s.lane += dir; s.hop = 0; s.events.push({ type: "cambio", dir });
}
function brinca(s) { s.air = 0; s.wish = 0; s.events.push({ type: "salto" }); }
/** Metros a los lados en la distancia d (solo sirve cerca de donde va). */
export const xAt = (s, d) => (s.v < 5 ? V.xAt(s, d) : s.x * LANE);
export const routeAt = (s, d) => (s.v < 5 ? V.routeAt(s, d) : s.lane * LANE);

export function step(s) {
  if (s.v < 5) return V.step(s);
  s.events.length = 0; if (s.over) return s; s.tick++;
  // Velocidad
  const base = velocidad(s.dist, s.dif), want = s.hurt > 1 ? base * 0.45 : s.turbo > 0 ? base * 1.4 : s.route ? s.route.sp : base;
  s.speed += (want - s.speed) * (s.hurt > 1 ? 0.2 : s.turbo > 0 ? 0.12 : 0.05); s.hurt = Math.max(0, s.hurt - DT);
  if (s.turbo > 0 && (s.turbo -= DT) <= 0) { s.turbo = 0; s.hurt = Math.max(s.hurt, 0.7); s.events.push({ type: "turbo-fin" }); }
  const before = s.dist; s.dist += s.speed * DT; const d = s.dist;
  if (s.hop < HOP) { s.hop++; s.x = s.from + (s.lane - s.from) * soft(s.hop / HOP); }
  if (s.air >= 0) { s.air++; const p = s.air / AIRE; s.y = 4 * ALTO * p * (1 - p); if (s.air >= AIRE) { s.air = -1; s.y = 0; s.events.push({ type: "cae" }); if (s.wish) brinca(s); } }
  // Vía
  while (s.next < d + HORIZONTE) arma(s);
  while (s.rows.length && s.rows[0].at < d - 40) s.rows.shift();
  while (inicioZona(s.nivel) <= d) { s.events.push({ type: "zona", zone: s.nivel % 3 }); s.nivel++; s.events.push({ type: "nivel", n: s.nivel }); }
  const X = s.x * LANE;
  for (let i = 0; i < s.rows.length; i++) {
    const row = s.rows[i]; if (row.at > d + s.speed * 3 + 30) break;
    if (!row.seen && row.at - d < s.speed * 2.6) { row.seen = true; if (row.gate >= 0) s.events.push({ type: "aviso", lane: row.gate }); else if (row.start === "bombas") s.events.push({ type: "bruja" }); }
    for (const it of row.items) {
      if (it.got || d < it.at || before > it.at + 1) continue; const mag = s.turbo > 0 && it.type !== "premio";
      if (!mag && (Math.abs(X - (it.lane - 1) * LANE) > 1.3 || Math.abs(s.y - it.y) > (it.type === "berry" ? 1.25 : 2.4))) continue; it.got = true;
      if (it.type === "farol") s.lives = Math.min(VIDAS, s.lives + 1); else if (it.type === "cola") { s.turbo = TURBO; } else if (it.type !== "premio") gana(s, it.type === "tesoro" ? 10 : 1);
      s.events.push({ type: it.type, item: it }); if (it.type === "premio") { endRoute(s, true); return s; }
    }
    if (row.gate >= 0 && before < row.at && d >= row.at) {
      if (Math.abs(X - (row.gate - 1) * LANE) < 1.3) { const q = RUTA[s.level], sp = Math.min(base * 1.25, base + 9); s.tries++; s.turbo = 0; s.route = { filas: q.filas + 3 * (s.tries - 1), made: 0, sp, from: d }; rebuild(s, 0); s.next = d + sp * 1.9; s.events.push({ type: "ruta" }); }
      else s.events.push({ type: "paso" }); break;
    }
    for (let l = 0; l < 3; l++) {
      const b = row.block[l]; if (!b || b.hit) continue; const [a, z] = LARGO[b.type];
      if (d < row.at - a || before > row.at + z) { if (b.near && before > row.at + z) { b.near = false; gana(s, 2); s.events.push({ type: "pelo" }); } continue; }
      if (Math.abs(X - (l - 1) * LANE) > CABE || (b.type === "tope" && s.y > BAJO)) continue;
      if (s.turbo > 0) { b.hit = b.smash = true; gana(s, 2); s.events.push({ type: "rompe", block: b, lane: l, at: row.at }); continue; }
      if (s.hurt > 0) continue;
      b.hit = true; s.events.push({ type: "choque", block: b, lane: l, at: row.at }); lose(s); return s;
    }
  }
  return s;
}
/** Repite una partida guardada hasta el cuadro `ticks` (o hasta que se acabe). */
export function replay({ seed, level, chances, v = 1, dif = 3 }, log, ticks) { const s = createRun(seed, level, chances, v, dif); let i = 0; for (;;) { while (i < log.length && log[i][0] === s.tick) steer(s, log[i++][1]); if (s.over || s.tick >= ticks) return s; step(s); } }

// ---------- Para dibujar cualquier versión igual ----------
/** Lo que hay en la vía: [{ at, block, items, witch, gate, route }]. */
export const filas = (s) => (s.v >= 5 ? s.rows : (s.tramos.forEach((t) => (t.at ??= t.k * V.TRAMO + V.CHOQUE)), s.tramos));
export const zona = (s, d) => (s.v >= 5 ? zonaEn(Math.max(0, d)) % 3 : V.zoneOf(d / V.TRAMO));
/** Dónde empiezan las zonas que se ven entre `a` y `b`: [[distancia, zona]]. */
export function puertas(s, a, b) { const out = []; for (let n = 1; ; n++) { const d = s.v >= 5 ? inicioZona(n) : n * V.ZONA * V.TRAMO; if (d >= b) return out; if (d > a) out.push([d, n % 3]); } }
export const avanceRuta = (s) => { const r = s.route; if (!r) return 0; if (s.v < 5) return (s.k + 1 - r.from) / (r.last - r.from + 1); const len = r.sp * (1.9 + (r.filas - 1) * RUTA[s.level].gap); return (s.dist - r.from) / len; };
/** Hasta dónde se ve en la tormenta (metros). */
export const veRuta = (s) => (s.v >= 5 ? RUTA[s.level].ve * (s.route?.sp ?? s.speed) : V.RUTA[s.level].see);
/** Clásico: dónde está el siguiente cruce y dónde termina de cambiar. */
export const cruce = (s) => { const a = (s.k + 1) * V.TRAMO; return [a, a + V.CRUCE]; };
