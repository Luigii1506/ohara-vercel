// Reglas de «Las puertas de Enies Lobby» (dueño 2027-01-01), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es Door Dash de Fall Guys: siete filas de puertas iguales; unas se rompen y otras son pared. Quien se adelanta les enseña el camino a los demás. De 2 a 8.
//   · Puertas (`sec`, SECRETO: nunca sale en `view`): 0 = pared (te estampas y deja de verse como puerta) · 1 = se rompe y queda abierta · 2 = se rompe, pero atrás está BLUENO: le suelta un puñetazo a quien la abrió y ya queda abierta.
//     El primero que le pega a una paga; para los demás ya se ve qué es.
//   · Se corre y hay dos botones. BRINCAR: en el piso brincas y otra vez en el aire te avientas de CLAVADO (llegas antes, pero caes de panza).
//   · La maldad (`options.maldad`, prendida): AGARRAR a alguien lo sube a tu cabeza, y otra vez lo LANZAS hacia donde corres: contra una puerta sirve de ariete (si es pared queda estampado; si se rompe, le regalaste el paso), contra
//     la gente la tumba, y para atrás lo regresas. Un clavado contra alguien también lo tumba. Nada de esto da puntos. Cargado, picarle a Brincar te zafa.
//   · Entre la 3.ª y la 4.ª fila, los gigantes Oimo y Kashii pegan con su garrote: se ve la sombra antes. Nunca tapan los dos lados a la vez.
//   · Nadie queda fuera. Cuentan los primeros que lleguen (`cupo`: 3, y siempre alguien se queda fuera): 3, 2 y 1 puntos. Son `rondas` (1 a 5), cada una con otras puertas.
//   · Empate en primer lugar = corren solo ellos desde la 4.ª fila: nunca hay empate.
//   · Sacrificio: los dos que vuelan regresan en la ronda siguiente.
//
// El secreto y el internet: cuando alguien va a llegar a una puerta que nadie sabe qué es, la sala lo suelta un instante antes (`asoma` → `sabe[k] = { t, r }`: desde la hora `t`, esa puerta ya se sabe). Antes de esa hora la puerta detiene a quien la
// toque, igual en la sala y en todos los teléfonos: por eso nadie ve una puerta romperse y luego «desromperse».
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–63 o −1, g: 1 = brincar (o clavado), a: 1 = agarrar (o lanzar), v: a quién alcanzaba en su pantalla }. `cuenta` da lo MISMO en la sala y en cada teléfono.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
import * as M from "./puertas-mapa.js";
export const KEY = "puertas", MIN = 2, MAX = 8, REGRESAN = true, RUMBOS = 64;
/** Correr (m/s), qué tan rápido arranca y frena, el aire, rodando, la gravedad y el brinco. */
export const VEL = 6.2, ACEL = 62, FRENA = 55, AIRE = 21, RUEDA_F = 8, G = 27, BRINCO = 8.6;
/** Lo que perdona (ms): brincar poquito después de salirte de la orilla y apretar poquito antes de caer. */
export const COYOTE = 90, GUARDA = 130;
/** Cuánto te quedas tirado: te estampaste corriendo · te pegó Blueno o un garrote · te tumbaron · y cuánto parpadeas después. */
export const ESTAMPA = 620, TUMBA = 900, CAE = 560, INMUNE = 600;
/** El clavado: a cuánto sales, cuánto te quedas de panza y qué tan rápido se frena. */
export const CLAVA = 9.2, PANZA = 430, PANZA_F = 17;
/** Agarrar: hasta dónde alcanzas (y cuánto más perdona la sala), cuánto lo cargas, cada cuánto se puede y cuánto tiempo no lo pueden volver a agarrar. `PESA` = qué tan lento va quien carga; `ZAFA` = lo que le quita cada piquete; `YA` = lo menos que lo cargas. */
export const ALCANCE = 1.65, TOLERA = 0.8, CARGA = 2100, FALLA = 420, OTRA = 1500, SUELTO = 2200, PESA = 0.74, ZAFA = 210, YA = 260, CABEZA = 1.02;
/** Lanzarlo: a cuánto sale, hacia arriba, y cuánto se queda pegado a la pared. */
export const LANZA = 11.6, LANZA_Y = 4.3, PEGADO = 620;
/** De centro a centro, lo más juntos que caben dos personas. */
export const CUERPOS = 0.68;
export const PREMIO = [3, 2, 1], RONDAS = [1, 2, 3, 5], RONDAS_YA = 3;
/** La entrada: la isla con el nombre · Blueno y sus puertas · tres jugadas de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 3600, blueno: 4600, muestra: 9800 }, INTRO = TOMAS.lugar + TOMAS.blueno + TOMAS.muestra;
export const SALEN = 3000, DESCANSO = 5000, ULTIMA = 2600, FIN = 4200, SIGUE = 2600, NUNCA = 9e15, LIMITE = 100_000;
/** Cada cuánto se cuenta (ms), cuánto espera la sala, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 20, GRACIA = 300, ATRAS = 300, LATIDO = 450;
/** Con cuánto tiempo (s) antes de llegar se suelta qué es una puerta, y cuánto después (ms) se vale usarlo: lo que tarda en llegarles a todos. */
export const ASOMA = 0.8, AVISO = 190;
const BORRA = 1900, DT = PASO / 1000;

