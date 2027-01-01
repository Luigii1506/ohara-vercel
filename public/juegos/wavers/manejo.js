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
import { gira } from "./pista.js";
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
export const FUERZA = 1.2, DIAL = { t: 2, f: 1.28 }, CHORRO = 0.75, REBUFO = { carga: 0.9, t: 1 }, TRUCO = 0.8, SALIDA = { t: 1, antes: 0.55, ahoga: 0.8 };
export const PASTO = 0.5, SALVA = 0.74, CAIDA = 1.1, REGRESA = 1.6, CUERPO = 0.75;

export function nueva(P, { atras = 8, lat = 0, v = NIVEL[2] } = {}) {
  const i = P.N - Math.round(atras / P.paso), c = P.M(i);
  return { x: c.x - c.tz * lat, z: c.z + c.tx * lat, y: c.y, a: c.a, i: ((i % P.N) + P.N) % P.N, lat, v: 0, tope: v, vy: 0, aire: false, planea: false, giro: 0, om: 0, pat: 0, der: 0, flojo: 0, carga: 0, nivel: 0, gira: 0, turbo: 0, fuerza: 1, turboN: 0, hop: 0, truco: false,
    cae: 0, saca: 0, ahoga: 0, rebufo: 0, oro: 0, recorre: -atras, arma: 0, tocaba: false, nt: 0, dial: 0, ruleta: 0, t: 0, pasa: [], solto: true };
}
const avisa = (w, q, n) => w.pasa.push([q, n]);
export function turbo(w, t, f, n) { w.turbo = Math.max(w.turbo, t); w.fuerza = Math.max(w.turbo > t ? w.fuerza : 1, f); w.turboN = n; avisa(w, "turbo", n); }
/** Suelta el derrape: si ya había chispas, sale el turbo. */
function suelta(w) { if (!w.der) return; if (w.nivel) turbo(w, TURBO[w.nivel], FUERZA, w.nivel); w.der = 0; w.carga = 0; w.nivel = 0; w.gira = 0; }
export function usa(w) { if (!w.dial || w.cae || w.saca) return false; w.dial--; turbo(w, DIAL.t, DIAL.f, 4); return true; }

