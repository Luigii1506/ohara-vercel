// Reglas de «Guerra de nieve en Drum» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Snow Brawl (Mario Party 6 y Jamboree): uno contra los demás, por turnos. A quien le toca es Wapol y tiene soldados que también avientan; los otros van juntos.
//   · Caminas en TU mitad del campo y un solo botón: mantener = hacer la bola, soltar = aventarla. Sale hacia donde vas viendo, siempre hacia el otro lado del campo.
//   · Una bola te congela: en ese turno ya no juegas, y tu hielo tapa las bolas. Si le dan a Wapol se acaba el turno.
//   · Los soldados también se congelan (dueño 2027-01-01, como en el original): a los `vidas` golpes se quedan de hielo el resto del turno; antes de eso solo se caen un momento. 0 = nunca se congelan.
//   · Los que van contra Wapol pueden cargar a un compañero congelado y llevarlo de ESCUDO: va siempre adelante, tapa lo que viene de frente, caminas más
//     lento y con las manos ocupadas no avientas. A los `AGUANTA` bolazos se te resbala y no puedes volver a cargar en `RESBALA` ms: sin eso, el último se escondía todo el turno. Con el botón de la bola lo bajas y empiezas a hacer una, atrás de él.
//   · Dos bolas que chocan en el aire se deshacen. A los de tu lado no les haces nada.
//   · A todos les toca ser Wapol, `TURNO` = 30 s cada quien. Tus puntos son a cuántos congelaste TÚ de Wapol (lo de tus soldados también es tuyo). Darle a Wapol no da
//     puntos: le corta el turno. (Medido: con puntos por darle a Wapol, la suerte pesaba más.)
//   · Gana quien congele a más; si empatan, quien lo hizo más rápido (`ms`: a los cuántos segundos congeló al último; si fue Wapol dos veces, la suma).
//   · En Extremo hay ventisca: el viento va chueco y se lleva las bolas hacia un lado, distinto en cada turno.
//
// Nadie manda su posición ni a quién le dio: el teléfono manda { q: número, t: hora, d: rumbo 0–63 o −1, h: 1 | 0 = el botón, c?: 1 = cargar al congelado | 2 = bajarlo }. La sala lo forma en `cola` y espera `GRACIA`
// antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono. Los soldados no usan el azar escondido: lo que hacen sale de `suerte(partida y turno, soldado, vuelta)`, y avisan
// `AVISO` ms antes de aventar. Quién sigue de Wapol sí sale (`orden`): no cambia nada saberlo.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md). Sin sacrificio: es de uno contra los demás.
export const KEY = "nieve", MIN = 2, MAX = 4;
export const RUMBOS = 64, VEL = 4.1, CARGA = 0.72;
/** El campo: la mitad de lo ancho, dónde empieza y dónde acaba cada lado (Wapol en z negativa). En medio pasa el arroyo. */
export const ANCHO = 4.1, CERCA = 1.4, FONDO = 6.4;
/** Lo que mide una persona, una bola, y qué tan cerca pasan dos bolas para chocar. */
export const CUERPO = 0.46, BOLA = 0.27, CHOCA = 0.52, HIELO = 0.56;
/** Qué tan chueco se puede aventar (de lado completo = 54°) y qué tan cerca del rumbo tiene que ir alguien para que la bola se acomode sola. */
export const CHUECO = 0.6, AMAGO = 150;
/** Lo que se separan los de un mismo lado: más de lo que mide el gorro, para que no se tapen. */
const SEPARA = 1.06;
/** El compañero de escudo: qué tan adelante va, desde qué tan cerca se carga, qué tan rápido se camina con él y cuántos golpes puede aguantar un soldado (0 = no se congela). */
export const ESCUDO = 0.9, ALCANZA = 1.65, PESA = 0.62, AGUANTA = 3, RESBALA = 1500, VIDAS = [1, 2, 3, 0];
/** La entrada: la isla con el nombre · llega Wapol con sus soldados · la doctora Kureha · una jugada de muestra. El 3, 2, 1 va en el letrero de cada turno. */
export const TOMAS = { isla: 2700, wapol: 3300, kureha: 2300, muestra: 9400 }, INTRO = TOMAS.isla + TOMAS.wapol + TOMAS.kureha + TOMAS.muestra;
export const LETRERO = 3600, TURNO = 30_000, CIERRE = 3200, FIN = 2400, SIGUE = 2600;
/** Cada cuánto se cuenta (ms), cuánto espera la sala a que llegue lo de todos, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 50, GRACIA = 200, ATRAS = 420, LATIDO = 450;
/** Los soldados: qué tan rápido caminan, cuánto avisan antes de aventar y cuánto quedan tumbados. */
export const SOL_VEL = 2.6, AVISO = 620, GUARDIA = 2.6;
const BORRA = 1700;