/** abren = cuántas se rompen en cada fila (2 = como la original) · blueno = atrás de cuántas está él · cada = cada cuánto pega un gigante, en s (0 = no pegan). */
export const NIVEL = {
  1: { abren: [6, 4, 3, 3, 3, 2, 2], blueno: 0, cada: 0 },
  2: { abren: [5, 3, 2, 2, 2, 2, 1], blueno: 1, cada: 3.6 },
  3: { abren: [4, 2, 2, 2, 1, 1, 1], blueno: 2, cada: 2.9 },
  4: { abren: [3, 2, 1, 1, 1, 1, 1], blueno: 3, cada: 2.3 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1000) / 1000, largo = (x, z) => Math.sqrt(x * x + z * z), entre = (x, a, b) => Math.max(a, Math.min(b, x));
/** Rumbo → hacia dónde. 0 = +x, 16 = +z (para atrás), 32 = −x, 48 = −z (adelante). Redondeada: igual en todos los navegadores. */
const TABLA = Array.from({ length: RUMBOS }, (_, d) => ({ x: Math.round(Math.cos((d / RUMBOS) * Math.PI * 2) * 1e6) / 1e6, z: Math.round(Math.sin((d / RUMBOS) * Math.PI * 2) * 1e6) / 1e6 }));
export const hacia = (d) => TABLA[((d % RUMBOS) + RUMBOS) % RUMBOS];
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
export const rodando = (p, t) => t < p.k;
/** Volando porque lo lanzaron, o pegado a una puerta. */
export const volando = (p) => p.vu >= 0;
/** Sin control: rodando, de panza, volando, pegado o arriba de alguien. */
export const caido = (p, t) => t < p.k || t < p.pa || p.vu >= 0 || t < p.pg || p.de >= 0;
/** ¿Corre en esta ronda? En el desempate, solo los empatados. */
export const juega = (s, i) => vivo(s.players[i]) && !s.players[i].ve;
/** Cada cuánto pega un gigante en esta ronda (s; 0 = no pegan) y los segundos de carrera a esa hora. */
export const cada = (s) => NIVEL[s.level].cada * (1 - 0.06 * Math.min(4, s.ronda - 1)), seg = (s, t) => (t - s.sale) / 1000;
export const avance = (z) => entre(-z, 0, M.TOTAL);

// ---------- Moverse ----------

/** Un pasito de una persona (sin puertas). Regresa "pisa" si acaba de caer. */
function anda(p, dt, t) {
  if (t < p.pg) return ""; // pegado a la puerta
  const rueda = t < p.k, vuela = p.vu >= 0, tumbado = caido(p, t), d = tumbado || p.d < 0 ? null : TABLA[p.d], vel = VEL * (p.ag >= 0 ? PESA : 1), a = (vuela ? 0 : tumbado ? (p.aire ? 1 : rueda ? RUEDA_F : PANZA_F) : p.aire ? (p.cl ? 5 : d ? AIRE : 7) : d ? ACEL : FRENA) * dt;
  { const qx = d ? d.x * vel : p.cl ? p.vx : 0, qz = d ? d.z * vel : p.cl ? p.vz : 0, ex = qx - p.vx, ez = qz - p.vz, l = largo(ex, ez); if (l <= a) { p.vx = qx; p.vz = qz; } else { p.vx += (ex * a) / l; p.vz += (ez * a) / l; } } if (d && !p.cl) p.f = p.d;
  const c = M.CUERPO; let z = p.z + p.vz * dt; if (z > M.FONDO - c) { z = M.FONDO - c; p.vz = 0; } if (z < M.FIN + c) { z = M.FIN + c; p.vz = 0; }
  if (p.z <= M.ESCALON && z > M.ESCALON - c && p.y < 2) { z = M.ESCALON - c; if (p.vz > 0) p.vz = 0; } // el escalón ya no se sube
  let x = p.x + p.vx * dt; const m = M.ancho(z) - c; if (x > m || x < -m) { x = entre(x, -m, m); p.vx *= tumbado ? -0.4 : 0; } p.x = x; p.z = z; const y = M.alto(z);
  if (!p.aire) { if (y >= p.y - 0.3) { p.y = y; p.co = t + COYOTE; } else { p.aire = 1; p.vy = 0; } }
  if (!tumbado && p.gu >= t && (!p.aire || p.co >= t)) { p.vy = BRINCO * (p.ag >= 0 ? 0.82 : 1); p.aire = 1; p.gu = 0; p.co = 0; p.alto = p.y; return "salta"; }
  if (!p.aire) return ""; p.vy -= G * dt; if (p.vy < -20) p.vy = -20; p.y += p.vy * dt; if (p.y > p.alto) p.alto = p.y;
  if (p.vy <= 0 && p.y <= y) { p.y = y; p.vy = 0; p.aire = 0; p.co = t + COYOTE; if (p.cl) { p.cl = 0; p.pa = t + PANZA; } if (p.vu >= 0) { p.vu = -1; p.k = t + CAE; p.inm = p.k + INMUNE; } return "pisa"; } return "";
}
/** Apretó Brincar: en el piso brinca; en el aire se avienta de clavado (si ya va a caer, se guarda para brincar al tocar el piso). */
function aprieta(p, t) {
  if (!p.aire || p.co >= t || p.cl || caido(p, t) || p.ag >= 0) return void (p.gu = t + GUARDA); if (p.vy < 0 && (p.y - M.alto(p.z)) / -p.vy < GUARDA / 1000) return void (p.gu = t + GUARDA);
  const h = TABLA[p.d >= 0 ? p.d : p.f]; if (p.d >= 0) p.f = p.d; p.vx = h.x * CLAVA; p.vz = h.z * CLAVA; p.vy = p.vy > 0 ? p.vy * 0.5 + 2.4 : 2.4; p.cl = 1; p.gu = 0; return "clava";
}
/** Dónde se ve a esa hora (entre pasitos). */
export function donde(s, i, t) { const p = s.players[i]; if (s.phase !== "play" || t <= s.ya || p.out !== null || !p.in) return p; if (p.de >= 0) { const q = donde(s, p.de, t); return { ...p, x: q.x, z: q.z, y: q.y + CABEZA }; } const o = { ...p }; anda(o, Math.min(t - s.ya, PASO) / 1000, t); return o; }

const nuevo = () => ({ in: true, out: null, vuelve: false, ve: false, score: 0, ult: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, aire: 0, d: -1, f: 48, k: 0, inm: 0, gu: 0, co: 0, alto: 0, fi: 0, av: 0, fin: "", lug: 0, gano: 0, q: 0, cl: 0, pa: 0, pg: 0, vu: -1, ag: -1, agT: 0, agR: 0, de: -1, su: 0, mal: 0, llegadas: 0, abrio: 0, topes: 0 }), LIMPIO = { vx: 0, vz: 0, vy: 0, aire: 0, d: -1, f: 48, k: 0, inm: 0, gu: 0, co: 0, alto: 0, cl: 0, pa: 0, pg: 0, vu: -1, ag: -1, agT: 0, agR: 0, de: -1, su: 0 };
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, rondas = RONDAS.includes(options?.rondas) ? options.rondas : RONDAS_YA;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, rondas, maldad: options?.maldad === true, ronda: 1, sale: now + INTRO, corte: 0, quieta: 0, duelo: null, gana: -1, movio: false, wait: 0, foto: 0, ya: now, cola: [], hechos: [], sabe: {}, rotas: {}, marcas: {}, sec: [], rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  siembra(s); pone(s); return s;
}
/** Qué es cada puerta en esta ronda. */
function siembra(s) {
  const L = NIVEL[s.level], sec = Array(M.PUERTAS).fill(0), filas = []; for (const f of M.FILAS) { const l = Array.from({ length: f.n }, (_, j) => f.base + j); for (let n = 0; n < L.abren[f.i]; n++) { const k = l.splice(Math.floor(next(s) * l.length), 1)[0]; sec[k] = 1; } filas.push(f.i); }
  for (let n = 0; n < L.blueno; n++) { const i = filas.splice(1 + Math.floor(next(s) * (filas.length - 1)), 1)[0], f = M.FILAS[i], l = Array.from({ length: f.n }, (_, j) => f.base + j).filter((k) => sec[k] === 1); sec[l[Math.floor(next(s) * l.length)]] = 2; } // nunca en la primera fila
  s.sec = sec; s.sabe = {}; s.rotas = {}; s.marcas = {};
}
/** Todos a la salida, parejos; en cada ronda, en otro orden. En el desempate salen después de los gigantes. */
function pone(s) {
  const l = s.players.flatMap((p, i) => (p.ve ? [] : [i])), n = l.length; l.forEach((i, k) => { const p = s.players[i], j = (k * 3 + s.ronda - 1) % n, orden = n % 3 ? j : (k + s.ronda - 1) % n, z = s.duelo ? M.SALE.duelo : M.SALE.z, x = n < 2 ? 0 : (orden / (n - 1) - 0.5) * Math.min(9.6, 1.5 * (n - 1)); Object.assign(p, LIMPIO, { x: corta(x), z, y: 0, fi: s.duelo ? 3 : 0, av: avance(z), fin: "", lug: 0, gano: 0, out: null }); });
  s.players.filter((p) => p.ve).forEach((p, k) => { const l = mirador(k); Object.assign(p, LIMPIO, { x: l.x, z: l.z, y: 0, fi: M.N, fin: "mira", lug: 0, gano: 0, out: s.ya }); });
}
const di = (s, h) => s.hechos.push(h), lugar = (p) => ({ x: corta(p.x), y: corta(p.y), z: corta(p.z) });

