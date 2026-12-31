// Reglas de «El sumo de Wano» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Knockout! (Roblox): todos apuntan EN SECRETO y salen disparados A LA VEZ. De 2 a 8, todos contra todos, en un ring redondo.
//   · Cada turno: `play` = apuntas a dónde y qué tan fuerte (se puede cambiar hasta el final; sin apuntar te quedas parado) → `sale` = se ven las flechas de todos, salen, chocan y, ya parados,
//     se cae la orilla del ring con quien siga ahí. La orilla que se va a caer está marcada desde que apuntas.
//   · La flecha llega EXACTAMENTE hasta donde te detienes si nadie te toca. Al chocar, tu fuerza se la lleva el otro: por eso conviene pegar, quitarse o usar la del otro. Nada al azar, sin poderes.
//   · Quien sale del ring queda fuera de esa ronda. Puntos por aguantar: 3, 2 y 1; quien sale primero no gana nada. Como en el sumo, si salen todos gana el último en salir.
//   · Gana el primero que junte `meta` al acabar una ronda. Si dos van empatados arriba, una ronda más solo entre ellos: nunca hay empate.
//   · Sacrificio (solo mientras apuntan): los dos que vuelan regresan en la ronda siguiente.
//
// A dónde apunta cada quien NUNCA sale en `view` mientras apuntan, ni que alguien ya apuntó o cambió (`ligero` + `toca`: la sala no le avisa a nadie). El teléfono manda
// { n: número de turno, a: [x, z] } (−100 a 100) y, al acabarse el tiempo, { n, a, f: 1 } = «esta es la última»; la sala espera hasta `ESPERA` a las que falten.
// El choque lo sacan igual la sala y cada teléfono (`lanza`): pasitos de 10 ms, solo sumas, restas, multiplicar, dividir y raíz.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "sumo", MIN = 2, MAX = 8, REGRESAN = true;
export const METAS = [5, 7, 10], META = 7;
/** La entrada: Bakura con el nombre · Urashima · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2800, urashima: 3900, muestra: 8600 }, INTRO = TOMAS.lugar + TOMAS.urashima + TOMAS.muestra;
/** Antes de cada ronda · al acabar la ronda · al acabar la partida · después de una pausa · lo que se espera a quien va atrasado. */
export const LISTA = 2300, FIN = 2900, FINAL = 4400, SIGUE = 2600, ESPERA = 900, RONDAS = 40, DORMIDAS = 2;
/** En `sale`: cuánto se ven las flechas antes de salir · ya parados, cuánto falta para que se caiga la orilla · cuánto tarda en caerse. */
export const ENSEÑA = 1000, QUIETO = 350, CAE = 950;
/** Medio cuerpo · cuánto frena el piso · qué tanto rebotan (1 = se pasan la fuerza completa; un poco más, para que el choque se sienta) · lo más lejos que se llega, en anillos. */
export const CUERPO = 0.5, FRENO = 9, REBOTE = 1.15, LEJOS = 1.55;
/** El pasito de la cuenta (s). */
export const PASO = 0.01;
/** apunta = ms para apuntar · encoge = qué tanto del ring se cae en cada turno. */
export const NIVEL = {
  1: { apunta: 8500, encoge: 0.11 },
  2: { apunta: 6500, encoge: 0.14 },
  3: { apunta: 5000, encoge: 0.17 },
  4: { apunta: 3600, encoge: 0.2 },
};
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1e4) / 1e4;

/** ¿Sigue en la ronda? */
export const vivo = (p) => p.in && p.out === null;
export const quedan = (s) => s.players.filter(vivo).length;
/** Lo que mide el ring (del centro a la orilla) según cuánta gente juega. */
export const tamano = (n) => corta(3.5 + ((6.1 - 3.5) * (Math.min(8, Math.max(2, n)) - 2)) / 6);
/** Hasta dónde llega el ring en ese turno (1 = el primero). Al final se cae completo: gana quien esté más cerca del centro. */
export const anillo = (s, turno = s.turno) => { if (s.practica) return s.r; const k = 1 - (turno - 1) * NIVEL[s.level].encoge; return k < 0.12 ? 0 : corta(s.r * k); };
/** De la flecha (−100 a 100) a cuántas unidades avanza quien nadie toca. */
export const alcance = (s) => corta(s.r * LEJOS);
/** Lo que gana cada lugar: 3, 2, 1. El último lugar no gana nada. */
export const puntos = (lugar, cuantos) => (lugar === 1 ? 3 : lugar >= cuantos ? 0 : Math.max(0, 4 - lugar));

