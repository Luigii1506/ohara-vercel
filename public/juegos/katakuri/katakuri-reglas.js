// Reglas de «La subida de Katakuri» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es Slime Climb de Fall Guys (medido de su video, slime.mp4) en Totto Land: Katakuri convirtió la torre de dulces en mochi, la masa sube desde abajo y todos corren a la mesa de la merienda. De 2 a 8.
//   · La pista es una réplica de la original, tramo por tramo (katakuri-mapa.js): corral y embudo · triángulos que rebotan · puños de lado a lado · rampa con cañón y bolas · escalones altos con puños · piso que se mueve con torres
//     · troncos · piso resbaloso con martillos · pasillo con cuatro puños · el final en L, con torres y bolas que cuelgan.
//   · Se corre y hay dos botones. BRINCAR: en el piso brincas y otra vez en el aire te avientas de CLAVADO (llegas más lejos, pero caes de panza). AGARRAR (se puede apagar: `options.maldad`): detienes a otro, lo arrastras y al
//     soltarlo lo jalas para atrás. No da puntos. Los cuerpos son macizos: se empujan, se estorban, y quien viene rodando se lleva a otros.
//   · Lo que te pega te avienta (`TUMBA`), no te saca; un puño te pasa por encima de la orilla. Si caes a un tramo de abajo, sigues desde ahí. Solo la MASA te quita una vida: porque te alcanzó o porque caíste al vacío.
//   · Vidas por ronda (`vidas`: 1, 2, 3, 5 o 0 = sin límite; dueño 2026-12-31). Si te quedan, a los `REGRESA` regresas a la bandera de la mitad (`MITAD`) si ya habías pasado por ahí, o a la salida si no. Para que alcances a correr, la masa baja hasta debajo de
//     donde regresas (`baja`) y de ahí vuelve a subir. Cuando ya pasó lo que la masa tarda en llenar la torre (`ultima`), ya no baja ni regresa nadie. Quien no se movió en toda esa vida no regresa. En el desempate hay una sola vida. Con 1 vida, la bandera no sale.
//   · Cuentan los primeros que lleguen (`cupo`: 3, y siempre alguien se queda fuera): 3, 2 y 1 puntos. Si no llegan tantos, cuenta quien haya subido más: así ninguna ronda se queda sin ganador.
//   · Son `rondas` (1 a 5), cada una un poco más rápida. Empate en primer lugar = corren solo ellos desde media torre: nunca hay empate.
//   · Las trampas solo dependen de la hora: nada al azar a media partida.
//   · Sacrificio: los dos que vuelan regresan en la ronda siguiente.
//
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–63 o −1, g: 1 = brincar (o clavado), a: 1 = agarrar (o soltar), v: a quién alcanzaba en su pantalla }. La sala lo forma en `cola` y cuenta `GRACIA` atrás; `cuenta` da lo MISMO en la sala y en cada teléfono.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
import * as M from "./katakuri-mapa.js";
export const KEY = "katakuri", MIN = 2, MAX = 8, REGRESAN = true, RUMBOS = 64;
/** Correr (m/s), qué tan rápido arranca y frena (en el piso, en el caramelo, en el aire y rodando), la gravedad, el brinco y el mochi que rebota. */
export const VEL = 6.2, ACEL = 62, FRENA = 55, ACEL_R = 15, FRENA_R = 5, AIRE = 21, RUEDA_F = 7, G = 27, BRINCO = 8.9, BOTA = 13.6;
/** Lo que perdona (ms): brincar poquito después de salirte de la orilla y apretar poquito antes de caer. */
export const COYOTE = 90, GUARDA = 130;
/** Un golpe: cuánto ruedas, y cuánto parpadeas después sin que te peguen. */
export const TUMBA = 900, INMUNE = 650;
/** El clavado: a cuánto sales, cuánto te quedas de panza al caer y qué tan rápido se frena. */
export const CLAVA = 9.2, PANZA = 430, PANZA_F = 17;
/** Agarrar: hasta dónde alcanzas (y cuánto más perdona la sala, por el internet), cuánto lo detienes, cada cuánto se puede, y cuánto tiempo no lo pueden volver a agarrar. `PESA` = qué tan lento va quien agarra; `PRESO`, el agarrado. */
export const ALCANCE = 1.6, TOLERA = 0.8, AGARRA = 1100, FALLA = 450, OTRA = 1500, SUELTO = 1700, JALON = 430, PESA = 0.62, PRESO = 0.28, ZAFA = 230;
/** De centro a centro, lo más juntos que caben dos personas. */
export const CUERPOS = 0.68;
/** Cuánto te puede tapar la masa antes de tragarte. */
export const MOJA = 0.34;
export const PREMIO = [3, 2, 1], RONDAS = [1, 2, 3, 5], RONDAS_YA = 2, VIDAS = [1, 2, 3, 5, 0], VIDAS_YA = 3;
/** Regresar: cuánto tarda, cuánto parpadeas sin que te peguen, y qué tan rápido baja la masa. `MITAD` = a cuántos metros está la bandera (en la vuelta que entra al piso que se mueve). */
export const REGRESA = 2600, NUEVO = 1500, BAJA = 1900, MITAD = M.avance(M.xDe(4, -0.7), M.zDe(4));
const SECA = { salida: -2.6, mitad: 10.4 };
/** La entrada: la torre con el nombre · Katakuri y su merienda · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 3400, katakuri: 4600, muestra: 9600 }, INTRO = TOMAS.lugar + TOMAS.katakuri + TOMAS.muestra;
export const SALEN = 3000, DESCANSO = 5200, ULTIMA = 2600, FIN = 4200, SIGUE = 2600, NUNCA = 9e15;
/** Cada cuánto se cuenta (ms), cuánto espera la sala, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 20, GRACIA = 380, ATRAS = 380, LATIDO = 500;
const BORRA = 1900, DT = PASO / 1000;

/** masa = en cuántos segundos llega a la cima · ritmo = qué tan seguido va todo · cada = cada cuánto dispara el cañón (s) · torres, martillos, fin = cuántos hay (`fin` = torres del último tramo). */
export const NIVEL = {
  1: { masa: 158, ritmo: 1.25, cada: 2.2, torres: 4, martillos: 6, fin: 4 },
  2: { masa: 128, ritmo: 1.05, cada: 1.6, torres: 5, martillos: 8, fin: 5 },
  3: { masa: 110, ritmo: 0.92, cada: 1.3, torres: 5, martillos: 9, fin: 6 },
  4: { masa: 96, ritmo: 0.8, cada: 1.05, torres: 6, martillos: 10, fin: 6 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1000) / 1000, largo = (x, z) => Math.sqrt(x * x + z * z);
/** Rumbo → hacia dónde. 0 = +x, 16 = +z, 32 = −x, 48 = −z (torre arriba). Redondeada: igual en todos los navegadores. */
const TABLA = Array.from({ length: RUMBOS }, (_, d) => ({ x: Math.round(Math.cos((d / RUMBOS) * Math.PI * 2) * 1e6) / 1e6, z: Math.round(Math.sin((d / RUMBOS) * Math.PI * 2) * 1e6) / 1e6 }));
export const hacia = (d) => TABLA[((d % RUMBOS) + RUMBOS) % RUMBOS];
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
export const rodando = (p, t) => t < p.k;
/** Sin control: rodando, de panza o recién jalado. */
export const caido = (p, t) => t < p.k || t < p.pa || t < p.ja;
/** ¿Corre en esta ronda? En el desempate, solo los empatados. */
export const juega = (s, i) => vivo(s.players[i]) && !s.players[i].ve;

// ---------- La torre de esta ronda ----------
const hechas = new Map();
/** Las trampas (se guardan: solo cambian con la partida, la dificultad y la ronda). */
export function trampas(s) { const g = Math.min(4, s.ronda - 1), k = `${s.mapa}.${s.level}.${g}`; let v = hechas.get(k); if (!v) { if (hechas.size > 12) hechas.clear(); hechas.set(k, (v = M.trampas(s.mapa, NIVEL[s.level], g))); } return v; }
/** Segundos de carrera a esa hora: antes de salir es negativo (las trampas ya se mueven). */
export const seg = (s, t) => (t - s.sale) / 1000;
/** En cuánto llega la masa a la cima · desde dónde sale · hasta dónde va a esa hora. */
export const lleno = (s) => NIVEL[s.level].masa * (1 - 0.06 * Math.min(4, s.ronda - 1)) * (s.duelo ? 0.62 : 1);
export function masa(s, t) {
  if (s.libreMasa) return -9; if (s.corte && t > s.quieta) t = s.quieta; const b = s.baja; if (b && t < b.a) { const k = Math.max(0, (t - b.de) / (b.a - b.de)); return b.y + (b.y1 - b.y) * k * k * (3 - 2 * k); }
  return M.masa(seg(s, t) - s.atras / 1000, lleno(s), s.duelo ? SECA.mitad : SECA.salida);
}
/** ¿Ya es la última oportunidad? La masa ya no baja y nadie más regresa. */
export const ultima = (s, t) => !s.libreMasa && seg(s, t) >= lleno(s);
/** Con más de una vida hay a dónde regresar. */
export const regresan = (s) => s.vidas !== 1 && !s.duelo;
/** Dónde vuelve a salir ese lugar: la bandera de la mitad, si ya pasó por ahí, o la salida. */
export function regreso(s, i) {
  const p = s.players[i], n = s.players.length, q = n < 2 ? 0 : i / (n - 1) - 0.5; if (p.cp) { const x = corta(M.xDe(4, -1.2)), z = corta(M.zDe(4) + q * Math.min(4, 1.15 * (n - 1))); return { x, z, y: M.suelo(x, z), f: 32 }; }
  const x = corta(M.SALIDA.x + q * Math.min(7.6, 1.15 * (n - 1))), z = M.SALIDA.z + M.SALIDA.fila; return { x, z, y: M.suelo(x, z), f: 48 };
}
/** La masa baja hasta dejar seco ese lugar para las `hasta` (si ya lo está, no hace nada) y de ahí vuelve a subir a su paso de siempre. */
function seca(s, t, hasta, cp) {
  const y1 = cp ? SECA.mitad : SECA.salida, T = lleno(s), a = t + BAJA; if (s.libreMasa || masa(s, hasta) <= y1 + 0.02) return; const y = corta(masa(s, t)), e = cp ? 4 + ((y1 + 2.6) * (T - 4)) / (M.CIMA - 0.55 + 2.6) : 3; // en qué segundo de su subida va por ahí
  s.atras = Math.round(a - s.sale - e * 1000); s.baja = { de: t, a, y, y1 };
}

// ---------- Moverse ----------

/** Un pasito de una persona. Regresa "pisa" si acaba de caer. */
function anda(p, dt, t) {
  const rueda = t < p.k, tumbado = caido(p, t), d = tumbado || p.d < 0 ? null : TABLA[p.d], lisa = !p.aire && M.resbala(p.x, p.z), vel = VEL * (p.de >= 0 ? PRESO : p.ag >= 0 ? PESA : 1), a = (tumbado ? (p.aire ? 1 : rueda ? RUEDA_F : lisa ? 6 : PANZA_F) : p.aire ? (p.cl ? 5 : d ? AIRE : 7) : lisa ? (d ? ACEL_R : FRENA_R) : d ? ACEL : FRENA) * dt;
  { const qx = d ? d.x * vel : p.cl ? p.vx : 0, qz = d ? d.z * vel : p.cl ? p.vz : 0, ex = qx - p.vx, ez = qz - p.vz, l = largo(ex, ez); if (l <= a) { p.vx = qx; p.vz = qz; } else { p.vx += (ex * a) / l; p.vz += (ez * a) / l; } } if (d && !p.cl) p.f = p.d;
  const c = M.CUERPO, alto = p.y + (p.aire ? 0.12 : M.ESCALON); let vz = p.vz; if (!p.aire) vz += M.arrastra(p.x, p.z, p.y);
  // las paredes: primero de un lado y luego del otro, así te resbalas por ellas
  let x = p.x + p.vx * dt; if (p.vx && M.suelo(x + (p.vx > 0 ? c : -c), p.z, p.y) > alto) { x = p.x; p.vx = 0; } let z = p.z + vz * dt; if (vz && M.suelo(x, z + (vz > 0 ? c : -c), p.y) > alto) { z = p.z; p.vz = 0; }
  // la orilla de crema: caminando no te caes por ella y rodando te detiene; en el aire, solo las rejas altas
  if (!p.aire) { const o = { x, z }; M.orilla(o, p.y); if (tumbado) { if (o.x !== x) p.vx *= -0.3; if (o.z !== z) p.vz *= -0.3; } x = o.x; z = o.z; } else { const o = { x, z }; if (M.reja(o, p.y)) { x = o.x; z = o.z; if (tumbado) { p.vx *= 0.5; p.vz *= 0.5; } } } p.x = x; p.z = z; const y = M.suelo(x, z, p.y);
  if (!p.aire) { if (y >= p.y - 0.3) { p.y = y; p.co = t + COYOTE; } else { p.aire = 1; p.vy = 0; } }
  if (!tumbado && p.de < 0 && p.gu >= t && (!p.aire || p.co >= t)) { p.vy = BRINCO; p.aire = 1; p.gu = 0; p.co = 0; p.alto = p.y; return "salta"; }
  if (!p.aire) return ""; p.vy -= G * dt; if (p.vy < -20) p.vy = -20; const y0 = p.y; p.y += p.vy * dt; if (p.y > p.alto) p.alto = p.y;
  if (p.vy <= 0 && p.y <= y && y0 >= y - 0.45) { p.y = y; p.vy = 0; p.aire = 0; p.co = t + COYOTE; if (p.cl) { p.cl = 0; p.pa = t + PANZA; } return "pisa"; } return "";
}
/** Apretó Brincar: en el piso brinca; en el aire se avienta de clavado (si ya va a caer, se guarda para brincar al tocar el piso). */
function aprieta(p, t) {
  if (!p.aire || p.co >= t || p.cl || caido(p, t)) return void (p.gu = t + GUARDA); const y = M.suelo(p.x, p.z, p.y); if (p.vy < 0 && y > -50 && (p.y - y) / -p.vy < GUARDA / 1000) return void (p.gu = t + GUARDA);
  const h = TABLA[p.d >= 0 ? p.d : p.f]; if (p.d >= 0) p.f = p.d; p.vx = h.x * CLAVA; p.vz = h.z * CLAVA; p.vy = p.vy > 0 ? p.vy * 0.5 + 2.4 : 2.4; p.cl = 1; p.gu = 0; return "clava";
}
/** Dónde se ve a esa hora (entre pasitos). */
export function donde(s, i, t) { const p = s.players[i]; if (s.phase !== "play" || t <= s.ya || p.out !== null || !p.in) return p; const o = { ...p }; anda(o, Math.min(t - s.ya, PASO) / 1000, t); return o; }

const nuevo = () => ({ in: true, out: null, vuelve: false, ve: false, score: 0, ult: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, aire: 0, d: -1, f: 0, k: 0, inm: 0, gu: 0, co: 0, alto: 0, av: 0, fin: "", lug: 0, gano: 0, golpes: 0, llegadas: 0, vid: 0, cp: 0, re: 0, mv: 0, top: 0, caidas: 0, q: 0, cl: 0, pa: 0, ja: 0, ag: -1, agT: 0, agR: 0, de: -1, su: 0, mal: 0 }), LIMPIO = { vx: 0, vz: 0, vy: 0, aire: 0, d: -1, k: 0, inm: 0, gu: 0, co: 0, alto: 0, cl: 0, pa: 0, ja: 0, ag: -1, agT: 0, agR: 0, de: -1, su: 0 };
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, rondas = RONDAS.includes(options?.rondas) ? options.rondas : RONDAS_YA, vidas = VIDAS.includes(options?.vidas) ? options.vidas : VIDAS_YA;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, rondas, vidas, maldad: options?.maldad === true, ronda: 1, mapa: 0, sale: now + INTRO, corte: 0, quieta: 0, atras: 0, baja: null, duelo: null, gana: -1, movio: false, wait: 0, foto: 0, ya: now, cola: [], hechos: [], rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  s.mapa = Math.floor(next(s) * 2 ** 31); pone(s); return s;
}
/** Todos a la salida, parejos; en cada ronda, en otro orden. En el desempate salen de media torre. */
function pone(s) {
  const S = M.SALIDA, l = s.players.flatMap((p, i) => (p.ve ? [] : [i])), n = l.length; l.forEach((i, k) => { const p = s.players[i], j = (k + s.ronda - 1) % n, q = n < 2 ? 0 : (j / (n - 1) - 0.5) * Math.min(s.duelo ? 4 : 7.6, 1.15 * (n - 1)), x = s.duelo ? M.xDe(4, -1.2) : S.x + q, z = s.duelo ? M.zDe(4) + q : S.z + S.fila; Object.assign(p, LIMPIO, { x: corta(x), z: corta(z), y: M.suelo(x, z), f: s.duelo ? 32 : 48, av: 0, fin: "", lug: 0, gano: 0, out: null, vid: s.duelo ? 1 : s.vidas, cp: 0, re: 0, mv: 0, top: 0 }); }); s.atras = 0; s.baja = null;
  s.players.filter((p) => p.ve).forEach((p, k) => { const l = mirador(k); Object.assign(p, LIMPIO, { x: l.x, z: l.z, y: M.CIMA, fin: "mira", lug: 0, gano: 0, out: s.ya, vid: 0, re: 0 }); });
}
const di = (s, h) => s.hechos.push(h);

