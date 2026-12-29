// Reglas de «La foto de SE BUSCA» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Slaparazzi (Super Mario Party): el fotógrafo se para en uno de 5 lugares de la plaza y todos corren a salir en medio de la foto. Hasta 4 piratas.
//   · Caminas y un solo botón: Empujar. Son `FOTOS` = 7 fotos y gana quien junte más puntos.
//   · Enfrente de la cámara hay un blanco pintado en el piso y ESO es lo que cuenta: el centro dorado 5, el aro de en medio 2, el de afuera 1. Cuenta dónde están tus pies
//     en el momento del clic. Si estás tirado o fuera del blanco, 0.
//   · Se empuja las veces que quieras (dueño 2026-12-28: antes era uno cada 2 s y costaba darle a quien tenías cerca): lo que tarda el golpe (`ENFRIA`) y ya. Cada golpe te detiene un
//     instante (`AMAGO`), así que picarle a lo loco no gana. Quien vuela se para luego luego (`MAREO`) y parpadea un ratito (`INMUNE`): ahí nadie le puede dar, para que no lo traigan rebotando.
//   · Los cuerpos chocan (`CUERPO`) y el centro mide casi lo mismo que una persona: ahí SOLO cabe uno. Caminando contra alguien lo mueves poquito; empujando, sale volando.
//   · Attachan grita «¡Fuego!» y dispara un momentito después, nunca igual: nadie se puede aprender el tiempo.
//   · La última foto vale doble. Empate en primer lugar = otra foto solo entre ellos: gana quien quede más cerca del centro.
//   · Sacrificio: los dos que vuelan se pierden ESA foto y regresan en la siguiente. Uno por partida.
//
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = un empujón, v: a quién le dio en su pantalla }. La sala lo forma en `cola` y espera `GRACIA` antes de contarlo, para
// que lo de todos llegue; `cuenta` es la MISMA en la sala y en cada teléfono. La foto se decide con lo de todos A LA HORA del clic, no con el orden en que llegó.
// Cuándo grita, cuándo dispara y a dónde se cambia (`plan`, `rng`) nunca salen en `view`: se avisa `VISTA` ms antes para que en todas las pantallas pase a la vez.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "foto", MIN = 2, MAX = 4, REGRESAN = true;
export const RUMBOS = 32, VEL = 4.3, FOTOS = 7, LUGARES = 5;
/** Lo que mide una persona (del centro a la orilla) y los tres aros del blanco. `ORO` < 2 × CUERPO − ORO: dos nunca caben en el centro. */
export const CUERPO = 0.5, ORO = 0.49, PLATA = 1.4, BRONCE = 2.3;
/** Lo que vale cada aro. Medido con miles de partidas: con 3 · 2 · 1 ganaba la suerte (todos juntaban casi lo mismo); con 5 · 2 · 1 gana quien pelea bien el centro. */
export const PUNTOS = [5, 2, 1];
/** Qué tan adentro de la orilla queda el centro del blanco. */
export const ADENTRO = 2.45;
/** El empujón: hasta dónde llega enfrente y atrás (de centro a centro), qué tanto es «enfrente», qué tan lejos manda, cuánto vuela, cuánto queda tirado, cuánto después no lo pueden volver a empujar, cada cuánto se puede y cuánto te detiene. */
export const ALCANCE = 1.95, ATRAS_PEGA = 1.5, FRENTE = 0.1, EMPUJE = 2.4, VUELO = 360, MAREO = 500, INMUNE = 550, ENFRIA = 350, AMAGO = 110;
/** Para que se sienta justo: el golpe sigue vivo un ratito (`ACTIVO`) por si alguien se cruza; si en TU pantalla le diste, cuenta aunque aquí ya vaya `TOLERA` más lejos; si los dos se
 *  pegan casi a la vez (`CHOQUE`), vuelan los dos; y al pegar te acercas hasta `IMAN` para que el golpe se vea de cuerpo a cuerpo. */
export const ACTIVO = 170, TOLERA = 0.7, CHOQUE = 160, IMAN = 0.55;
/** Qué tanto mueves a quien está parado al caminar contra él (0–1) y lo más que se separan dos por paso. */
export const CEDE = 0.15, SEPARA = 0.45;
/** La entrada: la plaza con el nombre · Attachan · una foto de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2200, attachan: 2600, muestra: 9000 }, INTRO = TOMAS.lugar + TOMAS.attachan + TOMAS.muestra;
export const REVELA = 3400, FIN = 2600, EMPATE = 3600, EXTRAS = 3, SIGUE = 2600;
/** Cada cuánto se cuenta (ms), cuánto espera la sala a que llegue lo de todos, hasta cuánto atrás acepta, cada cuánto manda todo el estado y cuánto antes se avisa. */
export const PASO = 50, GRACIA = 200, ATRAS = 420, LATIDO = 450, VISTA = 350;
/** Lo más que puede tardar una foto (para el teléfono, que no sabe cuándo es). */
export const TOPE = 14_000;
const BORRA = 1600;

