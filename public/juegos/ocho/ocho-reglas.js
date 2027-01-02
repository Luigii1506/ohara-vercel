// Reglas de «El ocho loco de Law» (dueño 2027-01-02: «Ocho loco (tipo UNO). Color o número, +2, +4, reversa y “te salto”. Es el mejor para fregar a los demás»), sin nada de dibujo.
// Las usan la sala (cloudflare-juegos/) y el teléfono. Es el juego de siempre:
//   · En tu turno echas una carta del mismo COLOR o del mismo NÚMERO (o dibujo) que la de arriba. Si no tienes, o no quieres, tomas una; si esa sí queda, la puedes echar.
//   · +2 = quien sigue toma dos y pierde su turno · Reversa = se juega para el otro lado (con dos personas, vuelves a tirar) · ¡Te salto! = quien sigue pierde su turno.
//   · El 8 es el loco: se echa siempre y escoges el color. El 8 +4 además le da cuatro a quien sigue.
//   · Te queda UNA carta → tienes que gritar «¡Última!». Si se te pasa y alguien te cacha, tomas dos.
//   · Quien se queda sin cartas gana la ronda. 3, 2 y 1 puntos; el último lugar no gana nada. Empate en primer lugar = otra ronda cortita solo entre ellos.
// Lo que se escoge: cuántas cartas (0 = automático) · rondas · `acumula` = un +2 se contesta con otro +2 (o un +4) y el siguiente se las come todas · `siete` = quien echa un 7 cambia su mano con alguien
//   · `vistas` = el stream ve las cartas de todos.
//
// SECRETO: el mazo nunca sale en `view`, y `para` le manda a cada quien solo sus cartas. OBS ve las de todos con una llave firmada por Ohara (`TODAS`), como en el póker. Se baraja con el azar
// fuerte del sistema (crypto), NO con la semilla de la mesa: viendo tu mano se podría adivinar lo demás.
// El teléfono manda { k: qué turno, j: "c" echar | "t" tomar | "p" me la quedo, c: cuál, o: color del 8, q: con quién cambio } · { u: 1 } ¡Última! · { z: a quién caché } · { e: gesto } · { v: 1 } aquí estoy.
// Contrato de un juego de mesa: ver cloudflare-juegos/README.md.
export const KEY = "ocho", MIN = 2, MAX = 8;
/** El lugar de OBS en `para`: ve las cartas de todos. Lo mismo que TODAS en cloudflare-juegos/src/index.ts. */
export const TODAS = -2;
export const RONDAS = [1, 2, 3], RONDA = 1, CARTAS = [0, 5, 7, 10], DUELO = 3;
/** ms para decidir. */
export const NIVEL = { 1: { turno: 20_000 }, 2: { turno: 13_000 }, 3: { turno: 9000 }, 4: { turno: 6000 } };
/** La entrada: el submarino con el nombre · Law · una mano de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2800, law: 3000, muestra: 12_200 }, INTRO = TOMAS.lugar + TOMAS.law + TOMAS.muestra;
/** Antes de cada ronda · al acabar la ronda · al acabar la partida. */
export const LISTA = 2000, FIN = 4200, FINAL = 5200;
/** Lo que tarda cada cosa: una carta normal, una con efecto, cambiar manos, tomar una, y comerse varias (más `CADA` por carta). */
export const VA = 560, EFECTO = 1050, CAMBIA = 1900, TOMA = 620, COME = 1000, CADA = 130;
/** Un toque que salió a tiempo puede llegar un poquito tarde · a quien ya no contesta no se le espera · lo menos que queda para decidir si echas la que tomaste. */
export const GRACIA = 450, AUSENTE = 1100, PIENSA = 4500;
/** ¡Última!: cuánto tiene de ventaja para gritarlo antes de que lo puedan cachar · hasta cuándo lo pueden cachar · cuántas se come. */
export const VENTAJA = 1100, CACHAR = 5200, CASTIGO = 2;
/** Lo más que dura una ronda: de ahí en adelante, una vuelta más y gana quien tenga menos. */
export const TOPE = 240_000;
/** Si NADIE toca nada en este rato, se fueron todos: se acaba. Un solo turno perdido nunca termina la partida. */
export const QUIETOS = 60_000;
export const GESTOS = 6, CADA_GESTO = 1800;

