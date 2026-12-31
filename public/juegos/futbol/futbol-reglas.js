// Reglas de «Futbol pirata» (dueño 2026-12-31), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es HaxBall con la Copa Grand Line del corto «Dream Soccer King»: los Piratas de Luffy (rojo) contra los de Buggy (azul), con Koby en las dos porterías. De 1 contra 1 a 4 contra 4.
//   · Cancha chica con paredes: el balón rebota, nunca sale. Se camina y hay UN botón. Con el balón: un toque = pase; mantener y soltar = tirazo (cargando caminas más lento). Sin el balón = barrida: te
//     lanzas y, si alcanzas EL BALÓN, es tuyo y el otro se tropieza; si fallas, te quedas tirado un momento.
//   · El balón va pegado a tu pie, hacia donde ves: si le das la espalda a quien viene, tu cuerpo lo tapa. Un tirazo no se controla: le rebota al que se atraviese.
//   · Koby es el mismo en las dos porterías y no tiene nada de suerte: camina, se lanza y alcanza siempre igual. Mientras alguien carga un tirazo se va hacia donde está viendo: engañarlo y soltar al otro lado es gol. Si la atrapa se la da a uno de los suyos; si se la regresas tú, la despeja al centro.
//   · Dura `dura` segundos (el reloj se para en cada gol). Un tiro que ya va para la portería cuenta aunque se acabe. Empate = gol de oro; a los `CANSA` ms los dos Koby se van: siempre acaba.
//   · Si son impares la computadora completa, y también juega por quien no toca nada en un rato (`AUSENTE`), hasta que vuelva a moverse.
//
// Nadie manda su posición ni si tocó el balón: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = apretó · 2 = soltó, a: hacia dónde patea (grados) }. La sala lo forma en `cola` y espera `GRACIA`
// antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono, en pasitos de `PASO` ms.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "futbol", MIN = 2, MAX = 8;
export const RUMBOS = 32, DURAS = [60, 120, 180], DURA = 120;
/** Medidas: la persona, el balón, qué tan adelante del cuerpo lo trae, los postes, la curva de las esquinas y dónde se para Koby. */
export const CUERPO = 0.4, BALON = 0.25, PIE = 0.6, POSTE = 0.13, ESQUINA = 1.5, LINEA = 0.5;
/** El balón: pase y tirazo (por segundo), cuánto tarda en cargarse, cuánto se frena, desde qué velocidad ya no se controla y cuánto rebota en la pared y en la gente. */
export const PASE = 9.6, TIRO = 18.5, CARGA = 650, FRENA = 0.72, DURO = 11.6, REBOTA = 0.7, EN_CUERPO = 0.42;
/** A qué parte de su velocidad va quien trae el balón y quien está cargando el tiro. */
export const LLEVA = 0.88, CARGANDO = 0.55;
/** La barrida: cuánto dura, qué tan lejos llega, qué tan cerca del balón, cuánto se queda si falla y cada cuánto se puede. */
export const BARRE = 260, LARGO = 1.9, ALCANZA = 0.78, FALLA = 420, ENFRIA = 950;
/** A quien se lo quitan se tropieza, y un ratito a nadie se le puede quitar lo que acaba de ganar. */
export const TROPIEZA = 700, CUIDA = 420;
/** Koby: hasta dónde llega de lado y de frente, desde qué velocidad solo la despeja, cuánto la tiene en las manos. */
export const MANOS = 0.58, FRENTE_K = 0.55, FUERTE = 13.6, ATRAPA = 850;
/** La entrada: el estadio con el nombre · Helmeppo y Koby · los dos equipos · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2800, arbitro: 3600, equipos: 3000, muestra: 7400 }, INTRO = TOMAS.lugar + TOMAS.arbitro + TOMAS.equipos + TOMAS.muestra;
export const GOL = 3400, SAQUE = 1100, FIN = 4200, SIGUE = 2600, CANSA = 25_000, AUSENTE = 8000, QUIETOS = 45_000, AIRE = 1300;
/** Cada cuánto se cuenta (ms), cuánto espera la sala, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 25, GRACIA = 160, ATRAS = 420, LATIDO = 300, PIENSA = 150;
const BORRA = 1800;

/** vel = qué tan rápido se corre · por = Koby: [camina, se lanza, tarda en reaccionar (ms), qué tanto se va hacia donde ve quien está cargando] · boca = qué tan ancha es la portería. */
export const NIVEL = {
  1: { vel: 4.3, por: [1.2, 1.9, 290, 0.12], boca: 1.08 },
  2: { vel: 4.6, por: [1.6, 3, 220, 0.24], boca: 1 },
  3: { vel: 4.9, por: [2, 3.7, 185, 0.36], boca: 0.97 },
  4: { vel: 5.3, por: [2.4, 4.5, 155, 0.48], boca: 0.94 },
};
/** Media cancha de largo y de ancho, y media portería, según cuántos van por equipo. */
export const CANCHA = [null, [6.4, 4.2, 1.6], [7.8, 5, 1.75], [9, 5.7, 2.2], [9.8, 6.2, 2.5]];

