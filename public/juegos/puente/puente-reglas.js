// Reglas de «El puente Bari Bari» (dueño 2026-12-27, «El puente de cristal»), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Bartolomeo hace un puente con sus barreras: en cada paso hay dos y solo UNA aguanta. NADIE sabe cuál: se descubre pisando y hay que acordarse.
//   · El camino NUNCA se enseña, ni al final (dueño 2026-12-27: «que sea secreto… si muestras pueden tomarle foto»). `camino` y el azar no salen en `view`.
//   · Pisar la mala = se rompe, te caes y vuelves a aparecer al principio (`VUELVE`), con un rato de mareo en el que no puedes brincar (`mareo`, dueño
//     2026-12-27: caerse no es quedar fuera, pero adivinar a lo loco cuesta). La barrera también vuelve, igual que las demás (`cura`).
//   · Todos cruzan A LA VEZ el mismo puente: quien va adelante arriesga, los demás ven y se acuerdan. Para que nadie se quede esperando a que otro
//     pruebe, una barrera ocupada no dura más de `aguanta`: cuenta desde que la pisa el PRIMERO y no se reinicia aunque llegue otro (dueño 2026-12-28);
//     los que estén ahí se caen juntos. Vacía queda como nueva: si se le notara el uso, enseñaría el camino.
//   · Gana el puente el primero que cruza. Si se acaba el tiempo (`limite`), quien esté PARADO más adelante en ese momento (empatados: quien llegó
//     ahí antes). Dueño 2026-12-28: «gana la persona que está más lejos de la meta»: antes contaba lo más lejos que llegaste aunque ya te hubieras caído.
//     Si no hay nadie en el puente, nadie gana y se hace otro. La partida, quien junte `gana` puentes.
//   · Maldad (solo si el dueño la prende): si dos están en el mismo cristal, uno puede empujar al otro al de enfrente. Ver `AMAGO`.
// El teléfono manda { r: qué puente, f: a qué fila brinca, s: 0 izquierda | 1 derecha, t: a qué hora }. Solo se puede brincar a la fila que sigue. Con maldad, también { r, e: 1, t } = empuja.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "puente", MIN = 2, MAX = 8;
/** La entrada (ms): el lugar con el nombre, Bartolomeo, se forma el puente y una jugada de muestra. */
export const TOMAS = { lugar: 2500, barto: 2900, forma: 1500, muestra: 5500 }, INTRO = TOMAS.lugar + TOMAS.barto + TOMAS.forma + TOMAS.muestra;
/** Antes de cada puente: `LEE` = se ve completo · `CUENTA` = 3, 2, 1. */
export const LEE = 1700, CUENTA = 1950, SALE = 3400;
/** Un brinco · de que caes a que vuelves a aparecer · `GRACIA` = lo que se espera a un teléfono con internet lento. */
export const SALTO = 380, VUELVE = 1500, GRACIA = 320, SIGUE = 3000;
/** filas = qué tan largo · aguanta = cuánto dura una barrera desde que la pisa el primero · cura = cuánto tarda en volver la que se rompió · mareo = cuánto tardas en poder brincar
 * después de reaparecer · limite = para cruzarlo */
export const NIVEL = {
  1: { filas: 8, aguanta: 3000, cura: 4000, mareo: 1500, limite: 60000 },
  2: { filas: 10, aguanta: 2200, cura: 2200, mareo: 2000, limite: 75000 },
  3: { filas: 12, aguanta: 1700, cura: 1400, mareo: 2500, limite: 90000 },
  4: { filas: 14, aguanta: 1300, cura: 900, mareo: 3000, limite: 105000 },
};

/**
 * Maldad (dueño 2026-12-28, «tú primero», `options.maldad`; apagada = el juego de siempre, sin un solo dato de más): empujas a quien está contigo en el mismo cristal y brinca,
 * derecho, al de enfrente: que él lo pruebe. Si aguanta, le regalaste el avance. Se ve venir `AMAGO` ms (mientras, quien empuja no puede brincar): quien brinca por su cuenta
 * antes, se salva. La sala espera `ESPERA` más por si ese brinco viene en camino. Solo en los cristales: en la salida nunca, para que nadie abuse de quien sigue mareado.
 * `empujes` = { i: quién, j: a quién, f, s: en qué cristal, t, at: cuándo sale volando, r: null todavía | 1 lo aventó | 0 se le escapó }.
 */
