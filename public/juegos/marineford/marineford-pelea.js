// La pelea de «La batalla de Marineford» (dueño 2027-01-01), cuadro por cuadro y sin nada de dibujo. La partida completa (escoger, tiempos, sala) va en marineford-reglas.js. Pelea tipo Smash de 2 a 4; el manejo es el de Flash Party, que ya resolvió cómo se pelea en un
// teléfono («ellos ya resolvieron todos los problemas»). Cada peleador con sus propias habilidades y TODOS pueden regresar al escenario. Lo medido y de dónde salió: docs/batalla-de-marineford/flash-party.md.
//
// Todo va en cuadros de 1/60 s (`paso`) y solo con + − × ÷ y raíz: da igual en cualquier teléfono. Cada quien manda { n: cuadro, i: lugar, x, y: palanca (−10…10),
// h: qué trae apretado (1 ataque · 2 especial · 4 escudo · 8 brinco), k: lo que acaba de apretar (a ataque · s especial · j brinco · e escudo · g agarrar),
// d: hacia dónde deslizó (u d l r), c: 1 = «el golpe de hace un instante era para allá» }. Nunca dónde está ni a quién le dio.
//
// Una unidad = medio Ohara chan (mide 2). Lo que se ve es lo que pega: el puño va por los puntos `m` de su golpe y la cuenta usa esos mismos puntos.
import { PERSONAJES, QUIENES, TIROS } from "./marineford-peleadores.js";
export { PERSONAJES, QUIENES, TIROS };

// ---------- El lugar ----------
/** El primero es la plaza (maciza); los demás se atraviesan desde abajo. */
export const PISOS = [{ x0: -11, x1: 11, y: 0, duro: true }, { x0: -10.2, x1: -5, y: 3.1 }, { x0: 5, x1: 10.2, y: 3.1 }, { x0: -3.3, x1: 3.3, y: 6.2 }];
export const MEDIO = 11, GRUESO = 3;
/** Quien pasa de aquí pierde una vida. */
export const FUERA = { x: 26, arriba: 20.5, abajo: -11 };
const SALIDAS = [-7, 7, -2, 2];

// ---------- Cómo se mueve ----------
/** Medido de un video de Flash Party a 60 cuadros: el brinco sube 1.85 veces al personaje y tarda 28 cuadros en llegar arriba. */
export const MUEVE = { anda: 0.11, corre: 0.235, arranca: 0.045, frena: 0.026, aire: 0.165, aireJala: 0.0125, aireFrena: 0.003, grav: 0.0094, cae: 0.2, rapido: 0.31, brinco: 0.264, doble: 0.25, chico: 0.18, prepara: 3 };
/** El vuelo después de un golpe: sale rapidísimo y se frena solo (cada cuadro le queda este pedazo). `D` = cuánto te avienta en total. */
export const VUELO = 0.95;
/** Un toque que llega tantito antes de poder se guarda estos cuadros · para caer bien. */
export const GUARDA = 8, TEC = 14;
/** Después de quedarse sin poder moverse, este rato no le vuelve a pasar. */
export const INMUNE = 300;
export const ESCUDO = { lleno: 50, gasta: 0.14, sube: 0.085, perfecto: 4, mareo: 190 };
/** Medido en 72 vidas perdidas: desde el escenario se sale casi siempre entre 110 y 150 %. Una de cada tres se pierde peleando afuera, con mucho menos. */
export const EMPUJE = 1.16;
/** El golpe que quita la última vida detiene todo 36 cuadros: se acerca la cámara y se pinta el fondo. */
export const FINAL = 36;
/** Lo que cambia la dificultad (1 = como lo medido). */
export const PERILLAS = { vel: 1, brinco: 1, pausa: 1, empuje: 1, dano: 1 };