const TAU = Math.PI * 2, DT = PASO / 1000, corta = (n) => Math.round(n * 1000) / 1000, sube = (t) => Math.ceil(t / PASO) * PASO, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Un número 0–1 que da lo mismo en la sala y en los teléfonos. */
const dado = (a, b) => { let t = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(b + 1, 0xc2b2ae35)) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Rumbo → hacia dónde. 0 = a la derecha (donde ataca el rojo), 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * TAU; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / TAU) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const grados = (x, z) => (Math.round((Math.atan2(z, x) / TAU) * 360) + 360) % 360;
export const lado = (e) => (e ? -1 : 1); // hacia dónde ataca cada equipo
export const lleva = (s, i) => s.bola.who === i;
export const tirado = (p, t) => Boolean(p.k && t < p.k.u);
export const barriendo = (p, t) => Boolean(p.l && t < p.l.u);
/** Koby ya se fue (gol de oro muy largo). */
export const sinKoby = (s, t) => Boolean(s.oro && t >= s.oro + CANSA);
export const quieta = (s, t) => t < s.arranca;

// ---------- Los equipos ----------
/** El equipo de cada lugar: 0 = rojo (Luffy), 1 = azul (Buggy). `lugares[i]` = su color en la mesa: 0, 2, 4, 6 = rojo · 1, 3, 5, 7 = azul (así conforme llegan quedan parejos). Si alguien no llegó y quedan disparejos, se pasa el último. */
export function reparte(n, lugares) {
  const c = Array.from({ length: n }, (_, i) => (Number.isInteger(lugares?.[i]) && lugares[i] >= 0 ? lugares[i] : i)), de = c.map((x) => x % 2), cuantos = (e) => de.filter((x) => x === e).length;
  for (const e of [0, 1]) while (cuantos(e) - cuantos(1 - e) > 1) { let u = -1; de.forEach((x, i) => { if (x === e && (u < 0 || c[i] > c[u])) u = i; }); de[u] = 1 - e; } return de;
}

const nuevo = (e, compu) => ({ in: true, out: null, e, ...(compu ? { compu: true } : {}), x: 0, z: 0, d: -1, f: e ? 16 : 0, b: 0, c: 0, g: 0, k: null, l: null, no: 0, cuida: 0, toca: 0, q: 0, gol: 0, asi: 0, quita: 0, propia: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, dura = DURAS.includes(options?.dura) ? options.dura : DURA, de = reparte(count, options?.lugares), k = Math.max(de.filter((e) => !e).length, de.filter((e) => e).length, 1), [L, W, G] = CANCHA[Math.min(4, k)];
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, dura, n: count, k, L, W, G: corta(G * NIVEL[level].boca), wait: 0, foto: 0, ya: now, toque: now, jugado: false, goles: [0, 0], gol: null, saca: 0, arranca: 0, reloj: 0, oro: 0, fin: 0, gana: -1, turno: [0, 0], cola: [], hechos: [], bola: null, por: null, sal: 0, rng: seed >>> 0, players: de.map((e) => nuevo(e)) };
  for (const e of [0, 1]) while (s.players.filter((p) => p.e === e).length < k) s.players.push(nuevo(e, true));
  s.sal = Math.floor(next(s) * 2 ** 31); forman(s, now, -1); return s;
}
const di = (s, h) => s.hechos.push(h);
/** Los de un equipo, en orden. */
export const equipo = (s, e) => s.players.flatMap((p, i) => (p.e === e ? [i] : []));
/** Todos a su lugar. `e` = a quién le metieron gol: saca del centro con el balón; −1 = nadie, el balón queda en medio y es de quien llegue. */
function forman(s, t, e) {
  s.bola = { x: 0, z: 0, vx: 0, vz: 0, who: -1, an: 0, m: (s.bola?.m ?? 0) + 1, de: -1, pase: -1, lib: 0, a: t, pot: 0, por: -1, pu: 0 }; s.por = [0, 1].map(() => ({ z: 0, va: 0, no: 0 }));
  for (const q of [0, 1]) {
    const l = equipo(s, q), g = s.turno[q] % l.length, orden = [...l.slice(g), ...l.slice(0, g)], u = lado(q), saque = e === q; s.turno[q] += 1;
    const sitio = [[saque ? 0.62 : e < 0 ? 2.7 : 3.1, 0], [s.L * 0.42, s.W * 0.52], [s.L * 0.42, -s.W * 0.52], [s.L * 0.68, 0]];
    orden.forEach((i, j) => Object.assign(s.players[i], { x: corta(-u * sitio[j][0]), z: corta(u * sitio[j][1]), f: q ? 16 : 0, k: null, l: null, c: 0, g: 0, no: 0, cuida: 0 }));
    if (saque) { const i = orden[0]; tomala(s, i, t); s.players[i].cuida = t + SAQUE + 900; s.bola.an = corta(u > 0 ? 0 : Math.PI); }
  }
  s.arranca = sube(t + (s.phase === "play" ? SAQUE : 0));
}

