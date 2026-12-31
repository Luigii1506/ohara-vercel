// Reglas de «Escondidos en Dressrosa» (dueño 2026-12-30: «un juego premium que ya parezca un juego de verdad»), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Prop hunt de 2 a 8, por rondas. En cada una, uno (o dos, con 5 o más) es SUGAR y busca en primera persona; los demás se vuelven OBJETOS del pueblo y aguantan.
//   · A TODOS les toca buscar: con hasta 4 personas, una ronda cada quien; de 5 a 8 siempre son 4 rondas con uno o dos (`reparte`).
//   · `esconde`: Sugar no ve nada mientras los demás corren, apuntan a un objeto y se vuelven ese. `busca`: toca lo que le parezca raro.
//   · A quien encuentra lo vuelve su JUGUETE: ayuda a buscar lo que queda de la ronda (como en el Prop Hunt de Fortnite). Nadie se queda mirando.
//   · Equivocarse cuesta: te quedas tieso `CASTIGO`. El reloj NO baja (dueño 2026-12-30).
//   · Cada `silba` segundos todos los escondidos silban, y en los últimos `FINAL` cada `CADA` (dueño 2026-12-30: con el pueblo tan grande costaba encontrar). Solo da una idea de por dónde: la sala dice una zona (`ZONA`) y mueve su centro (`CHUECO`); nunca dice cuál objeto es (dueño 2026-12-30).
//   · Puntos: encontrar 2 · seguir escondido cada vez que encuentran a otro 1 · aguantar hasta el final 3 más. El marcador ES el resultado; con los mismos puntos va primero quien aguantó más tiempo escondido.
//   · «Quietos» (`options.quietos`): ya que empiezan a buscar, quien es objeto no se mueve ni cambia. Si no, se puede mover y cambiar `CAMBIOS` veces (hace ruido).
//   · A quien busca le late el corazón si hay alguien cerca (`cerca`): tres niveles, y de cerquita ya no sube. Dice «por aquí», nunca cuál objeto.
//   · El tamaño del pueblo se escoge (`options.mapa`, `topeDe`): solo hasta 4 personas el centro, o siempre el centro, o siempre completo.
//
// Aquí SÍ se manda la posición (en los demás juegos no): cada teléfono camina en su mapa con `mapa.js` y dice dónde quedó; la sala revisa que se pueda (velocidad y paredes) y se lo pasa a los demás. Así nadie se siente
// a tirones aunque su internet sea malo. Lo que manda: { q, t, p: [x, y, z] en centímetros, g: hacia dónde ve, a: qué tan alto ve, m: 0 parado · 1 camina · 2 en el aire } ·
// { q, t, k: cuál objeto } volverse ese · { q, t, x: a quién toca } (número de objeto · −1−lugar · null = al aire).
// NADIE sabe quién es qué: los disfrazados salen en `cosas` con un número que cambia cada ronda (`o`), igual para todos (`para`). Mientras se esconden, a Sugar, a quien mira y a OBS no les llega nada.
import { ALTO, CHICO, GRANDE, LUGARES, PASO as ESCALON, SALIDA, acomoda, cabe, seVe } from "./mapa.js";
import { LISTA, TIPOS } from "./tipos.js";
import { CENTRO, TODO } from "./acomodos.js";
export const KEY = "dressrosa", MIN = 2, MAX = 8;
/** Metros por segundo: Sugar y sus juguetes, una persona, un objeto. Sugar es la más rápida: solo camina y toca. */
export const VEL = 5.8, VEL_AYUDA = 5.4, VEL_GENTE = 5, VEL_OBJETO = 4.2, BOTE = 6.1;
/** Tocar: desde dónde alcanza, cada cuánto se puede, y cuánto más lejos se vale por el internet. */
export const ALCANCE = 3.3, TOQUE = 480, TOLERA = 0.9, VUELVE = 550;
/** Qué tan cerca hay que estar de un objeto para copiarlo · cuántas veces se puede cambiar ya que buscan. */
export const COPIA = 5.2, CAMBIOS = 2;
/** Lo que vale cada cosa. */
export const POR = { encuentra: 2, queda: 1, aguanta: 3 };
/** Cuánto se queda uno tieso al equivocarse · cuánto tarda en poder buscar quien acaban de encontrar. */
export const CASTIGO = 1500, SUSTO = 1500;
/**
 * Un silbido dice una ZONA de `ZONA` metros a la redonda, no dónde está la persona (dueño 2026-12-30). La sala mueve el centro hasta `CHUECO` metros, y para cada quien
 * lo mueve igual toda la ronda (`s.chueco`, nunca sale en `view`): si no, juntando varios silbidos se sabría el lugar exacto.
 */
