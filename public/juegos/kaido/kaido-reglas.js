// Reglas de «Kaido dormido» (dueño 2026-12-28: «avanzas de puntitas para robarle el tesoro; si abre un ojo y te estabas moviendo, regresas al inicio;
// gana el primero que lo saque»), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
//   · UN botón: mantener = caminas de puntitas (mientras más rato, más rápido: `ACEL`), soltar = te detienes casi en seco (`FRENO`: 0.18 s a toda velocidad).
//     Dueño 2026-12-28: «no es tan fino el soltar para pararse»; antes se resbalaba 0.4 s.
//   · Ida y vuelta: llegas con Kaido (`L`), agarras tu bulto (`AGARRA`, ahí no te mueves) y lo sacas por donde entraste (2·L). Gana el robo el primero que sale.
//   · Kaido ronca → algo lo inquieta (se le truena la burbuja: `a`) → abre UN ojo (`b`) → se vuelve a dormir (`c`). Moverte entre `b` y `c` = su aliento te
//     avienta a la entrada y pierdes el bulto. Perdona `PERDONA` ms al abrir (y al cerrar). A veces solo se queja y no abre (`f`), o cierra y vuelve a abrir luego luego.
//   · Si se acaba el tiempo (`limite`), gana quien TRAE su bulto en ese momento y está más cerca de la salida (dueño 2026-12-28); lo que caminó antes de que lo
//     cazaran no cuenta. Si nadie lo trae, nadie gana ese robo y se juega otro. La partida, quien junte `gana` robos.
//   · Sacrificio (dueño 2026-12-28): los dos vuelan SOLO de ese robo; en el siguiente juegan otra vez (`REGRESAN`, ver motor/sacrificio-reglas.js).
//   · Maldad (solo si el dueño la prende): un botón de Piedra para despertar a Kaido. Ver `VUELA`.
// Cuándo va a abrir el ojo NUNCA se sabe antes: `rng` y los ojos que vienen no salen en `view`; cada cosa se dice `VISTA` ms antes de pasar.
// El teléfono manda { n: número de jugada, h: 1 mantiene | 0 suelta, t: a qué hora } (con maldad también { n, k: 1 } = avienta una piedra). Nadie manda dónde está: `corre()` saca la misma cuenta aquí y allá.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "kaido", MIN = 2, MAX = 4;
/** La entrada (ms): Onigashima con el nombre, Kaido roncando y una jugada de muestra. */
export const TOMAS = { lugar: 2700, kaido: 3300, muestra: 7000 }, INTRO = TOMAS.lugar + TOMAS.kaido + TOMAS.muestra;
/** Antes de cada robo: `LEE` = qué robo es · `CUENTA` = 3, 2, 1. */
export const LEE = 1300, CUENTA = 1950, SALE = 3600;
/** Cuánto te perdona al abrir y al cerrar el ojo · de que te caza a que puedes caminar otra vez · `GRACIA` = lo que se espera a un teléfono con internet lento. */
export const PERDONA = 130, PERDONA_FIN = 90, VUELVE = 1900, AGARRA = 650, GRACIA = 320, SIGUE = 3000, VISTA = 350;
/** Metros por segundo: al empezar, a lo más; lo que acelera y lo que frena. */
export const V0 = 0.9, VMAX = 2.5, ACEL = 1, FRENO = 14;
/** L = qué tan lejos está el tesoro · duerme, aviso, mira = [de, a] ms · finta = qué tan seguido solo se queja · doble = cierra y vuelve a abrir luego luego */
export const NIVEL = {
  1: { L: 8.5, duerme: [2400, 5000], aviso: [850, 1100], mira: [1200, 2000], finta: 0, doble: 0, limite: 80000 },
  2: { L: 10, duerme: [1900, 4600], aviso: [560, 820], mira: [1100, 2200], finta: 0.18, doble: 0, limite: 85000 },
  3: { L: 10.5, duerme: [1500, 4400], aviso: [440, 640], mira: [1000, 2400], finta: 0.24, doble: 0.18, limite: 90000 },
  4: { L: 9, duerme: [1200, 4200], aviso: [340, 500], mira: [900, 2600], finta: 0.28, doble: 0.24, limite: 90000 },
};