// ---------- Los golpes: de cada peleador, en marineford-peleadores.js ----------
export const MANTIENE = 8, CARGA = 60;
const HOMBRO = [0.15, 1], CADERA = [0.1, 0.5];
/** Los golpes de quien juega `p` · qué tan pesado, rápido… es. */
export const golpes = (p) => PERSONAJES[p.q].golpes, quien = (p) => PERSONAJES[p.q];
/** Seco (Crocodile) corre y brinca menos; en la arena pesada brinca la mitad. */
const vel = (b, p) => quien(p).vel * (p.pesa >= b.n ? 0.66 : p.seco > b.n ? 0.74 : 1), brinco = (b, p) => b.k.brinco * quien(p).brinco * (p.pesa >= b.n ? 0.55 : p.seco > b.n ? 0.84 : 1);
/** Dónde va el puño de un golpe en el cuadro `t`. */
export function puno(G, t) { const m = G.m; if (t <= m[0][0]) return [m[0][1], m[0][2]]; for (let i = 1; i < m.length; i++) if (t <= m[i][0]) { const a = m[i - 1], b = m[i], k = (t - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; } const z = m[m.length - 1]; return [z[1], z[2]]; }
/** Lo mismo, pero Buggy con su mano lejos llega a la mitad. */
export const punoDe = (p, G, t) => { const q = puno(G, t); return p.man && G.suelto && G.con === "R" ? [q[0] * 0.5, q[1]] : q; };
/** Salome se queda como plataforma: su número de piso es 100 + el suyo. */
export const SALOME = 1.5; const suelo = (b, i) => { if (i < 100) return PISOS[i]; const o = b.o?.find((o) => o.id === i - 100); return o ? { x0: o.x - SALOME, x1: o.x + SALOME, y: o.y } : null; };
/** A qué le pegan: [x, y, radio] parado · agachado o tirado. */
export const CUERPO = [[0, 0.5, 0.42], [0, 1.25, 0.62]], BAJITO = [[0, 0.42, 0.42], [0.1, 0.8, 0.55]];

// ---------- Empieza ----------
const nuevo = (i, x, q = "luffy") => ({ i, q, x, y: 0, vx: 0, vy: 0, lx: 0, ly: 0, f: x > 0 ? -1 : 1, e: "piso", t: 0, a: null, g: [], car: 0, pis: 0, baja: 0, abajo: 0, rapido: false, pct: 0, v: 3, br: 1, esq: 1, lado: 1, coh: 1, inv: 0, hs: 0, st: 0, D: 0, esc: ESCUDO.lleno, orN: 0, orV: 0, con: -1, por: -1, porN: 0, b: null, c: { x: 0, y: 0, h: 0 }, hizo: 0, saco: 0, dio: 0, cayo: 0, resto: 0, mal: "", inm: 0, toco: false, ra: [], raN: 0, arde: 0, ardeP: -1, seco: 0, pesa: 0, man: 0, reb: 0, lar: 1, meta: -1 });
/**
 * e = qué hace: piso · prep (se agacha para brincar) · aire · ataca · escudo · bajaE (guarda el escudo) · aturde (le pegaron) · tirado · para · rueda · tec · esquiva · aterriza ·
 * toco = este golpe ya le pegó a alguien · ra = los golpes que lleva enlazados (Luffy) · arde, seco, pesa = hasta qué cuadro se quema (Ace), está seco o en arena pesada (Crocodile) · man = su mano anda lejos (Buggy) · meta = a quién se jala (−2 la orilla) ·
 * piedra (no se puede mover, por Hancock; picarle a los botones lo acorta y luego un rato `inm` no le vuelve a pasar) · tiene (agarró a alguien) · preso · mareo (se le rompió el escudo) · orilla · sube · cae (ya usó su especial de arriba) · fuera · espera (regresa). br = brincos que le quedan en el aire.
 */
export function empieza(count, { vidas = 3, dura = 360, k = {}, munecos = [], quienes = [] } = {}) {
  return { n: 0, fin: null, sub: 0, lim: dura * 60, vidas, k: { ...PERILLAS, ...k }, munecos, ev: [], en: 0, o: [], on: 0, final: null, p: Array.from({ length: count }, (_, i) => ({ ...nuevo(i, SALIDAS[i], PERSONAJES[quienes[i]] ? quienes[i] : "luffy"), v: vidas })) };
}
const apunta = (b, k, i, x = {}) => { const p = b.p[i]; b.ev.push({ id: ++b.en, n: b.n, k, i, x: p.x, y: p.y, ...x }); if (b.ev.length > 40) b.ev.shift(); };
const abs = (x) => (x < 0 ? -x : x), signo = (x) => (x < 0 ? -1 : 1), acerca = (v, a, h) => (v < a ? (v + h > a ? a : v + h) : v - h < a ? a : v - h);
const pon = (p, e) => { p.e = e; p.t = 0; };
export const enAire = (p) => p.pis < 0;
const libre = (b, p) => pon(p, enAire(p) ? "aire" : "piso");
const suelta = (b, p) => { if (p.con < 0) return; const o = b.p[p.con]; o.con = -1; p.con = -1; if (o.e === "preso" || o.e === "tiene") { if (o.y > 0.05 && o.pis < 0) pon(o, "aire"); else libre(b, o); } };
function ataca(b, p, a) { pon(p, "ataca"); p.a = a; p.g = []; p.car = 0; p.toco = false; apunta(b, "lanza", p.i, { a }); }

// ---------- Lo que se puede hacer ----------
const DIR = { l: -1, r: 1 };
/** `p` hace lo que pidió, si puede ahorita. */
function manda(b, p, k, d) {
  const e = p.e, M = MUEVE;
  if (e === "piso") {
    if (k === "j") { pon(p, "prep"); p.car = p.c.y <= -6 ? 1 : 0; return true; }
    if (k === "a") { if (DIR[d]) { p.f = DIR[d]; ataca(b, p, "fuerte"); } else ataca(b, p, d === "u" ? "arriba" : d === "d" ? "barre" : abs(p.vx) > M.corre * 0.75 && abs(p.c.x) >= 7 ? "carrera" : "j1"); return true; }
    if (k === "s") return especial(b, p, d);
    if (k === "e") { pon(p, "escudo"); return true; }
    if (k === "g") { if (DIR[d]) p.f = DIR[d]; ataca(b, p, "agarra"); return true; }
  }
  if (e === "aire") {
    if (k === "j") { if (p.br < 1) return true; p.br--; p.vy = M.doble * brinco(b, p); p.lx = p.ly = 0; p.rapido = false; p.vx = (p.c.x / 10) * M.aire; if (abs(p.c.x) > 4) p.f = signo(p.c.x); p.t = 0; apunta(b, "doble", p.i); return true; }
    if (k === "a") { ataca(b, p, !d ? "giro" : d === "u" ? "techo" : d === "d" ? "pisa" : DIR[d] === p.f ? "frente" : "atras"); return true; }
    if (k === "s") return especial(b, p, d);
    if (k === "e" || k === "g") { if (!p.esq) return true; p.esq = 0; pon(p, "esquiva"); p.rapido = false; p.vx = (DIR[d] ?? p.c.x / 10) * 0.2; p.vy = p.c.y > 4 ? 0.12 : p.vy * 0.3; p.lx = p.ly = 0; apunta(b, "esquiva", p.i); return true; }
  }
  if (e === "escudo") { if (k === "j") { pon(p, "prep"); p.car = 0; return true; } if (k === "g" || k === "a") { if (DIR[d]) p.f = DIR[d]; ataca(b, p, "agarra"); return true; } }
  if (e === "tirado" && p.t >= 16) { if (k === "a") { ataca(b, p, "parate"); p.inv = b.n + 8; return true; } pon(p, "para"); p.inv = b.n + 14; return true; }
  if (e === "esquiva" && k === "g" && DIR[d] && p.t <= 7) { p.vx = DIR[d] * 0.2; return true; } // tocó y luego deslizó el escudo: esquiva para ese lado
  if (e === "preso") { const o = b.p[p.con]; if (o && o.e === "tiene") o.t += 3; return true; } // picarle a lo que sea te zafa antes
  if (e === "piedra") { p.st -= 3; return true; }
  if (e === "orilla" && p.t >= 6) {
    if (k === "j") { p.x = -p.f * (MEDIO + 0.3); p.y = -1.2; p.vy = M.brinco * brinco(b, p); p.vx = p.f * 0.05; pon(p, "aire"); p.orN = b.n + 24; apunta(b, "brinca", p.i); return true; }
    p.car = k === "a" || k === "s" ? 2 : k === "e" ? 1 : 0; pon(p, "sube"); p.inv = b.n + 20; return true;
  }
  if (e === "tiene" && k === "a" && !d && p.t >= 10) { p.t = 0; p.car++; const o = b.p[p.con]; o.pct += 2; p.hizo += 2; apunta(b, "pega", p.i, { v: o.i, x: o.x, y: o.y + 1, d: 2, D: 0 }); return true; }
  if (e === "espera" && p.t > 15) { pon(p, "aire"); p.pis = -1; p.br = 1; p.inv = b.n + 120; return manda(b, p, k, d); }
  return false;
}
function especial(b, p, d) {
  if (d === "u") { if (!p.coh) return true; p.coh = 0; if (abs(p.c.x) > 4) p.f = signo(p.c.x); ataca(b, p, "sube"); return true; }
  if (d === "d") { ataca(b, p, "abajo"); return true; }
  if (DIR[d]) { if (enAire(p)) { if (!p.lado) return true; p.lado = 0; } p.f = DIR[d]; ataca(b, p, "lado"); return true; }
  ataca(b, p, p.man ? "llama" : "toca"); return true; // Buggy, con la mano lejos: la llama
}
/** Si acaba de salir el golpe de tocar y resulta que estaba deslizando, se cambia: así tocar responde luego luego y deslizar también. */
function corrige(b, p, k, d) {
  if (p.b && p.b.k === k) { p.b.d = d; return; }
  if (p.e !== "ataca" || p.t > 7 || p.g.length) { p.b = { k, d, n: b.n }; return; } const aire = enAire(p);
  if (k === "a" && ["j1", "j2", "carrera", "giro"].includes(p.a)) { const e = aire ? "aire" : "piso"; p.e = e; manda(b, p, "a", d); } else if (k === "s" && (p.a === "toca" || p.a === "llama")) { p.e = aire ? "aire" : "piso"; manda(b, p, "s", d); if (p.e === "aire" || p.e === "piso") p.e = aire ? "aire" : "piso"; }
}
function entra(b, q) {
  const p = b.p[q.i]; if (!p) return; p.c.x = q.x | 0; p.c.y = q.y | 0; p.c.h = q.h | 0; if (!q.k) return;
  if (q.c) return corrige(b, p, q.k, q.d); p.b = { k: q.k, d: q.d ?? null, n: b.n };
}

// ---------- Un cuadro de una persona ----------
function actua(b, p) {
  const M = MUEVE, c = p.c, K = b.k; p.t++;
  if (p.b && p.e !== "ataca") { if (b.n - p.b.n > (p.e === "aturde" ? TEC : GUARDA)) p.b = null; else { const { k, d } = p.b; if (manda(b, p, k, d)) p.b = null; } }
  if (p.e === "piso") {
    const m = abs(c.x); p.esc = Math.min(ESCUDO.lleno, p.esc + ESCUDO.sube); if (c.h & 4 && p.t > 2) return pon(p, "escudo");
    const agacha = c.y <= -6 && m < 7; p.abajo = c.y <= -8 ? p.abajo + 1 : 0;
    if (p.abajo === 5 && p.pis > 0) { p.baja = 12; p.pis = -1; p.br = 1; p.y -= 0.05; p.vy = -0.06; return pon(p, "aire"); }
    const va = agacha || m < 2 ? 0 : (m < 7 ? M.anda * (m / 7) : M.corre) * K.vel * vel(b, p) * signo(c.x); if (va) p.f = signo(c.x);
    p.vx = acerca(p.vx, va, va && signo(va) === signo(p.vx || va) ? M.arranca : va ? M.arranca * 1.4 : M.frena); return;
  }
  p.abajo = 0;
  if (p.e === "prep") { if (p.t >= M.prepara) { p.vy = (p.car ? M.chico : M.brinco) * brinco(b, p); p.vx = Math.max(-M.aire * 1.25, Math.min(M.aire * 1.25, p.vx)); p.pis = -1; p.br = 1; p.rapido = false; pon(p, "aire"); apunta(b, "brinca", p.i); } return; }
  if (p.e === "escudo") { p.vx = acerca(p.vx, 0, 0.012); p.esc -= ESCUDO.gasta; if (p.esc <= 0) return rompe(b, p); if (!(c.h & 4) && p.t >= 9) pon(p, "bajaE"); return; }
  if (p.e === "ataca") return golpe(b, p);
  if (p.e === "aturde") { if (--p.st <= 0) { p.st = 0; libre(b, p); } if (!enAire(p)) p.vx = acerca(p.vx, 0, 0.01); return; }
  if (p.e === "piedra") { p.vx = acerca(p.vx, 0, 0.02); if (--p.st <= 0) { p.st = 0; p.mal = ""; p.inm = b.n + INMUNE; libre(b, p); apunta(b, "suelta", p.i); } return; }
  if (p.e === "bajaE" || p.e === "aterriza" || p.e === "para" || p.e === "tec") { p.vx = acerca(p.vx, 0, M.frena); if (p.t >= (p.e === "aterriza" ? p.car : { bajaE: 6, para: 18, tec: 18 }[p.e])) libre(b, p); return; }
  if (p.e === "rueda") { p.vx = p.t < 20 ? p.car * 0.2 : 0; if (p.t >= 28) { p.vx = 0; libre(b, p); } return; }
  if (p.e === "tirado") { p.vx = acerca(p.vx, 0, 0.008); if (p.t >= 16 && abs(c.x) >= 6) { p.car = signo(c.x); p.f = -p.car; pon(p, "rueda"); p.inv = b.n + 18; } else if (p.t > 60 || (p.t >= 16 && c.y > 6)) { pon(p, "para"); p.inv = b.n + 12; } return; }
  if (p.e === "mareo") { p.vx = acerca(p.vx, 0, 0.01); if (p.t > ESCUDO.mareo) { p.esc = ESCUDO.lleno * 0.6; libre(b, p); } return; }
  if (p.e === "esquiva") { if (p.t >= 44) pon(p, enAire(p) ? "aire" : "piso"); return; }
  if (p.e === "tiene") {
    const o = b.p[p.con]; p.vx = 0; if (!o || o.e !== "preso") return libre(b, p); const va = p.x + p.f * 1.05; o.x = acerca(o.x, va, 0.5); o.y = acerca(o.y, p.y, 0.4); o.f = -p.f; p.lar = abs(o.x - p.x); if (abs(o.x - va) > 0.1) { p.t = 0; return; }
    if (p.t >= 8 && abs(c.x) >= 6) return ataca(b, p, signo(c.x) === p.f ? "tiraA" : "tiraB"); if (p.t > 50 || p.car > 4) ataca(b, p, "tiraA"); return;
  }
  if (p.e === "orilla") {
    p.vx = p.vy = p.lx = p.ly = 0; if (p.t < 12) return; const h = c.x * p.f;
    if (h >= 6 || c.y >= 6) { p.car = 0; pon(p, "sube"); p.inv = b.n + 20; } else if (h <= -6 || c.y <= -7 || p.t > 260) { p.orN = b.n + 30; p.br = 1; p.x = -p.f * (MEDIO + 0.6); pon(p, "aire"); } return;
  }
  if (p.e === "sube") { if (p.t >= 14) { p.x = -p.f * (MEDIO - 0.8); p.y = 0; p.pis = 0; if (p.car === 2) { ataca(b, p, "subeG"); return; } if (p.car === 1) { p.car = p.f; pon(p, "rueda"); return; } } if (p.t >= 26) libre(b, p); return; }
  if (p.e === "fuera") { if (p.v > 0 && p.t >= 70) { Object.assign(p, nuevo(p.i, SALIDAS[p.i] * 0.7, p.q), { v: p.v, hizo: p.hizo, saco: p.saco, dio: p.dio, c: p.c, pct: b.sub ? SUBITA.pct : 0, y: 9.4, pis: -1 }); pon(p, "espera"); apunta(b, "regresa", p.i); } return; }
  if (p.e === "espera") { p.y = p.t < 30 ? 9.4 - p.t * 0.03 : 8.5; if (p.t > 150 || (p.t > 30 && (abs(c.x) >= 6 || c.y <= -6))) { pon(p, "aire"); p.br = 1; p.inv = b.n + 120; } }
}
function rompe(b, p) { p.esc = 0; p.vy = 0.16; p.pis = -1; pon(p, "mareo"); apunta(b, "rompe", p.i); }

function golpe(b, p) {
  const G = golpes(p)[p.a], aire = enAire(p), c = p.c, n = p.a;
  if (quien(p).enlaza && p.toco && p.b && p.t > G.de && enlaza(b, p, aire)) return;
  if (G.serie && p.t >= G.serie[0] && p.b?.k === "s") { const d = p.b.d; p.b = null; if (DIR[d]) p.f = DIR[d]; return ataca(b, p, (d && G.serie[2]?.[d]) || G.serie[1]); } // los tres tajos de Mihawk
  if (G.auto) return maneja(b, p, G);
  if (G.meta) return jalate(b, p, G);
  if (G.carga && p.t === G.carga && c.h & 1 && p.car < CARGA) { p.car++; p.t--; }
  if (G.pasa && p.t === G.espera && c.h & 1) { if (++p.car < MANTIENE) p.t--; else { p.a = G.pasa; p.car = 0; p.t = golpes(p)[p.a].carga - 1; return; } }
  if (G.mantiene && p.t === G.mantiene[0] && c.h & 2) return ataca(b, p, G.mantiene[1]);
  if (G.otra && p.t >= G.t) { const [vuelve, veces, fin] = G.otra; if (c.h & 2 && p.car < veces) { p.car++; p.t = vuelve; p.g = []; } else if (fin) return ataca(b, p, fin); else return pon(p, aire ? "aire" : "piso"); }
  if (!aire) p.vx = n === "carrera" ? (p.t < 18 ? p.f * 0.27 * vel(b, p) : acerca(p.vx, 0, 0.02)) : acerca(p.vx, 0, MUEVE.frena * 0.8);
  if (G.avanza) { const [de, a, v] = G.avanza; if (p.t < de) { p.vx *= 0.8; p.vy = aire ? 0 : p.vy; } else if (p.t < a) { p.vx = p.f * v; p.vy = 0; if (G.dirige) { p.vy = (c.y / 10) * G.dirige; if (p.vy > 0.1) p.pis = -1; } } else if (p.t === a) p.vx = p.f * 0.12; }
  if (G.despega) { const [t, vy, va] = G.despega; if (p.t < t) { p.vx *= 0.8; if (aire) p.vy = -0.01; } else if (p.t === t) { p.pis = -1; p.vy = vy; p.vx = (c.x / 10) * va; p.lx = p.ly = 0; p.rapido = false; } }
  if (G.luz) { const [de, a, vx, vy, fin] = G.luz; if (p.t >= de && p.t < a) { if (p.t === de) { const L = Math.sqrt(c.x * c.x + c.y * c.y); p.meta = L < 4 ? 0 : Math.round((c.x / L) * 100); p.car = L < 4 ? 100 : Math.round((c.y / L) * 100); } p.pis = -1; p.vx = (p.meta / 100) * vx; p.vy = (p.car / 100) * vy; p.lx = p.ly = 0; } else if (p.t === a) { p.vx *= 0.35; p.vy = fin; } }
  if (G.brota && aire && p.t === 1) p.vy = Math.max(p.vy, G.brota); // en el aire se sostiene tantito
  if (G.salta && p.t === G.salta[0]) { p.pis = -1; p.vx = p.f * G.salta[1]; p.vy = G.salta[2]; p.lx = p.ly = 0; p.rapido = false; }
  if (G.vuela && p.t >= G.vuela[0] && p.t < G.vuela[1]) { const [, , x, y] = G.vuela; p.pis = -1; p.lx = p.ly = 0; p.rapido = false; p.vx = acerca(p.vx, (c.x / 10) * x, 0.02); p.vy = acerca(p.vy, y * (c.y <= -5 ? -0.4 : c.y >= 5 ? 1.15 : 1), 0.03); }
  if (G.rayo && p.t === G.rayo) rayo(b, p, G);
  if (G.busca && p.t === G.busca[0] && aire && abs(p.x) > MEDIO && signo(-p.x) === (n === "lado" ? p.f : signo(-p.x))) { const dx = abs(p.x) - MEDIO, dy = p.y + 1; if (dx * dx + dy * dy < G.busca[1] * G.busca[1]) { p.f = signo(-p.x); ataca(b, p, "llega"); p.meta = -2; return; } } // su mano alcanzó la orilla
  if (G.llama && p.t === G.llama) for (const o of b.o) if (o.i === p.i && o.k === "mano" && !o.reg) { o.reg = o.t; o.g = []; apunta(b, "llama", p.i, { x: o.x, y: o.y }); }
  if (G.jalon && p.t >= G.jalon[0] && p.t < G.jalon[1]) { if (p.t === G.jalon[0]) apunta(b, "jalon", p.i, { f: p.f }); for (const o of b.p) { if (o === p || QUIETO.has(o.e) || o.inv > b.n || abs(o.x - p.x) > G.jalon[3] || abs(o.y - p.y) > 5) continue; const s = o.pis >= 0 ? suelo(b, o.pis) : null; o.x += p.f * G.jalon[2] * (s ? 1 : abs(o.x) > MEDIO ? 0.4 : 0.8); if (s) o.x = Math.max(s.x0, Math.min(s.x1, o.x)); } }
  if (G.deja && p.t >= G.deja[0] && p.t <= G.deja[1] && (p.t - G.deja[0]) % G.deja[2] === 0) nace(b, p, G.deja[3], p.x - p.f * 0.4, p.y + (G.deja[4] ?? 0.3));
  if (G.temblor && p.t === G.de && !aire) apunta(b, "tiembla", p.i, { a: n });
  if (G.intocable && p.t >= G.intocable[0] && p.t < G.intocable[1]) p.inv = Math.max(p.inv, b.n + 1); // hecho luz: nadie le puede pegar
  if (n === "pisa" && p.t < 12 && p.vy < 0.03) p.vy = 0.03; // se detiene tantito antes de bajar
  if (G.cada && p.t > G.de && p.t <= G.a && (p.t - G.de) % G.cada === 0) p.g = [];
  if (G.tira && p.t === G.tira[0]) tira(b, p, G.tira);
  if (G.suelta && p.con >= 0) { const o = b.p[p.con]; if (p.t < G.suelta) { o.x = acerca(o.x, p.x + p.f * 1.05, 0.6); o.y = acerca(o.y, p.y, 0.5); p.lar = abs(o.x - p.x); } else { p.con = o.con = -1; o.x = p.x + p.f * (n === "tiraB" ? -1 : 1); dale(b, p, o, G, 1, 1, [o.x, o.y + 1]); return; } }
  if (G.sigue && p.t >= G.sigue && p.b?.k === "a" && p.b.d && !aire) { const { d } = p.b; p.b = null; pon(p, "piso"); manda(b, p, "a", d); return; } // deslizó tarde, ya con el golpe de tocar dado
  if (G.sigue && p.t >= G.sigue) { const otra = p.b && p.b.k === "a" && !p.b.d && b.n - p.b.n <= Math.max(12, G.sigue + 3); if (otra || (c.h & 1 && p.t >= G.sigue + 3)) { p.b = null; return ataca(b, p, n === "j1" ? "j2" : "j3"); } }
  if (p.b && b.n - p.b.n > Math.max(GUARDA + 4, (G.sigue ?? 0) + 3)) p.b = null;
  if (p.t >= G.t) { if (G.despega || G.vuela) return pon(p, aire ? "cae" : "piso"); libre(b, p); if (n === "j3" && c.h & 1 && !aire) ataca(b, p, "j1"); }
}

/** Luffy: lo que pega se corta con otro golpe distinto o con un brinco. Cada uno cuenta una vez por racha, así nunca es infinita. */
function enlaza(b, p, aire) {
  const { k, d } = p.b, que = k === "j" ? "j" : k === "a" ? (aire ? (!d ? "giro" : d === "u" ? "techo" : d === "d" ? "pisa" : DIR[d] === p.f ? "frente" : "atras") : d === "u" ? "arriba" : d === "d" ? "barre" : d ? "fuerte" : "j1") : k === "s" ? `s${d ?? ""}` : "";
  if (b.n - p.raN > 60) p.ra = []; if (!que || (que === "j1" && "j1j2j3".includes(p.a)) || p.ra.includes(que) || que === p.a || p.ra.length > 4) return false;
  const a = p.a; p.e = aire ? "aire" : "piso"; if (k === "j" && aire && p.br < 1) { p.e = "ataca"; return false; } p.b = null; manda(b, p, k, d); p.ra = [...p.ra, a, ...(k === "j" ? ["j"] : [])]; p.raN = b.n; apunta(b, "enlaza", p.i, { c: p.ra.length }); return true;
}
/** El carrito de Buggy: se maneja con la palanca y se baja brincando (o pegando). */
function maneja(b, p, G) {
  const [de, a, v] = G.auto, c = p.c, aire = enAire(p); if (p.t < de) { p.vx *= 0.85; return; }
  if (p.t < a) { const va = abs(c.x) > 3 ? signo(c.x) : p.f; p.vx = acerca(p.vx, va * v, signo(p.vx) === va ? 0.016 : 0.022); if (abs(p.vx) > 0.03) p.f = signo(p.vx); if (p.t % 34 === 0) p.g = []; if (p.b && p.t > de + 6) { p.b = null; p.pis = -1; p.vy = 0.2; p.br = Math.max(p.br, 1); pon(p, "aire"); apunta(b, "brinca", p.i); } return; }
  if (!aire) p.vx = acerca(p.vx, 0, 0.02); if (p.t >= G.t) libre(b, p);
}
/** Luffy se jala con su propio brazo: hacia quien agarró o hacia la orilla. */
function jalate(b, p, G) {
  const o = p.meta >= 0 ? b.p[p.meta] : null, mx = o ? o.x - p.f * 0.9 : signo(p.x) * (MEDIO + 0.42), my = o ? o.y : -1.6, dx = mx - p.x, dy = my - p.y, L = Math.sqrt(dx * dx + dy * dy); p.lx = p.ly = 0; p.rapido = false; p.lar = L; if (p.toco && p.t < 22) p.t = 22;
  if (!o && L < 0.9) return agarraOrilla(b, p); if (L > 0.9 && p.t < 22) { const v = Math.min(G.meta, L); p.pis = -1; p.vx = (dx / L) * v; p.vy = (dy / L) * v; if (o && p.t > 1) p.g = []; return; }
  p.vx *= 0.7; if (p.t < 22) p.t = 22; if (p.t >= G.t) libre(b, p);
}
/** El rayo de Kizaru: llega en el mismo cuadro. Si topa con su espejo, de ahí salen tres. */
function rayo(b, p, G) {
  const y = p.y + 1.08, x0 = p.x + p.f * 1.1, m = b.o.find((o) => o.i === p.i && o.k === "espejo" && (o.x - x0) * p.f > 0 && abs(o.y - y) < 1.3), L = [[x0, y, m ? m.x : p.x + p.f * G.lejos, y, 0]];
  if (m) { for (const [dx, dy] of [[1, 0], [0.72, 0.7], [-0.72, 0.7]]) L.push([m.x, m.y, m.x + dx * p.f * 9, m.y + dy * 9, 1]); m.t = Math.max(m.t, TIROS.espejo.vida - 90); }
  const ya = new Set(); apunta(b, "rayo", p.i, { l: L });
  for (const [ax, ay, bx, by, z] of L) for (const o of b.p) {
    if (o === p || ya.has(o.i) || o.inv > b.n || (QUIETO.has(o.e) && o.e !== "orilla" && o.e !== "sube") || (o.e === "esquiva" && o.t >= 3 && o.t <= 24)) continue; const ux = bx - ax, uy = by - ay, cx = o.x, cy = o.y + 0.95, q = Math.max(0, Math.min(1, ((cx - ax) * ux + (cy - ay) * uy) / (ux * ux + uy * uy || 1))), rx = Math.max(0, abs(ax + ux * q - cx) - 0.4), ry = Math.max(0, abs(ay + uy * q - cy) - 0.75); if (rx * rx + ry * ry > 0.09) continue; ya.add(o.i);
    const T = TIROS[z ? "rayito" : "rayo"]; if (o.e === "escudo") { if (o.t <= ESCUDO.perfecto) apunta(b, "perfecto", o.i, { x: cx, y: cy }); else { o.esc -= T.d; if (o.esc <= 0) rompe(b, o); else apunta(b, "escudo", o.i, { x: cx, y: cy, d: T.d }); } continue; }
    const Go = o.e === "ataca" ? golpes(o)[o.a] : null; if (Go?.rebota && o.t >= Go.rebota[0] && o.t <= Go.rebota[1]) { p.pct = Math.round((p.pct + T.d * 1.5) * 10) / 10; apunta(b, "perfecto", o.i, { x: cx, y: cy }); continue; } if (Go?.contra && o.t >= Go.contra[0] && o.t <= Go.contra[1]) { contesta(b, o, signo(p.x - o.x), T.d); continue; }
    dale(b, p, o, { ...T, alto: null, k: z ? "rayito" : "rayo" }, 2, 1, [cx, cy], { f: signo(ux || p.f), lejos: true });
  }
}

// ---------- Moverse de verdad: piso, paredes y orilla ----------
const avanzando = (p) => { const G = p.e === "ataca" ? golpes(p)[p.a] : null; return Boolean(G?.avanza) && p.t < G.avanza[1]; };
const NADA = { x: 0, y: 0, h: 0 }, QUIETO = new Set(["orilla", "sube", "fuera", "espera", "preso"]);
function mueve(b, p) {
  if (QUIETO.has(p.e)) return; const M = MUEVE, K = b.k, c = b.final?.v === p.i && p.e === "aturde" ? NADA : p.c, x0 = p.x, y0 = p.y; if (p.baja > 0) p.baja--;
  if (enAire(p)) {
    const manejo = { aire: 1, ataca: avanzando(p) ? 0 : 0.85, cae: 0.7, mareo: 0, esquiva: 0.15, aturde: 0.22 }[p.e] ?? 0;
    if (manejo) { const va = (c.x / 10) * M.aire * K.vel * quien(p).aire; if (abs(c.x) > 1) p.vx = acerca(p.vx, va, M.aireJala * manejo); else p.vx = acerca(p.vx, 0, M.aireFrena); }
    if (c.y <= -7 && p.vy < 0.02 && !p.rapido && (p.e === "aire" || p.e === "cae" || (p.e === "ataca" && p.a !== "sube" && p.a !== "lado"))) { p.rapido = true; p.vy = -M.rapido; }
    const tope = p.rapido ? M.rapido : M.cae; if (!avanzando(p)) { p.vy -= M.grav * (p.e === "aturde" ? 0.62 : p.e === "esquiva" && p.t < 22 ? 0.35 : 1); if (p.vy < -tope) p.vy = acerca(p.vy, -tope, 0.02); }
  } else { p.vy = 0; p.ly = 0; }
  p.x += p.vx + p.lx; p.y += p.vy + p.ly; p.lx *= VUELO; p.ly *= VUELO; if (abs(p.lx) < 0.003) p.lx = 0; if (abs(p.ly) < 0.003) p.ly = 0;
  if (!enAire(p)) {
    const s = suelo(b, p.pis); if (s && p.x >= s.x0 && p.x <= s.x1) { p.y = s.y; return; }
    if (s && p.e !== "piso" && p.e !== "aturde" && p.a !== "lado" && !p.lx) { p.x = Math.max(s.x0, Math.min(s.x1, p.x)); p.vx = 0; return; } // pegando o con el escudo nadie se cae solo
    p.pis = -1; p.br = 1; if (p.e === "piso" || p.e === "escudo") pon(p, "aire");
  }
  const baja = p.y - y0; if (baja <= 0) for (let i = 0; i < PISOS.length; i++) { const s = PISOS[i]; if (i && p.baja > 0) continue; if (y0 >= s.y - 0.001 && p.y <= s.y && p.x >= s.x0 && p.x <= s.x1) { aterriza(b, p, i, baja); return; } }
  if (baja <= 0 && p.baja <= 0) for (const o of b.o ?? []) if (o.k === "salome" && y0 >= o.y - 0.001 && p.y <= o.y && abs(p.x - o.x) <= SALOME) { const { coh } = p; aterriza(b, p, 100 + o.id, baja); p.coh = o.i === p.i ? coh : 1; return; }
  // La plaza es maciza: de lado te detiene y por abajo te pega en la cabeza.
  if (p.y < -0.05 && p.y > -GRUESO - 1.9 && abs(p.x) < MEDIO) { if (abs(x0) >= MEDIO - 0.02 || y0 > -GRUESO - 1.8) { const s = signo(x0); p.x = s * MEDIO; if (p.lx * s < 0) p.lx *= -0.5; if (p.vx * s < 0) p.vx = 0; } else { p.y = -GRUESO - 1.9; p.vy = Math.min(0, p.vy); p.ly = Math.min(0, p.ly); } }
  const or = b.n >= p.orN && p.y < -0.35 && p.y > -2.9 && abs(p.x) >= MEDIO - 0.01 && abs(p.x) < MEDIO + 1.5 && c.y > -6, puede = p.e === "aire" || p.e === "cae" || (p.e === "ataca" && (p.a === "sube" || (p.a === "lado" && !golpes(p).lado.auto)) && p.t > 14);
  if (or && puede && (p.vy + p.ly <= 0.04 || p.a === "sube")) agarraOrilla(b, p);
}
function agarraOrilla(b, p) {
  const s = signo(p.x); for (const o of b.p) if (o !== p && o.e === "orilla" && signo(o.x) === s) { o.orN = b.n + 40; o.x = s * (MEDIO + 1.2); o.vx = s * 0.1; o.vy = 0.08; pon(o, "aire"); } // el que llega lo quita
  p.x = s * (MEDIO + 0.42); p.y = -1.75; p.f = -s; p.vx = p.vy = p.lx = p.ly = 0; p.pis = -1; p.a = null; p.rapido = false; p.inv = Math.max(p.inv, p.orV ? b.n + 6 : b.n + 42); p.orV++; p.reb = 0; p.br = p.esq = p.lado = p.coh = 1; pon(p, "orilla"); apunta(b, "orilla", p.i);
}
function aterriza(b, p, i, baja) {
  p.y = suelo(b, i).y; p.reb = 0; p.pis = i; p.lx *= 0.5; p.br = 1; p.esq = p.lado = p.coh = 1; p.orV = 0; p.rapido = false; p.vy = 0; const duro = -baja > 0.15; apunta(b, "cae", p.i, { duro });
  if (p.e === "aturde") {
    if (p.D < 6) { p.ly = 0; if (p.st < 4) libre(b, p); return; }
    p.ly = 0; if (p.b && (p.b.k === "e" || p.b.k === "g")) { const rumbo = DIR[p.b.d] ?? (abs(p.c.x) >= 6 ? signo(p.c.x) : 0); p.b = null; p.lx = p.vx = 0; p.st = 0; if (rumbo) { p.car = rumbo; pon(p, "rueda"); } else pon(p, "tec"); p.inv = b.n + 20; return apunta(b, "tec", p.i); }
    p.st = 0; return pon(p, "tirado");
  }
  if (p.e === "mareo" || p.e === "piedra") return; if (p.e === "ataca") { const G = golpes(p)[p.a]; if (["toca", "llama", "abajo"].includes(p.a) || (p.a === "lado" && !G.salta) || G.meta || G.serie || G.otra || G.tira || G.suelta) return; p.car = G.lag ?? 4; return pon(p, "aterriza"); }
  p.car = p.e === "cae" ? 20 : p.e === "esquiva" ? 10 : duro ? 3 : 1; pon(p, "aterriza");
}

// ---------- Golpes ----------
/** ¿Le dio? 2 = con el puño, 1 = con lo largo del brazo, 0 = no. */
function toca(p, G, o) {
  const [mx, my] = punoDe(p, G, p.t), pata = G.con[0] === "P", h = pata ? CADERA : HOMBRO, ax = p.x + h[0] * p.f, ay = p.y + h[1], bx = p.x + mx * p.f, by = p.y + my, solo = G.suelto || "GCBF".includes(G.con), bajo = o.e === "tirado" || (o.e === "piso" && o.c.y <= -6 && abs(o.c.x) < 7); let sale = 0;
  for (const [cx, cy, cr] of bajo ? BAJITO : CUERPO) {
    const x = o.x + cx * o.f, y = o.y + cy, R = cr + G.r, d2 = (x - bx) * (x - bx) + (y - by) * (y - by); if (d2 < R * R) return 2; if (solo) continue;
    const ux = bx - ax, uy = by - ay, L = ux * ux + uy * uy || 1; let k = ((x - ax) * ux + (y - ay) * uy) / L; k = k < 0 ? 0 : k > 1 ? 1 : k; const qx = ax + ux * k - x, qy = ay + uy * k - y, r = cr + G.r * 0.6; if (qx * qx + qy * qy < r * r) sale = 1;
  }
  return sale;
}
/** El terremoto de Barbablanca: a todo el que esté parado en el mismo piso, aunque no lo toque. Se brinca. */
const tiembla = (p, G, o) => Boolean(G.temblor) && p.pis >= 0 && o.pis === p.pis && abs(o.x - p.x) < G.temblor;
/** `p` le da a `o`. `f` = hacia dónde iba; `lejos` = fue con algo que voló, así que quien pega no se detiene. */
function dale(b, p, o, G, parte, carga, [x, y], { f = p.f, lejos = false } = {}) {
  const K = b.k, antes = o.e, Go = antes === "ataca" ? golpes(o)[o.a] : null, punta = quien(p).punta && G.con === "E" ? (parte === 2 ? quien(p).punta : 1) : 1, flojo = (parte === 1 && G.largo ? (quien(p).punta ? G.largo : 1 - (1 - G.largo) * 0.5) : 1) * punta, d = G.d * flojo * carga * K.dano * quien(p).dano;
  const est = Go ? (Go.a && o.t > Go.a ? "castigo" : "contra") : null, firme = Go?.aguanta && o.t >= Go.aguanta[0] && o.t <= Go.aguanta[1];
  o.pct = Math.round((o.pct + d) * 10) / 10; p.hizo += d; p.dio++; o.por = p.i; o.porN = b.n; if (!lejos) p.toco = true; if (G.quema) prende(b, o, p.i); if (G.seca) o.seco = b.n + G.seca;
  if (antes === "piedra" && d < 9) { o.pct = Math.round((o.pct - d * 0.5) * 10) / 10; p.hizo -= d * 0.5; o.hs = 2; if (!lejos) p.hs = Math.round(4 * K.pausa); apunta(b, "pega", p.i, { v: o.i, x, y, d: d * 0.5, D: 0, a: p.a, hs: 2, piedra: 1 }); return; } // a la piedra, los golpes chicos no le hacen casi nada
  if (G.engancha) { suelta(b, o); Object.assign(o, { vx: 0, vy: 0, lx: 0, ly: 0, a: null, b: null, rapido: false, st: 26, D: 0 }); pon(o, "aturde"); o.hs = 4; apunta(b, "pega", p.i, { v: o.i, x, y, d, D: 0, a: p.a, hs: 4 }); ataca(b, p, "llega"); p.meta = o.i; p.hs = 4; return; }
  if (G.tumba && !enAire(o) && !firme) { suelta(b, o); Object.assign(o, { vx: 0, lx: 0, ly: 0, a: null, b: null, st: 0 }); pon(o, "tirado"); o.t = -4; o.hs = p.hs = Math.round(8 * K.pausa); apunta(b, "pega", p.i, { v: o.i, x, y, d, D: 0, a: p.a, hs: 8, tumba: 1 }); return; }
  if (firme) { o.hs = 4; if (!lejos) p.hs = Math.round((6 + d * 0.5) * K.pausa); apunta(b, "pega", p.i, { v: o.i, x, y, d, D: 0, a: p.a, hs: 4, firme: 1 }); return; } // aguanta: le duele, pero no se mueve
  if (G.mal && antes !== "piedra" && o.inm <= b.n && abs(o.x) < MEDIO && o.y > -0.1) { suelta(b, o); Object.assign(o, { vx: 0, vy: 0, lx: 0, ly: 0, a: null, b: null, rapido: false, mal: G.mal[0], st: G.mal[1] }); pon(o, "piedra"); o.hs = 6; if (!lejos) p.hs = 6; apunta(b, "pega", p.i, { v: o.i, x, y, d, D: 0, a: p.a, hs: 6, mal: G.mal[0] }); return; }
  if (antes === "piedra") { o.mal = ""; o.inm = b.n + INMUNE; }
  suelta(b, o); let [dx, dy] = parte === 1 && G.alto?.length ? G.alto : G.dir; dx *= f; if (G.con === "G" || G.con === "B" || G.lados) dx = abs(dx) * signo(o.x - p.x || f); const D = ((G.b + (G.g * o.pct) / 100) * flojo * carga * K.empuje * EMPUJE * (antes === "piedra" ? 1.18 : 1)) / quien(o).peso, piso = !enAire(o);
  if (piso && dy < 0) dy = -dy * 0.8; dx += (o.c.x / 10) * 0.17; dy += (o.c.y / 10) * 0.17; const L = Math.sqrt(dx * dx + dy * dy) || 1; dx /= L; dy /= L; // la palanca cambia tantito tu vuelo
  o.lx = dx * D * (1 - VUELO); o.ly = dy * D * (1 - VUELO); o.vx = 0; o.vy = 0; o.D = D; o.st = Math.round(14 + D * 1.2); o.f = lejos && !G.voltea ? -f : signo(p.x - o.x || -p.f); o.a = null; o.b = null; o.rapido = false; o.br = Math.max(o.br, 1); o.coh = o.lado = o.esq = 1; pon(o, "aturde"); if (G.voltea) o.st = G.voltea;
  if (D > 1.6 || !piso) { o.pis = -1; if (piso) o.y += 0.02; } else o.ly = 0;
  let hs = Math.round((6 + d * 0.7) * K.pausa); const poco = G.con === "M" || G.cada; if (D > 9 && !(b.final && b.n - b.final.n < 150) && seVa(b, o)) { hs = FINAL; b.final = { n: b.n, i: p.i, v: o.i, x, y }; for (const q of b.p) q.hs = Math.max(q.hs, FINAL); apunta(b, "final", p.i, { v: o.i, x, y }); }
  o.hs = poco && hs !== FINAL ? 2 : hs; if (!lejos || hs === FINAL) p.hs = hs === FINAL ? hs : poco ? 1 : G.suelta ? 4 : hs; apunta(b, "pega", p.i, { v: o.i, x, y, d, D, a: p.a, hs, fino: parte === 2, est, ...(G.k ? { o: G.k } : {}), ...(punta > 1 ? { filo: 1 } : {}), ...(antes === "piedra" ? { rompio: 1 } : {}) });
  if (G.rebote && !lejos) { const [vx, vy] = G.rebote; p.hs = Math.min(p.hs, 6); p.pis = -1; p.vx = -p.f * vx + (p.c.x / 10) * 0.05; p.vy = vy; pon(p, "aire"); p.br = Math.max(p.br, 1); if (++p.reb < 3) p.lado = 1; } // Hancock te pisa y sale brincando
}
/** Lo que dura quemándose, y cada cuánto duele. */
export const ARDE = 180; const CADA = 20, QUEMA = 0.6;
/** Quemarse no se junta: otro fuego solo lo alarga, sin perder el compás (si no, parado en la lumbre dolería en cada cuadro). */
function prende(b, q, i) { q.ardeP = i; if (q.arde <= b.n) q.arde = b.n + ARDE; else while (q.arde - b.n <= ARDE - CADA) q.arde += CADA; }
/** ¿Con este golpe se acaba la pelea? Se lleva su vuelo hasta el final sin que toque nada: solo cuenta si era su última vida y nada más quedaban dos. */
function seVa(b, o) {
  if (o.v !== 1 || b.munecos.length || b.p.filter((p) => p.v > 0).length !== 2) return false;
  const p = { ...o, c: { x: 0, y: 0, h: 0 }, b: null, hs: 0, g: [] }, h = { n: b.n, k: b.k, o: [], p: b.p.map((q) => (q.i === o.i ? p : q)), ev: [], en: 0 };
  for (let i = 1; i < p.st; i++) { mueve(h, p); if (p.e !== "aturde") return false; if (abs(p.x) > FUERA.x || p.y > FUERA.arriba || p.y < FUERA.abajo) return true; } return false;
}

// ---------- Lo que vuela solo ----------
const nace = (b, p, k, x, y, v = TIROS[k].v * p.f, vy = 0) => { const T = TIROS[k], mios = b.o.filter((o) => o.i === p.i && o.k === k); if (mios.length >= T.solo) { const z = mios[0]; if (T.avisa) apunta(b, "apaga", p.i, { x: z.x, y: z.y, a: k }); b.o.splice(b.o.indexOf(z), 1); } b.o.push({ id: ++b.on, i: p.i, k, f: p.f, x, y, v, vy, t: 0, g: [] }); };
function tira(b, p, [, k, x, y]) {
  const T = TIROS[k]; for (const [dx, dy, vy = 0] of T.n ?? [[0, 0]]) { const lluvia = T.cielo ? ((p.car * 3) % 5) * T.cielo : 0; nace(b, p, k, p.x + (x + dx + lluvia) * p.f, p.y + y + dy, T.v * p.f, vy + (T.abanico ? (((p.car * 3) % 5) - 2) * T.abanico : 0)); }
  apunta(b, "tira", p.i, { a: k, x: p.x + x * p.f, y: p.y + y });
}
const quita = (b, o, k = "deshace", t = TIROS[o.k].truena) => { if (o.fin) return; o.fin = true; apunta(b, t ? "truena" : k, o.i, { x: o.x, y: o.y, a: o.k }); if (t) b.o.push({ id: ++b.on, i: o.i, k: t, f: o.f, x: o.x, y: o.y + (TIROS[o.k].piso ? 0.5 : 0), v: 0, vy: 0, t: 0, g: [] }); };
/** ¿Toca este cuerpo? `alto` = es más alto que ancho (un corte, un remolino). */
function alcanza(T, o, q) { const c = [q.x + 0, q.y + 0.9], dx = Math.max(0, abs(o.x - c[0]) - 0.45), alto = T.alto ?? 0, y = o.y + (T.piso ? alto : 0), dy = Math.max(0, abs(y - c[1]) - 0.85 - alto); return dx * dx + dy * dy < T.r * T.r; }
/** ¿Está adentro de una zona? De ancho `r` y de alto `alto`. */
const dentro = (T, o, q) => abs(q.x - o.x) < T.r + 0.3 && q.y < o.y + T.alto && q.y + 1.7 > o.y;
function vuelan(b) {
  for (const p of b.p) p.man = 0;
  for (const o of b.o) {
    const T = TIROS[o.k], p = b.p[o.i]; if (o.hs > 0) { o.hs--; continue; } o.t++; o.x += o.v; if (T.frena) o.v *= T.frena;
    if (T.piso) { const s = PISOS.find((s) => o.x >= s.x0 && o.x <= s.x1 && o.y >= s.y - 0.02 && o.y - s.y < 0.35); if (s) { o.y = s.y; o.vy = 0; } else { o.vy = Math.max(-0.3, o.vy - 0.02); const y0 = o.y; o.y += o.vy; const t = PISOS.find((s) => o.x >= s.x0 && o.x <= s.x1 && y0 >= s.y && o.y <= s.y); if (t) { o.y = t.y; o.vy = 0; } } }
    if (!T.piso && !T.espera && o.vy) o.y += o.vy;
    if (T.espera && !o.reg && o.t >= T.espera) { o.reg = o.t; o.g = []; }
    if (T.espera && !o.reg && o.t > 26) { o.v = 0; if (p.e === "fuera") o.reg = o.t; continue; } // la mano de Buggy se queda donde la mandó hasta que la llame
    if (o.reg) { // la mano de Buggy regresa a su dueño, esté donde esté
      const dx = p.x - o.x, dy = p.y + 1 - o.y, L = Math.sqrt(dx * dx + dy * dy) || 1, v = Math.min(0.62, 0.14 + (o.t - o.reg) * 0.035); if (L < 0.9 || p.e === "fuera") { o.fin = true; apunta(b, "vuelve", o.i, { x: o.x, y: o.y }); continue; } o.v = (dx / L) * v; o.vy = (dy / L) * v; o.y += o.vy;
    }
    if ((o.t >= T.vida && !o.reg) || abs(o.x) > FUERA.x || o.y < FUERA.abajo || (!T.piso && !T.espera && !T.sola && o.y < 0 && o.y > -GRUESO && abs(o.x) < MEDIO)) { quita(b, o, "apaga"); continue; }
    if (T.cada && o.t % T.cada === 0) o.g = []; if (o.fin || (T.arma && o.t < T.arma)) continue;
    if (T.zona) { for (const q of b.p) { if (q === p || q.inv > b.n || QUIETO.has(q.e) || !dentro(T, o, q)) continue; if (T.zona === "quema") { if (q.arde <= b.n) apunta(b, "prende", o.i, { v: q.i, x: q.x, y: q.y }); prende(b, q, o.i); } else q.pesa = b.n + 2; } continue; }
    if (T.sola || T.fragil || (T.espera && !o.reg && Math.abs(o.v) < 0.05)) continue;
    for (const q of b.p) {
      if (q === p || o.g.includes(q.i) || q.inv > b.n || (QUIETO.has(q.e) && q.e !== "orilla" && q.e !== "sube") || (q.e === "esquiva" && q.t >= 3 && q.t <= 24) || !alcanza(T, o, q)) continue;
      if (T.truena) { quita(b, o); break; } // una bomba no pega: truena
      const G = { ...T, alto: null, k: o.k }, Gq = q.e === "ataca" ? golpes(q)[q.a] : null; o.g.push(q.i);
      if (q.e === "escudo") { if (q.t <= ESCUDO.perfecto) { apunta(b, "perfecto", q.i, { x: o.x, y: o.y }); q.hs = 4; } else { q.esc -= T.d * 1.1; q.vx = signo(o.v || 1) * (0.04 + T.d * 0.008); q.hs = Math.round(2 + T.d * 0.35); if (q.esc <= 0) rompe(b, q); else apunta(b, "escudo", q.i, { x: o.x, y: o.y, d: T.d }); } if (!T.queda) quita(b, o); break; }
      if (Gq?.rebota && q.t >= Gq.rebota[0] && q.t <= Gq.rebota[1]) { o.i = q.i; o.v = -o.v * 1.15; o.f = -o.f; o.t = 0; o.g = []; apunta(b, "perfecto", q.i, { x: o.x, y: o.y }); break; }
      if (Gq?.contra && q.t >= Gq.contra[0] && q.t <= Gq.contra[1]) { contesta(b, q, signo(o.x - q.x || -o.f), T.d); quita(b, o); break; }
      dale(b, p, q, G, 2, 1, [(o.x + q.x) / 2, (o.y + q.y + 1) / 2], { f: T.centro ? signo(q.x - o.x || o.f) : signo(o.v || o.f), lejos: true }); if (!T.queda) { quita(b, o); break; }
    }
  }
  // Lo que se les puede pegar: patear la bomba (ya es de quien la pateó) y romper el espejo
  for (const o of b.o) { const T = TIROS[o.k]; if (o.fin || !(T.patea || T.fragil)) continue; for (const p of b.p) { if (p.e !== "ataca" || p.hs > 0 || (T.fragil && p.i === o.i) || (o.pat === p.i && b.n - o.patN < 20)) continue; const G = golpes(p)[p.a]; if (!G.de || p.t < G.de || p.t > G.a) continue; const [mx, my] = punoDe(p, G, p.t), ax = p.x + mx * p.f - o.x, ay = p.y + my - o.y - (T.piso ? 0.4 : 0), R = G.r + T.r + 0.25, cerca = (o.x - p.x) * p.f > -0.3 && (o.x - p.x) * p.f < mx + 0.4 && abs(p.y + 0.5 - o.y) < 1; if (ax * ax + ay * ay > R * R && !(cerca && "RLEP".includes(G.con[0]))) continue; if (T.fragil) { quita(b, o, "espejo"); break; } o.i = p.i; o.f = p.f; o.v = p.f * 0.36; o.t = Math.min(o.t, T.vida - 50); o.pat = p.i; o.patN = b.n; o.g = []; apunta(b, "patea", p.i, { x: o.x, y: o.y }); break; } }
  // Las luciérnagas de Ace truenan con su propio fuego
  for (const o of b.o) { const T = TIROS[o.k]; if (!T.prende || o.fin || o.t < T.arma) continue; const p = b.p[o.i], G = p.e === "ataca" ? golpes(p)[p.a] : null; let si = b.o.some((z) => z.i === o.i && (TIROS[z.k].quema || TIROS[z.k].fuego) && !z.fin && z !== o && !TIROS[z.k].prende && abs(z.x - o.x) < 0.6 + TIROS[z.k].r && abs(z.y - o.y) < 0.6 + TIROS[z.k].r); if (!si && G?.fuego && G.de && p.t >= G.de && p.t <= G.a) { const [mx, my] = puno(G, p.t), dx = p.x + mx * p.f - o.x, dy = p.y + my - o.y, R = G.r + T.r; si = dx * dx + dy * dy < R * R; } if (si) quita(b, o, "deshace", T.prende); }
  for (const o of b.o) if (o.k === "mano" && !o.fin) b.p[o.i].man = 1;
  // Si chocan dos de gente distinta, gana el más fuerte; iguales, se deshacen los dos.
  for (const o of b.o) for (const q of b.o) { if (o.id >= q.id || o.i === q.i || o.fin || q.fin) continue; const A = TIROS[o.k], B = TIROS[q.k]; if (A.zona || B.zona || A.sola || B.sola || (A.fragil && B.fragil)) continue; const R = A.r + B.r, dx = o.x - q.x, dy = o.y - q.y; if (dx * dx + dy * dy < R * R) { if (A.fuerza <= B.fuerza) quita(b, o); if (B.fuerza <= A.fuerza) quita(b, q); } }
  if (b.o.some((o) => o.fin)) b.o = b.o.filter((o) => !o.fin);
}
/** La contra de Mihawk: paró el golpe y contesta; mientras más fuerte venía, más fuerte sale. */
function contesta(b, p, lado, d) { p.f = lado; apunta(b, "perfecto", p.i, { x: p.x + lado * 0.6, y: p.y }); ataca(b, p, "replica"); p.car = Math.min(60, Math.round(d * 4)); p.inv = b.n + 12; p.hs = 8; }
function pelea(b) {
  const L = [];
  for (const p of b.p) { if (p.e !== "ataca" || p.hs > 0) continue; const G = golpes(p)[p.a]; if (!G.de || p.t < G.de || p.t > G.a) continue; for (const o of b.p) { if (o === p || p.g.includes(o.i) || o.inv > b.n || QUIETO.has(o.e) && o.e !== "orilla" && o.e !== "sube" || (o.e === "esquiva" && o.t >= 3 && o.t <= 24) || o.e === "fuera") continue; if (G.mira && o.f !== signo(p.x - o.x)) { if (!p.g.includes(-1 - o.i) && toca(p, G, o)) { p.g.push(-1 - o.i); apunta(b, "nomira", p.i, { v: o.i }); } continue; } const s = toca(p, G, o) || (tiembla(p, G, o) ? 3 : 0); if (s) L.push([p, o, G, s]); } }
  for (const [p, o, G, z] of L) {
    const s = z === 3 ? 1 : z, [mx, my] = punoDe(p, G, p.t), x = z === 3 ? o.x : (p.x + mx * p.f + o.x) / 2, y = z === 3 ? o.y + 0.3 : (p.y + my + o.y + 1) / 2; const agarre = p.a === "agarra" || G.agarre; if (o.e === "preso" && agarre) continue; p.g.push(o.i);
    if (agarre) { if (G.agarre && G.seca && o.seco > b.n) { if (!p.toco) apunta(b, "resbala", p.i, { v: o.i }); p.toco = true; continue; } if (p.con >= 0 || o.con >= 0 || (enAire(o) && !G.agarre) || o.e === "orilla" || o.e === "sube" || p.e !== "ataca") continue; p.con = o.i; o.con = p.i; o.vx = o.lx = 0; o.vy = o.ly = 0; pon(o, "preso"); if (enAire(p)) ataca(b, p, "tiraA"); else pon(p, "tiene"); p.car = 0; p.vx *= 0.3; if (G.seca) o.seco = b.n + G.seca; apunta(b, "agarra", p.i, { v: o.i, ...(G.seca ? { seca: 1 } : {}) }); continue; }
    if (o.e === "escudo") {
      if (o.t <= ESCUDO.perfecto) { p.hs = 22; o.hs = 5; apunta(b, "perfecto", o.i, { x, y }); continue; }
      o.esc -= G.d * 1.1 * (1 + p.car / 100); o.vx = signo(o.x - p.x || p.f) * (0.05 + G.d * 0.011); o.hs = Math.round(3 + G.d * 0.5); p.hs = Math.round(3 + G.d * 0.35); if (o.esc <= 0) rompe(b, o); else apunta(b, "escudo", o.i, { x, y, d: G.d }); continue;
    }
    const Go = o.e === "ataca" ? golpes(o)[o.a] : null;
    if (Go?.rebota && o.t >= Go.rebota[0] && o.t <= Go.rebota[1] && !G.rebota) { o.pct += G.d * 0.5; dale(b, o, p, Go, 2, 1, [x, y]); o.g.push(p.i); continue; } // en el globo de Luffy todo rebota
    if (Go?.contra && o.t >= Go.contra[0] && o.t <= Go.contra[1]) { p.hs = 14; contesta(b, o, signo(p.x - o.x || o.f), G.d); continue; }
    const carga = 1 + (G.carga || p.a === "replica" ? (p.car / CARGA) * 0.4 : 0); dale(b, p, o, G, s, carga, [x, y]);
  }
}

/** Un cuadro completo. `q` = lo que se tocó justo en él. */
export function paso(b, q = []) {
  b.n++; for (const x of q) entra(b, x); if (b.fin) return b; if (b.final && b.n - b.final.n < FINAL) { for (const p of b.p) if (p.hs > 0) p.hs--; return b; }
  for (const p of b.p) { if (p.hs > 0) { p.hs--; if (p.b) p.b.n++; continue; } actua(b, p); mueve(b, p); }
  pelea(b); if (b.final?.n !== b.n) vuelan(b); for (const p of b.p) if (p.arde > b.n && (p.arde - b.n) % CADA === 0 && p.e !== "fuera" && p.inv <= b.n) { p.pct = Math.round((p.pct + QUEMA) * 10) / 10; const q = b.p[p.ardeP]; if (q) q.hizo += QUEMA; }
  // Parados en el piso no se enciman.
  for (let i = 0; i < b.p.length; i++) for (let j = i + 1; j < b.p.length; j++) { const p = b.p[i], o = b.p[j]; if (p.pis < 0 || p.pis !== o.pis || p.con === j || p.hs || o.hs || "rueda" === p.e || "rueda" === o.e) continue; const d = o.x - p.x; if (abs(d) < 0.7) { const s = (0.7 - abs(d)) * 0.16 * signo(d || 1), A = suelo(b, p.pis); if (!A) continue; p.x = Math.max(A.x0, Math.min(A.x1, p.x - s)); o.x = Math.max(A.x0, Math.min(A.x1, o.x + s)); } }
  for (const p of b.p) if (p.e !== "fuera" && p.e !== "espera" && (abs(p.x) > FUERA.x || p.y > FUERA.arriba && p.e === "aturde" || p.y < FUERA.abajo)) {
    suelta(b, p); const fue = p.por >= 0 && b.n - p.porN < 480 ? p.por : -1; if (fue >= 0) b.p[fue].saco++; if (b.munecos.includes(p.i)) p.v = b.vidas; else if (--p.v <= 0) p.cayo = b.n; apunta(b, "fuera", p.i, { por: fue, x: Math.max(-FUERA.x, Math.min(FUERA.x, p.x)), y: Math.max(FUERA.abajo, Math.min(FUERA.arriba, p.y)) }); pon(p, "fuera"); p.hs = 0; p.por = -1; p.b = null;
  }
  if (b.munecos.length) return b; const vivos = b.p.filter((p) => p.v > 0), mas = vivos.reduce((a, p) => Math.max(a, p.v), 0), iguales = vivos.filter((p) => p.v === mas);
  if (vivos.length > 1 && b.n >= b.lim && !b.sub && iguales.length > 1) subita(b, iguales); else if (vivos.length <= 1 || b.n >= b.lim) b.fin = { n: b.n, gana: orden(b)[0] };
  return b;
}
/** Se acabó el tiempo y van iguales: solo ellos, con una vida y 150 %, así que el primer golpe bueno decide. */
export const SUBITA = { pct: 150, dura: 45 };
function subita(b, van) {
  b.sub = b.n; b.lim = b.n + SUBITA.dura * 60; b.o = []; b.final = null;
  for (const p of b.p) { const sigue = van.includes(p), { v, c, hizo, saco, dio, cayo, resto } = p; if (!sigue && v <= 0) continue; Object.assign(p, nuevo(p.i, SALIDAS[p.i] * 0.7, p.q), { v: sigue ? 1 : 0, c, hizo, saco, dio, cayo: sigue ? cayo : b.n, resto: sigue ? resto : v, pct: sigue ? SUBITA.pct : p.pct, y: 9.4, pis: -1 }); pon(p, sigue ? "espera" : "fuera"); }
  apunta(b, "subita", van[0].i);
}
/** Cómo van, del primero al último: más vidas, quien cayó después, menos golpeado, a cuántos sacó. Nunca hay empate. */
export const orden = (b) => [...b.p].sort((x, y) => y.v - x.v || y.cayo - x.cayo || y.resto - x.resto || x.pct - y.pct || y.saco - x.saco || y.hizo - x.hizo || x.i - y.i).map((p) => p.i);
/** Lleva `b0` hasta el cuadro `n` con lo que se tocó (`q`, en orden). No toca lo que recibe: así la sala y cada teléfono sacan la misma cuenta. */
export function cuenta(b0, q, n) { const b = structuredClone(b0); let j = 0; while (j < q.length && q[j].n <= b.n) j++; while (b.n < n) { const hoy = []; while (j < q.length && q[j].n <= b.n + 1) hoy.push(q[j++]); paso(b, hoy); } return b; }