/**
 * Salen todos a la vez. `cuerpos` = [{ i, x, z, a: [x, z] | null }] · `r` = el ring · `r2` = lo que queda después · `lejos` = alcance.
 * Regresa { n: pasitos, golpes: [{ n, i, j, x, z, f }], caen: [{ i, j: quién lo sacó o −1, n, como: "empujon" | "solo" | "orilla", x, z, vx, vz }], fin: Map i → [x, z], traza }.
 * `traza[i]` = x, z de cada pasito (solo si se pide): con eso se dibuja.
 */
export function lanza(cuerpos, r, r2, lejos, { paso = PASO, traza = false } = {}) {
  const l = cuerpos.map(({ i, x, z, a }) => { const c = { i, x, z, vx: 0, vz: 0, por: -1, va: true }; if (a) { const m = Math.sqrt(a[0] * a[0] + a[1] * a[1]) / 100, d = m * lejos, v = Math.sqrt(2 * FRENO * d); if (m > 0) { c.vx = (a[0] / 100 / m) * v; c.vz = (a[1] / 100 / m) * v; } } return c; });
  const golpes = [], caen = [], trazas = traza ? new Map(l.map((c) => [c.i, [c.x, c.z]])) : null, r22 = r * r, M = 4 * CUERPO * CUERPO, dv = FRENO * paso; let n = 0, mueve = l.some((c) => c.vx || c.vz);
  while (mueve && n < 700) {
    n++; mueve = false;
    for (const c of l) { if (!c.va) continue; const v = Math.sqrt(c.vx * c.vx + c.vz * c.vz); if (v === 0) continue; const w = v > dv ? v - dv : 0, d = w > 0 ? (v + w) * 0.5 * paso : (v * v) / (2 * FRENO); c.x += (c.vx / v) * d; c.z += (c.vz / v) * d; c.vx = (c.vx / v) * w; c.vz = (c.vz / v) * w; }
    // Los golpes de este pasito se juntan y se aplican a la vez: nadie sale perjudicado por su lugar.
    let hay = null; for (let p = 0; p < l.length; p++) for (let q = p + 1; q < l.length; q++) {
      const a = l[p], b = l[q]; if (!a.va || !b.va) continue; const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 >= M || d2 === 0) continue; const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz, e = (2 * CUERPO - d) / 2;
      const k = vn > 0 ? (vn * (1 + REBOTE)) / 2 : 0; (hay ??= []).push([a, b, nx, nz, k, e]); if (k > 0.35) golpes.push({ n, i: a.i, j: b.i, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, f: vn });
    }
    if (hay) for (const [a, b, nx, nz, k, e] of hay) { a.x -= nx * e; a.z -= nz * e; b.x += nx * e; b.z += nz * e; if (k > 0) { a.vx -= nx * k; a.vz -= nz * k; b.vx += nx * k; b.vz += nz * k; a.por = b.i; b.por = a.i; } }
    for (const c of l) { if (!c.va) continue; if (c.x * c.x + c.z * c.z > r22) { c.va = false; caen.push({ i: c.i, j: c.por, n, como: c.por < 0 ? "solo" : "empujon", x: c.x, z: c.z, vx: c.vx, vz: c.vz }); } else if (c.vx || c.vz) mueve = true; }
    if (trazas) for (const c of l) trazas.get(c.i).push(c.x, c.z);
  }
  const fin = new Map(); for (const c of l) if (c.va) { if (c.x * c.x + c.z * c.z > r2 * r2 || r2 === 0) caen.push({ i: c.i, j: c.por, n: n + 1, como: "orilla", x: c.x, z: c.z, vx: 0, vz: 0 }); else fin.set(c.i, [corta(c.x), corta(c.z)]); }
  return { n, golpes, caen, fin, traza: trazas };
}
const cuerposDe = (s) => s.players.flatMap((p, i) => (vivo(p) ? [{ i, x: p.x, z: p.z, a: p.a }] : []));
/** El lanzamiento de este turno, con las flechas que ya se saben (solo en `sale`). Sale igual en la sala y en cada teléfono. */
export const jugada = (s, o) => lanza(cuerposDe(s), anillo(s), anillo(s, s.turno + 1), alcance(s), o);
/** Los que se cayeron, en orden: el primero en salir va primero. Los que caen a la vez, por qué tan lejos del centro estaban; `lugar` = en qué lugar quedan de `hay` que había de pie. */
export function enOrden(caen, hay) {
  const d = (c) => c.x * c.x + c.z * c.z, l = caen.map((c) => ({ ...c })).sort((a, b) => a.n - b.n || d(b) - d(a) || a.i - b.i); l.forEach((c, k) => { c.lugar = hay - k; }); for (let k = 0; k < l.length; k++) { let j = k; while (j + 1 < l.length && l[j + 1].n === l[k].n && Math.abs(d(l[j + 1]) - d(l[k])) < 1e-6) l[++j].lugar = l[k].lugar; k = j; } return l;
}