// ---------- Las paredes ----------
/** Lo deja adentro de la cancha (esquinas curvas). Regresa hacia dónde lo empujó la pared, o null. */
function pared(s, o, r) {
  const mx = s.L - r, mz = s.W - r, cx = s.L - ESQUINA, cz = s.W - ESQUINA, ax = Math.abs(o.x), az = Math.abs(o.z), sx = o.x < 0 ? -1 : 1, sz = o.z < 0 ? -1 : 1;
  if (ax > cx && az > cz) { const dx = ax - cx, dz = az - cz, l = Math.hypot(dx, dz), m = ESQUINA - r; if (l <= m || l < 0.001) return null; o.x = sx * (cx + (dx / l) * m); o.z = sz * (cz + (dz / l) * m); return { x: (-sx * dx) / l, z: (-sz * dz) / l }; }
  if (ax > mx) { o.x = sx * mx; if (az > mz) o.z = sz * mz; return { x: -sx, z: 0 }; } if (az > mz) { o.z = sz * mz; return { x: 0, z: -sz }; } return null;
}
/** Dónde trae el balón quien lo lleva. No se mete a la pared; por la boca de la portería sí pasa. */
function alPie(s, i) { const p = s.players[i], b = s.bola, o = { x: p.x + Math.cos(b.an) * PIE, z: p.z + Math.sin(b.an) * PIE }; if (Math.abs(o.z) > s.G - BALON || Math.abs(o.x) < s.L - BALON) pared(s, o, BALON); b.x = o.x; b.z = o.z; }
/** ¿Dónde se ve a esa hora? Entre pasito y pasito se adelanta derecho. */
export function donde(s, p, t) { const u = clamp((t - s.ya) / 1000, 0, DT); if (!u || quieta(s, t) || (p.vx === undefined)) return { x: p.x, z: p.z }; return { x: p.x + p.vx * u, z: p.z + p.vz * u }; }
export function bolaEn(s, t) { const b = s.bola, u = clamp((t - s.ya) / 1000, 0, DT); if (b.who >= 0) { const p = s.players[b.who], o = donde(s, p, t); return { x: b.x + o.x - p.x, z: b.z + o.z - p.z }; } return { x: b.x + b.vx * u, z: b.z + b.vz * u }; }