/** v = qué tan rápido va la bola · hace = cuánto se tarda en hacerla · ayuda = grados que perdona · cada = lo que tarda un soldado entre bola y bola · tino = grados que falla un soldado · guia = qué tanto le adivina a dónde vas · cae = cuánto queda tumbado · viento. */
export const NIVEL = {
  1: { v: 5.4, hace: 620, ayuda: 5, cada: [2400, 3500], tino: 8, guia: 0.2, cae: 2400, viento: 0 },
  2: { v: 6.6, hace: 680, ayuda: 2.5, cada: [1700, 2600], tino: 6, guia: 0.35, cae: 1800, viento: 0 },
  3: { v: 8, hace: 680, ayuda: 1.5, cada: [1500, 2300], tino: 5, guia: 0.4, cae: 1600, viento: 0 },
  4: { v: 9.4, hace: 640, ayuda: 1.5, cada: [1400, 2100], tino: 5, guia: 0.4, cae: 1500, viento: 2.6 },
};
/** Cuántos soldados tiene Wapol según cuántos juegan. Medido con miles de turnos: así le atinan a Wapol más o menos la mitad de las veces. */
export const soldados = (count) => (count > 3 ? 4 : count - 1);

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** El azar de los soldados: sale igual en la sala y en todos los teléfonos. 0–1. */
export function suerte(a, b, c) { let t = (Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 11, 0x85ebca6b) ^ Math.imul(c + 101, 0xc2b2ae35)) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const corta = (n) => Math.round(n * 1000) / 1000, tope = (n, a, b) => Math.min(b, Math.max(a, n));
export const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Rumbo → hacia dónde. 0 = a la derecha, 16 = hacia z positiva (hacia la cámara de los que van contra Wapol). */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.juega && p.hielo === null;
/** −1 = el lado de Wapol, 1 = el de los demás. */
export const lado = (s, i) => (i === s.h ? -1 : 1);
/** ¿Ya tiene la bola hecha? 0–1. */
export const bola = (s, p, t) => (p.h ? tope((t - p.h) / NIVEL[s.level].hace, 0, 1) : 0);

/** ¿Dónde está a esa hora? La misma cuenta para personas y soldados (`v` = qué tan rápido va, `m` = de qué lado del campo). */
export function donde(p, t) {
  if (p.d < 0 || t <= p.t) return { x: p.x, z: p.z }; const m = (p.v * (t - p.t)) / 1000, h = p.a === undefined ? hacia(p.d) : { x: Math.cos(p.a), z: Math.sin(p.a) };
  return { x: tope(p.x + h.x * m, -ANCHO, ANCHO), z: p.m * tope((p.z + h.z * m) * p.m, cerca(p), FONDO) };
}
/** Hasta dónde se puede acercar al arroyo: con un escudo adelante, un poco menos. */
const cerca = (p) => (p.lleva >= 0 ? CERCA + ESCUDO : CERCA);
/** ¿Dónde está esa persona? Igual que `donde`, pero a quien llevan de escudo va adelante de quien lo carga. */
export function sitio(s, i, t) { const p = s.players[i]; if (!(p.por >= 0)) return donde(p, t); const q = s.players[p.por], o = donde(q, t); return { x: o.x, z: o.z - q.m * ESCUDO }; }
/** A quién puede cargar desde ahí: el compañero congelado más cercano que nadie traiga, o −1. Wapol no carga a nadie. */
export function alcanza(s, i, t) { const p = s.players[i]; if (!vivo(p) || p.m < 0 || p.lleva >= 0 || t < p.no) return -1; const o = donde(p, t); let j = -1, min = ALCANZA; s.players.forEach((q, k) => { if (k === i || !q.juega || q.hielo === null || q.m !== p.m || q.por >= 0) return; const l = lejos(o, q); if (l < min) { min = l; j = k; } }); return j; }
/** Lo deja ahí a esa hora, para que lo que cambie cuente desde ese momento. */
function clava(p, t) { if (t <= p.t) return; const o = donde(p, t); p.x = o.x; p.z = o.z; p.t = t; }
/** ¿Dónde va la bola a esa hora? `y` solo es para dibujarla. */
export const vuela = (s, b, t) => { const u = Math.max(0, t - b.t) / 1000; return { x: b.x + b.vx * u + (s.viento * u * u) / 2, z: b.z + b.vz * u, u }; };

