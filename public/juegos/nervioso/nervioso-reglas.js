// Reglas de «El Nervioso de Hawkins» (dueño 2027-01-01), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es El Nervioso / As-dos-tres / Manotazo de siempre: las cartas caen al centro mientras se cuenta, y cuando la carta ES el número de la cuenta, todos le pegan. El último se lleva la pila.
//   · Con 2 personas son las reglas ORIGINALES: cartas del As al Rey y solo cuenta el número (dueño: «respeta la original cuando es 1 vs 1»). De 3 a 8 (`corta`): cartas del 1 al 10 y también se
//     pega con dos iguales seguidas, porque con las originales solo hay un manotazo cada 12 segundos.
//   · Las cartas caen solas, una de cada quien por turno, cada vez más rápido. Son cartas de verdad: se reparten de una baraja y la pila que te llevas va abajo de las tuyas.
//   · Pegar cuando no era = te llevas la pila. Si se equivocan varios, el primero.
//   · Quien se queda sin cartas todavía tiene que salvarse del siguiente manotazo: si no es el último, gana la ronda. Si nadie tiene cartas, Hawkins sigue con las suyas y gana el primero que pegue.
//   · 3, 2 y 1 puntos por ronda; el último lugar no gana nada. Empate en primer lugar = otra ronda solo entre ellos.
//   · Cada teléfono mide SU reacción: desde que ÉL pintó la carta hasta el toque. Así no gana quien tiene mejor internet.
//   · La carta que sigue NUNCA sale en `view` (ni cuáles trae cada quien): llega `VISTA` antes de voltearse, para que se vea a la vez en todos lados.
//   · Sin Kamikaze: toda la pantalla es el botón de pegar.
//   · Maldad (apagada si no la prenden): amagar. Tu mano se avienta y se detiene; quien se la cree y pega, se lleva la pila.
// El teléfono manda { k: a qué carta le pegó, r: milisegundos de reacción, t: hora de la sala } · { z: 1 } = amago.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "nervioso", MIN = 2, MAX = 8;
export const RONDAS = [1, 2, 3], RONDA = 2;
/** La entrada: el lugar con el nombre · Hawkins · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2800, hawkins: 3900, muestra: 11600 }, INTRO = TOMAS.lugar + TOMAS.hawkins + TOMAS.muestra;
/** Antes de cada ronda · al acabar la ronda · al acabar la partida · después de una pausa. */
export const LISTA = 2400, FIN = 3600, FINAL = 4600, SIGUE = 2600;
/** La carta llega esto antes de voltearse · lo que se espera a que peguen · lo que se espera al último (pudo pegar antes y tener lento el internet) · a otro que también se equivocó. */
export const VISTA = 320, LIMITE = 2300, GRACIA = 700, GRACIA_FALLA = 260;
/** Cuánto se ve quién perdió la pila · cuánto si nadie pegó · el respiro antes de volver a tirar. */
export const GOLPE = 2500, NADIE = 1300, ARRANCA = 1150;
/** Nadie reacciona más rápido que esto · cada cuánto se puede amagar · cuánto después de un amago cuenta que cayeron por él. */
export const MINIMO = 100, AMAGO = 4000, CAYO = 1100;
/** Lo más que dura una ronda (ms): de ahí en adelante, el siguiente manotazo es el último · manotazos seguidos sin que nadie toque nada = todos se fueron. */
export const TOPE = 120000, DORMIDOS = 5;
/** `ritmo` = cada cuánto cae una carta [al empezar, a los `SUBE` ms], con 3 o más · `dos` = con 2 personas (las reglas originales piden más cartas por manotazo) · `oculta` = a ratos no se ve la cuenta. */
export const SUBE = 60000, NIVEL = {
  1: { ritmo: [1200, 880], dos: [960, 700], oculta: false },
  2: { ritmo: [980, 660], dos: [780, 540], oculta: false },
  3: { ritmo: [820, 540], dos: [660, 480], oculta: false },
  4: { ritmo: [760, 500], dos: [620, 460], oculta: true },
};
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Una carta es un número: (valor − 1) × 4 + palo.
export const valor = (c) => (c >> 2) + 1, palo = (c) => c & 3, carta = (v, p) => (v - 1) * 4 + p;
/** Hasta qué número se cuenta: con 2 personas, hasta el Rey. */
export const hasta = (s) => (s.corta ? 10 : 13);
/** Cómo se escribe ese número (en la carta y en la cuenta, igual). */
export const letra = (n, corta) => (corta ? String(n) : n === 1 ? "A" : n > 10 ? "JQK"[n - 11] : String(n));
/** Con cuántas empieza cada quien. */
export const reparto = (n) => [0, 0, 12, 11, 10, 9, 8, 8, 7][n];
/** ¿Hay que pegarle? 0 = no · 1 = es el número de la cuenta · 2 = dos iguales seguidas. */
export const coincide = (s, q = s.carta) => (!q ? 0 : valor(q.c) === q.n ? 1 : s.corta && q.a === valor(q.c) ? 2 : 0);
/** ¿Sigue en la ronda? */
export const juega = (p) => p.in && p.out === null;
/** Lo que gana cada lugar: 3, 2, 1. El último lugar no gana nada. */
export const puntos = (lugar, cuantos) => (lugar === 1 ? 3 : lugar >= cuantos ? 0 : Math.max(0, 4 - lugar));
/** Cada cuánto cae una carta a esa hora. */
export const ritmo = (s, t) => { const [a, b] = NIVEL[s.level][s.corta ? "ritmo" : "dos"]; return Math.round(a + (b - a) * Math.min(1, Math.max(0, (t - s.desde) / SUBE))); };

