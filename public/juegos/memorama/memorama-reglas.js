// Reglas de «Los recuerdos de Pudding» (dueño 2027-01-01: «el memorama clásico… pero deja también la opción que tú dijiste»), sin nada de dibujo. Las usan la sala
// (cloudflare-juegos/) y el teléfono. Dos formas de jugar:
//   · CLÁSICO (`juntos: false`, el normal): por turnos. Volteas dos; si son par, te las llevas y sigues; si no, se tapan y le toca a quien sigue.
//   · TODOS A LA VEZ (`juntos: true`): sin turnos. La pareja es de quien voltea la SEGUNDA, aunque la primera la haya abierto otra persona. Si fallas, esperas `CASTIGO`.
// Pudding (su fruta corta y cambia los recuerdos) cambia cartas de lugar a la vista de todos: primero las marca y luego se mueven (`cambio`). En Fácil, nunca.
//   · Dónde está cada carta NUNCA sale en `view` (`cara`, `arte`, `vista`, `rng`, `cola`): un teléfono solo sabe lo que ya se volteó. Tampoco se enseñan todas al empezar
//     (les tomarían foto).
//   · Nadie queda fuera. El marcador ES el resultado: gana quien junte más parejas. Empate en primer lugar = 6 cartas más solo entre ellos; la primera pareja gana.
// El teléfono manda { c, n } = volteo la carta `c` en el intento `n` (clásico) · { c, b, t } = en el tablero `b`, a tal hora (todos a la vez).
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "memorama", MIN = 2, MAX = 8;
/** Lo que dura cada parte de la entrada (ms): Isla Cacao · Pudding · una jugada de muestra. */
export const TOMAS = { isla: 3600, pudding: 3900, muestra: 6800 }, INTRO = TOMAS.isla + TOMAS.pudding + TOMAS.muestra;
export const REPARTE = 1900, VOLTEA = 380, PAR = 1250, AVISA = 950, MUEVE = 1250, CUENTA = 2600, AUSENTE = 1500, GRACIA = 130, SOLA = 5000, CASTIGO = 2000, TOPE = 150000, QUIETOS = 45000, ENSEÑA = 350;
/**
 * `elige` = para escoger cada carta (clásico) · `ve` = cuánto se quedan a la vista las dos que no fueron par · `cada` = cada cuántos turnos cambia cartas (clásico) · `seg` = cada cuánto (todos a la vez) ·
 * `ciclos` = qué cambia: [2] dos cartas entre sí, [2, 2] dos parejas de cartas, [3] tres en círculo · `dibujos` = la pareja es el mismo personaje con OTRO dibujo.
 */
export const NIVEL = {
  1: { elige: 12000, ve: 2300, cada: 0, seg: 0, ciclos: [], dibujos: false },
  2: { elige: 10000, ve: 1900, cada: 4, seg: 14000, ciclos: [2], dibujos: false },
  3: { elige: 8000, ve: 1700, cada: 3, seg: 11000, ciclos: [2, 2], dibujos: true },
  4: { elige: 6000, ve: 1200, cada: 2, seg: 8000, ciclos: [3], dibujos: true },
};
export const TABLEROS = [0, 1, 2, 3];
/** Cuántos tableros. 0 = solo: uno por turnos (ya dura unos 2 minutos), tres si van todos a la vez. */
export const tableros = (pide, juntos) => pide || (juntos ? 3 : 1);
/** Cuántas cartas, según cuántos juegan. */
export const cartas = (n, juntos) => (juntos ? [0, 0, 16, 20, 30, 30, 36, 42, 42] : [0, 0, 16, 20, 24, 24, 24, 30, 30])[n] ?? 24;
/** Cuántos personajes trae una partida (`lib/chests/memorama.ts`); en el tablero más grande caben 21 parejas. */
export const PERSONAJES = 28;
/** Lo que el teléfono necesita desde que espera: los dibujos, para bajarlos antes. Cuáles salen no es secreto; dónde están, sí. */
export const previo = (o) => ({ lote: o?.lote ?? null, juntos: Boolean(o?.juntos) });

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const revuelve = (s, list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };

