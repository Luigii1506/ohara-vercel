// Reglas de «La fuga de Impel Down» (dueño 2026-12-30), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Ultimate Chicken Horse, parada como Leap Day: cada quien pone una pieza en la torre y luego todos corren a la puerta de arriba. De 2 a 8.
//   · Escoge (dos piezas más que personas; el primero que la toca se la lleva) → Pon (la arrastras; todos a la vez) → Corre (una vida; el veneno de Magellan sube) → Puntos.
//   · Llegar 3 · llegar primero +1 · tu trampa tumbó a alguien +1 por cada uno. **Si llegan TODOS, nadie suma**: eso obliga a ponerlo más difícil.
//   · Son `rondas` (3 a 5; con más de 4 personas, 4 como máximo) y gana quien tenga más puntos. Empate en primer lugar = corren solo ellos y gana el que llegue antes (o el que haya subido más).
//   · Siempre se puede salir: una pieza solo se acepta con una RUTA que llegue. La busca el teléfono de quien la pone (impel-busca.js) y aquí solo se camina para ver que sí llega.
//   · Nadie choca con nadie y las trampas solo dependen de la hora: cada quien corre su propia carrera y el internet de otro no te afecta.
//   · Sacrificio: los dos que vuelan regresan en la ronda siguiente.
//
// Nadie manda su posición: al correr el teléfono manda { q: número, n: en qué paso (60 por segundo), b: qué trae apretado (1 = izquierda · 2 = derecha · 4 = brincar) }. `corre` es la MISMA cuenta en la
// sala y en cada teléfono. La sala cuenta `GRACIA` atrás: lo que llega un poco tarde vale a la hora en que se tocó.
// En «escoge» manda { e: cuál } y en «pon» { f: [x, y, giro], r: ruta } mientras la mueve y { p: [x, y, giro], r } para ponerla.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "impel", MIN = 2, MAX = 8, REGRESAN = true;
/** La torre, en cuadros. y = 0 es el piso; la puerta está hasta arriba. */
export const W = 9, H = 14, META = { x: 3.5, y: H - 2, w: 2, h: 2 };
/** Un paso: 60 por segundo. */
export const PASO = 1 / 60, MS = 1000 / 60;
/** Quien corre: lo que mide, qué tan rápido va, arranca y se detiene (en el piso, en el hielo y en el aire). */
export const ANCHO = 0.62, ALTO = 0.92, VEL = 5.4, ACEL = 60, FRENA = 70, AIRE = 42, ACEL_HIELO = 17, FRENA_HIELO = 4.5;
/** El brinco: gravedad, qué tan fuerte, cuánto se corta al soltar, lo más rápido que caes, qué tan despacio te resbalas en la pared y cómo sales de ella. */
export const G = 30, BRINCO = 12.2, CORTA = 0.45, CAE = 13, PARED = 2.1, PARED_VX = 6.2, PARED_VY = 11.2, SUELTA = 0.13, REBOTE = 17;
/** Lo que perdona: brincar un instante después de salirte de la orilla y apretar poquito antes de caer. */
export const COYOTE = 0.09, GUARDA = 0.12;
/** Cuánto te puede tapar el veneno antes de tumbarte. */
export const MOJA = 0.3;

export const PUNTOS = { meta: 3, primero: 1, trampa: 1 }, RONDAS = [3, 4, 5], RONDAS_YA = 5;
/** La entrada: la torre con el nombre · Magellan · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2700, jefe: 3700, muestra: 8400 }, INTRO = TOMAS.lugar + TOMAS.jefe + TOMAS.muestra;
export const ESCOGE = 7000, PON = 18_000, LISTA = 2700, SALDO = 6200, FINAL = 6600, SIGUE = 2600;
/** Cuánto espera la sala lo que viene en camino y cada cuánto manda todo el estado. */
export const GRACIA = 420, LATIDO = 450;
const BORRA = 2600;

