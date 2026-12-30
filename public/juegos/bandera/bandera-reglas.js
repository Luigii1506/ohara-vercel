// Reglas de «La bandera de Barbablanca» (dueño 2026-12-30), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Shine Thief (Mario Kart) y Oddball (Halo): una sola bandera y todos contra todos. De 2 a 8 en la plaza de Marineford, con la bahía congelada alrededor.
//   · Cada segundo que TÚ traes la bandera es 1 punto. Gana el primero que junte `meta` (15, 20 o 30). El marcador de la pantalla ES el resultado.
//   · Se camina y hay UN botón. Sin bandera = Golpear: mandas a volar a quien tengas enfrente y, si la traía, la suelta. Con la bandera = Banderazo: barre a TODOS los de enfrente, pero
//     te planta un momento y tarda más en volver a estar listo. Quien la trae corre un poco menos.
//   · La bandera suelta brinca cerca y es de quien la agarre primero. A quien se la tiraron no la puede agarrar luego luego (`NO_TOMA`): la siguiente es de otro.
//   · Quien la acaba de agarrar brilla un ratito (`CUIDA`): ahí nadie le puede pegar. Sin eso cambiaba de manos cada medio segundo.
//   · Nadie sale nunca. Por la orilla no te caes caminando; de un golpe sí: el agua helada te quita `AGUA` ms.
//   · Difícil y Extremo: Barbablanca hace temblar todo y se hunden placas de hielo de la orilla (avisan antes). El centro es de piedra y siempre aguanta.
//   · Si nadie llega a la meta en `maximo` (3 min con 20 segundos), gana quien lleve más; con lo mismo, se sigue hasta que uno se adelante.
//   · Sacrificio: los dos que vuelan regresan a los pocos segundos con sus puntos; si uno traía la bandera, ahí se queda tirada. Uno por partida.
//
// Nadie manda su posición ni si agarró la bandera: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = el botón, v: a quién le dio en su pantalla }. La sala lo forma en `cola` y espera
// `GRACIA` antes de contarlo, para que lo de todos llegue; `cuenta` es la MISMA en la sala y en cada teléfono. Cuándo y dónde va a temblar (`rng`, `prox`) nunca sale en `view`.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "bandera", MIN = 2, MAX = 8, REGRESAN = true;
export const RUMBOS = 32, VEL = 4.4, METAS = [15, 20, 30], META = 20;
/** Lo que mide una persona (del centro a la orilla) y de qué tan cerca se agarra la bandera. */
export const CUERPO = 0.42, AGARRA = 1.0;
/** El golpe: hasta dónde llega enfrente y atrás, qué es «enfrente», qué tan lejos manda, cuánto vuela, cuánto queda tirado, cuánto después nadie le puede pegar, cada cuánto se puede y cuánto te detiene. */
export const ALCANCE = 1.9, ATRAS_PEGA = 1.35, FRENTE = 0.1, EMPUJE = 2.5, VUELO = 360, MAREO = 620, INMUNE = 600, ENFRIA = 600, AMAGO = 110;
/** El banderazo: a todos los de enfrente hasta aquí, cuánto te planta y cada cuánto se puede. */
export const BANDERAZO = 2.35, PLANTA = 280, OTRA = 2200;
/** Para que se sienta justo (igual que en La foto): el golpe sigue vivo un ratito por si alguien se cruza; si en TU pantalla le diste, cuenta aunque aquí ya vaya un poco más lejos; si dos se
 *  pegan casi a la vez, vuelan los dos; y al pegar te acercas. */
export const ACTIVO = 170, TOLERA = 0.7, CHOQUE = 160, IMAN = 0.55;
/** Qué tanto mueves a quien está parado al caminar contra él (0–1) y lo más que se separan dos por paso. */
export const CEDE = 0.35, SEPARA = 0.4;
/** La bandera: qué tan lejos brinca al soltarse, cuánto tarda en poderse agarrar, cuánto no la puede agarrar quien la perdió y cuánto nadie le pega a quien la acaba de agarrar. */
export const BRINCA = 2, CAE = 620, NO_TOMA = 1500, CUIDA = 800;
/** En el agua · las placas: cuántas, qué parte del suelo es de piedra, cuánto avisan y cuánto duran hundidas. */
export const AGUA = 1900, PLACAS = 10, PIEDRA = 0.62, AVISA = 1700, HUNDIDA = 5200;
/** La entrada: Marineford con el nombre · Barbablanca en su barco · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2600, barba: 3600, muestra: 8000 }, INTRO = TOMAS.lugar + TOMAS.barba + TOMAS.muestra;
export const maximo = (s) => s.meta * 9000, EXTRA = 45_000, QUIETOS = 60_000, FIN = 3400, SIGUE = 2600, REGRESA = 3500;
/** Cada cuánto se cuenta (ms), cuánto espera la sala, hasta cuánto atrás acepta, cada cuánto manda todo el estado y cuánto antes se avisa el temblor. */
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 350, PREVIO = 450;
const BORRA = 1800;

