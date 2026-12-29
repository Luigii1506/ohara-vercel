// Reglas de «Las manotas de Robin» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// 1 contra 1, la mecánica de «Slappy-Go-Round» (Mario Party Jamboree), medida cuadro por cuadro: cada quien está parado en un botón y en medio está Robin.
//   · BRINCAR y MANOTAZO. El manotazo solo sale del aire: brincas, das la voltereta y caes de sentón en tu botón. Desde el piso, MANOTAZO brinca solo.
//   · Al aplastar el botón, de Robin sale una mano gigante que le pega al rival… pero si él está brincando, la mano pasa por abajo, da la vuelta y TE PEGA A TI
//     (sigues sentado en tu botón: no hay cómo quitarse).
//   · El brinco es el engaño: ves brincar al otro y no sabes si te va a pegar ya, al ratito o nada. Si te adelantas y brincas, te pega cuando vas cayendo.
//   · 5 manotazos y pierdes la ronda; a los 60 s pierde quien lleve más. Empatados: el siguiente golpe decide.
//   · Si nadie se avienta en un rato, Robin se aburre y le tira un manotazo a los dos (avisa antes). Así siempre pasa algo y siempre se acaba.
// Nadie manda qué pasó: el teléfono manda { r: ronda, n: número, a: "b" brincar | "m" manotazo, t: hora en que tocó } y `cuenta` saca la MISMA cuenta en la
// sala y en cada teléfono (`base` = lo ya cerrado, `q` = lo que se tocó después). La sala cierra `GRACIA` atrás, por si a alguien se le atora el internet.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "manotas", MIN = 2, MAX = 2;
/** La entrada (ms): la Torre de la Justicia, Robin (y Spandam, que se lo ganó), llega cada quien, frente a frente y una jugada de muestra. */
export const TOMAS = { torre: 3300, robin: 4300, entra: 2500, cara: 2200, muestra: 6200 }, INTRO = TOMAS.torre + TOMAS.robin + TOMAS.entra * 2 + TOMAS.cara + TOMAS.muestra;
export const RONDA = 2600, PUNTO = 4600, FINAL = 9600;
export const GOLPES = 5, LIMITE = 60_000;
/** Cuánto se espera un toque que viene en camino por internet. */
export const GRACIA = 320;
/** Desde qué altura (0 = piso, 1 = lo más alto del brinco) la mano te pasa por abajo. */
export const LIBRA = 0.42;
/** Lo mínimo entre brincar y dar la voltereta · hasta qué parte del brinco se puede · lo que tarda en levantarse al caer · toque adelantado que se guarda. */
export const VOLTEA = 130, TOPE = 0.86, ATERRIZA = 90, GUARDA = 170;
/** Robin se aburre: cada cuánto y con cuánto aviso; empatados se aburre más pronto. */
export const ABURRE = 6000, AVISO = 950, ABURRE_YA = 2600;
/**
 * Todo en ms. Normal = lo medido en el original, con la mano 35 ms más pronta (si no, quien solo espera y reacciona gana siempre). `salto` = brinco completo · `caida` = de que tocas MANOTAZO a que aplastas el botón · `mano` = de ahí a que llega al
 * rival · `vuelta` = de ahí a que te llega a ti · `repone` = sentado en el botón · `ciclo` = cuándo puede salir otra mano · `aturde` = lo que tarda en pararse a quien le pegan.
 * Mientras más difícil, menos tiempo hay para ver la voltereta y brincar.
 */
export const NIVEL = {
  1: { salto: 800, caida: 400, mano: 260, vuelta: 180, repone: 520, ciclo: 1250, aturde: 650 },
  2: { salto: 760, caida: 350, mano: 215, vuelta: 150, repone: 470, ciclo: 1150, aturde: 600 },
  3: { salto: 730, caida: 315, mano: 190, vuelta: 135, repone: 440, ciclo: 1060, aturde: 570 },
  4: { salto: 700, caida: 275, mano: 165, vuelta: 120, repone: 410, ciclo: 980, aturde: 550 },
};

/** Qué tan alto va en `t` (0–1). La voltereta: sube tantito, se queda colgada y cae de golpe. */
export function altura(p, t, N) {
  if (p.s === null || t <= p.s) return 0; const arco = (x) => { const u = Math.min(1, Math.max(0, (x - p.s) / N.salto)); return 4 * u * (1 - u); };
  if (p.k === null || t < p.k) return arco(t); const e = (t - p.k) / N.caida; if (e >= 1) return 0;
  const h = arco(p.k), alto = h + 0.16; if (e < 0.46) return h + (alto - h) * (1 - (1 - e / 0.46) ** 2); if (e < 0.72) return alto; return alto * (1 - ((e - 0.72) / 0.28) ** 2);
}
/** ¿Está en el piso y puede hacer algo en `t`? */
export const libre = (p, t) => p.s === null && t >= p.l;