/** Un pasito de `DT`. Lo que pasó queda en `w.pasa` ([qué, cuánto]) y la pantalla lo vacía. */
export function avanza(w, c, P, dt = DT) {
  w.t += dt;
  if (w.saca > 0) { w.saca -= dt; if (w.saca <= 0) { w.v = w.tope * 0.35; avisa(w, "vuelve"); } return; } // Pierre lo trae de regreso
  if (w.cae > 0) { w.cae -= dt; w.vy -= 22 * dt; w.y += w.vy * dt; w.x += Math.cos(w.a) * w.v * 0.5 * dt; w.z += Math.sin(w.a) * w.v * 0.5 * dt; { const m = P.M(w.i), g = (Math.sign(w.lat) || 1) * 6 * dt; w.x -= m.tz * g; w.z += m.tx * g; } if (w.cae <= 0) regresa(w, P); return; }
  const u = Math.max(-1, Math.min(1, c.u)), piso = !w.aire; w.giro += (u - w.giro) * Math.min(1, dt * 24); if (w.hop > 0) w.hop -= dt; if (w.ahoga > 0) w.ahoga -= dt;
  const aqui = P.M(w.i), fuera = Math.abs(w.lat) > P.ancho + 0.3, enPasto = piso && fuera && w.turbo <= 0;

  // ---- Derrapar ----
  const otra = c.derrapa && (!w.tocaba || (c.n ?? 0) !== w.nt); w.nt = c.n ?? 0; if (otra && w.der && c.manual) suelta(w); // soltar y volver a tocar, aunque haya sido en un parpadeo
  if (!w.der) {
    const puede = piso && w.v > w.tope * 0.55 && !enPasto; w.gira = puede && Math.abs(u) > SOLA.u && Math.sign(u) === Math.sign(w.giro) ? w.gira + dt : 0;
    // Manual: tocar = brinco (1 → 2); al caer, hacia donde esté el dedo. Si un golpe te quita el derrape, hay que volver a tocar.
    if (c.manual) { if (!c.derrapa) w.arma = 0; else if (otra) w.arma = 1; if (w.arma === 1 && puede) { w.arma = 2; w.hop = BRINCO; avisa(w, "brinca"); } }
    const sola = (!c.manual || c.sola) && w.gira > (P.M(w.i + Math.round(w.v * 0.8)).curva * u > 0.004 ? SOLA.t : SOLA.recto);
    if (puede && (sola || (w.arma === 2 && w.hop <= 0 && Math.abs(u) > LADO))) { w.der = Math.sign(u); w.arma = 0; if (sola) { w.hop = BRINCO; avisa(w, "brinca"); } w.carga = 0; w.nivel = 0; w.flojo = 0; avisa(w, "derrapa"); }
  } else {
    const uk = u * w.der; if (piso) w.carga += dt * (CARGA.abierto + (CARGA.cerrado - CARGA.abierto) * Math.max(0, uk));
    const n = Math.min(c.manual ? 3 : 2, CARGA.niveles.filter((q) => w.carga >= q).length); if (n > w.nivel) { w.nivel = n; avisa(w, "chispa", n); }
    w.flojo = uk < SOLA.suelta ? w.flojo + dt : 0; if (c.manual ? !c.derrapa && !c.sola : !c.toca || w.flojo > SOLA.tarda) suelta(w); else if (enPasto || w.v < w.tope * 0.4) { w.nivel = 0; suelta(w); }
  }
  w.tocaba = Boolean(c.derrapa);
  // ---- Dar vuelta ----
  const uk = w.giro * w.der, lento = Math.min(1, w.v / (w.tope * 0.45)), quiere = w.hop > 0 && (w.der || w.arma) ? 0 : w.der ? w.der * dobla(uk, c.manual) : w.giro * VUELTA;
  const mio = quiere * (w.aire ? (w.planea ? 0.8 : 0.5) : 1) * Math.pow(w.tope / 31, 0.5), ay = c.ayuda && piso ? ayuda(w, u, P, dt) * c.ayuda : 0;
  const om = mio * ay > 0 ? Math.sign(mio) * Math.max(Math.abs(mio), Math.abs(ay)) : mio + ay; // la ayuda nunca se suma a lo que ya estás girando: si no, el giro se siente de golpe
  const falta = (om - w.om) * Math.min(1, dt * (w.der ? ENTRA.derrape : ENTRA.normal)), sube = dt * (Math.abs(om) < Math.abs(w.om) && om * w.om >= 0 ? SUBE.baja : w.der ? SUBE.derrape : SUBE.normal); w.om += Math.max(-sube, Math.min(sube, falta)); w.a += w.om * lento * dt;
  const res = w.der && w.hop <= 0 && !w.aire ? w.der * (PATINA.de + PATINA.mas * Math.max(0, Math.min(1, (Math.abs(w.om) - 0.7) / 0.4))) : 0; let abre = (res - w.pat) * Math.min(1, dt * (res ? PATINA.entra : PATINA.sale)); if (res && abre * w.der > 0) abre = w.der * Math.min(Math.abs(abre), Math.max(0, w.om * w.der) * dt); w.pat += abre; // se abre al paso que gira: al empezar sigue derecho, nunca se va para el lado contrario

  // ---- Velocidad ----
  const tope = w.tope * (1 + w.oro * 0.006) * (w.ahoga > 0 ? 0.12 : 1) * (enPasto ? PASTO : 1) * (w.roza > 0 && !w.der ? SALVA : 1) * (w.der ? 1 : 1 - 0.07 * Math.abs(w.giro)) * (w.turbo > 0 ? w.fuerza : 1);
  if (w.v < tope) w.v = Math.min(tope, w.v + (w.turbo > 0 ? 50 : 5 + 20 * (1 - w.v / tope)) * dt); else w.v += (tope - w.v) * Math.min(1, dt * (enPasto ? 3.4 : 2.1));
  if (w.turbo > 0 && (w.turbo -= dt) <= 0) { w.turbo = 0; w.fuerza = 1; w.turboN = 0; }

  // ---- Avanzar ----
  const r = w.a - w.pat; w.x += Math.cos(r) * w.v * dt; w.z += Math.sin(r) * w.v * dt; const antes = w.i; w.i = P.busca(w.x, w.z, w.i); let d = w.i - antes; if (d > P.N / 2) d -= P.N; if (d < -P.N / 2) d += P.N; w.recorre += d * P.paso; w.lat = P.lat(w.x, w.z, w.i);
  orillas(w, P, dt, c.cuida);
  // ---- Arriba y abajo ----
  const suelo = P.alto(w.x, w.z, w.i), q = P.M(w.i);
  if (!w.aire) {
    const ramp = d > 0 && P.rampas.find((k) => Math.abs(w.lat) < P.ancho + 0.4 && pasó(k.fin, antes, d, P.N)); if (ramp) { w.aire = true; w.planea = Boolean(ramp.planea); w.vy = ramp.planea ? 8 : 6.4; w.truco = true; w.y = Math.max(w.y, P.M(ramp.fin).y + ramp.alto); avisa(w, ramp.planea ? "planea" : "salta"); } else w.y = suelo;
  } else {
    w.vy -= (w.planea ? (w.vy > 0 ? 7 : 3.1) : 20) * dt; w.y += w.vy * dt;
    if (w.y <= suelo && w.vy <= 0) { if (!q.piso) tira(w); else { w.aire = false; w.y = suelo; w.vy = 0; w.planea = false; avisa(w, "cayo"); if (w.truco) { w.truco = false; turbo(w, TRUCO, 1.25, 5); } } }
  }
  for (const k of P.chorros) if (!w.aire && Math.abs(w.lat - k.lat) < 1.7 && pasó(k.i, antes, d, P.N)) turbo(w, CHORRO, FUERZA, 6);
}
const pasó = (i, de, d, N) => { const r = ((i - de) % N + N) % N; return r > 0 && r <= d; };
function tira(w) { w.cae = CAIDA; w.der = 0; w.nivel = 0; w.carga = 0; w.turbo = 0; w.fuerza = 1; w.om = 0; w.pat = 0; w.planea = false; w.truco = false; w.vy = Math.min(w.vy, 1); avisa(w, "cae"); }
function regresa(w, P) { let i = w.i; for (let k = 0; k < 60 && (!P.M(i).piso || !P.M(i - 3).piso); k++) i++; const c = P.M(i); w.i = ((i % P.N) + P.N) % P.N; w.x = c.x; w.z = c.z; w.y = c.y; w.a = c.a; w.v = 0; w.vy = 0; w.lat = 0; w.aire = false; w.giro = 0; w.om = 0; w.pat = 0; w.saca = REGRESA; w.oro = Math.max(0, w.oro - 3); avisa(w, "saca"); }
function orillas(w, P, dt, cuida) {
  const q = P.M(w.i), lado = Math.sign(w.lat), m = Math.abs(w.lat), barda = q.o === "b" ? P.ancho + 0.3 : q.o === "p" ? P.ancho + P.pasto : Infinity;
  // Con el volante inteligente no te caes: en la orilla hay una barda que no se ve (el del original hace lo mismo).
  if (cuida && (q.o === "n" || w.aire) && m > P.ancho - 0.2) { const de = Math.min(m - P.ancho + 0.2, 9 * dt); w.x -= -q.tz * lado * de; w.z -= q.tx * lado * de; w.lat -= lado * de; const h = Math.sin(gira(w.a - w.pat - q.a)) * lado; if (h > 0) w.a -= lado * h * Math.min(1, dt * 7); w.roza = 0.25; if (m < P.ancho + 1.2) return; }
  if (q.o === "n" && !w.aire && m > P.ancho + 0.55) return tira(w);
  if (m + CUERPO * 0.6 <= barda) return; const de = m + CUERPO * 0.6 - barda; w.x -= -q.tz * lado * de; w.z -= q.tx * lado * de; w.lat = lado * (barda - CUERPO * 0.6);
  const rel = gira(w.a - w.pat - q.a), hacia = Math.sin(rel) * lado; if (hacia > 0) { if (hacia > 0.28) { w.v *= 1 - 0.55 * hacia; avisa(w, "choca", hacia); w.nivel = 0; suelta(w); } else w.v -= w.v * 0.5 * dt; w.a -= rel * Math.min(1, dt * (hacia > 0.28 ? 26 : 9)); w.om *= 0.9; }
}
/** La ayuda: endereza poquito con el camino y, si en medio segundo te vas a salir, te regresa. No maneja por ti: derrapar y tomar bien la curva sigue siendo tuyo. */
function ayuda(w, u, P, dt) {
  const ve = P.M(w.i + Math.round(w.v * 0.32)), rel = gira(w.a - w.pat - ve.a), sale = w.lat + Math.sin(rel) * w.v * 0.55, lado = Math.sign(sale), de = Math.abs(sale) - (P.ancho - 1.9);
  w.roza = de > 0 && Math.sin(rel) * lado > -0.05 && de > 0.8 && Math.sign(u) !== -lado ? 0.25 : Math.max(0, (w.roza ?? 0) - dt); // si te tiene que salvar, pierdes velocidad: por eso conviene dar la vuelta uno mismo
  return (de > 0 && Math.sin(rel) * lado > -0.05 ? -lado * (w.der ? Math.min(0.85, Math.max(0, de - 1) * 0.35) : Math.min(1.15, de * 0.42)) : 0) - rel * 0.35 * (1 - Math.min(1, Math.abs(u) * 2.2));
}
/** Choques entre dos: un empujón a los lados; quien pesa igual se reparte. */
export function empuja(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), r = CUERPO * 2; if (d >= r || d < 1e-4 || Math.abs(a.y - b.y) > 1.4 || a.cae || b.cae || a.saca || b.saca) return 0;
  const f = (r - d) / 2, nx = dx / d, nz = dz / d; a.x -= nx * f; a.z -= nz * f; b.x += nx * f; b.z += nz * f; const va = Math.cos(a.a) * nx + Math.sin(a.a) * nz, dv = (a.v - b.v) * va; if (dv > 0) { a.v -= dv * 0.25; b.v += dv * 0.2; } return 1;
}
/** Ir pegado atrás de alguien: al rato, turbo. */
export function rebufo(w, otros, dt) {
  const c = Math.cos(w.a), s = Math.sin(w.a), hay = !w.aire && w.v > w.tope * 0.8 && w.turbo <= 0 && otros.some((o) => { if (o === w || o.cae || o.saca) return false; const dx = o.x - w.x, dz = o.z - w.z, f = dx * c + dz * s; return f > 2 && f < 12 && Math.abs(dz * c - dx * s) < 1.3; });
  w.rebufo = hay ? w.rebufo + dt : Math.max(0, w.rebufo - dt * 2); if (w.rebufo > REBUFO.carga) { w.rebufo = 0; turbo(w, REBUFO.t, 1.22, 7); }
}
