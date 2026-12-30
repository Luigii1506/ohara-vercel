// Reglas de «La jaula de Doflamingo» (dueño 2026-12-30), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Achtung, die Kurve! (Curve Fever): nadie puede dejar de caminar y cada quien va dejando un hilo. De 2 a 8, todos contra todos.
//   · Un solo control, como en slither.io (dueño 2026-12-30: con dos botones de izquierda y derecha se sentía raro): apuntas a un lado y tu personaje da la vuelta hacia allá lo más rápido que puede.
//     Sin tocar nada sigues derecho.
//   · Si tocas un hilo (cualquiera, también el tuyo) o la jaula, quedas fuera de esa ronda. Si dos chocan de frente, caen los dos.
//   · Cada hilo trae un hueco a cada rato, siempre igual (entre dos agujas doradas): por ahí se puede pasar. No hay nada al azar ni poderes.
//   · La jaula se va cerrando: ninguna ronda dura para siempre.
//   · Puntos por aguantar: 3 al último de pie, 2 al segundo y 1 al tercero; quien cae primero no gana nada. Los que caen al mismo tiempo comparten el lugar de abajo.
//   · Gana el primero que junte `meta` (6, 9 o 12) al acabar una ronda. Si dos van empatados arriba, una ronda más solo entre ellos: nunca hay empate.
//   · Sacrificio: los dos que vuelan regresan en la ronda siguiente.
//
// Todo se cuenta con ENTEROS (1 = una diezmilésima) y en pasitos de `PASO` ms: la sala y cada teléfono sacan exactamente los mismos hilos. Nadie manda su posición: el teléfono manda
// { q: número, t: hora, d: hacia dónde apunta (0–719, medios grados) }. La sala lo forma en `cola` y espera `GRACIA` antes de contarlo. En el estado, el hilo de cada quien son solo sus vueltas
// (`tr`); los puntos por donde pasó se sacan de ahí y viven aparte (`hilos`), con cuadritos para buscar rápido.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "jaula", MIN = 2, MAX = 8, REGRESAN = true;
export const UNO = 10_000, GIROS = 720, METAS = [6, 9, 12], META = 9;
/** Cada cuánto se cuenta (ms), cuánto espera la sala, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 25, GRACIA = 200, ATRAS = 450, LATIDO = 500;
/** Del centro a la orilla: una persona y un hilo. Se tocan a `TOCA`; dos personas, a `CHOCAN`. */
export const CUERPO = 1600, HILO = 1000, TOCA = CUERPO + HILO, CHOCAN = 3000;
/** Tu propio hilo no cuenta los primeros pasitos (vienes saliendo de él) · cuántos pasitos caminas al empezar sin dejar hilo · cada cuántos pasitos hay hueco. */
export const PROPIO = 9, ARRANCA = 10, PERIODO = 116;
/** En cuántos pasitos se cierra la jaula y hasta dónde (en unidades del juego). Es un óvalo: `ALTA` = cuánto más larga que ancha (así llena un teléfono parado). */
export const ENCOGE = 900, CHICA = 0.95, ALTA = 1.2;
/** La entrada: la plaza con el nombre · Doflamingo · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2600, doffy: 3600, muestra: 8400 }, INTRO = TOMAS.lugar + TOMAS.doffy + TOMAS.muestra;
/** Antes de cada ronda (3, 2, 1) · al acabar la ronda · al acabar la partida · después de una pausa. */
export const LISTA = 2600, FIN = 3000, FINAL = 4200, SIGUE = 2600, RONDAS = 40, DORMIDAS = 3;
/** En la práctica el hilo se borra solo (pasitos) y quien cae regresa enseguida. */
export const VIEJO = 260, REGRESA = 1500, TOPE = 4000;
const BORRA = 2400, IZQ = "L", REC = "S", DER = "R";

