// Reglas de «Duelo de patadas» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// 1 contra 1: Sanji contra Mr. 2 en Alubarna. La mecánica es la de Divekick, sin nada al azar y con un botón para cada cosa (dueño 2026-12-31: con dos,
// patada y atrás eran el mismo y quien quería huir rápido acababa pateando hacia el rival):
//   · BRINCA: derecho para arriba. No se camina: la única forma de avanzar es patear.
//   · PATADA en el aire: bajas en diagonal hacia el otro. Mientras más alto la tires, más lejos llegas. En el piso no hace nada.
//   · ATRÁS en el piso: un brinquito para alejarte; manteniéndolo, el teléfono manda otro cada vez que caes. Desde ahí también se puede patear, si tú quieres.
//   · Una patada que da = un punto. El pie que va más arriba le gana al que va más abajo; pie contra pie chocan y los dos salen rebotados.
//   · Al caer de una patada tardas tantito en poder moverte: quien falla queda vendido.
//   · A los 15 s el punto es de quien esté más cerca de la raya de en medio: esconderse en la orilla no sirve.
// Nadie manda qué pasó ni dónde está: el teléfono manda { r: ronda, n: número, a: "b" brinca | "p" patada | "r" atrás, t: hora en que tocó } y `cuenta` saca la MISMA
// cuenta en la sala y en cada teléfono, en pasitos de `PASO` ms (solo + − × ÷: da igual en cualquier navegador). `base` = lo ya cerrado, `q` = lo que se tocó
// después. La sala cierra `GRACIA` atrás, por si a alguien se le atora el internet.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "patadas", MIN = 2, MAX = 2;
/** La entrada (ms): Alubarna, Vivi en su balcón, llega cada quien, frente a frente y una jugada de muestra. */
export const TOMAS = { ciudad: 3400, vivi: 3400, entra: 2600, cara: 2200, muestra: 8900 }, INTRO = TOMAS.ciudad + TOMAS.vivi + TOMAS.entra * 2 + TOMAS.cara + TOMAS.muestra;
export const RONDA = 1700, PUNTO = 3300, FINAL = 11_500, LIMITE = 15_000;
/** Con cuántos puntos se puede jugar. */
export const METAS = [3, 5, 7];
/** Cuánto se espera un toque que viene en camino por internet · cada cuánto se cierra la cuenta aunque nadie toque. */
export const GRACIA = 320, LATIDO = 500;
export const PASO = 10;
/** Hasta dónde llega la calle · dónde empieza cada quien (después de un empate, más juntos). */
export const CANCHA = 5.6, LADO = 3, JUNTOS = 2;
/** Un toque que llega tantito antes de poder se guarda · desde qué altura sale la patada al ir subiendo. */
export const GUARDA = 170, ALTURA = 0.5;
/** Brinco (rapidez y gravedad) · patada (hacia el frente y hacia abajo) · brinquito para atrás · choque de pies. */
const SUBE = 11.7, CAE = 26, PATEA = [8.6, 8], ATRAS = [4.4, 6.2], REBOTA = [4.6, 6.4];
/** Lo que mide cada quien, igual a como se ve. El pie que pega (desde sus pies) y su tamaño · a quién le da: [x, y, radio] del cuerpo y de la cabeza, parado y pateando. */
export const PIE = [0.86, 0.16, 0.2], CUERPO = [[0, 0.5, 0.36], [0, 1.24, 0.6]], PATEANDO = [[-0.06, 0.72, 0.34], [-0.42, 1.3, 0.54]];
/** Dos pies que se encuentran a menos de esto (a lo ancho y a lo alto) chocan. */
export const CHOCAN = [0.5, 0.4];
/** `k` = qué tan rápido va todo (brinco, patada y caída) · `cae` = lo que tardas en moverte después de una patada (ms). */
export const NIVEL = { 1: { k: 0.8, cae: 190 }, 2: { k: 1, cae: 210 }, 3: { k: 1.15, cae: 220 }, 4: { k: 1.32, cae: 230 } };

const nuevo = (i, x) => ({ x: i ? x : -x, y: 0, vx: 0, vy: 0, f: i ? -1 : 1, e: "piso", t0: 0, l: 0, d: null });
/**
 * Empieza una ronda. `p[i]` = { x, y (de sus pies), vx, vy, f hacia dónde ve, e qué hace, t0 desde cuándo, l desde cuándo está libre, d toque guardado }.
 * e: piso · aire (brincó) · patea · atras (brinquito) · cae (se repone de su patada) · rebote (chocaron). `ev` = lo último que pasó, para dibujarlo una vez.
 */
export const empieza = (t, level, lado = LADO) => ({ t, level, ini: t, lim: t + LIMITE, extra: false, n: 0, ev: [], fin: null, p: [0, 1].map((i) => nuevo(i, lado)) });
const apunta = (b, t, k, i, x = {}) => { b.ev.push({ n: ++b.n, t, k, i, x: b.p[i].x, y: b.p[i].y, ...x }); if (b.ev.length > 8) b.ev.shift(); };
/** ¿Ya puede patear en el aire? */
export const puede = (p, t) => (p.e === "aire" || p.e === "atras" ? p.vy <= 0 || p.y >= ALTURA : p.e === "rebote" && t >= p.l);
const pone = (p, e, t, l = t) => { p.e = e; p.t0 = t; p.l = l; };

