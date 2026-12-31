// Reglas de «Sogeking contra Van Augur» (dueño 2026-12-31: «temático, hermoso, profesional, pensado para mobile»), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// 1 contra 1 de francotiradores, en primera persona. Cada quien en su azotea, con escondites; las dos azoteas son iguales.
//   · Se camina, se apunta y se dispara: mantener = la mira, soltar = el tiro. Después de cada tiro se recarga (`recarga`).
//   · Como en Valorant o CS (dueño 2026-12-31): le das a lo que VES en tu mira y la bala llega casi al instante (`VUELO`)… pero si a esa hora el otro ya estaba tapado EN SU PANTALLA, se salvó. Asomarse y
//     meterse rápido sirve para que gaste su tiro.
//   · Un tiro que le da a la persona gana la ronda (o le quita una vida, si se juega con más de una). Pura puntería: el tiro va derechito a donde está la mira, nada al azar.
//   · Los escondites aguantan `aguante` tiros y luego se rompen: quien nada más se esconde se queda sin dónde.
//   · Al acabarse el tiempo se caen todos los escondites y queda `REMATE`. Si ni así, nadie gana esa ronda; a la tercera seguida se acaba (se fueron los dos).
//   · Los dos se dan casi a la vez (`CASI`) = nadie suma y se repite.
//
// Aquí SÍ se manda la posición, como en Dressrosa: en primera persona corregirla marea. La sala revisa que se pueda (velocidad, escondites). Lo que manda el teléfono:
//   { q, t, c, p: [x, z] en cm, g: giro, a: arriba (diezmilésimas de radián), m: 1 = con la mira } caminar ·
//   { …lo mismo, f: 1, e: [x, z] | null } disparar, con dónde estaba VIENDO al rival (la sala revisa que sí estuvo ahí hace un momento: `ATRAS`). Al llegar la bala, `decide` mira dónde estaba el otro a esa hora
//   según SU teléfono: si lo que le ibas a dar ya quedó atrás de un escondite, no cuenta.
// Justo con internet lento: al llegarle una bala, el teléfono avisa luego luego dónde está; si no contesta, la sala espera `GRACIA`. Un tiro que se tarda en llegar a la sala sale, cuando mucho, `TARDE` antes de
// que llegó.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
import { FONDO, PLANOS, choca, cabe, leDa, ojo, rumbo, salida } from "./escondites.js";
export const KEY = "sogeking", MIN = 2, MAX = 2;
/** La entrada (ms): por el mar · Van Augur · Sogeking · cara a cara · dos jugadas de muestra. */
export const TOMAS = { mar: 3200, augur: 5000, soge: 5000, cara: 3500, muestra: 5200 }, INTRO = TOMAS.mar + TOMAS.augur + TOMAS.soge + TOMAS.cara + TOMAS.muestra;
export const RONDA = 3000, VIVO = 950, CAE = 4900 + VIVO, DOBLE = 4300, NADIE = 3000, FINAL = 8400 + VIVO, REMATE = 15000; // VIVO: el golpe, tal como pasó; luego, la repetición
/** Metros por segundo: caminando y con la mira puesta. */
export const VEL = 4.4, VEL_MIRA = 1.7;
/** Cuánto tarda en acomodarse la mira. */
export const ENTRA = 170;
export const GRACIA = 320, CASI = 70, ATRAS = 420, TOLERA = 0.3, TARDE = 150, INMUNE = 1500, LATIDO = 2200;
/** Lo que se puede escoger (los mismos en lib/chests/rules.ts). `lejos`: 1 cerca · 2 normal · 3 lejos. `aguante` 0 = no se rompen. */
export const ESCOGE = { rondas: [3, 5, 7], vidas: [1, 2, 3], aguante: [1, 2, 4, 0], dura: [30, 45, 60, 90], lejos: [1, 2, 3] }, METROS = { 1: 17, 2: 25, 3: 36 };
/** Metros por segundo de la bala: a distancia normal llega en 0.14 s. */
export const VUELO = 200;
/** recarga (ms) · mas = metros que perdona la puntería · iman = cuánto se frena la mira al pasar sobre alguien · pulso = cuánto se mueve sola la mira (radianes) · brillo = la mira del rival destella cuando te apunta. */
export const NIVEL = {
  1: { recarga: 1100, mas: 0.1, iman: 0.5, pulso: 0, brillo: true },
  2: { recarga: 1500, mas: 0, iman: 0.2, pulso: 0.0011, brillo: true },
  3: { recarga: 1800, mas: 0, iman: 0.08, pulso: 0.0022, brillo: true },
  4: { recarga: 2200, mas: 0, iman: 0, pulso: 0.0034, brillo: false },
};
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const c2 = (n) => Math.round(n * 100) / 100, elige = (k, v, d) => (ESCOGE[k].includes(v) ? v : d);

