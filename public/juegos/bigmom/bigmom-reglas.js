// Reglas de «El berrinche de Big Mom» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono. Parte de Bowser's Big Blast
// (Mario Party): hay una mesa con postres, uno (o dos) es el malo, y por turnos cada quien le avienta uno a la boca a Big Mom. Si le gusta, te salvaste. Si era el
// malo, 3, 2, 1… y su grito te manda a volar: quedas fuera de esa fiesta. Gana la fiesta quien quede al último.
//   · Siempre hay un postre más que personas (mínimo 3). Si se acaban los buenos sin que nadie caiga, sirven otra mesa.
//   · LO NUESTRO: quien acaba de salir ESCONDE el postre malo de la mesa que sigue (`esconde`). La primera mesa de cada fiesta la pone la sala al azar. Ya escondido,
//     puede señalar un postre para todos: ayuda o miente, se vale. Se puede apagar: entonces siempre es al azar, como el original.
//   · Cuál es el malo NUNCA sale a nadie más (`para`): ni a los demás, ni a OBS, ni a quien mira; tampoco si ya se lo están comiendo.
//   · Con muchas personas (y según la dificultad) hay dos malos, para que nadie espere de más (`cuantos`).
//   · Quien no escoge a tiempo avienta uno al azar; a la segunda vez seguida se le espera muy poco.
// El teléfono manda { n, d } = en el turno `n` aviento el postre `d` · { n, h } = lo estoy viendo (todos lo ven levantarse) · { m, e: [d, …] } = en la mesa `m`
// escondo el malo ahí · { m, s } = señalo ese.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "bigmom", MIN = 2, MAX = 8, REGRESAN = true;
/** Los postres, cada uno con su forma. El orden es el de `postres` en mundo.js. */
export const POSTRES = ["dona", "pastel", "pay", "flan", "galleta", "macarron", "helado", "panque", "torre"];
/** Lo que dura cada parte (ms). La entrada: el castillo · Big Mom despierta · dos postres de muestra. */
export const TOMAS = { castillo: 3800, reina: 3900, muestra: 7300 }, INTRO = TOMAS.castillo + TOMAS.reina + TOMAS.muestra;
export const FIESTA = 2300, SIRVE = 1250, ABRE = 800, COME = 2050, BIEN = 950, MAL = 5300, LIBRA = 2500, GANA = 3400, GRACIA = 500, ESCONDE = 6000, AUSENTE = 1100;
/** Dentro de `come`: a qué ms la persona lo agarra, lo avienta y le entra a la boca. Dentro de `mal`: cuándo empieza a contar, cuánto dura cada número, cuándo grita y cuándo cae quien voló. */
export const TIRO = { agarra: 260, avienta: 480, entra: 940 }, FURIA = { cuenta: 650, paso: 560, grita: 2330, cae: 4050 };
/** `elige` = para escoger · `dos` = desde cuántos postres hay dos malos · `tres` = desde cuántos hay tres. */
export const NIVEL = { 1: { elige: 9000, dos: 99, tres: 99 }, 2: { elige: 7000, dos: 7, tres: 99 }, 3: { elige: 5000, dos: 5, tres: 99 }, 4: { elige: 3500, dos: 4, tres: 7 } };
export const FIESTAS = [0, 1, 2, 3];
/** Cuántas fiestas hay que ganar. 0 = sola: con dos personas una fiesta dura 15 segundos, así que se juega a más. */
export const meta = (gana, count) => gana || (count === 2 ? 3 : 1);
export const cuantos = (level, n) => { const k = NIVEL[level]; return n >= k.tres ? 3 : n >= k.dos ? 2 : 1; };

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const revuelve = (s, list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
export const vivos = (s) => s.players.flatMap((p, i) => (p.in ? [i] : []));
/** Los postres que siguen en la mesa. */
export const quedan = (s) => s.mesa.flatMap((d, i) => (d.c === null ? [i] : []));

/**
 * `cola` = los lugares en el orden en que les toca · `turno` = a quién · `n` = número de turno · `mesa` = [{ k: qué postre, c: quién lo aventó (null = ahí sigue) }], `m` = qué mesa va ·
 * `malos` = SECRETO · `hide` = quién los escondió (−1 = la sala) y `prox` = quién esconde los de la que sigue · `duda` = el que está viendo a quien le toca · `sen` = { d, t } el que señala quien escondió ·
 * `va` = { i, d, solo } el que va a la boca · `cae` = quién salió en esta mesa · `f` = qué fiesta va.
 * De cada quien: `fue` en qué puesto salió de esta fiesta (0 = sigue) · `gana` fiestas · `pts` a cuántas personas les ha ganado (para los lugares) · `ok` postres que le gustaron · `tumbo` a cuántas tumbó lo que escondió ·
 * `por` quién escondió el que lo tumbó · `modo` cómo voló · `aus` turnos seguidos sin tocar nada.
 */
export function create(count, seed, now, options) {
  const s = { phase: "intro", at: now, until: now + INTRO, level: NIVEL[options?.level] ? options.level : 2, esconde: options?.esconde !== false, meta: meta(FIESTAS.includes(options?.fiestas) ? options.fiestas : 0, count), over: false, wait: 0, rng: seed >>> 0, f: 0, n: 0, m: 0, cola: [], turno: -1, mesa: [], malos: [], hide: -1, prox: -1, duda: null, sen: null, va: null, cae: -1, sigue: -1, fuera: 0, gano: -1,
    players: Array.from({ length: count }, () => ({ in: true, out: null, vuelve: false, fue: 0, gana: 0, pts: 0, ok: 0, tumbo: 0, por: -1, modo: 0, aus: 0 })) };
  s.cola = revuelve(s, s.players.map((_, i) => i)); return s;
}

/** A quién le toca después de `i` (sin los que ya salieron). */
function despues(s, i) { const n = s.cola.length, k = s.cola.indexOf(i); for (let q = 1; q <= n; q++) { const j = s.cola[(k + q) % n]; if (s.players[j].in) return j; } return i; }
function fiesta(s, now) { s.f += 1; s.fuera = 0; s.hide = s.prox = -1; s.cae = s.turno = s.gano = -1; s.mesa = []; s.malos = []; s.va = s.duda = s.sen = null; for (const p of s.players) { p.in = true; p.out = null; p.vuelve = false; p.fue = 0; p.por = -1; } s.sigue = s.cola[Math.floor(next(s) * s.cola.length)]; pasa(s, "fiesta", now, FIESTA); }
function sirve(s, now) {
  const n = Math.min(POSTRES.length, Math.max(3, vivos(s).length + 1)); s.m += 1; s.mesa = revuelve(s, POSTRES.map((_, k) => k)).slice(0, n).map((k) => ({ k, c: null })); s.malos = []; s.va = s.duda = s.sen = null; s.cae = s.turno = -1; s.hide = s.esconde ? s.prox : -1;
  if (s.hide < 0) azar(s); pasa(s, "sirve", now, SIRVE);
}
const azar = (s) => { s.malos = revuelve(s, s.mesa.map((_, i) => i)).slice(0, cuantos(s.level, s.mesa.length)).sort((a, b) => a - b); };
function toca(s, i, now, wait = 0) { s.n += 1; s.turno = i; s.duda = s.va = null; pasa(s, "play", now, wait + (s.players[i].aus > 1 ? AUSENTE : NIVEL[s.level].elige)); s.wait = now + wait; }
/** Sale de la fiesta. `modo` = cómo vuela (lo escoge la sala para que todos vean lo mismo). */
function sale(s, i) { const p = s.players[i]; p.in = false; s.fuera += 1; p.fue = s.fuera; p.pts += s.fuera - 1; p.modo = Math.floor(next(s) * 4); }
/** Ya quedó una sola persona. */
function corona(s, i, now) { const p = s.players[i]; p.gana += 1; p.pts += s.fuera; s.gano = i; s.turno = -1; s.va = s.duda = s.sen = null; pasa(s, "gana", now, GANA); }
const acaba = (s, now) => { for (const p of s.players) { p.in = true; p.vuelve = false; } s.phase = "over"; s.over = true; s.at = s.until = now; };
function avienta(s, i, d, now, solo) { s.mesa[d].c = i; s.va = { i, d, solo }; s.duda = null; if (s.sen?.d === d) s.sen = null; pasa(s, "come", now, COME); }

export const wakeAt = (s) => (s.over ? null : s.until + (s.phase === "play" || s.phase === "esconde" ? GRACIA : 0));
const entero = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || !data || typeof data !== "object" || now < s.wait) return false;
  if (data.m !== undefined) { // quien salió: esconde el malo, o señala uno
    if (data.m !== s.m || seat !== s.hide) return false;
    if (Array.isArray(data.e)) {
      if (s.phase !== "esconde" || data.e.length !== cuantos(s.level, s.mesa.length) || new Set(data.e).size !== data.e.length || !data.e.every((d) => entero(d, s.mesa.length))) return false;
      s.malos = [...data.e].sort((a, b) => a - b); p.aus = 0; s.at = now; s.until = now; return true;
    }
    if (s.phase !== "play" || !entero(data.s, s.mesa.length) || s.mesa[data.s].c !== null || s.sen?.d === data.s || (s.sen && now - s.sen.t < 700)) return false; s.sen = { d: data.s, t: now }; return true;
  }
  if (s.phase !== "play" || seat !== s.turno || data.n !== s.n) return false;
  if (data.h !== undefined) { if (data.h !== null && (!entero(data.h, s.mesa.length) || s.mesa[data.h].c !== null)) return false; if (s.duda === data.h) return false; s.duda = data.h; return true; }
  if (!entero(data.d, s.mesa.length) || s.mesa[data.d].c !== null) return false; p.aus = 0; avienta(s, seat, data.d, now, false); return true;
}