// ---------- Lo que pega ----------
/** Sale volando: `vx, vz` = para dónde. */
function pega(s, p, i, t, k, vx, vz, vy, id) { p.vx = corta(vx); p.vz = corta(vz); p.vy = vy; p.aire = 1; p.alto = p.y; p.k = t + TUMBA; p.inm = p.k + INMUNE; p.gu = p.cl = p.pa = p.ja = 0; p.golpes += 1; di(s, { h: "pega", key: `e${i}.${Math.round(t / 500)}`, i, t, k, id, x: corta(p.x), y: corta(p.y), z: corta(p.z) }); }
function choca(s, p, i, t) {
  const e = seg(s, t), c = M.CUERPO, k = p.z < M.ELE.z1 ? M.FIN : p.x <= M.L && p.x >= -M.L ? M.carrilEn(p.z) : -1; if (k < 0) return; const libre = t < p.inm;
  for (const o of trampas(s)) {
    if (o.k !== k) continue;
    if (o.t === "puno") {
      const dx = p.x - o.x, w = o.w + c; if (dx > w || dx < -w || p.y > o.y + M.PUNO.h || p.y < o.y - 1) continue; const q = M.puno(o, e), dz = p.z - o.z - q.e - c; if (dz >= 0 || q.e <= 0) continue;
      if (q.v > 2 && !libre) { p.z = o.z + q.e + c; pega(s, p, i, t, "puno", dx * 1.5, Math.max(7.5, q.v * 0.75), 5, o.id); return; }
      const lado = w - Math.abs(dx); if (lado < -dz) { p.x = o.x + (dx < 0 ? -w : w); continue; } p.z = o.z + q.e + c; // guardado, quieto o parpadeando = una pared: si te saca de la orilla, te caes
      if (!p.aire && p.z > M.afuera(k) - c + 0.02) { p.aire = 1; p.vy = 2.6; p.vz = Math.max(p.vz, 4.2); }
    } else if (libre) continue;
    else if (o.t === "bolas") { for (const [n, x, y, z] of M.bolas(o, e)) { const dx = p.x - x, dz = p.z - z, dy = p.y + 0.5 - y, m = M.BOLA.r + c * 0.8; if (dx * dx + dz * dz + dy * dy < m * m) { pega(s, p, i, t, "bola", -M.sentido(2) * 9, dz * 3, 5.4, n); return; } } }
    else if (o.t === "torre") { if (p.y > o.y + M.TORRE.h) continue; const q = M.torre(o, e), dx = p.x - o.x, dz = p.z - q.z, l2 = dx * dx + dz * dz, m = M.TORRE.r + c * 0.85; if (l2 < m * m) { const l = Math.sqrt(l2) || 1; pega(s, p, i, t, "torre", (dx / l) * 5.4, (dz / l) * 3.6 + q.v * 4.2, 4.2, o.id); return; } }
    else if (o.t === "martillo") {
      const dx = p.x - o.x, dz = p.z - o.z, l2 = dx * dx + dz * dz; if (l2 > 7 || p.y > o.y + M.MARTILLO.h) continue; const a = M.martillo(o, e), H = M.MARTILLO, hx = dx - a.x * H.l, hz = dz - a.z * H.l, m = H.r + c * 0.85, u = dx * a.x + dz * a.z, w = dz * a.x - dx * a.z, palo = 0.12 + c * 0.8;
      if (hx * hx + hz * hz < m * m || (u > 0.3 && u < H.l && w < palo && w > -palo)) { pega(s, p, i, t, "martillo", -a.z * o.s * 8.6 + a.x * 1.6, a.x * o.s * 8.6 + a.z * 1.6, 4.8, o.id); return; }
      const poste = H.poste + c; if (l2 < poste * poste) { const l = Math.sqrt(l2) || 1; p.x = o.x + (dx / l) * poste; p.z = o.z + (dz / l) * poste; }
    } else if (o.t === "colgante") { const q = M.colgante(o, e), dx = p.x - q.x, dz = p.z - o.z, dy = p.y + 0.55 - q.y, m = M.COLGANTE.r + c * 0.8; if (dx * dx + dz * dz + dy * dy < m * m) { pega(s, p, i, t, "colgante", (q.v < 0 ? -1 : 1) * 10, dz * 2.4, 4.8, o.id); return; } }
  }
}
const LADOS = [0, 1, 2].map((i) => i / 3 + 1 / 6);
/** Los triángulos: por arriba te avientan alto; de lado, te botan. */
function rebota(s, p, i, t) {
  if (p.y > 4 || (p.aire && p.vy > 0)) return; for (const o of M.TRIANGULOS) {
    const dx = p.x - o.x, dz = p.z - o.z; if (dx * dx + dz * dz > 4.2) continue; let mx = -9, nx = 0, nz = 0; for (const l of LADOS) { const a = l + o.g, x = M.seno(a + 0.25), z = M.seno(a), q = dx * x + dz * z - M.TRI.r / 2; if (q > mx) { mx = q; nx = x; nz = z; } } const top = o.y + M.TRI.h; if (p.y > top + 0.05) continue;
    const arriba = p.y > top - 0.34, bota = (h) => di(s, { h, key: `b${i}.${Math.round(t / 300)}`, i, t, x: corta(o.x), y: corta(o.y), z: corta(o.z) });
    if (arriba && mx < 0.14) { p.y = top + 0.06; p.vy = BOTA; p.aire = 1; p.co = p.gu = p.cl = 0; p.alto = p.y; bota("bota"); return; } if (!arriba && mx < M.CUERPO) { p.x += nx * (M.CUERPO - mx); p.z += nz * (M.CUERPO - mx); p.vx = nx * 7.5; p.vz = nz * 7.5; p.vy = 4.6; p.aire = 1; p.co = 0; p.alto = p.y; bota("topa"); return; }
  }
}

