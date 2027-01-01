// Reglas de «Los muros de Pica» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Block Party (Fall Guys) y Block Dash (Stumble Guys): de 2 a 8 personas en una plaza cuadrada y muros de piedra que la barren completa. Vienen de TRES lados (atrás, izquierda, derecha).
//   · Cada muro se asoma `avisa` ms en la orilla, ya con su forma, y sale. Tiene pedazos ALTOS (no se pasan), BAJOS (se brincan) y HUECOS (te metes). Si te agarra, te lleva hasta tirarte.
//   · Dos botones: Brincar y Empujar. Brincar sirve SIEMPRE, también cuando un muro ya te trae: el bajo lo libras; con el alto solo das el brinco y te sigue llevando, hay que correrse a un hueco. Pero hay que brincar A TIEMPO: si le caes encima a uno bajo (brincaste antes de tiempo, o huyendo de él) te TROPIEZAS: `TIRADO` ms en el piso, sin correr ni brincar, y te arrastra.
//     Con `options.siempre === false` (`s.justo`) ya no: si un muro te trae hace más de `JUSTO` ms, Brincar es solo un brinquito que no libra nada. A lo bajo hay que brincarle ANTES de que te agarre.
//   · MALDAD (`options.maldad`, dueño 2026-12-31): quien está fuera le avienta tomates a los que siguen. Toca la plaza y cae ahí a los `TOMA` ms (se ve el círculo): a quien siga adentro lo tumba `TOMATAZO` ms. Se esquiva corriendo o
//     brincando. No da puntos: cuenta en `mal`. Apagada, el estado no trae ni un dato de más.
//   · Cada vez salen más rápido, más seguido, con menos por dónde pasar y de dos lados a la vez. A los `FINAL` s Pica se enoja; a los `CIERRA` s ya no dejan hueco: ninguna ronda es eterna.
//   · Quien se cae queda fuera de esa ronda. Puntos por aguantar: 3, 2 y 1; el último lugar no gana nada. Gana el primero que junte `meta` al acabar una ronda: el marcador ES el resultado.
//     Si dos van empatados arriba, una ronda más solo entre ellos: nunca hay empate. Si dos se caen en el mismo pasito, va primero a quien agarraron después.
//   · Nada de poderes. El azar solo escoge qué muro sigue, y es el mismo para todos.
//
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, b: 1 = brinca, g: 1 = empuja, v: a quién le dio en su pantalla }; quien está fuera, { q, t, d: -1, o: [x, z] } = un tomate ahí. La sala lo forma en `cola` y espera `GRACIA`
// antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono. Un muro es [id, ms desde que empezó la ronda en que sale, de qué lado, unidades por segundo, su forma "2201…", cuánto se asoma antes]: dónde va es
// pura cuenta (`muros`). Los que siguen (`rng`, `prox`, `sale`) nunca salen en `view`: se avisan `VISTA` ms antes de asomarse.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "pica", MIN = 2, MAX = 8, REGRESAN = true;
export const METAS = [5, 7, 10], META = 7;
export const RUMBOS = 32, VEL = 4.8;
/** La plaza: de −S a S, igual a lo ancho y a lo hondo. Atrás (−z) hay pared; por los otros tres lados te caes. */
export const COL = 1.5, columnas = (n) => (n > 4 ? 8 : 7), mitad = (n) => (columnas(n) * COL) / 2;
/** Un muro: qué tan grueso y qué tan altos sus pedazos · una persona, del centro a la orilla. */
export const GRUESO = 1, ALTO = 2.3, BAJO = 0.74, CUERPO = 0.34;
/** El brinco (0.7 s, 1.6 de alto) · desde qué altura ya libra · cuánto se queda en el piso quien se tropieza. */
export const BRINCO = 9.3, GRAVE = 27, LIBRA = 0.2, TIRADO = 750;
/** Con `justo`: cuánto después de que te agarró todavía cuenta como a tiempo · qué tan fuerte es el brinquito que ya no libra nada. */
export const JUSTO = 120, BRINQUITO = 4.2;
/** El tomate: cuánto tarda en caer, a cuántos les toca (del centro), desde qué altura ya te pasó por abajo, cuánto te tumba, cuánto después no te vuelven a dar, cada cuánto avienta uno cada quien y a los cuántos ms de caerse ya puede. */
export const TOMA = 950, RADIO = 1, SALVA = 0.75, TOMATAZO = 480, LIMPIO = 2400, OTRO = 2600, LLEGA = 1500;
/** El empujón: hasta dónde llega enfrente y a los lados, qué tan lejos manda, cuánto vuela, cuánto después no lo pueden volver a empujar, cada cuánto se puede y cuánto te detiene. `CHOQUE`: si se empujan entre sí (o dos al mismo) casi a la vez, cuentan los dos: por el internet nadie alcanzó a ver el del otro. */
export const ALCANCE = 1.7, PEGADO = 1.15, FRENTE = 0.2, EMPUJE = 1.9, VUELO = 260, INMUNE = 800, ENFRIA = 1100, AMAGO = 130, TOLERA = 0.6, CHOQUE = 160, CULPA = 1900;
/** Qué tanto mueves a quien está parado al caminar contra él (0–1). */
export const CEDE = 0.45;
/** La entrada: la plaza con el nombre · Pica y su voz · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2700, pica: 4700, muestra: 8400 }, INTRO = TOMAS.lugar + TOMAS.pica + TOMAS.muestra;
export const LISTA = 2500, FIN = 3000, GANO = 4200, SIGUE = 2600, FINAL = 36, CIERRA = 64, RONDAS = 30, DORMIDAS = 2;
/** Cada cuánto se cuenta (ms), cuánto espera la sala a que llegue lo de todos, hasta cuánto atrás acepta, cada cuánto manda todo y cuánto antes de asomarse se avisa un muro. */
export const PASO = 25, GRACIA = 160, ATRAS = 420, LATIDO = 400, VISTA = 850;
/** Para el teléfono, que no sabe cuándo acaba. */
export const TOPE = 150_000;
const BORRA = 1600;

