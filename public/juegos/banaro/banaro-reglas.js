// Reglas de «Barbanegra en Banaro» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// UNO contra los demás: Barbanegra se tragó el pueblo de Banaro y lo escupe cuesta abajo; de 1 a 8 suben hacia él. Barbanegra lo es TODA la partida: el lugar con el color más chico (`options.lugares`).
//   · Arrastra para apuntar y suelta. BARRIL: rápido y chico, se BRINCA. CASA: lenta y ancha, no se brinca: se rodea o te metes a un HOYO (ahí te pasa por encima).
//     En el hoyo el barril sí te da: por eso nadie se queda a vivir ahí. Rebotan en las orillas y siempre se ve por dónde van: gana quien se ANTICIPA, de los dos lados.
//   · Trae pueblo para `max` barriles (una casa cuesta `COSTO` 3). Al vaciarse vuelve a TRAGAR (`traga`): no puede tirar y jala a todos hacia arriba (`JALA`). Esa es la ventana para subir.
//   · Quien corre: palanca y UN botón, Brincar. Si te da, ruedas un tramo cuesta abajo (`TRAMO`) y sigues. Nadie queda fuera.
//   · Es una CARRERA (como «Kizaru dispara»): en cada ronda solo cuentan los primeros que cruzan (`cupo`: 3, o menos si corren pocos) y ganan 3, 2 y 1 puntos (`PREMIO`).
//   · A media ronda sube la OSCURIDAD por atrás (`borde`), hasta la mitad de la cuesta: a quien alcanza se lo traga y lo escupe en la orilla.
//   · Cada ronda trae menos hoyos y todo baja más rápido (`grado`).
//   · Barbanegra no puede ganar: gana quien junte más puntos. NUNCA hay empate en primer lugar: sigue un desempate solo entre esas personas y el PRIMERO que pase se lleva el punto; si nadie pasa, otro más fácil.
//     Los demás ven desde arriba (`ve`). De ahí para abajo, con los mismos puntos va primero quien llegó antes a ese número.
//
// Nadie manda su posición ni a quién le dio: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = brincar }; Barbanegra manda { q, a: [x, z], k } hacia dónde apunta y con qué
// (0 barril, 1 casa) y { q, t, f: [x, z], k } lo que soltó. La sala lo forma en `cola` y espera `GRACIA` antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono.
// Dónde va cada cosa es pura cuenta de la hora (`va`). El azar (`rng`) nunca sale en `view`. Contrato de un juego de mesa: ver cloudflare-juegos/README.md.
export const KEY = "banaro", MIN = 2, MAX = 9;
export const RUMBOS = 32, VEL = 3.4, CUERPO = 0.34, DURA = 60;
/** El brinco: cuánto dura, qué tan alto y cuánto después de caer se puede otra vez. */
export const BRINCO = 620, ALTO = 1.3, OTRA = 130;
export const BARRIL = 0, CASA = 1;
/** De cada cosa (barril, casa): media medida a lo ancho y a lo largo · cuánto pueblo cuesta · lo menos que pasa antes de la siguiente · qué tanto te baja, rodando cuánto. */
export const ANCHO = [0.6, 1.7], FONDO = [0.5, 1.15], COSTO = [1, 3], ENTRE = [260, 700], TRAMO = [7, 10], RUEDA = [950, 1250];
/** De qué altura para arriba el barril ya no te toca · cuánto te quedas viendo estrellas y cuánto después no te pueden dar. */
export const LIBRA = 0.5, MAREO = 300, INMUNE = 900;
/** Qué tanto perdona la orilla de cada cosa: de lo ancho de tu cuerpo, cuánto cuenta. */
const ROCE = [0.22, 0.14];
/** Los hoyos: su medida y desde dónde ya estás adentro. */
export const HOYO = 0.92, ADENTRO = 0.74;
/** Mientras traga, qué tanto te ayuda a subir (metros por segundo). */
export const JALA = 1.1;
/** A quien se traga la oscuridad: cuándo sale y cuánto parpadea sin que le puedan dar. */
export const REGRESA = 2300, PARPADEA = 800;
/** Entre rondas: cuánto se ve quién pasó (la última, menos) · y cuánto después de acomodarse salen otra vez. */
export const DESCANSO = 3800, ULTIMA = 2600, SALEN = 1700;
/** Lo más que dura un desempate (segundos). */
export const CORTO = 40;
/** Lo que se puede escoger (`options`; los mismos valores en BANARO_OPTIONS de lib/chests/rules.ts): rondas · cuánto pueblo trae antes de volver a tragar · segundos por ronda. */
export const ESCOGE = { rondas: [1, 2, 3, 5], balas: [10, 15, 20], dura: [40, 60, 90] };
export const PUEBLO = 15;
/** Lo que gana el 1.º, el 2.º y el 3.º de cada ronda. */
export const PREMIO = [3, 2, 1];
/** La oscuridad de atrás: a qué parte de la ronda empieza a subir (en un desempate, antes) · cuánto antes del final se para. */
export const SUBE = 0.35, PRONTO = 0.2, LLENA = 3000;
/** La entrada: Banaro con el nombre · Barbanegra se traga el pueblo · una jugada de muestra. */
export const TOMAS = { lugar: 2800, barba: 4600, muestra: 7800 }, INTRO = TOMAS.lugar + TOMAS.barba + TOMAS.muestra;
export const FIN = 5200, NUNCA = 1e14, PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 350, SIGUE = 2600;
const BORRA = 1900;
/** Cómo rueda: le van tocando en orden, así todos los teléfonos ven lo mismo desde el primer instante. Con el barril y con la casa. */
export const MODOS = [["bola", "barril", "trompo"], ["papel", "trompo", "bola"]];

