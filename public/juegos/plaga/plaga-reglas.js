// Reglas de «La plaga de Queen: escapa de Onigashima» (dueño 2027-01-01), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// De 4 a 8 personas en el piso del concierto de Queen: cuartos, pasillos y esquinas (`plaga-mapa.js`). Unos empiezan infectados: a quien tocan se congela, le salen cuernos y también persigue.
//   · LA MISIÓN de los sanos: preparar la cura de Chopper en `HACEN` calderos (hay uno de sobra, menos en Extremo) y escapar. Parado junto a un caldero se llena solo; moverse lo
//     detiene y lo llenado se queda. Dos personas lo llenan al doble. Quien más le puso se lleva +1.
//   · Con la cura lista SE ABRE UNA PUERTA de las cuatro (nadie sabe cuál) y se cierra a los `CIERRA` ms. Salir: 3 puntos al primero, 2 al segundo y 1 a los demás.
//   · INFECTADOS: +2 por cada contagio, un poco más rápidos. Nadie se queda sin jugar.
//   · Se camina y hay UN botón. Sano = Empujar (al infectado para quitártelo, o a otro para que lo agarren o no alcance a salir). Infectado = Lanzarte (si fallas te resbalas).
//   · SIEMPRE 4 rondas y a TODOS les toca empezar infectados UNA vez (`reparte`): con 4, uno por ronda; con 8, dos. Sin poderes ni sorpresas.
//   · GANA QUIEN TENGA MÁS PUNTOS: el marcador es el resultado. Empate en primer lugar = solo los empatados sanos y los demás infectados, con la puerta ya abierta: +1 al primero que
//     sale o al último que queda; si se acaba el tiempo, a quien estuvo sano más tiempo en la partida.
//   · Sacrificio: los dos que vuelan regresan en la ronda que sigue.
//
// Nadie manda su posición ni a quién tocó: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = el botón }. La sala lo forma en `cola` y espera `GRACIA`
// antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono. Qué puerta sigue (`rng`, `orden`) nunca sale en `view`.
// Que un contagio se sienta justo: caminando hay que estar pegados `ROCE` ms seguidos (no basta un brinco del internet) y Lanzarse avisa `AMAGO` ms antes de salir.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
import { CUERPO, mapa, fuera as saca, tope, ve, OLLA } from "./plaga-mapa.js";
export { CUERPO, OLLA };
export const KEY = "plaga", MIN = 4, MAX = 8, REGRESAN = true, RONDAS = 4;
export const RUMBOS = 32, VEL = 4.2;
/** De qué tan cerca contagia caminando y lanzándose. */
export const TOCA = 0.82, TOCA_SALTO = 0.98, ROCE = 100;
/** Cuántos calderos hacen falta · qué tan cerca hay que estar del centro · lo que tarda en abrirse la puerta y lo que dura abierta · qué tan pegado a ella se sale · los puntos por salir. */
export const HACEN = 3, CERCA = 1.85, ABRE = 1500, CIERRA = 18_000, SALE = 0.8, PREMIO = [3, 2], puntosDe = (k) => PREMIO[k] ?? 1;
/** Empujar: hasta dónde llega enfrente y a los lados, qué tan lejos manda, cuánto vuela, cuánto queda mareado, cuánto después no lo pueden volver a empujar, cada cuánto se puede. */
export const ALCANCE = 1.65, PEGADO = 1.05, EMPUJE = 2.6, VUELO = 380, MAREO = 850, INMUNE = 1300, ENFRIA = 1500, QUIETO = 180;
/** Lanzarse: se agacha, sale, y si no agarró a nadie se resbala; cada cuánto se puede (desde que empezó). */
export const AMAGO = 150, SALTO = 250, RESBALA = 850, OTRA = 2300;
/** Quien cae tarda esto en levantarse infectado; quien contagia se queda abrazándolo un momento. */
export const CAE = 1700, ABRAZO = 450;
/** La entrada: el concierto con el nombre · Queen y su «nuevo éxito» · una jugada de muestra. */
export const TOMAS = { lugar: 2600, queen: 3400, muestra: 9900 }, INTRO = TOMAS.lugar + TOMAS.queen + TOMAS.muestra;
/** Antes de cada ronda se ve quién empieza infectado · al acabar, quién aguantó. Los infectados salen `VENTAJA` ms después que los sanos. */
export const LISTA = 3400, FIN = 3600, EMPATE = 4600, DUELO = 26_000, VENTAJA = 2200, SIGUE = 2600;
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 350;
const BORRA = 1800;