export const AMAGO = 450, ESPERA = 200, ENFRIA = 1500;

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Puro azar, pero nunca más de 3 iguales seguidas ni más de 4 alternadas. */
function trazo(s, n) {
  const c = []; while (c.length < n) { const l = c.length; let x = next(s) < 0.5 ? 0 : 1; if (l >= 3 && c[l - 1] === c[l - 2] && c[l - 2] === c[l - 3]) x = 1 - c[l - 1]; else if (l >= 4 && [1, 2, 3].every((k) => c[l - k] !== c[l - k - 1])) x = c[l - 1]; c.push(x); } return c;
}
/** f, s = dónde está (−1 = la salida) · t = cuándo brincó · desde = desde cuándo puede brincar de la salida · usa = desde cuándo hay alguien en su barrera (igual para todos los que están en ella) · cae, vuelve = cuándo se cae y reaparece · hasta = lo más lejos que llegó. */
const alInicio = (desde) => ({ f: -1, s: 0, t: 0, ok: true, desde, usa: null, cae: null, vuelve: null });
const nueva = (desde) => ({ ...alInicio(desde), hasta: 0, llega: 0, meta: null });
const persona = () => ({ in: true, ...nueva(0), gana: 0, pts: 0, ms: 0 });

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, wait: 0, over: false, level, filas: NIVEL[level].filas, gana, ronda: 0, abre: 0, cierra: null, gano: null, porque: null, nadie: 0, vacios: 0, camino: [], rotos: [], rng: seed >>> 0, players: Array.from({ length: count }, persona) };
  if (options?.maldad === true) { s.maldad = true; s.empujes = []; for (const p of s.players) Object.assign(p, { ult: null, por: null, mal: 0 }); } return s;
}
/** Cuándo cae al pisar (o cuándo aterriza). */
export const pisa = (p) => p.t + SALTO;
/** Desde cuándo puede brincar. */
export const listo = (p) => (p.t ? pisa(p) : p.desde);
/** Ya reapareció, pero sigue viendo estrellas: cuánto le falta (ms); 0 = no. */
export const mareado = (s, p, now) => (s.phase === "play" && enPie(p) && p.f < 0 && !p.t && p.desde > s.abre ? Math.max(0, p.desde - now) : 0);
/** Sigue en el puente (o en la salida): ni cayendo ni del otro lado. */
export const enPie = (p) => p.in && p.cae === null && p.meta === null;
/** Cuándo deja de aguantar la barrera donde está parado; en la salida, nunca. */
export const cede = (s, p) => (p.f < 0 || !enPie(p) ? Infinity : (p.usa ?? pisa(p)) + NIVEL[s.level].aguanta);
/** Los que están (o van en el aire) a esa barrera. */
const juntos = (s, f, lado) => s.players.filter((q) => enPie(q) && q.f === f && q.s === lado);
/** A qué hora se acaba el tiempo de este puente. */
export const fin = (s) => s.abre + NIVEL[s.level].limite;
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };

function puente(s, now) {
  s.ronda += 1; s.camino = trazo(s, s.filas); s.rotos = []; s.cierra = null; s.gano = null; s.porque = null;
  for (const p of s.players) Object.assign(p, nueva(0), s.maldad ? { ult: null, por: null } : null); if (s.maldad) s.empujes = [];
  pasa(s, "mira", now, LEE + CUENTA);
}
/** En qué fila está parado ahorita (0 = en la salida, o cayéndose). */
const va = (p) => (p.meta !== null || enPie(p) ? p.f + 1 : 0);
/** El orden de este puente: quien llegó, quien está más adelante, quien llegó ahí antes. */
const mejor = (a, b) => (b.meta !== null) - (a.meta !== null) || (a.meta !== null ? a.meta - b.meta : va(b) - va(a) || (va(a) ? a.t - b.t : 0));