// p = { in, out, m: sus cartas (la 0 es la que sigue), score, pts: lo de esta ronda, lugar, gano: rondas ganadas, carga: cartas con las que acabó, mal: cuántos cayeron en sus amagos, peores: pilas que se llevó, mejor: su mejor reacción, log, za: desde cuándo puede amagar }
const nuevo = () => ({ in: true, out: null, m: [], score: 0, pts: 0, lugar: 0, gano: 0, carga: 0, mal: 0, peores: 0, mejor: null, log: [], za: 0 });
/** s.carta = { k, c: cuál, de: quién la tiró (−1 = Hawkins), n: la cuenta, a: el valor de la anterior, at: cuándo se voltea, o: cuenta escondida } · s.g = [[quién, reacción]] los que ya le pegaron · s.f = [[quién, a qué hora]] los que se equivocaron
 *  s.res = { tipo: "ultimo" | "falla" | "nadie", i: quién se lleva la pila, n: cuántas, orden: [[quién, reacción]], por: 1 | 2, gana, mal: quién lo engañó, tapa: las de arriba de la pila } · s.z = { i, at } el último amago. */
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, rondas = RONDAS.includes(options?.rondas) ? options.rondas : RONDA;
  return { phase: "intro", at: now, until: now + INTRO, over: false, level, rondas, corta: count > 2, maldad: options?.maldad === true, practica: options?.practica === true, ronda: 0, k: 0, wait: 0, desde: now, paso: "tira", pila: [], carta: null, turno: 0, sig: null, cierra: null, fin: null, g: [], f: [], res: null, z: null, sub: false, ultima: false, sin: 0, gana: -1, duelo: null, rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
function revuelve(s, l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
/** Las barajas que hagan falta, revueltas. */
function baraja(s, pide) { const una = Array.from({ length: hasta(s) * 4 }, (_, i) => i), l = []; while (l.length < pide) l.push(...una); return revuelve(s, l); }
/** ¿Quiénes están en la ronda? */
const vivos = (s) => s.players.flatMap((p, i) => (juega(p) ? [i] : []));

function lista(s, now) {
  s.ronda += 1; s.players.forEach((p, i) => Object.assign(p, { in: !s.duelo || s.duelo.includes(i), out: null, m: [], pts: 0, lugar: 0 })); const l = vivos(s), n = reparto(l.length), b = baraja(s, n * l.length); l.forEach((i, k) => (s.players[i].m = b.slice(k * n, (k + 1) * n)));
  Object.assign(s, { paso: "tira", pila: [], carta: null, sig: null, cierra: null, fin: null, g: [], f: [], res: null, z: null, sub: false, ultima: false, turno: l[Math.floor(next(s) * l.length)] }); pasa(s, "lista", now, LISTA);
}
/** Se vuelve a contar desde 1; la primera carta se voltea a esa hora. */
function arranca(s, at) { Object.assign(s, { paso: "tira", carta: null, cierra: null, fin: null, g: [], f: [], res: null, sig: at - VISTA }); }
/** La que estaba en la mesa pasa a la pila y cae la siguiente. */
function tira(s, now) {
  const antes = s.carta; if (antes) s.pila.push(antes.c); let de = -1, c; const n = s.players.length; if (!s.practica) for (let q = 0; q < n && de < 0; q++) { const i = (s.turno + q) % n; if (juega(s.players[i]) && s.players[i].m.length) de = i; }
  if (de >= 0) { c = s.players[de].m.shift(); s.turno = (de + 1) % n; } else { c = Math.floor(next(s) * hasta(s) * 4); s.sub = !s.practica; } // ya nadie trae: sigue Hawkins con las suyas
  const cuenta = antes ? (antes.n % hasta(s)) + 1 : 1, at = Math.max(s.sig + VISTA, now + 120); s.carta = { k: ++s.k, c, de, n: cuenta, a: antes ? valor(antes.c) : 0, at, o: NIVEL[s.level].oculta && cuenta > 3 && cuenta % 4 !== 0 }; s.g = []; s.f = [];
  if (coincide(s)) { s.sig = null; s.cierra = at + LIMITE; } else { s.sig = at + ritmo(s, at) - VISTA; s.cierra = null; }
}
export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "play") return s.until; if (s.paso === "golpe") return s.fin; return s.cierra ?? s.sig;
}