/** T = el único ritmo de las trampas (s) · veneno = a los cuántos segundos ya no queda dónde pararse · malas = cuántas de las que salen son trampas (0–1). */
export const NIVEL = {
  1: { T: 3, veneno: 32, malas: 0.45 },
  2: { T: 2.4, veneno: 26, malas: 0.58 },
  3: { T: 2.1, veneno: 21, malas: 0.68 },
  4: { T: 1.8, veneno: 17, malas: 0.78 },
};
/** Las piezas: cuánto miden, si se giran, si se pisan y si tumban. */
export const PIEZAS = {
  cera: { w: 3, h: 1, gira: true, pisa: true }, cerita: { w: 2, h: 1, gira: true, pisa: true }, goma: { w: 1, h: 1, pisa: true }, hielo: { w: 3, h: 1, gira: true, pisa: true },
  agujas: { w: 1, h: 1, mala: true }, agujas2: { w: 2, h: 1, gira: true, mala: true }, mazo: { w: 1, h: 1, mala: true }, canon: { w: 1, h: 1, gira: true, pisa: true, mala: true }, lumbre: { w: 1, h: 1, pisa: true, mala: true },
  bomba: { w: 1, h: 1 },
};
const BUENAS = ["cera", "cera", "cerita", "goma", "goma", "hielo"], MALAS = ["agujas", "agujas2", "agujas2", "mazo", "mazo", "canon", "canon", "lumbre", "lumbre"];
/** Lo que mide el mazo (del centro a la bola), qué tan cerca te da y hasta dónde sube la lumbre. */
export const BRAZO = 1.5, BOLA = 0.37, LLAMA = { x: 0.22, w: 0.56, h: 1.7 }, PINCHA = 0.16;

