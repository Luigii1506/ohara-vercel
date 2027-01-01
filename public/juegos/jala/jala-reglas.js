// Reglas de «La cuerda de Enies Lobby» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Jalar la cuerda por equipos, de 1 contra 1 a 4 contra 4: la banda de Luffy contra el CP9, con el vacío en medio.
//   · ¡JALA!: cuatro botones fijos. Se prende uno, lo tocas, se prende otro. Cada acierto es un jalón. Si te equivocas te resbalas: un momento sin poder jalar y la cuerda se te va un poquito. La serie es la MISMA
//     para todos: gana quien la ve y la toca más rápido, no quien tiene suerte. Picarle a lo loco no sirve.
//   · ¡AGUANTEN!: suena el silbato y los cuatro botones se vuelven uno solo: MANTENLO apretado. Quien aprieta rápido y no suelta se clava en el piso; el equipo que más aguante da un jalón grande. Así se voltea una ronda.
//   · La orilla ayuda a quien va perdiendo: mientras más cerca del vacío está el otro equipo, más cuesta jalarlo.
//   · Los últimos `PRISA` segundos cada jalón vale DOBLE.
//   · Se acaba cuando un equipo cae; si se acaba el tiempo, cae el que tenga la cuerda más lejos. Gana quien junte `gana` rondas.
//   · Cuenta el PROMEDIO del equipo, no la suma: dos contra uno es parejo.
//   · Nada al azar que ayude a alguien y sin poderes, a propósito.
//   · Quien no toca nada en un rato (`AUSENTE`) deja de estorbarle a su equipo: juega por él la computadora, hasta que vuelva a tocar.
//
// Nadie manda cuánto jaló: el teléfono manda { q: número, t: hora, b: qué botón 0–3 · −1 = soltó } y `cuenta` saca la MISMA cuenta en la sala y en cada teléfono, toque por toque (`cola` = lo que falta contar). La sala
// espera `GRACIA` antes de darlo por hecho, por si a alguien se le atora el internet.
// Cómo tocó cada quien (para la tabla de trampas): la sala apunta cuánto tardó en cada botón y el teléfono manda aparte { h: [[q, x, y, ms apretado], …], k: con qué, w, a: pantalla }. No cambia nada del juego ni sale en
// `view`: al terminar va a Ohara (`registro`) y lo lee lib/chests/pulls.ts.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "jala", MIN = 2, MAX = 8;
/** Lo que se escoge: rondas para ganar, segundos por ronda y silbatos («¡Aguanten!») por ronda. El primero de cada `DEF` es lo de siempre. */
export const ESCOGE = { gana: [1, 2, 3], dura: [20, 30, 45], silbatos: [0, 1, 2, 3] }, DEF = { gana: 2, dura: 30, silbatos: 2 };
/** La entrada: la Torre y el vacío · Spandam · llega cada equipo · frente a frente · una jugada de muestra. */
export const TOMAS = { lugar: 3200, spandam: 3400, equipo: 2700, cara: 2100, muestra: 6400 }, INTRO = TOMAS.lugar + TOMAS.spandam + TOMAS.equipo * 2 + TOMAS.cara + TOMAS.muestra;
export const RONDA = 3200, CAE = 5600, FINAL = 9800;
/** Hasta dónde hay que llevar el nudo, en jalones del equipo completo, según cuántos van por equipo (entre más son, más parejo sale el promedio y menos se mueve). Y qué parte de eso si se acabó el tiempo y van iguales. */
export const ORILLA = [0, 6, 4.2, 3.5, 3.1], MUERTE = 0.14;
/** Cuánto menos rinde un jalón con el otro equipo ya en la orilla, y cuánto más el de quien se está cayendo. */
export const CUESTA = 0.45, AFERRA = 0.2;
/** Los últimos ms valen doble. */
export const PRISA = 7000, DOBLE = 2;
/** ¡Aguanten!: cuánto dura, con cuánto aviso se sabe, lo que tarda cualquiera en reaccionar, desde cuándo soltar ya es resbalarse, y el jalón que da [lo menos, por toda la diferencia, lo más], en partes de la orilla. */
export const AGUANTA = 2300, VISTA = 800, REACCIONA = 260, PERDONA = 420, TIRON = [0.16, 1, 0.55];
/** Lo que se va la cuerda por un resbalón. */
export const RESTA = 0.35;
export const AUSENTE = 7000, GRACIA = 300, ATRAS = 500, LATIDO = 300, SIGUE = 2600;
const HECHO = 1600, GUARDA = 900;
/** resbala = cuánto te quedas sin jalar (ms) · dos = de cada cuántos botones sale uno doble y desde qué segundo · cambia = los botones cambian de lugar después de cada silbato. */
export const NIVEL = {
  1: { resbala: 380, dos: 0, desde: 0, cambia: false },
  2: { resbala: 520, dos: 0.14, desde: 10, cambia: false },
  3: { resbala: 660, dos: 0.22, desde: 4, cambia: true },
  4: { resbala: 800, dos: 0.32, desde: 0, cambia: true },
};
/** En Extremo también cambian de lugar cada tantos ms, suene o no el silbato. Sin silbatos, es lo único que los cambia. */
export const BARAJA = 7000;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), corta = (n) => Math.round(n * 1000) / 1000;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Un número 0–1 que da lo mismo en la sala y en los teléfonos. */
const dado = (a, b) => { let t = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(b + 1, 0xc2b2ae35)) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Hacia dónde jala cada equipo: el 0 (Luffy) hacia +, el 1 (CP9) hacia −. */
export const lado = (e) => (e ? -1 : 1);