/** r = la plaza con 2 y con 8 · carga = a qué parte de `VEL` corre quien trae la bandera · tiembla = cada cuánto (s; 0 = no) · rompe = cuántas placas por temblor. */
export const NIVEL = {
  1: { r: [6.6, 9.4], carga: 0.96, tiembla: 0, rompe: 0 },
  2: { r: [6.2, 8.8], carga: 0.92, tiembla: 0, rompe: 0 },
  3: { r: [6.0, 8.5], carga: 0.9, tiembla: 9, rompe: 2 },
  4: { r: [5.8, 8.2], carga: 0.87, tiembla: 5.5, rompe: 3 },
};

const TAU = Math.PI * 2, corta = (n) => Math.round(n * 1000) / 1000, sube = (t) => Math.ceil(t / PASO) * PASO;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Un número 0–1 que da lo mismo en la sala y en los teléfonos (para dónde brinca la bandera). */
const dado = (a, b) => { let t = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(b + 1, 0xc2b2ae35)) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Mientras más gente, más dura el brillo de quien la acaba de agarrar: con 8 encima, sin esto nadie juntaba ni un segundo. */
export const cuida = (s) => CUIDA + 100 * Math.max(0, s.players.length - 4);
export const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * TAU; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / TAU) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
export const tirado = (p, t) => Boolean(p.k && t < p.k.u);
export const lleva = (s, i) => s.ban.who === i;
export const tamano = (level, n) => { const [a, b] = NIVEL[level].r; return corta(a + ((b - a) * (Math.min(8, Math.max(2, n)) - 2)) / 6); };

// ---------- El suelo ----------
/** Las placas de la orilla: `n` = cuál (0–9). Empiezan donde acaba la piedra. */
export const placaDe = (x, z) => Math.floor((((Math.atan2(z, x) / TAU) % 1) + 1) % 1 * PLACAS) % PLACAS;
const centro = (s) => s.r * PIEDRA;
/** ¿Está hundida esa placa a esa hora? */
export const hundida = (s, n, t) => s.placas.some((b) => b.n === n && t >= b.u && t < b.v);
/** ¿Ahí hay agua? */
const hoyo = (s, x, z, t) => s.placas.length > 0 && Math.hypot(x, z) > centro(s) + 0.02 && hundida(s, placaDe(x, z), t);
/** Lo saca de las columnas y lo deja en el suelo: dentro de la plaza y nunca en un hoyo. Se recorre a la orilla MÁS CERCANA, así nadie brinca de lugar. */
function firme(s, x, z, t) {
  for (const h of s.postes) { const dx = x - h.x, dz = z - h.z, l = Math.hypot(dx, dz), m = h.r + CUERPO; if (l < m) { const k = l > 0.001 ? m / l : 0; x = k ? h.x + dx * k : h.x + m; z = k ? h.z + dz * k : h.z; } }
  const l = Math.hypot(x, z), m = s.r - 0.3; if (l > m) { x = (x * m) / l; z = (z * m) / l; }
  if (!hoyo(s, x, z, t)) return { x, z };
  const c = centro(s), q = Math.min(l, m), a = Math.atan2(z, x), n = placaDe(x, z), op = [{ x: Math.cos(a) * c, z: Math.sin(a) * c, d: q - c }];
  for (const lado of [0, 1]) { const b = ((n + lado) / PLACAS) * TAU, vecina = (n + (lado ? 1 : PLACAS - 1)) % PLACAS; if (hundida(s, vecina, t)) continue; let e = b - a; while (e > Math.PI) e -= TAU; while (e < -Math.PI) e += TAU; const w = b + (lado ? 0.004 : -0.004), u = q * Math.cos(e); op.push({ x: Math.cos(w) * u, z: Math.sin(w) * u, d: Math.abs(Math.sin(e)) * q }); }
  return op.sort((p, r) => p.d - r.d)[0];
}
/** Por dónde sale del agua: el suelo más cercano que siga ahí. */
function salida(s, x, z, t) { const l = Math.hypot(x, z) || 1, c = s.placas.some((b) => b.n === placaDe(x, z) && t < b.v) ? centro(s) - 0.5 : s.r - 0.7; const o = firme(s, (x / l) * c, (z / l) * c, t); return o; }