// p = { in, out: en qué turno salió, lugar, por: quién lo sacó, como, score, pts: lo de esta ronda, saco: a cuántos sacó, vida: turnos que ha aguantado, x, z, a: su flecha, f: ya es la última }
const nuevo = () => ({ in: true, out: null, lugar: 0, vuelve: false, por: -1, como: "", score: 0, pts: 0, saco: 0, vida: 0, x: 0, z: 0, a: null, f: false });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, meta = METAS.includes(options?.meta) ? options.meta : META;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, meta, r: tamano(count), ronda: 0, turno: 1, num: 0, wait: 0, tocado: false, sin: 0, gana: -1, duelo: null, extra: 0, rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  coloca(s); return s;
}
/** Todos en rueda, igual de lejos del centro y entre sí; en cada ronda, otro orden y otro giro. */
function coloca(s) {
  const l = s.players.flatMap((p, i) => (p.in ? [i] : [])), n = l.length, a0 = next(s) * 2 * Math.PI; for (let i = n - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  s.turno = 1; for (const p of s.players) Object.assign(p, { out: null, lugar: 0, por: -1, como: "", pts: 0, a: null, f: false, x: 0, z: 0 });
  l.forEach((i, k) => { const a = a0 + (k / n) * 2 * Math.PI, d = s.r * (n > 5 ? 0.68 : 0.62); s.players[i].x = corta(Math.cos(a) * d); s.players[i].z = corta(Math.sin(a) * d); });
}

/** Se acepta mientras apuntan (y el ratito que se espera a los atrasados). La de otro turno no cuenta. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !vivo(p) || p.f || !data || typeof data !== "object" || data.n !== s.num || now < s.wait - 400 || now > s.until + ESPERA + 200) return false;
  const a = data.a, va = Array.isArray(a) && a.length === 2 && a.every((v) => Number.isInteger(v) && Math.abs(v) <= 100) && a[0] * a[0] + a[1] * a[1] <= 10201, nada = a === null, fin = data.f === 1 && now >= s.until - 300; if (!va && !nada) return false;
  const mia = va && (a[0] || a[1]) ? [a[0], a[1]] : null; if (!fin && String(p.a) === String(mia)) return false;
  p.a = mia; if (mia) s.tocado = true; if (fin) p.f = true; return true;
}
/** Que alguien apuntó es secreto: vale, pero la sala no le avisa a nadie. */
export const ligero = () => ({ secreto: 1 }), toca = () => false;

// ---------- Las fases: intro → (lista → (play → sale) × turnos → fin) × las que hagan falta → over ----------
export const wakeAt = (s) => (s.over ? null : s.phase === "play" ? s.until + (s.players.every((p) => !vivo(p) || p.f) ? 0 : ESPERA) : s.until);
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
function lista(s, now) { s.ronda += 1; s.players.forEach((p, i) => { p.in = !s.duelo || s.duelo.includes(i); p.vuelve = false; }); s.tocado = false; coloca(s); pasa(s, "lista", now, LISTA); }
function apuntan(s, now) { s.num += 1; s.wait = 0; for (const p of s.players) { p.a = null; p.f = false; } pasa(s, "play", now, NIVEL[s.level].apunta); }
/** Quienes van en primer lugar. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
function acaba(s, now) { for (const p of s.players) { p.vuelve = false; p.in = true; } s.phase = "over"; s.over = true; s.at = s.until = now; }
/** Se acabó la ronda: los puntos de cada quien y si ya hay quien ganó. */
function reparte(s) {
  const l = s.players.flatMap((p, i) => (p.in ? [i] : [])); for (const i of l) { const p = s.players[i]; if (vivo(p)) p.lugar = 1; p.pts = s.duelo ? 0 : puntos(p.lugar, l.length); p.score += p.pts; }
  if (s.duelo) { // desempate: gana el último en salir; si salieron exactamente a la vez, otra vez solo ellos (hasta 3)
    const mejor = Math.min(...l.map((i) => s.players[i].lugar)), top = l.filter((i) => s.players[i].lugar === mejor); s.extra += 1; if (top.length === 1) s.gana = top[0]; else if (s.extra >= 3) s.gana = orden(s, top)[0].seat; else if (top.length) s.duelo = top; return;
  }
  const top = primeros(s); if (s.players[top[0]].score < s.meta) return; if (top.length === 1) s.gana = top[0]; else s.duelo = top;
}
function cierra(s, now) { s.sin = s.tocado ? 0 : s.sin + 1; reparte(s); s.dormidos = s.sin >= DORMIDAS; /* nadie apuntó en varias rondas: todos se fueron */ pasa(s, "fin", now, s.gana >= 0 ? FINAL : FIN); }
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now); if (s.phase === "lista") return apuntan(s, now);
  if (s.phase === "play") { const j = jugada(s); return pasa(s, "sale", now, ENSEÑA + Math.round(j.n * PASO * 1000) + QUIETO + CAE); }
  if (s.phase === "sale") {
    const j = jugada(s), hay = quedan(s); for (const p of s.players) if (vivo(p)) p.vida += 1; for (const c of enOrden(j.caen, hay)) { Object.assign(s.players[c.i], { out: s.turno, lugar: c.lugar, por: c.j, como: c.como, x: corta(c.x), z: corta(c.z) }); if (c.j >= 0) s.players[c.j].saco += 1; } for (const [i, [x, z]] of j.fin) Object.assign(s.players[i], { x, z });
    if (s.practica) { const l = s.players.flatMap((p, i) => (vivo(p) ? [] : [i])); if (l.length) coloca(s); return apuntan(s, now); }
    if (quedan(s) < 2) return cierra(s, now); s.turno += 1; return apuntan(s, now);
  }
  if (s.gana < 0 && (s.dormidos || s.ronda >= RONDAS)) s.gana = orden(s)[0].seat; if (s.gana >= 0) return acaba(s, now); lista(s, now);
}
/** Después de una pausa (o de un sacrificio) se sigue donde iban, con 3, 2, 1 (`wait`) y al menos 3.5 s para apuntar. Lo que ya habían apuntado se queda. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; return; }
  const falta = Math.max(3500, s.until - pausedAt); s.wait = now + SIGUE; s.until = s.wait + falta; s.at = s.until - Math.max(falta, NIVEL[s.level].apunta); for (const p of s.players) p.f = false;
}
/** Si después de un sacrificio queda uno solo, la ronda se acaba y es suya; los que volaron regresan en la que sigue. */
export const queda = (s, i, now) => { s.tocado = true; cierra(s, now); };

/** Sin el azar y, mientras apuntan, sin las flechas de nadie. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, tocado, ...s }) => ({ ...s, players: s.players.map(({ f, ...p }) => (s.phase === "play" ? { ...p, a: null } : p)), ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Más puntos (con el desempate); con los mismos, quien aguantó más turnos en toda la partida. */
const orden = (s, solo) => s.players.map((p, seat) => ({ p, seat })).filter((r) => !solo || solo.includes(r.seat)).sort((a, b) => (b.seat === s.gana) - (a.seat === s.gana) || b.p.score - a.p.score || (s.duelo ? s.duelo.includes(b.seat) - s.duelo.includes(a.seat) : 0) || b.p.vida - a.p.vida || b.p.saco - a.p.saco || a.seat - b.seat);
export function places(s) { if (!s.over) return null; return orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.p.score })); }