/** vel = metros por segundo del barril y de la casa · sale = ms de que suelta a que arranca · traga = ms · hoyos = con 4 personas, en la primera ronda. */
export const NIVEL = {
  1: { vel: [8, 4.4], sale: 480, traga: 3300, hoyos: 11 },
  2: { vel: [9.4, 5.2], sale: 420, traga: 2800, hoyos: 10 },
  3: { vel: [10.6, 5.8], sale: 370, traga: 2450, hoyos: 9 },
  4: { vel: [11.8, 6.4], sale: 330, traga: 2150, hoyos: 8 },
};
/** Con poca gente tarda más en tragar y con mucha, menos. */
export const RITMO = [1.45, 1.15, 1, 1, 0.95, 0.9, 0.86, 0.82];
/** Qué tan difícil va: 0 en la primera ronda, uno más en cada una (máx. 3). Un desempate, como la última; si nadie lo gana, el siguiente se afloja cada vez más. */
export const grado = (s) => (s.duelo ? Math.max(-5, Math.min(3, s.rondas - 1) - s.fallas * 2) : Math.min(3, s.ronda - 1));
export const rapidez = (s, k) => corta(NIVEL[s.level].vel[k] * (1 + 0.045 * grado(s)));
export const sale = (s) => NIVEL[s.level].sale;
export const traga = (s) => Math.round(NIVEL[s.level].traga * RITMO[Math.max(0, Math.min(7, s.players.length - 2))]);
/** La mitad de la cuesta: a lo ancho (crece con la gente) y a lo largo. */
export const campo = (n) => ({ a: corta(5 + 0.22 * Math.max(0, n - 2)), b: 21 });
/** Dónde está la boca de la oscuridad, por donde sale todo · lo más de lado que se puede tirar (de lo que avanza, cuánto es hacia abajo). */
export const BOCA = 2.5, LADO = 0.5;
export const boca = (s) => ({ x: 0, z: -s.b - BOCA });
/** Las filas donde puede haber hoyos (a qué parte de la mitad del campo), de la salida a la línea. */
const FILAS = [0.66, 0.44, 0.22, 0, -0.22, -0.44, -0.66];

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function corta(n) { return Math.round(n * 1000) / 1000; }
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), sube = (t) => Math.ceil(t / PASO) * PASO, tope = (v, m) => Math.max(-m, Math.min(m, v));
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la salida (la cámara), 24 = hacia Barbanegra. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
/** Rodando · tragado por la oscuridad · ya pasó o ve desde arriba · no está en la cuesta · no puede moverse. */
export const rodando = (p, t) => Boolean(p.k && t < p.k.u), tragado = (p, t) => Boolean(p.v && t < p.v.u), acabo = (p) => Boolean(p.paso || p.muere || p.ve);
export const ausente = (p, t) => p.jefe || acabo(p) || tragado(p, t), atado = (p, t) => ausente(p, t) || rodando(p, t) || t < p.quieto;
/** Qué tan alto va en su brinco. */
export const altura = (p, t) => { if (!p.s || t >= p.s.u || t <= p.s.a) return 0; const u = (t - p.s.a) / BRINCO; return 4 * u * (1 - u) * ALTO; };
/** Cuánto dura esta ronda, en ms: un desempate es corto. */
export const largo = (s) => (s.duelo ? Math.min(CORTO, s.dura) : s.dura) * 1000;
/** Cuándo empieza a subir la oscuridad en esta ronda (0 = en la práctica no sube) · hasta dónde llega · dónde va a esa hora (de ahí para atrás). En un desempate llega más cerca de la línea, y más cada vez que nadie pasa. */
export const subeDesde = (s) => (s.hasta ? s.sale + largo(s) * (s.duelo ? PRONTO : SUBE) : 0);
export const hastaDonde = (s) => (s.duelo ? -s.b * Math.min(0.75, 0.3 + 0.15 * s.fallas) : 0);
export function borde(s, t) { const a = subeDesde(s); if (!a) return s.b; const h = s.quieta || t, u = Math.min(1, Math.max(0, (h - a) / (s.hasta - LLENA - a))); return s.b + (hastaDonde(s) - s.b) * u; }
const vado = (s, t) => { const z = borde(s, t); return corta(z - (z < s.b ? 1.4 : 0.75)); };
/** ¿En cuál hoyo está ese punto? */
export const hoyo = (s, x, z) => s.hoyos.find((h) => lejos(h, { x, z }) < ADENTRO) ?? null;
/** ¿Está metido en un hoyo (y no brincando)? La casa le pasa por encima. */
export const metido = (s, p, o, t) => altura(p, t) < LIBRA && Boolean(hoyo(s, o.x, o.z));

