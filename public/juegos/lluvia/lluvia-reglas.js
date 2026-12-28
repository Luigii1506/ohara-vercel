// Reglas de «Lluvia de tesoros» (dueño 2026-12-26), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Cuatro Ohara chan en la gruta del tesoro, cada una en su bloque de piedra abrazando un cofre abierto. Del techo caen tesoros y bombas.
//   · Medido del original en «muy difícil» (qué cae, dónde y cuándo): caen `TOTAL` tesoros, CADA UNO VALE 1, y se acaba con el último.
//     Atraparlos todos = «¡Perfecto!». La bomba quita `CASTIGO` y marea un momento (ni se mueve ni atrapa).
//   · A TODAS les cae lo mismo, a la misma hora y en el mismo lugar: nadie tiene más suerte.
//   · NUNCA caen dos tesoros a la vez y nunca hay bomba donde hay que estar: siempre se puede atrapar TODO. Lo difícil es el ritmo.
//   · Cae por FIGURAS que se leen de un vistazo (escalera, zigzag, túnel entre bombas, trampa…) con un respiro entre una y otra. Al
//     principio de una en una; al final las figuras van pegadas (en Extremo, 7 tesoros por segundo: más que el original).
//   · 3 lugares: izquierda, en medio, derecha. El teléfono manda a cuál se movió y a qué hora (la de la sala).
//   · El tesoro entra por ARRIBA del cofre (dueño 2026-12-26: «no que entre de lado o por los pies»): cuenta si estás ahí
//     mientras sigue por encima de la boca (llegar `TARDE` ms después o irse `ANTES`). Más tarde = pega afuera y se te va.
//   · La bomba pega si la TOCAS: si estuviste ahí en cualquier momento desde `ROCE[0]` ms antes de que llegue hasta `ROCE[1]` después, que es lo que
//     se ve (dueño 2026-12-27: «está raro el hitbox, es fácil esquivarlas»; antes un parpadeo a un lado la libraba, aun ya tocándola).
//   · Empate en primer lugar = desempate de `DESEMPATE` tesoros SOLO para ellas, las veces que haga falta (máx. 3; si nadie juega,
//     ya no se repite).
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "lluvia", MIN = 2, MAX = 4;
export const LUGARES = 3; // 0 izquierda · 1 en medio · 2 derecha
export const MONEDA = 0, GEMA = 1, CORONA = 2, BOMBA = 3; // moneda, gema y corona valen lo mismo: solo se ven distinto
export const VALOR = [1, 1, 1, 0];
export const ANTES = 30, TARDE = 15, ROCE = [35, 40];
export const CASTIGO = 5, MAREO = 900, DESEMPATE = 25, SIGUE = 2600;
/** Tesoros por partida según el nivel (las bombas aparte). */
export const TOTAL = { 1: 70, 2: 90, 3: 120, 4: 150 };
/** La entrada (lluvia.js): la gruta, Nami, cuatro cosas de muestra y 3, 2, 1. */
export const INTRO = 9600;
const FIN = 2600, EMPATE = 4200, GRACIA = 320, ATRAS = 360, VISTA = 3600, BORRA = 1600, HEATS = 3, CAP = 240000;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Cada nivel: [al empezar, al final]. paso = cada cuánto cae dentro de una figura (ms) · pausa = el respiro entre figuras · fall = cuánto
 *  tarda en caer · largo = tesoros por figura · bombas = qué tan seguido la figura trae bombas. Lo medido del original en «muy difícil» queda entre
 *  Normal y Difícil (dueño 2026-12-26: lo pasó casi perfecto). varia = qué tanto cambia la caída entre figuras · trampa = su compás. */
