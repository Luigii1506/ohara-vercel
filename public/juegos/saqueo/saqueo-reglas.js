// Reglas de «Davy Back: ¡al saqueo!» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Hasta 4 piratas en Long Ring Long Land. El tesoro cae del cielo en medio de la isla: lo llevas a TU barco y ahí se queda… si no te lo roban.
//   · Caminas y un solo botón: Golpear. Lo demás es solo: pasas encima de un tesoro y lo agarras, llegas a tu barco y se deja todo, te paras en el barco de otro y le
//     vas robando uno tras otro mientras sigas ahí.
//   · Cargas TODO lo que quieras (dueño 2026-12-28), pero cada cosa te frena más y si te golpean lo sueltas TODO y es de quien lo agarre. Ahí está el chiste.
//   · Moneda 1 · Corona 3 · Cofre 6 · Cofre gigante: mientras más vale, más frena.
//   · Pararte en un barco con tesoro SIEMPRE roba: nada de barcos protegidos ni manos llenas (antes sí, y parecía que el juego fallaba).
//   · La linterna de Foxy (Noro Noro): quien la agarra deja en cámara lenta al rival más cercano. En Difícil y Extremo Foxy también dispara su rayo a donde
//     estás parado (avisa con un círculo) y en Extremo cruzan animales estirados que te tumban (avisan con su raya en el pasto).
//   · Los últimos `DOBLE` ms lo que dejes en tu barco vale el doble y cae el cofre gigante.
//   · GANA QUIEN TENGA MÁS TESORO EN SU BARCO al terminar: `score` es siempre la suma de lo que hay en el barco (lo que se ve). Lo que traigas cargando no cuenta.
//     Empate en primer lugar = cae una corona y el primero que la lleve a su barco gana (solo ellos). Si nadie puede, quien juntó esos puntos primero.
//   · Sacrificio: los dos que vuelan regresan a su barco a los `REGRESA` ms con todo su tesoro. Uno por partida; mientras no están nadie les roba.
//
// Nadie manda su posición ni qué agarró: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = un golpe }. La sala lo forma en `cola` y espera `GRACIA`
// antes de contarlo, para que lo de todos llegue; `cuenta` avanza el juego con esos movimientos y es la MISMA en la sala y en cada teléfono: por eso cada pantalla
// ve todo al instante y, en cuanto llega lo de la sala, acaba siempre en lo mismo. Lo que va a caer (`rng`, `prox`…) nunca sale en `view`.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "saqueo", MIN = 2, MAX = 4, REGRESAN = true;
export const RUMBOS = 32, VEL = 4.3;
/** El tesoro: cuánto vale y cuánto te frena. */
export const MONEDA = 0, CORONA = 1, COFRE = 2, GIGANTE = 3, LINTERNA = 4, VALE = [1, 3, 6, 8, 0], FRENA = [0.05, 0.15, 0.34, 0.42, 0];
/** Lo más lento que se camina, por mucho que traigas, y qué tanto de su peso cuenta cada cosa extra. */
export const MINIMA = 0.24, EXTRA_PESO = 0.5;
/** De qué tan cerca se agarra algo; qué tan grande es el pedazo de playa de cada barco; qué tan adentro de la isla está. */
export const AGARRA = 0.85, ZONA = 1.45, ADENTRO = 1.05;
/** El golpe: hasta dónde llega enfrente y a los lados, qué tan lejos manda, cuánto vuela, cuánto queda mareado (o en el agua), cuánto después no le pueden volver a pegar, cada cuánto se puede y cuánto te detiene. */
export const ALCANCE = 1.6, ATRAS_PEGA = 1.05, EMPUJE = 2.7, VUELO = 460, MAREO = 1150, AGUA = 1900, INMUNE = 1500, ENFRIA = 950, AMAGO = 210;
/** Cámara lenta: cuánto camina y cuánto dura. El rayo de Foxy: su círculo y cuánto avisa. Los animales: qué tan anchos, qué tan rápido corren y cuánto avisan. */
export const LENTO = 0.6, NORO = 3000, RAYO = 1.9, AVISA = 1500, BICHO = 0.95, CORRE = 9.5, AVISA_BICHO = 1500;
export const DOBLE = 20_000, REGRESA = 3500, SIGUE = 2600;
/** La entrada: la isla con el nombre · Foxy · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2300, foxy: 2700, muestra: 9200 }, INTRO = TOMAS.lugar + TOMAS.foxy + TOMAS.muestra;
export const FIN = 3400, EMPATE = 3600, EXTRA = 40_000;
/** Lo que se cae tarda esto en llegar al piso. `PREVIO` = cuánto antes de que se asome ya lo saben los teléfonos: así nada aparece a media caída. */
export const CAE = 1500, PREVIO = 750;
/** Cada cuánto se cuenta (ms), cuánto espera la sala a que llegue lo de todos, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 450;
/** Cuánto se guarda lo que acaba de pasar. */
const BORRA = 1600;