/** sano, malo = a qué parte de `VEL` corre cada quien · salto = hasta dónde se lanza · llena = segundos de una persona en un caldero · dura = s para hacer la cura · sobra = calderos de más. */
export const NIVEL = {
  1: { sano: 1.03, malo: 0.95, salto: 2, llena: 5.5, dura: 75, sobra: 1 },
  2: { sano: 1, malo: 1, salto: 2.3, llena: 6.5, dura: 70, sobra: 1 },
  3: { sano: 1, malo: 1.05, salto: 2.5, llena: 7.5, dura: 65, sobra: 1 },
  4: { sano: 1, malo: 1.1, salto: 2.7, llena: 8, dura: 60, sobra: 0 },
};
/** Por dónde se camina: depende de cuántos juegan. */
export const plano = (s) => mapa(s.players.length);
/** Con más gente cada caldero tarda un poco más: hay más manos. En milisegundos de una persona. */
export const llena = (s) => Math.round((NIVEL[s.level].llena + (s.players.length - 4) * 0.9) * 20) * 50;
export const listas = (s) => s.ollas.filter((o) => o.ok).length;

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
const fuera = (s, x, z) => saca(plano(s), s.ollas, x, z);
/** A qué velocidad se va moviendo desde `p.t` (nada cambia a medio paso). */
function lleva(s, p) {
  if (p.s) { const b = p.s; if (p.t < b.b) return { x: 0, z: 0 }; const v = p.t < b.c ? (NIVEL[s.level].salto * 1000) / SALTO : 2.2 * Math.max(0, 1 - (p.t - b.c) / 420); return { x: b.dx * v, z: b.dz * v }; }
  return atado(p, p.t) ? { x: 0, z: 0 } : { x: p.vx, z: p.vz };
}
/** ¿Dónde está a esa hora? La misma cuenta para todos. Solo adelanta un poco desde lo último contado (`cuenta` lo va dejando al día cada `PASO`). */
export function donde(s, p, t) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (t <= p.t || s.phase !== "play") return { x: p.x, z: p.z }; const v = lleva(s, p), m = Math.min(t - p.t, 120) / 1000; return fuera(s, p.x + v.x * m, p.z + v.z * m);
}
function clava(s, p, t) { if (t <= p.t) return; const o = donde(s, p, t); p.x = o.x; p.z = o.z; p.t = t; }
/** Hacia dónde quiere ir y a qué velocidad. */
function apunta(s, p) { const c = NIVEL[s.level], v = p.d < 0 ? 0 : VEL * (p.malo ? c.malo : c.sano), h = p.d < 0 ? { x: 0, z: 0 } : hacia(p.d); if (atado(p, p.t) || p.s) { p.vx = p.vz = 0; return; } p.vx = h.x * v; p.vz = h.z * v; }

/** sale = en qué lugar escapó esta ronda (0 = sigue adentro). */
const nuevo = () => ({ in: true, out: null, vuelve: false, score: 0, malo: false, cae: 0, sale: 0, x: 0, z: 0, vx: 0, vz: 0, t: 0, d: -1, f: 8, k: null, s: null, g: 0, w: null, quieto: 0, inm: 0, roce: null, q: 0, con: 0, emp: 0, ollas: 0, salio: 0, sano: 0 });
/** Quién empieza infectado en cada ronda: revueltos, y a todos les toca una vez. Con 5: 2, 1, 1, 1 · con 6: 2, 2, 1, 1 · con 8: 2, 2, 2, 2. */
function reparte(s, n) { const l = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return Array.from({ length: RONDAS }, (_, r) => l.filter((_, i) => i % RONDAS === r)); }
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, ronda: 0, duelo: 0, wait: 0, foto: 0, ya: now, jugado: false, malos: [], ollas: [], puerta: null, cola: [], hechos: [], salieron: [], aguanto: [], rng: seed >>> 0, orden: [], antes: -1, players: Array.from({ length: count }, nuevo) };
  s.orden = reparte(s, count); coloca(s, now, []); return s;
}
const di = (s, h) => s.hechos.push(h);