export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "play") return s.until; if (s.cierra !== null) return s.cierra;
  let w = fin(s) + GRACIA; for (const p of s.players) if (p.in) w = Math.min(w, p.cae !== null ? p.vuelve : cede(s, p) + GRACIA); if (s.maldad) for (const e of s.empujes) if (e.r === null) w = Math.min(w, e.at + ESPERA); return w;
}
/** A quién empujaría ahorita: con quien está en su cristal (de varios, el último que llegó). −1 = a nadie. */
export function empujaA(s, seat, t) {
  const p = s.players[seat]; if (!s.maldad || s.phase !== "play" || !enPie(p) || p.f < 0 || p.f + 1 >= s.filas || pisa(p) > t || t < s.wait || t >= cede(s, p) || t >= fin(s) || (p.ult !== null && t < p.ult + ENFRIA) || s.empujes.some((e) => e.r === null && (e.i === seat || e.j === seat))) return -1;
  let who = -1; s.players.forEach((q, j) => { if (j !== seat && enPie(q) && q.f === p.f && q.s === p.s && pisa(q) <= t && !s.empujes.some((e) => e.r === null && e.j === j) && (who < 0 || q.t > s.players[who].t)) who = j; }); return who;
}
/** ¿Ya lo están empujando a esa hora? (Entonces ya no brinca por su cuenta) · ¿está empujando? (tampoco). */
export const ocupado = (s, seat, t) => Boolean(s.maldad) && s.empujes.some((e) => e.r === null && ((e.j === seat && t >= e.at) || (e.i === seat && t < e.at)));
/** Los empujones que ya se cumplieron (`hasta` = de qué hora para atrás ya no se espera a nadie). */
function empujones(s, hasta, now) {
  for (const e of s.empujes.filter((q) => q.r === null && q.at <= hasta).sort((a, b) => a.at - b.at)) {
    const p = s.players[e.i], q = s.players[e.j], ahi = (o) => enPie(o) && o.f === e.f && o.s === e.s && o.t <= e.t; if (!ahi(q) || !(ahi(p) || (p.in && p.t >= e.at)) || e.at >= cede(s, q)) { e.r = 0; continue; }
    e.r = 1; q.por = e.i; salta(s, q, e.f + 1, e.s, e.at, now); if (!q.ok) p.mal += 1;
  }
  s.empujes = s.empujes.filter((e) => e.r === null || e.at > now - 2500);
}
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (s.maldad && data?.e === 1) return empuja(s, seat, data, now); if (!p || !enPie(p) || s.phase !== "play" || !data || typeof data !== "object" || data.r !== s.ronda || (data.s !== 0 && data.s !== 1) || data.f !== p.f + 1 || data.f >= s.filas || now < s.wait || now < s.abre) return false;
  // La hora es la de su dedo; la sala no le cree más de 500 ms antes de que llegó, ni antes de haber aterrizado.
  let t = Number.isFinite(data.t) ? Math.min(now, Math.max(now - 500, data.t)) : now; t = Math.round(Math.max(t, s.abre, s.wait, listo(p))); if (t > now + 120) return false;
  if (t >= cede(s, p) || t >= fin(s)) return false; // ya no había de dónde brincar
  if (s.maldad) { if (ocupado(s, seat, t)) return false; p.por = null; }
  salta(s, p, data.f, data.s, t, now); return true;
}
/** Con maldad: empieza a empujar a quien está con él. */
function empuja(s, seat, data, now) {
  const p = s.players[seat]; if (!p || !enPie(p) || s.phase !== "play" || data.r !== s.ronda || now < s.wait || now < s.abre || s.cierra !== null) return false; empujones(s, now - ESPERA, now);
  const t = Math.round(Math.max(Number.isFinite(data.t) ? Math.min(now, Math.max(now - 500, data.t)) : now, s.abre, s.wait, listo(p))), j = empujaA(s, seat, t); if (j < 0) return false;
  p.ult = t; s.empujes.push({ i: seat, j, f: p.f, s: p.s, t, at: t + AMAGO, r: null }); return true;
}
/** Brinca (o lo avientan) a esa barrera, a esa hora. */
function salta(s, p, f, lado, t, now) {
  const f0 = p.f, s0 = p.s; p.f = f; p.s = lado; p.t = t;
  // La que dejó: si ya no queda nadie parado en ella, para quien venga en el aire es nueva.
  const deja = f0 < 0 ? [] : juntos(s, f0, s0); if (deja.length && !deja.some((q) => pisa(q) <= t)) { const usa = Math.min(...deja.map(pisa)); for (const q of deja) q.usa = usa; }
  p.usa = null; p.ok = s.camino[f] === lado; const at = pisa(p);
  if (p.ok) { const con = juntos(s, p.f, p.s), usa = Math.min(...con.map((q) => q.usa ?? pisa(q))); for (const q of con) q.usa = usa; if (f + 1 > p.hasta) { p.hasta = f + 1; p.llega = at; } if (f + 1 === s.filas) { p.meta = at; s.cierra ??= Math.max(now, at) + GRACIA; } return; }
  p.cae = at; p.vuelve = at + VUELVE; const ya = s.rotos.find((r) => r.f === p.f && r.s === p.s && r.fin > at);
  if (ya) { ya.at = Math.min(ya.at, at); ya.fin = Math.max(ya.fin, at + NIVEL[s.level].cura); } else s.rotos.push({ f: p.f, s: p.s, at, fin: at + NIVEL[s.level].cura });
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return puente(s, now);
  if (s.phase === "mira") { pasa(s, "play", now, 0); s.abre = now; s.until = fin(s); for (const p of s.players) p.desde = now; return; }
  if (s.phase === "play") {
    if (now >= (s.cierra ?? fin(s) + GRACIA)) return cierra(s, now); if (s.cierra !== null) return; if (s.maldad) { empujones(s, now - ESPERA, now); if (s.cierra !== null) return; }
    const ceden = s.players.map((p) => cede(s, p)); // todos los que están en la misma se caen juntos
    s.players.forEach((p, i) => { if (!p.in) return; if (p.cae !== null) { if (now >= p.vuelve) Object.assign(p, alInicio(p.vuelve + NIVEL[s.level].mareo)); } else if (now >= ceden[i] + GRACIA) { p.cae = Math.max(ceden[i], pisa(p)); p.vuelve = Math.max(now, p.cae) + VUELVE; } });
    s.rotos = s.rotos.filter((r) => r.fin > now - 1000); return;
  }
  const van = s.players.filter((p) => p.in);
  if (Math.max(...van.map((p) => p.gana)) >= s.gana || s.nadie >= 2 || s.vacios >= 3 || van.length < 2) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  puente(s, now);
}
function cierra(s, now) {
  // A quien ya no lo aguantaba su barrera cuando se acabó, se cayó.
  const corte = (s.cierra ?? fin(s) + GRACIA) - GRACIA, ceden = s.players.map((p) => cede(s, p)); s.players.forEach((p, i) => { if (p.in && ceden[i] <= corte) { p.cae = Math.max(ceden[i], pisa(p)); p.vuelve = p.cae + VUELVE; } });
  const van = s.players.map((p, i) => ({ p, i })).filter(({ p }) => p.in).sort((a, b) => mejor(a.p, b.p)), uno = van[0], luz = van.filter((q) => mejor(uno.p, q.p) === 0);
  for (const { p } of van) { p.pts += va(p); if (va(p)) p.ms += pisa(p) - s.abre; }
  if (!uno || !va(uno.p)) { s.nadie = van.every(({ p }) => !p.hasta && !p.t && p.cae === null) ? s.nadie + 1 : 0; s.vacios += 1; s.gano = null; s.porque = "nadie"; } else { const q = luz[Math.floor(next(s) * luz.length)]; s.nadie = s.vacios = 0; q.p.gana += 1; s.gano = q.i; s.porque = q.p.meta !== null ? "llega" : "tiempo"; }
  pasa(s, "sale", now, SALE);
}