// ---------- El balón ----------
/** Ya es suyo. */
function tomala(s, i, t) {
  const b = s.bola, p = s.players[i], mismo = b.de >= 0 && b.de !== i && s.players[b.de].e === p.e; b.pase = mismo ? b.de : b.de === i ? b.pase : -1; b.an = corta(Math.atan2(b.z - p.z, b.x - p.x)); Object.assign(b, { who: i, de: i, vx: 0, vz: 0, pot: 0, por: -1, m: b.m + 1 }); if (p.b) p.c = t; else p.c = 0;
}
function patea(s, i, t, a, fuerza) {
  const b = s.bola, p = s.players[i], w = (a / 360) * TAU, v = PASE + (TIRO - PASE) * fuerza; Object.assign(b, { who: -1, vx: Math.cos(w) * v, vz: Math.sin(w) * v, lib: t + 260, a: t, pot: corta(fuerza), m: b.m + 1 }); p.c = 0; p.f = rumbo(Math.cos(w), Math.sin(w)); p.g = t; p.pa = t;
  di(s, { h: "patea", key: `p${b.m}`, i, t, x: corta(b.x), z: corta(b.z), n: corta(fuerza) });
}
/** Se lo quitó: el otro se tropieza hacia donde lo empujaron. */
function quita(s, i, j, t) {
  const p = s.players[i], v = s.players[j], dx = v.x - p.x, dz = v.z - p.z, l = Math.hypot(dx, dz) || 1, o = { x: v.x + (dx / l) * 0.75, z: v.z + (dz / l) * 0.75 }; pared(s, o, CUERPO); v.k = { x0: corta(v.x), z0: corta(v.z), x1: corta(o.x), z1: corta(o.z), a: t, u: t + TROPIEZA }; v.c = 0; v.l = null;
  tomala(s, i, t); s.bola.pase = -1; p.cuida = t + CUIDA; p.quita += 1; p.l = null; p.no = t + 120; di(s, { h: "quita", key: `q${s.bola.m}`, i, j, t, x: corta(s.bola.x), z: corta(s.bola.z) });
}
/** De quién es el gol: el último de ese equipo que la tocó; si nadie, fue autogol de `de`. */
function gol(s, t, e) {
  const b = s.bola, i = b.de, propia = i >= 0 && s.players[i].e !== e, asi = !propia && i >= 0 && b.pase >= 0 && s.players[b.pase].e === e && b.pase !== i ? b.pase : -1; s.goles[e] += 1; if (i >= 0) { if (propia) s.players[i].propia += 1; else s.players[i].gol += 1; } if (asi >= 0) s.players[asi].asi += 1;
  s.gol = { t, e, i, ...(propia ? { propia: 1 } : {}), asi, z: corta(b.z), m: s.goles[0] + s.goles[1] }; for (const p of s.players) { p.c = 0; p.l = null; } b.who = -1; di(s, { h: "gol", key: `gol${s.gol.m}`, i, e, t, x: corta(b.x), z: corta(b.z) });
  if (s.oro) { s.gana = e; s.fin = t; return; } s.saca = sube(t + GOL); s.reloj += s.saca - t + SAQUE;
}
/** El balón suelto, un pedacito de tiempo: paredes, postes y la raya. */
function rueda(s, t, dt) {
  const b = s.bola, r = BALON; b.x += b.vx * dt; b.z += b.vz * dt; const v = Math.hypot(b.vx, b.vz), boca = Math.abs(b.z) < s.G;
  if (boca && Math.abs(b.x) > s.L + r) return gol(s, t, b.x > 0 ? 0 : 1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // los postes
    const dx = b.x - sx * s.L, dz = b.z - sz * s.G, l = Math.hypot(dx, dz), m = POSTE + r; if (l >= m || l < 0.001) continue; const nx = dx / l, nz = dz / l, c = b.vx * nx + b.vz * nz; b.x = sx * s.L + nx * m; b.z = sz * s.G + nz * m; if (c < 0) { b.vx -= 1.75 * c * nx; b.vz -= 1.75 * c * nz; if (v > 5) di(s, { h: "palo", key: `o${b.m}.${Math.floor(t / 200)}`, i: b.de, t, x: corta(b.x), z: corta(b.z) }); } return;
  }
  if (boca && Math.abs(b.x) > s.L - r) return; const n = pared(s, b, r); if (!n) return; const c = b.vx * n.x + b.vz * n.z; if (c < 0) { b.vx -= (1 + REBOTA) * c * n.x; b.vz -= (1 + REBOTA) * c * n.z; if (c < -4) di(s, { h: "pared", key: `w${b.m}.${Math.floor(t / 150)}`, i: b.de, t, x: corta(b.x), z: corta(b.z) }); }
}
/** Choca con la gente: si no viene muy fuerte, es de quien la toque; si es un tirazo, le rebota. */
function topa(s, t) {
  const b = s.bola, v = Math.hypot(b.vx, b.vz); let who = -1, best = CUERPO + BALON + 0.12; s.players.forEach((p, i) => { if ((i === b.de && t < b.lib) || tirado(p, t) || t < p.no) return; const l = lejos(p, b) + (dado(s.sal + b.m, i) * 0.02); if (l < best) { best = l; who = i; } }); if (who < 0) return;
  const p = s.players[who]; if (v < DURO) { tomala(s, who, t); if (barriendo(p, t)) { p.l = null; p.cuida = t + CUIDA; } di(s, { h: "toma", key: `t${b.m}`, i: who, t, x: corta(b.x), z: corta(b.z) }); return; }
  const l = lejos(p, b) || 1, nx = (b.x - p.x) / l, nz = (b.z - p.z) / l, c = b.vx * nx + b.vz * nz; if (c >= 0) return; b.vx = (b.vx - 2 * c * nx) * EN_CUERPO; b.vz = (b.vz - 2 * c * nz) * EN_CUERPO; b.pase = -1; b.de = who; b.lib = t + 120; b.m += 1; b.pot = 0; di(s, { h: "tapa", key: `x${b.m}`, i: who, t, x: corta(b.x), z: corta(b.z) });
}