// ---------- Lo que baja ----------
/** Hacia dónde sale si apunta ahí: siempre cuesta abajo. */
export function tiro(s, x, z) { const b = boca(s); let dx = x - b.x, dz = z - b.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (dz < LADO) { dz = LADO; dx = Math.sign(dx || 1) * Math.sqrt(1 - LADO * LADO); } return { dx: corta(dx), dz: corta(dz) }; }
/** Dónde va esa cosa a esa hora: derecho, y rebota en las orillas. Pura cuenta: igual en la sala y en todos los teléfonos. */
export function va(s, c, t) {
  const b = boca(s), dt = Math.max(0, t - c.at) / 1000, m = s.a - ANCHO[c.k], w = m * 2, q = b.x + c.dx * c.v * dt + m, r = ((q % (w * 2)) + w * 2) % (w * 2);
  return { x: (r > w ? w * 2 - r : r) - m, z: b.z + c.dz * c.v * dt, dx: r > w ? -c.dx : c.dx };
}
/** El camino que va a hacer si suelta ahora (para dibujar la mira): puntos cada tantos metros. */
export function camino(s, x, z, k, cada = 1) { const d = tiro(s, x, z), c = { k, ...d, v: 1, at: 0 }, l = []; for (let q = cada; q < 60; q += cada) { const o = va(s, c, q * 1000); if (o.z > s.b) break; l.push(o); } return l; }
/** ¿Se estrella contra una casa que va adelante, y cuándo? (0 = no). Solo los barriles: son más rápidos. */
function choca(s, c) {
  if (c.k === CASA) return 0; const casas = s.cosas.filter((o) => o.k === CASA); if (!casas.length) return 0;
  for (let t = sube(c.at + 1); t < c.at + 9000; t += PASO) { const o = va(s, c, t); if (o.z > s.b + 2) return 0; for (const h of casas) { const q = va(s, h, t); if (Math.abs(q.x - o.x) < ANCHO[CASA] + ANCHO[BARRIL] * 0.7 && Math.abs(q.z - o.z) < FONDO[CASA] + FONDO[BARRIL]) return t; } } return 0;
}