/**
 * `mesa` = de quién es cada carta (−1 = sigue en la mesa) · `cara` y `arte` = SECRETO, qué personaje es y cuál de sus dos dibujos · `vista` = SECRETO, cuáles ya se voltearon alguna vez ·
 * `abre` = las que están volteadas: { c, k, a, i: de quién, t, x: 0 espera su pareja · 1 fue par · 2 falló, z: cuándo se va } · `cambio` = { t: cuándo se mueven, l: [[a, b, …]] } (lo de `a` pasa a `b`…) ·
 * `b` = qué tablero va · `turno`, `n` = a quién le toca y qué intento es (clásico) · `fallos` = turnos perdidos desde el último cambio · `cola` = SECRETO, los toques que faltan de contar (todos a la vez) ·
 * `orden` = de qué personajes se arma cada tablero · `extra` = los que desempatan (null = no).
 * De cada quien: `pts` parejas · `mal` veces que falló · `robo` parejas que cerró con una carta que abrió otra persona · `racha` seguidas · `aus` turnos sin tocar · `libre` desde cuándo puede tocar.
 */
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, juntos = Boolean(options?.juntos);
  const s = { phase: "intro", at: now, until: now + INTRO, level, juntos, total: tableros(TABLEROS.includes(options?.tableros) ? options.tableros : 0, juntos), over: false, wait: 0, rng: seed >>> 0, b: 0, n: 0, turno: -1, orden: [], van: 0, mesa: [], cara: [], arte: [], vista: [], abre: [], cambio: null, prox: 0, fallos: 0, cola: [], sigue: 0, ult: now, extra: null,
    players: Array.from({ length: count }, () => ({ pts: 0, mal: 0, robo: 0, racha: 0, mejor: 0, aus: 0, libre: 0 })) };
  s.orden = revuelve(s, Array.from({ length: Math.max(21, Math.min(PERSONAJES, options?.lote?.l?.length ?? PERSONAJES)) }, (_, i) => i)); s.sigue = Math.floor(next(s) * count); return s;
}
/** ¿Juega en este tablero? En el desempate, solo los empatados. */
export const juega = (s, i) => i >= 0 && i < s.players.length && (!s.extra || s.extra.includes(i));
const despues = (s, i) => { for (let q = 1; q <= s.players.length; q++) { const j = (i + q) % s.players.length; if (juega(s, j)) return j; } return i; };
export const quedan = (s) => s.mesa.reduce((n, q) => n + (q < 0 ? 1 : 0), 0);
const abierta = (s, c) => s.abre.find((o) => o.c === c);
/** Las que se están cambiando de lugar no se pueden tocar. */
export const movida = (s, c) => Boolean(s.cambio?.l.some((l) => l.includes(c)));

function reparte(s, now) {
  const pares = (s.extra ? 6 : cartas(s.players.length, s.juntos)) / 2; s.b += 1; const quien = Array.from({ length: pares }, (_, k) => s.orden[(s.van + k) % s.orden.length]); s.van += pares;
  const todas = revuelve(s, quien.flatMap((k) => [[k, 0], [k, NIVEL[s.level].dibujos ? 1 : 0]])); s.cara = todas.map((q) => q[0]); s.arte = todas.map((q) => q[1]); s.vista = todas.map(() => 0); s.mesa = todas.map(() => -1);
  s.abre = []; s.cola = []; s.cambio = null; s.fallos = 0; s.turno = -1; for (const p of s.players) { p.racha = 0; p.libre = 0; } pasa(s, "reparte", now, REPARTE);
}
/** `otra` = la misma persona sigue (atinó): el intento es nuevo. */
function toca(s, i, now, wait = 0) { s.n += 1; s.turno = i; s.cambio = null; pasa(s, "juega", now, wait + (s.players[i].aus > 1 ? AUSENTE : NIVEL[s.level].elige)); s.wait = now + wait; }
function empieza(s, now) { s.ult = now; if (!s.juntos) return toca(s, juega(s, s.sigue) ? s.sigue : despues(s, s.sigue), now); s.turno = -1; pasa(s, "juega", now, TOPE); s.wait = now; s.prox = NIVEL[s.level].seg ? now + NIVEL[s.level].seg : 0; }
function acaba(s, now) { s.phase = "over"; s.over = true; s.at = s.until = now; s.abre = []; s.cola = []; s.cambio = null; s.turno = -1; }
/** Ya no hay cartas (o se fueron todos): a contar. */
function cuenta(s, now) { s.abre = []; s.cola = []; s.cambio = null; s.turno = -1; pasa(s, "cuenta", now, CUENTA); }
const empatados = (s) => { const m = Math.max(...s.players.map((p) => p.pts)); return s.players.flatMap((p, i) => (p.pts === m ? [i] : [])); };
/** En el desempate, la primera pareja ya ganó: nadie voltea más. */
const decidido = (s) => Boolean(s.extra) && s.players.some((p, i) => juega(s, i) && p.racha > 0);
const todosFuera = (s) => s.players.every((p, i) => !juega(s, i) || p.aus > 1);