const NIVEL = {
  1: { paso: [620, 330], pausa: [1350, 540], fall: [1450, 1020], largo: [3, 5], bombas: 0.38, varia: 0, trampa: 1.5 },
  2: { paso: [460, 235], pausa: [1100, 360], fall: [1130, 780], largo: [3, 7], bombas: 0.5, varia: 0.05, trampa: 1.4 },
  3: { paso: [350, 175], pausa: [820, 220], fall: [920, 630], largo: [4, 9], bombas: 0.6, varia: 0.1, trampa: 1.2 },
  4: { paso: [270, 140], pausa: [580, 130], fall: [760, 500], largo: [5, 12], bombas: 0.72, varia: 0.14, trampa: 1 },
};
const CALIENTA = 0.06;
const mix = ([a, b], f) => a + (b - a) * f;
export function ritmo(level, f) {
  const c = NIVEL[level] ?? NIVEL[2], k = Math.min(1, Math.max(0, f)) ** 0.75; // se aprieta desde temprano
  return { paso: Math.round(mix(c.paso, k)), pausa: Math.round(mix(c.pausa, Math.min(1, k * 1.25))), fall: Math.round(mix(c.fall, k)), largo: Math.round(mix(c.largo, k)), bombas: c.bombas, varia: c.varia, trampa: c.trampa };
}
/** Qué tanto va (por tesoros; el desempate empieza ya rápido). */
const avance = (s) => (s.heat ? 0.6 + (0.4 * s.made) / s.total : s.made / s.total);
const tesoro = (s) => { const x = next(s); return x < 0.06 ? CORONA : x < 0.3 ? GEMA : MONEDA; };
const any3 = (s) => Math.floor(next(s) * LUGARES);
const other = (s, a) => { const b = Math.floor(next(s) * (LUGARES - 1)); return b >= a ? b + 1 : b; };

/** Una figura: lista de [en qué paso, lugar, 0 tesoro | 1 bomba] y cuántos pasos dura. En cada paso hay a lo más UN tesoro. */
function figura(s, f) {
  const c = ritmo(s.level, f), out = [], from = s.spot ?? 1, x = next(s);
  if (!s.heat && f < CALIENTA) { s.spot = any3(s); return { out: [[0, s.spot, 0]], len: 1 }; } // para calentar: de uno en uno
  const n = Math.max(2, c.largo + Math.floor(next(s) * 3) - 1); let spot = from;
  if (next(s) < c.bombas) {
    if (s.level > 2 && x < 0.24) { // columpio: de orilla a orilla con bombas en medio (si sueltas, te toca): hay que cambiar de lado directo
      spot = next(s) < 0.5 ? 0 : 2; for (let i = 0; i < n; i++) { if (i) spot = 2 - spot; out.push([i, spot, 0], [i, 1, 1]); }
    } else if (x < 0.48) { // túnel: tesoros seguidos de un lado y una cortina de bombas al lado; a la mitad puede cambiar
      spot = next(s) < 0.5 ? 0 : 2; const swap = n >= 4 && next(s) < 0.5 ? Math.ceil(n / 2) : 99;
      for (let i = 0; i < n; i++) { if (i === swap) spot = 2 - spot; out.push([i, spot, 0]); out.push([i, i % 2 && s.level < 3 ? 2 - spot : 1, 1]); }
    } else if (x < 0.75) { // trampa: bomba justo donde estás y el tesoro en otro lugar, varias veces
      for (let i = 0; i < Math.ceil(n / 2); i++) { const to = other(s, spot); out.push([i * c.trampa, spot, 1], [i * c.trampa, to, 0]); spot = to; }
      s.spot = spot; return { out, len: Math.ceil(n / 2) * c.trampa };
    } else if (x < 0.92) { // muro: solo un hueco, y ahí viene el tesoro
      const rows = Math.max(1, Math.floor(n / 3)); for (let i = 0; i < rows; i++) { spot = i ? other(s, spot) : any3(s); for (let k = 0; k < LUGARES; k++) out.push([i * 2, k, k === spot ? 0 : 1]); }
      s.spot = spot; return { out, len: rows * 2 - 1 };
    } else { out.push([0, spot, 1]); return { out, len: 1 }; } // sola, donde estás: quítate
  } else if (x < 0.34) { let dir = spot === 2 ? -1 : 1; if (spot === 1 && next(s) < 0.5) dir = -1; for (let i = 0; i < n; i++) { if (i) { if (spot + dir < 0 || spot + dir >= LUGARES) dir = -dir; spot += dir; } out.push([i, spot, 0]); } } // escalera
  else if (x < 0.62) { spot = next(s) < 0.5 ? 0 : 2; for (let i = 0; i < n; i++) { if (i) spot = 2 - spot; out.push([i, spot, 0]); } } // zigzag: de orilla a orilla
  else if (x < 0.8) { for (let i = 0; i < n; i++) { if (i % 2 === 0) spot = i ? other(s, spot) : any3(s); out.push([i, spot, 0]); } } // de dos en dos
  else for (let i = 0; i < n; i++) { spot = other(s, spot); out.push([i, spot, 0]); } // brincos sin orden
  s.spot = spot; return { out, len: n };
}
function spawn(s, now) {
  while (s.made < s.total && s.next <= now + VISTA) {
    const f = avance(s), c = ritmo(s.level, f), { out, len } = figura(s, f); let last = s.next;
    const fall = Math.round(c.fall * (1 + (next(s) * 2 - 1) * c.varia)); // unas figuras caen más rápido que otras: hay que VERLAS
    if (s.level > 2 && next(s) < 0.4) out.push([len, 1, 1]); // en el respiro, bomba en medio: ni soltar es seguro
    out.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    for (const [b, spot, bomb] of out) {
      const at = Math.round(s.next + b * c.paso);
      if (!bomb) { if (s.made >= s.total) continue; s.made += 1; last = at; } else if (s.made >= s.total && at > last) continue;
      s.drops.push({ id: ++s.id, at, f: fall, s: spot, k: bomb ? BOMBA : tesoro(s) });
    }
    s.next = Math.round(s.next + len * c.paso + c.pausa * (0.7 + next(s) * 0.6));
    if (s.made >= s.total) s.until = last + 160; // se acaba cuando cae el último tesoro
  }
}

