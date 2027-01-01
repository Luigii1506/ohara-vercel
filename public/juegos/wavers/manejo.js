// Cómo se maneja una waver (dueño 2026-12-31: «lo más cerca de Mario Kart»). Solo la cuenta, sin dibujo. Medido de su video de Mario Kart Tour (mario.mp4, 0:24 a 2:50):
//   · acelera sola · un pulgar: a los lados das vuelta; si te quedas dando vuelta, brinca y derrapa sola (≈0.3 s)
//   · chispas azules: 1.3 s derrapando cerrado, 2.3 s derrapando abierto · al soltar, turbo (azul ≈0.6 s; los otros dos son los tiempos oficiales de Mario Kart 8 Deluxe)
//   · el hongo dura 2 s y con él el pasto no frena · volando ≈7 s en esa pista
// Del dedo de tres personas jugando (handcam.mp4, handcam2.mp4 y handcam3.mp4):
//   · Manual: al tocar brinca luego luego, y hacia donde deslizas derrapa. Ya empezado NO cambia de lado: para adentro se cierra, para afuera se abre hasta ir derecho. Para el otro lado: sueltas y vuelves a tocar
//   · mientras más lejos llega el dedo, más gira: hasta el fondo (28 % del ancho de la pantalla) da 1.5 rad/s · el giro tarda en subir ≈3 rad/s por segundo
//   · cerrar carga más rápido: dedo quieto ≈3.9 s por chispa, cerrando 1.2 a 1.9 s. Por eso mueven el dedo de un lado a otro: cargan y siguen derecho
//   · el botón de abajo (Girar) da vuelta normal; si te quedas, derrapa sola, igual que en Automático
// `c` = lo que hace quien maneja: { u: −1 a 1, toca: trae el dedo puesto, manual, derrapa: dedo puesto para derrapar (Manual), sola: está en «Girar», n: cuántas veces ha tocado, ayuda: 0 a 1, cuida: no deja salirse }.
import { gira, vuelo } from "./pista.js";
/** En el video va a 11.3 alturas de cámara por segundo: con nuestra waver son 31 m/s (Normal). */
export const NIVEL = { 1: 26, 2: 31, 3: 36, 4: 42 };
export const DT = 1 / 120;
/**
 * Medido a 60 cuadros por segundo de la carrera en Mario Circuit del video (12:43 a 13:17), con derrape manual. La cámara ve siempre hacia `a`:
 *   · primero brinca derecho 0.2 s y al caer empieza a girar; llega a su giro en ≈0.3 s. Derrape normal 0.5–0.65 rad/s, cerrado 0.9, lo más cerrado 1.27
 *   · mientras derrapa NO va hacia donde ve: resbala para afuera 23° (28° muy cerrado), y eso se abre junto con el giro (≈0.5 s): al empezar sigue derecho
 *   · al soltar, en 0.1 s agarra piso y sale hacia donde estaba viendo. Ese jalón es lo que se siente como Mario Kart
 */
export const VUELTA = 0.66, DERRAPE = { medio: 0.55, adentro: 0.95, afuera: 0.5, pot: 1.6 }, SUBE = { derrape: 3.4, normal: 6, baja: 9 }, ENTRA = { normal: 10, derrape: 7.5 }, PATINA = { de: 0.4, mas: 0.08, entra: 5.5, sale: 15 }, BRINCO = 0.2;
/** Cuánto gira derrapando con el dedo en `uk` (1 = para adentro de la curva). En Automático el dedo siempre va para adentro: poquito = abierto, todo = cerrado. Y al revés: qué dedo hace falta. */
export const dobla = (uk, manual) => (manual ? DERRAPE.medio + (uk > 0 ? DERRAPE.adentro * Math.pow(uk, DERRAPE.pot) : DERRAPE.afuera * uk) : 0.3 + 0.7 * Math.max(0, uk));
export const dedoPara = (om, manual) => Math.max(-1, Math.min(1, manual ? (om > DERRAPE.medio ? Math.pow((om - DERRAPE.medio) / DERRAPE.adentro, 1 / DERRAPE.pot) : (om - DERRAPE.medio) / DERRAPE.afuera) : (om - 0.3) / 0.7));
/** Automático: qué tan a fondo y cuánto hay que dar vuelta para que derrape sola (en una recta tarda más: ahí casi siempre solo te estás acomodando); y con qué tan poquito dedo se suelta. */
export const SOLA = { u: 0.5, t: 0.18, recto: 0.5, suelta: 0.06, tarda: 0.1 };
/** Manual: con qué tan poquito dedo escoge lado al caer del brinco. */
export const LADO = 0.12;
/** Cuenta el dedo, no el giro: abierto 3.9 s, a la mitad ≈1.8 s, cerrado 1.2 s. */
export const CARGA = { cerrado: 1 / 1.2, abierto: 1 / 3.9, niveles: [1, 2.5, 4] }, TURBO = [0, 0.62, 1.67, 2.63];
export const FUERZA = 1.2, DIAL = { t: 2, f: 1.28 }, CHORRO = 0.75, REBUFO = { carga: 0.9, t: 1 }, /** El truco (dueño 2027-01-01: «no entiendo cómo brincar»): tocar en la rampa o al ir despegando. `antes` y `tras` = segundos en que vale · `gira` = lo que dura la pirueta. Sin tocar, el brinco no da turbo. */
  TRUCO = { antes: 0.7, tras: 0.55, t: 1, f: 1.28, gira: 0.62 },
  /** La salida: tocar cuando sale el «¡Ya!». `perfecta` = a qué tanto de la hora exacta · `antes` y `tras` = lo que todavía vale · `t` y `medio` = cuánto dura el turbo. */
  SALIDA = { perfecta: 0.16, antes: 0.45, tras: 0.35, t: 1.2, medio: 0.6 };
