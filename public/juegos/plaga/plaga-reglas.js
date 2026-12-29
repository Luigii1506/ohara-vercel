// Reglas de «La plaga de Queen» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// De 4 a 8 personas en el escenario de Queen, en Onigashima. Unos empiezan infectados: a quien tocan se congela, le salen cuernos de hielo y también persigue.
//   · SIEMPRE 4 rondas de `dura` segundos. En la partida a TODOS les toca empezar infectados UNA vez (`reparte`): con 4, uno por ronda; con 8, dos.
//   · Se camina y hay UN botón. Sano = Empujar (al infectado para quitártelo de encima, o a tu amigo para que lo agarren a él). Infectado = Lanzarte (llega más
//     lejos que caminando; si fallas te resbalas).
//   · PUNTOS, nada más dos cosas: +1 a cada sano cada vez que alguien cae (por eso conviene que caigan los demás), +2 a quien contagia.
//   · Medicina de Chopper: a un sano lo protege de UN contagio; a un infectado lo cura. Solo cae cuando hay 2 infectados o más: nunca se quedan sin infectados.
//   · La orilla se va congelando (`cierra`): cada vez hay menos lugar para correr. Los bloques de hielo no se atraviesan.
//   · GANA QUIEN TENGA MÁS PUNTOS: el marcador es el resultado. Empate en primer lugar = una ronda más: los empatados sanos y todos los demás infectados;
//     el último sano se lleva 1 punto. Si se acaba el tiempo, se lo lleva quien estuvo sano más tiempo en la partida.
//   · Sacrificio: los dos que vuelan regresan en la ronda que sigue.
//
// Nadie manda su posición ni a quién tocó: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = el botón }. La sala lo forma en `cola` y espera `GRACIA`
// antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono. Lo que falta (`rng`, `orden`, `prox`) nunca sale en `view`.
// Que un contagio se sienta justo: caminando hay que estar pegados `ROCE` ms seguidos (no basta un brinco del internet) y Lanzarse avisa `AMAGO` ms antes de salir.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "plaga", MIN = 4, MAX = 8, REGRESAN = true, RONDAS = 4;
export const RUMBOS = 32, VEL = 4.2;
/** Lo que mide cada quien contra el hielo; de qué tan cerca contagia caminando y lanzándose; de qué tan cerca se agarra la medicina. */
export const CUERPO = 0.4, TOCA = 0.82, TOCA_SALTO = 0.98, AGARRA = 0.95, ROCE = 100;
/** Empujar: hasta dónde llega enfrente y a los lados, qué tan lejos manda, cuánto vuela, cuánto queda mareado, cuánto después no lo pueden volver a empujar, cada cuánto se puede. */
export const ALCANCE = 1.65, PEGADO = 1.05, EMPUJE = 2.6, VUELO = 380, MAREO = 850, INMUNE = 1300, ENFRIA = 1500, QUIETO = 180;
/** Lanzarse: se agacha, sale, y si no agarró a nadie se resbala; cada cuánto se puede (desde que empezó). */
export const AMAGO = 150, SALTO = 250, RESBALA = 700, OTRA = 1900;
/** Quien cae tarda esto en levantarse infectado; quien contagia se queda abrazándolo un momento. */
export const CAE = 1700, ABRAZO = 450;
/** La entrada: el concierto con el nombre · Queen y su «nuevo éxito» · una jugada de muestra. */
export const TOMAS = { lugar: 2600, queen: 3400, muestra: 7600 }, INTRO = TOMAS.lugar + TOMAS.queen + TOMAS.muestra;
/** Antes de cada ronda se ve quién empieza infectado · al acabar, quién aguantó. Los infectados salen `VENTAJA` ms después que los sanos. */
export const LISTA = 3400, FIN = 3000, EMPATE = 4600, DUELO = 30_000, VENTAJA = 900, SIGUE = 2600;
/** La medicina tarda en caer; los teléfonos lo saben `PREVIO` antes. */
export const BAJA = 1500, PREVIO = 600;
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 350;
const BORRA = 1800;