// ---------- Las puertas ----------
/** Ya se sabe qué es (a esa hora)? Regresa −1 si todavía no. */
const esQue = (s, k, t) => { const q = s.sabe[k]; return q && t >= q.t ? q.r : -1; };
/** Cómo se ve: 0 = puerta cerrada (nadie sabe) · 1 = abierta · 2 = pared. */
export const como = (s, k) => (s.rotas[k] ? 1 : s.marcas[k] ? 2 : 0);
/** Sale volando: `vx, vz` = para dónde. Suelta a quien traía. */
function pega(s, p, i, t, k, ms, vx, vz, vy, mas = {}) { if (p.ag >= 0) suelta(s, i, t); p.vx = corta(vx); p.vz = corta(vz); p.vy = vy; p.aire = 1; p.alto = p.y; p.k = t + ms; p.inm = p.k + INMUNE; p.gu = p.cl = p.pa = p.pg = 0; p.vu = -1; di(s, { h: "pega", key: `e${i}.${Math.round(t / 400)}`, i, t, k, ...lugar(p), ...mas }); }
/** Las paredes de las filas: la que tiene enfrente y la que dejó atrás. `fi` = cuántas filas ya pasó. */
function filas(s, p, i, t) {
  const c = M.CUERPO; for (const n of [p.fi - 1, p.fi]) {
    const f = M.FILAS[n]; if (!f) continue; const a = f.z + M.GRUESO + c, b = f.z - M.GRUESO - c; if (p.z >= a || p.z <= b) { if (p.z <= b && n === p.fi) p.fi = n + 1; else if (p.z >= a && n < p.fi) p.fi = n; continue; }
    const k = M.enfrente(f, p.x), dx = p.x - M.puertaX(k), lado = n === p.fi ? 1 : -1; // 1 = viene de enfrente
    if (s.rotas[k]) {
      const m = M.HOJA - c; if (dx <= m + 0.005 && dx >= -m - 0.005) { if (p.z < f.z && n === p.fi) p.fi = n + 1; else if (p.z > f.z && n < p.fi) p.fi = n; continue; }
      const hondo = lado > 0 ? a - p.z : p.z - b; if (hondo < 0.3) { p.z = lado > 0 ? a : b; const e = entre(Math.abs(dx) - m, 0, 0.075); if (p.vz * lado < 0) p.x -= dx < 0 ? -e : e; p.vz *= 0.5; } else { p.x = M.puertaX(k) + (dx < 0 ? -m : m); p.vx = 0; } // la esquina te acomoda solo
      continue;
    }
    if (lado < 0) { p.z = b; if (p.vz > 0) p.vz = 0; continue; } const fuerza = -p.vz; p.z = a; golpea(s, p, i, t, k, dx, fuerza);
  }
}
function golpea(s, p, i, t, k, dx, fuerza) {
  const r = esQue(s, k, t), quiere = p.vu >= 0 || p.cl || (!caido(p, t) && p.d >= 0 && TABLA[p.d].z < -0.35) || fuerza > 3;
  if (r < 0) { // nadie sabe todavía: la puerta lo detiene un instante
    if (p.vu >= 0) { p.vx = p.vy = 0; p.vz = -4; p.y = corta(Math.max(p.y, M.alto(p.z) + 0.2)); p.vy = G * DT; } else p.vz = Math.min(0, Math.max(p.vz, -1)); return;
  }
  if (!r) {
    const nueva = !s.marcas[k], duro = p.vu >= 0 || p.cl; if (!duro && !(nueva && quiere)) return void (p.vz = 0); const l = (s.marcas[k] ??= []), y = corta(Math.max(0, p.y - M.alto(p.z))); if (l.length < 3) l.push({ i, t, x: corta(entre(dx, -0.42, 0.42)), y: Math.min(y, 1.1), g: corta(p.vu >= 0 ? 0.5 : p.cl ? -0.35 : 0) });
    p.topes += 1; di(s, { h: "pared", key: `p${k}.${i}.${Math.round(t / 400)}`, i, t, k, n: nueva ? 1 : 0, ...(p.vu >= 0 ? { j: p.vu } : {}), ...lugar(p) }); if (p.ag >= 0) suelta(s, i, t);
    if (duro) { p.vx = p.vz = p.vy = 0; p.pg = t + PEGADO; p.k = p.pg + CAE; p.inm = p.k + INMUNE; p.vu = -1; p.cl = p.pa = p.gu = 0; p.aire = 1; p.alto = p.y; } else { p.vx *= 0.3; p.vz = 4.6; p.vy = 3.6; p.aire = 1; p.alto = p.y; p.k = t + ESTAMPA; p.inm = p.k + INMUNE; p.gu = 0; } return;
  }
  if (!quiere) return void (p.vz = 0); s.rotas[k] = t; p.abrio += 1; if (r === 2) di(s, { h: "blueno", key: `b${k}`, i, t, k, ...(p.vu >= 0 ? { j: p.vu } : {}), ...lugar(p) }); else di(s, { h: "rompe", key: `o${k}`, i, t, k, ...(p.vu >= 0 ? { j: p.vu } : {}), ...lugar(p) });
  if (r === 1) { if (p.vu < 0 && !p.cl) p.vz = -fuerza * 0.72; else p.vz = -fuerza; return; }
  const f = M.filaDe(k), x = M.puertaX(k); s.players.forEach((q, j) => { if (!juega(s, j) || q.de >= 0 || (j !== i && t < q.inm) || q.fi !== f.i || q.z > f.z + 2.2 || Math.abs(q.x - x) > 1) return; pega(s, q, j, t, "blueno", TUMBA, (q.x - x) * 2, 9.4, 5); });
}
/** Solo la sala (es la única con `sec`): a quien ya casi llega a una puerta que nadie sabe qué es, se la suelta. true = hay algo nuevo que decirles a todos. */
export function asoma(s, now) {
  if (!s.sec?.length || s.phase !== "play" || s.corte || now < s.wait) return false; let hubo = false; const sabe = (f, x) => { const k = M.enfrente(f, x); if (!s.sabe[k]) { s.sabe[k] = { t: Math.round(now + AVISO), r: s.sec[k] }; hubo = true; } };
  s.players.forEach((p, i) => {
    if (!juega(s, i) || p.de >= 0) return; const f = M.FILAS[p.fi], a = f ? f.z + M.GRUESO + M.CUERPO : 0; if (!f || p.z - a > 15) return;
    const o = { ...p }, l = s.cola.filter((m) => m.i === i); let t = s.ya, k = 0; // dónde va a estar, con lo que ya mandó y si sigue igual
    for (; t < now + ASOMA * 1000; t += PASO) { for (; k < l.length && l[k].t <= t; k++) { o.d = l[k].d; if (l[k].g) aprieta(o, t); } if (t < now + PASO && t >= now && o.ag >= 0) tiro(f, o, a, sabe); anda(o, DT, t + PASO); if (o.z <= a) return sabe(f, o.x); } if (o.z - a < 0.7 || p.z - a < 0.7) sabe(f, p.x);
  });
  if (hubo) s.foto = Math.min(s.foto, now); return hubo;
}
/** Si lo lanza ahorita, ¿a qué puerta le da? */
function tiro(f, p, a, sabe) { const h = TABLA[p.d >= 0 ? p.d : p.f], vz = h.z * LANZA + p.vz * 0.25, t = (p.z - a) / -vz; if (vz < -2 && t >= 0 && t < 0.75) sabe(f, p.x + (h.x * LANZA + p.vx * 0.25) * t); }

