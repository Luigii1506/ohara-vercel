// Reglas de «El puente Bari Bari» (dueño 2026-12-27, «El puente de cristal»), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Bartolomeo hace un puente con sus barreras: en cada paso hay dos y solo UNA aguanta. El camino se enseña unos segundos, se borra y se cruza de memoria.
//   · Todos cruzan A LA VEZ el mismo puente. Pisar la mala = te caes (fuera de ese puente) y todos ven cuál era.
//   · Quien va adelante gana, pero arriesga; quien va atrás aprende de los que se caen. Para que nadie se quede esperando, el puente se va
//     deshaciendo desde el principio (`APURA`, y luego una fila cada `PASO`): a quien siga ahí se lo lleva.
//   · Gana el puente el primero que llega al otro lado. Si nadie llega, quien avanzó más (empatados: quien llegó ahí antes). Si ya solo queda uno en
//     pie y va más lejos que todos, ganó. La partida, quien junte `gana` puentes.
//   · Extremo: el camino pasa como una lucecita, dos veces, y nunca se ve completo.
// El teléfono manda { r: qué puente, f: a qué fila brinca, s: 0 izquierda | 1 derecha, t: a qué hora }. Solo se puede brincar a la fila que sigue.
// El camino (`camino`) y el azar NUNCA salen en `view` mientras se cruza; solo cuando se enseña y al terminar cada puente.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "puente", MIN = 2, MAX = 4;
/** La entrada (ms): el lugar con el nombre, Bartolomeo, se forma el puente y una jugada de muestra. */
export const TOMAS = { lugar: 2500, barto: 2900, forma: 1500, muestra: 3700 }, INTRO = TOMAS.lugar + TOMAS.barto + TOMAS.forma + TOMAS.muestra;
/** Antes de cada puente: `LEE` = la cámara sube · se enseña el camino · `BORRA` · `CUENTA` = 3, 2, 1. */
export const LEE = 1300, BORRA = 450, CUENTA = 1950, SALE = 4600, SALE_FIN = 3600;
/** Un brinco. `GRACIA` = lo que se espera a un teléfono con internet lento. */
export const SALTO = 380, GRACIA = 320, SIGUE = 3000;
/**
 * filas = qué tan largo · ver = cuánto se enseña · modo: "todo" (completo de golpe), "va" (se va prendiendo y se queda), "luz" (pasa una lucecita, `vueltas`
 * veces) · uno = ms por fila en «va» y «luz» · apura = cuándo se empieza a deshacer · paso = cada cuánto se va una fila
 */
export const NIVEL = {
  1: { filas: 8, modo: "todo", ver: 5000, apura: 10000, paso: 1700 },
  2: { filas: 10, modo: "todo", ver: 4600, apura: 8000, paso: 1400 },
  3: { filas: 12, modo: "va", uno: 300, queda: 1300, apura: 7000, paso: 1150 },
  4: { filas: 14, modo: "luz", uno: 330, vueltas: 2, entre: 500, apura: 6000, paso: 950 },
};
/** Cuánto dura enseñar el camino. */
export const dura = (n) => (n.modo === "todo" ? n.ver : n.modo === "va" ? n.uno * n.filas + n.queda : (n.uno * n.filas + n.entre) * n.vueltas - n.entre + n.uno);
/** Qué tan prendida (0–1) se ve la fila `f` a los `u` ms de que empezó a enseñarse. La misma cuenta en todos los teléfonos. */
export function prendida(n, f, u) {
  const total = dura(n); if (u < 0 || u >= total) return 0;
  if (n.modo === "todo") return Math.min(1, Math.max(0, (u - f * 45) / 120));
  if (n.modo === "va") return Math.min(1, Math.max(0, (u - f * n.uno) / 90));
  const v = u % (n.uno * n.filas + n.entre), k = v - f * n.uno; return k < 0 || k > n.uno * 1.25 ? 0 : Math.min(1, k / 60) * Math.min(1, (n.uno * 1.25 - k) / 90);
}

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Un camino que se pueda aprender pero no adivinar: nunca más de 3 iguales seguidas ni más de 4 alternadas. */
function trazo(s, n) {
  const c = []; while (c.length < n) { const l = c.length; let x = next(s) < 0.5 ? 0 : 1; if (l >= 3 && c[l - 1] === c[l - 2] && c[l - 2] === c[l - 3]) x = 1 - c[l - 1]; else if (l >= 4 && [1, 2, 3].every((k) => c[l - k] !== c[l - k - 1])) x = c[l - 1]; c.push(x); } return c;
}
const persona = () => ({ in: true, out: null, f: -1, s: 0, d: 0, t: 0, ok: true, hasta: 0, llega: 0, meta: null, gana: 0, pts: 0, ms: 0 });

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 2;
  return { phase: "intro", at: now, until: now + INTRO, wait: 0, over: false, level, filas: NIVEL[level].filas, gana, ronda: 0, abre: 0, cierra: null, gano: null, porque: null, nadie: 0, camino: [], rotos: [], rng: seed >>> 0, players: Array.from({ length: count }, persona) };
}
/** A qué hora desaparece la fila `f` (−1 = la barrera de salida, la primera). */
export const seVa = (s, f) => s.abre + NIVEL[s.level].apura + (f + 1) * NIVEL[s.level].paso;
/** Cuándo cae al pisar (o cuándo aterriza). */
export const pisa = (p) => p.t + SALTO;
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
export const enPie = (p) => p.in && p.out === null;