/** Hacia dónde saldría su bola en este momento: { a: ángulo, j: a quién se le acomodó o −1 }. De lado se avienta chueco, nunca hacia atrás. */
export function apunta(s, i, t) {
  const p = s.players[i], n = NIVEL[s.level], o = donde(p, t), h = hacia(p.f), m = -p.m, off = Math.atan2(h.x, Math.abs(h.z)) * CHUECO; let a = off, j = -1, best = (n.ayuda * Math.PI) / 180;
  s.players.forEach((q, k) => { if (k === i || !vivo(q) || q.m === p.m) return; const x = guiado(s, o, q, t, 1), d = Math.abs(x - off); if (d < best) { best = d; a = x; j = k; } });
  return { a, m, j };
}
/** El ángulo para darle a alguien que sigue caminando igual (0 = derecho). `k` = qué tanto se le adivina. */
export function guiado(s, o, q, t, k = 1) {
  const v = NIVEL[s.level].v; let at = donde(q, t), u = 0; for (let n = 0; n < 3; n++) { u = lejos(at, o) / v; const w = donde(q, t + u * 1000 * k); at = w; }
  return Math.atan2(at.x - o.x - (s.viento * u * u) / 2, Math.abs(at.z - o.z));
}

const nuevo = () => ({ in: true, out: null, juega: true, score: 0, ms: 0, tumbo: 0, aguanta: 0, veces: 0, tiros: 0, tira: 0, hielo: null, lleva: -1, por: -1, esc: 0, no: 0, x: 0, z: 0, t: 0, d: -1, f: 48, v: VEL, m: 1, h: 0, w: 0, q: 0 });
/** Con dos o tres personas cada quien es Wapol dos veces: si no, se acaba en un minuto y gana la suerte. */
export const vueltas = (count) => (count < 4 ? 2 : 1);
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, vidas: VIDAS.includes(options?.vidas) ? options.vidas : 2, wait: 0, latido: 0, ya: now, orden: [], total: count * vueltas(count), turno: 0, h: -1, viento: 0, corta: null, ult: 0, vs: null, sol: [], bolas: [], cola: [], hechos: [], jugado: false, rng: seed >>> 0, players: Array.from({ length: count }, nuevo) }; s.sal = Math.floor(next(s) * 1e6) * 1024; // cada partida, otros movimientos de los soldados
  const l = s.players.map((_, i) => i); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  for (let v = 0; v < vueltas(count); v++) s.orden.push(...l); acomoda(s, 0, now); return s;
}
/** Cada quien en su lugar: Wapol atrás de sus soldados y los demás enfrente. `n` = qué turno (0 = antes de empezar, con el primero). */
function acomoda(s, n, t) {
  s.h = s.orden[Math.max(0, n - 1)]; s.bolas = []; s.viento = NIVEL[s.level].viento * (suerte(s.sal + n * 64, 7, 7) < 0.5 ? -1 : 1); const van = s.players.flatMap((_, i) => (i === s.h ? [] : [i]));
  s.players.forEach((p, i) => { const w = i === s.h, k = van.indexOf(i); Object.assign(p, { hielo: null, lleva: -1, por: -1, esc: 0, no: 0, x: w ? 0 : corta((k - (van.length - 1) / 2) * 2.5), z: w ? -5.1 : k === 1 && van.length === 3 ? 4.6 : 3.8, t, d: -1, f: w ? 16 : 48, v: VEL, m: w ? -1 : 1, h: 0, w: 0 }); });
  const c = soldados(s.players.length); s.sol = Array.from({ length: c }, (_, k) => ({ x: corta((k - (c - 1) / 2) * (7 / c)), z: k % 2 ? -3.6 : -2.5, t, d: -1, a: 1.5708, v: SOL_VEL, m: -1, n: 0, que: "va", u: t + 500 + k * 420, cae: 0, g: 0, hielo: null, w: 0, tx: 0, tz: 0 }));
}
const di = (s, h) => s.hechos.push(h);