// ---------- Los garrotes ----------
function garrotes(s, t) {
  const c = cada(s); if (!c || s.duelo) return; const e = seg(s, t), antes = e - DT; M.GARROTE.forEach((o, j) => {
    const g = M.garrote(j, e, c); if (g.baja < 0) return; const pego = M.garrote(j, antes, c).n !== g.n; if (pego) di(s, { h: "garrote", key: `g${j}.${s.ronda}.${g.n}`, i: -1, t, k: j, x: o.s * 3, y: 0, z: o.z });
    s.players.forEach((p, i) => { if (!juega(s, i) || p.de >= 0 || p.y > 1.5 || !M.debajo(o, p.x, p.z, pego ? 0.1 : M.CUERPO * 0.6)) return; const dz = p.z - o.z; if (pego && t >= p.inm) return pega(s, p, i, t, "garrote", TUMBA + 150, (p.x - o.s * 3) * 0.5, dz < 0 ? -7.4 : 7.4, 10.5); const m = o.f + M.CUERPO * 0.6; p.z = o.z + (dz < 0 ? -m : m); if (p.vz * dz < 0) p.vz = 0; });
  });
}

// ---------- Entre ellos: cuerpos macizos, tacleadas y lanzar ----------
function cuerpos(s, t) {
  const l = s.players; for (let i = 0; i < l.length; i++) { const a = l[i]; if (!juega(s, i) || a.de >= 0) continue; for (let j = i + 1; j < l.length; j++) {
    const b = l[j]; if (!juega(s, j) || b.de >= 0 || a.vu === j || b.vu === i || a.fi !== b.fi) continue; const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y, l2 = dx * dx + dz * dz, bolo = a.vu >= 0 || b.vu >= 0, alto = bolo ? 1.3 : 0.95; if (l2 >= CUERPOS * CUERPOS || dy > alto || dy < -alto) continue; const r = Math.sqrt(l2), nx = r ? dx / r : 1, nz = r ? dz / r : 0, f = (CUERPOS - r) / 2, v = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    a.x -= nx * f; a.z -= nz * f; b.x += nx * f; b.z += nz * f; if (v >= 0) continue;
    if (s.maldad && v < -3.5) { let pego = false; for (const [p, q, m, n, g] of [[a, b, i, j, 1], [b, a, j, i, -1]]) { const bolo = p.vu >= 0; if ((!bolo && !(p.cl && p.aire)) || q.vu >= 0 || t < q.inm || t < q.k) continue; const malo = bolo ? p.vu : m; if (s.players[malo]) s.players[malo].mal += 1; pega(s, q, n, t, bolo ? "bolo" : "taclea", CAE + 140, p.vx * 0.55 + nx * g * 2, p.vz * 0.55 + nz * g * 2, 4, { j: malo }); p.vx *= 0.75; p.vz *= 0.75; pego = true; } if (pego) continue; }
    a.vx += nx * v * 0.5; a.vz += nz * v * 0.5; b.vx -= nx * v * 0.5; b.vz -= nz * v * 0.5;
  } }
}
/** ¿Alcanza a agarrarlo? */
const alcanza = (s, i, j, t, mas = 0) => { const p = s.players[i], q = s.players[j]; if (!q || i === j || !juega(s, j) || q.de >= 0 || q.vu >= 0 || t < q.su || t < q.pg || (rodando(q, t) && q.aire) || p.fi !== q.fi) return 0; const dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y, r = Math.sqrt(dx * dx + dz * dz); if (r > ALCANCE + mas || dy > 1.1 || dy < -1.1) return 0; const h = TABLA[p.d >= 0 ? p.d : p.f]; return r < 0.95 + mas || dx * h.x + dz * h.z > r * 0.2 ? 9 - r : 0; };
/** A quién agarraría ahorita (−1 = a nadie): el más cerca de los que tiene enfrente o pegado. */
export function apunta(s, i, t) { let j = -1, top = 0; if (!s.maldad || !juega(s, i)) return -1; s.players.forEach((_, n) => { const v = alcanza(s, i, n, t); if (v > top) { top = v; j = n; } }); return j; }
/** ¿Puede agarrar (o lanzar) ahorita? */
export const puede = (s, i, t) => { const p = s.players[i]; return s.maldad && juega(s, i) && !caido(p, t) && !p.cl && (p.ag >= 0 ? t >= p.agT - CARGA + YA : t >= p.agR); };
function agarra(s, i, t, v) {
  const p = s.players[i]; if (!puede(s, i, t)) return; if (p.ag >= 0) return lanza(s, i, t); const j = Number.isInteger(v) && alcanza(s, i, v, t, TOLERA) ? v : apunta(s, i, t); if (j < 0) { p.agR = t + FALLA; return di(s, { h: "falla", key: `f${i}.${Math.round(t / 200)}`, i, t, ...lugar(p) }); }
  const q = s.players[j]; if (q.ag >= 0) suelta(s, j, t); p.ag = j; p.agT = t + CARGA; Object.assign(q, { de: i, gu: 0, cl: 0, pa: 0, k: 0, vx: 0, vz: 0, vy: 0, aire: 0 }); di(s, { h: "agarra", key: `a${i}.${Math.round(t / 300)}`, i, j, t, ...lugar(q) });
}
/** Lo avienta hacia donde corre. */
function lanza(s, i, t) {
  const p = s.players[i], q = s.players[p.ag], h = TABLA[p.d >= 0 ? p.d : p.f]; p.ag = -1; p.agR = t + OTRA; if (!q) return; p.mal += 1; Object.assign(q, { de: -1, su: t + SUELTO, x: corta(p.x + h.x * 0.15), z: corta(p.z), y: corta(p.y + CABEZA), fi: p.fi, vx: corta(h.x * LANZA + p.vx * 0.25), vz: corta(h.z * LANZA + p.vz * 0.25), vy: LANZA_Y, aire: 1, vu: i, k: 0, pa: 0, cl: 0, gu: 0, alto: p.y + CABEZA, f: p.d >= 0 ? p.d : p.f });
  di(s, { h: "lanza", key: `l${i}.${Math.round(t / 300)}`, i, j: s.players.indexOf(q), t, ...lugar(q) });
}
/** Se le zafó (o lo tumbaron): cae junto a él. */
function suelta(s, i, t, zafo = false) {
  const p = s.players[i], q = s.players[p.ag]; p.ag = -1; p.agR = t + OTRA; if (!q) return; const lado = p.x > 0 ? -1 : 1; Object.assign(q, { de: -1, su: t + SUELTO, x: corta(p.x), z: corta(p.z), y: corta(p.y + CABEZA * 0.8), fi: p.fi, vx: lado * 2.6, vz: 0, vy: 3.2, aire: 1, alto: p.y + CABEZA, vu: -1 });
  if (zafo) { p.k = t + CAE; p.inm = p.k + INMUNE; p.vx *= 0.3; p.vz = 2.4; di(s, { h: "zafa", key: `z${i}.${Math.round(t / 300)}`, i, j: s.players.indexOf(q), t, ...lugar(q) }); } // se fue de sentón quien lo cargaba
}
function cargados(s, t) { s.players.forEach((p, i) => { if (p.ag < 0) return; const q = s.players[p.ag]; if (!vivo(p) || !vivo(q)) return suelta(s, i, t); if (rodando(p, t)) return suelta(s, i, t); if (t >= p.agT) return suelta(s, i, t, true); Object.assign(q, { x: p.x, z: p.z, y: corta(p.y + CABEZA), fi: p.fi, f: p.f, vx: p.vx, vz: p.vz }); }); }

