// Reglas de «El expreso del tesoro», sin nada de dibujo. Misma semilla + mismos movimientos = misma partida: el servidor
// la repite para saber cuántos berries juntó y si de verdad se ganó la carta, y el live la ve igual.
export const DT = 1 / 60, LANE = 2.5, TRAMO = 36, CRUCE = 10, CHOQUE = 24, VIDAS = 3, ZONA = 12; // tramos por zona
export const NOMBRES = ["puerto", "selva", "cueva"];
/**
 * La ruta de la carta (lleva un premio de verdad). len: tramos seguidos sin chocar · boost: cuánto más rápido · see: hasta
 * dónde se ve en la tormenta · late: qué tantos peligros caen a última hora.
 */
export const RUTA = { 1: { len: 7, boost: 1.45, see: 92, late: 0.2 }, 2: { len: 9, boost: 1.75, see: 68, late: 0.45 }, 3: { len: 12, boost: 2, see: 56, late: 0.7 } };
const PRIMERA = 9, OTRA = 14; // en qué tramo sale la primera vía dorada y cada cuántos vuelve
export const SALIDA = 9; // en el registro: salió de la página a media partida
export const zoneOf = (k) => Math.floor(Math.max(0, k) / ZONA) % 3;
export const speedAt = (d) => 13 + (26 * d) / (d + 1700);
const soft = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** level: 1–3 = hay una carta de verdad en juego; 0 = no hay (nunca sale la vía dorada). chances: veces que puede entrar a la ruta. */
export function createRun(seed, level = 0, chances = 1) {
  const s = { seed, level: RUTA[level] ? level : 0, chances, rand: rng(seed), tick: 0, dist: 0, speed: 0, from: 0, to: 0, k: 0, pick: 0, lives: VIDAS, berries: 0, hurt: 0, over: false, tramos: [], witch: 0, rest: 7, open: [0, 1, 2], busy: [0, 0, 0], last: -1, calm: 0, gate: Infinity, route: null, won: false, tries: 0, events: [], log: [] };
  if (s.level) s.gate = PRIMERA + Math.floor(s.rand() * 3); return s;
}
/** Un tramo: el cambio de vía (primeros 10) y luego tres vías con berries, premios o peligros. Siempre hay salida. */
function build(s, k) {
  const r = s.rand, t = { k, zone: zoneOf(k), block: [null, null, null], items: [], witch: false, gate: -1, route: false }, hard = Math.min(1, k / 40); s.tramos.push(t);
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
    if (s.witch > 0) { s.witch--; t.witch = true; if (!s.witch) s.rest = 6 + Math.floor(r() * 5); } else if (--s.rest <= 0 && k % ZONA > 1 && k % ZONA < ZONA - 4 && !(near < 6)) s.witch = 4;
    const two = r() < 0.25 + 0.5 * hard, n = k < 4 ? 1 : two ? 2 : r() < 0.12 ? 0 : 1;
    // Combinaciones donde, desde cualquier vía libre del tramo anterior, se llega a una libre de este.
    const all = [[], [0], [1], [2], [0, 1], [0, 2], [1, 2]].filter((b) => b.length === n && s.open.every((a) => [0, 1, 2].some((j) => !b.includes(j) && Math.abs(a - j) < 2)));
    const free = all.filter((b) => b.every((l) => !s.busy[l])), from = free.length ? free : all, b = from.length ? from[Math.floor(r() * from.length)] : []; open = open.filter((l) => !b.includes(l));
    for (const l of b) {
      let type = t.witch ? "bomba" : r() < 0.45 + 0.15 * hard ? "cangrejo" : r() < 0.5 ? "tope" : "roca";
      if (s.busy[l] > 0 && type !== "bomba") type = "cangrejo"; // por esa vía viene un tren: ahí no puede haber algo tirado
      if (type === "cangrejo" && near < 4) type = "roca"; // un tren no puede venir por el arco dorado
      if (type === "cangrejo") s.busy[l] = 3; t.block[l] = { type, hit: false };
    }
  }
  s.busy = s.busy.map((v) => Math.max(0, v - 1));
  // Berries: una vía libre lleva la fila buena y las demás poquitos.
  const best = open[Math.floor(r() * open.length)], prize = k > 5 && r() < 0.14, heal = k > 8 && k - s.last > 14 && r() < 0.35;
  for (const l of open) { const n = k === 0 ? 0 : l === best ? 5 + Math.floor(r() * 3) : r() < 0.5 ? 2 : 0, special = l === best ? (heal ? "farol" : prize ? "tesoro" : null) : null; if (special === "farol") s.last = k; row(l, n, special); }
  s.open = open; return t;
}
/** Lo que sigue se vuelve a armar desde el tramo que viene (empieza o acaba la tormenta). */
function rebuild(s) { s.tramos.length = s.k + 1; s.open = [0, 1, 2]; s.busy = [0, 0, 0]; s.witch = 0; s.rest = Math.max(s.rest, 5); }
function endRoute(s, won) { s.route = null; s.won = won; s.gate = won || s.tries >= s.chances ? Infinity : s.k + OTRA; s.calm = 1; rebuild(s); s.events.push({ type: "ruta-fin", won }); }
function lose(s) { s.lives--; s.hurt = 2.4; if (s.route) endRoute(s, false); if (s.lives <= 0) { s.over = true; s.events.push({ type: "fin" }); } }

