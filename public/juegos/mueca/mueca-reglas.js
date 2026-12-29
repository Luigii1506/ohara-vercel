// Reglas de «La cara de Mr. 2» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de *Face Lift* (Mario Party): sale una cara de muestra jalada y cada quien jala la suya, que es de hule, para que quede igual.
//   · Cada cara: `copia` = Mr. 2 copia a alguien y hace una mueca (nadie puede jalar todavía) · `jala` = todos jalan a la vez; lo jalado se queda donde lo
//     sueltas · `nota` = se comparan con la muestra y cada quien recibe de 0 a 100.
//   · Nadie sabe cuánto lleva mientras jala. No hacer nada = 0.
//   · Gana quien junte más puntos en todas las caras; si empatan en primer lugar, una cara más solo entre ellos.
// La cara tiene `PUNTOS` de donde se jala. Cada uno arrastra lo que tiene cerca (`peso`): el dibujo y la calificación usan la MISMA cuenta, así que lo que se
// ve parecido es lo que califica parecido.
// El teléfono manda { d: [x, y de cada punto] } = dónde va todo lo jalado (en milésimas de la medida del modelo) y, cuando se acaba el tiempo, { d, f: 1 } =
// «esta es la última». La sala califica en cuanto tiene la de todos; a quien se le atoró el internet lo espera `ESPERA`.
//   · Maldad (solo si el dueño la prende): te metes a la cara de otro y se la jalas. Ver `VISITA`.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "mueca", MIN = 2, MAX = 4;
/** Lo que dura cada parte (ms). La entrada: el teatro del barco cisne · Mr. 2 cambia de cara · una cara de muestra. */
export const TOMAS = { teatro: 3800, mr2: 5000, muestra: 5400 }, INTRO = TOMAS.teatro + TOMAS.mr2 + TOMAS.muestra;
export const COPIA = 4200, NOTA = 7400, DESEMPATE = 3000, ESPERA = 900;
/** Cuánto tiempo hay para jalar y cuántas partes trae jaladas la muestra (la 1.ª, 2.ª y 3.ª cara). */
export const NIVEL = { 1: { jala: 30000, partes: [3, 3, 4] }, 2: { jala: 30000, partes: [4, 5, 6] }, 3: { jala: 25000, partes: [5, 6, 8] }, 4: { jala: 20000, partes: [6, 8, 9] } };
export const DESEMPATE_MS = 15000;
/** A quién copia Mr. 2 (qué trae puesto cada quien está en mueca.js). */
export const QUIENES = ["luffy", "usopp", "nami", "zoro", "buggy", "franky", "foxy", "enel"];

/**
 * De dónde se jala, en milésimas de la medida del modelo desde el centro de la cara (y hacia arriba). `r` = hasta dónde arrastra · `a` y `w` = hacia dónde lo
 * jala Mr. 2 (grados y cuánto varía) · `m` = de cuánto a cuánto.
 */
export const PUNTOS = [
  { id: "frente", x: 0, y: 385, r: 430, a: 90, w: 62, m: [190, 360] },
  { id: "ojoI", x: -312, y: 35, r: 330, a: 140, w: 105, m: [130, 230] },
  { id: "ojoD", x: 312, y: 35, r: 330, a: 40, w: 105, m: [130, 230] },
  { id: "nariz", x: 0, y: -50, r: 330, a: 90, w: 180, m: [150, 300] },
  { id: "bocaI", x: -185, y: -235, r: 340, a: 205, w: 95, m: [150, 310] },
  { id: "bocaD", x: 185, y: -235, r: 340, a: -25, w: 95, m: [150, 310] },
  { id: "cacheteI", x: -560, y: -130, r: 430, a: 180, w: 52, m: [220, 400] },
  { id: "cacheteD", x: 560, y: -130, r: 430, a: 0, w: 52, m: [220, 400] },
  { id: "barbilla", x: 0, y: -470, r: 430, a: 270, w: 58, m: [200, 400] },
];
/** Hasta dónde se puede jalar un punto. */
export const LARGO = 480;
const N = PUNTOS.length, CERO = () => Array(N * 2).fill(0);
/** Mientras más se jala un punto, más arrastra (como el hule de verdad): sin esto la cara se dobla sobre sí misma. */
export const ESTIRA = 1.15;
/** Cuánto arrastra el punto `k`, jalado `l`, a lo que está en (x, y): 1 en el centro y 0 en su orilla. El dibujo usa la misma (hule.js, `HULE`). */
export const peso = (k, x, y, l = 0) => { const p = PUNTOS[k], q = ((x - p.x) ** 2 + (y - p.y) ** 2) / (p.r * p.r + (ESTIRA * l) ** 2); return q < 1 ? (1 - q) ** 2 : 0; };
/** Dónde se VE cada punto con todo lo jalado: [dx, dy] de cada uno. */
export const seVe = (d) => PUNTOS.map((p) => { let x = 0, y = 0; for (let k = 0; k < N; k++) { const a = d[k * 2], b = d[k * 2 + 1]; if (!a && !b) continue; const w = peso(k, p.x, p.y, Math.hypot(a, b)); x += w * a; y += w * b; } return [x, y]; });
/** Lo que se perdona de cada punto: menos que esto nadie lo nota. */
const PERDONA = 16;
/**
 * De 0 a 100, con decimales: qué tan parecida quedó `d` a la muestra `t` = lo que le atinaste ÷ (lo que le atinaste + lo que te falló). Igualita = 100, sin jalar
 * nada = 0. Jalar de más vale lo mismo que quedarse corto (el doble = la mitad = 50) y un error nunca borra lo que sí quedó bien: antes se restaba y quien jalaba
 * las partes correctas pero exageradas sacaba 0 (dueño 2026-12-28).
 */
