// Reglas CLÁSICAS de «El expreso del tesoro»: la vía se elige antes de cada cruce (versión 4 = la que se juega; 1 a 3 = partidas de antes). NO tocar:
// la repite para saber cuántos berries juntó y si de verdad se ganó la carta, y el live la ve igual.
// Versión 2 (dueño 2026-12-26: «llega un punto donde no sube la velocidad y se hace monótono… y no des tantas berries»):
// niveles sin límite (cada NIVEL tramos: más rápido, más peligros, menos faroles), 10 monedas = 1 berry y la vía dorada
// vuelve aunque pierdas la ruta (más larga cada vez). Una partida guardada sin `v` es de la versión 1 y se repite igual.
// Versión 3 (dueño 2026-12-26: «debe ser difícil, no jugar eternamente»): lo mismo con la curva mucho más empinada (DIF[3]).
// Versión 4 (dueño 2026-12-26: «todos con varios niveles de dificultad»): las reglas de la 3 y el dueño elige la curva en Studio
// (`dif` 1 Fácil · 2 Normal · 3 Difícil = la de la v3 · 4 Extremo). Va en `setup.dif`.
export const DT = 1 / 60, LANE = 2.5, TRAMO = 36, CRUCE = 10, CHOQUE = 24, VIDAS = 3, ZONA = 12; // tramos por zona
export const NOMBRES = ["puerto", "selva", "cueva"];
/**
 * La ruta de la carta (lleva un premio de verdad). len: tramos seguidos sin chocar · boost: cuánto más rápido · see: hasta
 * dónde se ve en la tormenta · late: qué tantos peligros caen a última hora.
 */
export const RUTA = { 1: { len: 7, boost: 1.45, see: 92, late: 0.2 }, 2: { len: 9, boost: 1.75, see: 68, late: 0.45 }, 3: { len: 12, boost: 2, see: 56, late: 0.7 } };
const PRIMERA = 9, OTRA = 14; // en qué tramo sale la primera vía dorada y cada cuántos vuelve
export const SALIDA = 9; // en el registro: salió de la página a media partida
/** Versión de las reglas para las partidas nuevas (va en su `setup.v`). */
export const VERSION = 4;
/** Monedas por berry · cuánto más rápido va la ruta como máximo (v2 en adelante). */
export const MONEDAS = 10, RUTA_EXTRA = 16;
/**
 * Cómo se pone difícil cada versión (L = nivel − 1). nivel: tramos por nivel · vel: la velocidad suma d / vel · two/zero: más
 * tramos con 2 peligros y menos sin ninguno · crab: más trenes de frente · rest/restRand/witch: Coralia descansa menos y bombardea
 * más · heal: los faroles salen cada vez más separados y menos seguido.
 */