/** Después de una pausa (o de un sacrificio): 3, 2, 1 y todo sigue donde iba. */
export function resume(s, now, pausedAt) {
  if (s.over) return; let d = Math.max(0, now - pausedAt);
  if (s.phase === "play") {
    s.wait = now + SIGUE; d += SIGUE; s.abre += d; if (s.cierra !== null) s.cierra += d;
    for (const p of s.players) { if (p.t) p.t += d; if (p.usa !== null) p.usa += d; p.desde += d; if (p.cae !== null) { p.cae += d; p.vuelve += d; } if (p.llega) p.llega += d; if (p.meta !== null) p.meta += d; }
    for (const r of s.rotos) { r.at += d; r.fin += d; }
    if (s.maldad) { s.empujes = []; for (const p of s.players) if (p.ult !== null) p.ult += d; } // un empujón a medias ya no cuenta
  }
  s.at += d; s.until += d;
}

/** Lo que ven TODOS: el camino, jamás. */
export function view({ rng, camino, cierra, ...s }) { return s; }
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, p })).sort((a, b) => b.p.gana - a.p.gana || b.p.pts - a.p.pts || a.p.ms - b.p.ms || a.seat - b.seat).map(({ seat, p }, k) => ({ seat, place: k + 1, score: p.gana }));
}