const listos = (s) => vivos(s).filter((i) => !s.g.some(([j]) => j === i));
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || s.paso !== "tira" || !juega(p) || !data || typeof data !== "object" || now < s.wait - 200) return false;
  if (data.z === 1) { if (!s.maldad || now < p.za || !s.carta) return false; p.za = now + AMAGO; s.z = { i: seat, at: now }; return true; }
  const q = s.carta; if (!q || !Number.isInteger(data.k) || !Number.isFinite(data.r) || data.k < q.k - (q.a ? 1 : 0) || data.k > q.k || s.g.some(([j]) => j === seat) || s.f.some(([j]) => j === seat)) return false;
  const t = Number.isFinite(data.t) ? Math.min(now, Math.max(now - 900, data.t)) : now;
  if (data.k === q.k && now < q.at - 40) return false; // todavía ni se voltea
  if (data.k === q.k && coincide(s)) {
    const r = Math.round(Math.min(LIMITE + 600, Math.max(MINIMO, data.r))); if (now < q.at + r - 60) return false; s.g.push([seat, r]); s.g.sort((a, b) => a[1] - b[1]); p.log.push(r); p.mejor = Math.min(p.mejor ?? Infinity, r); s.sin = 0;
    const faltan = listos(s).length; if (!faltan) s.cierra = now; else if (faltan === 1) s.cierra = Math.min(q.at + LIMITE, Math.max(now, q.at + s.g.at(-1)[1]) + GRACIA); return true;
  }
  // Le pegó a la que no era (o a la anterior, que ya no vale)
  s.sin = 0; p.log.push(-1); s.f.push([seat, t]); s.f.sort((a, b) => a[1] - b[1]); s.cierra = Math.min(s.cierra ?? Infinity, now + (coincide(s) ? GRACIA : GRACIA_FALLA)); return true;
}

/** Se cierra el manotazo: quién se lleva la pila, y si alguien ganó la ronda. */
function resuelve(s, now) {
  const q = s.carta, por = coincide(s), falla = s.f[0] ?? null, faltan = listos(s); let i = -1, tipo = "ultimo", mal = -1;
  if (falla) { tipo = "falla"; i = falla[0]; if (s.z && s.z.i !== i && falla[1] >= s.z.at && falla[1] - s.z.at < CAYO) { mal = s.z.i; s.players[mal].mal += 1; } if (!por && q.at > falla[1] + 30 && q.de >= 0) { s.players[q.de].m.unshift(q.c); s.turno = q.de; s.carta = null; } } // esa todavía no se volteaba cuando pegó: regresa a su dueño
  else if (!s.g.length) { tipo = "nadie"; s.sin += 1; }
  else if (faltan.length) i = faltan[Math.floor(next(s) * faltan.length)];
  else { const r = s.g.at(-1)[1], top = s.g.filter((x) => x[1] === r); i = top[Math.floor(next(s) * top.length)][0]; }
  const orden = s.g.map((x) => [...x]); if (s.carta) s.pila.push(s.carta.c);
  if (s.practica) { s.res = { tipo: falla ? "falla" : s.g.length ? "bien" : "nadie", i: -1, n: 0, orden, por, gana: -1, mal: -1, tapa: s.pila.slice(-9) }; s.pila = s.pila.slice(-12); s.paso = "golpe"; s.at = now; s.fin = now + (s.g.length || falla ? 1700 : 900); return; }
  // Gana quien ya no traía cartas y se salvó; si son varios, el más rápido. En el último manotazo, quien menos tenga.
  let gana = -1; if (tipo === "ultimo") { const sin = orden.filter(([j]) => j !== i && !s.players[j].m.length); if (sin.length) gana = sin[0][0]; }
  const n = i >= 0 ? s.pila.length : 0, tapa = s.pila.slice(-9); if (i >= 0) { s.players[i].m.push(...s.pila); s.players[i].peores += 1; s.pila = []; }
  if (gana < 0 && tipo !== "nadie" && s.ultima) gana = porCartas(s, orden)[0];
  if (gana < 0 && s.sin >= DORMIDOS) gana = porCartas(s, orden)[0];
  s.res = { tipo, i, n, orden, por, gana, mal, tapa }; s.paso = "golpe"; s.at = now; s.fin = now + (tipo === "nadie" ? NADIE : GOLPE); if (i >= 0) s.turno = i;
}
/** Los de la ronda, de menos a más cartas; con las mismas, quien pegó antes. */
function porCartas(s, orden = []) { const de = (i) => { const k = orden.findIndex(([j]) => j === i); return k < 0 ? 99 : k; }; return vivos(s).sort((a, b) => s.players[a].m.length - s.players[b].m.length || de(a) - de(b) || a - b); }