/** Lo deja dentro de la cuesta. */
const dentro = (s, x, z) => ({ x: tope(x, s.a - 0.3), z: Math.max(-s.b - 0.4, Math.min(s.b - 0.35, z)) });
/** A qué velocidad va desde `p.t` (nada cambia a medio paso). */
function lleva(s, p) { if (p.d < 0 || atado(p, p.t)) return { x: 0, z: 0 }; const h = hacia(p.d); return { x: h.x * VEL, z: h.z * VEL - (s.rec && p.t < s.rec ? JALA : 0) }; }
/** ¿Dónde está a esa hora? La misma cuenta para todos. Solo adelanta un poco desde lo último contado (`cuenta` lo va dejando al día cada `PASO`). */
export function donde(s, p, t) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / RUEDA[p.k.c])), f = u * (2 - u); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * f, z: p.k.z0 + (p.k.z1 - p.k.z0) * f }; }
  if (t <= p.t || s.phase !== "play" || ausente(p, t)) return { x: p.x, z: p.z }; const v = lleva(s, p), m = Math.min(t - p.t, 120) / 1000; return dentro(s, p.x + v.x * m, p.z + v.z * m);
}
function clava(s, p, t) { if (t <= p.t) return; const o = donde(s, p, t); p.x = o.x; p.z = o.z; p.t = t; }

const nuevo = () => ({ jefe: false, lis: 0, quieto: 0, in: true, out: null, score: 0, x: 0, z: 0, t: 0, d: -1, f: 24, s: null, k: null, v: null, paso: 0, lug: 0, muere: 0, ve: false, inm: 0, ult: 0, cerca: 0, veces: 0, q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, col = options?.lugares, n = Math.max(1, count - 1), de = (k, d) => (ESCOGE[k].includes(options?.[k]) ? options[k] : d), max = de("balas", PUEBLO);
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, ...campo(n), jefe: 0, gana: null, ronda: 1, rondas: de("rondas", 3), max, dura: de("dura", DURA), wait: 0, foto: 0, ya: now, jugado: false, hoyos: [], cosas: [], balas: max, rec: 0, sale: now + INTRO, hasta: 0, corte: 0, quieta: 0, movio: false, duelo: false, fallas: 0, mapa: 0, mira: { x: 0, z: 0, k: 0 }, cola: [], hechos: [], rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  const color = Array.isArray(col) && col.length === count ? col : s.players.map((_, i) => i); s.jefe = color.indexOf(Math.min(...color)); if (s.players[s.jefe]) s.players[s.jefe].jefe = true;
  const l = s.players.flatMap((p, i) => (p.jefe ? [] : [i])); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } l.forEach((i, k) => { const p = s.players[i]; p.x = corta(puesto(s, k, l.length)); p.z = corta(s.b - 0.75); p.t = now; p.cerca = p.z; });
  s.mapa = Math.floor(next(s) * 2 ** 31); siembra(s); return s;
}
/** Dónde arranca cada quien en la salida · dónde festeja quien ya pasó: atrás de la boca, a los lados de Barbanegra (ahí no baja nada). */
const puesto = (s, k, n) => (n < 2 ? 0 : -s.a + 0.75 + ((s.a * 2 - 1.5) * k) / (n - 1));
export const mirador = (s) => Array.from({ length: 8 }, (_, k) => ({ x: corta((k % 2 ? -1 : 1) * (2.6 + 0.92 * Math.floor(k / 2))), z: corta(-s.b - 3.3) }));
const libre = (s, x0) => mirador(s).filter((l) => !s.players.some((q) => (q.paso || q.ve) && lejos(q, l) < 0.3)).reduce((m, l) => (!m || Math.abs(l.x - x0) < Math.abs(m.x - x0) ? l : m), null) ?? { x: 0, z: -s.b - 4 };
const di = (s, h) => s.hechos.push(h);
/** Los hoyos de esta ronda: otros cada vez y menos conforme avanza. Salen de `mapa` (no de `rng`): así cada teléfono los pone igual que la sala. */
function siembra(s) {
  const de = { rng: (s.mapa + s.ronda * 7919) >>> 0 }, n = s.players.length - 1, total = Math.max(3, Math.round(NIVEL[s.level].hoyos + 0.4 * (n - 4)) - grado(s)), w = s.a - HOYO - 0.35, filas = FILAS.map((f, i) => ({ f, o: next(de), i })), cuantos = FILAS.map(() => 0); s.hoyos = [];
  filas.sort((a, b) => a.o - b.o); for (let k = 0; k < total; k++) cuantos[filas[k % filas.length].i] += 1; let id = s.ronda * 100;
  cuantos.forEach((c, f) => { for (let k = 0; k < Math.min(c, 3); k++) { const va = (w * 2) / c; let mejor = null, best = -1; for (let j = 0; j < 4; j++) { const q = { x: corta(-w + k * va + next(de) * va), z: corta(FILAS[f] * s.b + (next(de) * 2 - 1) * 1.1) }, cerca = s.hoyos.reduce((m, h) => Math.min(m, lejos(h, q)), 9); if (cerca > best) { best = cerca; mejor = q; } } if (best < HOYO * 2 + 0.3) continue; id += 1; s.hoyos.push({ id, ...mejor }); } });
}