/**
 * Maldad (dueño 2026-12-28, `options.maldad`; apagada = el juego de siempre, sin un solo dato de más): cualquiera puede aventarle una piedra a Kaido. Vuela `VUELA` ms, le
 * pega y a los `TOC` abre el ojo (en total avisa más que él solo): quien siga caminando sale volando, TAMBIÉN quien la aventó. Una cada `CADA` por persona, y a Kaido se
 * le deja dormir `CALMA` ms entre una y otra (y al empezar). El ojo que él iba a abrir solo se guarda en `luego` y vuelve después: nunca sale en `view`.
 */
export const VUELA = 420, TOC = { 1: 750, 2: 560, 3: 440, 4: 340 }, CADA = 8000, CALMA = 2000, ENOJO = [900, 1500];

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const entre = (s, [a, b]) => Math.round(a + next(s) * (b - a));

// ---------- Caminar (la misma cuenta en la sala y en los teléfonos) ----------
/** Un tramo: desde `t0` en `x0` a `v0`; manteniendo (`on`) acelera, soltando se resbala hasta parar. Antes de `t0` está quieto (agarrando el bulto). */
export function vel(p, t) { const d = (t - p.t0) / 1000; if (d < 0) return 0; return p.on ? Math.min(VMAX, p.v0 + ACEL * d) : Math.max(0, p.v0 - FRENO * d); }
export function pos(p, t) {
  const d = Math.max(0, (t - p.t0) / 1000), v = p.v0;
  if (p.on) { const m = Math.min(d, (VMAX - v) / ACEL); return p.x0 + v * m + 0.5 * ACEL * m * m + VMAX * (d - m); }
  const m = Math.min(d, v / FRENO); return p.x0 + v * m - 0.5 * FRENO * m * m;
}
/** A qué hora llega a `x` en este tramo (nunca = Infinity). */
function llegaA(p, x) {
  const v = p.v0, r = x - p.x0; if (r <= 0) return p.t0;
  if (p.on) { const m = (VMAX - v) / ACEL, h = v * m + 0.5 * ACEL * m * m; return Math.ceil(p.t0 + 1000 * (r <= h ? (Math.sqrt(v * v + 2 * ACEL * r) - v) / ACEL : m + (r - h) / VMAX)); }
  const q = v * v - 2 * FRENO * r; return q < 0 || !v ? Infinity : Math.ceil(p.t0 + (1000 * (v - Math.sqrt(q))) / FRENO);
}
/** A qué hora lo caza un ojo en este tramo. `ojos` = [{ b: abre, c: cierra (null = todavía no se sabe), f: solo se quejó }]. */
function caza(p, ojos) {
  const para = p.on ? Infinity : p.t0 + (1000 * p.v0) / FRENO; let w = Infinity; if (para <= p.t0) return w;
  for (const o of ojos) { if (o.f || o.b === null) continue; const c = Math.max(o.b + PERDONA, p.t0); if (c < Math.min(para, (o.c ?? Infinity) - PERDONA_FIN)) w = Math.min(w, c); }
  return w;
}
export const enPie = (p) => p.in && p.cae === null && p.meta === null;
const quieto = (p, x, t) => Object.assign(p, { on: false, x0: x, v0: 0, t0: t });
/** Lo que le pasa a alguien hasta la hora `t`: agarra su bulto, lo cazan o sale. Se puede llamar cuantas veces sea: siempre da lo mismo. */
export function corre(p, ojos, t, L) {
  while (enPie(p)) {
    const w = caza(p, ojos), l = llegaA(p, p.trae === null ? L : 2 * L), e = Math.min(w, l);
    if (e > t) { const para = p.t0 + (1000 * p.v0) / FRENO; if (!p.on && p.v0 && para <= t) marca(p, pos(p, para), Math.ceil(para)); break; }
    if (w <= l) { const x = pos(p, w); marca(p, x, w); p.cae = w; p.sigue = w + VUELVE; p.de = x; p.veces += 1; if (p.por !== undefined) p.por = ojos.find((o) => !o.f && o.b !== null && w >= o.b + PERDONA && (o.c === null || w < o.c))?.p ?? null; quieto(p, x, w); }
    else if (p.trae === null) { marca(p, L, l); p.trae = l; Object.assign(p, { x0: L, v0: p.on ? V0 : 0, t0: l + AGARRA }); }
    else { marca(p, 2 * L, l); p.meta = l; quieto(p, 2 * L, l); }
  }
  p.vis = Math.max(p.vis, t); return p;
}
const marca = (p, x, t) => { if (x > p.hasta + 0.001) { p.hasta = x; p.llega = t; } };
/** Empieza a caminar o suelta, a esa hora. */
export function pulsa(p, h, t) {
  if (Boolean(h) === p.on) return; const x = pos(p, t), v = vel(p, t), t0 = Math.max(t, p.t0); if (!h) marca(p, x, t);
  Object.assign(p, { on: Boolean(h), x0: x, t0, v0: h ? Math.max(V0, v) : v });
}