export function create(count, seed, now, options) {
  const level = [1, 2, 3, 4].includes(options?.level) ? options.level : 2;
  return { phase: "intro", at: now, until: now + INTRO, level, heat: 0, round: 0, played: false, over: false, rng: seed >>> 0, id: 0, next: 0, done: now, wait: 0, drops: [], total: TOTAL[level], made: 0, spot: 1,
    players: Array.from({ length: count }, () => ({ slot: 1, score: 0, hs: 0, caught: 0, bombs: 0, lvl: 0, in: true, dizzy: 0, last: 0, hist: [[now, 1]] })) };
}
/** Dónde estaba a esa hora (`hist` = [[hora, lugar], …]). */
export function lugarA(hist, t) { for (let i = hist.length - 1; i >= 0; i--) if (hist[i][0] <= t) return hist[i][1]; return hist[0][1]; }
/** ¿Le tocó? 1 = lo atrapó · 2 = le pegó la bomba · 0 = no. La usan la sala y el teléfono (que adivina con lo suyo). */
export function toco(hist, d) {
  if (d.k === BOMBA) { const a = d.at - ROCE[0], b = d.at + ROCE[1]; return lugarA(hist, a) === d.s || hist.some(([t, s]) => s === d.s && t > a && t < b) ? 2 : 0; }
  return lugarA(hist, d.at - ANTES) === d.s || lugarA(hist, d.at + TARDE) === d.s ? 1 : 0;
}

export function wakeAt(s) {
  if (s.over) return null;
  if (s.phase !== "play") return s.until;
  let w = s.until + GRACIA;
  const open = s.drops.find((d) => !d.r); if (open) w = Math.min(w, open.at + GRACIA);
  if (s.made < s.total) w = Math.min(w, s.next - VISTA + 400); // pide más antes de que se vean
  return w;
}

