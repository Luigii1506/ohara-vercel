// Reglas de «La cuerda de Enies Lobby» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Jalar la cuerda por equipos, de 1 contra 1 a 4 contra 4: la banda de Luffy contra el CP9, con el vacío en medio.
// Rehecho el 2027-01-01 (dueño: «no se entiende eso de mantener, yo lo pensaba más de dar taps rápidos y que va variando»): ya no hay silbato ni nada que se mantenga. UNA sola regla:
//   · PÍCALE RÁPIDO AL QUE BRILLA: de los cuatro botones brilla uno y cada toque es un jalón, todos los que alcances. Al ratito brilla otro: te cambias y le sigues. A veces brillan dos (uno con cada pulgar) y a veces los cuatro se
//     vuelven UNO GIGANTE. Cuáles brillan y cuándo cambian es lo MISMO para todos.
//   · Tocar uno apagado = te resbalas: un momento sin jalar y la cuerda se te va un poquito. Recién que cambian se perdona (`perdona`): nadie suelta al instante. En Fácil no te resbalas, solo no cuenta.
//   · Los últimos `PRISA` segundos: el botón gigante y cada toque vale DOBLE.
//   · La orilla ayuda a quien va perdiendo: mientras más cerca del vacío está el otro equipo, más cuesta jalarlo.
//   · Se acaba cuando un equipo cae; si se acaba el tiempo, cae el que tenga la cuerda más lejos. Gana quien junte `gana` rondas.
//   · Cuenta el PROMEDIO del equipo, no la suma: dos contra uno es parejo. Nada al azar que ayude a alguien y sin poderes, a propósito.
//   · Nadie jala más de `TOPE` veces por segundo: los botones turbo no sirven. Picarle a los cuatro a la vez, tampoco (gasta el tope y te resbalas).
//   · Quien no toca nada en un rato (`AUSENTE`) deja de estorbarle a su equipo: juega por él la computadora, hasta que vuelva a tocar.
//
// Nadie manda cuánto jaló: el teléfono manda de a montoncitos { l: [[número, hora, qué botón 0–3], …] } y `cuenta` saca la MISMA cuenta en la sala y en cada teléfono, toque por toque (`cola` = lo que falta contar). La sala
// espera `GRACIA` antes de darlo por hecho, por si a alguien se le atora el internet.
// Cómo tocó cada quien (para la tabla de trampas): la sala apunta cada toque y el teléfono manda aparte { h: [[número, x, y, ms apretado], …], k: con qué, w, a: pantalla }. No cambia nada del juego ni sale en
// `view`: al terminar va a Ohara (`registro`) y lo lee lib/chests/pulls.ts.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "jala", MIN = 2, MAX = 8;
/** Lo que se escoge: rondas para ganar y segundos por ronda. */
export const ESCOGE = { gana: [1, 2, 3], dura: [20, 30, 45] }, DEF = { gana: 2, dura: 30 };
/** La entrada: la Torre y el vacío · Spandam · llega cada equipo · frente a frente · una jugada de muestra. */
export const TOMAS = { lugar: 3200, spandam: 3400, equipo: 2700, cara: 2100, muestra: 6400 }, INTRO = TOMAS.lugar + TOMAS.spandam + TOMAS.equipo * 2 + TOMAS.cara + TOMAS.muestra;
export const RONDA = 3200, CAE = 5600, FINAL = 9800;
/** Hasta dónde hay que llevar el nudo, en toques del equipo completo, según cuántos van por equipo (entre más son, más parejo sale el promedio y menos se mueve). Y qué parte de eso si se acabó el tiempo y van iguales: cada vez menos, para que nunca dure más de 5 segundos. */
export const ORILLA = [0, 15, 12, 10, 9], MUERTE = 0.22;
/** Cuánto menos rinde un jalón con el otro equipo ya en la orilla, y cuánto más el de quien se está cayendo. */
export const CUESTA = 0.14, AFERRA = 0.07;
/** Los últimos ms valen doble, con el botón gigante. */
export const PRISA = 7000, DOBLE = 2;
/** Los cuatro juntos: el botón gigante. Cuánto dura el de media ronda y en qué parte de la ronda sale. */
export const TODOS = 15, GIGANTE = 2600, MITAD = 0.42;
/** El tirón: el primer toque al cambiar de botón vale hasta [0] si fue en menos de [1] ms, y baja parejo hasta valer 1 a los [2] ms. Por eso quien se fija le gana a quien solo pica. */
export const TIRON = [7, 260, 850];
/** Lo que se va la cuerda por un resbalón. */
export const RESTA = 1.2;
/** Lo más que cuenta por segundo, y cuántos seguidos se aguantan de golpe (dos pulgares a la vez). */
export const TOPE = 15, COLCHON = 3;
/** Con cuánto aviso saben los teléfonos lo que sigue: para que cambie en todos a la vez. */
export const VISTA = 900;
export const AUSENTE = 3500, GRACIA = 300, ATRAS = 500, LATIDO = 300, SIGUE = 2600;
const HECHO = 1600, GUARDA = 700;
/** dura = cuánto brilla cada uno al empezar y al final de la ronda (ms) · dos = de cada cuántas veces brillan dos · resbala = cuánto te quedas sin jalar (0 = no te resbalas) · perdona = cuánto se perdona el botón de antes. */
export const NIVEL = {
  1: { dura: [3600, 2700], dos: 0.25, resbala: 0, perdona: 800 },
  2: { dura: [3000, 1800], dos: 0.34, resbala: 420, perdona: 560 },
  3: { dura: [2400, 1300], dos: 0.42, resbala: 560, perdona: 450 },
  4: { dura: [1900, 850], dos: 0.5, resbala: 700, perdona: 380 },
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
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

// ---------- Lo que brilla ----------
export const bits = (m) => [0, 1, 2, 3].filter((b) => m & (1 << b));
/** Lo que brilla a esa hora: { a: desde cuándo, b: cuáles (en bits: 1, 2, 4, 8; 15 = el gigante) }, o null. */
export const brilla = (s, t) => s.tan.findLast((q) => t >= q.a) ?? null;
/** ¿Hay que fijarse para pegarle? No cuenta el primero de la ronda ni el gigante, ni el que sale después del gigante: ahí ya se venía picando. */
const sorpresa = (s, q) => { const u = s.tan[s.tan.indexOf(q) - 1]; return Boolean(u) && u.b !== TODOS && q.b !== TODOS; };
/** Los que brillaban antes y todavía se perdonan. */
const perdonados = (s, q, t) => (t - q.a < NIVEL[s.level].perdona ? (s.tan[s.tan.indexOf(q) - 1]?.b ?? 0) : 0);
/** Toda la ronda, desde su hora `t0`: uno primero, luego uno o dos, cada vez más seguido; el gigante a media ronda y otra vez al final. */
function serie(s, t0) {
  const N = NIVEL[s.level], fin = s.dura * 1000 - PRISA, l = []; let t = 0, antes = 0, gigante = false;
  while (t < fin) {
    const k = t / fin; let b, d = mix(N.dura[0], N.dura[1], k) * (0.8 + next(s) * 0.4);
    if (!gigante && k > MITAD) { b = TODOS; d = GIGANTE; gigante = true; }
    else if (l.length && next(s) < N.dos) { const u = antes === TODOS ? 0 : antes, cual = (x, y) => (u & x ? y : u & y ? x : next(s) < 0.5 ? x : y); b = cual(1, 4) | cual(2, 8); } // uno de cada lado, para los dos pulgares, y nunca los de antes
    else { const hay = [1, 2, 4, 8].filter((q) => antes === TODOS || !(q & antes)); b = hay[Math.floor(next(s) * hay.length)]; }
    l.push({ a: Math.round(t0 + t), b }); antes = b; t += d; if (fin - t < N.dura[1] * 0.6) break;
  }
  l.push({ a: t0 + fin, b: TODOS }); return l;
}
export const resbalado = (p, t) => t < p.sl;
/** Valen doble. */
export const prisa = (s, t) => t >= s.lim - PRISA;
/** Qué tan cerca está de ganar cada equipo, de −1 a 1 (1 = Luffy ganó). */
export const nudo = (s) => clamp(s.x / s.D, -1, 1);

/** sl = resbalado hasta · toca = su último toque · au = cuándo juega por él la computadora · cu, ct = el tope · rc, top = racha · fz = su fuerza · n = jalones · mal = resbalones · re, ren = lo que tardó en cambiar de botón, y cuántas veces · v = la última vez que cambió. */
const nuevo = (e) => ({ in: true, out: null, e, sl: 0, toca: 0, au: 0, cu: COLCHON, ct: 0, q: 0, rc: 0, fz: 0, n: 0, mal: 0, top: 0, re: 0, ren: 0, v: 0 });
export function create(count, seed, now, options) {
  const o = options ?? {}, level = NIVEL[o.level] ? o.level : 2, de = reparte(count, o.lugares), lee = (k) => (ESCOGE[k].includes(o[k]) ? o[k] : DEF[k]);
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, gana: lee("gana"), dura: lee("dura"), n: count, ronda: 0, gan: [0, 0], ganadas: [], x: 0, D: ORILLA[Math.min(4, Math.max(de.filter((e) => !e).length, de.filter((e) => e).length))], lim: 0, ya: now, wait: 0, foto: 0, sub: 0, fin: null, tan: [], prox: [], cola: [], hechos: [], linea: [], jugado: 0, sal: 0, rng: seed >>> 0, players: de.map(nuevo), toques: de.map(() => ({ r: [], h: [], n: 0 })) };
  s.sal = Math.floor(next(s) * 2 ** 31); return s;
}
const di = (s, h) => s.hechos.push(h);