// ---------- La partida ----------
/** n = su última jugada · on, x0, v0, t0 = su tramo · trae = desde cuándo carga el bulto · cae, sigue = cuándo lo cazó y cuándo puede caminar · de = dónde lo cazó ·
 *  meta = cuándo salió · hasta, llega = lo más lejos de este robo y cuándo · vis = hasta qué hora ya está contado */
const nueva = (t) => ({ on: false, x0: 0, v0: 0, t0: t, trae: null, cae: null, sigue: null, de: 0, meta: null, hasta: 0, llega: t, vis: t });
const persona = () => ({ in: true, n: 0, ...nueva(0), veces: 0, gana: 0, pts: 0, ms: 0 });

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, wait: 0, over: false, level, L: NIVEL[level].L, gana, ronda: 0, abre: 0, cierra: null, gano: null, porque: null, nadie: 0, vacios: 0, ojos: [], rng: seed >>> 0, players: Array.from({ length: count }, persona) };
  if (options?.maldad === true) { s.maldad = true; s.luego = null; s.calma = 0; for (const p of s.players) Object.assign(p, { tiro: null, por: null, cont: null, mal: 0 }); } return s;
}
/** ¿Puede aventar una piedra? Ni si Kaido ya se está despertando ni si apenas se volvió a dormir. (Solo mira lo que TODOS ven: la sala y el teléfono dicen lo mismo.) */
export const puede = (s, p, t) => Boolean(s.maldad) && s.phase === "play" && enPie(p) && t >= s.wait && t >= s.calma && (p.tiro === null || t >= p.tiro + CADA) && !s.ojos.some((o) => o.n !== 0 && (o.c === null || t < o.c));
function avienta(s, seat, now) {
  const a = now + VUELA, b = a + TOC[s.level], o = s.ojos.at(-1); if (o.n === 0) s.luego = s.ojos.pop(); s.players[seat].tiro = now;
  s.ojos.push({ a, b, c: b + entre(s, ENOJO), f: false, d: true, n: 2, p: seat }); if (s.ojos.length > 3) s.ojos.shift();
}
/** A quién le cazaron a alguien con su piedra: se cuenta una vez. */
function anota(s) { if (s.maldad) s.players.forEach((p, i) => { if (p.cae === null || p.cont === p.cae) return; p.cont = p.cae; if (p.por !== null && p.por !== i) s.players[p.por].mal += 1; }); }
export const fin = (s) => s.abre + NIVEL[s.level].limite;
/** Quien voló en un sacrificio vuelve en el siguiente robo. */
export const REGRESAN = true;
const regresa = (s) => { for (const p of s.players) if (p.vuelve) { p.vuelve = false; p.in = true; } };
/** Después de un sacrificio solo quedó una persona: el robo es suyo (si alguien ya había salido con su bulto, es de quien salió). */
export function queda(s, i, now, t0) {
  resume(s, now, t0); s.wait = now; if (s.players.some((p) => p.meta !== null)) return cierra(s, now);
  const p = s.players[i]; if (p.cae !== null) Object.assign(p, nueva(now)); p.pts += Math.round(va(p) * 100) / 100; p.gana += 1; s.nadie = s.vacios = 0; s.cierra = null; s.gano = i; s.porque = "solo"; pasa(s, "sale", now, SALE);
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
function robo(s, now) { regresa(s); s.ronda += 1; s.ojos = []; s.cierra = null; s.gano = null; s.porque = null; for (const p of s.players) Object.assign(p, nueva(now), { veces: 0 }, s.maldad ? { tiro: null, por: null, cont: null } : null); if (s.maldad) s.luego = null; pasa(s, "mira", now, LEE + CUENTA); }
/** El siguiente ojo, después de `t`. `n` = cuánto se ha dicho ya de él: 1 = se inquieta · 2 = abre (o no) · 3 = cuándo cierra. */
function ojo(s, t, primero = false) {
  const N = NIVEL[s.level], antes = s.ojos.at(-1), doble = !primero && antes && !antes.f && !antes.d && next(s) < N.doble;
  const a = t + (doble ? 420 + Math.round(next(s) * 260) : entre(s, N.duerme) + (primero ? 900 : 0)), b = a + (doble ? Math.round(N.aviso[0] * 0.85) : entre(s, N.aviso)), f = !doble && !primero && !antes?.f && next(s) < N.finta;
  s.ojos.push({ a, b, c: f ? b : b + (doble ? Math.round(entre(s, N.mira) * 0.7) : entre(s, N.mira)), f, d: Boolean(doble), n: 0 }); if (s.ojos.length > 3) s.ojos.shift();
}
/** Kaido se volvió a dormir: el ojo que sigue (o el que se había guardado por una piedra). */
function duerme(s, c) { if (s.maldad) s.calma = c + CALMA; const o = s.luego; if (!o) return ojo(s, c); const d = Math.max(0, c + 1000 - o.a); o.a += d; o.b += d; o.c += d; s.luego = null; s.ojos.push(o); if (s.ojos.length > 3) s.ojos.shift(); }
const dice = (o) => (o.n === 0 ? o.a - VISTA : o.n === 1 ? o.b - VISTA : o.n === 2 && !o.f ? o.c - VISTA : o.c);
/** ¿Trae su bulto en este momento? · dónde va (a quien cazaron, en la entrada: 0). Con el bulto siempre es más de `L`: pasa a quien todavía no lo agarra. */
const carga = (p) => p.trae !== null && p.cae === null, va = (p) => (p.cae !== null ? 0 : p.x0);
/** El orden de este robo: quien salió; si nadie, quien va más cerca de la salida (y de dos iguales, quien agarró antes su bulto). */
const mejor = (a, b) => (b.meta !== null) - (a.meta !== null) || (a.meta !== null ? a.meta - b.meta : Math.abs(va(b) - va(a)) > 0.001 ? va(b) - va(a) : carga(a) && carga(b) ? a.trae - b.trae : 0);

export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "play") return s.until; if (s.cierra !== null) return s.cierra;
  let w = Math.min(fin(s) + GRACIA, dice(s.ojos.at(-1)));
  for (const p of s.players) if (p.in) w = Math.min(w, p.cae !== null ? p.sigue : p.meta !== null ? Infinity : Math.min(caza(p, s.ojos), llegaA(p, p.trae === null ? s.L : 2 * s.L)) + GRACIA);
  return w;
}
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || !p.in || s.phase !== "play" || !data || typeof data !== "object" || !Number.isInteger(data.n) || data.n <= p.n || data.n > p.n + 5000 || (data.h !== 0 && data.h !== 1 && !(s.maldad && data.k === 1)) || now < s.wait || now < s.abre) return false;
  if (s.maldad && data.k === 1) { corre(p, s.ojos, Math.max(p.vis, now - GRACIA), s.L); anota(s); if (s.cierra !== null || now >= fin(s) || !puede(s, p, now)) return false; p.n = data.n; avienta(s, seat, now); return true; }
  // La hora es la de su dedo; la sala no le cree más de 360 ms antes de que llegó, ni antes de lo que ya se contó.
  const t = Math.round(Math.max(Number.isFinite(data.t) ? Math.min(now, Math.max(now - 360, data.t)) : now, p.vis, s.abre, s.wait));
  p.n = data.n; if (!enPie(p) || t >= fin(s)) return true; corre(p, s.ojos, t, s.L); if (enPie(p)) pulsa(p, data.h, t); anota(s); if (p.meta !== null) s.cierra ??= now + GRACIA; return true;
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return robo(s, now);
  if (s.phase === "mira") { pasa(s, "play", now, 0); s.abre = now; s.until = fin(s); for (const p of s.players) Object.assign(p, nueva(now)); if (s.maldad) s.calma = now + CALMA; ojo(s, now, true); return; }
  if (s.phase === "play") {
    if (now >= (s.cierra ?? fin(s) + GRACIA)) return cierra(s, now); if (s.cierra !== null) return;
    for (let o; dice((o = s.ojos.at(-1))) <= now; ) { if (o.n >= (o.f ? 2 : 3)) duerme(s, o.c); else o.n += 1; }
    for (const p of s.players) {
      if (!p.in) continue; if (p.cae !== null) { if (now >= p.sigue) { const { hasta, llega, veces } = p; Object.assign(p, nueva(p.sigue), { hasta, llega, veces }); } continue; }
      corre(p, s.ojos, now - GRACIA, s.L); if (p.meta !== null) s.cierra = p.meta + GRACIA + 40;
    }
    anota(s); return;
  }
  if (Math.max(...s.players.map((p) => p.gana)) >= s.gana || s.nadie >= 2 || s.vacios >= 3) { regresa(s); s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  robo(s, now);
}
function cierra(s, now) {
  const hasta = s.cierra !== null ? s.cierra - GRACIA : fin(s); for (const p of s.players) if (enPie(p)) { corre(p, s.ojos, hasta, s.L); if (enPie(p)) { marca(p, pos(p, hasta), hasta); quieto(p, pos(p, hasta), hasta); } }
  anota(s); const van = s.players.map((p, i) => ({ p, i })).filter(({ p }) => p.in || p.meta !== null).sort((a, b) => mejor(a.p, b.p)), uno = van[0];
  for (const { p } of van) { p.pts += Math.round(va(p) * 100) / 100; if (p.hasta) p.ms += p.llega - s.abre; }
  if (!uno || !carga(uno.p)) { const quietos = van.every(({ p }) => p.hasta < 0.5); s.nadie = quietos ? s.nadie + 1 : 0; s.vacios += 1; s.gano = null; s.porque = quietos ? "nadie" : "vacio"; }
  else { const luz = van.filter((q) => mejor(uno.p, q.p) === 0), q = luz[Math.floor(next(s) * luz.length)]; s.nadie = s.vacios = 0; q.p.gana += 1; s.gano = q.i; s.porque = q.p.meta !== null ? "sale" : "trae"; }
  pasa(s, "sale", now, SALE);
}

