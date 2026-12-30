// Reglas de «Boxeo pirata» (dueño 2026-12-30), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// 1 contra 1: Luffy con afro contra Foxy, la pelea que cerró el Davy Back. La mecánica es la del boxeo de siempre (Punch-Out!!, Untitled Boxing Game), con dos botones:
//   · GOLPE: el guante se echa para atrás (se ve venir) y sale. Tres que conectan seguidos: el tercero es GANCHO (tarda más y pega más). Entre uno y otro
//     puedes esperar tantito: ahí está el engaño, porque quien esquiva antes de tiempo queda vendido.
//   · ESQUIVAR: si el golpe llega mientras esquivas, falla y quien lo tiró queda abierto: tu siguiente golpe es CONTRA (rápido y fuerte). Si te arrepientes a
//     tiempo, ESQUIVAR también detiene el golpe que ibas a tirar.
//   · Cada golpe y cada esquive gastan aire (el esquive que sí sirve lo regresa). Si tocas sin aire, te cansas: te quedas parado y duele más.
//   · Los dos golpes a la vez = chocan los guantes y nadie se lastima. Si no, le gana el que salió primero.
//   · Se acaba la vida = nocaut. A los 60 s gana quien tenga más; igualados, el siguiente golpe decide.
//   · Quien lleva mucho sin tirar un golpe aburre al público y le avientan un tomate (avisan antes). Así nadie se queda nomás esperando y siempre se acaba.
// Nadie manda qué pasó: el teléfono manda { r: ronda, n: número, a: "g" golpe | "e" esquivar, t: hora en que tocó } y `cuenta` saca la MISMA cuenta en la
// sala y en cada teléfono (`base` = lo ya cerrado, `q` = lo que se tocó después). La sala cierra `GRACIA` atrás, por si a alguien se le atora el internet.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "boxeo", MIN = 2, MAX = 2;
/** La entrada (ms): el barco de Foxy, Usopp en la esquina, sube cada quien, frente a frente y una jugada de muestra. */
export const TOMAS = { barco: 3400, usopp: 3300, entra: 2600, cara: 2200, muestra: 7600 }, INTRO = TOMAS.barco + TOMAS.usopp + TOMAS.entra * 2 + TOMAS.cara + TOMAS.muestra;
export const RONDA = 2600, PUNTO = 6400, FINAL = 11_000;
export const VIDA = 120, AIRE = 5, LIMITE = 60_000;
/** Cuánto se espera un toque que viene en camino por internet. */
export const GRACIA = 320;
/** Lo que quita cada golpe: el primero, el segundo y el gancho · el contragolpe · cuánto más duele a quien está cansado. */
export const DANO = [8, 9, 14], CONTRA = 12, AGOTADO = 1.5;
/** Cada cuánto regresa una rayita de aire y cuánto hay que esperar para que empiece · cuánto dura cansado. */
export const RECARGA = 650, RESPIRA = 260, CANSA = 1300;
/** Dos golpes que llegan con menos de esto entre sí chocan · cuánto rebotan · toque adelantado que se guarda. */
export const CHOQUE = 60, REBOTE = 360, GUARDA = 210;
/** Después de conectar: cuándo puede salir el siguiente y hasta cuándo sigue la cuenta de tres · hasta qué parte del golpe te puedes arrepentir. */
export const SIGUE = 110, LIGA = 760, ARREPIENTE = 0.5;
/** El público se aburre de quien no tira: a los cuántos ms, con cuánto aviso y cuánto quita el tomate; igualados al final se aburre más pronto. */
export const ABURRE = 7000, AVISO = 1500, TOMATE = 6, ABURRE_YA = 3400;
/**
 * Todo en ms. `arma` = de que tocas GOLPE a que llega (primero, segundo, gancho) · `contra` = el contragolpe · `esquiva` = cuánto te cubre un esquive ·
 * `pies` = lo que tardas en acomodarte después (ahí sí te pegan) · `abre` = cuánto queda abierto quien falló · `aturde` = a quien le pegan ·
 * `tumba` = con un gancho o un contragolpe.
 * El primer golpe tarda más o menos lo que una persona en verlo y esquivarlo (contando el internet): si tardara más, ganaría siempre quien solo espera.
 */
