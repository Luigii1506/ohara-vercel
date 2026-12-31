// Reglas de «Los pájaros del sur» (dueño 2026-12-30), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de juntar las gallinas de Zelda (Kakariko y el juego de los corrales de Four Swords): agarras un pájaro, lo cargas en la cabeza y con él PLANEAS desde lo alto hasta tu corral. De 2 a 8 en Jaya.
//   · Se camina y hay UN botón. Manos vacías = Agarrar: el pájaro suelto que tengas cerca, el que trae otro en la cabeza (hasta en el aire) o uno de un corral ajeno. Con pájaro = Aventar.
//   · Cargando corres menos. Al pasarte de una orilla saltas solo y planeas: vas más rápido que nadie. Desde la cima llegas a cualquier corral.
//   · Entrar a tu corral con el pájaro lo deja ahí (también cae bien aventado). Cada uno vale 1; el dorado baja a la cima y vale 3.
//   · A los `DURA` gana quien tenga más en su corral: el marcador ES el resultado. Empate en primer lugar = sale un dorado solo para ellos, con los corrales cerrados.
//   · Nadie sale nunca. Sacrificio: los dos que vuelan regresan a los pocos segundos; mientras, nadie roba de su corral. Uno por partida.
//
// Nadie manda su posición ni qué agarró: el teléfono manda { q: número, t: hora, d: rumbo 0–63 o −1, g: 1 = el botón, v: qué pájaro agarró en su pantalla }. La sala lo forma en `cola`, espera `GRACIA` y
// `cuenta` da lo MISMO en la sala y en cada teléfono: todo va en pasitos de `PASO`. Los pájaros se mueven con `dado`, así también son los mismos para todos.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
import { suelo, libra, corralDe, NIDOS, CIMA, CORRAL, ESCALON, CUERPO, R_ISLA } from "./pajaros-mapa.js";
export const KEY = "pajaros", MIN = 2, MAX = 8, REGRESAN = true, RUMBOS = 64;
/** Qué tan rápido va (m/s): suelto, cargando, planeando y cayendo sin pájaro. */
export const VEL = 5.7, CARGA = 4.5, PLANEA = 7.6, AIRE = 5;
/** El salto solo de la orilla (con y sin pájaro), la gravedad, qué tan despacio baja planeando y cuántos rumbos da por pasito en el aire (así la vuelta se siente de vuelo). */
export const SALTO = 4.6, SALTITO = 3.4, PESO = 21, BAJA = 2.55, VUELTA = 3;
/** Agarrar: hasta dónde (suelto y quitárselo a otro), qué tan arriba o abajo, cada cuánto y cuánto perdona la sala. */
export const ALCANCE = 1.65, QUITA = 1.95, ALTURA = 1.7, ENFRIA = 380, TOLERA = 0.7;
/** A quien se lo quitan: cuánto queda aturdido y cuánto nadie le puede quitar al que lo acaba de agarrar. */
export const ATURDE = 850, CUIDA = 1100;
/** Aventar: qué tan rápido sale, hacia arriba, su gravedad y qué tan lejos se acomoda solo a tu corral. */
export const TIRO = 8.6, TIRO_Y = 4.6, TIRO_G = 13, TIRO_MAX = 12.5;
/** Dorado: cuánto vale y cuándo baja (ms desde que empieza). */
export const DORADO = 3, BAJAN = [18_000, 52_000, 78_000];
/** La entrada: Jaya con el nombre · Cricket y su media casa · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 3000, cricket: 3700, muestra: 8600 }, INTRO = TOMAS.lugar + TOMAS.cricket + TOMAS.muestra;
export const DURA = 100_000, EXTRA = 45_000, QUIETOS = 60_000, FIN = 3800, SIGUE = 2600, REGRESA = 3500;
/** Cada cuánto se cuenta (ms), cuánto espera la sala, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 350;
const BORRA = 1800, DT = PASO / 1000;

/** huye = qué tan rápido corre un pájaro asustado · asusta = desde dónde te ve · corre = cuánto aguanta corriendo y cuánto descansa · por = pájaros por persona. */
export const NIVEL = {
  1: { huye: 2.7, asusta: 2.4, corre: [650, 1500], por: 4 },
  2: { huye: 3.9, asusta: 3.2, corre: [900, 1050], por: 3.4 },
  3: { huye: 4.7, asusta: 3.9, corre: [1150, 800], por: 2.8 },
  4: { huye: 5.2, asusta: 4.6, corre: [1450, 620], por: 2.2 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Un número 0–1 que da lo mismo en la sala y en los teléfonos. */
const dado = (a, b) => { let t = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(b + 1, 0xc2b2ae35)) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1000) / 1000, largo = (x, z) => Math.sqrt(x * x + z * z);
export const lejos = (a, b) => largo(a.x - b.x, a.z - b.z);
/** Rumbo → hacia dónde. 0 = este, 16 = sur, 32 = oeste, 48 = norte. La tabla va redondeada: igual en todos los navegadores. */
const TABLA = Array.from({ length: RUMBOS }, (_, d) => ({ x: Math.round(Math.cos((d / RUMBOS) * Math.PI * 2) * 1e6) / 1e6, z: Math.round(Math.sin((d / RUMBOS) * Math.PI * 2) * 1e6) / 1e6 }));
export const hacia = (d) => TABLA[((d % RUMBOS) + RUMBOS) % RUMBOS];
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
/** Lo más corto de un rumbo a otro (−32…32). */
const gira = (a, b) => ((b - a + RUMBOS * 1.5) % RUMBOS) - RUMBOS / 2;
export const vivo = (p) => p.in && p.out === null;
export const aturdido = (p, t) => t < p.k;
/** ¿Juega ahorita? En el desempate solo los empatados. */
export const juega = (s, i) => vivo(s.players[i]) && (!s.duelo || s.duelo.includes(i));
export const casa = (s, i) => corralDe(s.players.length, s.giro, i);
export const traePajaro = (s, i) => s.players[i].b >= 0;

// ---------- Moverse ----------
/** Un pedacito de camino: `dt` en segundos. Lo mismo para el pasito de la cuenta y para dibujar entre pasitos. `c` = tu corral: si le vuelas encima con un pájaro, te dejas caer ahí mismo. */
function anda(p, dt, t, c) {
  const quieto = t < p.k, con = p.b >= 0; let v = 0, f = p.f;
  if (!quieto) { if (p.aire) { if (p.d >= 0) { const g = gira(p.f, p.d), m = con ? VUELTA : 7; f = p.f + Math.max(-m, Math.min(m, g)); f = ((f % RUMBOS) + RUMBOS) % RUMBOS; } v = con ? PLANEA : p.d >= 0 ? AIRE : 1.2; } else if (p.d >= 0) { f = p.d; v = con ? CARGA : VEL; } }
  else if (p.aire) v = 1;
  const llego = con && p.aire && !quieto && (p.x - c.x) * (p.x - c.x) + (p.z - c.z) * (p.z - c.z) < CORRAL * CORRAL; if (llego) v = 1.8;
  p.f = f; const h = TABLA[f]; p.x += h.x * v * dt; p.z += h.z * v * dt; libra(p, p.y); const y = suelo(p.x, p.z);
  if (!p.aire) { if (y < p.y - ESCALON) { p.aire = 1; p.vy = quieto ? 0 : con ? SALTO : SALTITO; } else { p.y = y; return 0; } }
  p.vy -= PESO * dt; if (con && !llego && p.vy < -BAJA) p.vy = -BAJA; else if (p.vy < -17) p.vy = -17; p.y += p.vy * dt;
  if (p.vy <= 0 && p.y <= y) { p.y = y; p.vy = 0; p.aire = 0; return 1; } return 0;
}
/** Dónde se ve a esa hora (entre pasitos). */
export function donde(s, i, t) { const p = s.players[i]; if (s.phase !== "play" || t <= s.ya) return p; const o = { x: p.x, y: p.y, z: p.z, vy: p.vy, aire: p.aire, d: p.d, f: p.f, b: p.b, k: p.k }; anda(o, Math.min(t - s.ya, PASO) / 1000, t, casa(s, i)); return o; }

const nuevo = () => ({ in: true, out: null, vuelve: false, regresa: 0, score: 0, ult: 0, x: 0, y: 0, z: 0, vy: 0, aire: 0, d: -1, f: 0, b: -1, k: 0, g: 0, cuida: 0, q: 0, trajo: 0, robo: 0, alto: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, giro: 0, wait: 0, foto: 0, ya: now, ini: now, toque: now, duelo: null, gana: -1, jugado: false, cola: [], hechos: [], aves: [], sal: 0, dor: 0, llega: 0, rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  s.giro = Math.floor(next(s) * count); s.sal = Math.floor(next(s) * 2 ** 31); s.players.forEach((_, i) => pon(s, i)); siembra(s, now); return s;
}
/** A su lugar de salida: frente a su corral, viendo a la montaña. */
function pon(s, i) { const p = s.players[i], c = casa(s, i), l = largo(c.x, c.z), k = (l - CORRAL - 0.9) / l; Object.assign(p, { x: corta(c.x * k), z: corta(c.z * k), y: 0, vy: 0, aire: 0, d: -1, f: rumbo(-c.x, -c.z), b: -1, k: 0, g: 0, cuida: 0 }); }
/** Un pájaro. m: 0 = suelto · 1 = lo trae alguien (`de`) · 2 = va aventado (`de`) · 3 = en un corral (`de`). c = descansa hasta · n = cuántas veces ha decidido · r = 0 quieto, 1 pasea, 2 corre. */
const ave = (id, x, y, z, v = 1) => ({ id, v, x: corta(x), y: corta(y), z: corta(z), vx: 0, vy: 0, vz: 0, f: 16, m: 0, de: -1, t: 0, c: 0, n: 0, r: 0, aire: 0 });
function siembra(s, t) {
  const n = s.players.length, cuantos = Math.min(NIDOS.length, Math.max(6, Math.round(n * NIVEL[s.level].por) + 1)), l = NIDOS.map((_, i) => i); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  s.aves = []; for (const k of l) { if (s.aves.length >= cuantos) break; const [x, z] = NIDOS[k]; if (s.players.some((p) => lejos(p, { x, z }) < 4)) continue; const a = ave(s.aves.length, x, suelo(x, z), z); a.f = Math.floor(next(s) * RUMBOS); a.t = t + Math.floor(next(s) * 1500); s.aves.push(a); }
}
const di = (s, h) => s.hechos.push(h), en = (o) => ({ x: corta(o.x), y: corta(o.y), z: corta(o.z) });

// ---------- El botón ----------
export const puede = (s, i, t) => { const p = s.players[i]; return juega(s, i) && t >= p.g + ENFRIA && !aturdido(p, t); };
/** Qué pájaro agarraría: el más cercano; de dos, el que trae otro. `v` = el que agarró en su pantalla: ese manda. −1 = ninguno. */
export function alcanza(s, i, t, v = -1, p = s.players[i]) {
  let who = -1, best = Infinity;
  for (const a of s.aves) {
    if (a.m === 2 && a.de === i) continue; if (s.duelo && a.v !== DORADO) continue; let o = a, max = ALCANCE, menos = 0;
    if (a.m === 1) { if (a.de === i) continue; const q = s.players[a.de]; if (!vivo(q) || t < q.cuida) continue; o = q; max = QUITA; menos = 0.7; }
    if (a.m === 3) { if (a.de === i || s.duelo || !vivo(s.players[a.de])) continue; menos = 0.2; }
    const dy = o.y - p.y; if (dy > ALTURA || dy < -ALTURA) continue; const l = lejos(o, p); if (l > max + (a.id === v ? TOLERA : 0)) continue; const k = l - menos - (a.id === v ? 9 : 0); if (k < best) { best = k; who = a.id; }
  }
  return who;
}
const deId = (s, id) => s.aves.find((a) => a.id === id);
const cuenta1 = (s, i, t) => { const p = s.players[i], n = s.aves.reduce((x, a) => x + (a.m === 3 && a.de === i ? a.v : 0), 0); if (n > p.score) p.ult = t - s.ini; p.score = n; };
function boton(s, i, t, m) {
  const p = s.players[i]; if (!puede(s, i, t)) return; p.g = t; if (p.b >= 0) return avienta(s, i, t, m.q);
  const id = alcanza(s, i, t, m.v ?? -1); if (id < 0) return di(s, { h: "nada", key: `n${i}.${m.q}`, i, t }); const a = deId(s, id), de = a.m === 1 || a.m === 3 ? a.de : -1; s.jugado = true;
  if (a.m === 1) { const q = s.players[de]; q.b = -1; q.k = t + ATURDE; q.g = t; p.robo += 1; di(s, { h: "quita", key: `q${i}.${m.q}`, i, j: de, t, a: id, ...en(q) }); }
  else if (a.m === 3) { p.robo += 1; di(s, { h: "roba", key: `r${i}.${m.q}`, i, j: de, t, a: id, ...en(a) }); } else di(s, { h: "agarra", key: `a${i}.${m.q}`, i, t, a: id, ...en(a), ...(a.v > 1 ? { o: 1 } : {}) });
  const robado = a.m === 3; a.m = 1; a.de = i; a.vy = 0; p.b = id; p.cuida = t + CUIDA; if (robado) cuenta1(s, de, t);
}
/** Sale hacia donde vas; si tu corral queda casi enfrente y alcanza, se acomoda solo para caer adentro. */
function avienta(s, i, t, q) {
  const p = s.players[i], a = deId(s, p.b), h = TABLA[p.f], y0 = p.y + 0.9; p.b = -1; let x = h.x * TIRO, z = h.z * TIRO; const c = casa(s, i), dx = c.x - p.x, dz = c.z - p.z, l = largo(dx, dz), tiempo = (TIRO_Y + Math.sqrt(TIRO_Y * TIRO_Y + 2 * TIRO_G * y0)) / TIRO_G, v = l / tiempo;
  if (l > 0.1 && v <= TIRO_MAX && (dx * h.x + dz * h.z) / l > 0.9) { x = (dx / l) * v; z = (dz / l) * v; } Object.assign(a, { m: 2, de: i, x: p.x, y: y0, z: p.z, vx: x, vy: TIRO_Y, vz: z, f: p.f, aire: 1 }); di(s, { h: "avienta", key: `t${i}.${q}`, i, t, a: a.id, ...en(p) });
}
/** ¿De quién es el corral que hay ahí? −1 = de nadie. */
export function corralEn(s, x, z, m = CORRAL) { for (let i = 0; i < s.players.length; i++) { const c = casa(s, i), dx = c.x - x, dz = c.z - z; if (dx * dx + dz * dz < m * m) return i; } return -1; }
function guarda(s, a, i, t, by) {
  const c = casa(s, i), dx = a.x - c.x, dz = a.z - c.z, l = largo(dx, dz), m = CORRAL - 0.55; if (l > m) { a.x = c.x + (dx * m) / l; a.z = c.z + (dz * m) / l; } Object.assign(a, { m: 3, de: i, y: 0, vx: 0, vy: 0, vz: 0, aire: 0, r: 0, t: t + 400 }); if (by === i) s.players[i].trajo += 1; cuenta1(s, i, t);
  di(s, { h: "entra", key: `e${a.id}.${t}`, i, j: by, t, a: a.id, n: a.v, ...en(a) }); if (s.duelo) { s.gana = i; s.until = t; }
}

// ---------- Los pájaros ----------
function vuela(s, a, t) { // aventado
  a.vy -= TIRO_G * DT; a.x += a.vx * DT; a.z += a.vz * DT; a.y += a.vy * DT; if (libra(a, a.y, 0.25)) { a.vx *= 0.3; a.vz *= 0.3; } const y = suelo(a.x, a.z); if (a.vy > 0 || a.y > y) return; a.y = y;
  const c = y === 0 ? corralEn(s, a.x, a.z, CORRAL + 0.35) : -1; if (c >= 0 && !(s.duelo && !s.duelo.includes(c))) return guarda(s, a, c, t, a.de); Object.assign(a, { m: 0, de: -1, vx: 0, vz: 0, vy: 0, aire: 0, r: 0, c: t + 500, t: t + 500 }); di(s, { h: "cae", key: `c${a.id}.${t}`, i: -1, t, a: a.id, ...en(a) });
}
function camina(s, a, i, t) { // suelto
  const c = NIVEL[s.level], oro = a.v > 1; let v = 0;
  if (a.aire) { a.vy = Math.max(-2.1, a.vy - 9 * DT); v = a.r ? 1.6 : 0.5; }
  else {
    let cerca = null, l = (c.asusta + (oro ? 0.8 : 0)) ** 2; if (t >= a.c) for (const p of s.players) { if (!vivo(p) || p.y > a.y + 2.2 || p.y < a.y - 2.2) continue; const dx = a.x - p.x, dz = a.z - p.z, m = dx * dx + dz * dz; if (m < l) { l = m; cerca = { x: dx, z: dz }; } }
    if (cerca && a.r !== 2) { a.r = 2; a.t = t + c.corre[0] + (oro ? 300 : 0); a.n += 1; a.f = rumbo(cerca.x, cerca.z) + Math.round((dado(s.sal + a.id, a.n) - 0.5) * 14); }
    else if (cerca && a.r === 2 && t % 200 < PASO) a.f += Math.max(-4, Math.min(4, gira(a.f, rumbo(cerca.x, cerca.z))));
    if (t >= a.t) { a.n += 1; const q = dado(s.sal + a.id, a.n); if (a.r === 2) { a.r = 0; a.c = t + c.corre[1] * (oro ? 0.8 : 1); a.t = a.c; } else if (q < 0.45) { a.r = 0; a.t = t + 500 + Math.floor(q * 2600); } else { a.r = 1; a.f += Math.round((q - 0.72) * 60); a.t = t + 600 + Math.floor(q * 900); } }
    v = a.r === 2 ? c.huye * (oro ? 1.12 : 1) : a.r === 1 ? 1.1 : 0;
  }
  a.f = ((a.f % RUMBOS) + RUMBOS) % RUMBOS;
  if (v) {
    const h = TABLA[a.f], x = a.x, z = a.z; a.x += h.x * v * DT; a.z += h.z * v * DT; let choca = libra(a, a.y, 0.28); const k = corralEn(s, a.x, a.z, CORRAL + 0.4); if (k >= 0) { const o = casa(s, k), dx = a.x - o.x, dz = a.z - o.z, l = largo(dx, dz) || 1; a.x = o.x + (dx / l) * (CORRAL + 0.4); a.z = o.z + (dz / l) * (CORRAL + 0.4); choca = true; }
    if (a.x * a.x + a.z * a.z > (R_ISLA - 0.6) ** 2) choca = true; if (choca && largo(a.x - x, a.z - z) < v * DT * 0.6) a.f = (a.f + (dado(s.sal, a.id * 31 + a.n) < 0.5 ? 9 : RUMBOS - 9)) % RUMBOS;
  }
  const y = suelo(a.x, a.z); if (a.aire) { a.y += a.vy * DT; if (a.vy <= 0 && a.y <= y) { a.y = y; a.vy = 0; a.aire = 0; } } else if (y < a.y - ESCALON) { a.aire = 1; a.vy = 1.8; } else a.y = y; void i;
}
function encerrado(s, a, t) { // en su corral: pasea sin salirse
  if (t >= a.t) { a.n += 1; const q = dado(s.sal + a.id, a.n); a.r = q < 0.5 ? 0 : 1; a.f = Math.floor(dado(s.sal + a.id, a.n + 5000) * RUMBOS); a.t = t + 500 + Math.floor(q * 1400); } if (!a.r) return;
  const c = casa(s, a.de), h = TABLA[a.f]; a.x += h.x * 0.9 * DT; a.z += h.z * 0.9 * DT; const dx = a.x - c.x, dz = a.z - c.z, l = largo(dx, dz), m = CORRAL - 0.5; if (l > m) { a.x = c.x + (dx * m) / l; a.z = c.z + (dz * m) / l; a.r = 0; }
}
/** Uno que baja del cielo, planeando. */
function baja(s, t, x, z, v) { const a = ave(s.aves.reduce((m, q) => Math.max(m, q.id), -1) + 1, x, suelo(x, z) + 7, z, v); a.aire = 1; a.t = t; a.c = t + (v > 1 ? 0 : 600); s.aves.push(a); di(s, { h: v > 1 ? "oro" : "llega", key: `b${a.id}`, i: -1, t, a: a.id, ...en(a) }); }

// ---------- La cuenta ----------
/** Un pasito. */
function pasa(s, t) {
  const n = s.players.length, e = t - s.ini; s.players.forEach((p, i) => { if (p.vuelve && !p.in && p.regresa && t >= p.regresa) { p.in = true; pon(s, i); p.cuida = t + CUIDA; di(s, { h: "vuelve", key: `v${i}`, i, t, ...en(p) }); } });
  s.players.forEach((p, i) => { if (!vivo(p)) return; const va = p.aire; if (anda(p, DT, t, casa(s, i))) { if (p.alto - p.y > 1.2) di(s, { h: "pisa", key: `p${i}.${t}`, i, t, ...en(p) }); } if (p.aire && !va) { p.alto = p.y; di(s, { h: p.b >= 0 ? "vuela" : "salta", key: `s${i}.${t}`, i, t, ...en(p) }); } });
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { // los cuerpos chocan
    const a = s.players[i], b = s.players[j]; if (!vivo(a) || !vivo(b) || a.y - b.y > 0.9 || b.y - a.y > 0.9) continue; let dx = b.x - a.x, dz = b.z - a.z; const l = largo(dx, dz); if (l >= CUERPO * 2) continue; if (l < 0.001) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
    const wa = a.d >= 0 ? 1 : 0.35, wb = b.d >= 0 ? 1 : 0.35, sep = Math.min(CUERPO * 2 - l, 0.4), ka = (sep * wa) / (wa + wb), kb = sep - ka; a.x -= dx * ka; a.z -= dz * ka; b.x += dx * kb; b.z += dz * kb; libra(a, a.y); libra(b, b.y);
  }
  s.aves.forEach((a, i) => { if (a.m === 0) camina(s, a, i, t); else if (a.m === 2) vuela(s, a, t); else if (a.m === 3) encerrado(s, a, t); else { const p = s.players[a.de]; a.x = p.x; a.y = p.y; a.z = p.z; a.f = p.f; } });
  for (let i = 0; i < n && t < s.until; i++) { const p = s.players[i]; if (p.b < 0 || !vivo(p) || p.y > 2.4) continue; const c = casa(s, i); if (lejos(p, c) > CORRAL) continue; const a = deId(s, p.b); p.b = -1; p.g = t - ENFRIA + 160; guarda(s, a, i, t, i); }
  if (!s.duelo) {
    if (s.dor < BAJAN.length && e >= BAJAN[s.dor]) { s.dor += 1; baja(s, t, CIMA.x, CIMA.z, DORADO); }
    if (t >= s.llega) { s.llega = t + 5000; const sueltos = s.aves.reduce((x, a) => x + (a.m === 0 && a.v === 1 ? 1 : 0), 0); if (sueltos < n + 1 && s.aves.length < 40 && e < DURA - 12_000) { const [x, z] = NIDOS[12 + Math.floor(dado(s.sal, s.aves.length + 900) * (NIDOS.length - 12))]; baja(s, t, x, z, 1); } }
  }
  for (const p of s.players) { p.x = corta(p.x); p.y = corta(p.y); p.z = corta(p.z); p.vy = corta(p.vy); } for (const a of s.aves) for (const k of ["x", "y", "z", "vx", "vy", "vz"]) a[k] = corta(a[k]); // así el estado viaja corto
  if (t - s.toque > QUIETOS) s.until = t; if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
function hace(s, m, t) { const p = s.players[m.i]; if (!juega(s, m.i)) return; s.toque = t; p.d = m.d; if (m.d >= 0 && !p.aire && !aturdido(p, t)) p.f = m.d; if (m.g) boton(s, m.i, t, m); }
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya + PASO <= Math.min(hasta, s.until)) { const t = s.ya + PASO; while (s.cola.length && s.cola[0].t <= t) { const m = s.cola.shift(); if (t >= s.wait) hace(s, m, t); } s.ya = t; if (t >= s.wait) pasa(s, t); }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }

/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], llega = p?.vuelve && !p.in && p.regresa ? p.regresa + PASO : 0; if (!p || s.phase !== "play" || !(vivo(p) || (llega && now >= llega)) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, llega, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1, ...(Number.isInteger(data.v) ? { v: data.v } : {}) } : {}) }); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → play → fin → over ----------
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
export function wakeAt(s) { if (s.over) return null; if (s.phase !== "play") return s.until; return Math.min(s.foto, s.until + GRACIA); }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.phase = "play"; s.at = s.ya = s.ini = s.toque = now; s.wait = 0; s.foto = now + LATIDO; s.until = now + DURA; s.cola = []; s.hechos = []; s.dor = 0; s.llega = now + 5000; s.players.forEach((_, i) => pon(s, i)); siembra(s, now); return; }
  if (s.phase === "play") {
    s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now < s.until + GRACIA) return; cuenta(s, s.until); const p = primeros(s);
    if (s.gana < 0 && !s.duelo && s.jugado && s.ya - s.toque < QUIETOS && p.length > 1) { // empate: un dorado solo para ellos
      s.duelo = p; s.until = s.ya + EXTRA; s.aves = s.aves.filter((a) => a.m === 3); s.players.forEach((q, i) => { if (vivo(q)) pon(s, i); }); s.cola = []; baja(s, s.ya, CIMA.x, CIMA.z, DORADO); di(s, { h: "duelo", key: `d${s.ya}`, i: -1, t: s.ya }); return;
    }
    if (s.gana < 0 && s.jugado) s.gana = orden(s)[0].seat; s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; for (const q of s.players) q.d = -1; return;
  }
  for (const p of s.players) { p.vuelve = false; p.in = true; } s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) for (const q of ["k", "g", "cuida", "regresa"]) if (p[q]) p[q] += k; for (const a of s.aves) { a.t += k; a.c += k; } for (const h of s.hechos) h.t += k; for (const q of ["at", "until", "ya", "ini", "toque", "llega"]) s[q] += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = Math.ceil((d + SIGUE) / PASO) * PASO; s.cola = [];
  s.players.forEach((p) => { p.d = -1; if (p.vuelve && !p.in && !p.regresa && p.b >= 0) { const a = deId(s, p.b); p.b = -1; Object.assign(a, { m: 0, de: -1, r: 0, vy: 0, aire: 1, c: s.ya + 600, t: s.ya + 600 }); } }); corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO;
  s.players.forEach((p, i) => { if (p.vuelve && !p.in && !p.regresa) { pon(s, i); p.regresa = s.wait + REGRESA; } });
}
/** Los que se quedan siguen jugando, aunque sea uno solo: los que volaron regresan en unos segundos. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Más puntos en su corral, nada más. Con los mismos: quien ganó el desempate y luego quien los juntó primero. */
const orden = (s) => s.players.map((p, seat) => ({ p, seat })).sort((a, b) => (b.seat === s.gana) - (a.seat === s.gana) || b.p.score - a.p.score || a.p.ult - b.p.ult || a.seat - b.seat);
export function places(s) { if (!s.over) return null; return orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.p.score })); }
