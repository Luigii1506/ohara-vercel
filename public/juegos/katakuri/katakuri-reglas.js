// Reglas de «La subida de Katakuri» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es Slime Climb de Fall Guys (medido de su video, slime.mp4) en Totto Land: Katakuri convirtió la torre de dulces en mochi, la masa sube desde abajo y todos corren a la mesa de la merienda. De 2 a 8.
//   · Se corre y hay UN botón: Brincar. Ocho carriles en zigzag (katakuri-mapa.js), cada uno con su trampa: rebotes · puños de Haki · donas que bajan rodando · escalones con puños · torres de donas · rollos que giran · brazos sobre caramelo
//     · el final, angosto y resbaloso, con donas colgadas.
//   · Lo que te pega te avienta (`TUMBA`), no te saca. Si caes a un carril de abajo, sigues desde ahí. Solo la MASA te saca de esa ronda: porque te alcanzó o porque caíste al vacío.
//   · Cuentan los primeros que lleguen (`cupo`: 3, y siempre alguien se queda fuera): 3, 2 y 1 puntos. Si no llegan tantos, cuenta quien haya subido más: así ninguna ronda se queda sin ganador.
//   · Son `rondas` (1 a 5), cada una un poco más rápida. Empate en primer lugar = corren solo ellos desde media torre: nunca hay empate.
//   · Las trampas solo dependen de la hora y nadie choca con nadie: cada quien corre su propia carrera y el internet de otro no te afecta. Nada al azar a media partida: gana quien mejor cruza.
//   · Sacrificio: los dos que vuelan regresan en la ronda siguiente.
//
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–63 o −1, g: 1 = brincar }. La sala lo forma en `cola` y cuenta `GRACIA` atrás; `cuenta` da lo MISMO en la sala y en cada teléfono.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
import * as M from "./katakuri-mapa.js";
export const KEY = "katakuri", MIN = 2, MAX = 8, REGRESAN = true, RUMBOS = 64;
/** Correr (m/s), qué tan rápido arranca y frena (en el piso, en el caramelo, en el aire y rodando), la gravedad, el brinco y el mochi que rebota. */
export const VEL = 6.2, ACEL = 62, FRENA = 55, ACEL_R = 15, FRENA_R = 5, AIRE = 21, RUEDA_F = 7, G = 27, BRINCO = 8.9, BOTA = 13.6;
/** Lo que perdona (ms): brincar poquito después de salirte de la orilla y apretar poquito antes de caer. */
export const COYOTE = 90, GUARDA = 130;
/** Un golpe: cuánto ruedas, y cuánto parpadeas después sin que te peguen. */
export const TUMBA = 700, INMUNE = 900;
/** Cuánto te puede tapar la masa antes de tragarte. */
export const MOJA = 0.34;
export const PREMIO = [3, 2, 1], RONDAS = [1, 2, 3, 5], RONDAS_YA = 2;
/** La entrada: la torre con el nombre · Katakuri y su merienda · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 3400, katakuri: 4600, muestra: 8400 }, INTRO = TOMAS.lugar + TOMAS.katakuri + TOMAS.muestra;
export const SALEN = 3000, DESCANSO = 5200, ULTIMA = 2600, FIN = 4200, SIGUE = 2600, NUNCA = 9e15;
/** Cada cuánto se cuenta (ms), cuánto espera la sala, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 20, GRACIA = 380, ATRAS = 380, LATIDO = 500;
const BORRA = 1900, DT = PASO / 1000;

/** masa = en cuántos segundos llega a la cima · ritmo = qué tan seguido va todo · cada = cada cuánto baja una dona (s) · torres, brazos = cuántos hay. */
export const NIVEL = {
  1: { masa: 118, ritmo: 1.3, cada: 2.1, torres: 4, brazos: 3 },
  2: { masa: 96, ritmo: 1.08, cada: 1.6, torres: 5, brazos: 4 },
  3: { masa: 82, ritmo: 0.94, cada: 1.3, torres: 6, brazos: 4 },
  4: { masa: 70, ritmo: 0.82, cada: 1.08, torres: 7, brazos: 5 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1000) / 1000, largo = (x, z) => Math.sqrt(x * x + z * z);
/** Rumbo → hacia dónde. 0 = +x, 16 = +z, 32 = −x, 48 = −z (torre arriba). Redondeada: igual en todos los navegadores. */
const TABLA = Array.from({ length: RUMBOS }, (_, d) => ({ x: Math.round(Math.cos((d / RUMBOS) * Math.PI * 2) * 1e6) / 1e6, z: Math.round(Math.sin((d / RUMBOS) * Math.PI * 2) * 1e6) / 1e6 }));
export const hacia = (d) => TABLA[((d % RUMBOS) + RUMBOS) % RUMBOS];
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
export const rodando = (p, t) => t < p.k;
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
export const masa = (s, t) => (s.libreMasa ? -9 : M.masa(s.corte && t > s.quieta ? (s.quieta - s.sale) / 1000 : seg(s, t), lleno(s), s.duelo ? 10.4 : -2.6));

// ---------- Moverse ----------

/** Un pasito de una persona. Regresa "pisa" si acaba de caer. */
function anda(p, dt, t) {
  const tumbado = t < p.k, d = tumbado || p.d < 0 ? null : TABLA[p.d], caramelo = !p.aire && M.resbala(p.x, p.z), a = (tumbado ? (p.aire ? 1 : RUEDA_F) : p.aire ? (d ? AIRE : 7) : caramelo ? (d ? ACEL_R : FRENA_R) : d ? ACEL : FRENA) * dt;
  { const qx = d ? d.x * VEL : 0, qz = d ? d.z * VEL : 0, ex = qx - p.vx, ez = qz - p.vz, l = largo(ex, ez); if (l <= a) { p.vx = qx; p.vz = qz; } else { p.vx += (ex * a) / l; p.vz += (ez * a) / l; } } if (d) p.f = p.d;
  const c = M.CUERPO, alto = p.y + (p.aire ? 0.12 : M.ESCALON); let vz = p.vz; if (!p.aire) vz += M.arrastra(p.x, p.z, p.y);
  // las paredes: primero de un lado y luego del otro, así te resbalas por ellas
  let x = p.x + p.vx * dt; if (M.suelo(x + (p.vx > 0 ? c : -c), p.z) > alto && p.vx) { x = p.x; p.vx = 0; } let z = p.z + vz * dt; if (M.suelo(x, z + (vz > 0 ? c : -c)) > alto && vz) { z = p.z; p.vz = 0; }
  // la orilla de crema: caminando no te caes por ella y rodando te detiene; en el aire, solo las rejas de las vueltas
  if (!p.aire) { const o = { x, z }; M.orilla(o, p.y); if (tumbado) { if (o.x !== x) p.vx *= -0.3; if (o.z !== z) p.vz *= -0.3; } x = o.x; z = o.z; } else { const o = { x, z }; if (M.reja(o, p.y)) { x = o.x; z = o.z; if (tumbado) { p.vx *= 0.5; p.vz *= 0.5; } } } p.x = x; p.z = z; const y = M.suelo(x, z);
  if (!p.aire) { if (y >= p.y - 0.3) { p.y = y; p.co = t + COYOTE; } else { p.aire = 1; p.vy = 0; } }
  if (!tumbado && p.gu >= t && (!p.aire || p.co >= t)) { p.vy = BRINCO; p.aire = 1; p.gu = 0; p.co = 0; p.alto = p.y; return "salta"; }
  if (!p.aire) return ""; p.vy -= G * dt; if (p.vy < -20) p.vy = -20; const y0 = p.y; p.y += p.vy * dt; if (p.y > p.alto) p.alto = p.y;
  if (p.vy <= 0 && p.y <= y && y0 >= y - 0.45) { p.y = y; p.vy = 0; p.aire = 0; p.co = t + COYOTE; return "pisa"; } return "";
}
/** Dónde se ve a esa hora (entre pasitos). */
export function donde(s, i, t) { const p = s.players[i]; if (s.phase !== "play" || t <= s.ya || p.out !== null || !p.in) return p; const o = { ...p }; anda(o, Math.min(t - s.ya, PASO) / 1000, t); return o; }

const nuevo = () => ({ in: true, out: null, vuelve: false, ve: false, score: 0, ult: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, aire: 0, d: -1, f: 0, k: 0, inm: 0, gu: 0, co: 0, alto: 0, av: 0, fin: "", lug: 0, gano: 0, golpes: 0, llegadas: 0, q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, rondas = RONDAS.includes(options?.rondas) ? options.rondas : RONDAS_YA;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, rondas, ronda: 1, mapa: 0, sale: now + INTRO, corte: 0, quieta: 0, duelo: null, gana: -1, movio: false, wait: 0, foto: 0, ya: now, cola: [], hechos: [], rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  s.mapa = Math.floor(next(s) * 2 ** 31); pone(s); return s;
}
/** Todos a la salida, parejos; en cada ronda, en otro orden. En el desempate salen de media torre. */
function pone(s) {
  const l = s.players.flatMap((p, i) => (p.ve ? [] : [i])), n = l.length; l.forEach((i, k) => { const p = s.players[i], j = (k + s.ronda - 1) % n, q = n < 2 ? 0 : (j / (n - 1) - 0.5) * Math.min(4.3, 0.95 * (n - 1)), de = s.duelo ? { x: M.xDe(4, 0.6), z: M.zDe(4) } : { x: -M.L - 2.6, z: 0 }; Object.assign(p, { x: corta(de.x), z: corta(de.z + q), y: M.suelo(de.x, de.z + q), vx: 0, vz: 0, vy: 0, aire: 0, d: -1, f: 0, k: 0, inm: 0, gu: 0, co: 0, alto: 0, av: 0, fin: "", lug: 0, gano: 0, out: null }); });
  s.players.filter((p) => p.ve).forEach((p, k) => { const l = mirador(k); Object.assign(p, { x: l.x, z: l.z, y: M.CIMA, vx: 0, vz: 0, vy: 0, aire: 0, d: -1, k: 0, inm: 0, fin: "mira", lug: 0, gano: 0, out: s.ya }); });
}
const di = (s, h) => s.hechos.push(h);

// ---------- Lo que pega ----------
/** Sale volando: `vx, vz` = para dónde. */
function pega(s, p, i, t, k, vx, vz, vy, id) { p.vx = corta(vx); p.vz = corta(vz); p.vy = vy; p.aire = 1; p.alto = p.y; p.k = t + TUMBA; p.inm = p.k + INMUNE; p.gu = 0; p.golpes += 1; di(s, { h: "pega", key: `e${i}.${Math.round(t / 500)}`, i, t, k, id, x: corta(p.x), y: corta(p.y), z: corta(p.z) }); }
function choca(s, p, i, t) {
  const e = seg(s, t), c = M.CUERPO, k = p.x <= M.L && p.x >= -M.L ? M.carrilEn(p.z) : -1; if (k < 0) return; const libre = t < p.inm;
  for (const o of trampas(s)) {
    if (o.k !== k) continue;
    if (o.t === "puno") {
      const dx = p.x - o.x, w = M.PUNO.w + c; if (dx > w || dx < -w || p.y > o.y + M.PUNO.h || p.y < o.y - 1) continue; const q = M.puno(o, e), dz = p.z - o.z - q.e - c; if (dz >= 0 || q.e <= 0) continue;
      if (q.va && !libre) { pega(s, p, i, t, "puno", dx * 1.5, 9, 4.6, o.id); return; }
      const lado = w - Math.abs(dx); if (lado < -dz) p.x = o.x + (dx < 0 ? -w : w); else p.z = o.z + q.e + c; // guardado o quieto = una pared
    } else if (libre) continue;
    else if (o.t === "ruedas") { for (const [n, x, y, z] of M.ruedas(o, e)) { const dx = p.x - x, dz = p.z - z; if (dz > M.RUEDA.w + c * 0.7 || dz < -M.RUEDA.w - c * 0.7) continue; const dy = p.y + 0.45 - y - M.RUEDA.r; if (dx * dx + dy * dy < (M.RUEDA.r + c * 0.6) ** 2) { pega(s, p, i, t, "rueda", -8.4, dz * 2.4, 5.2, n); return; } } }
    else if (o.t === "torre") { if (p.y > o.y + M.TORRE.h) continue; const q = M.torre(o, e), dx = p.x - o.x, dz = p.z - q.z, l2 = dx * dx + dz * dz, m = M.TORRE.r + c * 0.8; if (l2 < m * m) { const l = Math.sqrt(l2) || 1; pega(s, p, i, t, "torre", (dx / l) * 5.4, (dz / l) * 3.6 + q.v * 2.6, 4, o.id); return; } }
    else if (o.t === "brazo") {
      const dx = p.x - o.x, dz = p.z - o.z, l2 = dx * dx + dz * dz; if (l2 > 5.2 || p.y > o.y + 1.5) continue; const a = M.brazo(o, e), u = dx * a.x + dz * a.z, w = dz * a.x - dx * a.z, m = M.BRAZO.r + c * 0.75, poste = M.BRAZO.poste + c;
      if (p.y < o.y + M.BRAZO.h && u < M.BRAZO.l + m && u > -M.BRAZO.l - m && w < m && w > -m && l2 > 0.3) { const g = (u > 0 ? 1 : -1) * o.s; pega(s, p, i, t, "brazo", -a.z * g * 7.2, a.x * g * 7.2, 4.8, o.id); return; }
      if (l2 < poste * poste) { const l = Math.sqrt(l2) || 1; p.x = o.x + (dx / l) * poste; p.z = o.z + (dz / l) * poste; }
    } else if (o.t === "dona") { const q = M.dona(o, e), dx = p.x - o.x, dz = p.z - q.z, m = M.DONA.r + c * 0.75, dy = p.y + 0.5 - q.y; if (dx * dx + dz * dz + dy * dy * 0.6 < m * m) { pega(s, p, i, t, "dona", dx * 3, (q.v < 0 ? -1 : 1) * 9, 4.4, o.id); return; } }
  }
}
/** El mochi que rebota: se pisa y te avienta para arriba. */
function rebota(s, p, i, t) { if (p.aire && p.vy > 0) return; for (const o of M.REBOTES) { const dx = p.x - o.x, dz = p.z - o.z; if (dx * dx + dz * dz < M.REBOTE.r * M.REBOTE.r && p.y < o.y + 0.3 && p.y > o.y - 0.3) { p.vy = BOTA; p.aire = 1; p.co = 0; p.gu = 0; p.alto = p.y; p.y = o.y + 0.31; di(s, { h: "bota", key: `b${i}.${Math.round(t / 300)}`, i, t, x: corta(o.x), y: corta(o.y), z: corta(o.z) }); return; } } }

// ---------- La cuenta ----------
/** Cuántos corren esta ronda · cuántos lugares cuentan: 3, y siempre alguien se queda fuera; en un desempate, uno. */
export const corren = (s) => s.players.filter((p) => !p.ve).length;
export const cupo = (s) => (s.duelo ? 1 : Math.max(1, Math.min(PREMIO.length, corren(s) - 1)));
export const llegaron = (s) => s.players.filter((p) => p.fin === "meta").length;
/** Los primeros en puntos. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
const da = (s, i, k, t) => { const p = s.players[i], n = s.duelo ? 1 : (PREMIO[k] ?? 0); p.lug = k + 1; p.gano = n; p.score += s.duelo ? 0 : n; if (n) p.ult = t; return n; };
/** Dónde festeja quien ya llegó: alrededor de la mesa. */
export const mirador = (k) => ({ x: corta(-M.L - 3.4 - (k % 3) * 1.25), z: corta(M.ZF + (k % 2 ? -1 : 1) * (2.5 + (k > 3 ? 0.9 : 0))) });
function llega(s, i, t) {
  const p = s.players[i], k = llegaron(s); p.fin = "meta"; p.out = t; p.llegadas += 1; p.av = M.TOTAL; const n = k < cupo(s) ? da(s, i, k, t) : 0, l = mirador(k); di(s, { h: "llega", key: `m${s.ronda}.${i}`, i, t, n, k: k + 1 }); Object.assign(p, { x: l.x, z: l.z, y: M.CIMA, vx: 0, vz: 0, vy: 0, aire: 0, d: -1, k: 0 });
}
/** Se acabó la ronda. Los lugares que nadie llenó son de quienes subieron más. */
function cierra(s, t) {
  s.quieta = t; const faltan = s.players.flatMap((p, i) => (!p.ve && p.in && p.fin !== "meta" ? [i] : [])).sort((a, b) => s.players[b].av - s.players[a].av || (s.players[b].out ?? t + 1) - (s.players[a].out ?? t + 1) || a - b); let k = llegaron(s);
  for (const i of faltan) { if (k < cupo(s)) da(s, i, k, t); k += 1; } for (const p of s.players) { if (!p.ve && p.in && p.out === null) p.fin = "corte"; p.out ??= t; p.d = -1; p.vx = p.vz = 0; }
  if (s.duelo) s.gana = s.players.findIndex((p) => p.gano); else if (s.ronda >= s.rondas) { const l = primeros(s); if (l.length === 1) s.gana = l[0]; } s.corte = t + (sigue(s) ? DESCANSO : ULTIMA); di(s, { h: "corta", key: `c${s.ronda}`, i: -1, t }); s.foto = Math.min(s.foto, t);
}
/** ¿Hay otra ronda? Si nadie se movió, ya no hay quien juegue. */
export const sigue = (s) => s.movio && s.gana < 0 && (s.ronda < s.rondas || primeros(s).length > 1);
function otra(s, t) {
  if (s.ronda >= s.rondas) { const l = primeros(s); s.duelo = l; s.players.forEach((p, i) => (p.ve = !l.includes(i))); }
  s.ronda += 1; s.corte = s.quieta = 0; s.movio = false; for (const p of s.players) { p.in = true; p.vuelve = false; } if (s.libre) s.libre = null; pone(s); s.sale = t + SALEN; s.wait = s.sale; s.cola = []; di(s, { h: "ronda", key: `r${s.ronda}`, i: -1, t }); s.foto = Math.min(s.foto, t);
}
/** Un pasito de todos. */
function pasa(s, t) {
  if (s.corte) { if (t >= s.corte) { if (sigue(s)) otra(s, t); else s.until = t; } return; }
  const mar = masa(s, t), llegan = [];
  s.players.forEach((p, i) => {
    if (!vivo(p) || p.ve) return; const que = anda(p, DT, t); if (que) di(s, { h: que, key: `${que}${i}.${Math.round(t / 120)}`, i, t, x: corta(p.x), y: corta(p.y), z: corta(p.z), ...(que === "pisa" ? { n: corta(p.alto - p.y) } : {}) });
    choca(s, p, i, t); rebota(s, p, i, t); if (!p.aire) { const a = M.avance(p.x, p.z); if (a > p.av) p.av = corta(a); }
    for (const k of ["x", "y", "z", "vx", "vz", "vy", "alto"]) p[k] = corta(p[k]);
    if (p.y + MOJA < mar || p.y < -12) { p.out = t; p.fin = "masa"; p.d = -1; p.y = corta(Math.max(p.y, mar - 1)); di(s, { h: "traga", key: `t${s.ronda}.${i}`, i, t, x: p.x, y: corta(mar), z: p.z }); s.foto = Math.min(s.foto, t); }
    else if (!p.aire && p.x < -M.L - 0.7 && p.y > M.CIMA - 0.3) llegan.push([i, (-M.L - 0.7 - p.x) / Math.max(0.5, -p.vx)]);
  });
  for (const [i] of llegan.sort((a, b) => b[1] - a[1])) { llega(s, i, t); s.foto = Math.min(s.foto, t); if (llegaron(s) >= cupo(s) && !s.libreMasa) return cierra(s, t); }
  if (!s.libreMasa && s.players.every((p) => !vivo(p) || p.ve)) cierra(s, t);
}
/** ¿Qué pasaría si hace eso? Corre a esa persona sola `ms` milisegundos con ese rumbo (y brincando al salir si `g`). Es la misma cuenta: la usan los que juegan solos y la entrada. */
export function ensaya(s, i, t, d, g, ms, luego = d) {
  const falso = { ...s, hechos: [], players: s.players.slice() }, p = { ...s.players[i], d, ...(g ? { gu: t + GUARDA } : {}) }, golpes = p.golpes; falso.players[i] = p; let cayo = false;
  for (let k = 0; k < ms; k += PASO) { t += PASO; if (k > 220) p.d = luego; anda(p, DT, t); choca(falso, p, i, t); rebota(falso, p, i, t); if (p.golpes > golpes || p.y < masa(s, t) - MOJA) return { p, golpe: k, cayo: p.golpes === golpes }; } return { p, golpe: 0, cayo };
}
function hace(s, m, t) { const p = s.players[m.i]; if (!juega(s, m.i) || s.corte) return; if (m.d >= 0) s.movio = true; p.d = m.d; if (m.g) p.gu = t + GUARDA; }
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya + PASO <= Math.min(hasta, s.until)) { const t = s.ya + PASO; while (s.cola.length && s.cola[0].t <= t) { const m = s.cola.shift(); if (t >= s.wait) hace(s, m, t); } s.ya = t; if (t >= s.wait) pasa(s, t); }
  if (s.hechos.length && s.hechos[0].t < s.ya - BORRA) s.hechos = s.hechos.filter((h) => h.t > s.ya - BORRA);
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !juega(s, seat) || s.corte || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (s.phase !== "play" || !juega(s, seat)) return false; const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (s.cola.length > 400) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1 } : {}) }); return true;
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
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) for (const q of ["k", "inm", "gu", "co", "ult"]) if (p[q]) p[q] += k; for (const h of s.hechos) h.t += k; for (const q of ["corte", "quieta"]) if (s[q]) s[q] += k; for (const q of ["at", "ya", "sale", ...(s.until < NUNCA ? ["until"] : [])]) s[q] += k; };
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