// ---------- Lo que hace cada botón ----------
export const puede = (s, p, t) => s.phase === "play" && !p.jefe && !atado(p, t) && !(p.s && t < p.s.u + OTRA);
/** ¿Puede soltar algo ahorita? · Con qué: si ya no le alcanza para una casa, es un barril. */
export const dispone = (s, t) => s.phase === "play" && s.balas > 0 && t >= (s.players[s.jefe]?.lis ?? 0) && t >= s.sale && !s.corte && !(s.rec && t < s.rec);
export const cual = (s, k) => (k === CASA && s.balas >= COSTO[CASA] ? CASA : BARRIL);
function brinca(s, i, t, q) { const p = s.players[i]; clava(s, p, t); p.s = { a: t, u: t + BRINCO, n: q }; di(s, { h: "brinca", key: `s${i}.${q}`, i, t }); }
function suelta(s, i, f, k0, t, q) {
  if (!dispone(s, t)) return; const k = cual(s, k0), p = s.players[i], c = { id: `${i}.${q}`, k, ...tiro(s, f[0], f[1]), v: rapidez(s, k), a: t, at: sube(t + sale(s)), fin: 0 }; c.fin = choca(s, c); s.balas -= COSTO[k]; p.lis = t + ENTRE[k]; s.cosas.push(c); s.mira = { x: f[0], z: f[1], k: k0 }; di(s, { h: "suelta", key: `f${i}.${q}`, i, t, k });
  if (s.balas <= 0) { s.rec = sube(t + traga(s)); di(s, { h: "traga", key: `t${s.rec}`, t }); }
}