export function parecido(t, d) {
  const a = seVe(t), b = seVe(d); let bien = 0, mal = 0;
  for (let j = 0; j < N; j++) { const [ax, ay] = a[j], [bx, by] = b[j], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); mal += Math.max(0, Math.hypot(ax - bx, ay - by) - PERDONA); if (la && lb) bien += Math.max(0, (ax * bx + ay * by) / (la * lb)) * Math.min(la, lb); }
  return !bien ? 0 : mal ? (100 * bien) / (bien + mal) : 100;
}

/**
 * Maldad (dueño 2026-12-28, «métete a la cara de otro», `options.maldad`; apagada = el juego de siempre, sin un solo dato de más): te metes a la cara de alguien, le
 * jalas UNA parte y te sales; las veces que quieras. Mientras, la tuya se queda como la dejaste. En cada cara cabe un solo metiche, `VISITA` ms como mucho, y después de
 * un jalón nadie se mete ahí en `CUIDA` (`RESPIRO` si no le hizo nada). Quien ve la mano en su cara le da un manazo: lo saca y lo que traía agarrado regresa a su lugar.
 * El manazo cuenta hasta `TARDE` ms después de que la soltó: lo que viste es lo que vale. Menos de `MINIMO` no es un jalón.
 *
 * Aquí manda la cara que tiene la sala: el teléfono solo avisa lo que CAMBIÓ, numerado (`n`), para que nadie le borre al otro lo que acaba de hacer.
 *   { j: en qué cara, c: [punto, x, y, …], n } = jaló eso (con s: 1 = y ya la soltó, en la cara de otro) · { e: a qué cara se mete | −1 = se sale } · { z: 1 } = manazo
 * De cada quien: `dentro` = quién está en su cara: { i, t: desde cuándo, k: qué punto trae agarrado (−1 = ninguno), x, y: cómo estaba } · `libre` = desde cuándo se
 * pueden meter · `ult` = cómo acabó la última visita: r "jala" | "manazo" | "sale" · `n` = el último aviso suyo que ya se contó · `mal` = cuántas caras jaló.
 */