// ---------- Un jalón ----------
/** La cuerda se mueve `f` (ya promediado) hacia el equipo `e`. Regresa lo que de verdad se movió. */
function jala(s, e, f, t) {
  const va = clamp((s.x * lado(e)) / s.D, -1, 1), m = f * (f < 0 || s.sub ? 1 : va > 0 ? 1 - CUESTA * va : 1 - AFERRA * va); s.x += lado(e) * m;
  if (Math.abs(s.x) >= s.D * (s.sub ? Math.max(0.01, MUERTE * (1 - (t - s.sub) / 5000)) : 1)) s.fin = { t, e: s.x > 0 ? 0 : 1, como: s.sub ? "subita" : "orilla" };
  return m;
}
const cuantos = (s, e) => Math.max(1, s.players.filter((p) => p.e === e).length);
/** Alguien tocó el botón `b` a la hora `t`. */
function toco(s, i, t, b) {
  const p = s.players[i], g = brilla(s, t), N = NIVEL[s.level]; if (!g) return;
  const log = (ok) => { const l = s.toques?.[i]; if (l && p.q0) { l.n += 1; if (l.r.length < GUARDA) l.r.push([p.q0, s.ronda, Math.round(t - s.at), b, ok, ok === 1 && p.v !== g.a && sorpresa(s, g) ? Math.max(1, Math.round(t - g.a)) : 0]); } };
  p.cu = Math.min(COLCHON, p.cu + ((t - p.ct) * TOPE) / 1000); p.ct = t; if (p.cu < 1) return log(4); p.cu -= 1; if (resbalado(p, t)) return log(3);
  if (!(g.b & (1 << b))) { if (!N.resbala || perdonados(s, g, t) & (1 << b)) return log(2); log(0); p.sl = t + N.resbala; p.rc = 0; p.mal += 1; di(s, { h: "resbala", i, t, b }); p.fz += jala(s, p.e, -RESTA / cuantos(s, p.e), t) * cuantos(s, p.e); return; }
  log(1); let v = prisa(s, t) ? DOBLE : 1; if (p.v !== g.a) { p.v = g.a; if (sorpresa(s, g)) { if (p.q0) { p.re += t - g.a; p.ren += 1; } const f = 1 - clamp((t - g.a - TIRON[1]) / (TIRON[2] - TIRON[1]), 0, 1); v += f * (TIRON[0] - 1); if (f > 0.5) di(s, { h: "tiron", i, t, n: t - g.a }); } } p.n += 1; p.rc += 1; p.top = Math.max(p.top, p.rc); p.fz += jala(s, p.e, v / cuantos(s, p.e), t) * cuantos(s, p.e);
}
/** La computadora juega por quien no toca nada (o se salió). */
function solo(s, i, t) {
  const p = s.players[i], g = brilla(s, t), r = dado(s.sal + i * 97 + s.ronda, Math.floor(t) & 0xffff); if (resbalado(p, t)) { p.au = p.sl + 200; return; } if (!g || t - g.a < 430) { p.au = (g?.a ?? t) + 440 + r * 120; return; }
  p.q0 = 0; /* no fue esta persona: no se apunta */ const l = bits(g.b); toco(s, i, t, l[p.n % l.length]); p.au = t + 142 + r * 50;
}
/** Avanza el juego hasta esa hora, cosa por cosa y en orden. */
export function cuenta(s, hasta) {
  if (s.phase !== "jala") return; let tope = 6000;
  while (!s.fin && tope-- > 0) {
    let t = s.cola[0]?.t ?? Infinity, que = "toque", quien = null;
    s.players.forEach((p, i) => { if (p.au < t) { t = p.au; que = "solo"; quien = i; } }); if (!s.sub && s.lim < t) { t = s.lim; que = "tiempo"; } const m = s.ya + 500 - ((s.ya - s.at) % 500); if (m < t) { t = m; que = "linea"; }
    if (t > hasta) return; s.ya = Math.max(s.ya, t);
    if (que === "linea") { const l = s.linea[s.ronda - 1]; if (l && l.length < 200) l.push(Math.round(nudo(s) * 100)); }
    else if (que === "toque") { const c = s.cola.shift(), p = s.players[c.i]; p.q0 = c.q; p.toca = t; p.au = t + AUSENTE; toco(s, c.i, t, c.b); }
    else if (que === "solo") solo(s, quien, t);
    else if (Math.abs(s.x) < s.D * 0.03) { s.sub = t; di(s, { h: "subita", i: -1, t }); } else s.fin = { t, e: s.x > 0 ? 0 : 1, como: "tiempo" };
    if (s.hechos.length > 12) s.hechos = s.hechos.filter((h) => h.t > t - HECHO);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Cómo tocó: solo se apunta, no hay que avisarle a nadie. */
function apunta(s, seat, d) { const l = s.toques?.[seat]; if (!l || !["t", "m", "k", "x"].includes(d.k) || !Array.isArray(d.h) || d.h.length > 60 || l.h.length + d.h.length > GUARDA) return; const num = (v, a) => Math.min(a, Math.max(0, Math.round(Number(v)) || 0)); l.w = num(d.w, 9999); l.a = num(d.a, 9999); for (const h of d.h) if (Array.isArray(h)) l.h.push([num(h[0], 1e6), d.k, num(h[1], 9999), num(h[2], 9999), num(h[3], 9999)]); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. Llegan de a montoncitos (`l`) o de uno en uno. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (data?.h !== undefined) { if (p) apunta(s, seat, data); return false; }
  if (!p || s.phase !== "jala" || s.fin || now < s.wait) return false; const l = Array.isArray(data?.l) ? data.l.slice(0, 20) : [[data?.q, data?.t, data?.b]]; let va = false;
  cuenta(s, now - GRACIA); if (s.fin) return false; let ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0);
  for (const m of l) { const [q, t, b] = Array.isArray(m) ? m : []; if (!Number.isInteger(q) || q <= p.q || q > p.q + 5000 || ![0, 1, 2, 3].includes(b) || s.cola.length > 400) continue; p.q = q; ultima = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(t) || now)))); forma(s, { i: seat, q, b, t: ultima }); va = true; }
  return va;
}
/** Basta con decirles a todos lo que tocó: cada teléfono lo cuenta igual que la sala. `m` = [de quién, [número, hora, botón], …]. */
export function ligero(s, seat, data) { const q = new Set((Array.isArray(data.l) ? data.l : [[data.q]]).map((m) => m?.[0])), l = s.cola.filter((m) => m.i === seat && q.has(m.q)); return l.length ? { m: [seat, ...l.map((m) => [m.q, m.t, m.b])] } : null; }
/** El teléfono recibe ese pedacito: lo forma igual que la sala. */
export function recibe(s, m) { const [i, ...l] = m, p = s.players[i]; let va = false; for (const [q, t, b] of l) if (p && q > p.q) { p.q = q; forma(s, { i, q, b, t }); va = true; } return va; }