/** r = la isla · roba = ms parado para robar · dura = s · cada = ms entre tesoro y tesoro con 4 (con menos gente, más despacio) · noro, rayo, bicho = cada cuántos
 *  segundos la linterna, el rayo de Foxy y los animales (0 = nunca). */
export const NIVEL = {
  1: { r: 8.2, roba: 1600, dura: 85, cada: 2100, noro: 22, rayo: 0, bicho: 0 },
  2: { r: 9.4, roba: 900, dura: 90, cada: 2050, noro: 17, rayo: 0, bicho: 0 },
  3: { r: 10.6, roba: 900, dura: 90, cada: 2050, noro: 17, rayo: 6.5, bicho: 0 },
  4: { r: 11.2, roba: 650, dura: 90, cada: 2000, noro: 15, rayo: 9, bicho: 6.5 },
};
const EN_EL_PISO = 8;

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), corta = (n) => Math.round(n * 1000) / 1000;
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
/** Dónde está la playa del barco de cada quien: todos igual de lejos del centro. */
/** Hacia dónde queda el barco de cada quien: repartidos parejo y nunca donde está la tarima de Foxy (atrás, al centro). El dibujo usa esta misma cuenta. */
export const angulo = (n, i) => Math.PI / 2 + ((i + (n === 3 ? 0 : 0.5)) / n) * Math.PI * 2;
export const barco = (n, i, r) => { const a = angulo(n, i); return { x: corta(Math.cos(a) * (r - ADENTRO)), z: corta(Math.sin(a) * (r - ADENTRO)), a }; };
export const tirado = (p, t) => Boolean(p.k && t < p.k.u);
export const lento = (p, t) => t < p.lento;
/** Lo que trae cargando: cuánto vale y a qué parte de su velocidad camina. */
export const carga = (p) => p.trae.reduce((n, q) => n + VALE[q.k], 0);
export const paso = (p) => Math.max(MINIMA, p.trae.reduce((k, q, i) => k * (1 - FRENA[q.k] * (i ? EXTRA_PESO : 1)), 1)); // lo más pesado (el primero) frena completo; lo demás, menos: así sí conviene cargar varias
/** ¿Ya vale doble? */
export const doble = (s, t) => !s.extras && t >= s.until - DOBLE;

/** ¿Dónde está a esa hora? La misma cuenta para todos. */
export function donde(p, t, r) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (p.d < 0 || t <= p.t) return { x: p.x, z: p.z };
  const m = (VEL * paso(p) * (t - p.t - LENTO * Math.max(0, Math.min(t, p.lento) - p.t))) / 1000, h = hacia(p.d), x = p.x + h.x * m, z = p.z + h.z * m, l = Math.hypot(x, z);
  return l > r ? { x: (x * r) / l, z: (z * r) / l } : { x, z };
}
/** Lo deja ahí parado a esa hora, para que lo que cambie (rumbo, peso, cámara lenta) cuente desde ese momento. */
function clava(s, p, t) { if (t <= p.t) return; const o = donde(p, t, s.r); p.x = o.x; p.z = o.z; p.t = t; }

const nuevo = () => ({ in: true, out: null, juega: true, vuelve: false, regresa: 0, score: 0, desde: 0, pila: [], trae: [], x: 0, z: 0, t: 0, d: -1, f: 24, k: null, g: 0, w: null, inm: 0, lento: 0, roba: null, prot: 0, q: 0, dejo: 0, robo: 0, gol: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, r: NIVEL[level].r, wait: 0, foto: 0, ya: now, extras: 0, jugado: false, cosas: [], rayos: [], bichos: [], cola: [], hechos: [], rng: seed >>> 0, sig: 1, prox: 0, proxNoro: 0, proxRayo: 0, proxBicho: 0, gigante: false, players: Array.from({ length: count }, nuevo) };
  s.players.forEach((_, i) => casa(s, i, now)); return s;
}
/** A su barco, viendo al centro. */
function casa(s, i, t) { const p = s.players[i], b = barco(s.players.length, i, s.r); Object.assign(p, { x: b.x, z: b.z, t, d: -1, f: rumbo(-b.x, -b.z), k: null, w: null, trae: [], roba: null, lento: 0, inm: t + 900 }); }
const di = (s, h) => s.hechos.push(h);