export const VISITA = 4000, CUIDA = 5000, RESPIRO = 1500, TARDE = 250, MINIMO = 60;
const enPaz = () => ({ dentro: null, libre: 0, ult: null });
/** En la cara de quién está metido (−1 = en la suya) · ¿se puede meter a esa? */
export const metido = (s, seat) => (s.maldad ? s.players.findIndex((q) => q.dentro?.i === seat) : -1);
export const abierta = (s, seat, j, t) => { const p = s.players[seat], q = s.players[j]; return Boolean(s.maldad && s.phase === "jala" && t < s.until && p?.juega && q?.juega && j !== seat && !p.f && !q.dentro && t >= q.libre && metido(s, seat) < 0); };
const movio = (q) => q.dentro.k >= 0 && Math.hypot(q.d[q.dentro.k * 2] - q.dentro.x, q.d[q.dentro.k * 2 + 1] - q.dentro.y) >= MINIMO;
/** Deja en paz esa cara. */
function sale(s, q, now, r) { const { i, k, x, y } = q.dentro; if (r === "jala") s.players[i].mal += 1; q.dentro = null; q.libre = now + (r === "sale" ? RESPIRO : CUIDA); q.ult = { i, at: now, r, k, x, y }; }
/** Lo que cambió, ya limpio: [[punto, x, y], …] o null. */
function cambios(c) { if (!Array.isArray(c) || !c.length || c.length % 3 || c.length > N * 3) return null; const out = []; for (let i = 0; i < c.length; i += 3) { const [k, x, y] = [c[i], c[i + 1], c[i + 2]]; if (!Number.isInteger(k) || k < 0 || k >= N || !Number.isFinite(x) || !Number.isFinite(y)) return null; const l = Math.hypot(x, y), q = l > LARGO ? LARGO / l : 1; out.push([k, Math.round(x * q) + 0, Math.round(y * q) + 0]); } return out; }
function travesura(s, seat, data, now) {
  const p = s.players[seat], corre = now < s.until;
  if (data.e !== undefined) { // se mete o se sale
    if (data.e === -1) { const q = s.players[metido(s, seat)]; if (!q) return false; sale(s, q, now, movio(q) ? "jala" : "sale"); return true; }
    if (!Number.isInteger(data.e) || !abierta(s, seat, data.e, now)) return false; s.players[data.e].dentro = { i: seat, t: now, k: -1, x: 0, y: 0 }; return true;
  }
  if (data.z === 1) { // manazo
    if (p.dentro) { const { k, x, y } = p.dentro; if (k >= 0) { p.d[k * 2] = x; p.d[k * 2 + 1] = y; } sale(s, p, now, "manazo"); return true; }
    const u = p.ult; if (u?.r !== "jala" || now - u.at > TARDE) return false; p.d[u.k * 2] = u.x; p.d[u.k * 2 + 1] = u.y; s.players[u.i].mal -= 1; u.r = "manazo"; u.at = now; return true;
  }
  const c = cambios(data.c), fin = data.f === 1 && now >= s.until - 300; let va = false;
  if (c && Number.isInteger(data.n) && data.n > p.n && data.n < 1e9) {
    if (data.j === seat) { p.n = data.n; va = true; for (const [k, x, y] of c) if (p.dentro?.k !== k) { p.d[k * 2] = x; p.d[k * 2 + 1] = y; } } // lo que el metiche trae agarrado no se le quita: hay que darle un manazo
    else { const q = s.players[data.j], e = q?.dentro, [k, x, y] = c[0]; if (corre && e?.i === seat && c.length === 1 && (e.k < 0 || e.k === k)) { p.n = data.n; va = true; if (e.k < 0) { e.k = k; e.x = q.d[k * 2]; e.y = q.d[k * 2 + 1]; } q.d[k * 2] = x; q.d[k * 2 + 1] = y; if (data.s === 1) { if (movio(q)) sale(s, q, now, "jala"); else { q.d[k * 2] = e.x; q.d[k * 2 + 1] = e.y; e.k = -1; } } } }
  }
  if (fin) p.f = true; return va || fin;
}

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const revuelve = (s, l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
/** Una mueca con `partes` puntos jalados. Siempre trae algo de adentro (ojos, nariz o boca) y algo de la orilla. */
export function mueca(s, partes) {
  const dentro = revuelve(s, [1, 2, 3, 4, 5]), orilla = revuelve(s, [0, 6, 7, 8]), van = [dentro.pop(), orilla.pop(), ...revuelve(s, [...dentro, ...orilla])].slice(0, partes), t = CERO();
  for (const k of van) { const p = PUNTOS[k], a = ((p.a + (next(s) * 2 - 1) * p.w) * Math.PI) / 180, m = p.m[0] + next(s) * (p.m[1] - p.m[0]); t[k * 2] = Math.round(Math.cos(a) * m); t[k * 2 + 1] = Math.round(Math.sin(a) * m); }
  return t;
}

/**
 * `quienes` = a quién se copia en cada cara (la última es la del desempate; los teléfonos las preparan desde el principio) · `ronda` desde 1 · `t` = la muestra.
 * De cada quien: `d` lo jalado · `pts` lo que lleva · `notas` lo de cada cara · `f` ya mandó la última · `juega` en esta cara · `des` su desempate.
 */
export function create(count, seed, now, options) {
  const caras = [1, 2, 3].includes(options?.caras) ? options.caras : 3;
  const s = { phase: "intro", at: now, until: now + INTRO, level: NIVEL[options?.level] ? options.level : 2, over: false, wait: 0, rng: seed >>> 0, caras, ronda: 0, final: 0, quienes: [], t: null, vs: null, players: Array.from({ length: count }, () => ({ in: true, out: null, d: CERO(), pts: 0, notas: [], f: false, juega: true, des: null })) };
  s.quienes = revuelve(s, [...QUIENES]).slice(0, caras + 1); if (options?.maldad === true) { s.maldad = true; for (const p of s.players) Object.assign(p, enPaz(), { n: 0, mal: 0 }); } return s;
}
export const quien = (s) => s.quienes[Math.max(0, Math.min(s.ronda, s.quienes.length) - 1)];
const listos = (s) => s.players.every((p) => !p.juega || p.f);
const cierra = (s) => s.until + (listos(s) ? 0 : ESPERA);
export const wakeAt = (s) => (s.over ? null : s.phase !== "jala" ? s.until : s.maldad ? Math.min(cierra(s), ...s.players.map((q) => (q.dentro ? q.dentro.t + VISITA : Infinity))) : cierra(s));

/** Deja cada punto dentro de lo que se puede jalar. null = no es una jugada. */
export function limpia(d) {
  if (!Array.isArray(d) || d.length !== N * 2 || !d.every(Number.isFinite)) return null;
  const out = CERO(); for (let k = 0; k < N; k++) { const x = d[k * 2], y = d[k * 2 + 1], l = Math.hypot(x, y), q = l > LARGO ? LARGO / l : 1; out[k * 2] = Math.round(x * q); out[k * 2 + 1] = Math.round(y * q); } return out;
}
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "jala" || !p.juega || p.f || !data || typeof data !== "object") return false; if (s.maldad) return travesura(s, seat, data, now);
  const d = limpia(data.d), fin = data.f === 1 && now >= s.until - 300; if (!d && !fin) return false; if (d) p.d = d; if (fin) p.f = true; return true;
}
/** Jalar no cambia nada más: basta con decirles a todos cómo va su cara. */
export const ligero = (s, seat, data) => {
  if (data?.f) return null; if (!s.maldad) return { m: { i: seat, d: s.players[seat].d } };
  if (!data.c || data.s) return null; const q = s.players[data.j]; return { m: { i: data.j, d: q.d, de: seat, n: s.players[seat].n, k: q.dentro?.k ?? -1 } }; // meterse, salirse y los manazos sí van completos
};