/** Cada quien a su lugar: los infectados en el cuarto de en medio y los sanos en la orilla, repartidos; en el desempate, al revés. Y qué calderos hay esta ronda. */
function coloca(s, now, malos) {
  const m = plano(s), n = s.players.length, dentro = s.players.flatMap((p, i) => (p.in ? [i] : [])), buenos = dentro.filter((i) => !malos.includes(i)), giro = Math.floor(next(s) * 8), corre = Math.floor(next(s) * Math.max(1, buenos.length)), c = NIVEL[s.level];
  s.malos = malos; s.hechos = []; s.cola = []; s.salieron = []; s.aguanto = []; s.puerta = null; const quita = Math.floor(next(s) * 5), otra = c.sobra ? -1 : (quita + 1 + Math.floor(next(s) * 4)) % 5;
  s.ollas = s.duelo ? [] : m.ollas.flatMap((o, i) => (i === quita || i === otra ? [] : [{ x: o.x, z: o.z, k: 0, n: 0, ok: 0, de: -1, p: Array(n).fill(0) }]));
  const pon = (i, x, z, f) => Object.assign(s.players[i], { x: corta(x), z: corta(z), vx: 0, vz: 0, t: now, d: -1, f, k: null, s: null, g: 0, w: null, quieto: 0, inm: 0, roce: null, sale: 0, malo: malos.includes(i), cae: 0 });
  const orilla = (l, gira) => l.forEach((i, k) => { const o = m.afuera[(gira + Math.floor((k * 8) / Math.max(1, l.length))) % 8]; pon(i, o.x, o.z, rumbo(-o.x || 0.01, -o.z || 0.01)); });
  const centro = (l, r) => l.forEach((i, k) => { const a = ((k + 0.25) / l.length) * Math.PI * 2, q = s.ollas.some((o) => !o.x && !o.z) || l.length > 1 ? r : 0; pon(i, Math.cos(a) * q, Math.sin(a) * q, q ? rumbo(Math.cos(a), Math.sin(a)) : 8); });
  const van = buenos.map((_, k) => buenos[(k + corre) % buenos.length]); if (s.duelo) { orilla(malos, giro); centro(van, 1.35); } else { orilla(van, giro); centro(malos, 1.6); }
}