/** Las torres: lo que trae cada una, [x, y, ancho, alto]. Cada una sale también al revés (espejo): `mapa` 0–5. */
const TORRES = [
  [[0, 1.5, 3, 0.5], [4.5, 3.5, 3, 0.5], [0, 5.5, 3, 0.5], [4.5, 7.5, 3, 0.5], [0, 9.5, 2, 0.5], [3, 11.5, 3, 0.5]],
  [[0, 1.5, 2.5, 0.5], [6.5, 1.5, 2.5, 0.5], [3, 3.5, 3, 0.5], [0, 5.5, 2.5, 0.5], [6.5, 5.5, 2.5, 0.5], [3, 7.5, 3, 0.5], [0, 9.5, 2, 0.5], [7, 9.5, 2, 0.5], [3, 11.5, 3, 0.5]],
  [[6, 1.5, 3, 0.5], [3, 3.5, 2.5, 0.5], [0, 5.5, 2.5, 0.5], [3.5, 7.5, 2, 0.5], [7, 9.5, 2, 0.5], [3, 11.5, 3, 0.5]],
];
export const MAPAS = TORRES.length * 2, base = (mapa) => TORRES[mapa >> 1].map(([x, y, w, h]) => [mapa & 1 ? W - x - w : x, y, w, h]);

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1e5) / 1e5, revuelve = (s, l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const cruza = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

// ---------- Las piezas ----------
export const tam = (p) => { const d = PIEZAS[p.k]; return d.gira && p.k !== "canon" && p.g & 1 ? [d.h, d.w] : [d.w, d.h]; };
/** Qué pieza hay en ese cuadro. */
export const enCuadro = (piezas, x, y) => piezas.find((p) => { const [w, h] = tam(p); return x >= p.x && x < p.x + w && y >= p.y && y < p.y + h; }) ?? null;
/** ¿Cabe ahí? Adentro, sin encimarse, y sin tapar ni donde salen ni la puerta. La bomba va sobre una pieza de otra ronda. */
export function cabe(s, p) {
  if (p.k === "bomba") { const q = enCuadro(s.piezas, p.x, p.y); return Boolean(q && q.r < s.ronda); }
  const [w, h] = tam(p); if (p.x < 0 || p.y < 1 || p.x + w > W || p.y + h > H) return false; const choca = (x, y, a, b) => cruza(p.x, p.y, w, h, x, y, a, b);
  if (choca(2.6, 0, 3.8, 2.6) || choca(META.x - 0.6, H - 2.6, META.w + 1.2, 2.6)) return false;
  if (p.k === "mazo") { const dx = Math.max(2.4 - (p.x + 0.5), (p.x + 0.5) - 6.6, 0), dy = Math.max(p.y + 0.5 - ALTO, 0); if (Math.hypot(dx, dy) < BRAZO + BOLA + 0.05) return false; } // que no barra donde salen
  if (base(s.mapa).some((b) => choca(...b))) return false; return !s.piezas.some((q) => { const [a, b] = tam(q); return choca(q.x, q.y, a, b); });
}

/** Lo que hay en la torre, listo para correr: lo macizo, lo que tumba, el ritmo y el veneno. */
function arma(mapa, level, piezas) {
  const c = NIVEL[level], sol = base(mapa).map((b) => [...b, ""]); for (const p of piezas) if (PIEZAS[p.k].pisa) { const [w, h] = tam(p); sol.push([p.x, p.y, w, h, p.k]); }
  return { sol, T: c.T, LIM: c.veneno, tiro: 14.4 / c.T, malas: piezas.filter((p) => PIEZAS[p.k].mala).map((p) => { const [w, h] = tam(p); return { id: p.id, d: p.d, k: p.k, x: p.x, y: p.y, w, h, g: p.g, al: p.k === "canon" ? alcance(p, sol) : 0 }; }) };
}
const hechas = new WeakMap();
/** Lo mismo, guardado mientras no cambien las piezas. */
export function torre(s) { const v = hechas.get(s.piezas); if (v && v.n === s.piezas.length && v.k === s.mapa * 10 + s.level) return v.m; const m = arma(s.mapa, s.level, s.piezas); hechas.set(s.piezas, { n: s.piezas.length, k: s.mapa * 10 + s.level, m }); return m; }
/** La torre como quedaría con esa pieza puesta (o sin la que quita la bomba). */
export const con = (s, p) => arma(s.mapa, s.level, p.k === "bomba" ? s.piezas.filter((q) => q !== enCuadro(s.piezas, p.x, p.y)) : [...s.piezas, { ...p, id: 0, d: -1 }]);
/** Hasta dónde llega un tiro: lo para lo macizo. */
function alcance(p, sol) { const d = p.g & 1 ? -1 : 1, y = p.y + 0.5, de = p.x + (d > 0 ? 1 : 0); let x = de; for (let n = 0; n < 40 && x > 0 && x < W; n++) { x += d * 0.25; if (sol.some((b) => !(b[0] === p.x && b[1] === p.y) && x > b[0] && x < b[0] + b[2] && y + 0.14 > b[1] && y - 0.14 < b[1] + b[3])) break; } return Math.abs(x - de); }
/** En qué va el ritmo (0–1). La muestra, la espera y la carrera usan la misma. */
export const ritmo = (m, t) => { const f = (t / m.T) % 1; return f < 0 ? f + 1 : f; };
/** Dónde va la bola del mazo. Redondeado: el seno cambia tantito entre navegadores. */
export function bola(m, p, t) { const a = ritmo(m, t) * Math.PI * 2; return { x: corta(p.x + 0.5 + Math.cos(a) * BRAZO), y: corta(p.y + 0.5 + Math.sin(a) * BRAZO) }; }
/** Dónde va la bala del cañón (null = todavía no dispara otra). */
export function bala(m, p, t) { const r = ritmo(m, t) * m.T * m.tiro, d = p.g & 1 ? -1 : 1; return r < p.al ? { x: p.x + (d > 0 ? 1 : 0) + d * r, y: p.y + 0.5 } : null; }
export const prendida = (m, t) => ritmo(m, t) > 0.5;
/** Hasta dónde va el veneno. */
export const veneno = (m, t) => { const de = m.LIM * 0.25; return t < de ? -1 : ((t - de) / (m.LIM - de)) * H; };
/** ¿Qué lo tumba en (x, y) a esa hora? */
export function mata(m, x, y, t) {
  for (const p of m.malas) {
    if (p.k === "agujas" || p.k === "agujas2") { if (cruza(x, y, ANCHO, ALTO, p.x + PINCHA, p.y + PINCHA, p.w - PINCHA * 2, p.h - PINCHA * 2)) return p; }
    else if (p.k === "mazo") { if (Math.abs(x - p.x) > 3 || Math.abs(y - p.y) > 3) continue; const b = bola(m, p, t), dx = Math.max(Math.abs(x + ANCHO / 2 - b.x) - ANCHO / 2, 0), dy = Math.max(Math.abs(y + ALTO / 2 - b.y) - ALTO / 2, 0); if (dx * dx + dy * dy < BOLA * BOLA) return p; }
    else if (p.k === "canon") { if (y > p.y + 0.65 || y + ALTO < p.y + 0.35) continue; const b = bala(m, p, t); if (b && cruza(x, y, ANCHO, ALTO, b.x - 0.2, p.y + 0.35, 0.4, 0.3)) return p; }
    else if (prendida(m, t) && cruza(x, y, ANCHO, ALTO, p.x + LLAMA.x, p.y + 1, LLAMA.w, LLAMA.h)) return p;
  }
  return null;
}

// ---------- Correr ----------
/** Recién salido. `su` = pisa · `pa` = pegado a la pared (−1, 1) · `co`, `gu` = lo que perdona · `sl` = saliendo de una pared · `ar` = subiendo de un brinco · `hi` = en hielo · `ve` = para dónde ve */
export const nace = (x = W / 2 - ANCHO / 2) => ({ x, y: 0, vx: 0, vy: 0, su: 1, pa: 0, co: 0, gu: 0, sl: 0, ar: 0, hi: 0, ve: 1 });
/** Un paso (1/60 s). `b` = lo que trae apretado; el brinco se pide con `pideBrinco`. */
export function paso(m, e, b) {
  const dt = PASO, mv = (b & 2 ? 1 : 0) - (b & 1 ? 1 : 0), so = b & 4; if (mv) e.ve = mv;
  e.co = e.su ? COYOTE : Math.max(0, e.co - dt); e.sl = Math.max(0, e.sl - dt);
  if (e.sl <= 0) { const quiere = mv * VEL, a = (e.su ? (e.hi ? (mv ? ACEL_HIELO : FRENA_HIELO) : mv ? ACEL : FRENA) : AIRE) * dt; e.vx += Math.max(-a, Math.min(a, quiere - e.vx)); }
  if (e.gu > 0) { if (e.co > 0) { e.vy = BRINCO; e.gu = 0; e.co = 0; e.su = 0; e.ar = 1; } else if (e.pa) { e.vy = PARED_VY; e.vx = -e.pa * PARED_VX; e.ve = -e.pa; e.sl = SUELTA; e.gu = 0; e.pa = 0; e.ar = 1; } }
  e.gu = Math.max(0, e.gu - dt); if (e.ar && !so && e.vy > 0) { e.vy *= CORTA; e.ar = 0; } if (e.vy <= 0) e.ar = 0;
  e.vy -= G * dt; const tope = e.pa && e.vy < 0 ? PARED : CAE; if (e.vy < -tope) e.vy = -tope;
  let x = e.x + e.vx * dt; e.pa = 0; if (x < 0) { x = 0; e.pa = -1; } else if (x > W - ANCHO) { x = W - ANCHO; e.pa = 1; }
  for (const s of m.sol) if (cruza(x, e.y + 0.02, ANCHO, ALTO - 0.04, s[0], s[1], s[2], s[3])) { if (e.vx > 0) { x = s[0] - ANCHO; e.pa = 1; } else if (e.vx < 0) { x = s[0] + s[2]; e.pa = -1; } }
  if (e.pa) { e.vx = 0; if (e.su || mv !== e.pa) e.pa = 0; } e.x = corta(x);
  let y = e.y + e.vy * dt; e.su = 0; if (y <= 0) { y = 0; e.su = 1; e.hi = 0; }
  for (const s of m.sol) if (cruza(e.x + 0.01, y, ANCHO - 0.02, ALTO, s[0], s[1], s[2], s[3])) {
    if (e.vy <= 0) { y = s[1] + s[3]; if (s[4] === "goma") { e.vy = REBOTE; e.su = 0; e.ar = 0; e.y = corta(y); return e; } e.su = 1; e.hi = s[4] === "hielo" ? 1 : 0; } else { y = s[1] - ALTO; e.vy = 0; e.ar = 0; }
  }
  if (e.su) { e.vy = 0; e.pa = 0; } if (y > H - ALTO) { y = H - ALTO; if (e.vy > 0) e.vy = 0; } e.y = corta(y); e.vx = corta(e.vx); e.vy = corta(e.vy); return e;
}
/** Cambió lo que trae apretado. Apretar el brinco se guarda un instante: vale aunque sueltes luego luego. */
export const pideBrinco = (e, antes, b) => { if (b & 4 && !(antes & 4)) e.gu = GUARDA; };
export const llego = (e) => Boolean(e.su) && e.y >= H - 2.05 && e.x + ANCHO > META.x && e.x < META.x + META.w;
/** Sigue la carrera de `p` hasta el paso `n`: su estado, lo que tocó (`c`, en orden) y si ya acabó (`fin`: "meta", "veneno" o la pieza que lo tumbó). */
export function corre(m, p, n, libre = false) {
  while (!p.fin && p.n < n) {
    while (p.c.length && p.c[0][0] <= p.n) { const [, b] = p.c.shift(); pideBrinco(p.e, p.b, b); p.b = b; }
    paso(m, p.e, p.b); p.n += 1; const e = p.e, t = p.n * PASO; if (e.su && e.y > p.alto) p.alto = e.y; const q = mata(m, e.x, e.y, t);
    if (q) p.fin = { n: p.n, c: "pieza", id: q.id, d: q.d, k: q.k }; else if (!libre && veneno(m, t) > e.y + MOJA) p.fin = { n: p.n, c: "veneno" }; else if (llego(e)) p.fin = { n: p.n, c: "meta" };
  }
  return p;
}
// Una ruta = lo que hay que apretar cada `TRAMO` pasos, una letra por tramo (la suma de lo apretado). Es la prueba de que se puede salir.
export const TRAMO = 7, RUTA_MAX = 320;
/** ¿Esa ruta llega? */
export function sirve(m, ruta) {
  if (typeof ruta !== "string" || !ruta || ruta.length > RUTA_MAX || !/^[0-7]+$/.test(ruta)) return false; const e = nace(); let b = 0, n = 0;
  for (const q of ruta) { pideBrinco(e, b, +q); b = +q; for (let i = 0; i < TRAMO; i++) { paso(m, e, b); n += 1; if (mata(m, e.x, e.y, n * PASO) || veneno(m, n * PASO) > e.y) return false; if (llego(e)) return true; } } return false;
}
/** Una salida para cada torre vacía (la del espejo es la misma al revés). Las saca `cloudflare-juegos/prueba-impel.mjs --rutas`. */
export const SALIDAS = ["6555156665552666666660662552255556666066625555555555566666555", "66666605554555526666605554566111666666155555", "666666606625555452266662555516655552666666155555"];
export const salida = (mapa) => (mapa & 1 ? SALIDAS[mapa >> 1].replace(/./g, (q) => String((+q & 4) | (+q & 1 ? 2 : 0) | (+q & 2 ? 1 : 0))) : SALIDAS[mapa >> 1]);

// ---------- La partida ----------
const nuevo = () => ({ in: true, out: null, vuelve: false, score: 0, llegadas: 0, tumbo: 0, ms: 0, tiene: -1, puso: false, f: null, r: null, x0: 0, e: nace(), n: 0, b: 0, c: [], alto: 0, fin: null, q: 0 });
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
/** En qué paso va la carrera a esa hora. */
export const pasoDe = (s, t) => Math.max(0, Math.floor((t - s.at) / MS + 1e-6));
export const horaDe = (s, n) => s.at + n * MS;
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, quiere = RONDAS.includes(options?.rondas) ? options.rondas : RONDAS_YA;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, rondas: count > 4 ? Math.min(4, quiere) : quiere, ronda: 0, mapa: 0, wait: 0, latido: 0, tocado: false, gana: -1, des: null, saldo: null, mesa: [], piezas: [], ruta: "", hechos: [], sig: 0, rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  s.mapa = Math.floor(next(s) * MAPAS); s.ruta = salida(s.mapa); return s;
}
const di = (s, h) => { s.hechos = s.hechos.filter((q) => q.t > h.t - BORRA); s.hechos.push({ key: `${h.h}${++s.sig}`, ...h }); };