function puente(s, now) {
  const n = NIVEL[s.level]; s.ronda += 1; s.camino = trazo(s, n.filas); s.rotos = Array(n.filas).fill(-1); s.cierra = null; s.gano = null; s.porque = null;
  for (const p of s.players) Object.assign(p, { out: null, f: -1, s: 0, d: 0, t: 0, ok: true, hasta: 0, llega: 0, meta: null });
  pasa(s, "mira", now, LEE + dura(n) + BORRA + CUENTA);
}
/** El orden de este puente: quien llegó, quien avanzó más, quien llegó ahí antes. */
const mejor = (a, b) => (b.meta !== null) - (a.meta !== null) || (a.meta !== null ? a.meta - b.meta : b.hasta - a.hasta || a.llega - b.llega);
/** Ya se sabe quién ganó: llegó alguien, no queda nadie, o el único en pie va más lejos que los demás. */
function decide(s, now) {
  if (s.cierra !== null) return; const vivos = s.players.filter(enPie), van = s.players.filter((p) => p.in);
  const solo = vivos.length === 1 && van.length > 1 && vivos[0].hasta > 0 && van.every((p) => p === vivos[0] || mejor(vivos[0], p) < 0 || p.hasta < vivos[0].hasta);
  if (van.some((p) => p.meta !== null) || !vivos.length || solo) s.cierra = Math.max(now, ...van.map((p) => (p.t ? pisa(p) : 0))) + GRACIA;
}

export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "play") return s.until; if (s.cierra !== null) return s.cierra;
  let w = Infinity; for (const p of s.players) if (enPie(p)) w = Math.min(w, Math.max(seVa(s, p.f), p.t ? pisa(p) : 0) + GRACIA); return w === Infinity ? s.at : w;
}
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || !enPie(p) || s.phase !== "play" || !data || typeof data !== "object" || data.r !== s.ronda || (data.s !== 0 && data.s !== 1) || data.f !== p.f + 1 || p.meta !== null || data.f >= s.filas || now < s.wait || now < s.abre) return false;
  // La hora es la de su dedo; la sala no le cree más de 500 ms antes de que llegó, ni antes de haber aterrizado.
  let t = Number.isFinite(data.t) ? Math.min(now, Math.max(now - 500, data.t)) : now; t = Math.round(Math.max(t, s.abre, s.wait, p.t ? pisa(p) : 0)); if (t > now + 120) return false;
  if (t >= seVa(s, p.f)) return false; // ya no había de dónde brincar
  p.d = p.s; p.f = data.f; p.s = data.s; p.t = t; p.ok = s.camino[data.f] === data.s;
  if (p.ok) { p.hasta = data.f + 1; p.llega = pisa(p); if (p.hasta === s.filas) p.meta = p.llega; } else { p.out = pisa(p); if (s.rotos[data.f] === -1) s.rotos[data.f] = data.s; }
  decide(s, now); return true;
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return puente(s, now);
  if (s.phase === "mira") { pasa(s, "play", now, 0); s.abre = now; s.until = seVa(s, s.filas) + 4000; return; }
  if (s.phase === "play") {
    if (s.cierra !== null) { if (now >= s.cierra) cierra(s, now); return; }
    for (const p of s.players) if (enPie(p) && now >= Math.max(seVa(s, p.f), p.t ? pisa(p) : 0) + GRACIA) { p.out = Math.max(seVa(s, p.f), p.t ? pisa(p) : 0); p.ok = true; }
    decide(s, now); return;
  }
  const top = Math.max(...s.players.filter((p) => p.in).map((p) => p.gana));
  if (top >= s.gana || s.nadie >= 2 || s.players.filter((p) => p.in).length < 2) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  puente(s, now);
}
function cierra(s, now) {
  const van = s.players.map((p, i) => ({ p, i })).filter(({ p }) => p.in).sort((a, b) => mejor(a.p, b.p)), uno = van[0], luz = van.filter((q) => mejor(uno.p, q.p) === 0);
  for (const { p } of van) { p.pts += p.hasta; if (p.hasta) p.ms += p.llega - s.abre; }
  if (!uno || uno.p.hasta === 0) { s.nadie += 1; s.gano = null; s.porque = "nadie"; } else { const q = luz[Math.floor(next(s) * luz.length)]; s.nadie = 0; q.p.gana += 1; s.gano = q.i; s.porque = q.p.meta !== null ? "llega" : q.p.out === null ? "queda" : "lejos"; }
  pasa(s, "sale", now, s.gano !== null && s.players[s.gano].gana >= s.gana ? SALE_FIN : SALE);
}

/** Después de una pausa (o de un sacrificio): 3, 2, 1 y todo sigue donde iba. */
export function resume(s, now, pausedAt) {
  if (s.over) return; let d = Math.max(0, now - pausedAt);
  if (s.phase === "play") {
    s.wait = now + SIGUE; d += SIGUE; s.abre += d; if (s.cierra !== null) s.cierra += d;
    for (const p of s.players) { if (p.t) p.t += d; if (p.out !== null) p.out += d; if (p.llega) p.llega += d; if (p.meta !== null) p.meta += d; }
    decide(s, now);
  }
  s.at += d; s.until += d;
}

/** Lo que ven TODOS. */
export function view({ rng, camino, cierra, ...s }) { return { ...s, camino: s.phase === "mira" || s.phase === "sale" || s.phase === "over" ? camino : null }; }
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, p })).sort((a, b) => b.p.gana - a.p.gana || b.p.pts - a.p.pts || a.p.ms - b.p.ms || a.seat - b.seat).map(({ seat, p }, k) => ({ seat, place: k + 1, score: p.gana }));
}