export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return fiesta(s, now);
  if (s.phase === "fiesta") return sirve(s, now);
  if (s.phase === "sirve") return s.malos.length ? pasa(s, "abre", now, ABRE) : pasa(s, "esconde", now, s.players[s.hide].aus > 1 ? AUSENTE : ESCONDE);
  if (s.phase === "esconde") { if (!s.malos.length) { azar(s); s.players[s.hide].aus += 1; } return pasa(s, "abre", now, ABRE); }
  if (s.phase === "abre") return toca(s, s.sigue, now);
  if (s.phase === "play") { const l = quedan(s); s.players[s.turno].aus += 1; return avienta(s, s.turno, l[Math.floor(next(s) * l.length)], now, true); }
  if (s.phase === "come") {
    const { i, d } = s.va, p = s.players[i]; if (!s.malos.includes(d)) { p.ok += 1; return pasa(s, "bien", now, BIEN); }
    sale(s, i); s.cae = i; p.por = s.hide; if (s.hide >= 0) s.players[s.hide].tumbo += 1; return pasa(s, "mal", now, MAL);
  }
  if (s.phase === "bien") { const de = s.va.i; if (quedan(s).every((d) => s.malos.includes(d))) { s.sigue = despues(s, de); s.va = s.sen = null; s.turno = -1; return pasa(s, "libra", now, LIBRA); } return toca(s, despues(s, de), now); }
  if (s.phase === "mal") { s.sigue = despues(s, s.cae); s.prox = s.cae; const v = vivos(s); return v.length === 1 ? corona(s, v[0], now) : sirve(s, now); }
  if (s.phase === "libra") return sirve(s, now);
  if (s.phase === "gana") return s.players[s.gano].gana >= s.meta ? acaba(s, now) : fiesta(s, now);
}