/** ¿Dónde está a esa hora? La misma cuenta para todos. Solo adelanta un poco desde lo último contado (`cuenta` lo va dejando al día cada `PASO`). */
export function donde(s, p, t) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  const de = Math.max(p.t, p.quieto); if (t <= de || p.d < 0 || s.phase !== "play") return { x: p.x, z: p.z };
  const v = VEL * (s.players[s.ban.who] === p ? NIVEL[s.level].carga : 1), m = (v * Math.min(t - de, 120)) / 1000, h = hacia(p.d); return firme(s, p.x + h.x * m, p.z + h.z * m, t);
}
/** Lo deja ahí a esa hora, para que lo que cambie cuente desde ese momento. */
function clava(s, p, t) { if (t <= p.t) return; const o = donde(s, p, t); p.x = o.x; p.z = o.z; p.t = t; }
/** Dónde está la bandera: en la mano de alguien, en el piso o brincando. `y` = qué tan alto va (0–1). */
export function ondea(s, t) {
  const b = s.ban; if (b.who >= 0) { const o = donde(s, s.players[b.who], t); return { x: o.x, z: o.z, y: 0 }; }
  const u = b.a >= b.at ? 1 : Math.min(1, Math.max(0, (t - b.a) / (b.at - b.a))); return { x: b.x0 + (b.x - b.x0) * u, z: b.z0 + (b.z - b.z0) * u, y: Math.sin(Math.PI * u) };
}

const nuevo = () => ({ in: true, out: null, vuelve: false, regresa: 0, score: 0, ms: 0, x: 0, z: 0, t: 0, d: -1, f: 24, k: null, g: 0, w: null, quieto: 0, inm: 0, no: 0, cuida: 0, q: 0, gol: 0, tomo: 0, bano: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, meta = METAS.includes(options?.meta) ? options.meta : META;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, meta, r: tamano(level, count), giro: 0, wait: 0, foto: 0, ya: now, toque: now, extra: false, gana: -1, jugado: false, postes: [], placas: [], cola: [], hechos: [], ban: null, sal: 0, rng: seed >>> 0, sig: 1, prox: 0, players: Array.from({ length: count }, nuevo) };
  s.giro = corta(next(s) * TAU); s.sal = Math.floor(next(s) * 2 ** 31); s.ban = planta(now, 0); columnas(s); s.players.forEach((_, i) => casa(s, i, now)); return s;
}
/** La bandera clavada en el centro. `m` = cuántas veces ha cambiado (para que cada cosa se vea una vez). */
const planta = (t, m, x0 = 0, z0 = 0, at = t) => ({ who: -1, x: 0, z: 0, x0, z0, a: t, at, m, de: -1 });
const angulo = (s, i) => s.giro + (i / s.players.length) * TAU;
/** Las columnas rotas van entre los lugares de salida: a nadie le estorba más que a otro llegar a la bandera. */
function columnas(s) {
  const n = s.players.length, k = n === 2 ? 4 : n >= 6 && n % 2 === 0 ? n / 2 : n; s.postes = [];
  for (let i = 0; i < k; i++) { const a = s.giro + ((i + 0.5) / k) * TAU + (k === n / 2 ? Math.PI / n : 0), l = s.r * 0.47; s.postes.push({ x: corta(Math.cos(a) * l), z: corta(Math.sin(a) * l), r: 0.5, v: i % 3 }); }
}
/** A su lugar de salida: todos igual de lejos de la bandera y viéndola. */
function casa(s, i, t) { const p = s.players[i], a = angulo(s, i), l = s.r * 0.8, o = firme(s, Math.cos(a) * l, Math.sin(a) * l, t); Object.assign(p, { x: corta(o.x), z: corta(o.z), t, d: -1, f: rumbo(-o.x, -o.z), k: null, w: null, g: 0, quieto: 0, no: 0, cuida: 0, inm: t + 900 }); }
const di = (s, h) => s.hechos.push(h);