// ---------- La cuenta ----------
/** Cuántos corren esta ronda · cuántos lugares cuentan: 3, y siempre alguien se queda fuera; en un desempate, uno. */
export const corren = (s) => s.players.filter((p) => !p.ve).length;
export const cupo = (s) => (s.duelo ? 1 : Math.max(1, Math.min(PREMIO.length, corren(s) - 1)));
export const llegaron = (s) => s.players.filter((p) => p.fin === "meta").length;
/** Los primeros en puntos. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
const da = (s, i, k, t) => { const p = s.players[i], n = s.duelo ? 1 : (PREMIO[k] ?? 0); p.lug = k + 1; p.gano = n; p.score += s.duelo ? 0 : n; if (n) p.ult = t; return n; };
/** Dónde festeja quien ya llegó. */
export const mirador = (k) => ({ x: corta((k % 2 ? -1 : 1) * (1.5 + (k >> 1) * 1.15)), z: M.META - 3.6 - (k >> 1) * 0.7 });
function llega(s, i, t) {
  const p = s.players[i], k = llegaron(s); if (p.ag >= 0) suelta(s, i, t); p.fin = "meta"; p.out = t; p.llegadas += 1; p.av = M.TOTAL; const n = k < cupo(s) ? da(s, i, k, t) : 0, l = mirador(k); di(s, { h: "llega", key: `m${s.ronda}.${i}`, i, t, n, k: k + 1, ...lugar(p) }); Object.assign(p, LIMPIO, { x: l.x, z: l.z, y: 0, fi: M.N, f: 48 }); s.foto = Math.min(s.foto, t);
}
/** Se acabó la ronda. Si se acabó el tiempo, los lugares que nadie llenó son de quienes iban más adelante. */
function cierra(s, t) {
  s.quieta = t; const faltan = s.players.flatMap((p, i) => (!p.ve && p.in && p.fin !== "meta" ? [i] : [])).sort((a, b) => s.players[b].av - s.players[a].av || a - b); let k = llegaron(s);
  if (s.movio) for (const i of faltan) { if (k < cupo(s)) da(s, i, k, t); k += 1; } s.players.forEach((p, i) => { if (p.ag >= 0) suelta(s, i, t); }); for (const p of s.players) { if (!p.ve && p.in && p.out === null) { p.fin = "corte"; p.y = corta(M.alto(p.z)); } p.out ??= t; p.d = -1; p.vx = p.vz = 0; }
  if (s.duelo) s.gana = s.players.findIndex((p) => p.gano); else if (s.ronda >= s.rondas) { const l = primeros(s); if (l.length === 1) s.gana = l[0]; } s.corte = t + (sigue(s) ? DESCANSO : ULTIMA); di(s, { h: "corta", key: `c${s.ronda}`, i: -1, t }); s.foto = Math.min(s.foto, t);
}
/** ¿Hay otra ronda? Si nadie se movió, ya no hay quien juegue. */
export const sigue = (s) => s.movio && s.gana < 0 && (s.ronda < s.rondas || primeros(s).length > 1);
function otra(s, t) {
  if (s.ronda >= s.rondas) { const l = primeros(s); s.duelo = l; s.players.forEach((p, i) => (p.ve = !l.includes(i))); }
  s.ronda += 1; s.corte = s.quieta = 0; s.movio = false; for (const p of s.players) { p.in = true; p.vuelve = false; } if (s.libre) s.libre = null; if (s.sec) siembra(s); else s.sabe = {}, (s.rotas = {}), (s.marcas = {}); pone(s); s.sale = t + SALEN; s.wait = s.sale; s.cola = []; di(s, { h: "ronda", key: `r${s.ronda}`, i: -1, t }); s.foto = Math.min(s.foto, t);
}
/** Un pasito de todos. */
function pasa(s, t) {
  if (s.corte) { if (t >= s.corte) { if (sigue(s)) otra(s, t); else s.until = t; } return; }
  cuerpos(s, t); for (const p of s.players) if (p.de < 0) { const m = M.ancho(p.z) - M.CUERPO; p.x = entre(p.x, -m, m); } garrotes(s, t); const llegan = []; s.players.forEach((p, i) => {
    if (!juega(s, i) || p.de >= 0) return; const que = anda(p, DT, t); if (que) di(s, { h: que, key: `${que}${i}.${Math.round(t / 120)}`, i, t, ...lugar(p), ...(que === "pisa" ? { n: corta(p.alto - p.y) } : {}) });
    filas(s, p, i, t); for (const k of ["x", "y", "z", "vx", "vz", "vy", "alto"]) p[k] = corta(p[k]); const a = avance(p.z); if (a > p.av) p.av = corta(a); if (p.z < M.META && p.y < 1.4) llegan.push([i, (M.META - p.z) / Math.max(0.5, -p.vz)]);
  });
  cargados(s, t); for (const [i] of llegan.sort((a, b) => b[1] - a[1])) { llega(s, i, t); if (llegaron(s) >= cupo(s)) return cierra(s, t); }
  if (t >= s.sale + (s.movio ? LIMITE : 30_000) || s.players.every((p) => !vivo(p) || p.ve)) cierra(s, t);
}
function hace(s, m, t) {
  const p = s.players[m.i]; if (!juega(s, m.i) || s.corte) return; if (m.d >= 0) s.movio = true; p.d = m.d;
  if (m.g) { if (p.de >= 0) s.players[p.de].agT -= ZAFA; else if (aprieta(p, t)) di(s, { h: "clava", key: `v${m.i}.${Math.round(t / 200)}`, i: m.i, t, ...lugar(p) }); } // cargado: picarle a Brincar te zafa antes
  if (m.a) agarra(s, m.i, t, m.v);
}
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya + PASO <= Math.min(hasta, s.until)) { const t = s.ya + PASO; while (s.cola.length && s.cola[0].t <= t) { const m = s.cola.shift(); if (t >= s.wait) hace(s, m, t); } s.ya = t; if (t >= s.wait) pasa(s, t); }
  if (s.hechos.length && s.hechos[0].t < s.ya - BORRA) s.hechos = s.hechos.filter((h) => h.t > s.ya - BORRA);
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !juega(s, seat) || s.corte || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (s.phase !== "play" || !juega(s, seat) || s.cola.length > 400) return false; const antes = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, antes, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now))));
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1 } : {}), ...(data.a === 1 && s.maldad ? { a: 1, ...(Number.isInteger(data.v) && data.v >= 0 && data.v < s.players.length ? { v: data.v } : {}) } : {}) }); asoma(s, now); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → play (con sus rondas) → fin → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.foto, s.until + GRACIA) : s.until; }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.phase = "play"; s.at = s.ya = s.sale = now; s.wait = 0; s.until = NUNCA; s.foto = now + LATIDO; s.cola = []; s.hechos = []; return; }
  if (s.phase === "play") { cuenta(s, now - GRACIA); asoma(s, now); s.foto = now + LATIDO; if (now < s.until + GRACIA) return; if (s.gana < 0) s.gana = orden(s)[0].seat; s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; return; }
  for (const p of s.players) { p.vuelve = false; p.in = true; } s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) for (const q of ["k", "inm", "gu", "co", "ult", "pa", "pg", "agT", "agR", "su"]) if (p[q]) p[q] += k; for (const h of s.hechos) h.t += k; for (const q of Object.values(s.sabe)) q.t += k; for (const q in s.rotas) s.rotas[q] += k; for (const l of Object.values(s.marcas)) for (const q of l) q.t += k; for (const q of ["corte", "quieta"]) if (s[q]) s[q] += k; for (const q of ["at", "ya", "sale", ...(s.until < NUNCA ? ["until"] : [])]) s[q] += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); if (s.phase !== "play") return; const k = d + SIGUE; s.cola = []; for (const p of s.players) { if (p.out === null) p.d = -1; p.gu = 0; } const antes = s.wait > s.ya ? s.wait - s.ya : 0; corre(k); s.wait = s.ya + antes; s.foto = s.wait + LATIDO;
}
/** Si después de un sacrificio queda uno solo, sigue corriendo: todavía tiene que llegar. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que hay atrás de cada puerta. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, sec, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Más puntos; con los mismos (del 2.º para abajo), quien llegó más veces y quien juntó sus puntos primero. */
const orden = (s) => s.players.map((p, seat) => ({ p, seat })).sort((a, b) => (b.seat === s.gana) - (a.seat === s.gana) || b.p.score - a.p.score || b.p.llegadas - a.p.llegadas || a.p.ult - b.p.ult || a.seat - b.seat);
/** Quién va adelante ahorita en la carrera: para la cámara del stream y los lugares de la pantalla. */
export const carrera = (s) => s.players.flatMap((p, i) => (p.ve || !p.in ? [] : [i])).sort((a, b) => { const x = s.players[a], y = s.players[b]; return (y.fin === "meta") - (x.fin === "meta") || (x.fin === "meta" ? x.lug - y.lug : 0) || x.z - y.z || a - b; });
export function places(s) { if (!s.over) return null; return orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.p.score })); }