export const NIVEL = {
  1: { arma: [590, 440, 680], contra: 210, esquiva: 390, pies: 200, abre: 700, aturde: 290, tumba: 660 },
  2: { arma: [470, 345, 560], contra: 180, esquiva: 340, pies: 220, abre: 620, aturde: 260, tumba: 620 },
  3: { arma: [410, 305, 500], contra: 160, esquiva: 310, pies: 240, abre: 560, aturde: 245, tumba: 580 },
  4: { arma: [355, 265, 440], contra: 140, esquiva: 280, pies: 260, abre: 510, aturde: 230, tumba: 550 },
};

/** Cuánto aire tiene en `t` (0–AIRE, con decimales). */
export const aire = (p, t) => (t <= p.ra ? p.a : Math.min(AIRE, p.a + (t - p.ra) / RECARGA));
/** Qué está haciendo en `t`: libre · arma (el golpe viene) · sigue (acaba de conectar) · esquiva · abierto (falló) · herido · choque · cansado. */
export const estado = (p, t) => (p.e === "arma" || t < p.l ? p.e : "libre");
/** ¿Su siguiente golpe es contragolpe? */
export const conContra = (p, t) => p.k !== null && t <= p.k;

const nuevo = (t, x = {}) => ({ v: x.v ?? VIDA, a: AIRE, ra: t, e: "libre", t0: t, tc: null, q: 0, l: t, c: 0, lc: null, k: null, d: null, ult: t, inm: null, h: null, g: x.g ?? 0, s: x.s ?? 0 });
/**
 * Empieza una ronda. `p[i]` = { v vida, a/ra aire, e qué hace, t0 desde cuándo, tc cuándo llega su golpe, q cuál es (1, 2, 3 = gancho, 4 = contragolpe), l desde cuándo está
 * libre, c/lc los que lleva conectados, k hasta cuándo tiene contragolpe, d toque guardado, ult desde cuándo no tira un golpe (o le cayó un tomate), inm hasta cuándo no le pueden pegar, h lo último que le pegaron, g conectó, s esquivó }.
 * `ev` = lo último que pasó, para dibujarlo una vez.
 */
export const empieza = (t, level, par, sigue = null) => ({ t, level, par, ini: t, lim: t + (sigue?.quedan ?? LIMITE), sub: sigue?.sub ?? false, extra: false, n: 0, ev: [], fin: null, p: [0, 1].map((i) => nuevo(t, sigue?.p[i])) });

/** Cuándo le toca el tomate a `i` si no tira un golpe (el aviso empieza `AVISO` antes). Empatados a morir, les toca por turnos. */
export const seAburre = (b, i) => b.p[i].ult + (b.sub ? ABURRE_YA + (i === b.par ? 0 : 700) : ABURRE);

const suelta = (p, e, l) => { p.e = e; p.l = l; p.tc = null; };
const gasta = (p, t, n, hasta) => { p.a = aire(p, t) - n; p.ra = hasta + RESPIRA; };
const apunta = (b, t, k, i, x = {}) => { b.ev.push({ n: ++b.n, t, k, i, ...x }); if (b.ev.length > 8) b.ev.shift(); };