// ---------- Lo que cae ----------
function suelta(s, k, t, x, z) { s.cosas.push({ id: s.sig++, k, m: 0, x: corta(x), z: corta(z), at: t + CAE, cae: t }); }
function cae(s, k, t) {
  for (let j = 0; j < 30; j++) { const a = next(s) * Math.PI * 2, l = Math.sqrt(next(s)) * (s.r * (k === COFRE ? 0.34 : 0.56)), q = { x: Math.cos(a) * l, z: Math.sin(a) * l }; if (j < 29 && s.cosas.some((c) => lejos(c, q) < 1.5)) continue; return suelta(s, k, t + PREVIO, q.x, q.z); }
}
const entre = (s, sec) => Math.round(sec * 1000 * (0.75 + next(s) * 0.5));
/** Solo la sala sabe qué viene: el teléfono no trae `rng` y se salta esto. */
function trae(s, t) {
  if (s.rng === undefined || s.extras) return; const c = NIVEL[s.level], n = s.players.length, quedan = s.until - t;
  if (t >= s.prox && quedan > PREVIO + CAE + 1500) { s.prox = t + Math.round(c.cada * [0, 0, 1.75, 1.25, 1][n] * (doble(s, t) ? 0.72 : 1) * (0.8 + next(s) * 0.4)); if (s.cosas.filter((q) => q.k !== LINTERNA).length < EN_EL_PISO) { const a = next(s); cae(s, a < 0.5 ? MONEDA : a < 0.85 ? CORONA : COFRE, t); } }
  if (!s.gigante && doble(s, t)) { s.gigante = true; suelta(s, GIGANTE, t + 900, 0, 0); }
  if (t >= s.proxNoro && quedan > 6000) { s.proxNoro = t + entre(s, c.noro); if (!s.cosas.some((q) => q.k === LINTERNA)) cae(s, LINTERNA, t); }
  const live = s.players.flatMap((p, i) => (vivo(p) ? [i] : []));
  if (c.rayo && t >= s.proxRayo && quedan > 3000 && live.length) { s.proxRayo = t + entre(s, c.rayo); const o = donde(s.players[live[Math.floor(next(s) * live.length)]], t, s.r); s.rayos.push({ id: s.sig++, x: corta(o.x), z: corta(o.z), a: t + PREVIO / 2, u: Math.ceil((t + PREVIO / 2 + AVISA) / PASO) * PASO }); }
  if (c.bicho && t >= s.proxBicho && quedan > 5000) { s.proxBicho = t + entre(s, c.bicho); const a = next(s) * Math.PI * 2, d = (next(s) - 0.5) * s.r * 0.9, L = s.r + 5, x = Math.cos(a), z = Math.sin(a); s.bichos.push({ id: s.sig++, k: Math.floor(next(s) * 3), x0: corta(-x * L - z * d), z0: corta(-z * L + x * d), x1: corta(x * L - z * d), z1: corta(z * L + x * d), a: t + PREVIO / 2, at: t + PREVIO / 2 + AVISA_BICHO, u: t + PREVIO / 2 + AVISA_BICHO + Math.round((L * 2 * 1000) / CORRE) }); }
}
/** Dónde va corriendo un animal (null = todavía no sale). */
export function corriendo(b, t) { if (t < b.at || t > b.u) return null; const u = (t - b.at) / (b.u - b.at); return { x: b.x0 + (b.x1 - b.x0) * u, z: b.z0 + (b.z1 - b.z0) * u }; }