/** dir: −1 izquierda, 1 derecha. Se aplica en el siguiente cambio de vía. Volver a tocar el mismo lado lo quita. */
export function steer(s, dir) { if (s.over) return; if (dir === SALIDA) { s.log.push([s.tick, dir]); s.events.push({ type: "salida" }); return lose(s); } if (dir && Math.abs(s.to + dir) > 1) { s.events.push({ type: "tope-lado", dir }); return; } s.pick = s.pick === dir ? 0 : dir; s.log.push([s.tick, dir]); s.events.push({ type: "palanca", dir: s.pick }); }
export const xAt = (s, d) => { const q = d - s.k * TRAMO; return LANE * (q < CRUCE ? s.from + (s.to - s.from) * soft(q / CRUCE) : s.to); };
/** Por dónde va a pasar, contando lo que ya eligió para el siguiente cambio. */
export const routeAt = (s, d) => { const n = (s.k + 1) * TRAMO; return d < n ? xAt(s, d) : LANE * (s.to + s.pick * soft((d - n) / CRUCE)); };

export function step(s) {
  s.events.length = 0; if (s.over) return s;
  const slow = s.hurt > 1.5; s.tick++; const want = speedAt(s.dist) * (slow ? 0.45 : s.route ? RUTA[s.level].boost : 1); s.speed += (want - s.speed) * (slow ? 0.2 : 0.035); s.hurt = Math.max(0, s.hurt - DT);
  const before = s.dist; s.dist += s.speed * DT; const k = Math.floor(s.dist / TRAMO);
  while (s.tramos.length < k + 5) build(s, s.tramos.length);
  if (k !== s.k) { s.k = k; s.from = s.to; s.to += s.pick; if (s.pick) s.events.push({ type: "cambio", dir: s.pick }); s.pick = 0; if (k % ZONA === 0) s.events.push({ type: "zona", zone: zoneOf(k) }); if (s.tramos[k].witch && !s.tramos[k - 1]?.witch && !s.route && s.gate !== k) s.events.push({ type: "bruja" }); if (k === s.gate - 2) s.events.push({ type: "aviso", lane: s.tramos[k + 2].gate }); }
  const t = s.tramos[k], l = s.to + 1;
  for (const it of t.items) if (!it.got && it.lane === l && s.dist >= it.at) { it.got = true; if (it.type === "farol") s.lives = Math.min(VIDAS, s.lives + 1); else if (it.type !== "premio") s.berries += it.type === "tesoro" ? 10 : 1; s.events.push({ type: it.type, item: it }); if (it.type === "premio") { endRoute(s, true); return s; } }
  const hit = k * TRAMO + CHOQUE, b = t.block[l], now = before < hit && s.dist >= hit;
  if (now && t.gate >= 0) {
    if (t.gate === l) { s.tries++; s.gate = Infinity; s.route = { from: k + 1, last: k + 1 + RUTA[s.level].len, free: l }; rebuild(s); while (s.tramos.length < k + 5) build(s, s.tramos.length); s.events.push({ type: "ruta" }); }
    else { s.gate = k + OTRA; s.events.push({ type: "paso" }); }
  }
  if (b && !b.hit && now) { b.hit = true; s.events.push({ type: "choque", block: b, lane: l, at: hit }); lose(s); while (!s.over && s.tramos.length < k + 5) build(s, s.tramos.length); }
  return s;
}
/** Repite una partida guardada hasta el cuadro `ticks` (o hasta que se acabe). */
export function replay({ seed, level, chances }, log, ticks) { const s = createRun(seed, level, chances); let i = 0; for (;;) { while (i < log.length && log[i][0] === s.tick) steer(s, log[i++][1]); if (s.over || s.tick >= ticks) return s; step(s); } }