/** Quienes van en primer lugar. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
/** Se acabó la ronda: los lugares, los puntos y si ya hay quien ganó la partida. */
function acabaRonda(s, now, gana, orden = []) {
  const resto = porCartas(s, orden).filter((i) => i !== gana), l = [gana, ...resto]; l.forEach((i, k) => { const p = s.players[i]; p.lugar = k + 1; if (k && p.m.length === s.players[l[k - 1]].m.length && k > 1) p.lugar = s.players[l[k - 1]].lugar; });
  for (const i of l) { const p = s.players[i]; p.pts = s.duelo ? 0 : puntos(p.lugar, l.length); p.score += p.pts; p.carga += p.m.length; } s.players[gana].gano += 1;
  s.dormidos = s.sin >= DORMIDOS; if (s.duelo) s.gana = gana; else if (s.dormidos) s.gana = orden_(s)[0]; else if (s.ronda >= s.rondas) { const top = primeros(s); if (top.length === 1) s.gana = top[0]; else s.duelo = top; }
  pasa(s, "fin", now, s.gana >= 0 ? FINAL : FIN);
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") { if (s.practica) { s.desde = now; pasa(s, "play", now, 9e9); return arranca(s, now + 900); } return lista(s, now); }
  if (s.phase === "lista") { s.desde = now; s.wait = now; pasa(s, "play", now, 9e9); return arranca(s, now + ARRANCA); }
  if (s.phase === "play") {
    if (s.paso === "tira") { if (s.cierra !== null) return resuelve(s, now); return tira(s, now); }
    if (!s.practica && now - s.desde > TOPE) s.ultima = true; const { gana, orden, tipo } = s.res; if (gana >= 0) return acabaRonda(s, now, gana, orden);
    return arranca(s, now + (tipo === "nadie" ? 700 : ARRANCA));
  }
  if (s.gana >= 0) { for (const p of s.players) p.in = true; s.phase = "over"; s.over = true; s.at = s.until = now; return; } lista(s, now);
}
/** Después de una pausa: 3, 2, 1 y se cuenta otra vez desde 1. La pila se queda; si estaban en pleno manotazo, ese ya no cuenta. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; return; }
  s.desde += d; for (const p of s.players) p.za = 0; s.z = null; if (s.paso === "golpe" && s.res.gana >= 0 && juega(s.players[s.res.gana])) { s.at += d; s.fin += d; return; }
  if (s.paso === "tira" && s.carta) s.pila.push(s.carta.c); s.wait = now + SIGUE; arranca(s, s.wait + 500);
}

/** Lo que ven TODOS: cuántas cartas tiene cada quien, nunca cuáles; la que sigue, solo cuando ya va cayendo. */
export const view = ({ rng, sig, pila, turno, desde, sin, ...s }) => ({ ...s, pila: pila.length, tapa: pila.slice(-9), until: s.phase === "play" ? null : s.until, players: s.players.map(({ m, log, carga, ...p }) => ({ ...p, m: m.length })) });
/** El orden final: quien ganó, puntos, rondas ganadas, menos cartas al acabar. */
const orden_ = (s) => s.players.map((_, i) => i).sort((a, b) => { const p = s.players[a], q = s.players[b]; return Number(b === s.gana) - Number(a === s.gana) || q.score - p.score || q.gano - p.gano || p.carga - q.carga || a - b; });
/** `score` = puntos. */
export const places = (s) => (s.over ? orden_(s).map((seat, i) => ({ seat, place: i + 1, score: s.players[seat].score })) : null);