export const PASTO = 0.5, SALVA = 0.74, CAIDA = 1.1, REGRESA = 1.6, CUERPO = 0.75;
/** Lo que hacen los golpes y los objetos (segundos). `gira` = trompo · `vuela` = te avienta para arriba · después de un golpe nada te pega por un rato. */
export const GOLPE = { gira: 1.05, vuela: 1.5 }, INMUNE = 2, CHICO = 0.72, MANTRA = { t: 7, f: 1.18 }, PIERRE = { t: 5, f: 1.75, alto: 1.5 };

export function nueva(P, { atras = 8, lat = 0, v = NIVEL[2] } = {}) {
  const i = P.N - Math.round(atras / P.paso), c = P.M(i);
  return { x: c.x - c.tz * lat, z: c.z + c.tx * lat, y: c.y, a: c.a, i: ((i % P.N) + P.N) % P.N, r: -1, j: 0, lat, v: 0, tope: v, vy: 0, aire: false, planea: false, giro: 0, om: 0, pat: 0, der: 0, flojo: 0, carga: 0, nivel: 0, gira: 0, turbo: 0, fuerza: 1, turboN: 0, hop: 0, truco: 0, pide: 0, vuela: 0, va: null, de: -1, junta: 0, gracia: 0,
    cae: 0, saca: 0, rebufo: 0, oro: 0, recorre: -atras, arma: 0, tocaba: false, nt: 0, t: 0, pasa: [], roza: 0, golpe: 0, gk: "", inm: 0, chico: 0, mantra: 0, pierre: 0 };
}
const avisa = (w, q, n) => w.pasa.push([q, n]);
/** Por dónde va: la pista o un atajo, y en qué metro de ese camino. */
export const camino = (w, P) => (w.r >= 0 ? P.ramales[w.r] : P), metro = (w) => (w.r >= 0 ? w.j : w.i);
export function turbo(w, t, f, n) { w.turbo = Math.max(w.turbo, t); w.fuerza = Math.max(w.turbo > t ? w.fuerza : 1, f); w.turboN = n; avisa(w, "turbo", n); }
/** Suelta el derrape: si ya había chispas, sale el turbo. */
function suelta(w) { if (!w.der) return; if (w.nivel) turbo(w, TURBO[w.nivel], FUERZA, w.nivel); w.der = 0; w.carga = 0; w.nivel = 0; w.gira = 0; }
// ---- El truco ----
/** Acaba de despegar. `truco`: 0 = no viene de un brinco · 1 = todavía lo puede hacer · 2 = ya lo hizo. */
function despega(w) { w.truco = 1; w.vuela = 0; if (w.pide > 0) pirueta(w); }
function pirueta(w) { w.pide = 0; w.truco = 2; w.gracia = TRUCO.gira; avisa(w, "truco"); if (w.planea) turbo(w, TRUCO.t, TRUCO.f, 10); }
/** En cuántos segundos despega: de una rampa o porque le llega una ola (Infinity = no hay nada cerca). */
export function porSaltar(w, P, hora) {
  if (w.aire || w.cae > 0 || w.saca > 0 || w.pierre > 0 || w.golpe > 0) return Infinity; const C = camino(w, P), n = metro(w), v = Math.max(8, w.v); let s = Infinity;
  for (const k of C.rampas) { const d = C.vuelta ? (((k.fin - n) % C.N) + C.N) % C.N : k.fin - n; if (d >= 0) s = Math.min(s, (d * C.paso) / v); }
  if (w.r < 0) for (const o of olas(P, hora)) { const d = (((o.fino - w.i) % P.N) + P.N) % P.N; if (d < 60) s = Math.min(s, (d * P.paso) / (v + o.v * P.paso)); } return s;
}
/** ¿Ahorita se puede pedir el truco? (para el letrero de «¡Toca!») */
export const puedeTruco = (w, P, hora) => w.pide <= 0 && (w.aire ? w.truco === 1 && w.vuela <= TRUCO.tras : porSaltar(w, P, hora) <= TRUCO.antes);
/** Tocó la pantalla. Regresa si ese toque era para el truco (y entonces no usa ningún objeto; picarle de más tampoco). */
export function pica(w, P, hora) {
  if (w.pide > 0 || (w.aire && w.truco === 2 && w.vuela <= TRUCO.tras)) return true; if (!puedeTruco(w, P, hora)) return false;
  if (w.aire) pirueta(w); else w.pide = TRUCO.antes + 0.4; return true;
}
/** La waver de alguien que aparece a medio vuelo (regresó, o la computadora la tomó): sigue por donde iba. */
export function sigueVolando(w, P) { const C = camino(w, P), n = metro(w); for (const k of C.rampas) { const d = C.vuelta ? (((n - k.fin) % C.N) + C.N) % C.N : n - k.fin; if (k.hueco && d >= 0 && d * C.paso <= k.hueco + 1) { Object.assign(w, { aire: true, planea: Boolean(k.planea), va: k, de: w.r, truco: 0 }); return true; } } return false; }
/** ¿Algo le puede pegar ahorita? */
export const entero = (w) => !(w.golpe > 0 || w.inm > 0 || w.mantra > 0 || w.pierre > 0 || w.cae > 0 || w.saca > 0);
/** Le pegaron. Regresa si valió. */
export function golpea(w, k = "gira") {
  if (!entero(w)) return false; w.golpe = GOLPE[k]; w.gk = k; w.der = 0; w.nivel = 0; w.carga = 0; w.arma = 0; w.turbo = 0; w.fuerza = 1; w.hop = 0; w.om = 0; w.pat = 0; w.rebufo = 0; w.oro = Math.max(0, w.oro - 3);
  if (w.planea) w.v *= 0.75; else { w.v *= 0.45; if (k === "vuela" && !w.aire) { w.aire = true; w.vy = 9; w.truco = 0; } } avisa(w, "golpe", k); return true;
}