/** v = qué tan rápido van (al empezar, ya en serio) · p = cada cuánto salen (ms) · avisa = cuánto se asoman · sube = en cuántos segundos llega a lo más difícil. */
export const NIVEL = {
  1: { v: [2.7, 4.5], p: [3300, 1900], avisa: 1350, sube: 40 },
  2: { v: [3.3, 5.8], p: [2900, 1450], avisa: 1100, sube: 31 },
  3: { v: [3.8, 6.7], p: [2500, 1200], avisa: 950, sube: 27 },
  4: { v: [4.3, 7.5], p: [2200, 1000], avisa: 850, sube: 23 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1000) / 1000, dado = (s, n) => Math.floor(next(s) * n), entre = (a, b, k) => a + (b - a) * k;
export const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Rumbo → hacia dónde. 0 = +x, 8 = hacia la cámara (+z), 24 = hacia atrás. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
/** ¿Puede aventar un tomate? Solo quien está fuera, con maldad. */
export const avienta = (s, p, t) => Boolean(s.maldad) && s.phase === "play" && !dePie(p) && t >= Math.max(p.to ? p.to + OTRO : 0, p.cae ? p.cae + LLEGA : 0);
/** De pie en esta ronda. Quien se cae queda con `out` hasta la que sigue: así el sacrificio nunca lo escoge. */
export const dePie = vivo;
export const quedan = (s) => s.players.filter(dePie).length;
export const volando = (p, t) => Boolean(p.k && t < p.k.u);
/** 3, 2 y 1; el último lugar de los que jugaron no gana nada. */
export const puntos = (lugar, n) => (lugar === 1 ? 3 : lugar >= n ? 0 : Math.max(0, 4 - lugar));

// ---------- Los muros ----------
/** De qué lado viene: 0 = de atrás hacia la cámara · 1 = de la izquierda · 2 = de la derecha. `u` = hacia donde camina el muro, `w` = a lo largo de él. */
export const suyo = (d, x, z) => (d === 0 ? { u: z, w: x } : { u: d === 1 ? x : -x, w: z }), aqui = (d, u, w) => (d === 0 ? { x: w, z: u } : { x: d === 1 ? u : -u, z: w });
/** Los que hay a esa hora: [{ id, d, v, f, e: ms desde que salió (menos de 0 = se está asomando), a: cuánto se asoma, u: dónde va su cara }]. */
export function muros(s, t) { const l = []; for (const [id, sale, d, v, f, a] of s.muros) { const e = t - s.at - sale; if (e < -a) continue; l.push({ id, d, v, f, e, a, u: -s.m + (Math.max(0, e) * v) / 1000 }); } return l; }
/** Lo que tarda en cruzar completo (ms). */
const cruza = (s, v) => ((2 * s.m + GRUESO + 1) / v) * 1000;
/** A qué altura van sus pies. */
export function alto(p, t) { const j = p.j; if (!j) return 0; const e = Math.max(0, t - j.a) / 1000; return Math.max(0, j.y + j.v * e - (GRAVE * e * e) / 2); }
const baja = (p, t) => Boolean(p.j) && (t - p.j.a) / 1000 >= p.j.v / GRAVE;
/** ¿Se encima con ese muro? Lo saca. Regresa 1 = lo trae de frente · 2 = topó de lado · 3 = le cayó encima a un pedazo bajo (si su centro ya pasó del otro lado se le perdona) · 0 = nada. */
export function topa(s, p, y, m, cae) {
  if (m.e < 0) return 0; const q = suyo(m.d, p.x, p.z), u1 = m.u, u0 = u1 - GRUESO; if (q.u >= u1 + CUERPO || q.u <= u0 - CUERPO || u0 > s.m + 0.4) return 0;
  const n = m.f.length, h = (i) => (m.f[i] === "2" ? ALTO : m.f[i] === "1" ? BAJO : 0), c = Math.min(n - 1, Math.max(0, Math.floor((q.w + s.m) / COL))); if (cae && m.f[c] === "1" && y <= BAJO && y >= 0.12 && q.u > u0 + 0.06) { const o = aqui(m.d, u1 + CUERPO, q.w); p.x = o.x; p.z = o.z; return 3; }
  for (let i = 0; i < n; i++) {
    if (y >= h(i) - LIBRA) continue; let j = i; while (j + 1 < n && y < h(j + 1) - LIBRA) j++; const w0 = i ? i * COL - s.m : -99, w1 = j < n - 1 ? (j + 1) * COL - s.m : 99; i = j; // los pedazos juntos son uno solo: nadie se atora en las uniones
    if (q.w <= w0 - CUERPO || q.w >= w1 + CUERPO) continue; const cu = Math.min(u1, Math.max(u0, q.u)), cw = Math.min(w1, Math.max(w0, q.w)), du = q.u - cu, dw = q.w - cw; let de = 2;
    if (!du && !dw) { const f = u1 - q.u, l = q.w - w0, r = w1 - q.w, b = q.u - u0; if (f <= Math.min(l, r) * 1.6 && f <= b) { q.u = u1 + CUERPO; de = 1; } else if (Math.min(l, r) <= b) q.w = l < r ? w0 - CUERPO : w1 + CUERPO; else q.u = u0 - CUERPO; }
    else { if (du * du + dw * dw >= CUERPO * CUERPO) continue; if (dw) q.w += Math.sign(dw) * Math.min(0.12, Math.sqrt(CUERPO * CUERPO - du * du) - Math.abs(dw)); /* su centro ya está en el hueco: se acomoda y pasa */ else if (du > 0) { q.u = u1 + CUERPO; de = 1; } else q.u = u0 - CUERPO; }
    const o = aqui(m.d, q.u, q.w); p.x = o.x; p.z = o.z; return de;
  }
  return 0;
}
/** Qué forma trae: `k` = qué tan difícil va (0–1). Siempre hay por dónde, menos al final de todo. */
function forma1(s, k, e) {
  const n = s.n, f = Array(n).fill("2"), libre = () => { for (let j = 0; j < 9; j++) { const i = dado(s, n); if (f[i] === "2" && (Math.abs(i - s.ult) > 1 || j > 6)) return i; } return dado(s, n); };
  if (e >= CIERRA) return f.join(""); const r = next(s);
  if (e >= FINAL) { const i = libre(); f[i] = r < 0.62 ? "0" : "1"; if (n > 7 && e < FINAL + 12) f[libre()] = "1"; s.ult = i; return f.join(""); }
  if (s.num > 1 && r < 0.26) { f.fill("1"); const i = libre(); if (k < 0.75) f[dado(s, n)] = "0"; if (k > 0.3) for (let j = 0; j < 1 + Math.round(k * 2); j++) f[dado(s, n)] = "2"; if (!f.includes("1")) f[i] = "1"; return f.join(""); } // una barda: hay que brincar
  const huecos = k < 0.25 ? 2 : 1, bajos = k < 0.12 ? 2 : k < 0.6 ? 1 + (n > 7 ? 1 : 0) : n > 7 ? 1 : dado(s, 2); let i = -1;
  for (let j = 0; j < huecos; j++) { i = libre(); f[i] = "0"; } for (let j = 0; j < bajos; j++) f[libre()] = "1"; s.ult = i; return f.join("");
}
/** Solo la sala sabe cuáles vienen: el teléfono no trae `rng` y se salta esto. */
function siembra(s, hasta) {
  if (s.rng === undefined || s.phase !== "play") return; const c = NIVEL[s.level], tope = hasta + VISTA + c.avisa - s.at;
  while (s.prox <= tope) {
    const a = Math.round(s.prox), e = a / 1000, k = Math.min(1, e / c.sube), mas = e > FINAL ? 1 + Math.min(0.35, (e - FINAL) * 0.012) : 1, v = corta(entre(c.v[0], c.v[1], k) * mas), l = [0, 1, 2].filter((d) => !d || s.sale[3 - d] <= a); // nunca dos encontrados: apachurrarían a quien quede en medio
    let d = l[dado(s, l.length)]; if (d === s.lado && next(s) < 0.75) d = l[dado(s, l.length)]; if (s.par && d === s.lado) d = d ? 0 : s.sale[1] > s.sale[2] ? 1 : 2; if (!s.num) d = 0; const av = Math.round(Math.max(420, Math.min(c.avisa, a - s.ido[d] - (GRUESO + 0.35) / v * 1000))); s.ido[d] = a; /* no se asoma hasta que el de antes, de ese lado, ya se fue de la orilla */ s.lado = d; s.num += 1; s.muros.push([s.num, a, d, v, forma1(s, k, e), av]); s.sale[d] = Math.max(s.sale[d], a + cruza(s, v) * 0.82);
    const junto = k > 0.42 && !s.par && next(s) < 0.2 + k * 0.25; s.par = junto; // de dos lados casi a la vez
    s.prox += junto ? entre(900, 520, k) : entre(c.p[0], c.p[1], k) / mas * (0.9 + next(s) * 0.2);
  }
}

// ---------- La gente ----------
const nuevo = () => ({ in: true, out: null, vuelve: false, score: 0, pts: 0, lugar: 0, sup: 0, saco: 0, cae: 0, x: 0, z: 0, vx: 0, vz: 0, d: -1, f: 24, g: 0, w: null, k: null, j: null, inm: 0, quieto: 0, tr: 0, c: 0, ci: 0, por: null, q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, meta = METAS.includes(options?.meta) ? options.meta : META;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, meta, n: columnas(count), m: mitad(count), ronda: 0, wait: 0, latido: 0, ya: now, gano: -1, gana: -1, duelo: null, extra: 0, sin: 0, tocado: false, muros: [], cola: [], hechos: [], orden: [], ...(options?.siempre === false ? { justo: true } : {}), ...(options?.maldad === true ? { maldad: true, tom: [] } : {}), rng: seed >>> 0, prox: 0, num: 0, ult: -9, lado: -1, par: false, sale: [0, 0, 0], ido: [-9e3, -9e3, -9e3], players: Array.from({ length: count }, nuevo) };
  if (s.maldad) for (const p of s.players) Object.assign(p, { mal: 0, to: 0, tin: 0 }); coloca(s); return s;
}
/** Todos en fila a la mitad de la plaza; en cada ronda, otro orden. */
function coloca(s) {
  const l = s.players.flatMap((p, i) => (p.in ? [i] : [])); for (let i = l.length - 1; i > 0; i--) { const j = dado(s, i + 1); [l[i], l[j]] = [l[j], l[i]]; } const paso = Math.min(2.2, (s.m * 2 - 1.6) / Math.max(1, l.length - 1));
  s.players.forEach((p) => Object.assign(p, { vx: 0, vz: 0, d: -1, f: 24, g: 0, w: null, k: null, j: null, inm: 0, quieto: 0, tr: 0, c: 0, ci: 0, cae: 0, out: null, por: null, lugar: 0, pts: 0 })); l.forEach((i, k) => Object.assign(s.players[i], { x: corta((k - (l.length - 1) / 2) * paso), z: 0.8 }));
  if (s.maldad) { s.tom = []; for (const p of s.players) p.to = p.tin = 0; } s.muros = []; s.cola = []; s.hechos = []; s.orden = []; s.gano = -1; s.prox = 1500; s.num = 0; s.ult = -9; s.lado = -1; s.par = false; s.sale = [0, 0, 0]; s.ido = [-9e3, -9e3, -9e3];
}
const di = (s, h) => s.hechos.push(h);
/** ¿Dónde está a esa hora? La misma cuenta para todos (solo adelanta lo que falta del pasito). */
export function donde(s, p, t) { if (s.phase !== "play" || p.cae || t <= s.ya) return { x: p.x, z: p.z }; const m = Math.min(PASO * 2, t - s.ya); return { x: p.x + p.vx * m, z: p.z + p.vz * m }; }
const apenas = (p, t) => Boolean(p.k && t - p.k.a <= CHOQUE);
/** Lo trae un muro. */
export const lleva = (p, t) => Boolean(p.c && t - p.c < 90);
export const puedeBrincar = (p, t) => dePie(p) && !p.j && !volando(p, t) && t >= p.tr;
export const puede = (p, t) => dePie(p) && (!volando(p, t) || apenas(p, t)) && t >= p.g + ENFRIA && t >= p.tr;
/** A quién le daría: enfrente hasta donde llega; a los lados y atrás, solo si está pegado. `v` = a quién le dio en la pantalla de quien empujó: ese manda. −1 = a nadie. */
export function alcance(s, seat, t, v = -1, f = s.players[seat].f) {
  const p = s.players[seat], o = donde(s, p, t), h = hacia(f), y = alto(p, t); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !dePie(q) || ((t < q.inm || volando(q, t)) && !(i === v && apenas(q, t))) || (Math.abs(alto(q, t) - y) > 1 && i !== v)) return; const a = donde(s, q, t), l = lejos(a, o), frente = l > 0.01 ? ((a.x - o.x) * h.x + (a.z - o.z) * h.z) / l : 1;
    if (l > (frente > FRENTE ? ALCANCE : PEGADO) + (i === v ? TOLERA : 0)) return; const k = l - 0.5 * frente - (i === v ? 9 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
function empuja(s, i, t, q, v) {
  const p = s.players[i], who = alcance(s, i, t, v); p.g = t; p.quieto = t + AMAGO; p.w = { a: t, v: who }; if (who < 0) return void di(s, { h: "aire", key: `g${i}.${q}`, i, t });
  const o = s.players[who], h = hacia(p.f); let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz) || 1; dx = dx / l + h.x * 0.9; dz = dz / l + h.z * 0.9; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; // hacia donde lo quieras mandar
  p.f = rumbo(dx, dz); const u = apenas(o, t) ? o.k.u : t + VUELO; o.k = { a: u - VUELO, u, x: corta(dx), z: corta(dz), by: i }; o.inm = u + INMUNE; o.por = { i, t }; di(s, { h: "empuja", key: `g${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z) });
}

/** Cae el tomate: a quien siga adentro del círculo lo tumba un momento. */
function tomates(s, t) {
  for (const o of s.tom) if (o.u > t - PASO && o.u <= t) { di(s, { h: "tomate", key: `m${o.k}`, i: o.i, t: o.u, x: o.x, z: o.z }); s.players.forEach((p, j) => { if (!dePie(p) || t < p.tin || alto(p, t) > SALVA || lejos(p, o) > RADIO) return; p.tin = t + LIMPIO; p.tr = Math.max(p.tr, t + TOMATAZO); s.players[o.i].mal += 1; di(s, { h: "tomatazo", key: `z${o.k}.${j}`, i: o.i, j, t, x: p.x, z: p.z }); }); }
  if (s.tom.length) s.tom = s.tom.filter((o) => o.u > t - 1200);
}

// ---------- La cuenta ----------
/** Un pasito: caminan, los empujan los muros, nadie se encima y a ver quién se cayó. */
function pasa(s, t) {
  siembra(s, t); const dt = PASO / 1000, l = muros(s, t), live = s.players.filter(dePie), y = new Map();
  for (const p of live) {
    p.x0 = p.x; p.z0 = p.z; if (p.k && t >= p.k.u) p.k = null; if (p.j && alto(p, t) <= 0 && baja(p, t)) p.j = null; y.set(p, alto(p, t));
    if (p.k) { const v = (EMPUJE * 1000) / VUELO; p.x += p.k.x * v * dt; p.z += p.k.z * v * dt; } else if (p.d >= 0 && t >= p.quieto && t >= p.tr) { const h = hacia(p.d); p.x += h.x * VEL * dt; p.z += h.z * VEL * dt; }
  }
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j]; if (Math.abs(y.get(a) - y.get(b)) > 0.9) continue; let dx = b.x - a.x, dz = b.z - a.z; const m = Math.hypot(dx, dz); if (m >= CUERPO * 2) continue; if (m < 0.001) { dx = 1; dz = 0; } else { dx /= m; dz /= m; }
      const wa = a.d >= 0 || a.k ? 1 : CEDE, wb = b.d >= 0 || b.k ? 1 : CEDE, sep = Math.min(CUERPO * 2 - m, 0.3), ka = (sep * wa) / (wa + wb); a.x -= dx * ka; a.z -= dz * ka; b.x += dx * (sep - ka); b.z += dz * (sep - ka);
    }
    for (const p of live) for (const m of l) { const r = topa(s, p, y.get(p), m, baja(p, t) && p.j.v === BRINCO); if (r === 1) { if (t - p.c > 150) p.ci = t; p.c = t; } else if (r === 3) { p.j = null; y.set(p, 0); if (t - p.c > 150) p.ci = t; p.c = t; p.tr = t + TIRADO; di(s, { h: "tropieza", key: `t${s.players.indexOf(p)}.${t - s.at}`, i: s.players.indexOf(p), d: m.d, t, x: corta(p.x), z: corta(p.z) }); } }
  }
  if (s.maldad) tomates(s, t); const caen = [];
  for (const p of live) {
    if (p.z < -s.m + CUERPO) p.z = -s.m + CUERPO; p.x = corta(p.x); p.z = corta(p.z); p.vx = (p.x - p.x0) / PASO; p.vz = (p.z - p.z0) / PASO; const fuera = Math.max(p.z, Math.abs(p.x)) - s.m - 0.12; delete p.x0; delete p.z0; if (fuera > 0 && (y.get(p) < 0.1 || fuera > 0.7)) caen.push(p);
  }
  caen.sort((a, b) => a.ci - b.ci || a.sup - b.sup);
  for (const p of caen) {
    if (quedan(s) < 2 && !s.practica) break; const i = s.players.indexOf(p), by = p.por && t - p.por.t < CULPA && dePie(s.players[p.por.i]) ? p.por.i : -1; p.lugar = quedan(s); p.cae = p.out = t; p.d = -1; p.k = p.j = null; p.sup += t - s.at; if (by >= 0) s.players[by].saco += 1; s.orden.push(i); s.latido = Math.min(s.latido, t);
    di(s, { h: "cae", key: `c${i}.${s.ronda}`, i, t, x: p.x, z: p.z, n: quedan(s), by });
  }
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA); if (s.muros.length) s.muros = s.muros.filter(([, a, , v]) => t - s.at - a < cruza(s, v) + 900);
  if (quedan(s) < 2 && !s.practica) s.until = t;
}
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (m.o && avienta(s, p, m.t)) { p.to = m.t; s.tom.push({ k: `${m.i}.${m.q}`, i: m.i, a: m.t, u: m.t + TOMA, x: m.o[0], z: m.o[1] }); } if (!dePie(p)) return; p.d = m.d; if (m.d >= 0) p.f = m.d; if (m.b && puedeBrincar(p, m.t)) p.j = { a: m.t, y: 0, v: s.justo && lleva(p, m.t) && m.t - p.ci > JUSTO ? BRINQUITO : BRINCO }; if (m.g && puede(p, m.t)) empuja(s, m.i, m.t, m.q, m.v); }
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
  const p = s.players[seat], o = s.maldad && Array.isArray(data?.o) && data.o.length === 2 && data.o.every(Number.isFinite) ? data.o.map((n) => corta(Math.min(s.m, Math.max(-s.m, n)))) : null; if (!p || s.phase !== "play" || dePie(p) === Boolean(o) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (dePie(p) === Boolean(o)) return false; const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300 || (o && !avienta(s, p, t))) return false;
  p.q = data.q; s.tocado = true; if (o) { forma(s, { i: seat, q: data.q, t, d: -1, o }); return true; } forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.b === 1 ? { b: 1 } : {}), ...(data.g === 1 ? { g: 1, ...(Number.isInteger(data.v) && s.players[data.v] ? { v: data.v } : {}) } : {}) }); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → (lista → play → fin) × las que hagan falta → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.latido, s.until + GRACIA) : s.until; }
function lista(s, now) { s.ronda += 1; s.players.forEach((p, i) => { p.in = !s.duelo || s.duelo.includes(i); p.vuelve = false; }); s.tocado = false; coloca(s); s.phase = "lista"; s.at = now; s.until = now + LISTA; }
/** Quienes van en primer lugar. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
/** Se acabó la ronda: los puntos de cada quien y si ya hay quien ganó. */
function acaba(s, now) {
  cuenta(s, s.until); const l = s.players.flatMap((p, i) => (p.in ? [i] : [])), w = s.players.findIndex(dePie); s.gano = w; if (w >= 0) { s.players[w].lugar = 1; s.players[w].sup += s.until - s.at; }
  for (const i of l) { const p = s.players[i]; p.pts = s.duelo ? 0 : puntos(p.lugar || l.length, l.length); p.score += p.pts; } for (const p of s.players) { p.d = -1; p.k = null; p.j = null; p.vx = p.vz = 0; } s.sin = s.tocado ? 0 : s.sin + 1;
  if (s.duelo) { if (w >= 0) s.gana = w; else if (++s.extra >= 3) s.gana = lugares(s)[0].seat; } else { const top = primeros(s); if (s.players[top[0]].score >= s.meta) { if (top.length === 1) s.gana = top[0]; else s.duelo = top; } }
  s.para = s.until - s.at; s.phase = "fin"; s.at = now; s.until = now + (s.gana >= 0 ? GANO : FIN); s.cola = [];
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now);
  if (s.phase === "lista") { s.phase = "play"; s.at = s.ya = now; s.wait = 0; s.until = now + TOPE; s.latido = now + LATIDO; siembra(s, now); return; }
  if (s.phase === "play") { s.latido = now + LATIDO; cuenta(s, now - GRACIA); siembra(s, now); if (now >= s.until + GRACIA) acaba(s, now); return; }
  if (s.gana < 0 && (s.sin >= DORMIDAS || s.ronda >= RONDAS)) s.gana = lugares(s)[0].seat; // nadie tocó nada en varias rondas: todos se fueron
  if (s.gana >= 0) { for (const p of s.players) { p.in = true; p.vuelve = false; } s.phase = "over"; s.over = true; s.at = s.until = now; return; } lista(s, now);
}
/** Dónde quedaron los muros al acabar la ronda. */
export const parados = (s) => (s.phase === "fin" ? muros({ ...s, at: 0 }, s.para) : []);
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; return; }
  cuenta(s, pausedAt); const k = Math.ceil((d + SIGUE) / PASO) * PASO; s.cola = []; for (const p of s.players) { p.d = -1; p.vx = p.vz = 0; for (const q of ["g", "inm", "quieto", "tr", "c", "ci", "cae", "out", "to", "tin"]) if (p[q]) p[q] += k; for (const q of [p.j, p.w]) if (q) q.a += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.por) p.por.t += k; } for (const h of s.hechos) h.t += k; for (const o of s.tom ?? []) { o.a += k; o.u += k; }
  s.at += k; s.until += k; s.ya += k; s.wait = s.ya; s.latido = s.wait + LATIDO; if (quedan(s) < 2) s.until = s.wait;
}
/** Si después de un sacrificio queda uno solo, esa ronda es suya; los que volaron regresan en la que sigue. */
export const queda = (s, i, now, t0) => { s.tocado = true; resume(s, now, t0); };

/** Sin el azar ni lo que viene. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, prox, num, ult, lado, par, sale, ido, tocado, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Más puntos (con el desempate); con los mismos, quien aguantó más tiempo de pie en toda la partida. */
const lugares = (s) => s.players.map((p, seat) => ({ seat, score: p.score, sup: p.sup })).sort((a, b) => (b.seat === s.gana) - (a.seat === s.gana) || b.score - a.score || (s.duelo ? s.duelo.includes(b.seat) - s.duelo.includes(a.seat) : 0) || b.sup - a.sup || a.seat - b.seat);
export function places(s) { if (!s.over) return null; return lugares(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })); }