// ---------- Entre ellos: cuerpos macizos y Agarrar ----------
/** Lo mueve ese poquito si no hay pared. */
const corre = (p, dx, dz) => { const c = M.CUERPO, alto = p.y + (p.aire ? 0.12 : M.ESCALON); if (M.suelo(p.x + dx + (dx > 0 ? c : -c), p.z, p.y) <= alto) p.x += dx; if (M.suelo(p.x, p.z + dz + (dz > 0 ? c : -c), p.y) <= alto) p.z += dz; };
function cuerpos(s, t) {
  const l = s.players; for (let i = 0; i < l.length; i++) { const a = l[i]; if (!vivo(a) || a.ve) continue; for (let j = i + 1; j < l.length; j++) {
    const b = l[j]; if (!vivo(b) || b.ve || a.ja > t || b.ja > t) continue; const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y, l2 = dx * dx + dz * dz; if (l2 >= CUERPOS * CUERPOS || dy > 0.95 || dy < -0.95) continue; const r = Math.sqrt(l2), nx = r ? dx / r : 1, nz = r ? dz / r : 0, f = (CUERPOS - r) / 2, v = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    corre(a, -nx * f, -nz * f); corre(b, nx * f, nz * f); if (v >= 0) continue; const ra = rodando(a, t), rb = rodando(b, t); if (ra !== rb && v < -5) { const [q, n, g] = ra ? [b, j, 1] : [a, i, -1]; if (t >= q.inm) { pega(s, q, n, t, "choque", nx * g * 5, nz * g * 5, 3.6, ra ? i : j); continue; } } // quien viene rodando se lleva al otro
    a.vx += nx * v * 0.5; a.vz += nz * v * 0.5; b.vx -= nx * v * 0.5; b.vz -= nz * v * 0.5;
  } }
}
/** ¿Alcanza a agarrarlo? */
const alcanza = (s, i, j, t, mas = 0) => { const p = s.players[i], q = s.players[j]; if (!q || i === j || !juega(s, j) || q.de >= 0 || t < q.su || rodando(q, t)) return 0; const dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y, r = Math.sqrt(dx * dx + dz * dz); if (r > ALCANCE + mas || dy > 1.1 || dy < -1.1) return 0; const h = TABLA[p.d >= 0 ? p.d : p.f]; return r < 0.85 + mas || dx * h.x + dz * h.z > r * 0.3 ? 9 - r : 0; };
/** A quién agarraría ahorita (−1 = a nadie): el más cerca de los que tiene enfrente. */
export function apunta(s, i, t) { let j = -1, top = 0; if (!s.maldad || !juega(s, i)) return -1; s.players.forEach((_, n) => { const v = alcanza(s, i, n, t); if (v > top) { top = v; j = n; } }); return j; }
/** ¿Puede agarrar (o soltar) ahorita? */
export const puede = (s, i, t) => { const p = s.players[i]; return s.maldad && juega(s, i) && !caido(p, t) && p.de < 0 && (p.ag >= 0 || t >= p.agR); };
function agarra(s, i, t, v) {
  const p = s.players[i]; if (!puede(s, i, t)) return; if (p.ag >= 0) return suelta(s, i, t, true); const j = Number.isInteger(v) && alcanza(s, i, v, t, TOLERA) ? v : apunta(s, i, t); if (j < 0) { p.agR = t + FALLA; return di(s, { h: "falla", key: `f${i}.${Math.round(t / 200)}`, i, t, x: corta(p.x), y: corta(p.y), z: corta(p.z) }); }
  const q = s.players[j]; if (q.ag >= 0) suelta(s, j, t, false); p.ag = j; p.agT = t + AGARRA; q.de = i; q.gu = 0; p.mal += 1; di(s, { h: "agarra", key: `a${i}.${Math.round(t / 300)}`, i, j, t, x: corta(q.x), y: corta(q.y), z: corta(q.z) });
}
/** Lo suelta. Con `jala`, lo manda para atrás de un jalón. */
function suelta(s, i, t, jala) {
  const p = s.players[i], q = s.players[p.ag]; p.ag = -1; p.agR = t + OTRA; if (!q) return; q.de = -1; q.su = t + SUELTO; if (!jala || !vivo(q)) return; const dx = p.x - q.x, dz = p.z - q.z, r = Math.sqrt(dx * dx + dz * dz) || 1; q.vx = corta((dx / r) * 7); q.vz = corta((dz / r) * 7); q.vy = 4.4; q.aire = 1; q.cl = 0; q.alto = q.y; q.ja = t + JALON; di(s, { h: "jala", key: `j${i}.${Math.round(t / 300)}`, i, j: s.players.indexOf(q), t, x: corta(q.x), y: corta(q.y), z: corta(q.z) });
}
function agarrados(s, t) {
  s.players.forEach((p, i) => { if (p.ag < 0) return; const q = s.players[p.ag], dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y; if (!vivo(p) || !vivo(q) || rodando(p, t) || rodando(q, t) || dx * dx + dz * dz > 6.5 || dy > 1.4 || dy < -1.4) return suelta(s, i, t, false); if (t >= p.agT) return suelta(s, i, t, true); const h = TABLA[p.f], x = p.x + h.x * 0.82 - q.x, z = p.z + h.z * 0.82 - q.z, r = Math.sqrt(x * x + z * z), m = Math.min(r, 0.075); if (r > 0.02) corre(q, (x / r) * m, (z / r) * m); });
}