// ---------- Las fases: intro → ronda → jala → cae → … → over ----------
function prepara(s, now) { s.phase = "ronda"; s.at = now; s.until = now + RONDA; s.ronda += 1; s.x = 0; s.fin = null; s.sub = 0; s.tan = []; s.prox = []; s.cola = []; s.hechos = []; s.wait = 0; s.ya = now; for (const p of s.players) Object.assign(p, { sl: 0, rc: 0, cu: COLCHON, ct: now, v: 0 }); }
function arranca(s, now) {
  s.phase = "jala"; s.at = s.ya = now; s.lim = now + s.dura * 1000; s.until = now + 3_600_000; s.foto = now + LATIDO; s.linea.push([]); s.prox = serie(s, now); while (s.prox.length && now >= s.prox[0].a - VISTA) s.tan.push(s.prox.shift());
  for (const p of s.players) { p.au = now + AUSENTE; p.toca = p.toca || now; if (now - p.toca > AUSENTE) p.au = now + 600; }
}
export function wakeAt(s) { if (s.over) return null; return s.phase === "jala" ? Math.min(s.foto, s.prox[0] ? s.prox[0].a - VISTA : Infinity) : s.until; }
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return prepara(s, now); if (s.phase === "ronda") return arranca(s, now);
  if (s.phase === "jala") {
    while (s.prox.length && now >= s.prox[0].a - VISTA) s.tan.push(s.prox.shift()); if (now >= s.foto) s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (!s.fin) return;
    s.gan[s.fin.e] += 1; s.ganadas.push(s.fin.e); s.jugado += s.fin.t - s.at; const acaba = s.gan[s.fin.e] >= s.gana; s.phase = "cae"; s.at = now; s.until = now + (acaba ? FINAL : CAE); s.acaba = acaba; s.cola = []; return;
  }
  if (!s.acaba) return prepara(s, now); s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todo sigue donde iba, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "jala") { s.at += d; s.until += d; return; } cuenta(s, pausedAt); const k = d + SIGUE;
  for (const q of ["at", "until", "lim", "ya", "foto"]) s[q] += k; if (s.sub) s.sub += k; if (s.fin) s.fin.t += k; for (const g of [...s.tan, ...s.prox]) g.a += k; for (const h of s.hechos) h.t += k; s.wait = now + SIGUE; s.ya = Math.max(s.ya, s.wait); s.foto = s.wait + LATIDO; s.cola = [];
  for (const p of s.players) { for (const q of ["sl", "toca", "au", "ct", "v"]) if (p[q]) p[q] += k; p.au = Math.max(p.au, s.wait + 700); }
}
export const view = ({ rng, prox, toques, ...s }) => s; // sin el azar, lo que va a brillar ni cómo toca cada quien
/** Para Ohara al terminar: cómo tocó cada lugar. `r` = [número, ronda, ms de la ronda, botón, 1 jaló · 0 resbaló · 2 perdonado · 3 resbalado · 4 pasó del tope, ms que tardó en cambiarse (solo el primero de cada vez que cambia)] · `h` = [número, con qué, x, y, ms apretado]. */
export const registro = (s) => s.toques?.map((l, i) => ({ g: "jala", v: 2, level: s.level, e: s.players[i].e, gano: s.gan[s.players[i].e] >= s.gana, doriki: doriki(s, i), n: l.n, w: l.w ?? 0, a: l.a ?? 0, r: l.r, h: l.h })) ?? null;