const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
const copia = (s, now) => { s.ronda += 1; s.vs = null; const n = NIVEL[s.level].partes; s.t = mueca(s, s.final ? n[1] : n[Math.min(2, s.ronda - 1 + (s.caras < 3 ? 1 : 0))]); for (const p of s.players) { p.d = CERO(); p.f = false; if (s.maldad) Object.assign(p, enPaz()); } pasa(s, "copia", now, COPIA); };
const acaba = (s, now) => { s.phase = "over"; s.over = true; s.at = s.until = now; };
/** Quiénes van empatados en primer lugar. */
const primeros = (s) => { const m = Math.max(...s.players.map((p) => p.pts)); return s.players.map((_, i) => i).filter((i) => s.players[i].pts === m); };

export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "desempate") return copia(s, now);
  if (s.phase === "copia") return pasa(s, "jala", now, s.final ? DESEMPATE_MS : NIVEL[s.level].jala);
  if (s.phase === "jala") {
    if (s.maldad) { for (const q of s.players) if (q.dentro && (now >= q.dentro.t + VISITA || now >= s.until)) sale(s, q, now, movio(q) ? "jala" : "sale"); if (now < cierra(s)) return; }
    const k = s.final ? 10 : 1, notas = s.players.map((p) => (p.juega ? Math.round(parecido(s.t, p.d) * k) / k : null)); // en el desempate, con décimas
    s.players.forEach((p, i) => { if (!p.juega) return; if (s.final) p.des = (p.des ?? 0) + Math.round(notas[i] * 10); else { p.notas.push(notas[i]); p.pts += notas[i]; } });
    const m = Math.max(...notas.map((n) => n ?? -1)); s.vs = { notas, mejor: m > 0 ? notas.map((n, i) => (n === m ? i : -1)).filter((i) => i >= 0) : [] }; return pasa(s, "nota", now, NOTA);
  }
  // Después de la calificación
  if (!s.final && s.ronda < s.caras) return copia(s, now);
  const van = s.final ? s.players.map((_, i) => i).filter((i) => s.players[i].juega) : primeros(s), m = Math.max(...van.map((i) => s.players[i].des ?? 0)), siguen = van.filter((i) => (s.players[i].des ?? 0) === m);
  if (siguen.length === 1) return acaba(s, now);
  if (s.final >= 2) { s.players[siguen[Math.floor(next(s) * siguen.length)]].des += 1; return acaba(s, now); } // nadie toca nada: lo decide la suerte
  s.final += 1; s.vs = null; s.t = null; s.players.forEach((p, i) => { p.juega = siguen.includes(i); p.d = CERO(); p.f = false; }); pasa(s, "desempate", now, DESEMPATE);
}
/** Después de una pausa todo sigue donde iba. */
export function resume(s, now, pausedAt) { if (s.over) return; const d = Math.max(0, now - pausedAt); s.at += d; s.until += d; if (s.maldad) for (const p of s.players) { if (p.dentro) p.dentro.t += d; if (p.libre) p.libre += d; if (p.ult) p.ult.at += d; } }

export const view = ({ rng, ...s }) => ({ ...s, players: s.players.map(({ f, ...p }) => p) });

/** `score` = los puntos de todas las caras. En los demás lugares desempata la mejor calificación. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.pts, des: p.des ?? -1, top: Math.max(0, ...p.notas) })).sort((a, b) => b.score - a.score || b.des - a.des || b.top - a.top || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