/** `i` hace `a` en el pasito `t`; `t1` = la hora en que tocó. */
function toca(b, i, t, a, t1, N) {
  const p = b.p[i], o = b.p[1 - i], { k } = N, mira = o.x === p.x ? p.f : o.x > p.x ? 1 : -1;
  if (p.e === "piso") {
    if (a === "p") { p.d = { a, t: t1 }; return; } // los dos dedos casi a la vez: si el brinco llega tantito después, la patada sale
    p.d = a === "b" && p.d?.a === "p" && t - p.d.t <= GUARDA ? p.d : null; p.f = mira; if (a === "b") { p.vx = 0; p.vy = SUBE * k; pone(p, "aire", t); return apunta(b, t, "brinca", i); }
    p.vx = -mira * ATRAS[0] * k; p.vy = ATRAS[1] * k; pone(p, "atras", t); return apunta(b, t, "atras", i);
  }
  if (a === "p" && puede(p, t)) { p.d = null; p.f = mira; p.vx = mira * PATEA[0] * k; p.vy = -PATEA[1] * k; pone(p, "patea", t); return apunta(b, t, "patea", i); }
  p.d = { a, t: t1 };
}
const pega = (p, o) => { const x = p.x + p.f * PIE[0], y = p.y + PIE[1]; return (o.e === "patea" ? PATEANDO : CUERPO).findIndex(([a, c, r]) => (x - o.x - a * o.f) * (x - o.x - a * o.f) + (y - o.y - c) * (y - o.y - c) < (r + PIE[2]) * (r + PIE[2])); };

