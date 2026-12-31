// Reglas de «Sogeking contra Van Augur» (dueño 2026-12-31: «temático, hermoso, profesional, pensado para mobile»), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// 1 contra 1 de francotiradores, en primera persona. Cada quien en su azotea, con escondites; las dos azoteas son iguales.
//   · Se camina, se apunta y se dispara: mantener = la mira, soltar = el tiro. Después de cada tiro se recarga (`recarga`).
//   · Un tiro que le da a la persona gana la ronda (o le quita una vida, si se juega con más de una). Pura puntería: el tiro va derechito a donde está la mira, nada al azar.
//   · Los escondites aguantan `aguante` tiros y luego se rompen: quien nada más se esconde se queda sin dónde.
//   · Al acabarse el tiempo se caen todos los escondites y queda `REMATE`. Si ni así, nadie gana esa ronda; a la tercera seguida se acaba (se fueron los dos).
//   · Los dos se dan casi a la vez (`CASI`) = nadie suma y se repite.
//
// Aquí SÍ se manda la posición, como en Dressrosa: en primera persona corregirla marea. La sala revisa que se pueda (velocidad, escondites). Lo que manda el teléfono:
//   { q, t, c, p: [x, z] en cm, g: giro, a: arriba (diezmilésimas de radián), m: 1 = con la mira } caminar ·
//   { …lo mismo, f: 1, e: [x, z] | null } disparar, con dónde estaba VIENDO al rival. Lo que viste es lo que cuenta: la sala solo revisa que el rival sí estuvo ahí hace un momento (`ATRAS`).
// Justo con internet lento: un tiro vale a la hora en que se disparó. La sala espera `GRACIA` por si el del otro salió antes y viene en camino.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
import { PLANOS, choca, cabe, leDa, ojo, rumbo, salida } from "./escondites.js";
export const KEY = "sogeking", MIN = 2, MAX = 2;
/** La entrada (ms): la isla · Chopper presenta · llega cada quien · una jugada de muestra. */
export const TOMAS = { isla: 3800, chopper: 3000, entra: 2700, muestra: 5200 }, INTRO = TOMAS.isla + TOMAS.chopper + TOMAS.entra * 2 + TOMAS.muestra;
export const RONDA = 3000, CAE = 5000, DOBLE = 4600, NADIE = 3000, FINAL = 8400, REMATE = 15000;
/** Metros por segundo: caminando y con la mira puesta. */
export const VEL = 4.4, VEL_MIRA = 1.7;
/** Cuánto tarda en acomodarse la mira. */
export const ENTRA = 170;
export const GRACIA = 320, CASI = 70, ATRAS = 750, TOLERA = 0.45, INMUNE = 1500, LATIDO = 2200;
/** Lo que se puede escoger (los mismos en lib/chests/rules.ts). `lejos`: 1 cerca · 2 normal · 3 lejos. `aguante` 0 = no se rompen. */
export const ESCOGE = { rondas: [3, 5, 7], vidas: [1, 2, 3], aguante: [1, 2, 4, 0], dura: [30, 45, 60, 90], lejos: [1, 2, 3] }, METROS = { 1: 17, 2: 25, 3: 36 };
/** recarga (ms) · mas = metros que perdona la puntería · iman = cuánto se frena la mira al pasar sobre alguien · pulso = cuánto se mueve sola la mira (radianes) · brillo = la mira del rival destella cuando te apunta. */
export const NIVEL = {
  1: { recarga: 1100, mas: 0.16, iman: 0.6, pulso: 0, brillo: true },
  2: { recarga: 1500, mas: 0.08, iman: 0.4, pulso: 0.0011, brillo: true },
  3: { recarga: 1800, mas: 0.03, iman: 0.18, pulso: 0.0022, brillo: true },
  4: { recarga: 2200, mas: 0, iman: 0, pulso: 0.0034, brillo: false },
};
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const c2 = (n) => Math.round(n * 100) / 100, elige = (k, v, d) => (ESCOGE[k].includes(v) ? v : d);