const nadie = (t, g = 0) => ({ g, s: null, k: null, c: null, l: t, d: null, h: null, de: null, a: 0, r: 0 });
/** Empieza una ronda: `p[i]` = { g golpes que lleva, s brincó, k voltereta, c cuándo aplasta (o aplastó) su botón, l desde cuándo está libre, d toque guardado, h cuándo le pegaron, de de quién, a acertó, r se le regresó }. */
export const empieza = (t, level, par, sigue = null) => ({ t, level, par, ini: t, lim: t + (sigue?.quedan ?? LIMITE), sub: sigue?.sub ?? false, ocio: t, n: 0, ya: 0, mano: null, fin: null, p: [0, 1].map((i) => ({ ...nadie(t, sigue?.g[i] ?? 0), a: sigue?.a[i] ?? 0, r: sigue?.r[i] ?? 0 })) });

/** Cuándo se aburre Robin (si antes nadie aplasta su botón). El aviso empieza `AVISO` antes. */
export const seAburre = (b) => Math.max(b.ocio + (b.sub ? Math.max(1500, ABURRE_YA - b.ya * 180) : ABURRE), b.mano ? b.mano.fin + AVISO * 0.6 : 0);

function brinca(p, t) { p.s = t; p.k = p.c = null; p.h = null; }
/** Un toque de `p` en `t`. Si le falta poquito para poder, se guarda. */
function toca(p, t, a, N) {
  if (p.s !== null) {
    const cae = p.s + N.salto; if (p.k !== null) return;
    if (a === "m" && t <= p.s + N.salto * TOPE) { p.k = Math.max(t, p.s + VOLTEA); p.c = p.k + N.caida; p.d = null; } else if (cae + ATERRIZA - t <= GUARDA + 40) p.d = { t: cae + ATERRIZA, a };
    return;
  }
  if (t < p.l) { if (p.l - t <= GUARDA) p.d = { t: p.l, a }; return; }
  brinca(p, t); if (a === "m") { p.k = t + VOLTEA; p.c = p.k + N.caida; }
}
function pega(b, i, t, de, N) {
  const p = b.p[i]; Object.assign(p, { g: p.g + 1, h: t, de, s: null, k: null, c: null, d: null, l: t + N.aturde }); if (de === i) p.r += 1; else if (de >= 0) b.p[de].a += 1;
  if (p.g >= GOLPES || b.sub) b.fin = { t, pierde: i, como: b.sub ? "subita" : "golpes" };
}
/** Lo siguiente que va a pasar solo: [hora, qué, quién]. */
function sigue(b, N) {
  let best = [seAburre(b), "robin", -1]; const mira = (t, que, i = -1) => { if (t !== null && t < best[0]) best = [t, que, i]; }, m = b.mano;
  b.p.forEach((p, i) => { if (p.d) mira(p.d.t, "guardado", i); if (p.s !== null) mira(p.c ?? p.s + N.salto, p.c === null ? "cae" : "aplasta", i); });
  if (m && m.r1 === null) mira(m.uno, "uno"); else if (m && m.r2 === null) mira(m.dos, "dos"); if (!b.sub) mira(b.lim, "tiempo"); return best;
}
/** ¿La mano le pega a `i` en `t`? */
const alcanza = (b, i, t, N) => b.mano.alta || altura(b.p[i], t, N) <= LIBRA;
function pasa(b, [t, que, i], N) {
  const m = b.mano, p = b.p[i];
  if (que === "guardado") { const { a } = p.d; p.d = null; if (p.s === null && t >= p.l) toca(p, t, a, N); }
  else if (que === "cae") { p.l = p.s + N.salto + ATERRIZA; p.s = null; }
  else if (que === "aplasta") {
    p.s = p.k = null; p.l = t + N.repone; p.d = null; if (m && t < m.fin) return; // la mano todavía no regresa: el botón no hace nada
    b.n += 1; b.ocio = t; b.ya = 0; b.mano = { n: b.n, de: i, t, a: 1 - i, uno: t + N.mano, dos: t + N.mano + N.vuelta, r1: null, r2: null, fin: t + N.ciclo, alta: false };
  } else if (que === "robin") { b.n += 1; b.par = 1 - b.par; b.ocio = t; b.ya += 1; b.mano = { n: b.n, de: -1, t, a: b.par, uno: t + N.mano, dos: t + N.mano + N.vuelta, r1: null, r2: null, fin: t + N.ciclo, alta: b.sub && b.ya > 11 }; }
  else if (que === "uno") { const dio = alcanza(b, m.a, t, N); m.r1 = dio ? "pega" : "pasa"; if (dio && m.de >= 0) m.r2 = "nada"; if (dio) pega(b, m.a, t, m.de, N); }
  else if (que === "dos") { const v = 1 - m.a, dio = alcanza(b, v, t, N); m.r2 = dio ? "pega" : "pasa"; if (dio) pega(b, v, t, m.de, N); }
  else if (que === "tiempo") { if (m && (m.r1 === null || m.r2 === null)) { b.lim = (m.r1 === null ? m.uno : m.dos) + 1; return; } const [x, y] = b.p; if (x.g === y.g) { b.sub = true; b.ocio = t; b.ya = 0; } else b.fin = { t, pierde: x.g > y.g ? 0 : 1, como: "tiempo" }; }
}
/** Lleva `b` hasta la hora `hasta` con los toques `q` (en orden). No toca lo que recibe. */
export function cuenta(b0, q, hasta) {
  const b = structuredClone(b0), N = NIVEL[b.level]; let j = 0;
  while (!b.fin) { const e = sigue(b, N), x = q[j]; if (x && x.t < e[0]) { if (x.t > hasta) break; j++; toca(b.p[x.i], x.t, x.a, N); } else { if (e[0] > hasta) break; pasa(b, e, N); } }
  b.t = Math.max(b.t, b.fin ? b.fin.t : hasta); return b;
}

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 2;
  return { phase: "intro", at: now, until: now + INTRO, level, gana, round: 0, over: false, wait: 0, par: (seed >>> 0) % 2, base: null, q: [], sigue: null, vs: null, players: Array.from({ length: count }, () => ({ in: true, out: null, w: 0, n: 0, a: 0, r: 0 })) };
}
const fase = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
const cierra = (s, t) => { if (t <= s.base.t) return; s.base = cuenta(s.base, s.q, t); s.q = s.base.fin ? [] : s.q.filter((x) => x.t > t); };
export const wakeAt = (s) => (s.over ? null : s.phase !== "juego" ? s.until : Math.min(sigue(s.base, NIVEL[s.level])[0], s.q[0]?.t ?? Infinity) + GRACIA);

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "juego" || !data || typeof data !== "object" || data.r !== s.round || (data.a !== "b" && data.a !== "m") || !Number.isInteger(data.n) || data.n <= p.n || data.n > p.n + 500) return false;
  p.n = data.n; const t = Math.max(s.base.t + 1, Math.round(Number.isFinite(data.t) ? Math.min(now + 40, data.t) : now)); let j = s.q.length; while (j && s.q[j - 1].t > t) j--; s.q.splice(j, 0, { t, i: seat, a: data.a, n: data.n }); if (s.q.length > 60) s.q.splice(0, s.q.length - 60); return true;
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.round = 1; return fase(s, "ronda", now, RONDA); }
  if (s.phase === "ronda") { s.base = empieza(now, s.level, s.par, s.sigue); s.par = 1 - s.par; s.sigue = null; s.q = []; for (const p of s.players) p.n = 0; return fase(s, "juego", now, 0); }
  if (s.phase === "juego") {
    cierra(s, Math.round(now - GRACIA)); const { fin, p } = s.base; if (!fin) return; const won = 1 - fin.pierde; s.players[won].w += 1; s.players.forEach((x, i) => { x.a += p[i].a; x.r += p[i].r; });
    const acaba = s.players[won].w >= s.gana; s.vs = { won, como: fin.como, fin: acaba, g: p.map((x) => x.g), de: p[fin.pierde].de }; return fase(s, "punto", fin.t, acaba ? FINAL : PUNTO);
  }
  if (s.vs.fin) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  s.round += 1; s.vs = null; s.base = null; fase(s, "ronda", now, RONDA);
}
/** Después de una pausa todo sigue donde iba. A media ronda: 3, 2, 1 y cada quien con los golpes que llevaba. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt);
  if (s.phase === "juego") { const b = s.base; s.sigue = { g: b.p.map((p) => p.g), a: b.p.map((p) => p.a), r: b.p.map((p) => p.r), sub: b.sub, quedan: Math.max(3000, b.lim - pausedAt) }; s.base = null; s.q = []; return fase(s, "ronda", now, RONDA); }
  s.at += d; s.until += d; if (s.base) { const mas = (o, ks) => { for (const k of ks) if (o[k] !== null) o[k] += d; }; mas(s.base, ["t", "ini", "lim", "ocio"]); if (s.base.mano) mas(s.base.mano, ["t", "uno", "dos", "fin"]); if (s.base.fin) s.base.fin.t += d; for (const p of s.base.p) mas(p, ["s", "k", "c", "l", "h"]); }
}
/** Lo que ven TODOS: aquí no hay azar ni nada escondido. */
export const view = ({ par, ...s }) => ({ ...s, until: s.phase === "juego" ? null : s.until, players: s.players.map((p) => ({ ...p })) });

/** `score` = rondas ganadas. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.w })).sort((a, b) => b.score - a.score).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