/** `i` hace `a` en `t` (ya puede). */
function haz(b, i, t, a, N) {
  const p = b.p[i], contra = a === "g" && conContra(p, t); p.d = null; p.t0 = t;
  if (!contra && aire(p, t) < 1) { p.a = aire(p, t); p.ra = t; p.k = null; p.c = 0; suelta(p, "cansado", t + CANSA); return apunta(b, t, "cansado", i); }
  if (a === "e") { suelta(p, "esquiva", t + N.esquiva + N.pies); p.k = null; p.c = 0; return gasta(p, t, 1, p.l); }
  p.q = contra ? 4 : p.c && t - p.lc <= LIGA ? p.c + 1 : 1; p.k = null; p.e = "arma"; p.tc = p.l = t + (contra ? N.contra : N.arma[p.q - 1]); p.ult = t; gasta(p, t, contra ? 0 : 1, p.tc);
}
/** Un toque de `i` en `t`. Si le falta poquito para poder, se guarda. */
function toca(b, i, t, a, N) {
  const p = b.p[i], e = estado(p, t);
  if (e === "arma") { if (a === "e" && p.q !== 4 && t <= p.t0 + (p.tc - p.t0) * ARREPIENTE) { suelta(p, "libre", t); haz(b, i, t, a, N); } else p.d = { t, a }; return; }
  if (e === "libre") return haz(b, i, t, a, N);
  if (e === "esquiva" || (e === "sigue" && a === "g") || p.l - t <= GUARDA) p.d = { t, a };
}
/** Llega el golpe de `i`. */
function llega(b, i, t, N) {
  const p = b.p[i], o = 1 - i, r = b.p[o], q = p.q, e = estado(r, t);
  if (e === "arma" && q !== 4 && r.q !== 4 && r.tc - t <= CHOQUE) { const antes = r.tc === t ? b.par : i; b.p.forEach((x, j) => { suelta(x, "choque", t + REBOTE + (j === antes ? 0 : 110)); x.t0 = t; x.c = 0; x.d = null; }); if (r.tc === t) b.par = 1 - b.par; return apunta(b, t, "choque", i); } // quien salió primero se repone primero
  if (e === "esquiva" && t - r.t0 <= N.esquiva) {
    suelta(p, "abierto", t + N.abre); p.t0 = t; p.c = 0; p.d = null;
    r.a = Math.min(AIRE, r.a + 1); r.ra = t + RESPIRA; suelta(r, "libre", t + 30); r.k = t + N.abre + 150; r.s += 1; if (r.d && (r.d.a !== "g" || t - r.d.t > GUARDA)) r.d = null;
    return apunta(b, t, "esquiva", o, { q });
  }
  if (r.inm !== null && t < r.inm) { suelta(p, "sigue", t + SIGUE); p.t0 = t; p.c = 0; return; }
  const mal = e === "cansado", x = Math.round((q === 4 ? CONTRA : DANO[q - 1]) * (mal ? AGOTADO : 1)), fuerte = q >= 3;
  r.v = Math.max(0, r.v - x); r.a = aire(r, t); suelta(r, "herido", t + (fuerte ? N.tumba : N.aturde)); r.t0 = t; r.ra = r.l; r.c = 0; r.d = null; r.k = null; if (fuerte) r.inm = r.l + 130; r.h = { t, q, x };
  p.g += 1; suelta(p, "sigue", t + (fuerte ? N.tumba - 40 : SIGUE)); p.t0 = t; p.c = fuerte ? 0 : q; p.lc = t; if (fuerte || p.d?.a === "e") p.d = null;
  apunta(b, t, "pega", o, { q, x, mal }); if (r.v <= 0 || b.sub) b.fin = { t, pierde: o, como: r.v <= 0 ? "ko" : "subita", q };
}
/** Lo siguiente que va a pasar solo: [hora, qué, quién]. */
function sigue(b) {
  let best = [Infinity, "nada", -1]; const mira = (t, que, i = -1) => { if (t < best[0]) best = [t, que, i]; };
  b.p.forEach((p, i) => { if (p.e === "arma") mira(p.tc, "llega", i); else { if (p.d) mira(p.l, "guardado", i); mira(seAburre(b, i), "tomate", i); } }); if (!b.sub) mira(b.lim, "tiempo"); return best;
}
function pasa(b, [t, que, i], N) {
  if (que === "llega") return llega(b, i, t, N);
  if (que === "guardado") { const p = b.p[i], { a, t: t1 } = p.d; p.d = null; if (a === "g" ? t - t1 <= GUARDA || (p.e === "sigue" && p.c) : t - t1 <= GUARDA) haz(b, i, t, a, N); return; }
  if (que === "tomate") { const p = b.p[i]; p.ult = t; p.v = Math.max(1, p.v - TOMATE); apunta(b, t, "tomate", i); if (b.sub) b.fin = { t, pierde: i, como: "tomate", q: 0 }; return; }
  const pega = b.p.filter((p) => p.e === "arma").map((p) => p.tc); if (pega.length && !b.extra) { b.extra = true; b.lim = Math.min(...pega) + 1; return; } // el golpe que ya iba en camino sí cuenta
  const [x, y] = b.p; if (x.v === y.v) { b.sub = true; for (const p of b.p) p.ult = t; } else b.fin = { t, pierde: x.v < y.v ? 0 : 1, como: "tiempo", q: 0 };
}
/** Lleva `b` hasta la hora `hasta` con los toques `q` (en orden). No toca lo que recibe. */
export function cuenta(b0, q, hasta) {
  const b = structuredClone(b0), N = NIVEL[b.level]; let j = 0;
  while (!b.fin) { const e = sigue(b), x = q[j]; if (x && x.t < e[0]) { if (x.t > hasta) break; j++; toca(b, x.i, x.t, x.a, N); } else { if (e[0] > hasta) break; pasa(b, e, N); } }
  b.t = Math.max(b.t, b.fin ? b.fin.t : hasta); return b;
}

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 2;
  return { phase: "intro", at: now, until: now + INTRO, level, gana, round: 0, over: false, wait: 0, par: (seed >>> 0) % 2, base: null, q: [], sigue: null, vs: null, players: Array.from({ length: count }, () => ({ in: true, out: null, w: 0, n: 0, g: 0, s: 0 })) };
}
const fase = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
const cierra = (s, t) => { if (t <= s.base.t) return; s.base = cuenta(s.base, s.q, t); s.q = s.base.fin ? [] : s.q.filter((x) => x.t > t); };
export const wakeAt = (s) => (s.over ? null : s.phase !== "juego" ? s.until : Math.min(sigue(s.base)[0], s.q[0]?.t ?? Infinity) + GRACIA);

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "juego" || !data || typeof data !== "object" || data.r !== s.round || (data.a !== "g" && data.a !== "e") || !Number.isInteger(data.n) || data.n <= p.n || data.n > p.n + 500) return false;
  p.n = data.n; const t = Math.max(s.base.t + 1, Math.round(Number.isFinite(data.t) ? Math.min(now + 40, data.t) : now)); let j = s.q.length; while (j && s.q[j - 1].t > t) j--; s.q.splice(j, 0, { t, i: seat, a: data.a, n: data.n }); if (s.q.length > 60) s.q.splice(0, s.q.length - 60); return true;
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.round = 1; return fase(s, "ronda", now, RONDA); }
  if (s.phase === "ronda") { s.base = empieza(now, s.level, s.par, s.sigue); s.par = 1 - s.par; s.sigue = null; s.q = []; for (const p of s.players) p.n = 0; return fase(s, "juego", now, 0); }
  if (s.phase === "juego") {
    cierra(s, Math.round(now - GRACIA)); const { fin, p } = s.base; if (!fin) return; const won = 1 - fin.pierde; s.players[won].w += 1; s.players.forEach((x, i) => { x.g += p[i].g; x.s += p[i].s; });
    const acaba = s.players[won].w >= s.gana; s.vs = { won, como: fin.como, q: fin.q, fin: acaba, v: p.map((x) => x.v) }; return fase(s, "punto", fin.t, acaba ? FINAL : PUNTO);
  }
  if (s.vs.fin) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  s.round += 1; s.vs = null; s.base = null; fase(s, "ronda", now, RONDA);
}
/** Después de una pausa todo sigue donde iba. A media ronda: 3, 2, 1 y cada quien con la vida que llevaba. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt);
  if (s.phase === "juego") { const b = s.base; s.sigue = { p: b.p.map(({ v, g, s: e }) => ({ v, g, s: e })), sub: b.sub, quedan: Math.max(3000, b.lim - pausedAt) }; s.base = null; s.q = []; return fase(s, "ronda", now, RONDA); }
  s.at += d; s.until += d; if (s.base) { const mas = (o, ks) => { for (const k of ks) if (o[k] !== null) o[k] += d; }; mas(s.base, ["t", "ini", "lim"]); if (s.base.fin) s.base.fin.t += d; for (const e of s.base.ev) e.t += d; for (const p of s.base.p) { mas(p, ["ra", "t0", "tc", "l", "lc", "k", "ult", "inm"]); if (p.h) p.h.t += d; if (p.d) p.d.t += d; } }
}
/** Lo que ven TODOS: aquí no hay azar ni nada escondido. */
export const view = (s) => ({ ...s, until: s.phase === "juego" ? null : s.until, players: s.players.map((p) => ({ ...p })) });

/** `score` = rondas ganadas. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.w })).sort((a, b) => b.score - a.score).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