/** r = el escenario con 4 y con 8 · dura = s · sano, malo = a qué parte de `VEL` corre cada quien · salto = hasta dónde se lanza · hielos = bloques · cierra = a qué parte del
 *  tamaño acaba · medicina = cuántas por ronda (0.4 = a veces) · patina = qué tanto obedece el piso (1 = de inmediato). */
export const NIVEL = {
  1: { r: [8.2, 10.4], dura: 35, sano: 1.04, malo: 0.98, salto: 2.3, hielos: 5, cierra: 0.86, medicina: 2, patina: 1 },
  2: { r: [8.2, 10.4], dura: 35, sano: 1, malo: 1, salto: 2.7, hielos: 5, cierra: 0.76, medicina: 1, patina: 1 },
  3: { r: [8, 10], dura: 35, sano: 1, malo: 1.03, salto: 2.9, hielos: 7, cierra: 0.62, medicina: 1, patina: 1 },
  4: { r: [8.2, 10.2], dura: 35, sano: 1, malo: 1.03, salto: 2.9, hielos: 6, cierra: 0.64, medicina: 0.4, patina: 0.2 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), corta = (n) => Math.round(n * 1000) / 1000, sube = (t) => Math.ceil(t / PASO) * PASO;
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
/** Empujado y mareado · cayendo (se está volviendo infectado) · no puede moverse. */
export const tirado = (p, t) => Boolean(p.k && t < p.k.u), cayendo = (p, t) => p.malo && t < p.cae, atado = (p, t) => tirado(p, t) || cayendo(p, t) || t < p.quieto;
/** ¿Ya puede contagiar? */
export const contagia = (p, t) => vivo(p) && p.malo && t >= p.cae && !tirado(p, t);
export const sanos = (s) => s.players.filter((p) => vivo(p) && !p.malo).length;
/** De qué tamaño es el escenario a esa hora: los primeros segundos completo y luego se va congelando desde la orilla. */
export function radio(s, t) {
  if (s.phase !== "play") return s.phase === "fin" ? s.rf : s.r; const c = NIVEL[s.level].cierra, a = s.at + 6000, b = s.at + (s.duelo ? 18_000 : NIVEL[s.level].dura * 1000 - 5000), u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return s.r * (1 - (1 - (s.duelo ? Math.min(c, 0.55) : c)) * u);
}
/** Lo saca del hielo y lo deja dentro del escenario. */
function fuera(s, x, z, r) {
  for (const h of s.hielos) { const dx = x - h.x, dz = z - h.z, l = Math.hypot(dx, dz), m = h.r + CUERPO; if (l < m) { const k = l > 0.001 ? m / l : 0; x = k ? h.x + dx * k : h.x + m; z = k ? h.z + dz * k : h.z; } }
  const l = Math.hypot(x, z), m = r - 0.3; return l > m ? { x: (x * m) / l, z: (z * m) / l } : { x, z };
}
/** A qué velocidad se va moviendo desde `p.t` (nada cambia a medio paso). */
function lleva(s, p) {
  if (p.s) { const b = p.s; if (p.t < b.b) return { x: 0, z: 0 }; const v = p.t < b.c ? (NIVEL[s.level].salto * 1000) / SALTO : 2.2 * Math.max(0, 1 - (p.t - b.c) / 420); return { x: b.dx * v, z: b.dz * v }; }
  return atado(p, p.t) ? { x: 0, z: 0 } : { x: p.vx, z: p.vz };
}
/** ¿Dónde está a esa hora? La misma cuenta para todos. Solo adelanta un poco desde lo último contado (`cuenta` lo va dejando al día cada `PASO`). */
export function donde(s, p, t) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (t <= p.t || s.phase !== "play") return { x: p.x, z: p.z }; const v = lleva(s, p), m = Math.min(t - p.t, 120) / 1000; return fuera(s, p.x + v.x * m, p.z + v.z * m, radio(s, t));
}
function clava(s, p, t) { if (t <= p.t) return; const o = donde(s, p, t); p.x = o.x; p.z = o.z; p.t = t; }
/** Hacia dónde quiere ir y a qué velocidad. En Extremo el piso patina: tarda en obedecer. */
function apunta(s, p, k = 1) { const c = NIVEL[s.level], v = p.d < 0 ? 0 : VEL * (p.malo ? c.malo : c.sano), h = p.d < 0 ? { x: 0, z: 0 } : hacia(p.d); if (atado(p, p.t) || p.s) { p.vx = p.vz = 0; return; } p.vx += (h.x * v - p.vx) * k; p.vz += (h.z * v - p.vz) * k; if (Math.abs(p.vx) + Math.abs(p.vz) < 0.02) p.vx = p.vz = 0; }