export const CHUECO = 4.6, ZONA = 6;
/** Lo que se puede escoger: segundos para buscar (los mismos en lib/chests/rules.ts). */
export const DURA = [45, 60, 90, 120];
/** Al final silban más seguido: en los últimos `FINAL` ms, cada `CADA`. */
export const FINAL = 20000, CADA = 5000;
/** esconde = segundos para esconderse · silba = cada cuántos segundos silban · tieso = × `CASTIGO` · late = a cuántos metros de alguien empieza a latir el corazón de quien busca. */
export const NIVEL = {
  1: { esconde: 26, silba: 10, tieso: 0.7, late: 12 },
  2: { esconde: 22, silba: 14, tieso: 1, late: 10 },
  3: { esconde: 20, silba: 20, tieso: 1.3, late: 8 },
  4: { esconde: 18, silba: 28, tieso: 1.6, late: 6.5 },
};
/** La entrada: el pueblo desde el aire · quien recibe (Sugar) · una jugada de muestra. */
export const TOMAS = { lugar: 3600, sugar: 4200, muestra: 7200 }, INTRO = TOMAS.lugar + TOMAS.sugar + TOMAS.muestra;
/** Entre rondas se enseña quién era qué · el final · cada cuánto va todo completo · lo que se espera después de una pausa · sin que Sugar se mueva, se acaba la ronda. */
export const CORTE = 7000, FIN = 4200, LATIDO = 2500, SIGUE = 2600, DORMIDA = 25000;
const BORRA = 2400;

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const c2 = (n) => Math.round(n * 100) / 100;
/** Los objetos fijos de una ronda. Se guarda el último acomodo (es siempre el mismo para el mismo número). */
const hechos = new Map();
export function cosasDe(mapa, tope) {
  const key = `${mapa}|${tope}`; if (!hechos.has(key)) { if (hechos.size > 6) hechos.clear(); const L = tope > CHICO ? TODO : CENTRO, [semilla, quita] = L[mapa % L.length], fuera = new Set(quita); hechos.set(key, acomoda(semilla, TIPOS, tope).filter((o) => !fuera.has(o.id))); }
  return hechos.get(key);
}
/** Hasta dónde llega el pueblo. `mapa`: 1 = solo el centro · 2 = completo, con el puerto · lo demás = el centro hasta con 4 personas (los mismos en lib/chests/rules.ts). */
export const topeDe = (mapa, n) => (mapa === 1 || (mapa !== 2 && n < 5) ? CHICO : GRANDE);
/** Qué tan cerca hay alguien, de 0 a 3. `era` = lo que decía, para que no brinque en la orilla. */
export function cerca(level, d, era = 0) { const l = NIVEL[level]?.late ?? 10, n = [l, l * 0.65, Math.max(4.5, l * 0.45)]; let k = 0; while (k < 3 && d < n[k] + (era > k ? 0.8 : 0)) k++; return k; }
/** Quiénes buscan en cada ronda: [[lugar…], …]. A todos les toca una vez (con 2 personas, dos). */
export function reparte(n, rnd) {
  const l = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  if (n === 2) return [[l[0]], [l[1]], [l[0]], [l[1]]]; if (n <= 4) return l.map((i) => [i]); const r = [[], [], [], []]; l.forEach((i, k) => r[k % 4].push(i)); return r;
}
export const busca = (p) => p.rol === "busca" || p.rol === "ayuda", oculto = (p) => p.rol === "esconde";
export const ocultos = (s) => s.players.flatMap((p, i) => (oculto(p) ? [i] : []));
/** ¿Quien se esconde ya no puede moverse ni cambiar? */
export const clavado = (s, p) => s.quietos && s.phase === "busca" && oculto(p) && p.k !== null;
/** ¿Puede cambiar de objeto? */
export const cambia = (s, p) => oculto(p) && !clavado(s, p) && (s.phase === "esconde" || (s.phase === "busca" && (p.k === null || p.cam > 0)));
/** ¿Puede tocar? */
export const toque = (s, p, t) => s.phase === "busca" && busca(p) && t >= p.cast && t >= p.golpe + TOQUE;
export const velocidad = (p) => (p.rol === "busca" ? VEL : p.rol === "ayuda" ? VEL_AYUDA : p.k !== null ? VEL_OBJETO : VEL_GENTE);