// ---------- Los temblores ----------
/** Solo la sala sabe cuándo tiembla y qué se rompe: el teléfono no trae `rng` y se salta esto. */
function tiembla(s, t) {
  const c = NIVEL[s.level]; if (s.rng === undefined || !c.tiembla || t < s.prox) return; s.prox = t + Math.round(c.tiembla * 1000 * (0.75 + next(s) * 0.5));
  const libres = Array.from({ length: PLACAS }, (_, n) => n).filter((n) => !s.placas.some((b) => b.n === n)); if (libres.length <= PLACAS - 6) return; // siempre queda orilla
  for (let k = 0; k < c.rompe && libres.length; k++) { const n = libres.splice(Math.floor(next(s) * libres.length), 1)[0], a = sube(t + PREVIO), u = a + AVISA; s.placas.push({ id: s.sig++, n, a, u, v: u + HUNDIDA }); }
}

// ---------- La bandera ----------
/** Se suelta: brinca cerca, para donde diga el dado, y cae siempre en suelo firme. */
function suelta(s, i, t, o) {
  const p = s.players[i], m = s.ban.m + 1, a = dado(s.sal, m) * TAU, f = firme(s, o.x + Math.cos(a) * BRINCA, o.z + Math.sin(a) * BRINCA, sube(t + CAE)); p.no = t + NO_TOMA; p.cuida = 0; p.g = t;
  s.ban = { who: -1, x: corta(f.x), z: corta(f.z), x0: corta(o.x), z0: corta(o.z), a: t, at: sube(t + CAE), m, de: i };
}
/** Se la tragó el agua: Barbablanca la vuelve a aventar al centro. */
function alCentro(s, t, o) { const de = s.ban.who; if (de >= 0) { const p = s.players[de]; p.no = t + NO_TOMA; p.cuida = 0; p.g = t; } s.ban = { ...planta(t, s.ban.m + 1, corta(o.x), corta(o.z), sube(t + CAE * 1.6)), de }; di(s, { h: "centro", key: `c${s.ban.m}`, i: de, t, x: corta(o.x), z: corta(o.z) }); }