/** v = cuánto avanza en un pasito · w = cuánto gira en un pasito (medios grados) · hueco = pasitos que mide · cierra = a los cuántos pasitos empieza a cerrarse la jaula. */
export const NIVEL = {
  1: { v: 650, w: 13, hueco: 27, cierra: 680 },
  2: { v: 776, w: 15, hueco: 19, cierra: 520 },
  3: { v: 924, w: 17, hueco: 15, cierra: 400 },
  4: { v: 1100, w: 20, hueco: 11, cierra: 300 },
};
/** Para dónde queda cada rumbo (0 = derecha, 180 = hacia la cámara). Con `v` par nunca cae en medio: sale el mismo entero en todos los aparatos. */
const TABLA = Object.fromEntries(Object.entries(NIVEL).map(([l, { v }]) => [l, { dx: Int32Array.from({ length: GIROS }, (_, h) => Math.round(Math.cos((h / GIROS) * 2 * Math.PI) * v)), dz: Int32Array.from({ length: GIROS }, (_, h) => Math.round(Math.sin((h / GIROS) * 2 * Math.PI) * v)) }]));
export const hacia = (h) => { const a = (h / GIROS) * 2 * Math.PI; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (2 * Math.PI)) * GIROS) % GIROS) + GIROS) % GIROS, corta = (n) => Math.round(n * 100) / 100;
/** Para qué lado da la vuelta en el siguiente pasito quien va hacia `h` y apunta a `d` (null = a ningún lado): por el camino más corto, y derecho cuando ya casi. */
export const giro = (h, d, w) => { if (d === null || d === undefined) return 0; const x = ((d - h + GIROS * 1.5) % GIROS) - GIROS / 2; return Math.abs(x) * 2 <= w ? 0 : x < 0 ? -1 : 1; };
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** ¿Sigue en la ronda? */
export const vivo = (p) => p.in && p.out === null;
export const quedan = (s) => s.players.filter(vivo).length;
/** Lo ancho de la jaula (la mitad) según cuánta gente juega (dueño 2026-12-30: con 6 se sentía muy chica; antes 4.9 a 7.5). */
export const tamano = (n) => corta(6.4 + ((10.6 - 6.4) * (Math.min(8, Math.max(2, n)) - 2)) / 6);
/** Qué tan abierta está la jaula en ese pasito (1 = toda). */
export function abierta(s, n) { if (s.practica) return 1; const e = n - NIVEL[s.level].cierra, c = CHICA / s.r; return e <= 0 ? 1 : 1 - (1 - c) * Math.min(1, e / ENCOGE); }
/** ¿Trae hilo en ese pasito, o va en el hueco? Los huecos de cada quien van corridos para que no coincidan. */
export function conHilo(s, i, n) { const m = n - s.players[i].n0 - ARRANCA; return m >= 0 && (m + 24 + ((i * 3) % 8) * 11) % PERIODO >= NIVEL[s.level].hueco; }
/** A qué hora es ese pasito. */
export const hora = (s, n) => s.at + n * PASO;
/** Lo que gana cada lugar: 3, 2, 1. El último lugar no gana nada. */
export const puntos = (lugar, cuantos) => (lugar === 1 ? 3 : lugar >= cuantos ? 0 : Math.max(0, 4 - lugar));