// ---------- La cuenta ----------
/** Le dio: rueda un tramo cuesta abajo y luego sigue. */
function golpea(s, i, c, t) {
  const p = s.players[i], o = donde(s, p, t), q = va(s, c, t), lado = Math.sign(o.x - q.x) || 1, u = sube(t + RUEDA[c.k] + MAREO), f = dentro(s, o.x + lado * (0.5 + 0.5 * c.k), Math.min(borde(s, u) - 1.2, o.z + TRAMO[c.k]));
  p.s = null; p.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(f.x), z1: corta(Math.max(f.z, o.z)), a: t, u, c: c.k, m: MODOS[c.k][(p.veces + i) % 3], id: c.id }; p.x = p.k.x1; p.z = p.k.z1; p.t = u; p.inm = u + INMUNE; p.veces += 1; s.players[s.jefe].score += 1; di(s, { h: "pega", key: `e${i}.${c.id}`, i, t, k: c.k, x: p.k.x0, z: p.k.z0 }); s.foto = Math.min(s.foto, t);
}
/** Se lo traga la oscuridad y lo escupe en la orilla. `fin` = se acabó la ronda: ya no regresa. */
function vete(s, i, t, fin = false) { const p = s.players[i], o = donde(s, p, t), u = sube(t + REGRESA); p.k = null; p.s = null; p.d = -1; p.v = { a: t, u, x0: corta(o.x), z0: corta(o.z) }; p.x = corta(tope(o.x, s.a - 0.7)); p.z = vado(s, u); p.t = u; p.f = 24; p.inm = u + PARPADEA; if (fin) p.muere = t; }
/** Cuántos corren en esta ronda · cuántos lugares cuentan: 3, y siempre alguien se queda fuera; en un desempate, uno solo · cuántos ya llegaron. */
export const corren = (s) => s.players.filter((p) => !p.jefe && !p.ve).length;
export const cupo = (s) => (s.duelo ? 1 : Math.max(1, Math.min(PREMIO.length, corren(s) - 1)));
export const llegaron = (s) => s.players.filter((p) => p.paso).length;
/** Cruzó la línea: sus puntos según en qué lugar llegó, y se va a festejar arriba. */
function llega(s, i, t) {
  const p = s.players[i], x0 = p.x, l = libre(s, x0), k = llegaron(s), n = s.duelo ? 1 : (PREMIO[k] ?? 0);
  p.score += n; if (n) p.ult = t - Math.min(PASO, Math.max(0, ((-s.b - p.z) / VEL) * 1000)); p.paso = t; p.lug = k + 1; p.s = null; p.k = null; p.d = -1; p.f = 8; p.cerca = -s.b; p.x = l.x; p.z = l.z; p.t = t; di(s, { h: "pasa", key: `p${s.ronda}.${i}`, i, t, x: corta(x0), k: k + 1, n }); s.foto = Math.min(s.foto, t);
}
/** Quiénes van empatados en primer lugar (uno solo = ya hay quien gane). */
export function empatados(s) { const top = Math.max(...s.players.map((p) => (p.jefe ? -1 : p.score))); return s.players.flatMap((p, i) => (!p.jefe && p.score === top ? [i] : [])); }
/** ¿Hay otra ronda? Las que faltan y luego los desempates. Si nadie se movió en toda la ronda, ya no hay quien juegue. */
export const sigue = (s) => s.movio && (s.ronda < s.rondas || empatados(s).length > 1);
/** Se acabó la ronda. Por tiempo, la oscuridad se traga a los que seguían en la cuesta; si se llenaron los lugares (`listo`), se quedan parados donde iban. */
function cierra(s, t, listo = false) {
  di(s, { h: "corta", key: `c${s.ronda}`, t, l: s.cosas.map((c) => ({ id: c.id, k: c.k })) }); s.cosas = []; s.rec = 0; s.corte = sube(t + (sigue(s) ? DESCANSO : ULTIMA)); s.quieta = t; s.foto = Math.min(s.foto, t); const m = [];
  s.players.forEach((p, i) => { if (p.jefe || acabo(p)) return; if (listo) { if (!tragado(p, t) && !rodando(p, t)) { clava(s, p, t); p.d = -1; } p.quieto = s.corte + 9000; return; } if (tragado(p, t)) p.muere = t; else vete(s, i, t, true); m.push(i); }); if (m.length) di(s, { h: "todos", key: `d${s.ronda}`, t, m });
}
/** La siguiente (después de la última, un desempate): los que juegan en la salida, Barbanegra con todo su pueblo y otros hoyos. */
function otra(s, t) {
  const juegan = s.ronda < s.rondas ? s.players.flatMap((p, i) => (p.jefe ? [] : [i])) : empatados(s); if (s.duelo) s.fallas += 1; s.duelo = s.ronda >= s.rondas; s.corte = s.quieta = 0; s.ronda += 1; s.sale = sube(t + SALEN); s.hasta = s.sale + largo(s); s.balas = s.max; s.rec = 0; s.players[s.jefe].lis = 0; s.movio = false; siembra(s); const n = juegan.length; let k = 0;
  for (const p of s.players) Object.assign(p, { paso: 0, lug: 0, muere: 0, ve: false });
  s.players.forEach((p, i) => { if (p.jefe) return; const va = juegan.includes(i), l = va ? { x: puesto(s, (k++ + s.ronda * 2) % n, n), z: s.b - 0.75 } : libre(s, p.x); Object.assign(p, { ve: !va, x: corta(l.x), z: corta(l.z), k: null, v: null, s: null, d: -1, f: va ? 24 : 8, t: s.sale, quieto: s.sale, inm: s.sale + PARPADEA }); }); di(s, { h: "ronda", key: `r${s.ronda}`, t }); s.foto = Math.min(s.foto, t);
}
function pasa(s, t) {
  if (s.rec && t >= s.rec) { s.balas = s.max; s.rec = 0; di(s, { h: "listo", key: `l${t}`, t }); }
  s.players.forEach((p) => { if (p.jefe) return; clava(s, p, t); if (p.k && t >= p.k.u) p.k = null; if (p.s && t >= p.s.u + OTRA) p.s = null; if (p.v && t >= p.v.u) p.v = null; if (p.d >= 0 && !atado(p, t)) p.f = p.d; });
  if (s.corte) { if (t >= s.corte) { if (sigue(s)) otra(s, t); else s.until = t; } return; } if (t < s.sale) return;
  const orilla = borde(s, t);
  if (s.cosas.length) {
    s.cosas = s.cosas.filter((c) => { if (c.fin && t >= c.fin) { const o = va(s, c, c.fin); di(s, { h: "rompe", key: `b${c.id}`, id: c.id, t, x: corta(o.x), z: corta(o.z) }); return false; } return va(s, c, t).z < orilla + FONDO[c.k] + 0.5; });
    for (const c of s.cosas) { if (t < c.at) continue; const o = va(s, c, t); s.players.forEach((p, i) => { if (ausente(p, t) || rodando(p, t) || t < p.inm) return; const y = p; if (Math.abs(y.x - o.x) > ANCHO[c.k] + ROCE[c.k] || Math.abs(y.z - o.z) > FONDO[c.k] + ROCE[c.k]) return; if (c.k === BARRIL ? altura(p, t) >= LIBRA : metido(s, p, y, t)) return; golpea(s, i, c, t); }); }
  }
  if (orilla < s.b) { const m = s.players.flatMap((p, i) => (ausente(p, t) || rodando(p, t) || t < p.inm || p.z <= orilla ? [] : [i])); if (m.length) { for (const i of m) vete(s, i, t); di(s, { h: "hunde", key: `m${t}`, t, m }); s.foto = Math.min(s.foto, t); } }
  const pasan = []; s.players.forEach((p, i) => { if (atado(p, t)) return; if (p.z < p.cerca) p.cerca = corta(p.z); if (p.z <= -s.b) pasan.push(i); });
  for (const i of pasan.sort((i, j) => s.players[i].z - s.players[j].z)) { llega(s, i, t); if (s.hasta && llegaron(s) >= cupo(s)) return cierra(s, t, true); } // se llenaron los lugares
  if (s.hasta && (t >= s.hasta || s.players.every((p) => p.jefe || acabo(p)))) cierra(s, t); // `hasta` 0 = la práctica: nunca se acaba
}
/** Lo que ya pasó hace rato se olvida. */
function limpia(s, t) { if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA); }
/** Lo de una persona, a su hora. */
function hace(s, m) {
  const p = s.players[m.i]; if (p.jefe) { if (m.f) suelta(s, m.i, m.f, m.k, m.t, m.q); return; }
  if (m.d >= 0 && !acabo(p)) s.movio = true; if (m.d !== p.d) { if (!atado(p, m.t)) clava(s, p, m.t); p.d = m.d; } if (m.d >= 0 && !atado(p, m.t)) p.f = m.d; if (m.g && puede(s, p, m.t)) brinca(s, m.i, m.t, m.q);
}
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya < Math.min(hasta, s.until)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO, fin = Math.min(hasta, s.until), m = s.cola[0];
    if (m && m.t <= paso && m.t <= fin) { s.cola.shift(); s.ya = Math.max(s.ya, m.t === paso ? paso - 0.5 : m.t); if (m.t >= s.wait) hace(s, m); continue; } // a la misma hora, primero lo de la gente
    if (paso > fin) { s.ya = fin; break; } s.ya = paso; if (paso >= s.wait) { pasa(s, paso); limpia(s, paso); }
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }

// ---------- Lo que manda cada teléfono ----------
const punto = (s, l) => (Array.isArray(l) && Number.isFinite(l[0]) && Number.isFinite(l[1]) ? [corta(tope(l[0], s.a + 0.6)), corta(tope(l[1], s.b + 0.6))] : null);
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || now < s.wait - 400 || now >= s.until + GRACIA || !Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000) return false;
  if (p.jefe && data.a) { const a = punto(s, data.a); if (!a) return false; p.q = data.q; s.mira = { x: a[0], z: a[1], k: data.k === 1 ? 1 : 0 }; return true; }
  const f = p.jefe ? punto(s, data.f) : null; if (p.jefe ? !f : !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (s.phase !== "play") return false; const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, ...(f ? { f, k: data.k === 1 ? 1 : 0 } : { d: data.d, ...(data.g === 1 ? { g: 1 } : {}) }) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. `l` = hacia dónde apunta Barbanegra y con qué. */
export function ligero(s, seat, data) { if (data?.a) return { l: [s.mira.x, s.mira.z, s.mira.k] }; const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; }

// ---------- Las fases: intro → play → fin → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.foto, s.until + GRACIA) : s.until; }
function empieza(s, now) { s.phase = "play"; s.at = s.sale = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.until = NUNCA; s.hasta = now + s.dura * 1000; for (const p of s.players) p.t = now; }
function acaba(s, now) { for (const p of s.players) { p.d = -1; p.s = null; } s.gana = mejores(s)[0] ?? s.jefe; s.cosas = []; s.cola = []; s.phase = "fin"; s.at = now; s.until = now + FIN; }
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) { cuenta(s, s.until); acaba(s, now); } return; } s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => {
    for (const p of s.players) { for (const q of ["t", "lis", "inm", "ult", "quieto", "paso", "muere"]) if (p[q]) p[q] += k; for (const o of [p.k, p.v, p.s]) if (o) for (const q of ["a", "u"]) o[q] += k; } for (const c of s.cosas) { c.a += k; c.at += k; if (c.fin) c.fin += k; }
    for (const h of s.hechos) h.t += k; for (const q of ["rec", "sale", "hasta", "corte", "quieta"]) if (s[q]) s[q] += k; s.at += k; s.until += k; s.ya += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = []; for (const p of s.players) { if (!atado(p, s.ya)) clava(s, p, Math.min(pausedAt, s.until)); p.d = -1; } corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO;
}

/** Sin el azar. */
export const view = ({ rng, ...s }) => s;
/** Quién va mejor: más puntos; con los mismos (el primer lugar ya se desempató), quien llegó primero a ese número; sin puntos, quien llegó más arriba. */
export const orden = (a, b) => b.score - a.score || (a.score ? a.ult - b.ult : a.cerca - b.cerca);
export const mejores = (s) => s.players.map((_, i) => i).filter((i) => !s.players[i].jefe).sort((a, b) => orden(s.players[a], s.players[b]) || a - b);
/** Lugares: los que corrieron, por puntos. Barbanegra siempre va al final y sin puntos: él no compite (a cuántos tumbó va en `view`). */
export function places(s) { if (!s.over) return null; return [...mejores(s), s.jefe].map((seat, i) => ({ seat, place: i + 1, score: seat === s.jefe ? 0 : s.players[seat].score })); }
