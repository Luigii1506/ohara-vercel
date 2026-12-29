// Reglas de «La estampida de los dugongos» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Pushy Penguins (Mario Party 5), medida cuadro por cuadro de un video suyo: la manada cruza el muelle corriendo, te empuja y se avienta al río. De 2 a 8 personas.
//   · Se camina y ya. Los dugongos son sólidos: si te agarran de frente te llevan; si te haces a un lado, te sueltan. Van más rápido que tú (`VEL` = 0.8 de un dugongo chico; el
//     maestro grande, 1.2): no se les gana corriendo, hay que buscar los huecos.
//   · Quien se cae al río (por el final o por los lados) queda fuera de ESA ronda. El último de pie se la lleva y ahí se detiene la manada.
//   · 30 segundos, con las oleadas del original: un montón al empezar, columnas, filas, cuñas y diagonales, y los maestros grandes, que barren a los chicos que llevan delante.
//     En el original ganan todos los que sigan de pie; aquí siempre hay UN ganador: si quedan dos o más, viene la estampida final, cada vez más cerrada.
//   · Lo único agregado (docs/juegos-ideas-4.md: «se vale empujar a un rival hacia la bola»): un botón, Empujar.
//   · Gana la partida el primero en ganar `gana` rondas. Todos regresan en cada ronda, también los del sacrificio.
//
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = un empujón, v: a quién le dio en su pantalla }. La sala lo forma en `cola` y espera `GRACIA`
// antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono. Un dugongo es [id, ms desde que empezó la ronda en que cruza la puerta, x, 1 = maestro]: dónde va es pura cuenta
// (`manada`), nadie lo manda. Los que siguen (`rng`, `prox`, `deuda`) nunca salen en `view`: se avisan `VISTA` ms antes, cuando todavía están adentro de la puerta.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "estampida", MIN = 2, MAX = 8, REGRESAN = true;
export const RUMBOS = 32, VEL = 5.2, CHICO = 6.5, GRANDE = 7.8;
/** El muelle: de −LARGO/2 (la puerta) a LARGO/2 (el río). `ancho(n)` = de lado a lado. */
export const LARGO = 18, FIN_Z = LARGO / 2, PUERTA = -FIN_Z - 3.5, ancho = (n) => (n > 4 ? 14.4 : 12);
/** Lo que mide cada quien, del centro a la orilla: una persona, un dugongo y un maestro. */
export const CUERPO = 0.36, R_CHICO = 0.42, R_GRANDE = 1.4;
/** Agarran vuelo antes de aventarse: desde dónde y cuánto más rápido. */
export const VUELO_Z = FIN_Z - 2.6, BRIO = 1.4;
/** El empujón: hasta dónde llega enfrente y a los lados, qué tan lejos manda, cuánto vuela, cuánto después no lo pueden volver a empujar, cada cuánto se puede y cuánto te detiene. `CHOQUE`: si se empujan entre sí (o dos al mismo) casi a la vez, cuentan los dos: por el internet nadie alcanzó a ver el del otro. */
export const ALCANCE = 1.7, PEGADO = 1.15, FRENTE = 0.2, EMPUJE = 2, VUELO = 260, INMUNE = 700, ENFRIA = 900, AMAGO = 130, TOLERA = 0.6, CHOQUE = 160;
/** Qué tanto mueves a quien está parado al caminar contra él (0–1). */
export const CEDE = 0.45;
/** La entrada: el muelle con el nombre · Luffy, su maestro, enseña la carne · una estampida de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2500, luffy: 3400, muestra: 8000 }, INTRO = TOMAS.lugar + TOMAS.luffy + TOMAS.muestra;
export const DURA = 30_000, LISTA = 2700, FIN = 3300, SIGUE = 2600;
/** Cada cuánto se cuenta (ms), cuánto espera la sala a que llegue lo de todos, hasta cuánto atrás acepta, cada cuánto manda todo y cuánto antes se avisan los que siguen. */
export const PASO = 25, GRACIA = 160, ATRAS = 420, LATIDO = 400, VISTA = 900;
/** Para el teléfono, que no sabe cuándo acaba. */
export const TOPE = 90_000;
const BORRA = 1600;