// ---------- Koby ----------
export const xKoby = (s, e) => -lado(e) * (s.L - LINEA);
/** El portero del equipo `e`, un paso. Todo es cuenta, nada de suerte. */
function portero(s, e, t) {
  const k = s.por[e], b = s.bola, [camina, vuela, tarda, cree] = NIVEL[s.level].por, x = xKoby(s, e), u = lado(e), viene = b.who < 0 && b.por < 0 && b.vx * -u > 5 && (b.x - x) * u > -0.2; if (sinKoby(s, t)) { if (b.por === e) saca(s, e, t); return; }
  let meta = clamp(b.z * 0.42, -s.G * 0.62, s.G * 0.62), v = camina; const c = b.who >= 0 && s.players[b.who].e !== e && s.players[b.who].c && t - s.players[b.who].c > 160 ? hacia(s.players[b.who].f) : null; if (c && c.x * -u > 0.25) { meta = clamp(b.z + (c.z / c.x) * (x - b.x), -s.G * cree, s.G * cree); v = camina * 1.4; }
  if (viene) { if (t < b.a + tarda) v = 0; else { meta = clamp(b.z + b.vz * ((x - b.x) / b.vx), -s.G + 0.1, s.G - 0.1); v = vuela; } }
  if (b.por === e) { v = 0; if (t >= b.pu) saca(s, e, t); else { b.x = x + u * 0.45; b.z = k.z; } return; }
  const d = clamp(meta - k.z, -v * DT, v * DT); k.z += d; k.va = corta(d / DT); if (b.por >= 0 || t < k.no) return;
  const dx = Math.abs(b.x - x), dz = Math.abs(b.z - k.z); if (dx > FRENTE_K || dz > MANOS) return; const f = Math.hypot(b.vx, b.vz), suya = b.de >= 0 && s.players[b.de].e === e, quien = b.who >= 0 ? b.who : b.de;
  if (b.who >= 0) s.players[b.who].c = 0; if (suya || (f > FUERTE && dz > 0.3)) { // la manda lejos
    const w = suya ? Math.atan2(-b.z * 0.3, u) : Math.atan2((b.z >= k.z ? 1 : -1) * 0.95, u * 0.55), q = suya ? 12.5 : 7; Object.assign(b, { who: -1, vx: Math.cos(w) * q, vz: Math.sin(w) * q, x: x + u * 0.62, de: -1, pase: -1, a: t, lib: 0, pot: 0, m: b.m + 1 }); k.no = t + 420; di(s, { h: "despeja", key: `d${b.m}`, i: quien, e, t, x: corta(b.x), z: corta(b.z) }); return;
  }
  Object.assign(b, { who: -1, vx: 0, vz: 0, por: e, pu: t + ATRAPA, de: -1, pase: -1, pot: 0, m: b.m + 1, x: x + u * 0.45, z: k.z }); di(s, { h: "ataja", key: `a${b.m}`, i: quien, e, t, x: corta(b.x), z: corta(b.z), n: corta(f) });
}
/** Qué tan lejos queda alguien de `gente` de la línea entre `b` y `o` (para saber si el pase pasa). */
const cruza = (gente, b, o) => Math.min(9, ...gente.map((r) => { const dx = o.x - b.x, dz = o.z - b.z, l = dx * dx + dz * dz || 1, q = clamp(((r.x - b.x) * dx + (r.z - b.z) * dz) / l, 0, 1); return Math.hypot(b.x + dx * q - r.x, b.z + dz * q - r.z); }));
/** Se la da al compañero que esté más solo; si todos están tapados, a donde no hay nadie. */
function saca(s, e, t) {
  const b = s.bola, u = lado(e), rivales = s.players.filter((p) => p.e !== e), solo = (o) => Math.min(...rivales.map((r) => lejos(r, o)));
  let o = null, best = 0.9; for (const i of equipo(s, e)) { const p = s.players[i], q = Math.min(solo(p), cruza(rivales, b, p) * 1.3) - lejos(p, b) * 0.05; if (!tirado(p, t) && q > best) { best = q; o = p; } } if (!o) for (const z of [-0.75, 0.75]) { const q = { x: u * -s.L * 0.25, z: z * s.W }, l = cruza(rivales, b, q); if (!o || l > best) { best = l; o = q; } }
  const dx = o.x - b.x, dz = o.z - b.z, l = Math.hypot(dx, dz) || 1, v = clamp(3.6 + l * 0.95, 6, 11.2); Object.assign(b, { por: -1, vx: (dx / l) * v, vz: (dz / l) * v, de: -1, a: t, lib: 0, m: b.m + 1 }); s.por[e].no = t + 600; di(s, { h: "saca", key: `s${b.m}`, i: -1, e, t, x: corta(b.x), z: corta(b.z) });
}