// Una carta = color × 16 + valor. Colores 0 rojo · 1 azul · 2 verde · 3 amarillo · 4 los locos.
export const MAS2 = 10, REVERSA = 11, SALTO = 12, LOCO = 72, LOCO4 = 77;
export const col = (c) => c >> 4, val = (c) => c & 15, loco = (c) => c >> 4 === 4;
/** Cuánto pesa en la mano (para desempatar a quienes terminan con las mismas). */
export const peso = (c) => (loco(c) ? 50 : val(c) > 9 ? 20 : val(c));
/** La baraja: 100 cartas. De cada color, un 0, dos de cada 1–7 y 9, y dos de cada +2, reversa y salto; cuatro 8 y cuatro 8 +4. */
export const BARAJA = (() => { const l = []; for (let k = 0; k < 4; k++) for (const v of [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12]) l.push(k * 16 + v); for (let i = 0; i < 4; i++) l.push(LOCO, LOCO4); return l; })();

/** Un entero al azar de 0 a n − 1, parejo y que nadie puede adivinar. */
function azar(n) { const tope = Math.floor(4294967296 / n) * n, u = new Uint32Array(1); do crypto.getRandomValues(u); while (u[0] >= tope); return u[0] % n; }
function revuelve(l) { for (let i = l.length - 1; i > 0; i--) { const j = azar(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; }

/** ¿Sigue en la ronda? */
export const juega = (p) => p.in;
const vivos = (s) => s.players.flatMap((p, i) => (p.in ? [i] : []));
/** Quién sigue, `k` lugares más adelante, para el lado en que va el juego. */
export function sigue(s, i, k = 1) { const n = s.players.length; let j = i; for (let q = 0; q < k; q++) do j = (j + s.dir + n) % n; while (!s.players[j].in); return j; }
export const arriba = (s) => s.pila.at(-1);
/** ¿Esa carta se puede echar? Con un castigo encima, solo se contesta con otro. */
export function queda(s, c) {
  if (s.pend) return s.acumula && (c === LOCO4 || (val(c) === MAS2 && s.pend4 === false)); if (s.saco !== null && c !== s.saco) return false;
  return loco(c) || col(c) === s.color || (!loco(arriba(s)) && val(c) === val(arriba(s)));
}
/** Con cuántas empieza cada quien. */
export const reparto = (s, n) => (s.duelo ? DUELO : s.cartas || (n > 5 ? 4 : n > 2 ? 5 : 7));
export const puntos = (lugar, cuantos) => (lugar === 1 ? 3 : lugar >= cuantos ? 0 : Math.max(0, 4 - lugar));

// p = { in, m: sus cartas, n: cuántas, score, pts: lo de esta ronda, lugar, gano: rondas ganadas, carga: con cuántas acabó, dijo: ya gritó, debe: desde cuándo se le pasó gritar, tomo: cuántas ha comido, dio: cuántas hizo comer, tarde: cuántos turnos seguidos se le pasaron, aus: ya no se le espera (desde el segundo), e: su último gesto }
export function create(count, _seed, now, options = {}) {
  const level = NIVEL[options.level] ? options.level : 2;
  return {
    phase: "intro", at: now, until: now + INTRO, wait: 0, level, rondas: RONDAS.includes(options.rondas) ? options.rondas : RONDA, cartas: CARTAS.includes(options.cartas) ? options.cartas : 0, acumula: options.acumula !== 0, siete: options.siete === 1, vistas: options.vistas !== 0,
    ronda: 0, duelo: null, gana: -1, mejor: -1, ini: 0, sola: 0, toque: now + INTRO, ultima: 0,
    players: Array.from({ length: count }, () => ({ in: true, m: [], score: 0, pts: 0, lugar: 0, gano: 0, carga: 0, dijo: false, debe: null, tomo: 0, dio: 0, tarde: 0, aus: false, e: null })),
    mazo: [], pila: [], color: 0, dir: 1, turno: -1, tn: 0, pend: 0, pend4: false, de: -1, saco: null, paso: "", desde: now, sig: now + INTRO, hasta: 0, luego: null, hechos: [], hn: 0, over: false,
    ...(options.mazos ? { mazos: options.mazos, empieza: options.empieza ?? 0 } : {}), // solo las pruebas y la mano de muestra
  };
}
const di = (s, t, h) => { s.hechos.push({ ...h, t, k: ++s.hn }); if (s.hechos.length > 16) s.hechos.shift(); };
const pon = (s, t, paso, ms) => { s.paso = paso; s.desde = t; s.sig = t + ms; };
const fase = (s, phase, t, ms) => { s.phase = phase; s.at = t; s.until = s.sig = t + ms; s.paso = ""; s.desde = t; };

function lista(s, t) {
  s.ronda++; s.players.forEach((p, i) => Object.assign(p, { in: !s.duelo || s.duelo.includes(i), m: [], pts: 0, lugar: 0, dijo: false, debe: null }));
  Object.assign(s, { pila: [], mazo: [], dir: 1, turno: -1, pend: 0, pend4: false, de: -1, saco: null, mejor: -1, ultima: 0, sola: 0, luego: null }); fase(s, "lista", t, LISTA);
}
function reparte(s, t) {
  const l = vivos(s), n = reparto(s, l.length), c = s.mazos?.length ? [...s.mazos.shift()] : revuelve([...BARAJA]), k = s.mazos ? s.empieza : l[azar(l.length)]; s.phase = "play"; s.at = t; s.until = null; s.ini = t; const orden = l.map((_, q) => l[(l.indexOf(k) + q) % l.length]);
  for (let v = 0; v < n; v++) for (const i of orden) s.players[i].m.push(c.shift()); const q = c.findIndex((x) => !loco(x) && val(x) < 10); s.pila = c.splice(q, 1); s.mazo = c; s.color = col(s.pila[0]); s.turno = k; s.de = k; pon(s, t, "reparte", 900 + Math.min(2000, n * l.length * 60) + 700);
}
function saca(s, t) { if (!s.mazo.length && s.pila.length > 1) { const top = s.pila.pop(); s.mazo = s.mazos ? s.pila : revuelve(s.pila); s.pila = [top]; di(s, t, { h: "baraja" }); } return s.mazo.shift(); }
/** Toma `n` cartas del mazo. Regresa cuántas había de verdad. */
function toma(s, i, n, t, por) { const p = s.players[i]; let q = 0; for (; q < n; q++) { const c = saca(s, t); if (c === undefined) break; p.m.push(c); } p.tomo += q; p.dijo = false; p.debe = null; di(s, t, { h: "toma", i, n: q, por }); return q; }

const despierta = (s, p, t) => { p.aus = false; p.tarde = 0; s.sola = 0; s.toque = t; };
/** Le toca a `i`. Con un castigo encima y sin con qué contestarlo, se lo come de una vez. En la última vuelta cada quien juega una vez, y lo que traiga encima se lo come antes de contar. */
function turno(s, i, t) {
  if (s.ultima && --s.ultima <= 0) { if (!s.pend) return acaba(s, t, -1); s.ultima = 1; s.turno = i; s.tn++; return come(s, i, t); } if (!s.ultima && t - s.ini > TOPE) { s.ultima = vivos(s).length; di(s, t, { h: "vuelta" }); }
  const p = s.players[i]; s.turno = i; s.tn++; s.saco = null; p.dijo = false; if (s.pend && !p.m.some((c) => queda(s, c))) return come(s, i, t);
  s.paso = "turno"; s.desde = t; s.hasta = t + (p.aus ? AUSENTE : NIVEL[s.level].turno); s.sig = s.hasta + (p.aus ? 0 : GRACIA);
}
/** Se come el castigo y pierde su turno. */
function come(s, i, t) { const n = toma(s, i, s.pend, t, s.pend4 ? 4 : 2); if (s.de >= 0) s.players[s.de].dio += n; s.pend = 0; s.pend4 = false; s.saco = null; s.luego = sigue(s, i); pon(s, t, "come", COME + n * CADA); }

function echa(s, i, c, d, t) {
  const p = s.players[i], v = val(c), dos = vivos(s).length === 2; p.m.splice(p.m.indexOf(c), 1); s.pila.push(c); s.color = loco(c) ? d.o : col(c); s.saco = null; s.sola = 0; di(s, t, { h: "echa", i, c, o: s.color }); let ms = VA;
  for (const q of s.players) if (q !== p) q.debe = null; // ya jugó alguien más: a quien no cacharon, se salvó
  if (!p.m.length) { p.debe = null; s.mejor = i; if (v === MAS2 || c === LOCO4) { s.pend += c === LOCO4 ? 4 : 2; const a = sigue(s, i), n = toma(s, a, s.pend, t + 300, c === LOCO4 ? 4 : 2); p.dio += n; s.pend = 0; ms = 900; } s.luego = null; s.turno = -1; return pon(s, t, "va", ms + 300); }
  if (p.m.length === 1 && !p.dijo) p.debe = t; let a = sigue(s, i);
  if (v === MAS2 || c === LOCO4) { s.pend += c === LOCO4 ? 4 : 2; s.pend4 = c === LOCO4; s.de = i; ms = EFECTO; }
  else if (v === SALTO && !loco(c)) { di(s, t, { h: "salta", i: a, de: i }); a = sigue(s, i, 2); ms = EFECTO; }
  else if (v === REVERSA && !loco(c)) { s.dir = -s.dir; di(s, t, { h: "gira", i, d: s.dir }); a = dos ? i : sigue(s, i); ms = EFECTO; }
  else if (c === LOCO) ms = EFECTO;
  else if (s.siete && v === 7) { const q = s.players[d.q]; [p.m, q.m] = [q.m, p.m]; p.debe = q.debe = null; di(s, t, { h: "cambia", i, a: d.q }); ms = CAMBIA; }
  if (a === i && p.debe !== null) ms = Math.max(ms, VENTAJA + 1300); // vuelve a tirar (reversa o salto entre dos) sin haber gritado: que dé tiempo de cacharlo
  s.luego = a; s.turno = -1; pon(s, t, "va", ms);
}
/** ¿Ya no hay nadie? Dos vueltas completas sin que nadie toque nada, y además un buen rato. */
const duermen = (s, t) => s.sola >= vivos(s).length * 2 && t - s.toque >= QUIETOS;
/** Se acabó la ronda: gana quien ya no trae, o quien tiene menos. Con las mismas: las que pesan menos, y luego quien seguía. */
function acaba(s, t, gana) {
  const l = vivos(s), desde = Math.max(0, gana >= 0 ? gana : s.turno), lejos = (i) => (i - desde + s.players.length) % s.players.length, pesa = (i) => s.players[i].m.reduce((a, c) => a + peso(c), 0);
  l.sort((a, b) => Number(b === gana) - Number(a === gana) || s.players[a].m.length - s.players[b].m.length || pesa(a) - pesa(b) || lejos(a) - lejos(b)); s.mejor = l[0]; s.turno = -1; s.pend = 0; s.saco = null; s.luego = null;
  l.forEach((i, k) => { const p = s.players[i]; p.lugar = k + 1; p.pts = s.duelo ? 0 : puntos(k + 1, l.length); p.score += p.pts; p.carga += p.m.length; p.debe = null; }); s.players[l[0]].gano++; di(s, t, { h: "gana", i: l[0] });
  const dormidos = duermen(s, t); if (s.duelo) s.gana = l[0]; else if (s.ronda >= s.rondas || dormidos) { const top = Math.max(...s.players.map((p) => p.score)), van = s.players.flatMap((p, i) => (p.score === top ? [i] : [])); if (van.length === 1 || dormidos) s.gana = orden_(s, van)[0]; else s.duelo = van; }
  fase(s, "fin", t, s.gana >= 0 ? FINAL : FIN);
}

/** Lo que toca a esa hora. La sala la llama cuando `wakeAt` ya pasó. */
export function advance(s, now) {
  if (s.over || now < s.sig) return; const t = s.sig;
  if (s.phase === "intro") return lista(s, t);
  if (s.phase === "lista") return reparte(s, t);
  if (s.phase === "fin") { if (s.gana < 0) return lista(s, t); for (const p of s.players) p.in = true; s.phase = "over"; s.over = true; return; }
  if (s.paso === "reparte") return turno(s, s.turno, t);
  if (s.paso === "va") return s.luego === null ? acaba(s, t, s.mejor) : turno(s, s.luego, t);
  if (s.paso === "come") return turno(s, s.luego, t);
  if (s.paso === "turno") { // se le acabó el tiempo: toma una y pasa (o se come lo que traía encima)
    const i = s.turno, p = s.players[i]; if (!p.aus || s.saco === null) s.sola++; if (s.saco === null && ++p.tarde > 1) p.aus = true; if (duermen(s, t)) return acaba(s, t, -1); if (s.pend) return come(s, i, t);
    for (const q of s.players) if (q !== p) q.debe = null; if (s.saco === null) toma(s, i, 1, t, 0); s.saco = null; s.luego = sigue(s, i); return pon(s, t, "come", TOMA);
  }
}
export const wakeAt = (s) => (s.over ? null : s.sig);

/** ¿A esa persona la pueden cachar a esa hora? */
export const seLePaso = (p, t) => p.debe !== null && (p.n ?? p.m.length) === 1 && t >= p.debe + VENTAJA && t < p.debe + CACHAR;
export function move(s, i, d, now) {
  const p = s.players[i]; if (!p || !d || typeof d !== "object" || now < s.wait) return false;
  if (d.e !== undefined) { if (s.phase === "intro" || !Number.isInteger(d.e) || d.e < 0 || d.e >= GESTOS || (p.e && now - p.e.t < CADA_GESTO)) return false; p.e = { g: d.e, t: now }; p.tarde = 0; s.toque = now; return true; }
  if (d.v) { if (!p.aus) return false; despierta(s, p, now); if (s.phase === "play" && s.paso === "turno" && s.turno === i) { s.hasta = now + NIVEL[s.level].turno; s.sig = s.hasta + GRACIA; } return true; }
  if (s.phase !== "play" || !p.in) return false;
  if (d.u) { // ¡Última!: al echar la penúltima, o antes de que te cachen
    if (p.debe !== null && p.m.length === 1) { p.debe = null; p.dijo = true; di(s, now, { h: "ultima", i }); return true; }
    if (s.paso === "turno" && s.turno === i && p.m.length === 2 && !p.dijo && p.m.some((c) => queda(s, c))) { p.dijo = true; di(s, now, { h: "ultima", i }); return true; } return false;
  }
  if (d.z !== undefined) { const q = Number.isInteger(d.z) ? s.players[d.z] : null; if (!q || q === p || !q.in || !seLePaso(q, now)) return false; p.dio += toma(s, d.z, CASTIGO, now, 1); s.hechos.at(-1).de = i; return true; }
  if (s.paso !== "turno" || s.turno !== i || d.k !== s.tn || now > s.sig) return false; const t = Math.max(s.desde, Math.min(now, s.hasta));
  if (d.j === "t") {
    if (s.saco !== null) return false; despierta(s, p, now); if (s.pend) { come(s, i, t); return true; } for (const q of s.players) if (q !== p) q.debe = null;
    const n = toma(s, i, 1, t, 0), c = p.m.at(-1); if (n && queda(s, c)) { s.saco = c; s.hasta = Math.max(s.hasta, t + PIENSA); s.sig = s.hasta + GRACIA; return true; } s.luego = sigue(s, i); pon(s, t, "come", TOMA); return true;
  }
  if (d.j === "p") { if (s.saco === null) return false; despierta(s, p, now); s.saco = null; s.luego = sigue(s, i); pon(s, t, "come", 120); return true; }
  if (d.j !== "c" || !p.m.includes(d.c) || !queda(s, d.c)) return false; if (loco(d.c) && !(Number.isInteger(d.o) && d.o >= 0 && d.o < 4)) return false;
  if (s.siete && val(d.c) === 7 && p.m.length > 1 && !(Number.isInteger(d.q) && d.q !== i && s.players[d.q]?.in)) return false;
  despierta(s, p, now); echa(s, i, d.c, d, t); return true;
}
/** Un gesto no cambia nada más: basta mandar eso. */
export const ligero = (s, i, d) => (d?.e !== undefined ? { e: [i, s.players[i].e.g, s.players[i].e.t] } : null);

export function resume(s, now, pausedAt) {
  const mas = now - pausedAt + 3200; s.wait = now + 3200; for (const k of ["at", "until", "sig", "desde", "hasta", "ini", "toque"]) if (s[k] !== null) s[k] += mas; for (const p of s.players) { if (p.debe !== null) p.debe += mas; if (p.e) p.e.t += mas; } for (const h of s.hechos) h.t += mas;
}

/** Lo que se manda. `sec` = las cartas de cada quien: `para` se las quita a los demás SIEMPRE antes de que salga de la sala. El mazo no sale nunca; al acabar la ronda se ve con qué se quedó cada quien. */
export function view(s) { const { mazo, mazos, empieza, pila, sola, toque, ...v } = s, ve = s.phase === "fin" || s.phase === "over"; return { ...v, mazo: mazo.length, pila: pila.slice(-7), van: pila.length, sec: s.players.map((p) => p.m), players: s.players.map(({ m, ...p }) => ({ ...p, n: m.length, c: ve ? m : null })) }; }
/** `i` = ese lugar; −1 = quien solo mira; `TODAS` = OBS (`todas` = las cartas de cada lugar). */
export function para(v, i) { const { sec, saco, ...resto } = v; return { ...resto, saco: i === v.turno || (i === TODAS && v.vistas) ? saco : null, mias: (i >= 0 && sec?.[i]) || [], ...(i === TODAS && v.vistas ? { todas: sec } : {}) }; }

/** El orden final: quien ganó, puntos, rondas ganadas, menos cartas al acabar y quien comió menos. */
function orden_(s, l = s.players.map((_, i) => i)) { return [...l].sort((a, b) => { const p = s.players[a], q = s.players[b]; return Number(b === s.gana) - Number(a === s.gana) || q.score - p.score || q.gano - p.gano || p.carga - q.carga || p.lugar - q.lugar || p.tomo - q.tomo || a - b; }); }
export const orden = (s) => orden_(s).map((seat, k) => ({ seat, place: k + 1, score: s.players[seat].score }));
export const places = (s) => (s.over ? orden(s) : null);