/** Salen las piezas: dos más que personas, revueltas buenas y malas según la dificultad. */
function escoge(s, now) {
  s.ronda += 1; for (const p of s.players) Object.assign(p, { in: true, vuelve: false, out: null, tiene: -1, puso: false, f: null, r: null, fin: null });
  const n = s.players.length + 2, malas = Math.min(n - 1, Math.max(1, Math.round(n * NIVEL[s.level].malas + next(s) - 0.5))), saca = (l, k) => { const q = []; while (q.length < k) q.push(...revuelve(s, [...l])); return q.slice(0, k); };
  const l = [...saca(MALAS, malas), ...saca(BUENAS, n - malas)]; if (s.piezas.length > 2 && next(s) < 0.7) l[l.length - 1] = "bomba"; s.mesa = revuelve(s, l).map((k) => ({ k, d: -1 })); s.phase = "escoge"; s.at = now; s.until = now + ESCOGE; s.saldo = null; s.tocado = false;
}
function pon(s, now) {
  s.players.forEach((p, i) => { if (p.tiene >= 0) return; const k = s.mesa.findIndex((q) => q.d < 0); s.mesa[k].d = i; p.tiene = k; }); // quien no escogió se queda con la primera que sobra
  s.phase = "pon"; s.at = now; s.until = now + PON;
}
/** Todos a sus lugares: repartidos abajo, y en cada ronda en otro orden. */
function lista(s, now) {
  const l = s.players.flatMap((p, i) => (p.in ? [i] : [])), n = l.length, ancho = Math.min(2.9, 0.75 * (n - 1)); l.forEach((_, k) => { const i = l[(k + s.ronda) % n], x = corta(W / 2 - ANCHO / 2 + (n > 1 ? (k / (n - 1) - 0.5) * ancho : 0)); Object.assign(s.players[i], { x0: x, e: nace(x), n: 0, b: 0, c: [], alto: 0, fin: null, out: null }); });
  s.phase = "lista"; s.at = now; s.until = now + LISTA;
}
/** ¿Se puede poner ahí? Regresa la ruta que lo prueba, o null. Primero la que ya se sabía; si no, la que mandó el teléfono. */
export function prueba(s, p, ruta) { const m = con(s, p); return sirve(m, s.ruta) ? s.ruta : ruta && sirve(m, ruta) ? ruta : null; }
const pieza = (s, i, [x, y, g]) => ({ k: s.mesa[s.players[i].tiene].k, x, y, g: g & 1 });
function coloca(s, i, donde, ruta, t) {
  const p = s.players[i], q = pieza(s, i, donde); if (!cabe(s, q)) return "lugar"; const r = prueba(s, q, ruta); if (!r) return "salida"; s.ruta = r; p.puso = true; p.f = p.r = null;
  if (q.k === "bomba") { const b = enCuadro(s.piezas, q.x, q.y); s.piezas = s.piezas.filter((o) => o !== b); di(s, { h: "pum", i, t, x: b.x, y: b.y, k: b.k, g: b.g, d: b.d }); } else { s.piezas = [...s.piezas, { id: ++s.sig, ...q, d: i, r: s.ronda }]; di(s, { h: "puso", i, t, id: s.sig }); }
  return "";
}
const donde = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isInteger) && v[0] >= 0 && v[0] < W && v[1] >= 0 && v[1] < H && v[2] >= 0 && v[2] < 4;
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p?.in || !data) return false;
  if (s.phase === "escoge") {
    const m = s.mesa[data.e]; if (!Number.isInteger(data.e) || !m || m.d >= 0 || now >= s.until) return false; if (p.tiene >= 0) s.mesa[p.tiene].d = -1; m.d = seat; p.tiene = data.e; s.tocado = true; di(s, { h: "toma", i: seat, t: now, e: data.e });
    if (s.players.every((q) => q.tiene >= 0)) s.until = Math.min(s.until, now + 1100); return true;
  }
  if (s.phase === "pon") {
    if (p.puso || now >= s.until + 200) return false; const ruta = typeof data.r === "string" && data.r.length <= RUTA_MAX ? data.r : null; if (donde(data.f)) { p.f = data.f; p.r = ruta; s.tocado = true; return true; }
    if (!donde(data.p)) return false; s.tocado = true; const por = coloca(s, seat, data.p, ruta, now); if (por) di(s, { h: "no", i: seat, t: now, por }); else if (s.players.every((q) => !q.in || q.puso)) s.until = Math.min(s.until, now + 1300); return true;
  }
  if (s.phase !== "play" || now < s.wait - 300 || p.fin || !Number.isInteger(data.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.n) || !Number.isInteger(data.b) || data.b < 0 || data.b > 7) return false;
  const m = torre(s), va = pasoDe(s, now); corre(m, p, pasoDe(s, now - GRACIA)); if (p.fin || p.c.length > 60) return false; p.q = data.q; s.tocado = true; p.c.push([Math.max(p.n, p.c.at(-1)?.[0] ?? 0, Math.min(data.n, va + 3)), data.b, data.q]); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const p = s.players[seat]; if (s.phase === "pon") return data.f && !p.puso ? { f: p.f, i: seat } : null; if (s.phase !== "play") return null; const c = p.c.findLast((q) => q[2] === data.q); return c ? { m: c, i: seat } : null; };