const nuevo = () => ({ in: true, out: null, vuelve: false, score: 0, malo: false, cae: 0, esc: false, x: 0, z: 0, vx: 0, vz: 0, t: 0, d: -1, f: 8, k: null, s: null, g: 0, w: null, quieto: 0, inm: 0, roce: null, q: 0, con: 0, emp: 0, sano: 0 });
/** Quién empieza infectado en cada ronda: revueltos, y a todos les toca una vez. Con 5: 2, 1, 1, 1 · con 6: 2, 2, 1, 1 · con 8: 2, 2, 2, 2. */
function reparte(s, n) { const l = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return Array.from({ length: RONDAS }, (_, r) => l.filter((_, i) => i % RONDAS === r)); }
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, r: tamano(level, count), rf: 0, ronda: 0, duelo: 0, wait: 0, foto: 0, ya: now, jugado: false, malos: [], hielos: [], med: null, cola: [], hechos: [], aguanto: [], rng: seed >>> 0, sig: 1, orden: [], prox: 0, faltan: 0, players: Array.from({ length: count }, nuevo) };
  s.rf = s.r; s.orden = reparte(s, count); coloca(s, now, []); return s;
}
export const tamano = (level, n) => { const [a, b] = NIVEL[level].r; return corta(a + ((b - a) * (Math.max(4, n) - 4)) / 4); };
const di = (s, h) => s.hechos.push(h);

/** Cada quien a su lugar: los infectados al centro, los sanos alrededor; y los bloques de hielo donde no estorben a nadie. */
function coloca(s, now, malos) {
  const n = s.players.length, dentro = s.players.flatMap((p, i) => (p.in ? [i] : [])), buenos = dentro.filter((i) => !malos.includes(i)), giro = next(s) * Math.PI * 2, corre = Math.floor(next(s) * Math.max(1, buenos.length));
  s.malos = malos; s.hechos = []; s.cola = []; s.med = null; s.aguanto = []; s.rf = s.r;
  const pon = (i, x, z) => { const p = s.players[i]; Object.assign(p, { x: corta(x), z: corta(z), vx: 0, vz: 0, t: now, d: -1, f: rumbo(-x || 0.01, -z || 0.01), k: null, s: null, g: 0, w: null, quieto: 0, inm: 0, roce: null, esc: false, malo: malos.includes(i), cae: 0 }); };
  buenos.forEach((i, k) => { const a = giro + ((k + corre) / Math.max(1, buenos.length)) * Math.PI * 2; pon(i, Math.cos(a) * s.r * 0.66, Math.sin(a) * s.r * 0.66); });
  malos.forEach((i, k) => { const a = (k / malos.length) * Math.PI * 2, l = malos.length > 1 ? Math.min(1.9, 1.05 * Math.max(1, malos.length / 2)) : 0; /* de lado a lado: que se vean todos */ pon(i, Math.cos(a) * l, Math.sin(a) * l); if (l) s.players[i].f = rumbo(Math.cos(a), Math.sin(a)); else s.players[i].f = 8; });
  s.hielos = []; const c = NIVEL[s.level], cuantos = c.hielos + (n > 5 ? 1 : 0) + (n > 7 ? 1 : 0);
  for (let j = 0; j < 260 && s.hielos.length < cuantos; j++) {
    const a = next(s) * Math.PI * 2, l = s.r * (0.26 + next(s) * 0.5), h = { x: corta(Math.cos(a) * l), z: corta(Math.sin(a) * l), r: corta(0.62 + next(s) * 0.5), v: Math.floor(next(s) * 3) };
    if (l < h.r + 2.3 || s.hielos.some((q) => lejos(q, h) < q.r + h.r + 1.75) || dentro.some((i) => lejos(s.players[i], h) < h.r + 0.95)) continue; s.hielos.push(h);
  }
}