// ---------- Quien juega solo (el que completa, el ausente y las computadoras) ----------
/** `listo` 0–1 = qué tan bien juega · `azar` = de dónde saca la suerte. Solo ve lo que ve una persona. Regresa { d, g, a }. */
export function piensa(s, i, t, azar, listo = 0.5) {
  const p = s.players[i], b = s.bola, u = lado(p.e), arco = { x: u * s.L, z: 0 }, mates = equipo(s, p.e).filter((j) => j !== i), rivales = equipo(s, 1 - p.e).map((j) => s.players[j]), va = (x, z) => (Math.hypot(x - p.x, z - p.z) < 0.25 ? -1 : rumbo(x - p.x, z - p.z)); if (tirado(p, t) || barriendo(p, t)) return { d: p.d };
  const solo = (o) => Math.min(9, ...rivales.map((r) => lejos(r, o))), yerra = (1 - listo) * 22;
  if (b.who === i) {
    const falta = lejos(p, arco), koby = s.por[1 - p.e], esquina = (koby.z > 0.05 || (Math.abs(koby.z) <= 0.05 && azar() < 0.5) ? -1 : 1) * (s.G - 0.42), tira = (z) => (grados(arco.x - b.x, z - b.z) + Math.round((azar() - 0.5) * yerra) + 360) % 360, presion = solo(p);
    if (p.b) { const quiere = (falta < 3.4 ? 0.25 : 0.55 + listo * 0.35) * CARGA; return t - p.c >= quiere || presion < 0.95 ? { d: p.d, g: 2, a: tira(esquina) } : { d: va(p.x + u * 2, p.z + (esquina > 0 ? -1 : 1) * 0.8) }; }
    if (falta < 3.2 + listo * 2.2 + s.k * 0.35 && (listo < 0.7 || cruza(rivales, b, { x: arco.x, z: esquina }) > 0.55) && azar() < 0.35 + listo * 0.4) return { d: va(arco.x, esquina), g: 1 };
    const libre = mates.map((j) => ({ j, o: s.players[j] })).filter(({ o }) => !tirado(o, t) && (listo < 0.4 || cruza(rivales, b, o) > 0.35 + listo * 0.5)).map((q) => ({ ...q, v: solo(q.o) + (q.o.x - p.x) * u * 0.28 })).sort((a, c) => c.v - a.v)[0];
    if (libre && (presion < 1.7 ? libre.v > presion + 0.6 : listo > 0.5 && libre.v > presion + 1.6 && (libre.o.x - p.x) * u > 1) && azar() < 0.25 + listo * 0.4) return { d: p.d, g: 3, a: (grados(libre.o.x + (libre.o.d >= 0 ? hacia(libre.o.d).x : 0) * 0.8 - b.x, libre.o.z + (libre.o.d >= 0 ? hacia(libre.o.d).z : 0) * 0.8 - b.z) + Math.round((azar() - 0.5) * yerra * 0.7) + 360) % 360 };
    let dx = arco.x - p.x, dz = -p.z * 0.6; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; for (const r of rivales) { const ax = r.x - p.x, az = r.z - p.z, m = Math.hypot(ax, az); if (m < 2.6 && ax * u > -0.6) { const k = ((2.6 - m) / 2.6) * (0.8 + listo), w = az > 0.02 || (Math.abs(az) <= 0.02 && p.z > 0) ? -1 : 1; dz += w * k * 1.5; dx -= (ax / (m || 1)) * k * 0.5; } } if (Math.abs(p.z) > s.W - 1) dz -= Math.sign(p.z) * 0.8; return { d: rumbo(dx, dz) };
  }
  const dueno = b.who >= 0 ? s.players[b.who] : null, mio = (dueno && dueno.e === p.e) || b.por === p.e, frena = 0.35, o = { x: b.x + b.vx * frena, z: b.z + b.vz * frena }, cerca = [i, ...mates].filter((j) => !tirado(s.players[j], t)).sort((a, c) => lejos(s.players[a], o) - lejos(s.players[c], o) || a - c)[0];
  if (p.b) return { d: p.d, g: 2 };
  if (mio) { const k = mates.indexOf(b.who) >= 0 ? i % 2 : 0; return { d: va(clamp(b.x + u * (2.6 + (i % 3)), -s.L + 1.5, s.L - 1.6), (i % 2 ? 1 : -1) * s.W * (k ? 0.3 : 0.55)) }; }
  if (b.por >= 0) return { d: va(-u * s.L * 0.15 + (i % 2) * u, (i % 2 ? 1 : -1) * s.W * 0.4) };
  if (cerca !== i && mates.length) return { d: va((b.x + -u * s.L * 1.2) / 2.2, b.z * 0.55 + (i % 2 ? 1 : -1) * 0.7) };
  if (dueno) { // se pone del lado de su portería y mete el pie
    const l = lejos(p, b), h = hacia(rumbo(b.x - p.x, b.z - p.z)), atras = (dueno.x - p.x) * u > 0.4; if (l < 1.5 + listo * 0.35 && t >= p.g + ENFRIA && t > dueno.cuida && !atras && azar() < 0.14 + listo * 0.34) return { d: rumbo(h.x, h.z), g: 1 }; const m = dueno.d >= 0 ? hacia(dueno.d) : { x: 0, z: 0 }, q = Math.min(0.9, l * 0.35) * (0.3 + listo * 0.7); return { d: va(b.x + m.x * q - u * (atras ? 1.4 : 0.35), b.z + m.z * q) };
  }
  if (lejos(p, b) < 1.7 && Math.hypot(b.vx, b.vz) < DURO && solo(b) < 1.1 && t >= p.g + ENFRIA && azar() < listo * 0.4) return { d: rumbo(b.x - p.x, b.z - p.z), g: 1 }; return { d: va(o.x, o.z) };
}