// p = { in, out: a qué hora cayó, lugar, por: de quién era el hilo, score, pts: lo de esta ronda, atrapo: cuántos cayeron en su hilo, ms: cuánto ha aguantado,
//       n0, x0, z0, h0: dónde y en qué pasito empezó su hilo · x, z, h: dónde va · d: a dónde apunta · g: para dónde gira · c: en qué pasito cambió · fin: en cuál se acabó · tr: sus vueltas }
const nuevo = () => ({ in: true, out: null, lugar: 0, vuelve: false, por: -1, score: 0, pts: 0, atrapo: 0, ms: 0, n0: 0, x0: 0, z0: 0, h0: 0, x: 0, z: 0, h: 0, d: null, g: 0, c: 0, fin: null, tr: REC + "0", q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, meta = METAS.includes(options?.meta) ? options.meta : META;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, meta, r: tamano(count), ronda: 0, n: 0, wait: 0, latido: 0, tocado: false, sin: 0, gana: -1, duelo: null, extra: 0, cola: [], hechos: [], rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  coloca(s); return s;
}
const pone = (p, n, x, z, h) => Object.assign(p, { n0: n, x0: Math.round(x), z0: Math.round(z), h0: h, x: Math.round(x), z: Math.round(z), h, d: null, g: 0, c: n, fin: null, tr: REC + "0", out: null, lugar: 0, por: -1, pts: 0 });
/** Todos en rueda, igual de lejos entre sí, para el mismo lado y un poco hacia adentro; en cada ronda, otro orden y otro giro. */
function coloca(s) {
  const l = s.players.flatMap((p, i) => (p.in ? [i] : [])), n = l.length, a0 = next(s) * 2 * Math.PI, lado = next(s) < 0.5 ? 1 : -1; for (let i = n - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  s.n = 0; s.cola = []; s.hechos = []; const q = n > 5 ? 0.72 : 0.66, dentro = n > 5 ? 0.3 : 0.42;
  l.forEach((i, k) => { const a = a0 + (k / n) * 2 * Math.PI, c = Math.cos(a), e = Math.sin(a), tx = -e * lado, tz = c * lado * ALTA, m = Math.hypot(tx, tz), il = Math.hypot(c, e * ALTA); pone(s.players[i], 0, c * s.r * q * UNO, e * s.r * ALTA * q * UNO, rumbo(tx / m - (c / il) * dentro, tz / m - ((e * ALTA) / il) * dentro)); });
  s.players.forEach((p) => { if (!p.in) { pone(p, 0, 0, 0, 0); p.tr = ""; } }); // en el desempate los demás solo miran: sin hilo
}

// ---------- Los hilos: por dónde pasó cada quien ----------
// Se sacan de las vueltas (`tr`) y se guardan aparte del estado. `C` = { de: el estado al que corresponden, n: hasta qué pasito van, p: [{ X, Z, H, G, V }], cuadros, orden, sucio: desde qué pasito
// cambió el dibujo }. Si llega un estado distinto, solo se rehace desde donde ya no es igual.
const LADO = 56, CUADRO = 5000, MEDIO = (LADO * CUADRO) / 2, CACHE = new WeakMap();
const cuadro = (x) => Math.max(0, Math.min(LADO - 1, Math.floor((x + MEDIO) / CUADRO)));
const nuevosHilos = (count) => ({ de: null, n: 0, ronda: -1, sucio: 0, cuadros: Array.from({ length: LADO * LADO }, () => []), orden: [], p: Array.from({ length: count }, () => ({ X: new Int32Array(TOPE + 100), Z: new Int32Array(TOPE + 100), H: new Int16Array(TOPE + 100), G: new Int8Array(TOPE + 100), V: new Uint8Array(TOPE + 100), n0: -1, x0: 0, z0: 0, h0: 0, fin: null })) });
/** Las vueltas de alguien, en pasitos: [desde, para dónde, desde, para dónde…]. */
export function vueltas(p) {
  const out = []; let n = p.n0, i = 0; const tr = p.tr; while (i < tr.length) { const g = tr[i] === IZQ ? -1 : tr[i] === DER ? 1 : 0; let j = i + 1; while (j < tr.length && tr[j] > "Z" | tr[j] <= "9") j++; n += parseInt(tr.slice(i + 1, j), 36); out.push(n, g); i = j; } return out;
}
function apunta(C, i, n, x, z, hilo) { const c = C.p[i]; c.X[n] = x; c.Z[n] = z; c.V[n] = hilo ? 1 : 0; const k = cuadro(z) * LADO + cuadro(x); C.cuadros[k].push(i * 8192 + n); C.orden.push(k); }
function regresa(C, n) { while (C.orden.length) { const k = C.orden[C.orden.length - 1], l = C.cuadros[k]; if (l[l.length - 1] % 8192 <= n) break; l.pop(); C.orden.pop(); } C.n = Math.min(C.n, n); C.sucio = Math.min(C.sucio, n); }
function empata(C, s) {
  let k = C.ronda === s.ronda ? Math.min(C.n, s.n) : -1; const vs = s.players.map(vueltas);
  s.players.forEach((p, i) => {
    const c = C.p[i]; if (k < 0) return; if (c.n0 !== p.n0 || c.x0 !== p.x0 || c.z0 !== p.z0 || c.h0 !== p.h0) { k = Math.min(k, Math.min(c.n0, p.n0) - 1); return; }
    if ((c.fin ?? 1e9) !== (p.fin ?? 1e9)) k = Math.min(k, c.fin ?? 1e9, p.fin ?? 1e9); const v = vs[i], hasta = Math.min(k, p.fin ?? 1e9); for (let q = 0; q < v.length; q += 2) for (let n = v[q] + 1, f = Math.min(hasta, q + 2 < v.length ? v[q + 2] : 1e9); n <= f; n++) if (c.G[n] !== v[q + 1]) { k = Math.min(k, n - 1); return; }
  });
  if (k < 0) { for (const l of C.cuadros) l.length = 0; C.orden.length = 0; C.n = -1; C.sucio = 0; C.ronda = s.ronda; k = -1; } else regresa(C, k);
  const c = NIVEL[s.level], T = TABLA[s.level], va = s.players.map((p, i) => { const h = C.p[i], sigue = k >= p.n0; Object.assign(h, { n0: p.n0, x0: p.x0, z0: p.z0, h0: p.h0, fin: p.fin }); const v = vs[i]; let q = 0; if (sigue) while (q + 2 < v.length && v[q + 2] <= k) q += 2; return { x: sigue ? h.X[k] : p.x0, z: sigue ? h.Z[k] : p.z0, h: sigue ? h.H[k] : p.h0, q }; });
  for (let n = k + 1; n <= s.n; n++) s.players.forEach((p, i) => {
    if (!p.tr || n < p.n0 || n > (p.fin ?? 1e9) || (!p.in && p.fin === null)) return; const w = va[i], h = C.p[i], v = vs[i]; if (n > p.n0) { while (w.q + 2 < v.length && v[w.q + 2] < n) w.q += 2; const g = v[w.q + 1]; h.G[n] = g; w.h = (w.h + g * c.w + GIROS) % GIROS; w.x += T.dx[w.h]; w.z += T.dz[w.h]; }
    h.H[n] = w.h; apunta(C, i, n, w.x, w.z, conHilo(s, i, n));
  });
  C.n = s.n; C.de = s;
}
/** Los hilos de ese estado. */
export function hilos(s) { let C = CACHE.get(s); if (!C || C.p.length !== s.players.length) CACHE.set(s, (C = nuevosHilos(s.players.length))); if (C.de !== s || C.ronda !== s.ronda) empata(C, s); return C; }
/** El estado nuevo sale del viejo: que aproveche sus hilos (así, en el teléfono, solo se rehace lo que de verdad cambió). */
export function hereda(s, antes) { const C = antes && CACHE.get(antes); if (C) { CACHE.set(s, C); C.de = null; } return s; }
/** ¿Qué hilo toca alguien que está ahí en el pasito `n`? Regresa lugar × 8192 + pasito, o −1. `mas` = qué tan lejos además de tocarlo · `huecos` = al revés: busca solo los huecos. */
export function toca(s, C, seat, n, x, z, mas = 0, huecos = false) {
  const m = TOCA + mas, m2 = m * m, x1 = cuadro(x + m), z1 = cuadro(z + m), viejo = s.practica ? n - VIEJO : -1; let mejor = -1, cerca = m2;
  for (let q = cuadro(z - m); q <= z1; q++) for (let w = cuadro(x - m); w <= x1; w++) for (const e of C.cuadros[q * LADO + w]) {
    const k = e % 8192, i = (e - k) / 8192, h = C.p[i]; if (k >= n || k < viejo || k < h.n0 || (i === seat && k > n - PROPIO) || Boolean(h.V[k]) === huecos) continue; const dx = h.X[k] - x, dz = h.Z[k] - z, d = dx * dx + dz * dz; if (d < cerca || (d === cerca && mejor >= 0 && e < mejor)) { cerca = d; mejor = e; }
  }
  return mejor;
}
/** ¿Está afuera de la jaula (contando su cuerpo)? */
export function afuera(s, n, x, z, mas = 0) { const f = abierta(s, n), a = s.r * UNO * f - CUERPO - mas, b = s.r * ALTA * UNO * f - CUERPO - mas; return a <= 0 || b <= 0 || (x * x) / (a * a) + (z * z) / (b * b) > 1; }

// ---------- La cuenta ----------
/** Un pasito: todos caminan a la vez y luego se ve quién tocó qué. Por eso nadie sale perjudicado por su lugar. */
function pasa(s, C) {
  const c = NIVEL[s.level], T = TABLA[s.level], n = s.n + 1, t = hora(s, n), caen = [], live = s.players.flatMap((p, i) => (vivo(p) ? [i] : []));
  for (const i of live) { const p = s.players[i], h = C.p[i]; vira(s, p, giro(p.h, p.d, c.w)); h.G[n] = p.g; p.h = (p.h + p.g * c.w + GIROS) % GIROS; h.H[n] = p.h; p.x += T.dx[p.h]; p.z += T.dz[p.h]; }
  for (const i of live) {
    const p = s.players[i]; let j = -2, como = "", m = 0;
    for (const k of live) if (k !== i) { const o = s.players[k], dx = o.x - p.x, dz = o.z - p.z; if (dx * dx + dz * dz < CHOCAN * CHOCAN && n - Math.max(p.n0, o.n0) > ARRANCA) { j = k; como = "frente"; } }
    if (j === -2) { const e = toca(s, C, i, n, p.x, p.z); if (e >= 0) { m = n - (e % 8192); j = (e - (e % 8192)) / 8192; como = j === i ? "propio" : "hilo"; } }
    if (j === -2 && afuera(s, n, p.x, p.z)) { j = -1; como = "jaula"; }
    if (j !== -2) caen.push({ i, j, como, m }); else { const e = toca(s, C, i, n, p.x, p.z, -900, true); if (e >= 0) { const k = e % 8192, w = (e - k) / 8192; if (w !== i && k > s.players[w].n0 + ARRANCA && k < n - PROPIO) { const key = `o${i}.${w}.${Math.floor((k - s.players[w].n0) / PERIODO)}`; if (!s.hechos.some((h) => h.key === key)) s.hechos.push({ h: "ole", key, i, j: w, t, x: p.x, z: p.z }); } } }
  }
  s.n = n; for (const i of live) apunta(C, i, n, s.players[i].x, s.players[i].z, conHilo(s, i, n)); C.n = n;
  const lugar = live.length;
  for (const { i, j, como, m } of caen) {
    const p = s.players[i]; Object.assign(p, { out: t, fin: n, lugar, por: j, g: 0, ms: p.ms + n * PASO }); C.p[i].fin = n; if (j >= 0 && j !== i && como === "hilo") s.players[j].atrapo += 1;
    s.hechos.push({ h: "cae", key: `c${i}.${n}`, i, j, como, m, t, x: p.x, z: p.z, n: lugar - caen.length }); s.latido = Math.min(s.latido, t);
  }
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
  if (s.practica) { s.players.forEach((p, i) => { if (p.out !== null && t - p.out > REGRESA) { const a = next(s) * 2 * Math.PI, k = 0.55; pone(p, n, Math.cos(a) * s.r * k * UNO, Math.sin(a) * s.r * ALTA * k * UNO, rumbo(-Math.sin(a), Math.cos(a))); Object.assign(C.p[i], { n0: n, x0: p.x, z0: p.z, h0: p.h, fin: null }); C.p[i].H[n] = p.h; apunta(C, i, n, p.x, p.z, false); C.sucio = Math.min(C.sucio, n - 1); } }); return; }
  if (quedan(s) < 2 || n >= TOPE) s.until = Math.min(s.until, t);
}
/** Apunta para otro lado. */
function hace(s, m) { const p = s.players[m.i]; if (!vivo(p)) return; if (m.d !== null) s.tocado = true; p.d = m.d; }
/** Empieza a girar (o deja de girar): se anota en sus vueltas. */
function vira(s, p, g) { if (p.g === g) return; const l = g < 0 ? IZQ : g ? DER : REC; if (p.c === s.n) p.tr = p.tr.replace(/[LSR][0-9a-z]+$/, (q) => l + q.slice(1)); else p.tr += l + (s.n - p.c).toString(36); p.c = s.n; p.g = g; }
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  if (s.phase !== "play") return; let C = null;
  while (hora(s, s.n + 1) <= hasta && hora(s, s.n) < s.until) { const t = hora(s, s.n + 1); C ??= hilos(s); while (s.cola.length && s.cola[0].t <= t) { const m = s.cola.shift(); if (m.t >= s.wait) hace(s, m); } pasa(s, C); }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !p.in || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < 0 || data.d >= GIROS) return false;
  cuenta(s, now - GRACIA); if (!vivo(p) || s.cola.length > 300) return false;
  const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(hora(s, s.n) + 1, s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d }); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → (lista → play → fin) × las que hagan falta → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.latido, s.until + GRACIA) : s.until; } // a hora fija: con todos apuntando no se puede posponer