/** Pudding escoge qué cambia: por lo menos la mitad son cartas que ya se vieron (cambiar puras desconocidas no le mueve nada a nadie). Con pocas cartas ya no. */
function escoge(s) {
  const ciclos = NIVEL[s.level].ciclos, pide = ciclos.reduce((a, b) => a + b, 0), hay = s.mesa.flatMap((q, c) => (q < 0 && !abierta(s, c) ? [c] : [])); if (!pide || s.extra || hay.length < Math.max(6, pide + 2)) return null;
  const vistas = revuelve(s, hay.filter((c) => s.vista[c])), nuevas = revuelve(s, hay.filter((c) => !s.vista[c])); if (!vistas.length) return null;
  const van = vistas.slice(0, Math.max(Math.ceil(pide / 2), pide - nuevas.length)); van.push(...nuevas.slice(0, pide - van.length)); if (van.length < pide) return null; revuelve(s, van);
  let k = 0; return ciclos.map((n) => van.slice(k, (k += n)));
}
/** Desde que se marcan ya está hecho por dentro: mientras se mueven nadie las puede tocar. */
function cambia(s, l, now) { s.cambio = { t: now + AVISA, l }; for (const g of l) for (const que of [s.cara, s.arte, s.vista]) { const v = g.map((c) => que[c]); g.forEach((_, k) => (que[g[(k + 1) % g.length]] = v[k])); } }

/** `i` voltea `c`. Regresa si valió. */
function voltea(s, i, c, now) {
  const p = s.players[i], mia = s.abre.find((o) => o.i === i && !o.x), par = s.abre.find((o) => s.cara[o.c] === s.cara[c] && o.x !== 1 && (s.juntos || o.i === i)), o = { c, k: s.cara[c], a: s.arte[c], i, t: now, x: 0, z: 0 }; s.vista[c] = 1; s.abre.push(o); p.aus = 0; s.ult = now;
  if (par) {
    for (const q of [par, o]) { q.x = 1; q.z = now + VOLTEA + PAR; q.g = i; s.mesa[q.c] = i; } p.pts += 1; p.racha += 1; p.mejor = Math.max(p.mejor, p.racha); if (par.i !== i) p.robo += 1;
    if (s.juntos) p.libre = now + VOLTEA; return true;
  }
  if (!mia) { if (s.juntos) o.z = now + SOLA; return true; }
  for (const q of [mia, o]) { q.x = 2; q.z = now + VOLTEA + NIVEL[s.level].ve; } p.mal += 1; p.racha = 0; if (s.juntos) p.libre = now + VOLTEA + CASTIGO; return true;
}