export function create(count, seed, now, options) {
  const s = { phase: "intro", at: now, until: now + INTRO, level: NIVEL[options?.level] ? options.level : 2, rondas: elige("rondas", options?.rondas, 5), vidas: elige("vidas", options?.vidas, 1), aguante: elige("aguante", options?.aguante, 2), dura: elige("dura", options?.dura, 45), lejos: METROS[elige("lejos", options?.lejos, 2)], round: 0, plano: 0, cub: [[], []], abierto: false, nulas: 0, over: false, wait: 0, foto: 0, vs: null, hechos: [], n: 0, rng: seed >>> 0, bolsa: [], imp: [], balas: [], hist: [[], []], players: Array.from({ length: count }, () => ({ in: true, out: null, w: 0, v: 1, x: 0, z: 2, g: 0, a: 0, m: 0, tiro: 0, inm: 0, q: 0, t: 0, c: 0, mala: 0, tiros: 0, dio: 0, cab: 0, esq: 0 })) };
  acomoda(s, now); return s;
}
/** Los dos tapados, con todos los escondites enteros, en otro acomodo. */
function acomoda(s, now) {
  if (!s.bolsa.length) { s.bolsa = PLANOS.map((_, i) => i); for (let i = s.bolsa.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [s.bolsa[i], s.bolsa[j]] = [s.bolsa[j], s.bolsa[i]]; } if (s.bolsa.at(-1) === s.plano && s.round) s.bolsa.reverse(); }
  s.plano = s.bolsa.pop(); s.cub = [0, 1].map(() => PLANOS[s.plano].l.map(() => s.aguante || 99)); s.abierto = false; s.imp = []; s.balas = []; s.vs = null; const q = salida(s.plano); s.hist = s.players.map(() => [[now, q.x, q.z]]); for (const p of s.players) Object.assign(p, { v: s.vidas, x: q.x, z: q.z, g: 0, a: 0, m: 0, tiro: 0, inm: 0, t: now, mala: 0, c: p.c + 1 });
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; s.foto = now + LATIDO; };
const di = (s, h) => { s.hechos.push({ n: ++s.n, ...h }); if (s.hechos.length > 10) s.hechos.shift(); };
/** ¿Ya puede disparar? */
export const lista = (s, p, t) => t >= p.tiro + NIVEL[s.level].recarga;

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "duelo" || now < s.wait || !Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || data.c !== p.c || !Array.isArray(data.p)) return false;
  const t = Math.round(Math.min(now, Math.max(now - 700, p.t, s.at, Number(data.t) || now))), [x, z] = data.p.map((v) => (Number.isFinite(v) ? v / 100 : NaN)), d = Math.hypot(x - p.x, z - p.z); p.q = data.q;
  if (!(d <= VEL * ((t - p.t) / 1000) * 1.3 + 0.7) || !cabe(x, z, s.plano, s.cub[seat])) { if (++p.mala > 3) { p.mala = 0; p.c++; s.foto = Math.min(s.foto, now); } return false; } // algo no cuadra: a la tercera regresa a donde lo tiene la sala
  const ang = (v, max) => Math.max(-max, Math.min(max, Math.round(Number(v) || 0))); p.mala = 0; p.t = t; p.x = c2(x); p.z = c2(z); p.g = ang(data.g, 13000); p.a = ang(data.a, 9000); p.m = data.m === 1 ? 1 : 0; const h = s.hist[seat]; h.push([t, p.x, p.z]); while (h.length > 2 && h[1][0] < now - 1600) h.shift();
  if (!data.f || t >= s.until || !lista(s, p, t + 130) || (p.v <= 1 && s.imp.some((k) => k.i !== seat))) return true; // recargando, se acabó el tiempo o ya le dieron
  dispara(s, seat, t, now, Array.isArray(data.e) && data.e.every(Number.isFinite) ? { x: data.e[0] / 100, z: data.e[1] / 100 } : null); return true;
}
/** Un tiro, con la misma cuenta en la sala y en el teléfono: con qué escondite choca (`que`, `d`, `k`) y si antes le da a quien se ve en `q` (`g`). */
export function tiro(s, seat, p, q) {
  const o = ojo(p), d = rumbo(p.g / 1e4, p.a / 1e4), c = choca(o, d, s.plano, s.cub[seat], s.cub[1 - seat], s.lejos, s.aguante), g = q ? leDa(o, d, q, s.lejos, NIVEL[s.level].mas) : null;
  return { ...(c ? { que: c.mio ? "mio" : "suyo", d: c.d, k: c.n } : { que: "aire", d: 70 }), g: g && (!c || g.d < c.d) ? g : null };
}
/** Dónde estaba alguien a esa hora, según lo que mandó su teléfono. */
export function donde(l, t) { let k = l.length - 1; while (k > 0 && l[k][0] > t) k--; const [t0, x, z] = l[k], q = l[k + 1]; if (!q || t <= t0) return { x, z }; const de = Math.max(t0, q[0] - 110), u = Math.max(0, Math.min(1, (t - de) / Math.max(1, q[0] - de))); return { x: x + (q[1] - x) * u, z: z + (q[2] - z) * u }; } // si llevaba rato quieto, apenas empezó a caminar
function dispara(s, i, t, now, e) {
  const p = s.players[i], j = 1 - i, sale = Math.max(t, now - TARDE); p.tiro = t; p.tiros++; p.m = 0;
  let ve = null; if (e) for (let u = t; u >= t - ATRAS && !ve; u -= 15) { const q = donde(s.hist[j], u); if (Math.hypot(q.x - e.x, q.z - e.z) < TOLERA) ve = e; } // donde lo veía
  const r = tiro(s, i, p, ve ?? s.players[j]), b = { h: "tiro", i, t: sale, x: p.x, z: p.z, g: p.g, a: p.a, que: r.que, d: c2(r.d), fin: Math.round(sale + (Math.min(r.g?.d ?? r.d, s.lejos + FONDO) / VUELO) * 1000) }; if (r.k !== undefined) b.k = r.k;
  di(s, b); s.balas.push({ ...b, n: s.n, antes: sale - t, le: r.g && { d: r.g.d, cab: r.g.cab, x: (ve ?? s.players[j]).x, z: (ve ?? s.players[j]).z } });
}
/** ¿Eso que le iban a dar ya está atrás de un escondite? `b.le` = donde lo veían · `q` = donde ya estaba. */
export function tapado(s, b, q) {
  const o = ojo(b), d = rumbo(b.g / 1e4, b.a / 1e4), v = [0, 1, 2].map((n) => d[n] * b.le.d + (n === 0 ? b.le.x - q.x : n === 2 ? q.z - b.le.z : 0)), l = Math.hypot(...v), c = choca(o, v.map((n) => n / l), s.plano, s.cub[b.i], s.cub[1 - b.i], s.lejos, s.aguante, l); return Boolean(c && !c.mio);
}
/** Cuándo se puede decidir: en cuanto el otro ya dijo dónde estaba, o al acabarse la gracia. */
const listo = (s, b) => (!b.le || s.players[1 - b.i].t >= b.fin ? b.fin : b.fin + GRACIA);
function decide(s, b) {
  const j = 1 - b.i, p = s.players[b.i], q = s.players[j], ya = b.le?.cab && donde(s.hist[j], b.fin), esq = Boolean(ya && tapado(s, b, ya));
  if (ya && !esq && b.fin >= q.inm) { p.dio++; p.cab++; s.imp.push({ i: b.i, t: b.fin - b.antes, tiro: { i: b.i, x: b.x, z: b.z, g: b.g, a: b.a, d: c2(b.le.d), cab: b.le.cab, e: [c2(ya.x), c2(ya.z)] } }); return di(s, { h: "llega", b: b.n, i: b.i, t: b.fin, que: "cabeza", d: c2(b.le.d) }); }
  const h = { h: "llega", b: b.n, i: b.i, t: b.fin, que: b.que, d: b.d }; if (b.que === "suyo" && s.aguante && s.cub[j][b.k] > 0) { h.k = b.k; h.queda = --s.cub[j][b.k]; } if (esq) { h.esq = 1; q.esq++; } if (b.le && !b.le.cab) h.cuerpo = 1; di(s, h); // al cuerpo no cuenta: solo se le avisa a quien disparó
}
/** El pedacito que basta mandar cuando alguien solo se movió. */
export function ligero(s, seat, data) { if (data?.f || s.phase !== "duelo") return null; const p = s.players[seat]; return { i: seat, p: [Math.round(p.x * 100), Math.round(p.z * 100)], g: p.g, a: p.a, m: p.m, t: p.t, c: p.c }; }