/** Un pasito: los dos se mueven y se ve quién le dio a quién. */
function paso(b, t, N) {
  const h = PASO / 1000, g = CAE * N.k * N.k;
  b.p.forEach((p, i) => {
    if (p.e === "piso" || p.e === "cae") { if (p.e === "cae" && t >= p.l) pone(p, "piso", t); }
    else {
      if (p.e !== "patea") p.vy -= g * h; p.x += p.vx * h; p.y += p.vy * h; if (p.x > CANCHA) p.x = CANCHA; else if (p.x < -CANCHA) p.x = -CANCHA;
      if (p.y <= 0 && p.vy < 0) { const patada = p.e === "patea"; if (p.e === "atras" && p.d?.a === "b") p.d.t = t; /* BRINCA a medio brinquito para atrás: sale en cuanto caes */ p.y = p.vx = p.vy = 0; pone(p, patada ? "cae" : "piso", t, patada ? t + N.cae : t); apunta(b, t, "cae", i, { patada }); }
    }
    if (p.d) { const { a, t: t1 } = p.d, sube = (a === "p" && (p.e === "aire" || p.e === "rebote")) || p.e === "atras"; if (!sube && t - t1 > GUARDA) p.d = null; else if (a === "p" ? puede(p, t) : p.e === "piso") toca(b, i, t, a, t1, N); }
  });
  const [x, y] = b.p, piso = (p) => p.e === "piso" || p.e === "cae";
  if (piso(x) && piso(y)) { const d = y.x - x.x, a = d < 0 ? -d : d; if (a < 0.9) { const m = ((0.9 - a) / 2) * (d < 0 ? -1 : 1); x.x -= m; y.x += m; for (const [p, o] of [[x, y], [y, x]]) { const pasa = p.x > CANCHA ? p.x - CANCHA : p.x < -CANCHA ? p.x + CANCHA : 0; p.x -= pasa; o.x -= pasa; } } } // nadie se para encima de nadie
  for (const [p, o] of [[x, y], [y, x]]) if (p.e === "piso") p.f = o.x === p.x ? p.f : o.x > p.x ? 1 : -1;
  const pies = x.e === "patea" && y.e === "patea" && x.f !== y.f && Math.abs(x.x + x.f * PIE[0] - y.x - y.f * PIE[0]) < CHOCAN[0] && Math.abs(x.y - y.y) < CHOCAN[1], [a, c] = [[x, y], [y, x]].map(([p, o]) => (p.e === "patea" ? pega(p, o) : -1));
  if (pies || (a >= 0 && c >= 0)) { const m = (x.x + y.x) / 2, z = (x.y + y.y) / 2; for (const p of b.p) { p.vx = -p.f * REBOTA[0] * N.k; p.vy = REBOTA[1] * N.k; p.d = null; pone(p, "rebote", t, t + 260 / N.k); } return apunta(b, t, "choque", 0, { x: m, y: z }); }
  if (a >= 0 || c >= 0) { const i = a >= 0 ? 0 : 1, p = b.p[i]; b.fin = { t, pierde: 1 - i, como: "patada", cara: (a >= 0 ? a : c) === 1, x: p.x + p.f * PIE[0], y: p.y + PIE[1] }; return apunta(b, t, "pega", i, { x: b.fin.x, y: b.fin.y }); }
  if (t >= b.lim && !(b.p.some((p) => p.e === "patea") && t < b.lim + 600)) { const d = Math.abs(x.x) - Math.abs(y.x); b.fin = { t, pierde: d > 0.02 ? 0 : d < -0.02 ? 1 : -1, como: d > 0.02 || d < -0.02 ? "raya" : "empate", cara: false, x: 0, y: 0 }; } // la patada que ya iba en camino sí cuenta
}
/** Lleva `b` hasta la hora `hasta` con los toques `q` (en orden). No toca lo que recibe. */
export function cuenta(b0, q, hasta) {
  const b = structuredClone(b0), N = NIVEL[b.level]; let j = 0;
  while (!b.fin && b.t + PASO <= hasta) { const t = b.t + PASO; for (; j < q.length && q[j].t <= t; j++) toca(b, q[j].i, t, q[j].a, q[j].t, N); paso(b, t, N); b.t = t; }
  return b;
}
/** Quién se llevaría el punto si ahorita se acabara el tiempo (−1 = van iguales). */
export const cerca = (b) => { const d = Math.abs(b.p[0].x) - Math.abs(b.p[1].x); return d > 0.02 ? 1 : d < -0.02 ? 0 : -1; };

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, meta = METAS.includes(options?.meta) ? options.meta : 5;
  return { phase: "intro", at: now, until: now + INTRO, level, meta, round: 0, over: false, wait: 0, par: (seed >>> 0) % 2, juntos: false, base: null, q: [], vs: null, players: Array.from({ length: count }, () => ({ in: true, out: null, w: 0, n: 0, k: 0, c: 0 })) };
}
const fase = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
const cierra = (s, t) => { s.base = cuenta(s.base, s.q, t); s.q = s.base.fin ? [] : s.q.filter((x) => x.t > s.base.t); };
/** A media ronda: cuando alguien le dé a alguien o, si no, al siguiente latido. */
export const wakeAt = (s) => { if (s.over) return null; if (s.phase !== "juego") return s.until; const b = cuenta(s.base, s.q, s.base.t + LATIDO); return b.t + GRACIA; };

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "juego" || !data || typeof data !== "object" || data.r !== s.round || (data.a !== "b" && data.a !== "p" && data.a !== "r") || !Number.isInteger(data.n) || data.n <= p.n || data.n > p.n + 500) return false;
  p.n = data.n; const t = Math.max(s.base.t + 1, Math.round(Number.isFinite(data.t) ? Math.min(now + 40, data.t) : now)); let j = s.q.length; while (j && s.q[j - 1].t > t) j--; s.q.splice(j, 0, { t, i: seat, a: data.a, n: data.n }); if (s.q.length > 60) s.q.splice(0, s.q.length - 60); return true;
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.round = 1; return fase(s, "ronda", now, RONDA + 700); }
  if (s.phase === "ronda") { s.base = empieza(now, s.level, s.juntos ? JUNTOS : LADO); s.q = []; for (const p of s.players) p.n = 0; return fase(s, "juego", now, 0); }
  if (s.phase === "juego") {
    cierra(s, Math.round(now - GRACIA)); const { fin } = s.base; if (!fin) return; let { pierde, como } = fin;
    // Iguales de lejos: se repite más juntos. Si otra vez, o si nadie tocó nada, lo decide Vivi: una vez cada quien.
    if (pierde < 0 && (s.juntos || s.players.every((p) => !p.n))) { como = "volado"; pierde = s.par; s.par = 1 - s.par; }
    s.juntos = pierde < 0; const won = pierde < 0 ? -1 : 1 - pierde; if (won >= 0) { s.players[won].w += 1; if (como === "patada") { s.players[won].k += 1; if (fin.cara) s.players[won].c += 1; } }
    const acaba = won >= 0 && s.players[won].w >= s.meta; s.vs = { won, como, cara: fin.cara, fin: acaba }; return fase(s, "punto", fin.t, acaba ? FINAL : PUNTO);
  }
  if (s.vs.fin) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  s.round += 1; s.vs = null; s.base = null; fase(s, "ronda", now, RONDA);
}
/** Después de una pausa todo sigue donde iba; a media ronda, esa se vuelve a empezar. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase === "juego") { s.base = null; s.q = []; return fase(s, "ronda", now, RONDA + 700); }
  s.at += d; s.until += d; if (s.base) { const b = s.base; b.t += d; b.ini += d; b.lim += d; if (b.fin) b.fin.t += d; for (const e of b.ev) e.t += d; for (const p of b.p) { p.t0 += d; p.l += d; if (p.d) p.d.t += d; } }
}
/** Lo que ven TODOS: aquí no hay azar ni nada escondido. */
export const view = (s) => ({ ...s, until: s.phase === "juego" ? null : s.until, players: s.players.map((p) => ({ ...p })) });

/** `score` = puntos. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.w })).sort((a, b) => b.score - a.score).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