// ---------- La cuenta ----------
/** Suelta el botón: si la bola ya está hecha, sale. */
function avienta(s, i, t, q) {
  const p = s.players[i], lista = bola(s, p, t) >= 1; p.h = 0; p.v = VEL; if (!lista) return; const o = donde(p, t), { a, m, j } = apunta(s, i, t); clava(p, t); p.t = Math.max(p.t, t + AMAGO); p.w = t; p.tiros += 1;
  lanza(s, `${i}.${q}`, i, o, a, m, t); if (j >= 0) p.f = rumbo(Math.sin(a), Math.cos(a) * m);
}
/** `i` = quién (−1, −2… = los soldados). */
function lanza(s, id, i, o, a, m, t) { const v = NIVEL[s.level].v; s.bolas.push({ id, i, m, x: corta(o.x + Math.sin(a) * 0.5), z: corta(o.z + Math.cos(a) * m * 0.5), vx: corta(Math.sin(a) * v), vz: corta(Math.cos(a) * m * v), t }); di(s, { h: "tira", key: `t${id}`, i, t, x: o.x, z: o.z }); }
/** Carga a un compañero congelado. */
function carga(s, i, j, t, q) { const p = s.players[i], e = s.players[j]; clava(p, t); p.h = 0; p.v = VEL * PESA; p.lleva = j; p.esc = 0; e.por = i; p.z = p.m * tope(p.z * p.m, cerca(p), FONDO); di(s, { h: "carga", key: `k${i}.${q}`, i, j, t, x: p.x, z: p.z }); }
/** Lo baja ahí mismo, adelante. */
function baja(s, i, t) { const p = s.players[i]; if (p.lleva < 0) return; clava(p, t); const j = p.lleva, o = sitio(s, j, t); Object.assign(s.players[j], { x: corta(o.x), z: corta(o.z), t, por: -1 }); p.lleva = -1; p.v = VEL; di(s, { h: "baja", key: `b${i}.${Math.round(t)}`, i, j, t, x: o.x, z: o.z }); }
/** A alguien le dieron. Cuenta para quien la aventó; lo de los soldados es de Wapol. */
function congela(s, i, b, t) {
  const p = s.players[i], de = b.i >= 0 ? b.i : s.h; baja(s, i, t); clava(p, t); p.d = -1; p.h = 0; p.hielo = t; p.veces += 1; const g = s.players[de]; if (de === s.h) { g.score += 1; s.ult = t - s.at; } else g.tumbo += 1;
  di(s, { h: "hielo", key: `h${s.turno}.${i}`, i, j: de, k: b.i, t, x: p.x, z: p.z, m: p.m });
}
/** Lo más cerca que pasaron dos cosas en este paso (van derecho las dos). */
function roce(a0, a1, b0, b1) { const x = a0.x - b0.x, z = a0.z - b0.z, dx = a1.x - b1.x - x, dz = a1.z - b1.z - z, l = dx * dx + dz * dz, k = l < 1e-9 ? 0 : tope(-(x * dx + z * dz) / l, 0, 1); return { d: Math.hypot(x + dx * k, z + dz * k), k }; }