/** Los que se llevó un sacrificio: salen juntos; quien no lo pidió queda un lugar arriba y es quien esconde la que sigue (se puede vengar). */
function volaron(s) { const l = s.players.flatMap((p, i) => (!p.in && !p.fue ? [i] : [])); if (!l.length) return false; if (s.sac?.a === l[1]) l.reverse(); for (const i of l) sale(s, i); s.prox = l.at(-1); return true; }
/** Después de una pausa todo sigue donde iba. Si fue un sacrificio y le tocaba a alguien que voló, le toca a quien sigue. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (volaron(s) && !s.players[s.turno]?.in) return toca(s, despues(s, s.turno), now, 1400);
  s.at += d; s.until += d; if (s.sen) s.sen.t += d; if (s.phase === "play") { s.wait = now + 1400; s.at += 1400; s.until += 1400; }
}
/** Si después de un sacrificio queda una sola persona, la fiesta es suya. */
export function queda(s, i, now) { volaron(s); corona(s, i, now); }

export const view = ({ rng, ...s }) => s;
/** ¿Ya se puede saber cuál era? Solo cuando esa mesa se acabó. */
const visto = (s) => ["mal", "libra", "gana", "over"].includes(s.phase);
/** Lo que le toca ver a ese lugar: cuál es el malo solo lo sabe quien lo escondió. Lo usan la sala y la prueba. */
export function para(v, seat) { return visto(v) || (seat >= 0 && seat === v.hide) ? v : { ...v, malos: [] }; }

/** `score` = fiestas ganadas. Luego, a cuántas personas les ganó en todas las fiestas; luego, quién salió más tarde en la última. */
export function places(s) {
  if (!s.over) return null; const t = (p) => (p.fue || 99);
  return s.players.map((p, seat) => ({ seat, score: p.gana, pts: p.pts, fue: t(p) })).sort((a, b) => b.score - a.score || b.pts - a.pts || b.fue - a.fue || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