// ---------- Lo que hace cada botón ----------
export const puede = (p, t) => vivo(p) && !atado(p, t) && !p.s && t >= p.g + (p.malo ? OTRA : ENFRIA);
/** A quién empujaría: enfrente hasta donde llega, a los lados o atrás solo si está pegado. De dos, al infectado. −1 = a nadie. */
export function alcance(s, seat, t) {
  const p = s.players[seat], o = donde(s, p, t), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q) || t < q.inm || tirado(q, t) || cayendo(q, t) || (q.s && t >= q.s.b && t < q.s.c)) return; const a = donde(s, q, t), l = lejos(a, o); if (l > ALCANCE) return; const frente = l > 0.01 ? ((a.x - o.x) * h.x + (a.z - o.z) * h.z) / l : 1;
    if (l > (frente > 0.3 ? ALCANCE : PEGADO) || !ve(plano(s), o.x, o.z, a.x, a.z)) return; const k = l - 0.5 * frente - (q.malo ? 0.35 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
/** Sale volando. */
function lanza(s, i, dx, dz, t, by, m = EMPUJE) { const p = s.players[i], o = donde(s, p, t), f = tope(plano(s), s.ollas, o.x, o.z, dx, dz, m); p.s = null; p.vx = p.vz = 0; p.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(f.x), z1: corta(f.z), a: t, u: sube(t + MAREO), by }; p.x = p.k.x1; p.z = p.k.z1; p.t = p.k.u; p.inm = p.k.u + INMUNE; p.roce = null; }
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
  const p = s.players[i], m = s.players[by]; clava(s, p, t); clava(s, m, t); if (p.k && t < p.k.u) { const o = donde(s, p, t), f = fuera(s, o.x, o.z); p.x = f.x; p.z = f.z; p.t = t; } p.k = null; p.s = null; p.w = null; p.vx = p.vz = 0; p.malo = true; p.cae = sube(t + CAE); p.roce = null; p.g = 0; p.f = rumbo(m.x - p.x || 0.01, m.z - p.z);
  if (m.s) m.s = null; m.quieto = sube(t + ABRAZO); m.vx = m.vz = 0; m.g = Math.min(m.g, t + ABRAZO - OTRA + 500);
  if (!s.duelo) { m.score += 2; m.con += 1; }
  s.foto = Math.min(s.foto, t); di(s, { h: "cae", key: `c${i}.${s.ronda}.${t}`, i, j: by, t, x: corta(p.x), z: corta(p.z), n: sanos(s) });
}
/** Los calderos que alguien está llenando: hay que estar sano, de pie, quieto y junto a él. */
export const trabaja = (s, i, t) => { const p = s.players[i]; if (!vivo(p) || p.malo || p.d >= 0 || atado(p, t) || p.s) return -1; return s.ollas.findIndex((o) => !o.ok && lejos(p, o) < CERCA); };
/** Solo la sala sabe qué puerta sigue: el teléfono no trae `rng` y espera a que se lo digan. Nunca la misma dos veces seguidas. */
function abre(s, t, falta) { if (s.rng === undefined || s.puerta) return; let i = Math.floor(next(s) * 4); if (i === s.antes) i = (i + 1 + Math.floor(next(s) * 3)) % 4; s.antes = i; s.puerta = { i, t, abre: sube(t + falta) }; s.until = s.puerta.abre + (s.duelo ? DUELO : CIERRA); di(s, { h: "puerta", key: `a${s.ronda}.${s.duelo}`, i, t }); s.foto = Math.min(s.foto, t); }
/** ¿Está en la puerta abierta? */
export const enPuerta = (s, o, t) => { if (!s.puerta || t < s.puerta.abre) return false; const m = plano(s), d = m.puertas[s.puerta.i], dx = o.x - d.x, dz = o.z - d.z; return Math.abs(d.nx ? dz : dx) < m.ancho / 2 && Math.abs(d.nx ? dx : dz) < SALE; };
function escapa(s, i, t) {
  const p = s.players[i]; clava(s, p, t); s.salieron.push(i); p.sale = s.salieron.length; p.in = false; p.salio += 1; p.sano += Math.max(0, s.until - t); p.k = p.s = p.w = p.roce = null; p.vx = p.vz = 0; p.d = -1; const n = s.duelo ? 1 : puntosDe(p.sale - 1); p.score += n; s.foto = Math.min(s.foto, t); di(s, { h: "sale", key: `s${i}.${s.ronda}.${s.duelo}`, i, n, t, x: corta(p.x), z: corta(p.z), l: p.sale });
}
function pasa(s, t) {
  const n = s.players.length;
  for (const p of s.players) { if (!vivo(p)) continue; clava(s, p, t); if (p.k && t >= p.k.u) p.k = null; if (p.s && t >= p.s.u) p.s = null; if (p.d >= 0 && !p.s && !atado(p, t)) p.f = p.d; if (!p.malo) p.sano += PASO; apunta(s, p); }
  const at = s.players.map((p) => (vivo(p) ? donde(s, p, t) : null));
  if (s.ollas.length) { // la cura
    for (const o of s.ollas) o.n = 0; const tope = llena(s); for (let i = 0; i < n; i++) { const j = trabaja(s, i, t); if (j < 0 || s.puerta) continue; const o = s.ollas[j]; o.n += 1; if (o.n <= 2) o.k += PASO; o.p[i] += PASO; if (o.k < tope) continue; o.k = tope; o.ok = t; o.n = 0; o.de = i; for (let q = 0; q < n; q++) if (vivo(s.players[q]) && !s.players[q].malo && o.p[q] > o.p[o.de]) o.de = q; const p = s.players[o.de]; p.score += 1; p.ollas += 1; s.foto = Math.min(s.foto, t); di(s, { h: "olla", key: `o${j}.${s.ronda}`, i: o.de, j, t, x: o.x, z: o.z, n: listas(s) }); }
    if (!s.puerta && listas(s) >= HACEN) abre(s, t, ABRE);
  }
  if (s.puerta && t >= s.puerta.abre) for (let i = 0; i < n; i++) { const p = s.players[i]; if (!vivo(p) || p.malo || tirado(p, t) || !at[i] || !enPuerta(s, at[i], t)) continue; escapa(s, i, t); if (s.duelo || !sanos(s)) { s.until = t; return; } }
  for (let j = 0; j < n; j++) { // ¿a quién agarraron?
    const p = s.players[j]; if (!vivo(p) || p.malo) continue; let by = -1, best = Infinity, salto = false;
    for (let i = 0; i < n; i++) { const m = s.players[i]; if (i === j || !contagia(m, t) || t < m.quieto || t < s.at + VENTAJA) continue; const va = Boolean(m.s && t > m.s.b && t <= m.s.c), l = lejos(at[i], at[j]); if ((m.s && !va) || l > (va ? TOCA_SALTO : TOCA)) continue; if (l < best) { best = l; by = i; salto = va; } }
    if (by < 0) { p.roce = null; continue; } if (!salto && (p.roce?.i !== by || t - p.roce.de < ROCE)) { if (p.roce?.i !== by) p.roce = { i: by, de: t }; continue; }
    contagiado(s, j, by, t); if (sanos(s) <= (s.duelo && s.van > 1 ? 1 : 0)) { s.until = t; return; }
  }
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Lo de una persona, a su hora. */
function hace(s, m) {
  const p = s.players[m.i]; if (!vivo(p)) return;
  if (m.d !== p.d) { clava(s, p, m.t); p.d = m.d; apunta(s, p); } if (m.d >= 0 && !p.s && !cayendo(p, m.t)) p.f = m.d; if (m.g && puede(p, m.t) && m.t >= s.at + (p.malo ? VENTAJA : 0)) (p.malo ? salta : empuja)(s, m.i, m.t, m.q);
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
function lista(s, now) { s.ronda += 1; for (const p of s.players) { p.in = true; p.vuelve = false; p.sale = 0; } s.phase = "lista"; s.at = now; s.until = now + LISTA; coloca(s, now, s.orden[s.ronda - 1]); }
function empieza(s, now) {
  const c = NIVEL[s.level]; s.phase = "play"; s.at = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.until = now + (s.duelo ? DUELO : c.dura * 1000); s.van = s.players.filter((p) => !p.malo).length; for (const p of s.players) { p.t = now; if (p.malo) p.quieto = sube(now + VENTAJA); }
  if (s.duelo) abre(s, now, 2500);
}
function acaba(s, now) {
  cuenta(s, s.until); for (const p of s.players) { if (vivo(p)) clava(s, p, s.ya); p.d = -1; p.s = null; p.vx = p.vz = 0; p.roce = null; } s.aguanto = s.players.flatMap((p, i) => (vivo(p) && !p.malo ? [i] : []));
  if (s.duelo) { if (s.salieron.length) s.aguanto = [s.salieron[0]]; else { const w = s.aguanto.sort((a, b) => s.players[b].sano - s.players[a].sano || a - b)[0]; if (w !== undefined) { s.players[w].score += 1; s.porTiempo = s.aguanto.length > 1; s.aguanto = [w]; } } }
  s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; for (const o of s.ollas) o.n = 0;
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now); if (s.phase === "lista" || s.phase === "empate") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) acaba(s, now); return; }
  if (!s.duelo && s.ronda < RONDAS) return lista(s, now);
  const top = Math.max(...s.players.map((p) => p.score)), van = s.players.flatMap((p, i) => (p.score === top ? [i] : []));
  if (!s.duelo && s.jugado && van.length > 1) { s.duelo = 1; s.espera = null; for (const p of s.players) { p.in = true; p.vuelve = false; p.sale = 0; } s.phase = "empate"; s.at = now; s.until = now + EMPATE; return coloca(s, now, s.players.flatMap((_, i) => (van.includes(i) ? [] : [i]))); }
  for (const p of s.players) { p.in = true; p.vuelve = false; } s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) { for (const q of ["t", "g", "quieto", "inm", "cae"]) if (p[q]) p[q] += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.s) for (const q of ["a", "b", "c", "u"]) p.s[q] += k; if (p.w) p.w.a += k; if (p.roce) p.roce.de += k; } if (s.puerta) { s.puerta.t += k; s.puerta.abre += k; } for (const o of s.ollas) if (o.ok) o.ok += k; for (const h of s.hechos) h.t += k; s.at += k; s.until += k; s.ya += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = []; for (const p of s.players) { if (vivo(p)) clava(s, p, Math.min(pausedAt, s.until)); p.d = -1; p.vx = p.vz = 0; } corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO;
  const quedan = s.players.filter(vivo), malos = quedan.filter((p) => p.malo); // volaron los infectados: la bala de Queen le toca a otro; volaron los sanos: se acabó
  if (!s.players.some((p) => p.vuelve && !p.in)) return; if (!malos.length && quedan.length > 1 && !s.duelo) { const p = quedan[Math.floor(next(s) * quedan.length)]; p.malo = true; p.cae = sube(s.wait + 900); di(s, { h: "bala", key: `q${s.ronda}`, i: s.players.indexOf(p), t: s.wait }); } if (sanos(s) <= (s.duelo && s.van > 1 ? 1 : 0)) s.until = s.wait;
}
/** Si solo queda una persona se acaba esa ronda; los que volaron regresan en la que sigue. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene. */
export const view = ({ rng, orden, antes, ...s }) => s;
/** Lugares: más puntos, nada más; con los mismos, quien estuvo sano más tiempo. */
export function places(s) { if (!s.over) return null; return s.players.map((p, seat) => ({ seat, score: p.score, sano: p.sano })).sort((a, b) => b.score - a.score || b.sano - a.sano || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })); }