const nuevo = () => ({ rol: "esconde", score: 0, gano: 0, enc: 0, mal: 0, ag: 0, x: 0, y: 0, z: 0, g: 0, a: 0, m: 0, k: null, cam: CAMBIOS, o: 0, por: null, era: null, golpe: 0, cast: 0, q: 0, t: 0, c: 0, mala: 0 });
export function create(count, seed, now, options) {
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level: NIVEL[options?.level] ? options.level : 2, tope: topeDe(options?.mapa, count), quietos: options?.quietos === true, dura: DURA.includes(options?.dura) ? options.dura : 60, wait: 0, foto: 0, ronda: 0, rondas: 0, turnos: [], mapa: 0, silbo: 0, movio: false, listo: 0, hechos: [], n: 0, rng: seed >>> 0, hist: [], players: Array.from({ length: count }, nuevo) };
  s.turnos = reparte(count, () => next(s)); s.rondas = s.turnos.length; s.mapa = Math.floor(next(s) * 997); acomodaRonda(s, now); return s;
}
/** A qué hora vuelven a silbar. */
const otroSilbo = (s, now) => { const fin = s.until - FINAL; return now >= fin ? now + CADA : Math.min(now + NIVEL[s.level].silba * 1000, Math.max(fin, now + CADA)); };
/** Todos a su lugar para la ronda `s.ronda` (desde 0). */
function acomodaRonda(s, now) {
  const van = s.turnos[s.ronda] ?? [], usados = new Set(); let k = Math.floor(next(s) * LUGARES.length), b = 0; s.movio = false; s.silbo = 0; s.hist = s.players.map(() => []); s.chueco = s.players.map(() => { const a = next(s) * 6.2832, d = CHUECO * (0.4 + next(s) * 0.6); return [Math.cos(a) * d, Math.sin(a) * d]; });
  s.players.forEach((p, i) => {
    let o; do o = 500 + Math.floor(next(s) * 9000); while (usados.has(o)); usados.add(o); const de = van.includes(i), [x, z] = de ? [SALIDA.x + (van.length > 1 ? 0.4 : 0), SALIDA.z + (van.length > 1 ? (b++ ? 0.9 : -0.9) : 0)] : LUGARES[k++ % LUGARES.length];
    Object.assign(p, { rol: de ? "busca" : "esconde", gano: 0, x, y: 0, z, g: 471, a: 0, m: 0, k: null, cam: CAMBIOS, o, por: null, era: null, golpe: 0, cast: 0, t: now }); p.c++;
  });
}
const di = (s, h) => s.hechos.push({ n: ++s.n, ...h });