const DIF = {
  2: { nivel: 24, vel: 900, two: 0.025, twoMax: 0.85, zero: 0.01, crab: 0.01, crabMax: 0.75, rest: 4, restRand: 5, witch: 4, witchMax: 4, heal: 2, healMaxL: 13, healDrop: 0.02, healMin: 0.15 },
  3: { nivel: 16, vel: 420, two: 0.05, twoMax: 0.92, zero: 0.02, crab: 0.025, crabMax: 0.85, rest: 2, restRand: 3, witch: 2, witchMax: 7, heal: 4, healMaxL: 25, healDrop: 0.035, healMin: 0.05 },
  // v4: la curva que elige el dueño (41 Fácil · 42 Normal · 43 Difícil · 44 Extremo).
  41: { nivel: 24, vel: 900, two: 0.025, twoMax: 0.85, zero: 0.01, crab: 0.01, crabMax: 0.75, rest: 4, restRand: 5, witch: 4, witchMax: 4, heal: 2, healMaxL: 13, healDrop: 0.02, healMin: 0.15 },
  42: { nivel: 20, vel: 600, two: 0.035, twoMax: 0.88, zero: 0.015, crab: 0.015, crabMax: 0.8, rest: 3, restRand: 4, witch: 3, witchMax: 5, heal: 3, healMaxL: 18, healDrop: 0.025, healMin: 0.1 },
  43: { nivel: 16, vel: 420, two: 0.05, twoMax: 0.92, zero: 0.02, crab: 0.025, crabMax: 0.85, rest: 2, restRand: 3, witch: 2, witchMax: 7, heal: 4, healMaxL: 25, healDrop: 0.035, healMin: 0.05 },
  44: { nivel: 12, vel: 300, two: 0.07, twoMax: 0.95, zero: 0.03, crab: 0.035, crabMax: 0.9, rest: 1, restRand: 2, witch: 1, witchMax: 8, heal: 5, healMaxL: 30, healDrop: 0.05, healMin: 0.03 },
};
const difOf = (v) => DIF[v] ?? DIF[2];
/** Qué curva usa una partida: la de su versión o, desde la v4, la que eligió el dueño (`dif` 1–4). La guarda `createRun` en `s.curve`. */
export const curveOf = (v, dif = 3) => (v >= 4 ? 40 + (dif >= 1 && dif <= 4 ? dif : 3) : v);
export const zoneOf = (k) => Math.floor(Math.max(0, k) / ZONA) % 3;
/** Cada cuántos tramos sube el nivel (v2 en adelante). */
export const nivelEvery = (v) => difOf(v).nivel;
/** v2 en adelante: nivel 1, 2, 3… sin tope. */
export const levelOf = (k, v = 2) => 1 + Math.floor(Math.max(0, k) / difOf(v).nivel);
/** v1 se queda casi quieta después del primer minuto; desde v2 sigue subiendo sin límite (v3 mucho más rápido). */
export const speedAt = (d, v = 1) => 13 + (26 * d) / (d + 1700) + (v >= 2 ? d / difOf(v).vel : 0);
const soft = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** level: 1–3 = hay una carta de verdad en juego; 0 = no hay (nunca sale la vía dorada). chances: veces que puede entrar a la ruta. */
export function createRun(seed, level = 0, chances = 1, v = 1, dif = 3) {
  const vv = v >= 4 ? 4 : v >= 3 ? 3 : v >= 2 ? 2 : 1;
  const s = { seed, level: RUTA[level] ? level : 0, chances, v: vv, curve: curveOf(vv, dif), nivel: 1, coins: 0, rand: rng(seed), tick: 0, dist: 0, speed: 0, from: 0, to: 0, k: 0, pick: 0, lives: VIDAS, berries: 0, hurt: 0, over: false, tramos: [], witch: 0, rest: 7, open: [0, 1, 2], busy: [0, 0, 0], last: -1, calm: 0, gate: Infinity, route: null, won: false, tries: 0, events: [], log: [] };
  if (s.level) s.gate = PRIMERA + Math.floor(s.rand() * 3); return s;
}
/** Un tramo: el cambio de vía (primeros 10) y luego tres vías con berries, premios o peligros. Siempre hay salida. */
function build(s, k) {
  const r = s.rand, t = { k, zone: zoneOf(k), block: [null, null, null], items: [], witch: false, gate: -1, route: false }, hard = Math.min(1, k / 40); s.tramos.push(t);
  const L = s.v >= 2 ? levelOf(k, s.curve) - 1 : 0, D = difOf(s.curve); // cuánto más difícil por nivel (0 en v1: todo queda como antes)
  const row = (l, n, last) => { for (let i = 0; i < n; i++) t.items.push({ type: last && i === n - 1 ? last : "berry", lane: l, at: k * TRAMO + 13 + i * 3.1, got: false }); };
  if (s.route) { // tormenta: una sola vía libre por tramo, y casi nunca la misma
    t.route = t.witch = true; if (k === s.route.from) return t; const cfg = RUTA[s.level], f = s.route.free, moves = [f - 1, f + 1].filter((l) => l >= 0 && l < 3); s.route.free = r() < 0.2 ? f : moves[Math.floor(r() * moves.length)];
    for (let l = 0; l < 3; l++) if (l !== s.route.free) t.block[l] = { type: r() < cfg.late ? "bomba" : r() < 0.5 ? "tope" : "roca", hit: false };
    if (k === s.route.last) t.items.push({ type: "premio", lane: s.route.free, at: k * TRAMO + 31, got: false }); return t;
  }
  if (k === s.gate) { // el desvío: la vía dorada lleva a la carta; las otras, un buen montón de berries
    t.gate = Math.floor(r() * 3); t.witch = true; s.witch = 0; s.rest = 7; s.open = [0, 1, 2]; s.busy = [0, 0, 0]; const rich = (t.gate + 1 + Math.floor(r() * 2)) % 3; row(rich, 6, "tesoro"); return t;
  }
  if (s.calm > 0) { s.calm--; row(1, 5); return t; }
  let open = [0, 1, 2]; const near = s.gate - k;
  if (k > 1) {
    // Coralia: con cada nivel descansa menos entre bombardeos y bombardea más tramos.
    if (s.witch > 0) { s.witch--; t.witch = true; if (!s.witch) s.rest = Math.max(3, 6 - Math.floor(L / D.rest)) + Math.floor(r() * Math.max(2, 5 - Math.floor(L / D.restRand))); } else if (--s.rest <= 0 && k % ZONA > 1 && k % ZONA < ZONA - 4 && !(near < 6)) s.witch = 4 + Math.min(D.witchMax, Math.floor(L / D.witch));
    const two = r() < Math.min(D.twoMax, 0.25 + 0.5 * hard + D.two * L), n = k < 4 ? 1 : two ? 2 : r() < Math.max(0.02, 0.12 - D.zero * L) ? 0 : 1;
    // Combinaciones donde, desde cualquier vía libre del tramo anterior, se llega a una libre de este.
    const all = [[], [0], [1], [2], [0, 1], [0, 2], [1, 2]].filter((b) => b.length === n && s.open.every((a) => [0, 1, 2].some((j) => !b.includes(j) && Math.abs(a - j) < 2)));
    const free = all.filter((b) => b.every((l) => !s.busy[l])), from = free.length ? free : all, b = from.length ? from[Math.floor(r() * from.length)] : []; open = open.filter((l) => !b.includes(l));
    for (const l of b) {
      let type = t.witch ? "bomba" : r() < Math.min(D.crabMax, 0.45 + 0.15 * hard + D.crab * L) ? "cangrejo" : r() < 0.5 ? "tope" : "roca";
      if (s.busy[l] > 0 && type !== "bomba") type = "cangrejo"; // por esa vía viene un tren: ahí no puede haber algo tirado
      if (type === "cangrejo" && near < 4) type = "roca"; // un tren no puede venir por el arco dorado
      if (type === "cangrejo") s.busy[l] = 3; t.block[l] = { type, hit: false };
    }
  }
  s.busy = s.busy.map((v) => Math.max(0, v - 1));
  // Berries: una vía libre lleva la fila buena y las demás poquitos.
  // Faroles: con cada nivel salen menos seguido.
  const best = open[Math.floor(r() * open.length)], prize = k > 5 && r() < 0.14, heal = k > 8 && k - s.last > 14 + D.heal * Math.min(L, D.healMaxL) && r() < Math.max(D.healMin, 0.35 - D.healDrop * L);
  for (const l of open) { const n = k === 0 ? 0 : l === best ? 5 + Math.floor(r() * 3) : r() < 0.5 ? 2 : 0, special = l === best ? (heal ? "farol" : prize ? "tesoro" : null) : null; if (special === "farol") s.last = k; row(l, n, special); }
  s.open = open; return t;
}
/** Lo que sigue se vuelve a armar desde el tramo que viene (empieza o acaba la tormenta). */
function rebuild(s) { s.tramos.length = s.k + 1; s.open = [0, 1, 2]; s.busy = [0, 0, 0]; s.witch = 0; s.rest = Math.max(s.rest, 5); }
/** v1: la vía dorada vuelve solo si le quedan intentos. v2: vuelve siempre que la pierda (más lejos y más larga cada vez); ganada = ya no. */
function endRoute(s, won) { s.route = null; s.won = won; s.gate = won ? Infinity : s.v >= 2 ? s.k + OTRA + 4 * s.tries : s.tries >= s.chances ? Infinity : s.k + OTRA; s.calm = 1; rebuild(s); s.events.push({ type: "ruta-fin", won }); }
function lose(s) { s.lives--; s.hurt = 2.4; if (s.route) endRoute(s, false); if (s.lives <= 0) { s.over = true; s.events.push({ type: "fin" }); } }