// ---------- Golpes ----------
export const puedePegar = (p, t) => vivo(p) && t >= p.g + ENFRIA && !tirado(p, t);
/** A quién le daría: enfrente hasta donde llega, a los lados o atrás solo si está pegado. −1 = a nadie. */
export function alcance(s, seat, t) {
  const p = s.players[seat], o = donde(p, t, s.r), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q) || t < q.inm || tirado(q, t)) return; const a = donde(q, t, s.r), b = t - 130 >= q.t ? donde(q, t - 130, s.r) : a, at = lejos(a, o) < lejos(b, o) ? a : b, l = lejos(at, o), frente = l > 0.01 ? ((at.x - o.x) * h.x + (at.z - o.z) * h.z) / l : 1;
    if (l > (frente > 0.35 ? ALCANCE : ATRAS_PEGA)) return; const k = l - 0.5 * frente - (q.trae.length ? 0.4 : 0); if (k < best) { best = k; who = i; } // de dos, al que trae tesoro
  });
  return who;
}
/** Sale volando y suelta TODO lo que traiga donde estaba. */
function lanza(s, i, dx, dz, t, by) {
  const p = s.players[i], o = donde(p, t, s.r), n = s.players.length, x1 = o.x + dx * EMPUJE, z1 = o.z + dz * EMPUJE, l = Math.hypot(x1, z1), agua = l > s.r + 0.5 && s.players.every((_, j) => lejos(barco(n, j, s.r), { x: x1, z: z1 }) > 3.4), m = agua ? (s.r + 2.1) / l : Math.min(1, s.r / l), b = agua ? (s.r - 0.5) / l : m;
  tira(s, p, o.x + dx * 0.55, o.z + dz * 0.55, t, Math.atan2(dz, dx)); p.roba = null;
  p.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(x1 * m), z1: corta(z1 * m), a: t, u: t + (agua ? AGUA : MAREO), agua, by }; p.x = corta(x1 * b); p.z = corta(z1 * b); p.t = p.k.u; p.inm = p.k.u + INMUNE;
}
/** Lo que traía queda regado alrededor: mientras más era, más lejos llega y más manos alcanzan. */
function tira(s, p, x, z, t, a = 0) {
  p.trae.forEach((q, i) => { const w = a + i * 2.4, d = i ? 0.45 + 0.42 * Math.sqrt(i) : 0, x1 = x + Math.cos(w) * d, z1 = z + Math.sin(w) * d, m = Math.min(1, (s.r - 0.3) / Math.max(0.01, Math.hypot(x1, z1))); s.cosas.push({ id: q.id, k: q.k, m: q.m + 1, x: corta(x1 * m), z: corta(z1 * m), at: t + 420, cae: null }); }); p.trae = [];
}
function pega(s, i, t, q) {
  const p = s.players[i]; if (!puedePegar(p, t)) return; const who = alcance(s, i, t); clava(s, p, t); p.g = t; p.t = Math.max(p.t, t + AMAGO); p.w = { a: t, v: who };
  if (who < 0) return void di(s, { h: "aire", key: `g${i}.${q}`, i, t, x: p.x, z: p.z });
  const v = s.players[who], o = donde(v, t, s.r); let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz); if (l < 0.05) ({ x: dx, z: dz } = hacia(p.f)); else { dx /= l; dz /= l; }
  p.f = rumbo(dx, dz); p.gol += 1; const n = v.trae.length, vale = carga(v); lanza(s, who, dx, dz, t, i); di(s, { h: "pega", key: `g${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z), n, v: vale });
}

// ---------- La cuenta ----------
/** Se lo echa encima: lo pesado abajo y las monedas hasta arriba (así también queda en el barco, y es en ese orden que se roba). */
const mete = (p, q) => { let i = p.trae.length; while (i > 0 && p.trae[i - 1].k < q.k) i--; p.trae.splice(i, 0, q); };
const suma = (p) => p.pila.reduce((n, q) => n + q.v, 0);
/** Un paso: lo que se agarra, se deja, se roba, y lo que tumba o frena. */
function pasa(s, t) {
  trae(s, t); const n = s.players.length, listo = s.players.map((p) => vivo(p) && !tirado(p, t)), at = s.players.map((p, i) => (listo[i] ? donde(p, t, s.r) : null));
  for (let c = s.cosas.length - 1; c >= 0; c--) { // agarrar: el que esté más cerca
    const q = s.cosas[c]; if (q.at > t) continue; let who = -1, best = AGARRA + (q.k >= COFRE && q.k < LINTERNA ? 0.2 : 0);
    for (let i = 0; i < n; i++) { if (!listo[i]) continue; const l = lejos(at[i], q); if (l < best) { best = l; who = i; } }
    if (who < 0) continue; const p = s.players[who]; s.cosas.splice(c, 1); clava(s, p, t); s.jugado = true;
    if (q.k === LINTERNA) { let j = -1, d = Infinity; for (let i = 0; i < n; i++) if (i !== who && listo[i]) { const l = lejos(at[i], at[who]) + (lento(s.players[i], t) ? 99 : 0); if (l < d) { d = l; j = i; } } if (j >= 0) frena(s, j, t, who); di(s, { h: "noro", key: `n${q.id}`, i: who, j, t, x: q.x, z: q.z }); continue; }
    mete(p, { id: q.id, k: q.k, m: q.m }); di(s, { h: "agarra", key: `a${who}.${q.id}.${q.m}`, i: who, k: q.k, t, x: q.x, z: q.z });
  }
  for (let i = 0; i < n; i++) { // en un barco
    const p = s.players[i]; if (!listo[i]) { p.roba = null; continue; } let en = -1; for (let j = 0; j < n; j++) if (lejos(barco(n, j, s.r), at[i]) <= ZONA) en = j;
    if (en === i && p.trae.length) { const x = doble(s, t) ? 2 : 1, u = p.trae.at(-1), v = carga(p) * x, n = p.trae.length; clava(s, p, t); for (const q of p.trae) p.pila.push({ id: q.id, k: q.k, m: q.m, v: VALE[q.k] * x }); p.trae = []; p.score = suma(p); p.desde = t; p.dejo += n; di(s, { h: "deja", key: `d${i}.${u.id}.${u.m}`, i, n, v, t }); if (s.extras) { s.until = t; return; } continue; }
    const o = s.players[en]; if (en < 0 || en === i || s.extras || !vivo(o) || !o.pila.length || t < o.prot) { p.roba = null; continue; }
    if (p.roba?.j !== en) { p.roba = { j: en, de: t }; di(s, { h: "alarma", key: `l${i}.${en}.${Math.round(t / 1500)}`, i, j: en, t }); continue; } if (t - p.roba.de < NIVEL[s.level].roba) continue;
    const q = o.pila.pop(); o.score = suma(o); o.desde = t; clava(s, p, t); mete(p, { id: q.id, k: q.k, m: q.m + 1 }); p.roba.de = t; p.robo += 1; di(s, { h: "roba", key: `r${i}.${q.id}.${q.m}`, i, j: en, k: q.k, v: q.v, t });
  }
  for (const b of s.rayos) if (b.u === t) { for (let i = 0; i < n; i++) if (listo[i] && lejos(at[i], b) <= RAYO - 0.1) frena(s, i, t, -1); di(s, { h: "rayo", key: `y${b.id}`, i: -1, t, x: b.x, z: b.z }); }
  for (const b of s.bichos) { const q = corriendo(b, t); if (!q) continue; for (let i = 0; i < n; i++) { const p = s.players[i]; if (!vivo(p) || tirado(p, t) || t < p.inm) continue; const o = donde(p, t, s.r), l = lejos(o, q); if (l > BICHO) continue; const L = Math.hypot(b.x1 - b.x0, b.z1 - b.z0), hx = (b.x1 - b.x0) / L, hz = (b.z1 - b.z0) / L, lado = (o.x - q.x) * -hz + (o.z - q.z) * hx < 0 ? -1 : 1, dx = hx * 0.5 - hz * lado * 0.87, dz = hz * 0.5 + hx * lado * 0.87; lanza(s, i, dx, dz, t, -1); di(s, { h: "bicho", key: `b${b.id}.${i}`, i: -1, j: i, t, x: corta(o.x), z: corta(o.z) }); } }
  if (s.rayos.length) s.rayos = s.rayos.filter((b) => b.u > t); if (s.bichos.length) s.bichos = s.bichos.filter((b) => b.u > t); if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
  s.players.forEach((p, i) => { if (p.vuelve && !p.in && p.regresa && t >= p.regresa) { p.in = true; casa(s, i, t); p.prot = Math.max(p.prot, t + 1500); di(s, { h: "vuelve", key: `v${i}`, i, t }); } });
}
function frena(s, i, t, by) { const p = s.players[i]; clava(s, p, t); p.lento = t + NORO; p.norado = by; }
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (!vivo(p)) return; if (m.d !== p.d) { clava(s, p, m.t); p.d = m.d; } if (m.d >= 0) p.f = m.d; if (m.g) pega(s, m.i, m.t, m.q); }
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya < Math.min(hasta, s.until)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO, tope = Math.min(hasta, s.until), m = s.cola[0];
    if (m && m.t <= paso && m.t <= tope) { s.cola.shift(); s.ya = Math.max(s.ya, m.t === paso ? paso - 0.5 : m.t); if (m.t >= s.wait) hace(s, m); continue; } // a la misma hora, primero lo de la gente
    if (paso > tope) { s.ya = tope; break; } s.ya = paso; if (paso >= s.wait) pasa(s, paso);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }

/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], llega = p?.vuelve && !p.in && p.regresa ? Math.ceil(p.regresa / PASO) * PASO + 1 : 0; // la sala cuenta `GRACIA` atrás: quien ya regresó en su pantalla aquí todavía no, y sus primeros pasos sí valen
  if (!p || s.phase !== "play" || !(vivo(p) || (llega && now >= llega)) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, llega, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 200) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1 } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases ----------
export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "play") return s.until;
  return Math.min(s.foto, s.until + GRACIA); // a hora fija: si dependiera de `ya`, con todos corriendo se pospondría en cada paso y nadie recibiría el estado completo
}
function empieza(s, now) {
  const c = NIVEL[s.level]; s.phase = "play"; s.at = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.cosas = []; s.rayos = []; s.bichos = []; s.players.forEach((p, i) => { if (p.juega) casa(s, i, now); });
  if (s.extras) { s.until = now + EXTRA; suelta(s, CORONA, now - 500, 0, 0); return; }
  s.until = now + c.dura * 1000; s.prox = now + 2600; s.proxNoro = now + entre(s, c.noro * 0.8); s.proxRayo = now + entre(s, Math.max(8, c.rayo)); s.proxBicho = now + entre(s, Math.max(9, c.bicho));
  const n = s.players.length, giro = next(s); suelta(s, CORONA, now - 700, 0, 0); for (let i = 0; i < n; i++) { const b = barco(n, i, s.r), l = Math.hypot(b.x, b.z); suelta(s, MONEDA, now - 700, (b.x / l) * s.r * 0.36, (b.z / l) * s.r * 0.36); } if (giro > 0.5 && n > 2) s.prox -= 600; // lo primero cae igual de lejos de todos
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) { cuenta(s, s.until); s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; for (const p of s.players) { if (p.in && !tirado(p, now)) clava(s, p, s.ya); p.d = -1; p.roba = null; } } return; }
  const top = Math.max(...s.players.map((p) => p.score)), van = s.players.filter((p) => p.score === top);
  if (van.length > 1 && !s.extras && s.jugado) { s.extras = 1; s.espera = null; for (const p of s.players) { p.juega = p.in = van.includes(p); p.vuelve = false; p.regresa = 0; } s.phase = "empate"; s.at = now; s.until = now + EMPATE; s.cosas = []; s.players.forEach((_, i) => casa(s, i, now)); return; }
  for (const p of s.players) p.vuelve = false; s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; s.ya += d; for (const p of s.players) { p.t += d; p.inm += d; if (p.k) { p.k.a += d; p.k.u += d; } } return; }
  cuenta(s, pausedAt); const k = d + SIGUE; s.cola = [];
  s.players.forEach((p, i) => {
    clava(s, p, pausedAt); if (p.vuelve && !p.in) tira(s, p, p.x, p.z, pausedAt); p.d = -1; for (const q of ["t", "g", "inm", "lento", "prot", "desde"]) if (p[q]) p[q] += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.w) p.w.a += k; if (p.roba) p.roba.de += k;
    if (p.vuelve && !p.in && !p.regresa) { p.regresa = now + SIGUE + REGRESA; p.k = null; p.roba = null; casa(s, i, now); p.prot = p.regresa + 1500; } else if (p.regresa && !p.in) p.regresa += k;
  });
  for (const q of s.cosas) { q.at += k; if (q.cae) q.cae += k; } for (const q of [...s.rayos, ...s.bichos]) { q.a += k; if (q.at) q.at += k; q.u += k; } for (const b of s.rayos) b.u = Math.ceil(b.u / PASO) * PASO; for (const h of s.hechos) h.t += k;
  s.at += k; s.until += k; s.prox += k; s.proxNoro += k; s.proxRayo += k; s.proxBicho += k; s.ya = s.wait = now + SIGUE; s.foto = s.wait + LATIDO;
}
/** Los que se quedan siguen saqueando, aunque sea uno solo: los que volaron regresan en unos segundos. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, prox, proxNoro, proxRayo, proxBicho, gigante, sig, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Lugares: más tesoro en el barco, nada más; con el mismo, quien lo juntó primero. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.score, desde: p.desde })).sort((a, b) => b.score - a.score || a.desde - b.desde || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