/** r = la plaza · va = ms desde que se para en un lugar hasta el clic · grito = cuánto antes del clic grita · amaga = qué tan seguido se cambia de lugar a media foto. */
export const NIVEL = {
  1: { r: 5.0, va: [5600, 7600], grito: [1200, 1800], amaga: 0 },
  2: { r: 5.3, va: [4400, 6800], grito: [750, 1500], amaga: 0 },
  3: { r: 5.7, va: [3300, 5400], grito: [450, 1150], amaga: 0 },
  4: { r: 5.7, va: [3300, 5200], grito: [400, 1050], amaga: 0.5 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const entre = (s, [a, b]) => Math.round(a + next(s) * (b - a)), corta = (n) => Math.round(n * 1000) / 1000;
export const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara de quien juega. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
export const tirado = (p, t) => Boolean(p.k && t < p.k.u);
/** Los 5 lugares de Attachan, parejos alrededor de la plaza; el 0 es el de atrás, al centro. */
export const angulo = (l) => -Math.PI / 2 + (l / LUGARES) * Math.PI * 2;
/** El centro del blanco cuando Attachan está en ese lugar. */
export const blanco = (l, r) => { const a = angulo(l), d = r - ADENTRO; return { x: corta(Math.cos(a) * d), z: corta(Math.sin(a) * d), a }; };
/** En qué lugar está Attachan a esa hora (en Extremo se cambia a media foto). */
export const lugarEn = (s, t) => (s.brinca && t >= s.brinca.t ? s.brinca.a : s.lugar);
/** Lo que vale estar a esa distancia del centro. */
export const vale = (d) => (d <= ORO ? PUNTOS[0] : d <= PLATA ? PUNTOS[1] : d <= BRONCE ? PUNTOS[2] : 0);
/** ¿Esta foto vale doble? */
export const doble = (s) => !s.extras && s.n === FOTOS;

/** ¿Dónde está a esa hora? La misma cuenta para todos. */
export function donde(p, t, r) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (p.d < 0 || t <= p.t) return { x: p.x, z: p.z };
  const m = (VEL * (t - p.t)) / 1000, h = hacia(p.d), x = p.x + h.x * m, z = p.z + h.z * m, l = Math.hypot(x, z);
  return l > r ? { x: (x * r) / l, z: (z * r) / l } : { x, z };
}
/** Lo deja ahí a esa hora, para que lo que cambie cuente desde ese momento. */
function clava(s, p, t) { if (t <= p.t) return; const o = donde(p, t, s.r); p.x = o.x; p.z = o.z; p.t = t; }

const nuevo = () => ({ in: true, out: null, juega: true, vuelve: false, score: 0, oros: 0, cerca: 0, x: 0, z: 0, t: 0, d: -1, f: 24, k: null, g: 0, w: null, inm: 0, q: 0, gol: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, r: NIVEL[level].r, wait: 0, latido: 0, ya: now, n: 0, extras: 0, jugado: false, lugar: 0, salta: now, brinca: null, grito: null, clic: null, toma: null, cola: [], hechos: [], plan: null, rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  s.lugar = Math.floor(next(s) * LUGARES); acomoda(s, now); return s;
}
/** Todos los que juegan, igual de lejos del centro del blanco y viéndolo. */
function acomoda(s, t) {
  const b = blanco(s.lugar, s.r), van = s.players.flatMap((p, i) => (p.juega ? [i] : [])), a0 = Math.atan2(-b.z, -b.x), giro = Math.floor(next(s) * van.length);
  van.forEach((i, k) => { const a = a0 + (((k + giro) % van.length) - (van.length - 1) / 2) * 0.44, x = b.x + Math.cos(a) * 3.5, z = b.z + Math.sin(a) * 3.5; pon(s.players[i], corta(x), corta(z), t, rumbo(b.x - x, b.z - z)); });
}
const pon = (p, x, z, t, f) => Object.assign(p, { x, z, t, d: -1, f, k: null, w: null, g: 0, inm: t + 300 });
const di = (s, h) => s.hechos.push(h);

// ---------- Empujones ----------
/** Va saliendo volando: quien le pega casi a la vez que otro también le da. */
const saliendo = (p, t) => Boolean(p.k && t >= p.k.a && t - p.k.a <= CHOQUE);
/** Lo acaban de golpear hace nada: su golpe, que ya venía, también cuenta. */
const alaVez = (p, t) => saliendo(p, t) && p.g < p.k.a;
export const puedePegar = (p, t) => vivo(p) && t >= p.g + ENFRIA && !tirado(p, t);
/** Dónde estaba al empezar a volar, o donde está. */
const desde = (s, p, t) => (saliendo(p, t) ? { x: p.k.x0, z: p.k.z0 } : donde(p, t, s.r));
/** Se le puede dar: ni tirado ni recién parado. */
export const blandito = (p, t) => vivo(p) && (saliendo(p, t) || (t >= p.inm && !tirado(p, t)));
/** A quién le daría: enfrente (`FRENTE` = medio círculo) hasta donde llega; atrás, si está cerca. `v` = a quién le dio en la pantalla de quien pegó: ese manda. −1 = a nadie. */
export function alcance(s, seat, t, v = -1) {
  const p = s.players[seat], o = desde(s, p, t), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !blandito(q, t)) return; const at = desde(s, q, t), l = lejos(at, o), frente = l > 0.01 ? ((at.x - o.x) * h.x + (at.z - o.z) * h.z) / l : 1;
    if (l > (frente > FRENTE ? ALCANCE : ATRAS_PEGA) + (i === v ? TOLERA : 0)) return; const k = l - 0.5 * frente - (i === v ? 9 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
/** Lo mismo, si empuja viendo hacia `d`: es lo que manda el teléfono (`v`). */
export const apunta = (s, seat, t, d) => { const p = s.players[seat], f = p.f; if (d >= 0) p.f = d; const who = alcance(s, seat, t); p.f = f; return who; };
function pega(s, i, t, q, v) {
  const p = s.players[i], cruza = alaVez(p, t); if (!vivo(p) || t < p.g + ENFRIA || (tirado(p, t) && !cruza)) return; const who = alcance(s, i, t, v); if (cruza && who < 0) return;
  if (!cruza) { clava(s, p, t); p.t = Math.max(p.t, t + AMAGO); } p.g = t; p.w = { a: t, q, v: who }; di(s, { h: "aire", key: `g${i}.${q}`, i, t, x: p.x, z: p.z }); if (who >= 0) dale(s, i, who, t, q);
}
/** El golpe le dio: sale volando y quien pegó se le acerca. */
function dale(s, i, who, t, q) {
  const p = s.players[i], v = s.players[who], d = desde(s, p, t), entreDos = saliendo(v, t), o = desde(s, v, t); let dx = o.x - d.x, dz = o.z - d.z; const l = Math.hypot(dx, dz); if (l < 0.05) ({ x: dx, z: dz } = hacia(p.f)); else { dx /= l; dz /= l; }
  p.f = rumbo(dx, dz); p.gol += 1; p.w.v = who; if (!tirado(p, t)) { clava(s, p, t); mueve(s, p, dx * Math.min(IMAN, Math.max(0, l - CUERPO * 2)), dz * Math.min(IMAN, Math.max(0, l - CUERPO * 2))); }
  const x1 = (entreDos ? v.k.x1 : o.x) + dx * EMPUJE * (entreDos ? 0.6 : 1), z1 = (entreDos ? v.k.z1 : o.z) + dz * EMPUJE * (entreDos ? 0.6 : 1), m = Math.min(1, s.r / Math.hypot(x1, z1)), a = entreDos ? v.k.a : t;
  v.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(x1 * m), z1: corta(z1 * m), a, u: a + MAREO, by: i }; v.x = v.k.x1; v.z = v.k.z1; v.t = v.k.u; v.inm = v.k.u + INMUNE;
  di(s, { h: "pega", key: `h${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z) });
}
/** Los golpes al aire que siguen vivos: si alguien se cruza, le dan. */
function sigue(s, t) { s.players.forEach((p, i) => { if (!p.w || p.w.v >= 0 || t > p.w.a + ACTIVO || !vivo(p) || tirado(p, t)) return; const who = alcance(s, i, t); if (who >= 0) dale(s, i, who, t, p.w.q); }); }

// ---------- La cuenta ----------
/** Un paso: nadie se encima. El que camina se detiene casi todo; el que está parado cede un poquito. */
function pasa(s, t) {
  const n = s.players.length, listo = s.players.map((p) => vivo(p) && !tirado(p, t));
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (!listo[i] || !listo[j]) continue; const a = s.players[i], b = s.players[j], A = donde(a, t, s.r), B = donde(b, t, s.r); let dx = B.x - A.x, dz = B.z - A.z; const l = Math.hypot(dx, dz); if (l >= CUERPO * 2 - 0.001) continue;
    if (l < 0.001) { const h = hacia((i * 7 + j * 3) % RUMBOS); dx = h.x; dz = h.z; } else { dx /= l; dz /= l; }
    const wa = a.d >= 0 && t > a.t ? 1 : CEDE, wb = b.d >= 0 && t > b.t ? 1 : CEDE, sep = Math.min(CUERPO * 2 - l, SEPARA), ka = (sep * wa) / (wa + wb), kb = sep - ka; clava(s, a, t); clava(s, b, t); mueve(s, a, -dx * ka, -dz * ka); mueve(s, b, dx * kb, dz * kb);
  }
  sigue(s, t); if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
function mueve(s, p, dx, dz) { const x = p.x + dx, z = p.z + dz, l = Math.hypot(x, z), m = l > s.r ? s.r / l : 1; p.x = x * m; p.z = z * m; }
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (!vivo(p)) return; if (m.d !== p.d) { clava(s, p, m.t); p.d = m.d; } if (m.d >= 0) p.f = m.d; if (m.g) pega(s, m.i, m.t, m.q, m.v); }
/** Avanza el juego hasta esa hora con lo que mandó cada quien. Nunca pasa del clic. */
export function cuenta(s, hasta) {
  const fin = s.clic ?? s.until;
  while (s.phase === "play" && s.ya < Math.min(hasta, fin)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO, tope = Math.min(hasta, fin), m = s.cola[0];
    if (m && m.t <= paso && m.t <= tope) { s.cola.shift(); s.ya = Math.max(s.ya, m.t === paso ? paso - 0.5 : m.t); if (m.t >= s.wait) hace(s, m); continue; } // a la misma hora, primero lo de la gente
    if (paso > tope) { s.ya = tope; break; } s.ya = paso; if (paso >= s.wait) pasa(s, paso);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }

/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó ni después del clic. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !vivo(p) || now < s.wait - 400 || now >= (s.clic ?? s.until) + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > (s.clic ?? s.until) || s.cola.length > 200) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1, ...(Number.isInteger(data.v) && s.players[data.v] ? { v: data.v } : {}) } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases ----------
export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "play") return s.until; const p = s.plan;
  return Math.min(s.latido, p.brinca && !s.brinca ? p.brinca.t - VISTA : Infinity, s.grito === null ? p.grito - VISTA : Infinity, s.clic === null ? p.clic - VISTA : s.clic + GRACIA);
}
/** La siguiente foto: Attachan se cambia de lugar y todos siguen desde donde quedaron. */
function empieza(s, now) {
  const c = NIVEL[s.level], primera = s.n === 0; s.n += 1; s.phase = "play"; s.at = s.ya = s.salta = now; s.wait = 0; s.latido = now + LATIDO; s.until = now + TOPE; s.cola = []; s.hechos = []; s.grito = s.clic = s.brinca = s.toma = null;
  if (!primera && !s.extras) s.lugar = (s.lugar + 1 + Math.floor(next(s) * (LUGARES - 1))) % LUGARES;
  const b = blanco(s.lugar, s.r); s.players.forEach((p, i) => {
    if (p.vuelve && !p.in && p.juega) { p.in = true; const m = Math.hypot(b.x, b.z), lado = i % 2 ? 1 : -1; pon(p, corta((-b.x / m) * s.r * 0.85 + (b.z / m) * lado), corta((-b.z / m) * s.r * 0.85 - (b.x / m) * lado), now, rumbo(b.x, b.z)); di(s, { h: "vuelve", key: `v${i}.${s.n}`, i, t: now }); }
    else pon(p, p.x, p.z, now, p.f);
  });
  const amaga = !s.extras && !primera && next(s) < c.amaga, t1 = amaga ? now + entre(s, [1700, 2700]) : now + (primera ? 900 : 0), clic = t1 + entre(s, c.va);
  s.plan = { clic, grito: clic - entre(s, c.grito), brinca: amaga ? { t: t1, a: (s.lugar + 1 + Math.floor(next(s) * (LUGARES - 1))) % LUGARES } : null };
}
/** El clic: dónde estaba cada quien a esa hora y cuánto le toca. */
function dispara(s) {
  cuenta(s, s.clic); pasa(s, s.clic); const t = s.clic, l = lugarEn(s, t), b = blanco(l, s.r), x = doble(s) ? 2 : 1;
  const quien = s.players.map((p) => { if (!vivo(p)) return null; const o = donde(p, t, s.r), d = corta(lejos(o, b)), k = tirado(p, t); return { x: corta(o.x), z: corta(o.z), d, k, v: k ? 0 : vale(d), pts: 0 }; });
  let mejor = -1; quien.forEach((q, i) => { if (q?.v && (mejor < 0 || q.d < quien[mejor].d)) mejor = i; });
  quien.forEach((q, i) => { if (q?.v === PUNTOS[0] && i !== mejor) q.v = PUNTOS[1]; }); // en el centro solo cabe uno
  quien.forEach((q, i) => { const p = s.players[i]; if (!q) { if (p.juega) p.cerca += 9; return; } q.pts = s.extras ? (i === mejor ? 1 : 0) : q.v * x; p.score += q.pts; if (q.v === PUNTOS[0]) p.oros += 1; p.cerca += q.k ? 9 : Math.min(9, q.d); });
  for (const p of s.players) { if (!p.k || t >= p.k.u) clava(s, p, t); p.d = -1; } // ahí se quedan: la siguiente foto empieza desde donde salieron en esta
  s.toma = { n: s.n, t, lugar: l, mejor, quien, x }; s.lugar = l; s.phase = "foto"; s.at = t; s.until = t + REVELA; s.cola = []; s.plan = null;
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return empieza(s, now);
  if (s.phase === "play") {
    const p = s.plan; if (now >= s.latido) s.latido = now + LATIDO; cuenta(s, now - GRACIA);
    if (p.brinca && !s.brinca && now >= p.brinca.t - VISTA) s.brinca = p.brinca; if (s.grito === null && now >= p.grito - VISTA) s.grito = p.grito; if (s.clic === null && now >= p.clic - VISTA) s.clic = s.until = p.clic;
    if (s.clic !== null && now >= s.clic + GRACIA) dispara(s); return;
  }
  if (s.phase === "foto") {
    if (!s.extras && s.n < FOTOS) return empieza(s, now); const van = primeros(s);
    if (van.length > 1 && s.jugado && s.extras < EXTRAS) { s.extras += 1; for (const p of s.players) { p.juega = p.in = van.includes(p); p.vuelve = false; } s.lugar = (s.lugar + 1 + Math.floor(next(s) * (LUGARES - 1))) % LUGARES; s.phase = "empate"; s.at = now; s.until = now + EMPATE; s.toma = null; s.clic = s.grito = s.brinca = null; acomoda(s, now); return; }
    s.phase = "fin"; s.at = now; s.until = now + FIN; s.toma = null; for (const p of s.players) { p.vuelve = false; p.in = true; p.k = null; } return;
  }
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Quienes van en primer lugar. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.filter((p) => p.score === top); };

/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). Lo que faltaba para el clic sigue faltando. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; return; }
  cuenta(s, pausedAt); const yaFue = s.clic !== null && pausedAt >= s.clic, k = d + (yaFue ? 0 : SIGUE); s.cola = []; // si ya había sido el clic, nadie se mueve: solo falta contarla
  for (const p of s.players) { if (!yaFue) { clava(s, p, pausedAt); p.d = -1; } for (const q of ["t", "g", "inm"]) if (p[q]) p[q] += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.w) p.w.a += k; }
  for (const h of s.hechos) h.t += k; for (const q of ["at", "until", "salta"]) s[q] += k; for (const q of ["grito", "clic"]) { if (s[q] !== null) s[q] += k; s.plan[q] += k; } if (s.plan.brinca) s.plan.brinca = { ...s.plan.brinca, t: s.plan.brinca.t + k }; if (s.brinca) s.brinca = s.plan.brinca;
  if (yaFue) { s.ya += k; s.latido = now + LATIDO; return; } s.ya = s.wait = now + SIGUE; s.latido = s.wait + LATIDO;
}
/** Si queda uno solo, esa foto es suya; los que volaron regresan en la siguiente. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, plan, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Lugares: más puntos; con los mismos, quien salió más veces en el centro; luego, quien quedó más cerca en total. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.score, oros: p.oros, cerca: p.cerca })).sort((a, b) => b.score - a.score || b.oros - a.oros || a.cerca - b.cerca || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