/** Lo mismo, en el teléfono: anota lo que otro (o yo) tocó. */
export const forma = (s, i, m) => { const p = s.players[i]; if (!p || p.fin || m[2] <= p.q) return false; p.q = m[2]; p.c.push([Math.max(p.n, p.c.at(-1)?.[0] ?? 0, m[0]), m[1], m[2]]); return true; };

/** Los puntos de la ronda. */
function suma(s) {
  const llegan = s.players.flatMap((p, i) => (p.in && p.fin?.c === "meta" ? [i] : [])), antes = Math.min(...llegan.map((i) => s.players[i].fin.n)), todos = llegan.length === s.players.length;
  return { todos, llegan: [...llegan].sort((a, b) => s.players[a].fin.n - s.players[b].fin.n), de: s.players.map((p, i) => { const tumbo = s.players.filter((q, j) => j !== i && q.in && q.fin?.c === "pieza" && q.fin.d === i).length, meta = llegan.includes(i) ? PUNTOS.meta : 0, primero = meta && p.fin.n === antes ? PUNTOS.primero : 0; return { meta, primero, tumbo, total: todos ? 0 : meta + primero + tumbo * PUNTOS.trampa }; }) };
}
function termina(s, now) {
  for (const p of s.players) { p.b = 0; p.c = []; if (p.in && p.fin?.c === "meta") p.ms += p.fin.n; } if (!s.tocado) s.dormidos = true; s.phase = "puntos"; s.at = now;
  if (s.des) { // solo los empatados: el que llegó antes; si nadie llegó, el que subió más
    const l = [...s.des].sort((a, b) => { const x = s.players[a], y = s.players[b], m = (p) => (p.fin?.c === "meta" ? p.fin.n : 1e6); return m(x) - m(y) || y.alto - x.alto || (y.fin?.n ?? 0) - (x.fin?.n ?? 0) || y.llegadas - x.llegadas || x.ms - y.ms || a - b; }); s.gana = l[0]; s.des = l; s.until = now + FINAL; return;
  }
  s.saldo = suma(s); s.saldo.de.forEach((q, i) => { const p = s.players[i]; p.score += q.total; p.tumbo += q.tumbo; if (q.meta) p.llegadas += 1; }); s.until = now + SALDO;
}
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.latido, s.until + GRACIA) : s.until; }
function acaba(s, now) { for (const p of s.players) { p.vuelve = false; p.in = true; } s.phase = "over"; s.over = true; s.at = s.until = now; }
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return escoge(s, now); if (s.phase === "escoge") return pon(s, now);
  if (s.phase === "pon") { s.players.forEach((p, i) => { if (p.in && !p.puso && p.f) coloca(s, i, p.f, p.r, now); p.f = p.r = null; }); return lista(s, now); } // se acabó el tiempo: vale donde la dejó
  if (s.phase === "lista") { s.phase = "play"; s.at = now; s.wait = 0; s.until = now + NIVEL[s.level].veneno * 1000; s.latido = now + LATIDO; return; }
  if (s.phase === "play") {
    s.latido = now + LATIDO; const m = torre(s), n = pasoDe(s, Math.min(now - GRACIA, s.until)); let faltan = 0; for (const p of s.players) { if (!p.in) continue; corre(m, p, n); if (p.fin) p.out ??= Math.round(horaDe(s, p.fin.n)); else faltan += 1; }
    if (!faltan || now >= s.until + GRACIA) { for (const p of s.players) if (p.in && !p.fin) { p.fin = { n: p.n, c: "veneno" }; p.out = now; } termina(s, now); } return;
  }
  // puntos → otra ronda, el desempate o se acabó
  if (s.gana < 0) { const l = primeros(s); if (s.dormidos) s.gana = s.players.some((p) => p.score) ? orden(s)[0].seat : -1; else if (s.ronda < s.rondas) return escoge(s, now); else if (l.length === 1) s.gana = l[0]; else { s.des = l; s.ronda += 1; s.players.forEach((p, i) => { p.in = l.includes(i); p.vuelve = false; p.out = null; p.fin = null; }); s.saldo = null; return lista(s, now); } } acaba(s, now);
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); for (const h of s.hechos) h.t += d; if (s.phase !== "play") { s.at += d; s.until += d; return; }
  const m = torre(s), n = pasoDe(s, pausedAt), k = d + SIGUE; for (const p of s.players) if (p.in && !p.fin) { corre(m, p, n); p.b = 0; p.c = []; p.e.gu = 0; } s.at += k; s.until += k; s.wait = pausedAt + k; s.latido = s.wait + LATIDO;
}
/** Si después de un sacrificio queda uno solo, sigue corriendo: todavía tiene que llegar. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, sig, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Más puntos; con los mismos (del 2.º para abajo), quien llegó más veces, quien tumbó a más y quien tardó menos. */
const orden = (s) => s.players.map((p, seat) => ({ p, seat })).sort((a, b) => (b.seat === s.gana) - (a.seat === s.gana) || b.p.score - a.p.score || (s.des && s.des.includes(a.seat) && s.des.includes(b.seat) ? s.des.indexOf(a.seat) - s.des.indexOf(b.seat) : 0) || b.p.llegadas - a.p.llegadas || b.p.tumbo - a.p.tumbo || a.p.ms - b.p.ms || a.seat - b.seat);
export function places(s) { if (!s.over) return null; return orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.p.score })); }