// ---------- Lo que manda cada teléfono ----------
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || !Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || now < s.wait) return false; const esc = s.phase === "esconde" && oculto(p), bus = s.phase === "busca"; if (!esc && !bus) return false;
  const t = Math.round(Math.min(now, Math.max(now - 700, Number(data.t) || now)));
  if (Array.isArray(data.p)) {
    if (data.c !== p.c || clavado(s, p) || t < p.cast - 250) return false; const [x, y, z] = data.p.map((v) => (Number.isFinite(v) ? v / 100 : NaN)); if (!(Math.abs(x) < 99 && y > -1 && y < 12 && Math.abs(z) < 60) || x > s.tope) return false;
    const dt = Math.max(0, t - p.t) / 1000, d = Math.hypot(x - p.x, z - p.z); if (d > velocidad(p) * dt * 1.25 + 1.1 || y - p.y > 7 * dt + 0.9 || !cabe(x, z, y + 0.02, 0.18, 0.4) || (d > 0.25 && !seVe({ x: p.x, y: p.y + ESCALON + 0.35, z: p.z }, { x, y: y + ESCALON + 0.35, z }))) { p.q = data.q; if (++p.mala > 3) { p.mala = 0; p.c++; s.foto = Math.min(s.foto, now); } return false; } // algo no cuadra: a la tercera, regresa a donde lo tiene la sala
    p.mala = 0; p.q = data.q; p.x = c2(x); p.y = c2(y); p.z = c2(z); p.g = ((Math.round(Number(data.g) || 0) % 628) + 628) % 628; p.a = Math.max(-140, Math.min(140, Math.round(Number(data.a) || 0))); p.m = data.m === 1 || data.m === 2 ? data.m : 0; p.t = Math.max(p.t, t); if (busca(p)) s.movio = true;
    const h = s.hist[seat]; h.push([now, p.x, p.y, p.z]); while (h.length > 1 && h[1][0] < now - VUELVE) h.shift(); return true;
  }
  if (Number.isInteger(data.k)) {
    if (!LISTA[data.k] || !cambia(s, p) || p.k === data.k || !(cosasDe(s.mapa, s.tope).some((o) => o.k === LISTA[data.k] && Math.hypot(o.x - p.x, o.z - p.z) < COPIA + 1.5 && Math.abs(o.y - p.y) < 4) || s.players.some((q) => q !== p && oculto(q) && q.k === data.k && Math.hypot(q.x - p.x, q.z - p.z) < COPIA + 1.5))) return false;
    p.q = data.q; const gasta = bus && p.k !== null; if (gasta) p.cam--; p.k = data.k; di(s, { h: "cambia", o: p.o, x: p.x, y: p.y, z: p.z, t: now, ...(gasta ? { ruido: 1 } : {}) }); return true;
  }
  if (data.x === undefined || !toque(s, p, now + 90)) return false; p.q = data.q; p.golpe = now; const x = data.x;
  const v = Number.isInteger(x) ? s.players.findIndex((q, i) => oculto(q) && (x < 0 ? -1 - i === x : q.o === x)) : -1;
  if (v >= 0) { const q = s.players[v], alto = q.k === null ? ALTO : TIPOS[LISTA[q.k]].h, r = q.k === null ? 0.4 : TIPOS[LISTA[q.k]].r, cerca = [[now, q.x, q.y, q.z], ...s.hist[v]].some(([, a, b, c]) => Math.hypot(a - p.x, c - p.z) - r < ALCANCE + TOLERA && Math.abs(b - p.y) < 3 && seVe({ x: p.x, y: p.y + 1.62, z: p.z }, { x: a, y: b + alto * 0.6, z: c })); if (cerca) { encuentra(s, v, seat, now); return true; } }
  const o = v < 0 && Number.isInteger(x) ? cosasDe(s.mapa, s.tope).find((q) => q.id === x) : null;
  if (o && Math.hypot(o.x - p.x, o.z - p.z) - o.r < ALCANCE + TOLERA) { p.mal++; p.cast = now + Math.round(CASTIGO * NIVEL[s.level].tieso); di(s, { h: "mal", i: seat, id: o.id, t: now }); return true; }
  di(s, { h: "aire", i: seat, t: now }); return true;
}
function encuentra(s, v, i, t) {
  const p = s.players[v], b = s.players[i]; b.score += POR.encuentra; b.gano += POR.encuentra; b.enc++; p.ag += t - s.at; di(s, { h: "encuentra", i, v, k: p.k, x: p.x, y: p.y, z: p.z, t }); Object.assign(p, { rol: "ayuda", era: p.k, k: null, por: i, cast: t + SUSTO, golpe: t, m: 0, a: 0 }); s.hist[v] = [];
  for (const q of s.players) if (oculto(q)) { q.score += POR.queda; q.gano += POR.queda; } if (!ocultos(s).length) corta(s, t);
}
/** El pedacito que basta mandar cuando alguien solo caminó. Quien es objeto va con su número, no con su lugar. */
export function ligero(s, seat, data) {
  if (!Array.isArray(data?.p)) return null; const p = s.players[seat]; return { ...(p.k === null ? { i: seat } : { o: p.o }), p: [Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100)], g: p.g, a: p.a, m: p.m, r: s.ronda, ...(oculto(p) && s.phase === "esconde" ? { e: 1 } : {}) };
}
/** Mientras se esconden, lo que hacen solo les llega a los que también se esconden. */
export const toca = (s, bit, seat) => !bit.e || (seat >= 0 && oculto(s.players[seat]));