// ---------- Los equipos ----------
/** El equipo de cada lugar: 0 = Luffy, 1 = CP9. `lugares[i]` = su color en la mesa: pares = Luffy, nones = CP9 (así conforme llegan quedan parejos). Si alguien no llegó y quedan disparejos, se pasa el último. */
export function reparte(n, lugares) {
  const c = Array.from({ length: n }, (_, i) => (Number.isInteger(lugares?.[i]) && lugares[i] >= 0 ? lugares[i] : i)), de = c.map((x) => x % 2), cuantos = (e) => de.filter((x) => x === e).length;
  for (const e of [0, 1]) while (cuantos(e) - cuantos(1 - e) > 1) { let u = -1; de.forEach((x, i) => { if (x === e && (u < 0 || c[i] > c[u])) u = i; }); de[u] = 1 - e; } return de;
}
export const equipo = (s, e) => s.players.flatMap((p, i) => (p.e === e ? [i] : []));
/** El promedio de un equipo. */
const media = (s, e, f) => { const l = s.players.filter((p) => p.e === e); return l.reduce((a, p) => a + f(p), 0) / Math.max(1, l.length); };

// ---------- La serie ----------
/** Los botones que siguen después de `antes` (en bits: 1, 2, 4, 8). Nunca repite: así siempre se nota que cambió. */
function sigue(s, k, antes, t) {
  const N = NIVEL[s.level], sal = s.sal + s.ronda * 7919, hay = [0, 1, 2, 3].filter((b) => !(antes & (1 << b))), a = hay[Math.floor(dado(sal, k) * hay.length)]; if (!N.dos || t - s.at < N.desde * 1000 || dado(sal + 5, k) >= N.dos) return 1 << a;
  const otros = [0, 1, 2, 3].filter((b) => b !== a); return (1 << a) | (1 << otros[Math.floor(dado(sal + 9, k) * 3)]);
}
export const bits = (m) => [0, 1, 2, 3].filter((b) => m & (1 << b));
/** En qué esquina va cada botón a esa hora: `[3, 0, 1, 2]` = el botón 3 va en la primera. */
export function sitios(s, t) {
  if (!s.cambia) return [0, 1, 2, 3]; let n = s.ag.filter((g) => t >= g.u).length; if (s.level === 4 || !s.silbatos) n += Math.floor(Math.max(0, t - s.at) / BARAJA); if (!n) return [0, 1, 2, 3];
  const l = [0, 1, 2, 3], sal = s.sal + s.ronda * 131 + n * 17; for (let i = 3; i > 0; i--) { const j = Math.floor(dado(sal, i) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l.every((b, i) => b === i) ? [2, 3, 0, 1] : l;
}
/** El silbato que está sonando a esa hora, o null. */
export const suena = (s, t) => s.ag.find((g) => t >= g.a && t < g.u) ?? null;
export const resbalado = (p, t) => t < p.sl;
/** Valen doble. */
export const prisa = (s, t) => t >= s.lim - PRISA;
/** Cuánto lleva aguantando en el silbato `g`, de 0 a 1. */
export const aguante = (p, g, t) => clamp((p.ac + (p.h ? Math.max(0, Math.min(t, g.u) - Math.max(p.h, g.a)) : 0)) / (g.u - g.a - REACCIONA), 0, 1);
/** Qué tan cerca está de ganar cada equipo, de −1 a 1 (1 = Luffy ganó). */
export const nudo = (s) => clamp(s.x / s.D, -1, 1);

const nuevo = (e) => ({ in: true, out: null, e, k: 0, b: 1, m: 0, sl: 0, h: 0, ac: 0, dn: 0, d: 0, toca: 0, au: 0, q: 0, rc: 0, fz: 0, n: 0, mal: 0, ag: 0, agn: 0, ax: 0, top: 0 });
export function create(count, seed, now, options) {
  const o = options ?? {}, level = NIVEL[o.level] ? o.level : 2, de = reparte(count, o.lugares), lee = (k) => (ESCOGE[k].includes(o[k]) ? o[k] : DEF[k]);
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, gana: lee("gana"), dura: lee("dura"), silbatos: lee("silbatos"), cambia: typeof o.cambia === "boolean" ? o.cambia : NIVEL[level].cambia, n: count, ronda: 0, gan: [0, 0], ganadas: [], x: 0, D: ORILLA[Math.min(4, Math.max(de.filter((e) => !e).length, de.filter((e) => e).length))], lim: 0, ya: now, wait: 0, foto: 0, sub: 0, fin: null, ag: [], prox: [], cola: [], hechos: [], linea: [], jugado: 0, sal: 0, rng: seed >>> 0, players: de.map(nuevo), toques: de.map(() => ({ r: [], h: [], n: 0 })) };
  s.sal = Math.floor(next(s) * 2 ** 31); return s;
}
const di = (s, h) => s.hechos.push(h);

// ---------- Un jalón ----------
/** La cuerda se mueve `f` (ya promediado) hacia el equipo `e`. Regresa lo que de verdad se movió. */
function jala(s, e, f, t) {
  const va = clamp((s.x * lado(e)) / s.D, -1, 1), m = f * (f < 0 ? 1 : va > 0 ? 1 - CUESTA * va : 1 - AFERRA * va); s.x += lado(e) * m;
  if (Math.abs(s.x) >= s.D * (s.sub ? MUERTE : 1)) s.fin = { t, e: s.x > 0 ? 0 : 1, como: s.sub ? "subita" : "orilla" };
  return m;
}
const cuantos = (s, e) => Math.max(1, s.players.filter((p) => p.e === e).length);
/** Alguien tocó el botón `b` a la hora `t`. */
function toco(s, i, t, b) {
  const p = s.players[i], g = suena(s, t), log = (ok, d = p.d) => { const l = s.toques?.[i]; if (l && p.q0) { l.n += 1; if (l.r.length < GUARDA) l.r.push([p.q0, s.ronda, Math.round(t - s.at), b, ok, Math.round(Math.max(0, t - d))]); } };
  if (b < 0) { p.dn = 0; if (g && p.h) { p.ac += Math.max(0, t - Math.max(p.h, g.a)); p.h = 0; if (t > g.a + PERDONA && t < g.u - 60) { p.sl = t + NIVEL[s.level].resbala * 0.7; di(s, { h: "suelta", i, t }); } } return; }
  p.dn = t; if (g) { if (!p.h && !resbalado(p, t)) { log(4, g.a); p.h = t; di(s, { h: "clava", i, t, n: Math.round(t - g.a) }); } return; }
  if (resbalado(p, t)) return log(3);
  if (!(p.b & (1 << b)) || p.m & (1 << b)) { if (p.m & (1 << b)) return; log(0); p.sl = p.d = t + NIVEL[s.level].resbala; p.m = 0; p.rc = 0; p.mal += 1; di(s, { h: "resbala", i, t, b }); p.fz += jala(s, p.e, -RESTA / cuantos(s, p.e), t) * cuantos(s, p.e); return; }
  p.m |= 1 << b; if (p.m !== p.b) { log(2); return; } log(1); const v = bits(p.b).length * (prisa(s, t) ? DOBLE : 1); p.n += 1; p.rc += 1; p.top = Math.max(p.top, p.rc); p.k += 1; p.b = sigue(s, p.k, p.b, t); p.m = 0; p.d = t; di(s, { h: "jala", i, t, n: v }); p.fz += jala(s, p.e, v / cuantos(s, p.e), t) * cuantos(s, p.e);
}
/** Se acabó el silbato: el equipo que más aguantó da su jalón. */
function cierra(s, g, t) {
  const h = [0, 1].map((e) => media(s, e, (p) => aguante(p, g, g.u))), dif = h[0] - h[1]; for (const p of s.players) { const f = aguante(p, g, g.u); p.ag += f; p.agn += 1; p.ax = f; p.h = p.ac = 0; p.sl = 0; p.d = t; p.au = Math.max(p.au, t + 350); }
  if (Math.abs(dif) < 0.025) { g.r = { e: -1, h: h.map(corta), f: 0 }; di(s, { h: "nadie", i: -1, t }); return; } const e = dif > 0 ? 0 : 1, f = s.D * Math.min(TIRON[2], TIRON[0] + Math.abs(dif) * TIRON[1]); g.r = { e, h: h.map(corta), f: corta(f) }; di(s, { h: "tiron", i: -1, e, t, n: corta(f) }); const m = jala(s, e, f, t); for (const p of s.players) if (p.e === e) p.fz += h[e] ? (m * p.ax) / h[e] : m;
}
/** La computadora juega por quien no toca nada (o se salió). */
function solo(s, i, t) {
  const p = s.players[i], g = suena(s, t), r = dado(s.sal + i * 97 + s.ronda, Math.floor(t) & 0xffff); if (g) { if (!p.h) p.h = t; p.au = g.u + 380; return; } if (resbalado(p, t)) { p.au = p.sl + 300; return; }
  const falta = bits(p.b & ~p.m)[0]; p.q0 = 0; /* no fue esta persona: no se apunta */ toco(s, i, t, falta); p.au = t + (p.m ? 170 : 520 + r * 190);
}
/** Avanza el juego hasta esa hora, cosa por cosa y en orden. */
export function cuenta(s, hasta) {
  if (s.phase !== "jala") return; let tope = 4000;
  while (!s.fin && tope-- > 0) {
    let t = s.cola[0]?.t ?? Infinity, que = "toque", quien = null;
    for (const g of s.ag) { if (!g.r && g.u < t) { t = g.u; que = "cierra"; quien = g; } if (!g.ya && g.a < t) { t = g.a; que = "abre"; quien = g; } }
    s.players.forEach((p, i) => { if (p.au < t) { t = p.au; que = "solo"; quien = i; } }); if (!s.sub && s.lim < t) { t = s.lim; que = "tiempo"; } const m = s.ya + 500 - ((s.ya - s.at) % 500); if (m < t) { t = m; que = "linea"; }
    if (t > hasta) return; s.ya = Math.max(s.ya, t);
    if (que === "linea") { const l = s.linea[s.ronda - 1]; if (l && l.length < 200) l.push(Math.round(nudo(s) * 100)); }
    else if (que === "toque") { const c = s.cola.shift(), p = s.players[c.i]; p.q0 = c.q; p.toca = t; p.au = t + AUSENTE; toco(s, c.i, t, c.b); }
    else if (que === "abre") { quien.ya = 1; for (const p of s.players) { p.h = p.dn && t - p.dn < 170 ? t : 0; p.ac = 0; p.sl = Math.min(p.sl, t); if (t - p.toca > AUSENTE) p.au = t + 430; } di(s, { h: "silbato", i: -1, t }); }
    else if (que === "cierra") cierra(s, quien, t);
    else if (que === "solo") solo(s, quien, t);
    else if (Math.abs(s.x) < s.D * 0.03) { s.sub = t; di(s, { h: "subita", i: -1, t }); } else s.fin = { t, e: s.x > 0 ? 0 : 1, como: "tiempo" };
    if (s.hechos.length > 24) s.hechos = s.hechos.filter((h) => h.t > t - HECHO);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Cómo tocó: solo se apunta, no hay que avisarle a nadie. */
function apunta(s, seat, d) { const l = s.toques?.[seat]; if (!l || !["t", "m", "k", "x"].includes(d.k) || !Array.isArray(d.h) || d.h.length > 60 || l.h.length + d.h.length > GUARDA) return; const num = (v, a) => Math.min(a, Math.max(0, Math.round(Number(v)) || 0)); l.w = num(d.w, 9999); l.a = num(d.a, 9999); for (const h of d.h) if (Array.isArray(h)) l.h.push([num(h[0], 1e6), d.k, num(h[1], 9999), num(h[2], 9999), num(h[3], 9999)]); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (data?.h !== undefined) { if (p) apunta(s, seat, data); return false; }
  if (!p || s.phase !== "jala" || s.fin || now < s.wait) return false; if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || ![-1, 0, 1, 2, 3].includes(data.b)) return false;
  cuenta(s, now - GRACIA); if (s.fin || s.cola.length > 300) return false; const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0);
  p.q = data.q; forma(s, { i: seat, q: data.q, b: data.b, t: Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))) }); return true;
}
/** Basta con decirles a todos lo que tocó: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → ronda → jala → cae → … → over ----------
function prepara(s, now) { s.phase = "ronda"; s.at = now; s.until = now + RONDA; s.ronda += 1; s.x = 0; s.fin = null; s.sub = 0; s.ag = []; s.prox = []; s.cola = []; s.hechos = []; s.wait = 0; s.ya = now; for (const p of s.players) Object.assign(p, { k: 0, b: 1, m: 0, sl: 0, h: 0, ac: 0, dn: 0, rc: 0 }); }
function arranca(s, now) {
  s.phase = "jala"; s.at = s.ya = now; s.lim = now + s.dura * 1000; s.until = now + 3_600_000; s.foto = now + LATIDO; s.linea.push([]); const uno = sigue(s, 0, 0, now); for (const p of s.players) { p.b = uno; p.d = now; p.au = now + AUSENTE; p.toca = p.toca || now; if (now - p.toca > AUSENTE) p.au = now + 700; }
  // Los silbatos: repartidos entre el segundo 5 y antes de que valga doble, cada uno en su pedazo.
  const de = 5000, a = s.dura * 1000 - PRISA - AGUANTA - 400, n = Math.min(s.silbatos, Math.floor((a - de) / (AGUANTA + 700)) + 1), pedazo = (a - de) / Math.max(1, n); for (let i = 0; i < n; i++) { const t = Math.round(now + de + pedazo * i + next(s) * Math.max(0, pedazo - (i < n - 1 ? AGUANTA + 900 : 0))); s.prox.push({ a: t, u: t + AGUANTA }); }
}
export function wakeAt(s) { if (s.over) return null; return s.phase === "jala" ? Math.min(s.foto, s.prox[0] ? s.prox[0].a - VISTA : Infinity) : s.until; }
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return prepara(s, now); if (s.phase === "ronda") return arranca(s, now);
  if (s.phase === "jala") {
    while (s.prox.length && now >= s.prox[0].a - VISTA) s.ag.push(s.prox.shift()); if (now >= s.foto) s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (!s.fin) return;
    s.gan[s.fin.e] += 1; s.ganadas.push(s.fin.e); s.jugado += s.fin.t - s.at; const acaba = s.gan[s.fin.e] >= s.gana; s.phase = "cae"; s.at = now; s.until = now + (acaba ? FINAL : CAE); s.acaba = acaba; s.cola = []; return;
  }
  if (!s.acaba) return prepara(s, now); s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todo sigue donde iba, con 3, 2, 1 (`wait`). Un silbato a medias vuelve a empezar. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "jala") { s.at += d; s.until += d; return; } cuenta(s, pausedAt); const k = d + SIGUE;
  for (const q of ["at", "until", "lim", "ya", "foto"]) s[q] += k; if (s.sub) s.sub += k; if (s.fin) s.fin.t += k; for (const g of [...s.ag, ...s.prox]) { g.a += k; g.u += k; } for (const h of s.hechos) h.t += k; s.wait = now + SIGUE; s.ya = Math.max(s.ya, s.wait); s.foto = s.wait + LATIDO; s.cola = [];
  for (const p of s.players) { for (const q of ["sl", "d", "toca", "au"]) if (p[q]) p[q] += k; p.au = Math.max(p.au, s.wait + 900); p.h = p.ac = p.dn = 0; } const g = s.ag.find((x) => x.ya && !x.r); if (g) { const u = s.wait + 700 - g.a; g.ya = 0; g.a += u; g.u += u; for (const x of s.prox) { x.a += u; x.u += u; } s.lim = Math.max(s.lim, g.u + PRISA); }
}
export const view = ({ rng, prox, toques, ...s }) => s; // sin el azar, los silbatos que vienen ni cómo toca cada quien
/** Para Ohara al terminar: cómo tocó cada lugar. `r` = [número, ronda, ms de la ronda, botón, 1 bien · 0 mal · 2 medio doble · 3 resbalado · 4 aguanta, ms que tardó] · `h` = [número, con qué, x, y, ms apretado]. */
export const registro = (s) => s.toques?.map((l, i) => ({ g: "jala", v: 1, level: s.level, e: s.players[i].e, gano: s.gan[s.players[i].e] >= s.gana, doriki: doriki(s, i), n: l.n, w: l.w ?? 0, a: l.a ?? 0, r: l.r, h: l.h })) ?? null;