/** v = qué tan rápido corren · d = cuántos salen · g = cuántos maestros · hueco = lo que deja abierto una fila completa. */
export const NIVEL = {
  1: { v: 0.86, d: 0.72, g: 0.55, hueco: 3.5 },
  2: { v: 1, d: 1, g: 1, hueco: 2.9 },
  3: { v: 1.08, d: 1.2, g: 1.3, hueco: 2.5 },
  4: { v: 1.16, d: 1.4, g: 1.7, hueco: 2.2 },
};
/** Las oleadas: [segundo, dugongos por segundo] y [segundo, maestros por segundo]. Hasta el 30 es lo que se contó en el video; al 28 respiran y luego viene la final. */
const OLEADAS = [[0, 16], [1, 16], [1.4, 9], [3, 8], [5.5, 5], [7.5, 6], [9.5, 10], [12, 12], [15, 10], [17, 13], [20, 10], [22, 12], [25, 9], [27, 5], [29.5, 2], [30.5, 12], [38, 16], [48, 20]];
const MAESTROS = [[0, 0], [5.5, 0], [6.5, 0.35], [12, 0.35], [17, 0.5], [19, 0.8], [21, 1.1], [25, 1.7], [28, 0.6], [30.5, 0.6], [34, 1.2], [46, 2]];
/** Desde cuándo las filas completas (con un hueco) salen seguido, y desde cuándo ya no traen hueco: ahí se acaba sí o sí. */
const FILAS = 40, CIERRA = 50;

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1000) / 1000, dado = (s, n) => Math.floor(next(s) * n), curva = (l, e) => { let i = 1; while (i < l.length - 1 && l[i][0] < e) i++; const [a, x] = l[i - 1], [b, y] = l[i]; return x + (y - x) * Math.min(1, Math.max(0, (e - a) / (b - a))); };
export const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Rumbo → hacia dónde. 0 = +x, 8 = hacia el río (+z), 24 = hacia la puerta. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
/** De pie en esta ronda. Quien se cae queda con `out` hasta la que sigue: así el sacrificio nunca lo escoge. */
export const dePie = vivo;
export const quedan = (s) => s.players.filter(dePie).length;
export const volando = (p, t) => Boolean(p.k && t < p.k.u);