// ---------- Lo que hace cada botón ----------
export const puede = (p, t) => vivo(p) && !atado(p, t) && !p.s && t >= p.g + (p.malo ? OTRA : ENFRIA);
/** A quién empujaría: enfrente hasta donde llega, a los lados o atrás solo si está pegado. De dos, al infectado. −1 = a nadie. */
export function alcance(s, seat, t) {
  const p = s.players[seat], o = donde(s, p, t), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q) || t < q.inm || tirado(q, t) || cayendo(q, t) || (q.s && t >= q.s.b && t < q.s.c)) return; const a = donde(s, q, t), l = lejos(a, o), frente = l > 0.01 ? ((a.x - o.x) * h.x + (a.z - o.z) * h.z) / l : 1;
    if (l > (frente > 0.3 ? ALCANCE : PEGADO)) return; const k = l - 0.5 * frente - (q.malo ? 0.35 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
/** Sale volando. */
function lanza(s, i, dx, dz, t, by, m = EMPUJE) { const p = s.players[i], o = donde(s, p, t), f = fuera(s, o.x + dx * m, o.z + dz * m, radio(s, t)); p.s = null; p.vx = p.vz = 0; p.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(f.x), z1: corta(f.z), a: t, u: sube(t + MAREO), by }; p.x = p.k.x1; p.z = p.k.z1; p.t = p.k.u; p.inm = p.k.u + INMUNE; p.roce = null; }
function empuja(s, i, t, q) {
  const p = s.players[i], who = alcance(s, i, t); clava(s, p, t); p.g = t; p.quieto = sube(t + QUIETO); p.vx = p.vz = 0; p.w = { a: t, v: who };
  if (who < 0) return void di(s, { h: "aire", key: `g${i}.${q}`, i, t }); const v = s.players[who], o = donde(s, v, t); let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz), h = hacia(p.f);
  if (l < 0.05) { dx = h.x; dz = h.z; } else { dx = dx / l + h.x * 0.8; dz = dz / l + h.z * 0.8; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; } // hacia donde lo quieras mandar, no solo derecho
  p.f = rumbo(dx, dz); p.emp += 1; lanza(s, who, dx, dz, t, i); di(s, { h: "empuja", key: `g${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z) });
}
function salta(s, i, t, q) { const p = s.players[i], h = hacia(p.f); clava(s, p, t); p.g = t; const b = sube(t + AMAGO), c = b + SALTO; p.s = { a: t, b, c, u: c + RESBALA, dx: h.x, dz: h.z }; p.vx = p.vz = 0; di(s, { h: "salta", key: `g${i}.${q}`, i, t }); }

// ---------- La cuenta ----------
/** Cayó: queda congelado un momento y se levanta infectado. */
function contagiado(s, i, by, t) {
  const p = s.players[i], m = s.players[by]; clava(s, p, t); clava(s, m, t); if (p.k && t < p.k.u) { const o = donde(s, p, t), f = fuera(s, o.x, o.z, radio(s, t)); p.x = f.x; p.z = f.z; p.t = t; } p.k = null; p.s = null; p.w = null; p.vx = p.vz = 0; p.malo = true; p.cae = sube(t + CAE); p.roce = null; p.g = 0; p.f = rumbo(m.x - p.x || 0.01, m.z - p.z);
  if (m.s) m.s = null; m.quieto = sube(t + ABRAZO); m.vx = m.vz = 0; m.g = Math.min(m.g, t + ABRAZO - OTRA + 500);
  if (!s.duelo) { m.score += 2; m.con += 1; for (const q of s.players) if (q !== p && vivo(q) && !q.malo) q.score += 1; }
  s.foto = Math.min(s.foto, t); di(s, { h: "cae", key: `c${i}.${s.ronda}.${t}`, i, j: by, t, x: corta(p.x), z: corta(p.z), n: sanos(s) });
}
function pasa(s, t) {
  trae(s, t); const n = s.players.length, k = NIVEL[s.level].patina;
  for (const p of s.players) { if (!vivo(p)) continue; clava(s, p, t); if (p.k && t >= p.k.u) p.k = null; if (p.s && t >= p.s.u) p.s = null; if (p.d >= 0 && !p.s && !atado(p, t)) p.f = p.d; if (!p.malo) p.sano += PASO; apunta(s, p, k); }
  const at = s.players.map((p) => (vivo(p) ? donde(s, p, t) : null));
  if (s.med && t >= s.med.at) { let who = -1, best = AGARRA; for (let i = 0; i < n; i++) { const p = s.players[i]; if (!vivo(p) || tirado(p, t) || cayendo(p, t) || (!p.malo && p.esc)) continue; const l = lejos(at[i], s.med); if (l < best) { best = l; who = i; } } if (who >= 0) { const p = s.players[who], cura = p.malo; if (cura) { p.malo = false; p.cae = 0; p.s = null; p.inm = t + 900; p.g = 0; } else p.esc = true; di(s, { h: cura ? "cura" : "escudo", key: `m${s.med.id}`, i: who, t, x: s.med.x, z: s.med.z }); s.med = null; s.foto = Math.min(s.foto, t); } }
  for (let j = 0; j < n; j++) { // ¿a quién agarraron?
    const p = s.players[j]; if (!vivo(p) || p.malo) continue; let by = -1, best = Infinity, salto = false;
    for (let i = 0; i < n; i++) { const m = s.players[i]; if (i === j || !contagia(m, t) || t < m.quieto || t < s.at + VENTAJA) continue; const va = Boolean(m.s && t > m.s.b && t <= m.s.c), l = lejos(at[i], at[j]); if ((m.s && !va) || l > (va ? TOCA_SALTO : TOCA)) continue; if (l < best) { best = l; by = i; salto = va; } }
    if (by < 0) { p.roce = null; continue; } if (!salto && (p.roce?.i !== by || t - p.roce.de < ROCE)) { if (p.roce?.i !== by) p.roce = { i: by, de: t }; continue; }
    if (p.esc) { p.esc = false; const o = at[j], a = at[by], l = lejos(o, a) || 1; lanza(s, by, l > 0.05 ? (a.x - o.x) / l : 1, l > 0.05 ? (a.z - o.z) / l : 0, t, j, 3); p.roce = null; di(s, { h: "protege", key: `p${j}.${t}`, i: j, j: by, t, x: corta(o.x), z: corta(o.z) }); s.foto = Math.min(s.foto, t); continue; }
    contagiado(s, j, by, t); if (sanos(s) <= (s.duelo ? 1 : 0)) { s.until = t; return; }
  }
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Solo la sala sabe cuándo y dónde cae la medicina: el teléfono no trae `rng` y se salta esto. */
function trae(s, t) {
  if (s.rng === undefined || s.duelo || !s.faltan || s.med || t < s.prox || s.until - t < 7000) return; if (s.players.filter((p) => vivo(p) && p.malo).length < 2 || !sanos(s)) return;
  s.faltan -= 1; s.prox = t + 9000 + next(s) * 4000; const r = radio(s, t + 6000) - 1.2;
  for (let j = 0; j < 40; j++) { const a = next(s) * Math.PI * 2, l = Math.sqrt(next(s)) * r, q = { x: corta(Math.cos(a) * l), z: corta(Math.sin(a) * l) }; if (s.hielos.some((h) => lejos(h, q) < h.r + 0.9)) continue; if (j < 30 && s.players.some((p) => vivo(p) && lejos(donde(s, p, t), q) < 2.2)) continue; s.med = { id: s.sig++, ...q, cae: t + PREVIO, at: sube(t + PREVIO + BAJA) }; return; }
}
/** Lo de una persona, a su hora. */
function hace(s, m) {
  const p = s.players[m.i]; if (!vivo(p)) return;
  if (m.d !== p.d) { clava(s, p, m.t); p.d = m.d; if (NIVEL[s.level].patina === 1) apunta(s, p); } if (m.d >= 0 && !p.s && !cayendo(p, m.t)) p.f = m.d; if (m.g && puede(p, m.t) && m.t >= s.at + (p.malo ? VENTAJA : 0)) (p.malo ? salta : empuja)(s, m.i, m.t, m.q);
}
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
  const p = s.players[seat]; if (!p || s.phase !== "play" || !vivo(p) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1 } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → (lista → play → fin) × 4 → over; con empate: empate → play → over ----------
export function wakeAt(s) { if (s.over) return null; if (s.phase !== "play") return s.until; return Math.min(s.foto, s.until + GRACIA); }
function lista(s, now) { s.ronda += 1; for (const p of s.players) { p.in = true; p.vuelve = false; } s.phase = "lista"; s.at = now; s.until = now + LISTA; coloca(s, now, s.orden[s.ronda - 1]); }
function empieza(s, now) {
  const c = NIVEL[s.level]; s.phase = "play"; s.at = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.until = now + (s.duelo ? DUELO : c.dura * 1000); for (const p of s.players) { p.t = now; if (p.malo) p.quieto = sube(now + VENTAJA); }
  s.faltan = s.duelo ? 0 : c.medicina >= 1 ? c.medicina : next(s) < c.medicina ? 1 : 0; s.prox = now + 7000 + next(s) * 6000;
}
function acaba(s, now) {
  cuenta(s, s.until); s.rf = radio(s, s.until); for (const p of s.players) { if (vivo(p)) clava(s, p, s.ya); p.d = -1; p.s = null; p.vx = p.vz = 0; p.roce = null; p.esc = false; } s.aguanto = s.players.flatMap((p, i) => (vivo(p) && !p.malo ? [i] : []));
  if (s.duelo) { const w = s.aguanto.sort((a, b) => s.players[b].sano - s.players[a].sano || a - b)[0]; if (w !== undefined) { s.players[w].score += 1; s.porTiempo = s.aguanto.length > 1; s.aguanto = [w]; } }
  s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; s.med = null;
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now); if (s.phase === "lista" || s.phase === "empate") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) acaba(s, now); return; }
  if (!s.duelo && s.ronda < RONDAS) return lista(s, now);
  const top = Math.max(...s.players.map((p) => p.score)), van = s.players.flatMap((p, i) => (p.score === top ? [i] : []));
  if (!s.duelo && s.jugado && van.length > 1 && van.length < s.players.length) { s.duelo = 1; s.espera = null; for (const p of s.players) { p.in = true; p.vuelve = false; } s.phase = "empate"; s.at = now; s.until = now + EMPATE; return coloca(s, now, s.players.flatMap((_, i) => (van.includes(i) ? [] : [i]))); }
  for (const p of s.players) { p.in = true; p.vuelve = false; } s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) { for (const q of ["t", "g", "quieto", "inm", "cae"]) if (p[q]) p[q] += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.s) for (const q of ["a", "b", "c", "u"]) p.s[q] += k; if (p.w) p.w.a += k; if (p.roce) p.roce.de += k; } if (s.med) { s.med.cae += k; s.med.at += k; } for (const h of s.hechos) h.t += k; s.at += k; s.until += k; s.ya += k; s.prox += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = []; for (const p of s.players) { if (vivo(p)) clava(s, p, Math.min(pausedAt, s.until)); p.d = -1; p.vx = p.vz = 0; } corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO;
  const quedan = s.players.filter(vivo), malos = quedan.filter((p) => p.malo); // volaron los infectados: la bala de Queen le toca a otro; volaron los sanos: se acabó
  if (!s.players.some((p) => p.vuelve && !p.in)) return; if (!malos.length && quedan.length > 1 && !s.duelo) { const p = quedan[Math.floor(next(s) * quedan.length)]; p.malo = true; p.esc = false; p.cae = sube(s.wait + 900); di(s, { h: "bala", key: `q${s.ronda}`, i: s.players.indexOf(p), t: s.wait }); } if (sanos(s) <= (s.duelo ? 1 : 0)) s.until = s.wait;
}
/** Si solo queda una persona se acaba esa ronda; los que volaron regresan en la que sigue. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene. */
export const view = ({ rng, orden, prox, faltan, sig, ...s }) => s;
/** Lugares: más puntos, nada más; con los mismos, quien estuvo sano más tiempo. */
export function places(s) { if (!s.over) return null; return s.players.map((p, seat) => ({ seat, score: p.score, sano: p.sano })).sort((a, b) => b.score - a.score || b.sano - a.sano || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })); }