// ---------- Las fases: intro → (esconde → busca → corte) × rondas → fin → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "busca" ? Math.min(s.foto, s.until, s.silbo) : s.phase === "esconde" ? Math.min(s.foto, s.until) : s.until; }
function pon(s, phase, now, ms) { s.phase = phase; s.at = now; s.until = now + ms; s.foto = now + LATIDO; }
/** Se acabó la ronda: los que siguen escondidos ganan lo suyo y se enseña qué eran. */
function corta(s, now) {
  const quedan = ocultos(s); for (const i of quedan) { const p = s.players[i]; p.score += POR.aguanta; p.gano += POR.aguanta; p.ag += now - s.at; } di(s, { h: "corte", t: now, l: quedan }); pon(s, "corte", now, CORTE);
}
export function advance(s, now) {
  if (s.over) return; s.hechos = s.hechos.filter((h) => h.t > now - BORRA);
  if (s.phase === "intro") return pon(s, "esconde", now, NIVEL[s.level].esconde * 1000);
  if (s.phase === "esconde") { if (now < s.until) { s.foto = now + LATIDO; return; } pon(s, "busca", now, s.dura * 1000); s.silbo = otroSilbo(s, now); for (const p of s.players) p.t = now; return; }
  if (s.phase === "busca") {
    s.foto = now + LATIDO; if (now >= s.until || (!s.movio && now >= s.at + DORMIDA)) return corta(s, now); // nadie buscó: que no esperen de a gratis
    if (now >= s.silbo) { s.silbo = otroSilbo(s, now); di(s, { h: "silba", t: now, l: ocultos(s).map((i) => { const p = s.players[i], [a, b] = s.chueco[i]; return [Math.round(p.x + a), Math.round(p.y), Math.round(p.z + b)]; }).sort((a, b) => a[0] - b[0]) }); } return;
  }
  if (s.phase === "corte") { s.ronda++; if (s.ronda >= s.rondas) { s.ronda = s.rondas - 1; return pon(s, "fin", now, FIN); } s.mapa += 1; acomodaRonda(s, now); return pon(s, "esconde", now, NIVEL[s.level].esconde * 1000); }
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todo sigue donde iba, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt) + (s.phase === "busca" || s.phase === "esconde" ? SIGUE : 0); for (const q of ["at", "until", "foto", "silbo"]) if (s[q]) s[q] += d; for (const p of s.players) for (const q of ["t", "golpe", "cast"]) if (p[q]) p[q] += d; for (const h of s.hechos) h.t += d; for (const l of s.hist) for (const h of l) h[0] += d; if (d > now - pausedAt) s.wait = now + SIGUE;
}

/** Sin el azar ni el rastro de cada quien. `para` quita además quién es qué. */
export const view = ({ rng, hist, chueco, ...s }) => s;
/** Lo que le toca ver a ese lugar (−1 = quien mira y OBS). */
export function para(v, seat) {
  if (v.phase !== "esconde" && v.phase !== "busca") return v; const yo = v.players[seat], ciego = v.phase === "esconde" && !(yo && oculto(yo)), cosas = [];
  const players = v.players.map((p, i) => { if (!oculto(p) || i === seat) return p; if (!ciego && p.k !== null) cosas.push([p.o, p.k, p.x, p.y, p.z, p.g]); return ciego || p.k !== null ? { ...p, x: null, y: null, z: null, g: 0, a: 0, m: 0, k: null, o: 0, cam: 0, q: 0, t: 0, tapado: true } : { ...p, o: 0 }; });
  return { ...v, players, cosas: cosas.sort((a, b) => a[0] - b[0]), hechos: ciego ? v.hechos.filter((h) => h.h !== "cambia") : v.hechos };
}
/** Más puntos; con los mismos, quien aguantó más tiempo escondido; luego, quien se equivocó menos. */
export const orden = (a, b) => b.score - a.score || b.ag - a.ag || a.mal - b.mal;
export const mejores = (s) => s.players.map((_, i) => i).sort((a, b) => orden(s.players[a], s.players[b]) || a - b);
export function places(s) { if (!s.over) return null; return mejores(s).map((seat, i) => ({ seat, place: i + 1, score: s.players[seat].score })); }