// ---------- La manada ----------
const radio = (g) => (g ? R_GRANDE : R_CHICO), rapido = (s, g) => ((g ? GRANDE : CHICO) * NIVEL[s.level].v) / 1000;
/** Avance en línea → lugar en el muelle: casi al final agarran vuelo. */
const enZ = (u) => { const z = PUERTA + u; return z > VUELO_Z ? VUELO_Z + (z - VUELO_Z) * BRIO : z; };
let memo = { l: null, n: 0, a: 0, m: new Map() }; // la sala y cada teléfono preguntan muchas veces por la misma hora
/** Dónde va cada dugongo a esa hora: [{ id, x, z, g, r }], del que va más atrás al que va más adelante. Un maestro alcanza a los chicos: a los de en medio se los lleva por delante, los de la orilla se le hacen a un lado. */
export function manada(s, t) {
  if (memo.l !== s.bola || memo.n !== s.bola.length || memo.a !== s.at || memo.m.size > 90) memo = { l: s.bola, n: s.bola.length, a: s.at, m: new Map() }; const ya = memo.m.get(t); if (ya) return ya; const r = [], w = s.w / 2, v0 = rapido(s, 0), v1 = rapido(s, 1);
  for (let i = s.bola.length - 1; i >= 0; i--) {
    const [id, a, x0, g] = s.bola[i], e = t - s.at - a; if (e < 0) continue; const q = radio(g); let u = e * (g ? v1 : v0), x = x0;
    for (const o of r) { const dx = x0 - o.x0, ax = Math.abs(dx), R = q + o.r; if (ax >= R) continue; const off = Math.sqrt(R * R - ax * ax); if (u >= o.u + off) continue; if (o.g && !g && ax > R * 0.5) { const dz = u - o.u; x = Math.max(-w + 0.3, Math.min(w - 0.3, o.x + Math.sign(dx) * Math.max(ax, dz > 0 ? Math.sqrt(R * R - dz * dz) : R))); } else u = o.u + off; }
    r.push({ id, x, x0, z: enZ(u), u, g, r: q });
  }
  memo.m.set(t, r); return r;
}
/** Mete uno a la fila de la puerta, si no se encima con otro. */
function mete(s, a, x, g) {
  const q = radio(g), w = s.w / 2 - q * 0.75; if (Math.abs(x) > w + 0.01) { if (!g) return false; x = Math.sign(x) * w; } a = Math.round(a);
  for (let i = s.bola.length - 1; i >= 0; i--) { const [, b, y, h] = s.bola[i], d = Math.abs(a - b); if (d > 1200) { if (b < a - 1200) break; continue; } if (Math.hypot(x - y, d * rapido(s, a > b ? h : g)) < q + radio(h) - 0.03) return false; }
  let k = s.bola.length; while (k > 0 && s.bola[k - 1][1] > a) k--; s.bola.splice(k, 0, [s.sig++, a, Math.round(x * 100) / 100, g]); return true;
}
/** Formaciones del original: [x, qué tan atrás va] en cuerpos de dugongo. */
const FORMAS = [
  [6, () => [[0, 0]]], [3, () => [[0, 0], [1.04, 0]]], [4, (s) => Array.from({ length: 3 + dado(s, 3) }, (_, i) => [0, i * 1.02])], [4, (s) => Array.from({ length: 3 + dado(s, 2) }, (_, i) => [i * 1.04, 0])],
  [5, (s) => { const m = next(s) < 0.5 ? 1 : -1; return Array.from({ length: 3 + dado(s, 4) }, (_, i) => [m * i * 0.92, i * 0.82]); }], [3, (s) => { const m = next(s) < 0.6 ? 1 : -1, n = 2 + dado(s, 2); return Array.from({ length: n * 2 + 1 }, (_, i) => [(i - n) * 0.98, (m > 0 ? Math.abs(i - n) : n - Math.abs(i - n)) * 0.86]); }],
  [2, (s) => { const n = 2 + dado(s, 2); return Array.from({ length: n * 2 }, (_, i) => [(i % n) * 1.04, Math.floor(i / n) * 1.02]); }], [2, (s) => { const m = next(s) < 0.5 ? 1 : -1; return Array.from({ length: 5 }, (_, i) => [m * (i % 2) * 1.02, i * 0.9]); }],
];
const PESO = FORMAS.reduce((n, [p]) => n + p, 0);
/** Qué tan lejos quedaría esa formación de los que ya vienen (en metros). */
function holgura(s, l, x, a, cuerpo) { let m = 9; const v = rapido(s, 0); for (let i = s.bola.length - 1, n = 0; i >= 0 && n < 40; i--, n++) { const [, b, y, g] = s.bola[i]; if (a - b > 1200) break; for (const [dx, dz] of l) m = Math.min(m, Math.hypot(x + dx - y, (a + dz * cuerpo - b) * v) - (g ? R_GRANDE - R_CHICO : 0)); } return m; }
/** Solo la sala sabe quiénes vienen: el teléfono no trae `rng` y se salta esto. */
function siembra(s, hasta) {
  if (s.rng === undefined || s.phase !== "play") return; const c = NIVEL[s.level], tope = hasta + VISTA - s.at, mas = s.w / 12;
  while (s.prox <= tope) {
    const e = s.prox / 1000, a = s.prox, cuerpo = (2 * R_CHICO) / rapido(s, 0);
    if (e >= CIERRA || next(s) < (e > FILAS ? 0.5 : 0)) { // una fila de lado a lado
      const n = Math.floor(s.w / 0.98), paso = s.w / n, hueco = e >= CIERRA ? 0 : Math.max(1.7, c.hueco - (e > FILAS ? (e - FILAS) * 0.12 : 0)), h = -s.w / 2 + hueco / 2 + 0.4 + next(s) * (s.w - hueco - 0.8); let k = 0; for (let i = 0; i < n; i++) { const x = -s.w / 2 + (i + 0.5) * paso; if (Math.abs(x - h) < hueco / 2 + 0.2 && hueco) continue; if (mete(s, a + (e >= CIERRA ? 0 : next(s) * 40), x, 0)) k++; }
      s.prox += e >= CIERRA ? 900 : (1000 * k) / (curva(OLEADAS, e) * c.d * mas) + 350; continue;
    }
    s.deuda += (curva(MAESTROS, e) * c.g * mas * (s.prox - s.antes)) / 1000; s.antes = s.prox; if (s.deuda >= 1) { s.deuda -= 1; for (let j = 0; j < 6; j++) { const x = (next(s) - 0.5) * (s.w - 2 * R_GRANDE * 0.75); if (Math.abs(x - s.ultimo) < 2.6 && j < 5) continue; if (mete(s, a, x, 1)) { s.ultimo = x; break; } } }
    let k = dado(s, e < 1.6 ? 7 : PESO), f = 0; while (k >= FORMAS[f][0]) k -= FORMAS[f++][0]; const l = FORMAS[f][1](s), xs = l.map((q) => q[0]), izq = Math.min(...xs), der = Math.max(...xs), sobra = s.w - 0.8 - (der - izq); let x = 0, best = -1;
    for (let j = 0; j < 7; j++) { const x1 = -s.w / 2 + 0.4 + next(s) * sobra - izq, h = holgura(s, l, x1, a, cuerpo); if (h > best) { best = h; x = x1; } } let hubo = 0; for (const [dx, dz] of l) if (mete(s, a + dz * cuerpo, x + dx, 0)) hubo++; // donde haya más lugar: así quedan huecos por todos lados, como en el original
    s.prox += Math.round((1000 * Math.max(1, hubo)) / (curva(OLEADAS, e) * c.d * mas) * (0.75 + next(s) * 0.5));
  }
}