// ---------- Golpes ----------
/** Va saliendo volando: quien le pega casi a la vez que otro también le da. */
const saliendo = (p, t) => Boolean(p.k && !p.k.agua && t >= p.k.a && t - p.k.a <= CHOQUE);
/** Lo acaban de golpear hace nada: su golpe, que ya venía, también cuenta. */
const alaVez = (p, t) => saliendo(p, t) && p.g < p.k.a;
export const cadaCuanto = (s, i) => (lleva(s, i) ? OTRA : ENFRIA);
export const puedePegar = (s, i, t) => { const p = s.players[i]; return vivo(p) && t >= p.g + cadaCuanto(s, i) && !tirado(p, t) && t >= p.quieto; };
const desde = (s, p, t) => (saliendo(p, t) ? { x: p.k.x0, z: p.k.z0 } : donde(s, p, t));
/** Se le puede dar: ni tirado, ni recién parado, ni recién agarró la bandera. */
export const blandito = (p, t) => vivo(p) && t >= p.cuida && (saliendo(p, t) || (t >= p.inm && !tirado(p, t)));
/** A quién le daría: enfrente (medio círculo) hasta donde llega; atrás, si está cerca. De dos, a quien trae la bandera. `v` = a quién le dio en la pantalla de quien pegó: ese manda. −1 = a nadie. */
export function alcance(s, seat, t, v = -1) {
  const p = s.players[seat], o = desde(s, p, t), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !blandito(q, t)) return; const at = desde(s, q, t), l = lejos(at, o), frente = l > 0.01 ? ((at.x - o.x) * h.x + (at.z - o.z) * h.z) / l : 1;
    if (l > (frente > FRENTE ? ALCANCE : ATRAS_PEGA) + (i === v ? TOLERA : 0)) return; const k = l - 0.5 * frente - (lleva(s, i) ? 1 : 0) - (i === v ? 9 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
/** A quiénes barre el banderazo (`f` = hacia dónde lo dio: voltear a medio banderazo no lo hace dar la vuelta completa). */
function barrida(s, seat, t, v = -1, f = s.players[seat].f) { const p = s.players[seat], o = desde(s, p, t), h = hacia(f); return s.players.flatMap((q, i) => { if (i === seat || !blandito(q, t)) return []; const at = desde(s, q, t), l = lejos(at, o), frente = l > 0.01 ? ((at.x - o.x) * h.x + (at.z - o.z) * h.z) / l : 1; return l <= (frente > -0.05 ? BANDERAZO : ATRAS_PEGA) + (i === v ? TOLERA : 0) ? [i] : []; }); }
/** Lo mismo, si pega viendo hacia `d`: es lo que manda el teléfono (`v`). */
export const apunta = (s, seat, t, d) => { const p = s.players[seat], f = p.f; if (d >= 0) p.f = d; const who = lleva(s, seat) ? (barrida(s, seat, t)[0] ?? -1) : alcance(s, seat, t); p.f = f; return who; };
function pega(s, i, t, q, v) {
  const p = s.players[i], ban = lleva(s, i), cruza = !ban && alaVez(p, t); if (!vivo(p) || t < p.g + cadaCuanto(s, i) || (tirado(p, t) && !cruza)) return;
  if (ban) { clava(s, p, t); p.quieto = t + PLANTA; p.g = t; p.w = { a: t, q, v: -1, ban: true, f: p.f, dio: [] }; di(s, { h: "barre", key: `g${i}.${q}`, i, t, x: corta(p.x), z: corta(p.z) }); for (const j of barrida(s, i, t, v)) dale(s, i, j, t, q); return; }
  const who = alcance(s, i, t, v); if (cruza && who < 0) return; if (!cruza) { clava(s, p, t); p.quieto = Math.max(p.quieto, t + AMAGO); } p.g = t; p.w = { a: t, q, v: who }; di(s, { h: "aire", key: `g${i}.${q}`, i, t, x: corta(p.x), z: corta(p.z) }); if (who >= 0) dale(s, i, who, t, q);
}
/** El golpe le dio: sale volando (al agua, si estaba cerca de la orilla) y suelta la bandera. */
function dale(s, i, who, t, q) {
  const p = s.players[i], v = s.players[who], d = desde(s, p, t), entreDos = saliendo(v, t), o = desde(s, v, t), ban = Boolean(p.w?.ban), traia = lleva(s, who); let dx = o.x - d.x, dz = o.z - d.z; const l = Math.hypot(dx, dz); if (l < 0.05) ({ x: dx, z: dz } = hacia(p.f)); else { dx /= l; dz /= l; }
  p.gol += 1; if (ban) p.w.dio.push(who); else { p.f = rumbo(dx, dz); p.w.v = who; if (!tirado(p, t)) { clava(s, p, t); const k = Math.min(IMAN, Math.max(0, l - CUERPO * 2)), f = firme(s, p.x + dx * k, p.z + dz * k, t); p.x = f.x; p.z = f.z; } }
  if (traia) suelta(s, who, t, donde(s, v, t)); lanza(s, who, o, dx, dz, t, i, entreDos);
  di(s, { h: "pega", key: `h${i}.${q}.${who}`, i, j: who, t, x: corta(o.x), z: corta(o.z), ...(traia ? { b: 1 } : {}), ...(v.k.agua ? { a: 1 } : {}) });
}
function lanza(s, i, o, dx, dz, t, by, entreDos) {
  const v = s.players[i], m = EMPUJE * (entreDos ? 0.6 : 1), x = (entreDos ? v.k.x1 : o.x) + dx * m, z = (entreDos ? v.k.z1 : o.z) + dz * m, l = Math.hypot(x, z), a = entreDos ? v.k.a : t, fuera = l > s.r + 0.75, agua = fuera || hoyo(s, x, z, t + VUELO);
  if (agua) { const k = fuera ? (s.r + 1.5) / l : 1; v.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(x * k), z1: corta(z * k), a, u: a + AGUA, by, agua: true }; v.bano += 1; const f = salida(s, x, z, v.k.u); v.x = corta(f.x); v.z = corta(f.z); }
  else { const f = firme(s, x, z, t + VUELO); v.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(f.x), z1: corta(f.z), a, u: a + MAREO, by }; v.x = v.k.x1; v.z = v.k.z1; }
  v.t = v.k.u; v.inm = v.k.u + INMUNE;
}
/** Los golpes que siguen vivos: si alguien se cruza, le dan. */
function sigue(s, t) {
  s.players.forEach((p, i) => { const w = p.w; if (!w || t > w.a + ACTIVO || !vivo(p) || tirado(p, t)) return; if (w.ban) { if (lleva(s, i)) for (const j of barrida(s, i, t, -1, w.f)) if (!w.dio.includes(j)) dale(s, i, j, t, w.q); return; } if (w.v >= 0) return; const who = alcance(s, i, t); if (who >= 0) dale(s, i, who, t, w.q); });
}