// ---------- El resultado ----------
/** La fuerza de alguien, como la mide el CP9: cuánto movió la cuerda de verdad por segundo (Lucci tiene 4,000: unos 10 toques buenos por segundo). Así, quien gana una ronda siempre es el equipo que sumó más. */
export const doriki = (s, i) => Math.max(0, Math.round((s.players[i].fz / Math.max(1, (s.jugado || s.ya - s.at) / 1000)) * 32) * 10);
/** Qué parte de la fuerza de su equipo puso cada quien (suma 100). */
export function aporte(s) {
  const r = s.players.map(() => 0); for (const e of [0, 1]) { const l = equipo(s, e), all = l.reduce((a, i) => a + Math.max(0, s.players[i].fz), 0); if (!all) { l.forEach((i) => (r[i] = Math.round(100 / l.length))); continue; } const x = l.map((i) => (Math.max(0, s.players[i].fz) * 100) / all), y = x.map(Math.floor); let q = 100 - y.reduce((a, b) => a + b, 0); x.map((v, j) => [v - y[j], j]).sort((a, b) => b[0] - a[0]).forEach(([, j]) => { if (q-- > 0) y[j] += 1; }); l.forEach((i, j) => (r[i] = y[j])); } return r;
}
/** Todos los del equipo que gana quedan en 1.º y los otros en 2.º. `score` = su Doriki. */
export function places(s) { if (!s.over) return null; const e = s.gan[0] >= s.gana ? 0 : 1; return s.players.map((p, seat) => ({ seat, place: p.e === e ? 1 : 2, score: doriki(s, seat) })).sort((a, b) => a.place - b.place || b.score - a.score || a.seat - b.seat); }
/** Toques por segundo de alguien, y lo que tarda en cambiarse de botón (ms; null = no se sabe). */
export const ritmo = (s, i) => Math.round((s.players[i].n / Math.max(1, (s.jugado || s.ya - s.at) / 1000)) * 10) / 10, cambio = (s, i) => (s.players[i].ren ? Math.round(s.players[i].re / s.players[i].ren) : null);