/** Lo siguiente que tiene que pasar. */
export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "juega") return s.until; let w = s.until; for (const o of s.abre) if (o.z && o.z < w) w = o.z; if (!s.juntos) return s.abre.some((o) => o.x) ? w : s.until + (w === s.until ? GRACIA : 0);
  for (const q of s.cola) w = Math.min(w, q.t + GRACIA); if (s.cambio) w = Math.min(w, s.cambio.t + MUEVE); else if (s.prox) w = Math.min(w, s.prox); return Math.min(w, s.ult + QUIETOS);
}
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || !data || typeof data !== "object" || s.phase !== "juega" || now < s.wait || !juega(s, seat) || decidido(s)) return false;
  const c = data.c; if (!Number.isInteger(c) || c < 0 || c >= s.mesa.length || s.mesa[c] >= 0 || movida(s, c)) return false;
  if (!s.juntos) {
    if (seat !== s.turno || data.n !== s.n || abierta(s, c) || s.abre.some((o) => o.x)) return false; voltea(s, seat, c, now); const o = s.abre.at(-1); s.at = now; s.until = o.x ? o.z : now + NIVEL[s.level].elige; return true;
  }
  // Todos a la vez: se cuentan en el orden en que se tocaron, no en el que llegaron.
  if (data.b !== s.b) return false; const t = Math.min(now, Math.max(now - ENSEÑA, Number.isFinite(data.t) ? Math.round(data.t) : now)); if (s.cola.filter((q) => q.i === seat).length > 1 || s.cola.some((q) => q.i === seat && q.c === c)) return false;
  s.cola.push({ i: seat, c, t }); return true;
}
/** Cuenta los toques que ya esperaron lo suyo. */
function toques(s, now) {
  s.cola.sort((a, b) => a.t - b.t || a.i - b.i);
  while (s.cola.length && s.cola[0].t + GRACIA <= now) { const { i, c, t } = s.cola.shift(); if (!decidido(s) && s.mesa[c] < 0 && !movida(s, c) && !abierta(s, c) && t >= s.players[i].libre - 60) voltea(s, i, c, now); }
}

export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return reparte(s, now);
  if (s.phase === "reparte") return empieza(s, now);
  if (s.phase === "cambia") return toca(s, s.turno, now);
  if (s.phase === "cuenta") {
    const e = empatados(s); if (s.ido) return acaba(s, now); if (s.extra) return acaba(s, now); if (s.b < s.total) return reparte(s, now);
    if (e.length > 1 && s.players.some((p) => p.pts)) { s.extra = e; s.sigue = e[Math.floor(next(s) * e.length)]; return reparte(s, now); } return acaba(s, now);
  }
  // ---- juega ----
  const gano = decidido(s);
  if (!s.juntos) {
    const i = s.turno, p = s.players[i], par = s.abre.some((o) => o.x === 1), mal = s.abre.some((o) => o.x === 2);
    if (par) { s.abre = []; if (gano || !quedan(s)) { s.sigue = i; return cuenta(s, now); } return toca(s, i, now); }
    if (!mal) { p.aus += 1; p.racha = 0; if (todosFuera(s)) { s.ido = true; return cuenta(s, now); } }
    s.abre = []; s.fallos += 1; s.sigue = despues(s, i); const cada = NIVEL[s.level].cada, l = cada && s.fallos >= cada ? escoge(s) : null; if (!l) return toca(s, s.sigue, now);
    s.fallos = 0; cambia(s, l, now); s.turno = s.sigue; return pasa(s, "cambia", now, AVISA + MUEVE + 200);
  }
  toques(s, now); s.abre = s.abre.filter((o) => !o.z || o.z > now); if (s.cambio && now >= s.cambio.t + MUEVE) { s.cambio = null; s.prox = now + NIVEL[s.level].seg; }
  if (!s.cambio && s.prox && now >= s.prox) { const l = escoge(s); if (l) cambia(s, l, now); else s.prox = now + 2500; }
  if (!s.abre.some((o) => o.x === 1) && (gano || !quedan(s))) return cuenta(s, now);
  if (now >= s.ult + QUIETOS) { s.ido = true; return cuenta(s, now); } if (now >= s.until) return cuenta(s, now);
}

/** Después de una pausa todo sigue donde iba, con 3, 2, 1. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt) + (s.phase === "juega" ? 1400 : 0); s.at += d; s.until += d; s.ult += d; if (s.prox) s.prox += d; if (s.cambio) s.cambio.t += d; for (const o of s.abre) { o.t += d; if (o.z) o.z += d; } for (const q of s.cola) q.t += d; for (const p of s.players) if (p.libre) p.libre += d;
  if (s.phase === "juega") s.wait = now + 1400;
}

export const view = ({ rng, cara, arte, vista, cola, orden, van, prox, fallos, ult, sigue, ...s }) => s;

/** `score` = parejas. Quien ganó el desempate va primero (ya trae una más). Con las mismas, va antes quien falló menos. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.pts, mal: p.mal })).sort((a, b) => b.score - a.score || a.mal - b.mal || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