// ---------- El resultado ----------
/** La fuerza de alguien, como la mide el CP9: cuánto movió la cuerda de verdad por segundo, en miles (Lucci tiene 4,000). Cada jalón cuenta lo que la movió, y el del silbato se reparte según lo que aguantó cada quien: así, quien gana
 * una ronda siempre es el equipo que sumó más. */
export const doriki = (s, i) => Math.max(0, Math.round((s.players[i].fz / Math.max(1, (s.jugado || s.ya - s.at) / 1000)) * 100) * 10);
/** Qué parte de la fuerza de su equipo puso cada quien (suma 100). */
export function aporte(s) {
  const r = s.players.map(() => 0); for (const e of [0, 1]) { const l = equipo(s, e), all = l.reduce((a, i) => a + Math.max(0, s.players[i].fz), 0); if (!all) { l.forEach((i) => (r[i] = Math.round(100 / l.length))); continue; } const x = l.map((i) => (Math.max(0, s.players[i].fz) * 100) / all), y = x.map(Math.floor); let q = 100 - y.reduce((a, b) => a + b, 0); x.map((v, j) => [v - y[j], j]).sort((a, b) => b[0] - a[0]).forEach(([, j]) => { if (q-- > 0) y[j] += 1; }); l.forEach((i, j) => (r[i] = y[j])); } return r;
}
/** Todos los del equipo que gana quedan en 1.º y los otros en 2.º. `score` = su Doriki. */
export function places(s) { if (!s.over) return null; const e = s.gan[0] >= s.gana ? 0 : 1; return s.players.map((p, seat) => ({ seat, place: p.e === e ? 1 : 2, score: doriki(s, seat) })).sort((a, b) => a.place - b.place || b.score - a.score || a.seat - b.seat); }