/** Un pasito de `DT`. Lo que pasó queda en `w.pasa` ([qué, cuánto]) y la pantalla lo vacía. `c.hora` = segundos de carrera (para las olas, las bolas y los rayos). */
export function avanza(w, c, P, dt = DT) {
  w.t += dt; for (const q of ["inm", "chico", "mantra", "pide", "gracia", "junta"]) if (w[q] > 0) w[q] = Math.max(0, w[q] - dt);
  if (w.saca > 0) { w.saca -= dt; if (w.saca <= 0) { w.v = w.tope * 0.35; avisa(w, "vuelve"); } return; } // Pierre lo trae de regreso
  if (w.cae > 0) { w.cae -= dt; w.vy -= 22 * dt; w.y += w.vy * dt; w.x += Math.cos(w.a) * w.v * 0.5 * dt; w.z += Math.sin(w.a) * w.v * 0.5 * dt; { const m = camino(w, P).M(metro(w)), g = (Math.sign(w.lat) || 1) * 6 * dt; w.x -= m.tz * g; w.z += m.tx * g; } if (w.cae <= 0) regresa(w, P); return; }
  if (w.pierre > 0) return vuela(w, P, dt);
  const mal = w.golpe > 0, u = mal ? 0 : Math.max(-1, Math.min(1, c.u)), piso = !w.aire; w.giro += (u - w.giro) * Math.min(1, dt * 24); if (w.hop > 0) w.hop -= dt; if (w.aire) w.vuela += dt; if (mal && (w.golpe -= dt) <= 0) { w.golpe = 0; w.inm = INMUNE; w.v = Math.max(w.v, w.tope * 0.3); }
  let C = camino(w, P), aqui = C.M(metro(w)); const fuera = Math.abs(w.lat) > aqui.w + 0.3 && !(w.r >= 0 && aqui.junto), frena = aqui.zonas?.some((z) => w.lat > z.l0 && w.lat < z.l1) ?? false, enPasto = piso && (fuera || frena) && w.turbo <= 0 && w.mantra <= 0; w.frena = enPasto && frena;

  // ---- Derrapar ----
  const otra = c.derrapa && (!w.tocaba || (c.n ?? 0) !== w.nt); w.nt = c.n ?? 0; if (otra && w.der && c.manual) suelta(w); // soltar y volver a tocar, aunque haya sido en un parpadeo
  if (!w.der) {
    const puede = piso && !mal && w.v > w.tope * 0.55 * (w.chico > 0 ? CHICO : 1) && !enPasto; w.gira = puede && Math.abs(u) > SOLA.u && Math.sign(u) === Math.sign(w.giro) ? w.gira + dt : 0;
    // Manual: tocar = brinco (1 → 2); al caer, hacia donde esté el dedo. Si un golpe te quita el derrape, hay que volver a tocar.
    if (c.manual) { if (!c.derrapa) w.arma = 0; else if (otra) w.arma = 1; if (w.arma === 1 && puede) { w.arma = 2; w.hop = BRINCO; avisa(w, "brinca"); } }
    const sola = (!c.manual || c.sola) && w.gira > (C.M(metro(w) + Math.round(w.v * 0.8)).curva * u > 0.004 ? SOLA.t : SOLA.recto);
    if (puede && (sola || (w.arma === 2 && w.hop <= 0 && Math.abs(u) > LADO))) { w.der = Math.sign(u); w.arma = 0; if (sola) { w.hop = BRINCO; avisa(w, "brinca"); } w.carga = 0; w.nivel = 0; w.flojo = 0; avisa(w, "derrapa"); }
  } else {
    const uk = u * w.der; if (piso) w.carga += dt * (CARGA.abierto + (CARGA.cerrado - CARGA.abierto) * Math.max(0, uk));
    const n = Math.min(c.manual ? 3 : 2, CARGA.niveles.filter((q) => w.carga >= q).length); if (n > w.nivel) { w.nivel = n; avisa(w, "chispa", n); }
    w.flojo = uk < SOLA.suelta ? w.flojo + dt : 0; if (c.manual ? !c.derrapa && !c.sola : !c.toca || w.flojo > SOLA.tarda) suelta(w); else if (enPasto || w.v < w.tope * 0.4 * (w.chico > 0 ? CHICO : 1)) { w.nivel = 0; suelta(w); }
  }
  w.tocaba = Boolean(c.derrapa);
  // ---- Dar vuelta ----
  const uk = w.giro * w.der, lento = Math.min(1, w.v / (w.tope * 0.45)), quiere = w.hop > 0 && (w.der || w.arma) ? 0 : w.der ? w.der * dobla(uk, c.manual) : w.giro * VUELTA;
  const mio = quiere * (w.aire ? (w.planea ? 0.8 : 0.5) : 1) * Math.pow(w.tope / 31, 0.5), ay = c.ayuda && piso && !mal ? ayuda(w, u, C, dt) * c.ayuda : 0;
  const om = mio * ay > 0 ? Math.sign(mio) * Math.max(Math.abs(mio), Math.abs(ay)) : mio + ay; // la ayuda nunca se suma a lo que ya estás girando: si no, el giro se siente de golpe
  const falta = (om - w.om) * Math.min(1, dt * (w.der ? ENTRA.derrape : ENTRA.normal)), sube = dt * (Math.abs(om) < Math.abs(w.om) && om * w.om >= 0 ? SUBE.baja : w.der ? SUBE.derrape : SUBE.normal); w.om += Math.max(-sube, Math.min(sube, falta)); w.a += w.om * lento * dt;
  const res = w.der && w.hop <= 0 && !w.aire ? w.der * (PATINA.de + PATINA.mas * Math.max(0, Math.min(1, (Math.abs(w.om) - 0.7) / 0.4))) : 0; let abre = (res - w.pat) * Math.min(1, dt * (res ? PATINA.entra : PATINA.sale)); if (res && abre * w.der > 0) abre = w.der * Math.min(Math.abs(abre), Math.max(0, w.om * w.der) * dt); w.pat += abre; // se abre al paso que gira: al empezar sigue derecho, nunca se va para el lado contrario

  // ---- Velocidad ----
  const tope = w.tope * (1 + w.oro * 0.006) * (w.chico > 0 ? CHICO : 1) * (w.mantra > 0 ? MANTRA.f : 1) * (enPasto ? PASTO : 1) * (w.roza > 0 && !w.der ? SALVA : 1) * (w.der ? 1 : 1 - 0.07 * Math.abs(w.giro)) * (w.turbo > 0 ? w.fuerza : 1);
  if (mal) { if (!w.planea) w.v -= w.v * 1.5 * dt; } else if (w.v < tope) w.v = Math.min(tope, w.v + (w.turbo > 0 ? 50 : 5 + 20 * (1 - w.v / tope)) * dt); else w.v += (tope - w.v) * Math.min(1, dt * (enPasto ? 3.4 : 2.1));
  if (w.turbo > 0 && (w.turbo -= dt) <= 0) { w.turbo = 0; w.fuerza = 1; w.turboN = 0; }

  // ---- Avanzar ----
  const r = w.a - w.pat; w.x += Math.cos(r) * w.v * dt; w.z += Math.sin(r) * w.v * dt; const i0 = w.i, r0 = w.r, n0 = metro(w); ubica(w, P); let d = w.i - i0; if (d > P.N / 2) d -= P.N; if (d < -P.N / 2) d += P.N; w.recorre += d * P.paso;
  C = camino(w, P); orillas(w, C, dt, c.cuida); if (w.cae > 0) return; aqui = C.M(metro(w));
  for (const k of aqui.muros ?? []) { const dx = w.x - k.x, dz = w.z - k.z, l = Math.hypot(dx, dz), m = k.r + CUERPO * 0.75; if (l >= m || w.y > k.y + 3 || l < 1e-4) continue; w.x += (dx / l) * (m - l); w.z += (dz / l) * (m - l); w.lat = C.lat(w.x, w.z, metro(w)); const h = -(Math.cos(r) * dx + Math.sin(r) * dz) / l; if (h > 0.15) { if (h > 0.4) { w.v *= 1 - 0.55 * h; w.nivel = 0; suelta(w); } avisa(w, "choca", h); } const s = Math.sign(Math.cos(w.a) * dz - Math.sin(w.a) * dx) || 1; w.a += s * Math.max(0, h) * Math.min(1, dt * 14); }

  // ---- Arriba y abajo ----
  const n = metro(w), suelo = C.alto(w.x, w.z, n), q = C.M(n), dn = r0 === w.r ? (w.r < 0 ? d : n - n0) : 0, f = w.tope / 31;
  if (!w.aire) {
    const ramp = dn > 0 && C.rampas.find((k) => Math.abs(w.lat) < q.w + 0.4 && pasó(k.fin, n0, dn, C)); if (ramp) { w.aire = true; w.planea = Boolean(ramp.planea); if (ramp.hueco) { w.va = ramp; w.de = w.r; } else w.va = null; w.vy = ramp.planea ? ramp.v * f : 6.4; w.y = Math.max(w.y, ramp.y0); avisa(w, ramp.planea ? "planea" : "salta"); despega(w); }
    else if (q.piso) w.y = suelo; else { w.aire = true; w.vy = 0; w.planea = false; w.va = null; } // pasó a lo vacío sin rampa
  } else {
    if (w.va && w.de !== w.r) w.va = null; // se cambió de camino en el aire
    if (w.va) { let m = n + C.resto(w.x, w.z, n) - w.va.fin; if (C.vuelta && m < -C.N / 2) m += C.N; const e = vuelo(w.va, Math.max(0, m * C.paso)); w.vy = e.dy * w.v; w.y = m < 2 ? Math.max(w.y, e.y) : e.y; }
    else { w.vy -= (w.planea ? (w.vy > 0 ? 7 : 3.1) * f * f : 20) * dt; w.y += w.vy * dt; }
    if (w.y <= suelo && w.vy <= 0) { if (!q.piso) { if (w.y < suelo - 2) tira(w); } else { w.aire = false; w.y = suelo; w.vy = 0; w.planea = false; w.va = null; avisa(w, "cayo", w.truco); if (w.truco === 2 && !mal) turbo(w, TRUCO.t, TRUCO.f, 5); w.truco = 0; } }
  }
  if (!w.aire) for (const k of C.chorros) if (Math.abs(w.lat - k.lat) < 1.7 && dn > 0 && pasó(k.i, n0, dn, C)) turbo(w, CHORRO, FUERZA, 6);
  if (w.r < 0) peligros(w, P, c.hora ?? 0, d);
}
const pasó = (i, de, d, C) => { let r = i - de; if (C.vuelta) r = ((r % C.N) + C.N) % C.N; return r > 0 && r <= d; };
/** Al entrar o salir de un atajo hay un ratito en que la orilla te mete en vez de tirarte: ahí se juntan dos caminos y no se ve dónde acaba cada uno. */
const JUNTA = 0.7;
/** En qué metro va, y si acaba de entrar a un atajo o de salir de él. */
function ubica(w, P) {
  if (w.r < 0) {
    w.i = P.busca(w.x, w.z, w.i); w.lat = P.lat(w.x, w.z, w.i); const q = P.M(w.i);
    if (q.abre & (w.lat > 0 ? 2 : 1) && Math.abs(w.lat) > q.w - 0.2) { const C = P.ramales[q.ramal]; let j = 0, b = Infinity; for (let k = 0; k < C.N; k++) { const m = C.M(k), e = (m.x - w.x) ** 2 + (m.z - w.z) ** 2; if (e < b) { b = e; j = k; } } const l = C.lat(w.x, w.z, j); if (Math.abs(l) < C.M(j).w + 1.4 && Math.abs(C.M(j).y - w.y) < 2 + (w.aire ? 6 : 0)) { w.r = q.ramal; w.j = j; w.lat = l; w.i = C.enPista(j); w.junta = JUNTA; } }
    return;
  }
  const C = P.ramales[w.r]; w.j = C.busca(w.x, w.z, w.j); w.lat = C.lat(w.x, w.z, w.j); const fin = w.j >= C.N - 2, i = C.M(w.j).junto || fin ? P.busca(w.x, w.z, C.enPista(w.j), 40) : -1;
  if (i >= 0) { const l = P.lat(w.x, w.z, i); if (fin || (Math.abs(l) < P.M(i).w - 0.3 && Math.abs(P.M(i).y - w.y) < 2 + (w.aire ? 6 : 0))) { w.r = -1; w.i = i; w.lat = l; w.junta = JUNTA; return; } } w.i = C.enPista(w.j);
}
/** El silbato: Pierre lo carga y lo lleva por el centro, volando. Nada le pega. */
function vuela(w, P, dt) {
  w.pierre -= dt; w.r = -1; const q = P.M(w.i + Math.max(5, Math.round((w.v * 0.24) / P.paso))); w.a += gira(Math.atan2(q.z - w.z, q.x - w.x) - w.a) * Math.min(1, dt * 10); w.v += (w.tope * PIERRE.f - w.v) * Math.min(1, dt * 3); w.x += Math.cos(w.a) * w.v * dt; w.z += Math.sin(w.a) * w.v * dt; const i0 = w.i; w.i = P.busca(w.x, w.z, w.i); let d = w.i - i0; if (d > P.N / 2) d -= P.N; if (d < -P.N / 2) d += P.N; w.recorre += d * P.paso; w.lat = P.lat(w.x, w.z, w.i); const m = P.M(w.i); w.y += (P.alto(w.x, w.z, w.i) + PIERRE.alto - w.y) * Math.min(1, dt * 7); Object.assign(w, { der: 0, om: 0, pat: 0, giro: 0, aire: false, planea: false, vy: 0 });
  if (w.pierre <= 0) { if (!m.piso || !P.M(w.i + 6).piso) w.pierre = 0.05; else { w.pierre = 0; w.aire = true; w.vy = 0; w.inm = 1; turbo(w, 0.8, 1.22, 9); avisa(w, "baja"); } }
}
function tira(w) { w.cae = CAIDA; w.der = 0; w.nivel = 0; w.carga = 0; w.turbo = 0; w.fuerza = 1; w.om = 0; w.pat = 0; w.planea = false; w.truco = w.pide = w.gracia = 0; w.golpe = 0; w.vy = Math.min(w.vy, 1); avisa(w, "cae"); }
function regresa(w, P) { let i = w.i; w.r = -1; for (let k = 0; k < 160 && (!P.M(i).piso || !P.M(i - 3).piso); k++) i++; const c = P.M(i); let d = i - w.i; w.recorre += d * P.paso; w.i = ((i % P.N) + P.N) % P.N; w.x = c.x; w.z = c.z; w.y = c.y; w.a = c.a; w.v = 0; w.vy = 0; w.lat = 0; w.aire = false; w.giro = 0; w.om = 0; w.pat = 0; w.saca = REGRESA; w.inm = REGRESA + 1; w.oro = Math.max(0, w.oro - 3); avisa(w, "saca"); }
function orillas(w, C, dt, cuida) {
  const q = C.M(metro(w)), lado = Math.sign(w.lat), m = Math.abs(w.lat), W = q.w, barda = q.o === "b" ? W + 0.3 : q.o === "p" ? W + q.g : Infinity; if (w.r >= 0 && q.junto && lado === -(metro(w) < C.N / 2 ? C.s0 : C.s1)) return; // de ese lado está la pista
  if (w.junta > 0 && !w.aire && m > W - 0.4) { const de = Math.min(m - W + 0.4, 12 * dt); w.x -= -q.tz * lado * de; w.z -= q.tx * lado * de; w.lat -= lado * de; const h = Math.sin(gira(w.a - w.pat - q.a)) * lado; if (h > 0) w.a -= lado * h * Math.min(1, dt * 9); return; }
  // Con el volante inteligente no te caes: en la orilla hay una barda que no se ve (el del original hace lo mismo).
  if (cuida && (q.o === "n" || w.aire) && m > W - 0.2 && !(w.r < 0 && q.abre & (lado > 0 ? 2 : 1) && m < W + 0.3)) { const de = Math.min(m - W + 0.2, 9 * dt); w.x -= -q.tz * lado * de; w.z -= q.tx * lado * de; w.lat -= lado * de; const h = Math.sin(gira(w.a - w.pat - q.a)) * lado; if (h > 0) w.a -= lado * h * Math.min(1, dt * 7); w.roza = 0.25; if (m < W + 1.2) return; }
  if (q.o === "n" && !w.aire && m > W + 0.55) return tira(w);
  if (m + CUERPO * 0.6 <= barda) return; const de = m + CUERPO * 0.6 - barda; w.x -= -q.tz * lado * de; w.z -= q.tx * lado * de; w.lat = lado * (barda - CUERPO * 0.6);
  const rel = gira(w.a - w.pat - q.a), hacia = Math.sin(rel) * lado; if (hacia > 0) { if (hacia > 0.28) { w.v *= 1 - 0.55 * hacia; avisa(w, "choca", hacia); w.nivel = 0; suelta(w); } else w.v -= w.v * 0.5 * dt; w.a -= rel * Math.min(1, dt * (hacia > 0.28 ? 26 : 9)); w.om *= 0.9; }
}
/** Lo propio de cada pista: la ola que te hace brincar, la bola de Satori que truena y el rayo de Enel. */
function peligros(w, P, hora, d) {
  const cerca = (i, r) => { let e = i - w.i; if (e > P.N / 2) e -= P.N; if (e < -P.N / 2) e += P.N; return Math.abs(e) <= r; };
  if (!w.aire && P.olas.length) for (const o of olas(P, hora)) if (cerca(o.i, 1 + Math.abs(d)) && Math.abs(w.lat) < P.M(w.i).w + P.M(w.i).g) { w.aire = true; w.planea = false; w.vy = 6.6; w.y += 0.5; avisa(w, "ola"); despega(w); return; }
  if (!P.bolas.length && !P.rayos.length) return; if (!entero(w)) return;
  for (const b of P.bolas) if (cerca(b.i, 4)) { const q = bola(P, b, hora); if (Math.hypot(w.x - q.x, w.z - q.z) < b.r + 0.6 && Math.abs(w.y - q.y) < 2.6) { golpea(w, "gira"); avisa(w, "truena", b); return; } }
  for (const r of rayos(P, hora, w.i - 4, w.i + 4)) if (r.cae && Math.hypot(w.x - r.x, w.z - r.z) < RAYO.r + 0.35) return void golpea(w, "gira");
}
/** Dónde van las olas a esa hora: ruedan hacia ti. */
export function olas(P, hora) { return P.olas.flatMap((o) => Array.from({ length: o.n }, (_, k) => { const L = o.i1 - o.i0, u = (((k / o.n + (hora * o.v) / L) % 1) + 1) % 1; return { i: Math.round(o.i1 - u * L), u, fino: o.i1 - u * L, v: o.v }; })); }
/** La bola de Satori que cuelga y se mece de lado a lado. */
export const bola = (P, b, hora) => { const lat = b.lat + b.va * Math.sin(Math.PI * 2 * (hora / b.t + b.f)), q = P.en(b.i, lat); return { ...q, y: q.y + 1.2 + (1 - Math.cos((lat - b.lat) * 0.16)) * 3 }; };
/** Cada cuántos metros cae un rayo, cuánto avisa en el piso, cuánto quema y de qué tamaño. */
export const RAYO = { cada: 34, avisa: 1.3, quema: 0.22, r: 1.9 };
const azarDe = (a, b) => { let t = (Math.imul(a + 1, 374761393) + Math.imul(b + 7, 668265263)) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
/** Los rayos que se ven entre dos metros a esa hora: `k` de 0 a 1 = qué tan cerca está de caer · `cae` = ahorita quema. Salen iguales para todos. */
export function rayos(P, hora, de, a) {
  const l = []; for (const z of P.rayos) for (let c = Math.max(0, Math.floor((de - z.i0) / RAYO.cada)); z.i0 + c * RAYO.cada <= Math.min(a, z.i1); c++) { const T = z.cada * 1.6, t = hora + azarDe(c, 3) * T, n = Math.floor(t / T), e = t - n * T; if (e > RAYO.avisa + RAYO.quema + 0.3 || n < 1) continue; const i = z.i0 + Math.min(z.i1 - z.i0, c * RAYO.cada + Math.floor(azarDe(c, n * 2) * (RAYO.cada - 6))), q = P.en(i, (azarDe(c, n * 2 + 1) - 0.5) * 2 * (P.M(i).w - 1.6)); if (i < de || i > a) continue; l.push({ ...q, id: `${c}.${n}.${z.i0}`, k: Math.min(1, e / RAYO.avisa), cae: e >= RAYO.avisa && e < RAYO.avisa + RAYO.quema, tras: e - RAYO.avisa }); } return l;
}
/** La ayuda: endereza poquito con el camino y, si en medio segundo te vas a salir, te regresa. No maneja por ti: derrapar y tomar bien la curva sigue siendo tuyo. */
function ayuda(w, u, C, dt) {
  const n = metro(w), ve = C.M(n + Math.round(w.v * 0.32)), q = C.M(n), rel = gira(w.a - w.pat - ve.a), sale = w.lat + Math.sin(rel) * w.v * 0.55, lado = Math.sign(sale); let de = Math.abs(sale) - (q.w - (w.r >= 0 ? 1.1 : 1.9));
  if (w.r < 0 ? q.abre & (lado > 0 ? 2 : 1) : q.junto) { w.roza = Math.max(0, w.roza - dt); return 0; } // ahí se abre un atajo: que se pueda tomar
  w.roza = de > 0 && Math.sin(rel) * lado > -0.05 && de > 0.8 && Math.sign(u) !== -lado ? 0.25 : Math.max(0, (w.roza ?? 0) - dt); // si te tiene que salvar, pierdes velocidad: por eso conviene dar la vuelta uno mismo
  return (de > 0 && Math.sin(rel) * lado > -0.05 ? -lado * (w.der ? Math.min(0.85, Math.max(0, de - 1) * 0.35) : Math.min(1.15, de * 0.42)) : 0) - rel * 0.35 * (1 - Math.min(1, Math.abs(u) * 2.2));
}
/** Choques entre dos: un empujón a los lados; quien pesa igual se reparte. */
export function empuja(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), r = CUERPO * 2; if (d >= r || d < 1e-4 || Math.abs(a.y - b.y) > 1.4 || a.cae > 0 || b.cae > 0 || a.saca > 0 || b.saca > 0 || a.pierre > 0 || b.pierre > 0) return 0;
  const f = (r - d) / 2, nx = dx / d, nz = dz / d; a.x -= nx * f; a.z -= nz * f; b.x += nx * f; b.z += nz * f; const ca = Math.cos(a.a) * nx + Math.sin(a.a) * nz, cb = Math.cos(b.a) * nx + Math.sin(b.a) * nz, dv = a.v * ca - b.v * cb; if (dv > 0) { a.v = Math.max(0, a.v - dv * 0.25 * ca); b.v = Math.max(0, b.v + dv * 0.2 * cb); } return 1; // quien alcanza a otro lo empuja y pierde un poco; a quien le pegan por atrás, avanza
}
/** Ir pegado atrás de alguien: al rato, turbo. */
export function rebufo(w, otros, dt) {
  const c = Math.cos(w.a), s = Math.sin(w.a), hay = !w.aire && w.v > w.tope * 0.8 && w.turbo <= 0 && w.golpe <= 0 && otros.some((o) => { if (o === w || o.cae > 0 || o.saca > 0 || o.pierre > 0 || Math.abs(o.y - w.y) > 2) return false; const dx = o.x - w.x, dz = o.z - w.z, f = dx * c + dz * s; return f > 2 && f < 12 && Math.abs(dz * c - dx * s) < 1.3; });
  w.rebufo = hay ? w.rebufo + dt : Math.max(0, w.rebufo - dt * 2); if (w.rebufo > REBUFO.carga) { w.rebufo = 0; turbo(w, REBUFO.t, 1.22, 7); }
}