/** `data` = { s: a qué lugar, t: a qué hora (la de la sala) }. Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], to = data?.s;
  if (!p || s.phase !== "play" || !p.in || !Number.isInteger(to) || to < 0 || to >= LUGARES || to === p.slot) return false;
  let t = Number(data.t); if (!Number.isFinite(t)) t = now;
  t = Math.min(now, Math.max(t, now - ATRAS, s.done + 1, p.last));
  if (t < p.dizzy || t > s.until) return false; // mareada no se mueve
  p.slot = to; p.last = t; p.hist.push([t, to]); s.played = true;
  return true;
}

/** Lo que cayó: 1 = la atrapó · 2 = le cayó la bomba · 0 = no. */
function land(s, d) {
  d.r = s.players.map((p) => {
    const r = p.in && d.at >= p.dizzy ? toco(p.hist, d) : 0; if (!r) return 0;
    if (r === 2) { p.bombs += 1; p.dizzy = d.at + MAREO; if (s.heat) p.hs = Math.max(0, p.hs - CASTIGO); else p.score = Math.max(0, p.score - CASTIGO); return 2; }
    if (s.heat) p.hs += VALOR[d.k]; else p.score += VALOR[d.k];
    p.caught += 1; s.played = true; return 1;
  });
  s.done = d.at;
}
function play(s, now) {
  s.phase = "play"; s.round += 1; s.at = now; s.until = now + CAP; s.drops = []; s.done = now; s.wait = 0;
  s.total = s.heat ? DESEMPATE : TOTAL[s.level] ?? TOTAL[2]; s.made = 0; s.spot = 1;
  s.next = now + ritmo(s.level, avance(s)).fall + 500;
  for (const p of s.players) { p.dizzy = 0; p.last = now; p.hist = [[now, p.slot]]; if (p.in && s.heat) p.hs = 0; }
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return play(s, now);
  if (s.phase === "play") {
    for (const d of s.drops) if (!d.r && d.at + GRACIA <= now) land(s, d);
    for (const p of s.players) while (p.hist.length > 1 && p.hist[1][0] <= s.done - 200) p.hist.shift();
    s.drops = s.drops.filter((d) => !d.r || d.at > now - BORRA);
    spawn(s, now);
    if (now >= s.until + GRACIA && s.drops.every((d) => d.r)) { s.phase = "fin"; s.at = now; s.until = now + FIN; }
    return;
  }
  // Cayó el último tesoro: ¿hay un primer lugar?
  const pts = (p) => (s.heat ? p.hs : p.score), live = s.players.filter((p) => p.in), top = Math.max(...live.map(pts)), tied = live.filter((p) => pts(p) === top);
  if (tied.length > 1 && s.heat < HEATS && (s.heat === 0 || s.played)) {
    for (const p of s.players) { p.in = tied.includes(p); if (p.in) p.lvl += 1; }
    s.heat += 1; s.played = false; s.phase = "empate"; s.at = now; s.until = now + EMPATE; return;
  }
  if (tied.length === 1) tied[0].lvl += 1;
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todo sigue donde iba, con 3, 2, 1 (`wait`): lo que ya venía cayendo se queda arriba (`o` = dónde iba) hasta seguir. */
export function resume(s, now, pausedAt) {
  if (s.over) return;
  const d = Math.max(0, now - pausedAt);
  if (s.phase !== "play") { s.at += d; s.until += d; return; }
  const k = d + SIGUE; s.at += k; s.until += k; s.next += k; s.done += k; s.wait = now + SIGUE;
  for (const x of s.drops) { if (!x.r && pausedAt > x.at - x.f) x.o = Math.round(((pausedAt - x.at + x.f) / x.f) * 100) / 100; x.at += k; }
  for (const p of s.players) { if (p.dizzy) p.dizzy += k; p.last += k; for (const h of p.hist) h[0] += k; }
}

export const view = ({ rng, ...s }) => ({ ...s, players: s.players.map(({ hist, ...p }) => p) }); // sin el azar ni el historial

/** Lugares: más puntos; en empate, quien llegó más lejos en los desempates, luego su último desempate, luego lo atrapado y menos bombas. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.score, p.lvl, p.hs, p.caught, -p.bombs], score: p.score }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