/** Un soldado: camina a su siguiente lugar haciendo la bola, se planta, avisa y avienta. */
function manda(s, o, k, t) {
  if (o.hielo !== null) return;
  if (o.cae) { if (t < o.cae) return; o.cae = 0; o.que = "va"; o.u = t + 700; o.t = t; o.d = -1; }
  const n = NIVEL[s.level], c = s.sol.length, r = (q) => suerte(s.sal + s.turno * 64 + k, o.n, q);
  if (o.que === "va") {
    if (!o.tz) { // unos cuidan a su rey (se ponen delante de él) y otros andan sueltos
      const W = s.players[s.h], cuida = k % 2 === 0; o.tx = corta(tope(cuida ? donde(W, t).x + (r(1) - 0.5) * GUARDIA : (k - (c - 1) / 2) * (7.4 / c) + (r(1) - 0.5) * 3.4, -ANCHO + 0.3, ANCHO - 0.3)); o.tz = corta(-(cuida ? 1.7 + r(2) * 1.1 : 2 + r(2) * 2.4));
    }
    clava(o, t); const dx = o.tx - o.x, dz = o.tz - o.z, l = Math.hypot(dx, dz); if (l < 0.14) o.d = -1; else { o.d = 0; o.a = Math.atan2(dz, dx); }
    if (t >= o.u && (l < 0.6 || t >= o.u + 900)) { // se planta y avisa: desde aquí ya no cambia hacia dónde va a aventar
      clava(o, t); o.d = -1; const van = s.players.filter((p) => vivo(p) && p.m > 0); if (!van.length) return; const q = van[Math.floor(r(3) * van.length)];
      o.tiro = corta(tope(guiado(s, o, q, t + AVISO, n.guia) + ((r(4) + r(5) - 1) * n.tino * 2 * Math.PI) / 180, -0.95, 0.95)); o.que = "avisa"; o.u = t + AVISO; o.w = t;
    }
  } else if (o.que === "avisa" && t >= o.u) { lanza(s, `s${s.turno}.${k}.${o.n}`, -1 - k, o, o.tiro, 1, t); o.n += 1; o.que = "va"; o.tz = 0; o.u = t + n.cada[0] - AVISO + suerte(s.sal + s.turno * 64 + k, o.n, 6) * (n.cada[1] - n.cada[0]); }
}
/** Un paso: soldados, choques de bolas, a quién le dieron y que nadie se encime. */
function pasa(s, t) {
  const t0 = t - PASO, n = NIVEL[s.level]; s.sol.forEach((o, k) => manda(s, o, k, t));
  const va = s.bolas.map((b) => ({ b, a: vuela(s, b, Math.max(b.t, t0)), z: vuela(s, b, t), ya: false }));
  for (let i = 0; i < va.length; i++) for (let j = i + 1; j < va.length; j++) { const A = va[i], B = va[j]; if (A.ya || B.ya || A.b.m === B.b.m) continue; const r = roce(A.a, A.z, B.a, B.z); if (r.d > CHOCA) continue; A.ya = B.ya = true; const x = A.a.x + (A.z.x - A.a.x) * r.k, z = A.a.z + (A.z.z - A.a.z) * r.k; di(s, { h: "choca", key: `c${A.b.id}`, i: A.b.i, j: B.b.i, ids: [A.b.id, B.b.id], t: t0 + PASO * r.k, x: corta(x), z: corta(z) }); }
  for (const w of va) {
    if (w.ya) continue; let best = 2, que = null, salva = -1; const mira = (r, lim, f) => { if (r.d <= lim && r.k < best) { best = r.k; que = f; } };
    s.players.forEach((p, i) => { if (p.m !== w.b.m || !p.juega) return; if (p.hielo !== null) return mira(roce(w.a, w.z, sitio(s, i, t0), sitio(s, i, t)), HIELO + BOLA, () => { salva = p.por; if (salva < 0) return "tapa"; const q = s.players[salva]; q.esc += 1; if (q.esc < AGUANTA) return "escudo"; baja(s, salva, t); q.no = t + RESBALA; return "resbala"; }); mira(roce(w.a, w.z, donde(p, t0), donde(p, t)), CUERPO + BOLA, () => { congela(s, i, w.b, t); return "hielo"; }); });
    if (w.b.m < 0) s.sol.forEach((o) => {
      if (o.hielo !== null) return mira(roce(w.a, w.z, o, o), HIELO + BOLA, () => "tapa");
      if (!o.cae) mira(roce(w.a, w.z, donde(o, t0), donde(o, t)), CUERPO + BOLA, () => { clava(o, t); o.d = -1; o.que = "va"; o.tz = 0; o.n += 1; o.g += 1; if (w.b.i >= 0) s.players[w.b.i].tira += 1; if (s.vidas && o.g >= s.vidas) { o.hielo = t; return "helado"; } o.cae = t + n.cae; return "sol"; });
    });
    if (que) { w.ya = true; const k = que(); di(s, { h: "pum", key: `p${w.b.id}`, i: w.b.i, id: w.b.id, que: k, salva, t: t0 + PASO * best, x: corta(w.a.x + (w.z.x - w.a.x) * best), z: corta(w.a.z + (w.z.z - w.a.z) * best) }); }
    else if (Math.abs(w.z.x) > ANCHO + 1.6 || Math.abs(w.z.z) > FONDO + 1.5) w.ya = true;
  }
  if (va.some((w) => w.ya)) s.bolas = va.filter((w) => !w.ya).map((w) => w.b);
  aparta(s, t); if (s.hechos.length && s.hechos[0].t < t - BORRA) s.hechos = s.hechos.filter((h) => h.t >= t - BORRA);
  if (!vivo(s.players[s.h]) || !s.players.some((p, i) => i !== s.h && vivo(p))) s.corta = t;
}
/** Nadie se encima con los de su lado: las personas se separan, el hielo es sólido y los soldados le hacen lugar a Wapol. */
function aparta(s, t) {
  const g = s.players, W = g[s.h];
  for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const a = g[i], b = g[j]; if (a.m !== b.m || (!vivo(a) && !vivo(b)) || a.lleva === j || b.lleva === i) continue; const A = sitio(s, i, t), B = sitio(s, j, t), min = SEPARA, l = lejos(A, B); if (l >= min) continue; const x = l < 0.01 ? 1 : (B.x - A.x) / l, z = l < 0.01 ? 0 : (B.z - A.z) / l, sep = min - l, ka = !vivo(a) ? 0 : !vivo(b) ? sep : sep / 2; empuja(a, -x * ka, -z * ka, t); empuja(b, x * (sep - ka), z * (sep - ka), t); }
  const quita = (o, w, k) => { const q = donde(o, t), l = lejos(q, w); if (l >= SEPARA) return; const x = l < 0.01 ? 1 : (q.x - w.x) / l, z = l < 0.01 ? 0 : (q.z - w.z) / l, m = Math.min(0.2, (SEPARA - l) * k); empuja(o, x * m, z * m, t); };
  s.sol.forEach((o, i) => {
    if (o.hielo !== null) { if (W && vivo(W)) quita(W, o, 1); return; } // el hielo no se mueve: Wapol le da la vuelta
    if (W && vivo(W)) quita(o, donde(W, t), 1); for (let j = 0; j < s.sol.length; j++) if (j !== i) quita(o, donde(s.sol[j], t), s.sol[j].hielo !== null ? 1 : 0.5);
  });
}
function empuja(p, dx, dz, t) { if (!dx && !dz) return; clava(p, t); p.x = tope(p.x + dx, -ANCHO, ANCHO); p.z = p.m * tope((p.z + dz) * p.m, cerca(p), FONDO); }