// ---------- La cuenta ----------
/** Cuántos corren esta ronda · cuántos lugares cuentan: 3, y siempre alguien se queda fuera; en un desempate, uno. */
export const corren = (s) => s.players.filter((p) => !p.ve).length;
export const cupo = (s) => (s.duelo ? 1 : Math.max(1, Math.min(PREMIO.length, corren(s) - 1)));
export const llegaron = (s) => s.players.filter((p) => p.fin === "meta").length;
/** Los primeros en puntos. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
const da = (s, i, k, t) => { const p = s.players[i], n = s.duelo ? 1 : (PREMIO[k] ?? 0); p.lug = k + 1; p.gano = n; p.score += s.duelo ? 0 : n; if (n) p.ult = t; return n; };
/** Dónde festeja quien ya llegó: alrededor de la mesa. */
export const mirador = (k) => { const l = M.enMeta(3.4 + (k % 3) * 1.25, (k % 2 ? -1 : 1) * (2.5 + (k > 3 ? 0.9 : 0))); return { x: corta(l.x), z: corta(l.z) }; };
function llega(s, i, t) {
  const p = s.players[i], k = llegaron(s); p.fin = "meta"; p.out = t; p.llegadas += 1; p.av = M.TOTAL; const n = k < cupo(s) ? da(s, i, k, t) : 0, l = mirador(k); di(s, { h: "llega", key: `m${s.ronda}.${i}`, i, t, n, k: k + 1 }); Object.assign(p, LIMPIO, { x: l.x, z: l.z, y: M.CIMA, ag: p.ag, de: p.de });
}
/** Se acabó la ronda. Los lugares que nadie llenó son de quienes subieron más. */
function cierra(s, t) {
  s.quieta = t; for (const p of s.players) { p.re = 0; if (p.top > p.av) p.av = p.top; } const faltan = s.players.flatMap((p, i) => (!p.ve && p.in && p.fin !== "meta" ? [i] : [])).sort((a, b) => s.players[b].av - s.players[a].av || (s.players[b].out ?? t + 1) - (s.players[a].out ?? t + 1) || a - b); let k = llegaron(s);
  for (const i of faltan) { if (k < cupo(s)) da(s, i, k, t); k += 1; } for (const p of s.players) { if (!p.ve && p.in && p.out === null) p.fin = "corte"; p.out ??= t; p.d = -1; p.vx = p.vz = 0; }
  if (s.duelo) s.gana = s.players.findIndex((p) => p.gano); else if (s.ronda >= s.rondas) { const l = primeros(s); if (l.length === 1) s.gana = l[0]; } s.corte = t + (sigue(s) ? DESCANSO : ULTIMA); di(s, { h: "corta", key: `c${s.ronda}`, i: -1, t }); s.foto = Math.min(s.foto, t);
}
/** ¿Hay otra ronda? Si nadie se movió, ya no hay quien juegue. */
export const sigue = (s) => s.movio && s.gana < 0 && (s.ronda < s.rondas || primeros(s).length > 1);
function otra(s, t) {
  if (s.ronda >= s.rondas) { const l = primeros(s); s.duelo = l; s.players.forEach((p, i) => (p.ve = !l.includes(i))); }
  s.ronda += 1; s.corte = s.quieta = 0; s.movio = false; for (const p of s.players) { p.in = true; p.vuelve = false; } if (s.libre) s.libre = null; pone(s); s.sale = t + SALEN; s.wait = s.sale; s.cola = []; di(s, { h: "ronda", key: `r${s.ronda}`, i: -1, t }); s.foto = Math.min(s.foto, t);
}
/** Se lo tragó la masa. Si le quedan vidas, regresa en un momento. */
function traga(s, p, i, t, mar) {
  p.out = t; p.fin = "masa"; p.d = -1; p.y = corta(Math.max(p.y, mar - 1)); p.caidas += 1; if (s.vidas) p.vid = Math.max(0, p.vid - 1); if (p.av > p.top) p.top = p.av;
  if (regresan(s) && p.mv && !ultima(s, t) && (!s.vidas || p.vid > 0)) { p.re = t + REGRESA; seca(s, t, p.re, p.cp); const l = regreso(s, i); p.av = corta(M.avance(l.x, l.z)); }
  di(s, { h: "traga", key: `t${s.ronda}.${i}.${p.caidas}`, i, t, x: p.x, y: corta(mar), z: p.z, ...(p.re ? { n: s.vidas ? p.vid : -1, cp: p.cp } : {}) }); s.foto = Math.min(s.foto, t);
}
/** Ya pasó su ratito: otra vez a correr. */
function vuelven(s, t) { s.players.forEach((p, i) => { if (!p.re || t < p.re || !p.in) return; const l = regreso(s, i); Object.assign(p, LIMPIO, l, { av: corta(M.avance(l.x, l.z)), fin: "", out: null, re: 0, mv: 0, inm: t + NUEVO }); di(s, { h: "vuelve", key: `w${s.ronda}.${i}.${p.caidas}`, i, t, x: l.x, y: l.y, z: l.z }); s.foto = Math.min(s.foto, t); }); }
/** Un pasito de todos. */
function pasa(s, t) {
  if (s.corte) { if (t >= s.corte) { if (sigue(s)) otra(s, t); else s.until = t; } return; }
  const mar = masa(s, t), llegan = []; if (s.maldad) agarrados(s, t); cuerpos(s, t);
  s.players.forEach((p, i) => {
    if (!vivo(p) || p.ve) return; const que = anda(p, DT, t); if (que) di(s, { h: que, key: `${que}${i}.${Math.round(t / 120)}`, i, t, x: corta(p.x), y: corta(p.y), z: corta(p.z), ...(que === "pisa" ? { n: corta(p.alto - p.y) } : {}) });
    choca(s, p, i, t); rebota(s, p, i, t); if (!p.aire) { const a = M.avance(p.x, p.z); if (a > p.av) p.av = corta(a); if (!p.cp && a >= MITAD && regresan(s)) { p.cp = 1; di(s, { h: "mitad", key: `h${s.ronda}.${i}`, i, t, x: corta(p.x), y: corta(p.y), z: corta(p.z) }); } }
    for (const k of ["x", "y", "z", "vx", "vz", "vy", "alto"]) p[k] = corta(p[k]);
    if (p.y + MOJA < mar || p.y < -12) traga(s, p, i, t, mar);
    else if (!p.aire && p.y > M.CIMA - 0.3 && p.z < M.META.z1 - 0.7) llegan.push([i, (M.META.z1 - 0.7 - p.z) / Math.max(0.5, -p.vz)]);
  });
  for (const [i] of llegan.sort((a, b) => b[1] - a[1])) { llega(s, i, t); s.foto = Math.min(s.foto, t); if (llegaron(s) >= cupo(s) && !s.libreMasa) return cierra(s, t); }
  if (!s.libreMasa && s.players.every((p) => (!vivo(p) && !(p.re && p.in)) || p.ve)) cierra(s, t);
}
/** ¿Qué pasaría si hace eso? Corre a esa persona sola `ms` milisegundos con ese rumbo (y brincando al salir si `g`). Es la misma cuenta: la usan los que juegan solos y la entrada. */
export function ensaya(s, i, t, d, g, ms, luego = d) {
  const falso = { ...s, hechos: [], players: s.players.slice() }, p = { ...s.players[i], d, ...(g && !s.players[i].aire ? { gu: t + GUARDA } : {}) }, golpes = p.golpes; falso.players[i] = p; let cayo = false;
  for (let k = 0; k < ms; k += PASO) { t += PASO; if (k > 220) p.d = luego; anda(p, DT, t); choca(falso, p, i, t); rebota(falso, p, i, t); if (p.golpes > golpes || p.y < masa(s, t) - MOJA) return { p, golpe: k, cayo: p.golpes === golpes }; } return { p, golpe: 0, cayo };
}
function hace(s, m, t) {
  const p = s.players[m.i]; if (!juega(s, m.i) || s.corte) return; if (m.d >= 0) { s.movio = true; p.mv = 1; } p.d = m.d;
  if (m.g) { if (p.de >= 0) s.players[p.de].agT -= ZAFA; else if (aprieta(p, t)) di(s, { h: "clava", key: `v${m.i}.${Math.round(t / 200)}`, i: m.i, t, x: corta(p.x), y: corta(p.y), z: corta(p.z) }); } // agarrado: picarle a Brincar te zafa antes
  if (m.a) agarra(s, m.i, t, m.v);
}
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya + PASO <= Math.min(hasta, s.until)) { const t = s.ya + PASO; if (t >= s.wait && !s.corte) vuelven(s, t); while (s.cola.length && s.cola[0].t <= t) { const m = s.cola.shift(); if (t >= s.wait) hace(s, m, t); } s.ya = t; if (t >= s.wait) pasa(s, t); }
  if (s.hechos.length && s.hechos[0].t < s.ya - BORRA) s.hechos = s.hechos.filter((h) => h.t > s.ya - BORRA);
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], puede = () => juega(s, seat) || Boolean(p.re && p.in && now >= p.re); /* la sala cuenta `GRACIA` atrás: los primeros pasos de quien regresa sí valen */ if (!p || s.phase !== "play" || !puede() || s.corte || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (s.phase !== "play" || !puede()) return false; const antes = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, p.re, antes, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (s.cola.length > 400) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1 } : {}), ...(data.a === 1 && s.maldad ? { a: 1, ...(Number.isInteger(data.v) && data.v >= 0 && data.v < s.players.length ? { v: data.v } : {}) } : {}) }); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → play (con sus rondas) → fin → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.foto, s.until + GRACIA) : s.until; }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.phase = "play"; s.at = s.ya = s.sale = now; s.wait = 0; s.until = NUNCA; s.foto = now + LATIDO; s.cola = []; s.hechos = []; return; }
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now < s.until + GRACIA) return; if (s.gana < 0) s.gana = orden(s)[0].seat; s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; return; }
  for (const p of s.players) { p.vuelve = false; p.in = true; } s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). La masa y las trampas también se quedan donde estaban. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) for (const q of ["k", "inm", "gu", "co", "ult", "pa", "ja", "agT", "agR", "su", "re"]) if (p[q]) p[q] += k; for (const h of s.hechos) h.t += k; if (s.baja) { s.baja.de += k; s.baja.a += k; } for (const q of ["corte", "quieta"]) if (s[q]) s[q] += k; for (const q of ["at", "ya", "sale", ...(s.until < NUNCA ? ["until"] : [])]) s[q] += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); if (s.phase !== "play") return; const k = d + SIGUE; s.cola = []; for (const p of s.players) { if (p.out === null) p.d = -1; p.gu = 0; } const antes = s.wait > s.ya ? s.wait - s.ya : 0; corre(k); s.wait = s.ya + antes; s.foto = s.wait + LATIDO;
}
/** Si después de un sacrificio queda uno solo, sigue corriendo: todavía tiene que llegar. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Más puntos; con los mismos (del 2.º para abajo), quien llegó más veces y quien juntó sus puntos primero. */
const orden = (s) => s.players.map((p, seat) => ({ p, seat })).sort((a, b) => (b.seat === s.gana) - (a.seat === s.gana) || b.p.score - a.p.score || b.p.llegadas - a.p.llegadas || a.p.ult - b.p.ult || a.seat - b.seat);
/** Quién va adelante ahorita en la carrera: para la cámara del stream y los lugares de la pantalla. */
export const carrera = (s) => s.players.flatMap((p, i) => (p.ve || !p.in ? [] : [i])).sort((a, b) => { const x = s.players[a], y = s.players[b]; return (y.fin === "meta") - (x.fin === "meta") || (x.fin === "meta" ? x.lug - y.lug : 0) || vivo(y) - vivo(x) || y.av - x.av || a - b; });
export function places(s) { if (!s.over) return null; return orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.p.score })); }