// ---------- La gente ----------
const nuevo = () => ({ in: true, out: null, vuelve: false, score: 0, sup: 0, cae: 0, x: 0, z: 0, vx: 0, vz: 0, d: -1, f: 24, g: 0, w: null, k: null, inm: 0, quieto: 0, c: 0, ci: 0, q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, gana, w: ancho(count), ronda: 0, wait: 0, latido: 0, ya: now, gano: -1, bola: [], cola: [], hechos: [], orden: [], rng: seed >>> 0, sig: 1, prox: 0, antes: 0, deuda: 0, ultimo: 0, players: Array.from({ length: count }, nuevo) };
  coloca(s); return s;
}
/** Todos en fila a la mitad del muelle, viendo hacia la puerta; en cada ronda, otro orden. */
function coloca(s) {
  const l = s.players.map((_, i) => i); for (let i = l.length - 1; i > 0; i--) { const j = dado(s, i + 1); [l[i], l[j]] = [l[j], l[i]]; } const paso = Math.min(2.2, (s.w - 2.4) / Math.max(1, l.length - 1));
  l.forEach((i, k) => Object.assign(s.players[i], { x: corta((k - (l.length - 1) / 2) * paso), z: 0.5, vx: 0, vz: 0, d: -1, f: 24, g: 0, w: null, k: null, inm: 0, quieto: 0, c: 0, ci: 0, cae: 0, out: null })); s.bola = []; s.cola = []; s.hechos = []; s.orden = []; s.gano = -1;
}
const di = (s, h) => s.hechos.push(h);
/** ¿Dónde está a esa hora? La misma cuenta para todos (solo adelanta lo que falta del pasito). */
export function donde(s, p, t) { if (s.phase !== "play" || p.cae || t <= s.ya) return { x: p.x, z: p.z }; const m = Math.min(PASO * 2, t - s.ya); return { x: p.x + p.vx * m, z: p.z + p.vz * m }; }
const apenas = (p, t) => Boolean(p.k && t - p.k.a <= CHOQUE);
export const puede = (p, t) => dePie(p) && (!volando(p, t) || apenas(p, t)) && t >= p.g + ENFRIA;
/** A quién le daría: enfrente hasta donde llega; a los lados y atrás, solo si está pegado. `v` = a quién le dio en la pantalla de quien empujó: ese manda. −1 = a nadie. */
export function alcance(s, seat, t, v = -1, f = s.players[seat].f) {
  const p = s.players[seat], o = donde(s, p, t), h = hacia(f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !dePie(q) || ((t < q.inm || volando(q, t)) && !(i === v && apenas(q, t)))) return; const a = donde(s, q, t), l = lejos(a, o), frente = l > 0.01 ? ((a.x - o.x) * h.x + (a.z - o.z) * h.z) / l : 1;
    if (l > (frente > FRENTE ? ALCANCE : PEGADO) + (i === v ? TOLERA : 0)) return; const k = l - 0.5 * frente - (i === v ? 9 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
function empuja(s, i, t, q, v) {
  const p = s.players[i], who = alcance(s, i, t, v); p.g = t; p.quieto = t + AMAGO; p.w = { a: t, v: who }; if (who < 0) return void di(s, { h: "aire", key: `g${i}.${q}`, i, t });
  const o = s.players[who], h = hacia(p.f); let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz) || 1; dx = dx / l + h.x * 0.9; dz = dz / l + h.z * 0.9; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; // hacia donde lo quieras mandar
  p.f = rumbo(dx, dz); const u = apenas(o, t) ? o.k.u : t + VUELO; o.k = { a: u - VUELO, u, x: corta(dx), z: corta(dz), by: i }; o.inm = u + INMUNE; di(s, { h: "empuja", key: `g${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z) });
}

// ---------- La cuenta ----------
/** ¿Se encima con ese dugongo? Lo saca: de frente lo lleva derecho hacia el río y él se puede seguir haciendo a un lado (como en el original: te sueltan si te quitas); de lado, topa. */
export function saca(p, o) {
  const dx = p.x - o.x, dz = p.z - o.z, R = CUERPO + o.r; if (dx > R || dx < -R || dz > R || dz < -R) return false; const m = Math.hypot(dx, dz); if (m >= R) return false;
  if (dz > m * 0.2 || m < 0.001) p.z = o.z + Math.sqrt(R * R - dx * dx); else { p.x = o.x + (dx / m) * R; p.z = o.z + (dz / m) * R; } return true;
}
/** Un pasito: camina, lo empujan los dugongos, nadie se encima y a ver quién se cayó. */
function pasa(s, t) {
  siembra(s, t); const dt = PASO / 1000, l = manada(s, t), live = s.players.filter(dePie), w = s.w / 2;
  for (const p of live) {
    p.x0 = p.x; p.z0 = p.z; if (p.k && t >= p.k.u) p.k = null; if (p.k) { const v = (EMPUJE * 1000) / VUELO; p.x += p.k.x * v * dt; p.z += p.k.z * v * dt; } else if (p.d >= 0 && t >= p.quieto) { const h = hacia(p.d); p.x += h.x * VEL * dt; p.z += h.z * VEL * dt; }
  }
  for (let k = 0; k < 3; k++) {
    for (const p of live) for (const o of l) if (o.z <= FIN_Z + 0.4 && saca(p, o)) { if (t - p.c > 320) p.ci = t; p.c = t; }
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j]; let dx = b.x - a.x, dz = b.z - a.z; const m = Math.hypot(dx, dz); if (m >= CUERPO * 2) continue; if (m < 0.001) { dx = 1; dz = 0; } else { dx /= m; dz /= m; }
      const wa = a.d >= 0 || a.k ? 1 : CEDE, wb = b.d >= 0 || b.k ? 1 : CEDE, sep = Math.min(CUERPO * 2 - m, 0.3), ka = (sep * wa) / (wa + wb); a.x -= dx * ka; a.z -= dz * ka; b.x += dx * (sep - ka); b.z += dz * (sep - ka);
    }
  }
  const caen = [];
  for (const p of live) {
    if (p.z < -FIN_Z + CUERPO) p.z = -FIN_Z + CUERPO; p.x = corta(p.x); p.z = corta(p.z); p.vx = (p.x - p.x0) / PASO; p.vz = (p.z - p.z0) / PASO; const fuera = Math.max(p.z - FIN_Z, Math.abs(p.x) - w) - 0.12; delete p.x0; delete p.z0; if (fuera > 0) caen.push([p, fuera]);
  }
  caen.sort((a, b) => b[1] - a[1]); for (const [p] of caen) { if (quedan(s) < 2 && !s.practica) break; const i = s.players.indexOf(p); p.cae = p.out = t; p.d = -1; p.k = null; p.sup += t - s.at; s.orden.push(i); s.latido = Math.min(s.latido, t); di(s, { h: "cae", key: `c${i}.${s.ronda}`, i, t, x: p.x, z: p.z, n: quedan(s) }); } // los que se caen a la vez: el que se pasó más, primero
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA); if (s.bola.length && (t - s.at - s.bola[0][1]) * rapido(s, s.bola[0][3]) > LARGO + 14) s.bola = s.bola.filter(([, a, , g]) => (t - s.at - a) * rapido(s, g) <= LARGO + 14);
  if (quedan(s) < 2 && !s.practica) s.until = t;
}
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (!dePie(p)) return; p.d = m.d; if (m.d >= 0) p.f = m.d; if (m.g && puede(p, m.t)) empuja(s, m.i, m.t, m.q, m.v); }
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya < Math.min(hasta, s.until)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO, tope = Math.min(hasta, s.until); if (paso > tope) break;
    while (s.cola.length && s.cola[0].t <= paso) { const m = s.cola.shift(); if (m.t >= s.wait) hace(s, m); } s.ya = paso; if (paso >= s.wait) pasa(s, paso);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !dePie(p) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (!dePie(p)) return false; const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1, ...(Number.isInteger(data.v) && s.players[data.v] ? { v: data.v } : {}) } : {}) }); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → (lista → play → fin) × las que hagan falta → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.latido, s.until + GRACIA) : s.until; }
function lista(s, now) { s.ronda += 1; for (const p of s.players) { p.in = true; p.vuelve = false; } coloca(s); s.phase = "lista"; s.at = now; s.until = now + LISTA; }
function acaba(s, now) {
  cuenta(s, s.until); const w = s.players.findIndex(dePie); s.gano = w; if (w >= 0) { s.players[w].score += 1; s.players[w].sup += s.until - s.at; } for (const p of s.players) { p.d = -1; p.k = null; p.vx = p.vz = 0; }
  s.para = s.until - s.at; s.phase = "fin"; s.ini = s.at; s.at = now; s.until = now + FIN; s.cola = [];
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now);
  if (s.phase === "lista") { s.phase = "play"; s.at = s.ya = now; s.wait = 0; s.until = now + TOPE; s.latido = now + LATIDO; s.prox = 250; s.antes = 0; s.deuda = 0; siembra(s, now); return; }
  if (s.phase === "play") { s.latido = now + LATIDO; cuenta(s, now - GRACIA); siembra(s, now); if (now >= s.until + GRACIA) acaba(s, now); return; }
  if (s.players.some((p) => p.score >= s.gana)) { for (const p of s.players) { p.in = true; p.vuelve = false; } s.phase = "over"; s.over = true; s.at = s.until = now; return; } lista(s, now);
}
/** Dónde quedó la manada al acabar la ronda (para seguir viéndola parada). */
export const parada = (s, t = s.para) => (s.phase === "fin" ? manada({ ...s, at: 0 }, t) : []);
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; return; }
  cuenta(s, pausedAt); const k = Math.ceil((d + SIGUE) / PASO) * PASO; s.cola = []; for (const p of s.players) { p.d = -1; p.vx = p.vz = 0; for (const q of ["g", "inm", "quieto", "c", "ci", "cae", "out"]) if (p[q]) p[q] += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.w) p.w.a += k; } for (const h of s.hechos) h.t += k;
  s.at += k; s.until += k; s.ya += k; s.wait = s.ya; s.latido = s.wait + LATIDO; if (quedan(s) < 2) s.until = s.wait;
}
/** Si después de un sacrificio queda uno solo, esa ronda es suya; los que volaron regresan en la que sigue. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, prox, antes, deuda, ultimo, sig, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Lugares: más rondas ganadas; con las mismas, quien aguantó más tiempo de pie en toda la partida. */
export function places(s) { if (!s.over) return null; return s.players.map((p, seat) => ({ seat, score: p.score, sup: p.sup })).sort((a, b) => b.score - a.score || b.sup - a.sup || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })); }