// ---------- La cuenta ----------
/** Lo de una persona. g: 1 = apretó · 2 = soltó · 3 = un toque (las dos). */
function hace(s, i, t, d, g, a) {
  const p = s.players[i]; p.d = d; if (g === 1 || g === 3) p.b = 1;
  if (g === 1 || g === 3) { if (s.bola.who === i) p.c = t; else if (!s.gol && !quieta(s, t) && t >= p.g + ENFRIA && !tirado(p, t)) { if (d >= 0) p.f = d; const h = hacia(p.f); p.g = t; p.l = { a: t, u: t + BARRE, dx: corta(h.x), dz: corta(h.z) }; di(s, { h: "barre", key: `b${i}.${Math.round(t)}`, i, t, x: corta(p.x), z: corta(p.z) }); } }
  if (g === 2 || g === 3) { const va = p.b && p.c && s.bola.who === i && !s.gol; p.b = 0; if (va && !quieta(s, t)) patea(s, i, t, Number.isInteger(a) ? a : Math.round((p.f / RUMBOS) * 360) % 360, g === 3 ? 0 : clamp((t - p.c - 130) / (CARGA - 130), 0, 1)); p.c = 0; }
}
/** Un pasito de `PASO` ms. */
function pasa(s, t) {
  const P = s.players, b = s.bola, vel = NIVEL[s.level].vel;
  if (s.gol && t >= s.saca) { const e = 1 - s.gol.e; s.gol = null; forman(s, t, e); di(s, { h: "saque", key: `k${s.goles[0] + s.goles[1]}`, i: b.who, t }); }
  if (!quieta(s, t) && t % PIENSA < PASO) P.forEach((p, i) => { if (!p.compu && t - p.toca < AUSENTE) return; let k = 0; const r = piensa(s, i, t, () => dado(s.sal + i * 977 + k++, Math.floor(t / PIENSA) & 0xffff), 0.42); hace(s, i, t, r.d, r.g, r.a); });
  const parados = quieta(s, t); P.forEach((p) => { // caminar, barrerse, tropezarse
    p.vx = p.vz = 0; if (p.k) { if (t < p.k.u) { const u = Math.min(1, (t - p.k.a) / 240); p.x = p.k.x0 + (p.k.x1 - p.k.x0) * u; p.z = p.k.z0 + (p.k.z1 - p.k.z0) * u; return; } p.k = null; }
    if (p.l) { if (t < p.l.u) { const v = LARGO / (BARRE / 1000); p.vx = p.l.dx * v; p.vz = p.l.dz * v; } else if (t >= p.l.u + FALLA) p.l = null; } else if (p.d >= 0) { const h = hacia(p.d), i = P.indexOf(p), v = parados ? 0 : vel * (b.who === i ? (p.c ? CARGANDO : LLEVA) : 1); p.f = p.d; p.vx = h.x * v; p.vz = h.z * v; }
    p.x += p.vx * DT; p.z += p.vz * DT; pared(s, p, CUERPO);
  });
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const p = P[i], q = P[j], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz), m = CUERPO * 2; if (l >= m || tirado(p, t) || tirado(q, t)) continue; const nx = l > 0.001 ? dx / l : 1, nz = l > 0.001 ? dz / l : 0, w = (m - l) / 2; p.x -= nx * w; p.z -= nz * w; q.x += nx * w; q.z += nz * w; pared(s, p, CUERPO); pared(s, q, CUERPO); }
  if (s.gol) { b.x += b.vx * DT; b.z += b.vz * DT; const x = s.L + 0.95; if (Math.abs(b.x) > x) { b.x = Math.sign(b.x) * x; b.vx *= -0.15; } const z = s.G - BALON; if (Math.abs(b.z) > z) { b.z = Math.sign(b.z) * z; b.vz *= -0.3; } b.vx *= 0.9; b.vz *= 0.9; return; }
  if (parados) { if (b.who >= 0) alPie(s, b.who); return; }
  if (b.who >= 0) { // pegado al pie: da la vuelta alrededor de quien lo trae
    const p = P[b.who], q = (p.f / RUMBOS) * TAU; let d = (q - b.an) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; b.an += clamp(d, -15 * DT, 15 * DT); alPie(s, b.who); if (Math.abs(b.z) < s.G && Math.abs(b.x) > s.L + BALON * 0.4) return gol(s, t, b.x > 0 ? 0 : 1);
    if (t >= p.cuida) { let who = -1, best = ALCANZA; P.forEach((r, i) => { if (r.e === p.e || !barriendo(r, t)) return; const l = Math.hypot(r.x + r.l.dx * 0.3 - b.x, r.z + r.l.dz * 0.3 - b.z); if (l < best) { best = l; who = i; } }); if (who >= 0) quita(s, who, b.who, t); }
  } else if (b.por < 0) { const v = Math.hypot(b.vx, b.vz), n = Math.max(1, Math.ceil((v * DT) / 0.16)); for (let j = 0; j < n; j++) { rueda(s, t, DT / n); if (s.gol) return; topa(s, t); if (b.who >= 0) break; } const f = Math.exp(-FRENA * DT); b.vx *= f; b.vz *= f; if (Math.hypot(b.vx, b.vz) < 0.12) b.vx = b.vz = 0; }
  portero(s, 0, t); portero(s, 1, t); if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
  if (!s.oro && t >= s.reloj && !(b.who < 0 && b.por < 0 && Math.abs(b.vx) > 4 && t < s.reloj + AIRE)) { if (s.goles[0] !== s.goles[1]) { s.gana = s.goles[0] > s.goles[1] ? 0 : 1; s.fin = t; } else { s.oro = t + SAQUE; forman(s, t, -1); di(s, { h: "oro", key: "oro", i: -1, t }); } }
  if (t - s.toque > QUIETOS) { s.gana = s.goles[0] !== s.goles[1] ? (s.goles[0] > s.goles[1] ? 0 : 1) : dado(s.sal, 3) < 0.5 ? 0 : 1; s.fin = t; }
}
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && !s.fin) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO; if (paso > hasta) return; while (s.cola.length && s.cola[0].t <= paso) { const m = s.cola.shift(), p = s.players[m.i]; if (p && paso >= s.wait) { s.toque = p.toca = paso; s.jugado = true; hace(s, m.i, paso, m.d, m.g, m.a); } } s.ya = paso; if (paso >= s.wait) pasa(s, paso);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = seat < s.n ? s.players[seat] : null; if (!p || s.phase !== "play" || s.fin || now < s.wait - 400) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (s.fin || s.cola.length > 300) return false; const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now))));
  p.q = data.q; const g = [1, 2, 3].includes(data.g) ? data.g : 0; forma(s, { i: seat, q: data.q, t, d: data.d, ...(g ? { g } : {}), ...(g > 1 && Number.isInteger(data.a) && data.a >= 0 && data.a < 360 ? { a: data.a } : {}) }); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