export function create(count, seed, now, options) {
  const s = { phase: "intro", at: now, until: now + INTRO, level: NIVEL[options?.level] ? options.level : 2, rondas: elige("rondas", options?.rondas, 5), vidas: elige("vidas", options?.vidas, 1), aguante: elige("aguante", options?.aguante, 2), dura: elige("dura", options?.dura, 45), lejos: METROS[elige("lejos", options?.lejos, 2)], round: 0, plano: 0, cub: [[], []], abierto: false, nulas: 0, over: false, wait: 0, foto: 0, vs: null, hechos: [], n: 0, rng: seed >>> 0, bolsa: [], imp: [], cierra: null, hist: [[], []], players: Array.from({ length: count }, () => ({ in: true, out: null, w: 0, v: 1, x: 0, z: 2, g: 0, a: 0, m: 0, tiro: 0, inm: 0, q: 0, t: 0, c: 0, mala: 0, tiros: 0, dio: 0, cab: 0 })) };
  acomoda(s, now); return s;
}
/** Los dos tapados, con todos los escondites enteros, en otro acomodo. */
function acomoda(s, now) {
  if (!s.bolsa.length) { s.bolsa = PLANOS.map((_, i) => i); for (let i = s.bolsa.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [s.bolsa[i], s.bolsa[j]] = [s.bolsa[j], s.bolsa[i]]; } if (s.bolsa.at(-1) === s.plano && s.round) s.bolsa.reverse(); }
  s.plano = s.bolsa.pop(); s.cub = [0, 1].map(() => PLANOS[s.plano].l.map(() => s.aguante || 99)); s.abierto = false; s.imp = []; s.cierra = null; s.vs = null; const q = salida(s.plano); s.hist = s.players.map(() => [[now, q.x, q.z]]); for (const p of s.players) Object.assign(p, { v: s.vidas, x: q.x, z: q.z, g: 0, a: 0, m: 0, tiro: 0, inm: 0, t: now, mala: 0, c: p.c + 1 });
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; s.foto = now + LATIDO; };
const di = (s, h) => { s.hechos.push({ n: ++s.n, ...h }); if (s.hechos.length > 10) s.hechos.shift(); };
/** ¿Ya puede disparar? */
export const lista = (s, p, t) => t >= p.tiro + NIVEL[s.level].recarga;

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "duelo" || now < s.wait || !Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || data.c !== p.c || !Array.isArray(data.p)) return false;
  const t = Math.round(Math.min(now, Math.max(now - 700, p.t, s.at, Number(data.t) || now))), [x, z] = data.p.map((v) => (Number.isFinite(v) ? v / 100 : NaN)), d = Math.hypot(x - p.x, z - p.z); p.q = data.q;
  if (!(d <= VEL * ((t - p.t) / 1000) * 1.3 + 0.7) || !cabe(x, z, s.plano, s.cub[seat])) { if (++p.mala > 3) { p.mala = 0; p.c++; s.foto = Math.min(s.foto, now); } return false; } // algo no cuadra: a la tercera regresa a donde lo tiene la sala
  const ang = (v, max) => Math.max(-max, Math.min(max, Math.round(Number(v) || 0))); p.mala = 0; p.t = t; p.x = c2(x); p.z = c2(z); p.g = ang(data.g, 13000); p.a = ang(data.a, 9000); p.m = data.m === 1 ? 1 : 0; const h = s.hist[seat]; h.push([t, p.x, p.z]); while (h.length > 2 && h[1][0] < now - ATRAS - 200) h.shift();
  if (!data.f) return true; if (!lista(s, p, t + 130) || s.imp.some((k) => k.i !== seat && s.players[seat].v <= 1 && t > k.t + CASI)) return true; // recargando, o ya le habían dado
  dispara(s, seat, t, now, Array.isArray(data.e) && data.e.every(Number.isFinite) ? { x: data.e[0] / 100, z: data.e[1] / 100 } : null); return true;
}
/** Un tiro, con la misma cuenta en la sala y en el teléfono: a qué le pega. `q` = dónde está el rival (null = no se sabe). */
export function tiro(s, seat, p, q) {
  const o = ojo(p), d = rumbo(p.g / 1e4, p.a / 1e4), c = choca(o, d, s.plano, s.cub[seat], s.cub[1 - seat], s.lejos), g = q ? leDa(o, d, q, s.lejos, NIVEL[s.level].mas) : null;
  if (g && (!c || g.d < c.d)) return { que: g.cab ? "cabeza" : "cuerpo", d: g.d }; return c ? { que: c.mio ? "mio" : "suyo", d: c.d, k: c.n } : { que: "aire", d: 70 };
}
function dispara(s, i, t, now, e) {
  const p = s.players[i], j = 1 - i, q = s.players[j]; p.tiro = t; p.tiros++; p.m = 0;
  // Donde lo veía: vale si el rival de verdad pasó por ahí hace un momento
  let ve = null; if (e) s.hist[j].forEach(([, x, z], k, l) => { if ((l[k + 1]?.[0] ?? now) > t - ATRAS && Math.hypot(x - e.x, z - e.z) < TOLERA) ve = e; });
  const r = tiro(s, i, p, ve ?? q); let que = r.que; if ((que === "cabeza" || que === "cuerpo") && t < q.inm) que = "aire";
  const h = { h: "tiro", i, t, x: p.x, z: p.z, g: p.g, a: p.a, que, d: c2(r.d) };
  if (que === "suyo" || que === "mio") h.k = r.k; if (que === "suyo") { if (s.aguante) { s.cub[j][r.k]--; h.queda = s.cub[j][r.k]; } }
  if (que === "cabeza" || que === "cuerpo") { h.e = [ve?.x ?? q.x, ve?.z ?? q.z]; p.dio++; if (r.que === "cabeza") p.cab++; s.imp.push({ i, t, cab: que === "cabeza", tiro: h }); s.cierra = Math.min(s.cierra ?? Infinity, Math.max(now, t + GRACIA)); }
  di(s, h);
}
/** El pedacito que basta mandar cuando alguien solo se movió. */
export function ligero(s, seat, data) { if (data?.f) return null; const p = s.players[seat]; return { i: seat, p: [Math.round(p.x * 100), Math.round(p.z * 100)], g: p.g, a: p.a, m: p.m, t: p.t, c: p.c }; }