/** Lo de una persona, a su hora. */
function hace(s, m) {
  const p = s.players[m.i]; if (!vivo(p)) return; if (m.c === 1) { const j = alcanza(s, m.i, m.t); if (j >= 0) carga(s, m.i, j, m.t, m.q); } else if (m.c === 2 || m.h) baja(s, m.i, m.t);
  if (m.h === 0 && p.h) { if (m.d >= 0) p.f = m.d; avienta(s, m.i, m.t, m.q); }
  if (m.d !== p.d || (m.h && !p.h)) { clava(p, m.t); p.d = m.d; } if (m.d >= 0) p.f = m.d; if (m.h && !p.h) { p.h = m.t; p.v = VEL * CARGA; }
}
/** Avanza el juego hasta esa hora con lo que mandó cada quien. Se detiene cuando se decide el turno. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.corta === null && s.ya < Math.min(hasta, s.until)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO, fin = Math.min(hasta, s.until), m = s.cola[0];
    if (m && m.t <= paso && m.t <= fin) { s.cola.shift(); s.ya = Math.max(s.ya, m.t === paso ? paso - 0.5 : m.t); if (m.t >= s.wait) hace(s, m); continue; } // a la misma hora, primero lo de la gente
    if (paso > fin) { s.ya = fin; break; } s.ya = paso; if (paso >= s.wait) pasa(s, paso);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }

/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || s.corta !== null || !vivo(p) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (s.corta !== null) return true; const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 200) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, h: data.h === 1 && data.c !== 1 ? 1 : 0, ...(data.c === 1 || data.c === 2 ? { c: data.c } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. Si con eso se acabó el turno, se manda todo. */
export const ligero = (s, seat, data) => { const m = s.corta === null && s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases ----------
export const wakeAt = (s) => (s.over ? null : s.phase !== "play" ? s.until : s.corta !== null ? s.corta + GRACIA : Math.min(s.latido, s.until + GRACIA));
const letrero = (s, now) => { s.turno += 1; s.ult = 0; acomoda(s, s.turno, now); s.phase = "turno"; s.at = now; s.until = now + LETRERO; s.corta = null; s.vs = null; s.cola = []; s.hechos = []; };
function empieza(s, now) { s.phase = "play"; s.at = s.ya = now; s.wait = 0; s.latido = now + LATIDO; s.until = now + TURNO; for (const p of s.players) p.t = now; s.sol.forEach((o, k) => { o.t = now; o.u = now + 900 + k * 520; }); }
/** Se acabó el turno: `fin` = por qué (le dieron a Wapol, los congeló a todos o se acabó el tiempo). */
function cierra(s, now) {
  const t = s.corta ?? s.until, W = s.players[s.h], van = s.players.filter((p, i) => i !== s.h), le = s.hechos.findLast((h) => h.h === "hielo" && h.i === s.h); W.aguanta += t - s.at; W.ms += s.ult;
  s.vs = { fin: W.hielo !== null ? "wapol" : van.every((p) => p.hielo !== null) ? "todos" : "tiempo", n: van.filter((p) => p.hielo !== null).length, j: le ? le.j : -1, t: t - s.at };
  s.players.forEach((p, i) => p.hielo === null && baja(s, i, t)); for (const p of s.players) { if (p.hielo === null) clava(p, t); p.d = -1; p.h = 0; } for (const o of s.sol) { clava(o, t); o.d = -1; } s.bolas = []; s.cola = []; s.phase = "cierre"; s.at = t; s.until = now + CIERRE;
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return letrero(s, now);
  if (s.phase === "turno") return empieza(s, now);
  if (s.phase === "play") { if (now >= s.latido) s.latido = now + LATIDO; cuenta(s, now - GRACIA); if (s.corta !== null ? now >= s.corta + GRACIA : now >= s.until + GRACIA) cierra(s, now); return; }
  if (s.phase === "cierre") { if (s.turno < s.total) return letrero(s, now); s.phase = "fin"; s.at = now; s.until = now + FIN; return; }
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; return; }
  cuenta(s, pausedAt); const ya = s.corta !== null, k = d + (ya ? 0 : SIGUE); s.cola = [];
  for (const p of s.players) { if (!ya && p.hielo === null) { clava(p, pausedAt); p.d = -1; if (p.h) { p.h = 0; p.v = VEL; } } for (const q of ["t", "h", "w", "no"]) if (p[q]) p[q] += k; if (p.hielo !== null) p.hielo += k; }
  for (const o of s.sol) { clava(o, Math.min(pausedAt, s.ya)); for (const q of ["t", "u", "cae", "w", "hielo"]) if (o[q]) o[q] += k; } for (const b of s.bolas) b.t += k; for (const h of s.hechos) h.t += k;
  s.at += k; s.until += k; if (ya) { s.corta += k; s.ya += k; s.latido = now + LATIDO; return; } s.ya = Math.max(s.ya + k, now + SIGUE); s.wait = now + SIGUE; s.latido = s.wait + LATIDO;
}

export const view = ({ rng, ...s }) => s;
/** Quién va antes: más puntos; si empatan, quien los hizo más rápido; sin puntos, quien aguantó más de Wapol; luego, quien le dio más veces a Wapol, a quien congelaron menos y quien le dio a más soldados. */
export const antes = (a, b) => b.score - a.score || (a.score ? a.ms - b.ms : 0) || b.aguanta - a.aguanta || b.tumbo - a.tumbo || a.veces - b.veces || b.tira - a.tira;
export function places(s) { return s.over ? s.players.map((p, seat) => ({ seat, p })).sort((a, b) => antes(a.p, b.p) || a.seat - b.seat).map(({ seat, p }, i) => ({ seat, place: i + 1, score: p.score })) : null; }