/** La ayudita del pulgar: si apuntas casi a la portería, entra pegado al poste de ese lado; si casi a un compañero, se la da a él. Solo cambia lo que manda tu teléfono. */
export function afina(s, i, a, fuerte) {
  const p = s.players[i], b = s.bola, arco = lado(p.e) * s.L, dif = (g) => Math.abs(((g - a + 540) % 360) - 180), z = s.G - BALON - 0.13, [g0, g1] = [-z, z].map((q) => grados(arco - b.x, q - b.z)), abre = dif(g0) + dif(g1), boca = Math.abs(((g0 - g1 + 540) % 360) - 180);
  const mates = fuerte ? [] : equipo(s, p.e).filter((j) => j !== i).map((j) => { const q = s.players[j], l = lejos(q, b), h = q.d >= 0 ? hacia(q.d) : { x: 0, z: 0 }, k = Math.min(1.4, l * 0.12); return { g: grados(q.x + h.x * k - b.x, q.z + h.z * k - b.z), l }; }).map((q) => ({ ...q, d: dif(q.g) })).filter((q) => q.d < 20 && q.l > 0.9).sort((x, y) => x.d - y.d)[0];
  if (mates) return mates.g; if (Math.abs(arco - b.x) > 0.3 && abre > boca + 1) { const g = dif(g0) < dif(g1) ? g0 : g1; if (dif(g) < 17) return g; } return a;
}

// ---------- Las fases: intro → play → fin → over ----------
export function wakeAt(s) { if (s.over) return null; if (s.phase !== "play") return s.until; return s.fin || s.foto; }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.phase = "play"; s.at = s.ya = s.toque = now; s.wait = 0; s.foto = now + LATIDO; s.until = now + 3_600_000; s.cola = []; s.hechos = []; s.turno = [0, 0]; forman(s, now, -1); s.arranca = sube(now); s.reloj = sube(now) + s.dura * 1000; for (const p of s.players) p.toca = now; return; }
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (!s.fin) return; s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; for (const p of s.players) { p.d = -1; p.c = p.b = 0; p.k = p.l = null; } return; }
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todos siguen donde iban, con 3, 2, 1 (`wait`). El botón se suelta: no se queda cargando. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => {
    for (const p of s.players) { for (const q of ["c", "g", "no", "cuida", "toca", "pa"]) if (p[q]) p[q] += k; for (const o of [p.k, p.l]) if (o) { o.a += k; o.u += k; } } for (const q of ["a", "lib", "pu"]) if (s.bola[q]) s.bola[q] += k; for (const q of s.por) if (q.no) q.no += k; if (s.gol) s.gol.t += k; for (const h of s.hechos) h.t += k;
    for (const q of ["saca", "arranca", "reloj", "oro", "fin"]) if (s[q]) s[q] += k; s.at += k; s.until += k; s.ya += k; s.toque += k;
  };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); if (s.fin) return corre(d); s.cola = []; for (const p of s.players) { p.d = -1; p.b = p.c = 0; } corre(sube(d + SIGUE)); s.wait = s.ya; s.foto = s.wait + LATIDO; for (const p of s.players) p.toca = s.ya;
}
export const view = ({ rng, ...s }) => s;
/** Todos los del equipo que gana quedan en 1.º y los otros en 2.º. `score` = los goles de su equipo. */
export function places(s) { if (!s.over) return null; return s.players.slice(0, s.n).map((p, seat) => ({ seat, place: p.e === s.gana ? 1 : 2, score: s.goles[p.e] })).sort((a, b) => a.place - b.place || a.seat - b.seat); }