function lista(s, now) { s.ronda += 1; s.players.forEach((p, i) => { p.in = !s.duelo || s.duelo.includes(i); p.vuelve = false; }); coloca(s); s.phase = "lista"; s.at = now; s.until = now + LISTA; }
/** Quienes van en primer lugar. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
function acaba(s) { for (const p of s.players) { p.vuelve = false; p.in = true; } s.phase = "over"; s.over = true; }
/** Se acabó la ronda: los puntos de cada quien y si ya hay quien ganó. */
function reparte(s) {
  const l = s.players.flatMap((p, i) => (p.in ? [i] : [])); for (const i of l) { const p = s.players[i]; if (vivo(p)) { p.lugar = quedan(s) === 1 ? 1 : l.length; p.ms += s.n * PASO; } p.pts = s.duelo ? 0 : puntos(p.lugar, l.length); p.score += p.pts; p.g = 0; }
  if (s.duelo) { // desempate: gana el último de pie; si los últimos cayeron juntos, otra vez solo ellos (hasta 3)
    const mejor = Math.min(...l.map((i) => s.players[i].lugar)), top = l.filter((i) => s.players[i].lugar === mejor); s.extra += 1; if (top.length === 1) s.gana = top[0]; else if (s.extra >= 3) s.gana = orden(s, top)[0].seat; else if (top.length) s.duelo = top; return;
  }
  const top = primeros(s); if (s.players[top[0]].score < s.meta) return; if (top.length === 1) s.gana = top[0]; else s.duelo = top;
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now);
  if (s.phase === "lista") { s.phase = "play"; s.at = now; s.n = 0; s.wait = 0; s.tocado = false; s.until = now + 600_000; s.latido = now + LATIDO; return; }
  if (s.phase === "play") {
    s.latido = now + LATIDO; cuenta(s, now - GRACIA); if (now < s.until + GRACIA) return; s.sin = s.tocado ? 0 : s.sin + 1; reparte(s); s.dormidos = s.sin >= DORMIDAS; /* varias rondas sin que nadie toque nada: todos se fueron */
    s.phase = "fin"; s.t0 = s.at; s.at = now; s.until = now + (s.gana >= 0 ? FINAL : FIN); s.cola = []; return;
  }
  if (s.gana < 0 && (s.dormidos || s.ronda >= RONDAS)) s.gana = orden(s)[0].seat; if (s.gana >= 0) { acaba(s); s.at = s.until = now; return; } lista(s, now);
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, derecho, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; return; }
  for (const p of s.players) if (!p.in && p.tr && p.fin === null) p.fin = s.n; // los que volaron: su hilo se queda hasta donde iban
  cuenta(s, pausedAt); s.cola = []; for (const p of s.players) p.d = null;
  const solo = quedan(s) < 2; s.wait = solo ? now : now + SIGUE; const k = s.wait - hora(s, s.n); for (const p of s.players) if (p.out !== null) p.out += k; for (const h of s.hechos) h.t += k; s.at += k; s.until = solo ? now : s.until + k; s.latido = s.wait + LATIDO;
}
/** Si después de un sacrificio queda uno solo, la ronda se acaba; los que volaron regresan en la que sigue. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Más puntos (con el desempate); con los mismos, quien aguantó más tiempo en toda la partida. */
const orden = (s, solo) => s.players.map((p, seat) => ({ p, seat })).filter((r) => !solo || solo.includes(r.seat)).sort((a, b) => (b.seat === s.gana) - (a.seat === s.gana) || b.p.score - a.p.score || (s.duelo ? s.duelo.includes(b.seat) - s.duelo.includes(a.seat) : 0) || b.p.ms - a.p.ms || a.seat - b.seat);
export function places(s) { if (!s.over) return null; return orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.p.score })); }