// ---------- La cuenta ----------
/** Un paso: nadie se encima, lo que se hunde, la bandera y los puntos. */
function pasa(s, t) {
  tiembla(s, t); const n = s.players.length; for (const p of s.players) if (vivo(p) && !tirado(p, t)) clava(s, p, t);
  s.players.forEach((p, i) => { if (p.vuelve && !p.in && p.regresa && t >= p.regresa) { p.in = true; casa(s, i, t); di(s, { h: "vuelve", key: `v${i}`, i, t }); } });
  const listo = s.players.map((p) => vivo(p) && !tirado(p, t));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { // los cuerpos chocan
    if (!listo[i] || !listo[j]) continue; const a = s.players[i], b = s.players[j]; let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz); if (l >= CUERPO * 2 - 0.001) continue;
    if (l < 0.001) { const h = hacia((i * 7 + j * 3) % RUMBOS); dx = h.x; dz = h.z; } else { dx /= l; dz /= l; }
    const wa = a.d >= 0 ? 1 : CEDE, wb = b.d >= 0 ? 1 : CEDE, sep = Math.min(CUERPO * 2 - l, SEPARA), ka = (sep * wa) / (wa + wb), kb = sep - ka, f = firme(s, a.x - dx * ka, a.z - dz * ka, t), g = firme(s, b.x + dx * kb, b.z + dz * kb, t); a.x = f.x; a.z = f.z; b.x = g.x; b.z = g.z;
  }
  for (const b of s.placas) if (b.u === t) { // se hunde con todo y quien esté encima
    const aqui = (o) => Math.hypot(o.x, o.z) > centro(s) + 0.02 && placaDe(o.x, o.z) === b.n, o = ondea(s, t); if (s.ban.who < 0 && aqui(s.ban)) alCentro(s, t, o);
    s.players.forEach((p, i) => { if (!vivo(p) || p.k?.agua) return; const q = donde(s, { ...p, k: p.k }, t), w = p.k && t < p.k.u ? p.k : null, en = w ? { x: w.x1, z: w.z1 } : { x: p.x, z: p.z }; if (!aqui(en)) return; if (lleva(s, i)) alCentro(s, t, q); p.k = { x0: corta(q.x), z0: corta(q.z), x1: corta(en.x), z1: corta(en.z), a: t, u: t + AGUA, by: -1, agua: true, hoyo: true }; p.bano += 1; p.w = null; const f = salida(s, en.x, en.z, p.k.u); p.x = corta(f.x); p.z = corta(f.z); p.t = p.k.u; p.inm = p.k.u + INMUNE; di(s, { h: "hunde", key: `u${b.id}.${i}`, i, t, x: corta(en.x), z: corta(en.z) }); });
  }
  sigue(s, t);
  if (s.ban.who < 0 && t >= s.ban.at) { // agarrarla: quien esté más cerca
    let who = -1, best = AGARRA; for (let i = 0; i < n; i++) { const p = s.players[i]; if (!vivo(p) || tirado(p, t) || t < p.no) continue; const l = lejos(p, s.ban); if (l < best) { best = l; who = i; } }
    if (who >= 0) { const p = s.players[who], m = s.ban.m + 1; di(s, { h: "agarra", key: `a${m}`, i: who, t, x: s.ban.x, z: s.ban.z, de: s.ban.de }); s.ban = { ...s.ban, who, m }; p.cuida = t + cuida(s); p.g = t + 350 - OTRA; p.w = null; p.tomo += 1; s.jugado = true; }
  } else if (s.ban.who >= 0 && !tirado(s.players[s.ban.who], t)) {
    const i = s.ban.who, p = s.players[i], antes = p.score; p.ms += PASO; p.score = Math.floor(p.ms / 1000); if (p.score > antes) di(s, { h: "punto", key: `p${i}.${p.score}`, i, t, n: p.score });
    if (p.score >= s.meta || (s.extra && primeros(s).length === 1)) { s.gana = primeros(s).length === 1 ? s.players.indexOf(primeros(s)[0]) : i; s.until = t; return; }
  }
  if (t - s.toque > QUIETOS) s.until = t; if (s.placas.length) s.placas = s.placas.filter((b) => b.v > t); if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (!vivo(p)) return; s.toque = m.t; if (m.d !== p.d) { clava(s, p, m.t); p.d = m.d; } if (m.d >= 0) p.f = m.d; if (m.g) pega(s, m.i, m.t, m.q, m.v); }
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
  const p = s.players[seat], llega = p?.vuelve && !p.in && p.regresa ? sube(p.regresa) + 1 : 0; // la sala cuenta `GRACIA` atrás: quien ya regresó en su pantalla aquí todavía no, y sus primeros pasos sí valen
  if (!p || s.phase !== "play" || !(vivo(p) || (llega && now >= llega)) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, llega, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1, ...(Number.isInteger(data.v) && s.players[data.v] ? { v: data.v } : {}) } : {}) }); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → play → fin → over ----------