/** dir: −1 izquierda, 1 derecha. Se aplica en el siguiente cambio de vía. Volver a tocar el mismo lado lo quita. */
export function steer(s, dir) { if (s.over) return; if (dir === SALIDA) { s.log.push([s.tick, dir]); s.events.push({ type: "salida" }); return lose(s); } if (dir && Math.abs(s.to + dir) > 1) { s.events.push({ type: "tope-lado", dir }); return; } s.pick = s.pick === dir ? 0 : dir; s.log.push([s.tick, dir]); s.events.push({ type: "palanca", dir: s.pick }); }
export const xAt = (s, d) => { const q = d - s.k * TRAMO; return LANE * (q < CRUCE ? s.from + (s.to - s.from) * soft(q / CRUCE) : s.to); };
/** Por dónde va a pasar, contando lo que ya eligió para el siguiente cambio. */
export const routeAt = (s, d) => { const n = (s.k + 1) * TRAMO; return d < n ? xAt(s, d) : LANE * (s.to + s.pick * soft((d - n) / CRUCE)); };

export function step(s) {
  s.events.length = 0; if (s.over) return s;
  const slow = s.hurt > 1.5; s.tick++; const base = speedAt(s.dist, s.curve);
  // v2: la ruta suma como máximo RUTA_EXTRA (a velocidad alta, el doble sería imposible).
  const want = slow ? base * 0.45 : s.route ? (s.v >= 2 ? base + Math.min(base * (RUTA[s.level].boost - 1), RUTA_EXTRA) : base * RUTA[s.level].boost) : base; s.speed += (want - s.speed) * (slow ? 0.2 : 0.035); s.hurt = Math.max(0, s.hurt - DT);
  const before = s.dist; s.dist += s.speed * DT; const k = Math.floor(s.dist / TRAMO);
  while (s.tramos.length < k + 5) build(s, s.tramos.length);
  if (k !== s.k) { s.k = k; s.from = s.to; s.to += s.pick; if (s.pick) s.events.push({ type: "cambio", dir: s.pick }); s.pick = 0; if (k % ZONA === 0) s.events.push({ type: "zona", zone: zoneOf(k) }); if (s.tramos[k].witch && !s.tramos[k - 1]?.witch && !s.route && s.gate !== k) s.events.push({ type: "bruja" }); if (k === s.gate - 2) s.events.push({ type: "aviso", lane: s.tramos[k + 2].gate }); if (s.v >= 2 && levelOf(k, s.curve) > s.nivel) { s.nivel = levelOf(k, s.curve); s.events.push({ type: "nivel", n: s.nivel }); } }
  const t = s.tramos[k], l = s.to + 1;
  for (const it of t.items) if (!it.got && it.lane === l && s.dist >= it.at) { it.got = true; if (it.type === "farol") s.lives = Math.min(VIDAS, s.lives + 1); else if (it.type !== "premio") { const n = it.type === "tesoro" ? 10 : 1; if (s.v >= 2) { s.coins += n; s.berries = Math.floor(s.coins / MONEDAS); } else s.berries += n; } s.events.push({ type: it.type, item: it }); if (it.type === "premio") { endRoute(s, true); return s; } }
  const hit = k * TRAMO + CHOQUE, b = t.block[l], now = before < hit && s.dist >= hit;
  if (now && t.gate >= 0) {
    if (t.gate === l) { s.tries++; s.gate = Infinity; s.route = { from: k + 1, last: k + 1 + RUTA[s.level].len + (s.v >= 2 ? 2 * (s.tries - 1) : 0), free: l }; rebuild(s); while (s.tramos.length < k + 5) build(s, s.tramos.length); s.events.push({ type: "ruta" }); }
    else { s.gate = k + OTRA; s.events.push({ type: "paso" }); }
  }
  if (b && !b.hit && now) { b.hit = true; s.events.push({ type: "choque", block: b, lane: l, at: hit }); lose(s); while (!s.over && s.tramos.length < k + 5) build(s, s.tramos.length); }
  return s;
}
/** Repite una partida guardada hasta el cuadro `ticks` (o hasta que se acabe). */
export function replay({ seed, level, chances, v = 1, dif = 3 }, log, ticks) { const s = createRun(seed, level, chances, v, dif); let i = 0; for (;;) { while (i < log.length && log[i][0] === s.tick) steer(s, log[i++][1]); if (s.over || s.tick >= ticks) return s; step(s); } }