/** Después de una pausa (o de un sacrificio): todos quietos donde iban, 3, 2, 1 y sigue. */
export function resume(s, now, pausedAt) {
  if (s.over) return; let d = Math.max(0, now - pausedAt);
  if (s.phase === "play") {
    for (const p of s.players) if (enPie(p)) { corre(p, s.ojos, pausedAt, s.L); if (enPie(p)) { const x = pos(p, pausedAt); marca(p, x, pausedAt); quieto(p, x, Math.max(pausedAt, p.t0)); } }
    anota(s); if (s.maldad) { s.calma += d + SIGUE; if (s.luego) for (const k of ["a", "b", "c"]) s.luego[k] += d + SIGUE; for (const p of s.players) for (const k of ["tiro", "cont"]) if (p[k] !== null) p[k] += d + SIGUE; }
    s.wait = now + SIGUE; d += SIGUE; s.abre += d; if (s.cierra !== null) s.cierra += d;
    for (const p of s.players) for (const k of ["t0", "trae", "cae", "sigue", "meta", "llega", "vis"]) if (p[k] !== null) p[k] += d;
    for (const o of s.ojos) { o.a += d; o.b += d; o.c += d; }
  }
  s.at += d; s.until += d;
}

/** Lo que ven TODOS: de los ojos, solo lo que ya se puede decir. */
export function view({ rng, ojos, cierra, luego, ...s }) { return { ...s, ojos: ojos.filter((o) => o.n > 0).map((o) => ({ a: o.a, b: o.n > 1 ? o.b : null, c: o.n > 2 || o.f && o.n > 1 ? o.c : null, f: o.n > 1 && o.f, ...(o.p === undefined ? {} : { p: o.p }) })) }; }
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, p })).sort((a, b) => b.p.gana - a.p.gana || b.p.pts - a.p.pts || a.p.ms - b.p.ms || a.seat - b.seat).map(({ seat, p }, k) => ({ seat, place: k + 1, score: p.gana }));
}