/** Ya se sabe quién disparó primero. */
function resuelve(s, now) {
  const l = s.imp.sort((a, b) => a.t - b.t), valen = l.filter((k, n) => k.t <= l[0].t + CASI && l.findIndex((q) => q.i === k.i) === n); s.imp = []; for (const k of valen) { const q = s.players[1 - k.i]; q.v--; q.inm = now + INMUNE; }
  const caen = s.players.map((p) => p.v <= 0); if (!caen[0] && !caen[1]) { for (const k of valen) di(s, { h: "toque", i: 1 - k.i, t: now, v: s.players[1 - k.i].v }); s.foto = now + LATIDO; return; }
  s.nulas = 0; if (caen[0] && caen[1]) return fin(s, now, -1, "doble", valen); fin(s, now, caen[0] ? 1 : 0, "tiro", valen);
}
function fin(s, now, won, como, l = []) {
  if (won >= 0) s.players[won].w++; const ya = (won >= 0 && s.players[won].w >= s.rondas) || (como === "nadie" && s.nulas >= 3); s.vs = { won, como, tiros: l.map((k) => k.tiro), fin: ya }; s.balas = []; for (const p of s.players) p.m = 0; pasa(s, "cae", now, como === "nadie" ? NADIE : ya ? FINAL : como === "doble" ? DOBLE : CAE);
}
export function wakeAt(s) { if (s.over) return null; if (s.phase !== "duelo") return s.until; return s.balas.length ? Math.min(s.foto, ...s.balas.map((b) => listo(s, b))) : Math.min(s.until, s.foto); }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.round = 1; return pasa(s, "ronda", now, RONDA); }
  if (s.phase === "ronda") { pasa(s, "duelo", now, s.dura * 1000); for (const p of s.players) p.t = now; return; }
  if (s.phase === "duelo") {
    for (const b of s.balas.filter((q) => listo(s, q) <= now)) { s.balas.splice(s.balas.indexOf(b), 1); decide(s, b); }
    if (s.imp.length) { const t1 = Math.min(...s.imp.map((k) => k.t)), otra = s.balas.some((b) => b.le && b.fin - b.antes <= t1 + CASI); if (!otra) return resuelve(s, now); } // si la del otro salió antes o casi a la vez, se espera: gana quien disparó primero, no quien tiene mejor internet
    s.foto = now + LATIDO; if (s.balas.length || now < s.until) return;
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
export const view = ({ rng, bolsa, imp, balas, hist, ...s }) => s;
/** `score` = rondas ganadas; iguales (se fueron los dos), quien atinó más. */
export function places(s) { if (!s.over) return null; return s.players.map((p, seat) => ({ seat, score: p.w, dio: p.dio })).sort((a, b) => b.score - a.score || b.dio - a.dio || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })); }