/** Quienes van en primer lugar. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.filter((p) => p.score === top); };
export function wakeAt(s) { if (s.over) return null; if (s.phase !== "play") return s.until; return Math.min(s.foto, s.until + GRACIA); } // a hora fija: con todos corriendo no se puede posponer
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.phase = "play"; s.at = s.ya = s.toque = now; s.wait = 0; s.foto = now + LATIDO; s.until = now + maximo(s); s.cola = []; s.hechos = []; s.placas = []; s.prox = now + 7000; s.ban = planta(now, 0); s.players.forEach((p, i) => { casa(s, i, now); p.inm = now; }); return; }
  if (s.phase === "play") {
    s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now < s.until + GRACIA) return; cuenta(s, s.until);
    if (s.gana < 0 && !s.extra && s.jugado && s.ya - s.toque < QUIETOS && primeros(s).length > 1) { s.extra = true; s.until += EXTRA; return; } // van iguales: se sigue hasta que uno se adelante
    if (s.gana < 0 && s.jugado) s.gana = s.players.indexOf(orden(s)[0].p); s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; for (const p of s.players) { if (vivo(p) && !tirado(p, s.ya)) clava(s, p, s.ya); p.d = -1; } return;
  }
  for (const p of s.players) { p.vuelve = false; p.in = true; } s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => {
    for (const p of s.players) { for (const q of ["t", "g", "quieto", "inm", "no", "cuida", "regresa"]) if (p[q]) p[q] += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.w) p.w.a += k; }
    for (const b of s.placas) for (const q of ["a", "u", "v"]) b[q] += k; for (const h of s.hechos) h.t += k; s.ban.a += k; s.ban.at += k; s.at += k; s.until += k; s.ya += k; s.toque += k; s.prox += k;
  };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = [];
  s.players.forEach((p, i) => { if (vivo(p)) clava(s, p, Math.min(pausedAt, s.until)); p.d = -1; if (p.vuelve && !p.in && !p.regresa && lleva(s, i)) suelta(s, i, s.ya, { x: p.x, z: p.z }); }); corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO;
  s.players.forEach((p, i) => { if (p.vuelve && !p.in && !p.regresa) { casa(s, i, s.ya); p.regresa = sube(s.wait + REGRESA); } });
}
/** Los que se quedan siguen jugando, aunque sea uno solo: los que volaron regresan en unos segundos. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, prox, sig, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Más segundos con la bandera, nada más; con los mismos, quien la aguantó un poquito más. */
const orden = (s) => s.players.map((p, seat) => ({ p, seat })).sort((a, b) => (b.seat === s.gana) - (a.seat === s.gana) || b.p.score - a.p.score || b.p.ms - a.p.ms || a.seat - b.seat);
export function places(s) { if (!s.over) return null; return orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.p.score })); }