/** Ya se sabe quién disparó primero. */
function resuelve(s, now) {
  const l = s.imp.sort((a, b) => a.t - b.t), valen = l.filter((k, n) => k.t <= l[0].t + CASI && l.findIndex((q) => q.i === k.i) === n); s.imp = []; s.cierra = null; for (const k of valen) { const q = s.players[1 - k.i]; q.v--; q.inm = now + INMUNE; }
  const caen = s.players.map((p) => p.v <= 0); if (!caen[0] && !caen[1]) { for (const k of valen) di(s, { h: "toque", i: 1 - k.i, t: now, v: s.players[1 - k.i].v }); s.foto = now + LATIDO; return; }
  s.nulas = 0; if (caen[0] && caen[1]) return fin(s, now, -1, "doble", valen); fin(s, now, caen[0] ? 1 : 0, "tiro", valen);
}
function fin(s, now, won, como, l = []) {
  if (won >= 0) s.players[won].w++; const ya = (won >= 0 && s.players[won].w >= s.rondas) || (como === "nadie" && s.nulas >= 3); s.vs = { won, como, tiros: l.map((k) => ({ ...k.tiro, cab: k.cab })), fin: ya }; for (const p of s.players) p.m = 0; pasa(s, "cae", now, como === "nadie" ? NADIE : ya ? FINAL : como === "doble" ? DOBLE : CAE);
}
export function wakeAt(s) { if (s.over) return null; return s.phase === "duelo" ? Math.min(s.until, s.foto, s.cierra ?? Infinity) : s.until; }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.round = 1; return pasa(s, "ronda", now, RONDA); }
  if (s.phase === "ronda") { pasa(s, "duelo", now, s.dura * 1000); for (const p of s.players) p.t = now; return; }
  if (s.phase === "duelo") {
    if (s.cierra !== null && now >= s.cierra) return resuelve(s, now); s.foto = now + LATIDO; if (now < s.until || s.cierra !== null) { if (now >= s.until) s.until = s.cierra + 1; return; }
    if (!s.abierto) { s.abierto = true; s.cub = s.cub.map((l) => l.map(() => 0)); s.until = now + REMATE; return di(s, { h: "abre", t: now }); }
    s.nulas++; return fin(s, now, -1, "nadie");
  }
  if (s.vs.fin) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  s.round++; acomoda(s, now); pasa(s, "ronda", now, RONDA);
}
/** Después de una pausa, la ronda que iba a la mitad empieza de nuevo (sin contar): nadie regresa con alguien ya apuntándole. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase === "duelo") { s.hechos = []; acomoda(s, now); return pasa(s, "ronda", now, RONDA); } s.at += d; s.until += d; for (const h of s.hechos) h.t += d;
}

/** Lo que ven todos: sin el azar ni lo que viene en camino. */
export const view = ({ rng, bolsa, imp, cierra, hist, ...s }) => s;
/** `score` = rondas ganadas; iguales (se fueron los dos), quien atinó más. */
export function places(s) { if (!s.over) return null; return s.players.map((p, seat) => ({ seat, score: p.w, dio: p.dio })).sort((a, b) => b.score - a.score || b.dio - a.dio || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })); }
