// Reglas de «La ruta del Grand Line» (dueño 2027-01-02: pidió juegos «más pesados, como el Smash y el Mario Kart» y aprobó este: un tablero donde cada ronda se juega uno de sus juegos), sin nada de dibujo.
// Las usan la sala (cloudflare-juegos/) y la prueba del teléfono. Es la mecánica de los juegos de tablero con minijuegos; el mapa, los personajes, los objetos y los nombres son de One Piece.
//   · Cada ronda: a cada quien le toca su turno (dado, caminar, lo que haya en la casilla) y luego TODOS juegan uno de los juegos de Ohara, corto. Ganarlo da oro.
//   · Con `PRECIO` de oro, Robin te lee el Poneglyph al pasar por ahí; luego aparece en otra isla. Gana quien tenga más Poneglyphs; con los mismos, quien tenga más oro.
//   · Cómo se friega: Perona roba oro o Poneglyphs, la bomba de Buggy, el rayo de Foxy, el cambio de lugar de Law, la tormenta de Alabasta y los duelos.
//   · Para que no decida la suerte: ganar juegos es lo que más oro da, el último lugar escoge a qué se juega y quien más juegos ganó se lleva un Poneglyph al final (se sabe desde el principio).
//   · El último tercio (máximo tres rondas) es el Nuevo Mundo: todo el oro vale doble.
//
// EL JUEGO DE LA RONDA CORRE AQUÍ ADENTRO: `s.juego.s` es el estado completo de ese juego y estas reglas le pasan el reloj, las jugadas y lo que ve cada quien (`conJuegos(GAMES)`, GAMES = las reglas de todos). Nadie
// cambia de sala ni de conexión: el teléfono abre la página de ese juego encima del tablero y ésta habla con él (motor/sala.js, `desdeElTablero`).
//   · A quién le toca jugar: `quien` = los lugares del tablero que juegan, en orden; `col` = qué color o lugar de equipo lleva cada uno. En un duelo juegan dos y los demás miran.
//
// El teléfono manda { k: turno, … }: { d: 1 } tira · { u: objeto, a: a quién, n: qué número } usa un objeto · { o: cuál } escoge (camino, tienda, Perona, duelo, juego) ·
// { l: 1 } ya cargó el juego · { j: jugada } una jugada del juego de la ronda.
// El azar (`rng`, `bolsa`) y lo secreto de cada juego NUNCA salen en `view`.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
import { JUEGOS, duelos, salen } from "./ruta-juegos.js";
import { LUGARES, NODOS, REGRESA, SUBE, dePaso, pasos } from "./ruta-mapa.js";

export const KEY = "ruta", MIN = 2, MAX = 8;
/** La entrada: el mar y las islas · Roger · tres jugadas de muestra. */
export const TOMAS = { lugar: 4600, roger: 5200, muestra: 10_200 }, INTRO = TOMAS.lugar + TOMAS.roger + TOMAS.muestra;
export const PRECIO = 20, EMPIEZA = 10, CARGA = 3, CASILLA = 3, NUEVO = 3, ROBO = 5, ROBA_PON = 40, DOS = 5, APUESTA = 10, BOMBA = 8, ARENA = 3, CAMPANA = 10;
/** Lo que da ganar el juego de la ronda, por lugar, según cuántos son. En equipos y contra el jefe: `GANAN` a cada quien del lado que gana y `PIERDEN` a los demás. */
export const PREMIO = { 2: [10, 4], 3: [10, 6, 3], 4: [10, 7, 4, 2], 5: [10, 7, 5, 3, 2], 6: [10, 8, 6, 4, 3, 2], 7: [10, 8, 6, 5, 4, 3, 2], 8: [10, 8, 7, 6, 5, 4, 3, 2] }, GANAN = 10, PIERDEN = 3;
/** Los objetos: lo que cuestan en la tienda de Nami y si se escoge a alguien. */
export const OBJETOS = { doble: { $: 5 }, lento: { $: 4, a: 1 }, bomba: { $: 5 }, justo: { $: 9, n: 1 }, room: { $: 10, a: 1 }, burst: { $: 18 } };
export const OFRECE = ["doble", "lento", "bomba", "justo", "room", "burst"];
/** ms. `PASO` = de una casilla a otra. */
export const PASO = 340, T = { orden: 7000, ordena: 3600, ronda: 2500, nuevo: 4800, dado: 1500, usa: 2300, compra: 5600, cae: 1700, evento: 3900, roba: 3400, sortea: 2600, anuncia: 4600, espera: 15_000, podio: 7000, reparte: 4600, cuenta: 11_500 };
/** Segundos para decidir, por dificultad. */
export const NIVEL = { 1: { tira: 15_000, elige: 13_000 }, 2: { tira: 11_000, elige: 10_000 }, 3: { tira: 8000, elige: 7500 }, 4: { tira: 5500, elige: 5500 } };
/** Lo que escoge el dueño; el primero es el normal. Los mismos valores que RUTA_OPTIONS (lib/chests/rules.ts). */
export const ESCOGE = { rondas: [6, 4, 8, 10, 12, 15], cortos: [0, 1], entradas: [1, 0], ultimo: [1, 0], premio: [1, 0], duelos: [1, 0] };

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const azar = (s, n) => Math.floor(next(s) * n), uno = (s, l) => l[azar(s, l.length)], revuelve = (s, l) => { for (let i = l.length - 1; i > 0; i--) { const j = azar(s, i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; s.k += 1; };
/** Cuántas rondas del final son el Nuevo Mundo: una de cada tres, máximo `NUEVO`. */
export const nuevas = (s) => Math.min(NUEVO, Math.max(1, Math.round(s.rondas / 3)));
/** ¿Todo vale doble? */
export const doble = (s) => s.ronda > s.rondas - nuevas(s) && s.ronda > 0;
/** Cuántos pasos le faltan a esa casilla para el Poneglyph más cercano. */
export const faltaPara = (s, n) => Math.min(...s.pon.map((q) => pasos(n, q)));
/** Cómo van: más Poneglyphs, luego más oro, luego más juegos ganados. */
export const orden = (s) => s.players.map((p, i) => [p, i]).sort(([a, i], [b, j]) => b.pon - a.pon || b.oro - a.oro || b.gano - a.gano || b.pasos - a.pasos || i - j).map(([, i]) => i);
/** El lugar en que va cada quien (1, 2, 2, 4…): con lo mismo, el mismo. */
export const lugares = (s) => s.players.map((p) => 1 + s.players.filter((q) => q.pon > p.pon || (q.pon === p.pon && q.oro > p.oro)).length);
/** De quién es el turno (−1 = de nadie). */
export const turno = (s) => (s.tur >= 0 && s.tur < s.orden.length ? s.orden[s.tur] : -1);
/** Lo que alguien puede escoger ahorita: { i: quién, ops } o null. */
export const escoge = (s) => (["cruce", "tienda", "perona", "reta", "elige"].includes(s.phase) ? s.op : null);

/**
 * `k` = cambia con cada cosa que pasa: una jugada de antes no cuenta en la siguiente · `tur` = a quién le toca, en `orden` · `pon` = en qué casillas hay Poneglyph (uno; dos desde `DOS` personas; `antes` = dónde estaba el que acaban de leer) · `dado` = { v: lo que salió, n: cuánto camina } ·
 * `faltan` = pasos que le quedan · `rama` = el camino que escogió · `via` = por dónde va caminando · `op` = lo que alguien está escogiendo · `ef` = lo que está pasando (para verlo) · `lista` = los tres juegos de esta ronda ·
 * `juego` = el que se juega: { id, key, quien, col, duelo, apuesta, s, places } · `listos` = a quién ya le cargó · `bombas` = [{ n, i }] · `usados` = los que ya salieron · `retado` = ya hubo duelo en esta ronda ·
 * `toques` = jugadas en esta ronda: si nadie toca nada, se acaba.
 * De cada quien: `oro`, `pon`, `ob` objetos, `gano` juegos, `pasos`, `mal` maldades, `robo` oro que les quitó a otros, `duel` duelos ganados · `uso` ya usó objeto en este turno · `lento` el rayo de Foxy · `aus` turnos sin tocar.
 */
export function conJuegos(GAMES) {
  const R = (s) => GAMES[s.juego.key];
  /** El lugar que alguien del tablero tiene en el juego de la ronda (−1 = solo mira). */
  const adentro = (s, seat) => (s.juego ? s.juego.quien.indexOf(seat) : -1);

  function create(count, seed, now, options) {
    const de = (k) => (ESCOGE[k].includes(options?.[k]) ? options[k] : ESCOGE[k][0]), level = NIVEL[options?.level] ? options.level : 2;
    const s = { phase: "intro", at: now, until: now + INTRO, level, over: false, wait: 0, k: 1, rng: seed >>> 0, bolsa: [], usados: [], ronda: 0, rondas: de("rondas"), cortos: de("cortos"), entradas: de("entradas"), ultimo: de("ultimo"), premio: de("premio"), duelos: de("duelos"),
      orden: [], tur: -1, pon: [], antes: -1, dado: null, faltan: 0, rama: null, via: [], de: 0, op: null, ef: null, lista: [], juego: null, listos: [], bombas: [], retado: false, toques: 0, ids: 0, sale: [], extra: [], col: Array.isArray(options?.lugares) && options.lugares.length === count ? options.lugares : Array.from({ length: count }, (_, i) => i),
      players: Array.from({ length: count }, () => ({ oro: EMPIEZA, pon: 0, n: 0, ob: [], gano: 0, pasos: 0, mal: 0, robo: 0, duel: 0, uso: false, lento: false, aus: 0 })) };
    s.pon = [uno(s, LUGARES.filter((n) => pasos(0, n) >= 6 && pasos(0, n) <= 14))]; if (count >= DOS) s.pon.push(uno(s, LUGARES.filter((n) => NODOS[n].isla !== NODOS[s.pon[0]].isla && pasos(0, n) > 8))); s.sale = revuelve(s, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).slice(0, count); return s;
  }

  // ---------- Rondas y turnos ----------
  function saca(s) { // tres juegos distintos, sin repetir hasta que ya salieron todos
    const pool = salen(s.players.length, s.cortos === 1).filter((k) => GAMES[k]); const l = []; let eq = 0;
    for (let v = 0; l.length < Math.min(3, pool.length) && v < 200; v++) { if (!s.bolsa.some((k) => !l.includes(k))) s.bolsa.push(...revuelve(s, pool.filter((k) => !l.includes(k)))); const k = s.bolsa.shift(); if (l.includes(k) || !pool.includes(k)) continue; if (JUEGOS[k].e && eq) { s.bolsa.push(k); continue; } if (JUEGOS[k].e) eq++; l.push(k); } return l;
  }
  function ronda(s, now) {
    if (s.ronda && !s.toques) return termina(s, now); s.ronda += 1; if (s.ronda > s.rondas) return termina(s, now); s.toques = 0; s.tur = -1; s.retado = false; s.ef = null; s.juego = null; s.lista = saca(s);
    return s.ronda === s.rondas - nuevas(s) + 1 && s.ronda > 1 ? pasa(s, "nuevo", now, T.nuevo) : pasa(s, "ronda", now, T.ronda);
  }
  function sigue(s, now) {
    s.op = s.ef = s.dado = null; s.via = []; s.faltan = 0; s.rama = null; if (s.juego) s.juego = null; s.tur += 1; const i = turno(s); if (i < 0) { s.tur = s.orden.length; return escogeJuego(s, now); }
    s.players[i].uso = false; tira(s, now);
  }
  function tira(s, now) { const p = s.players[turno(s)]; s.ef = null; pasa(s, "tira", now, p.aus ? 1600 : NIVEL[s.level].tira); }
  function lanza(s, now, v) { const p = s.players[turno(s)]; s.dado = { v, n: v.reduce((a, b) => a + b, 0), par: v.length > 1 && v[0] === v[1] }; if (s.dado.par) p.oro += 10; s.faltan = s.dado.n; p.lento = false; s.mas = 1; pasa(s, "dado", now, T.dado); }
  const d10 = (s) => 1 + azar(s, 10);
  function dadoNormal(s, now) { const p = s.players[turno(s)]; lanza(s, now, p.lento ? [1 + azar(s, 3)] : s.mas === 2 ? [d10(s), d10(s)] : [d10(s)]); }

  // ---------- Caminar ----------
  const caro = (s, p) => p.oro >= PRECIO, cabe = (p) => p.ob.length < CARGA;
  /** De quién se puede robar con Perona. */
  const robables = (s, i) => { const p = s.players[i], l = []; if (p.oro >= ROBO) s.players.forEach((q, j) => { if (j === i) return; if (q.oro > 0) l.push({ a: j, q: "oro", $: ROBO }); if (q.pon > 0 && p.oro >= ROBA_PON) l.push({ a: j, q: "pon", $: ROBA_PON }); }); return l; };
  function camina(s, now) {
    const i = turno(s), p = s.players[i], via = []; let en = p.n, alto = null; s.op = s.ef = null;
    while (s.faltan > 0) {
      const sig = NODOS[en].sig; if (sig.length > 1 && s.rama === null) { alto = "cruce"; break; } const n = sig[sig.length > 1 ? s.rama : 0]; s.rama = null; via.push(n); en = n; if (!dePaso(n)) s.faltan -= 1;
      if (s.pon.includes(n) && caro(s, p)) { alto = "compra"; break; } if (NODOS[n].t === "T" && cabe(p) && p.oro >= OBJETOS.lento.$) { alto = "tienda"; break; } if (NODOS[n].t === "P" && robables(s, i).length) { alto = "perona"; break; }
    }
    s.de = p.n; s.via = via; s.alto = alto; p.n = en; p.pasos += via.filter((n) => !dePaso(n)).length; if (!via.length) return llega(s, now); pasa(s, "camina", now, via.length * PASO + 160);
  }
  const tiempo = (s, i) => (s.players[i].aus ? 900 : NIVEL[s.level].elige);
  function llega(s, now) {
    const i = turno(s), p = s.players[i], alto = s.alto; s.alto = null; s.via = [];
    if (alto === "cruce") { const ops = NODOS[p.n].sig.map((n) => ({ n, f: faltaPara(s, n) + 1 })); s.op = { i, ops, def: ops[0].f <= ops[1].f ? 0 : 1 }; return pasa(s, "cruce", now, tiempo(s, i)); }
    if (alto === "compra") return compra(s, now);
    if (alto === "tienda") { s.op = { i, ops: OFRECE.filter((o) => OBJETOS[o].$ <= p.oro), def: -1 }; return pasa(s, "tienda", now, tiempo(s, i)); }
    if (alto === "perona") { s.op = { i, ops: robables(s, i), def: -1 }; return pasa(s, "perona", now, tiempo(s, i)); }
    return cae(s, now);
  }
  function compra(s, now) {
    const i = turno(s), p = s.players[i]; p.oro -= PRECIO; p.pon += 1; const x = s.pon.indexOf(p.n); s.antes = p.n; const otros = LUGARES.filter((n) => !s.pon.includes(n)), lejos = (m) => otros.filter((n) => s.pon.every((q) => NODOS[n].isla !== NODOS[q].isla) && pasos(p.n, n) >= m && !s.players.some((q) => q.n === n)), l = lejos(8).length ? lejos(8) : lejos(4).length ? lejos(4) : otros;
    s.pon[x] = uno(s, l); s.ef = { k: "pon", i, de: s.antes, a: s.pon[x] }; pasa(s, "compra", now, T.compra);
  }
  const da = (s, i, n) => { const p = s.players[i], v = Math.max(-p.oro, n); p.oro += v; return v; };
  function regala(s, i) { const p = s.players[i]; if (!cabe(p)) return null; const o = uno(s, ["doble", "doble", "lento", "lento", "bomba", "bomba", "justo", "room"]); p.ob.push(o); return o; }
  const quieto = (s) => s.players.map((p) => p.n);
  /** Lo que hay en la casilla donde se acabó el turno. */
  function cae(s, now) {
    const i = turno(s), p = s.players[i], n = p.n, x = doble(s) ? 2 : 1, b = s.bombas.findIndex((q) => q.n === n && q.i !== i);
    if (b >= 0) { const { i: de } = s.bombas.splice(b, 1)[0], v = -da(s, i, -BOMBA); s.players[de].oro += v; s.players[de].mal += 1; s.players[de].robo += v; s.ef = { k: "bomba", i, de, v, n }; return pasa(s, "cae", now, T.roba); }
    const t = NODOS[n].t;
    if (t === "D" && s.duelos && !s.retado && s.players.length > 1) { s.op = { i, ops: s.players.flatMap((_, j) => (j === i ? [] : [j])), def: 0 }; const l = s.op.ops.map((j) => s.players[j].oro); s.op.def = l.indexOf(Math.max(...l)); return pasa(s, "reta", now, tiempo(s, i)); }
    if (t === "R") { s.ef = { k: "menos", i, v: -da(s, i, -CASILLA * x) }; return pasa(s, "cae", now, T.cae); }
    if (t === "C") { const o = regala(s, i); s.ef = o ? { k: "cofre", i, o } : { k: "mas", i, v: da(s, i, CASILLA * x) }; return pasa(s, "cae", now, o ? T.cae + 700 : T.cae); }
    if (t === "E") return evento(s, now, i, n, x);
    s.ef = { k: "mas", i, v: da(s, i, CASILLA * x) }; pasa(s, "cae", now, T.cae);
  }
  /** Cada isla hace lo suyo. `mov` = [quién, de, a] para verlo. */
  function evento(s, now, i, n, x) {
    const antes = quieto(s), isla = NODOS[n].isla, p = s.players[i], ef = { k: isla, i, n };
    if (isla === "drum") { ef.o = regala(s, i); ef.v = da(s, i, 5 * x); }
    else if (isla === "alabasta") { ef.v = 0; ef.l = s.players.map((_, j) => { if (j === i) return 0; const v = -da(s, j, -ARENA * x); ef.v += v; return v; }); p.oro += ef.v; p.robo += ef.v; p.mal += 1; }
    else if (isla === "jaya") { p.n = SUBE; ef.v = da(s, i, 5 * x); }
    else if (isla === "cielo") ef.v = da(s, i, CAMPANA * x);
    else if (isla === "water") { for (const q of s.players) if (NODOS[q.n].isla === "water") q.n = REGRESA; }
    else if (isla === "thriller") { p.lento = true; ef.v = -da(s, i, -2 * x); }
    else { let en = p.n; for (let j = 0; j < 4; j++) { en = NODOS[en].sig[0]; if (dePaso(en)) j--; } p.n = en; ef.v = da(s, i, 3 * x); }
    ef.mov = s.players.flatMap((q, j) => (q.n !== antes[j] ? [[j, antes[j], q.n]] : [])); s.ef = ef; pasa(s, "evento", now, T.evento);
  }

  // ---------- El juego de la ronda ----------
  function escogeJuego(s, now) {
    s.op = s.ef = null; const l = s.lista; if (!l.length) return ronda(s, now);
    if (s.ultimo && l.length > 1) { const i = orden(s).at(-1); s.op = { i, ops: l, def: azar(s, l.length) }; return pasa(s, "elige", now, s.players[i].aus ? 2200 : NIVEL[s.level].elige); }
    s.ef = { k: "sorteo", x: azar(s, l.length) }; pasa(s, "sortea", now, T.sortea);
  }
  function anuncia(s, now, key, quien, duelo = null) {
    const j = JUEGOS[key], n = s.players.length; let col;
    if (!quien) quien = s.players.map((_, i) => i); col = quien.map((i) => s.col[i]); // su mismo color
    if (j.e === "equipos") col = revuelve(s, quien.map((_, i) => i)); // otros equipos cada vez
    if (j.e === "jefe") { const jefe = orden(s)[0]; col = quien.map((i) => (i === jefe ? 0 : i < jefe ? i + 1 : i)); } // el lugar más chico es el jefe
    s.op = s.ef = null; s.juego = { id: (s.ids += 1), key, quien, col, n, duelo, places: null, s: null, da: null, v1: !s.usados.includes(key) }; if (!s.usados.includes(key)) s.usados.push(key); s.listos = [];
    const g = s.juego; g.o = { level: s.level, ...(g.key === "dice" ? { mode: ["facil", "normal", "dificil", "extremo"][s.level - 1] } : {}), ...j.o, sac: { on: false }, lugares: g.col }; g.seed = Math.floor(next(s) * 2 ** 32) >>> 0; g.previo = GAMES[key].previo?.(g.o, g.seed);
    pasa(s, "anuncia", now, T.espera);
  }
  function juega(s, now) {
    const g = s.juego, G = R(s), j = JUEGOS[g.key], antes = s.entradas && g.v1 ? 0 : Math.max(0, (G.INTRO ?? 0) - 3400); pasa(s, "juego", now, 0);
    g.s = G.create(g.quien.length, g.seed, now - antes, g.o); g.de = now;
  }
  /** Ya hay lugares: se ve su podio un momento. Lo que gana cada quien se reparte al volver al tablero. */
  function acabo(s, now) {
    const g = s.juego, G = R(s), j = JUEGOS[g.key], x = doble(s) ? 2 : 1, pl = G.places(g.s).filter((p) => g.quien[p.seat] !== undefined); g.places = pl; const por = {};
    if (g.duelo) { const a = pl.find((p) => p.place === 1).seat, gana = g.quien[a], pierde = g.quien[1 - a]; por[gana] = g.duelo.v; por[pierde] = -g.duelo.v; s.players[gana].duel += 1; }
    else if (j.e === "jefe") { const jefe = g.quien[g.col.indexOf(Math.min(...g.col))], ganaJefe = g.quien[pl.find((p) => p.place === 1).seat] === jefe; for (const p of pl) { const i = g.quien[p.seat]; por[i] = (ganaJefe ? (i === jefe ? GANAN + 5 : PIERDEN) : p.place === 1 ? GANAN : i === jefe ? PIERDEN : 5) * x; if (p.place === 1) s.players[i].gano += 1; } }
    else if (j.e === "equipos") for (const p of pl) { const i = g.quien[p.seat]; por[i] = (p.place === 1 ? GANAN : PIERDEN) * x; if (p.place === 1) s.players[i].gano += 1; }
    else pl.forEach((p, q) => { const i = g.quien[p.seat]; por[i] = (PREMIO[g.quien.length]?.[Math.max(0, (p.place ?? q + 1) - 1)] ?? 2) * x; if (p.place === 1) s.players[i].gano += 1; });
    g.da = s.players.map((_, i) => por[i] ?? 0); pasa(s, "podio", now, T.podio);
  }
  function reparte(s, now) { const g = s.juego; g.s = null; s.ef = { k: g.duelo ? "duelo" : "premios", l: g.da, key: g.key, places: g.places.map((p) => [g.quien[p.seat], p.place]) }; g.da.forEach((v, i) => da(s, i, v)); if (g.duelo) { const i = g.da.findIndex((v) => v > 0); if (i >= 0) { s.players[i].robo += g.duelo.v; } } pasa(s, "reparte", now, T.reparte); }
  function termina(s, now) {
    s.op = s.ef = s.juego = null; s.tur = -1; const m = Math.max(...s.players.map((p) => p.gano)); s.extra = s.premio && m > 0 ? s.players.flatMap((p, i) => (p.gano === m ? [i] : [])) : []; for (const i of s.extra) s.players[i].pon += 1; pasa(s, "cuenta", now, T.cuenta);
  }

  // ---------- Lo que mandan los teléfonos ----------
  function usa(s, i, d, now) {
    const p = s.players[i], o = d.u, k = p.ob.indexOf(o), Q = Object.hasOwn(OBJETOS, o) ? OBJETOS[o] : null; if (k < 0 || !Q || p.uso) return false;
    if (Q.a && (!Number.isInteger(d.a) || d.a === i || !s.players[d.a])) return false; if (Q.n && !(Number.isInteger(d.n) && d.n >= 1 && d.n <= 10)) return false; if (o === "doble" && p.lento) return false;
    p.ob.splice(k, 1); p.uso = true; const ef = { k: `u_${o}`, i }, antes = quieto(s);
    if (o === "justo") { p.lento = false; s.mas = 1; return lanza(s, now, [d.n]), (s.dado.justo = true); }
    if (o === "doble") s.mas = 2;
    if (o === "lento") { s.players[d.a].lento = true; p.mal += 1; ef.a = d.a; }
    if (o === "bomba") { s.bombas = s.bombas.filter((b) => b.n !== p.n); s.bombas.push({ n: p.n, i }); if (s.bombas.length > 10) s.bombas.shift(); ef.n = p.n; }
    if (o === "room") { const q = s.players[d.a]; [p.n, q.n] = [q.n, p.n]; p.mal += 1; ef.a = d.a; }
    if (o === "burst") p.n = s.pon.reduce((a, b) => (pasos(p.n, b) < pasos(p.n, a) ? b : a));
    ef.mov = s.players.flatMap((q, j) => (q.n !== antes[j] ? [[j, antes[j], q.n]] : [])); s.ef = ef; pasa(s, "usa", now, T.usa); return true;
  }
  function elige(s, now, o) {
    const { i, ops } = s.op, p = s.players[i], q = ops[o];
    if (s.phase === "cruce") { s.rama = o; return camina(s, now); }
    if (s.phase === "elige") return anuncia(s, now, q);
    if (s.phase === "reta") { const v = Math.min(APUESTA, p.oro, s.players[q].oro); s.retado = true; const l = duelos(s.cortos === 1).filter((k) => GAMES[k]), k = l.filter((x) => !s.usados.includes(x)); return l.length ? anuncia(s, now, uno(s, k.length ? k : l), [i, q], { i, a: q, v: Math.max(5, v) }) : sigue(s, now); }
    if (s.phase === "tienda") { if (o < 0) return sin(s, now); p.oro -= OBJETOS[q].$; p.ob.push(q); s.ef = { k: "compro", i, o: q }; s.op = null; return pasa(s, "cae2", now, 1100); }
    if (o < 0) return sin(s, now);
    p.oro -= q.$; p.mal += 1; const r = s.players[q.a]; let v = 1; if (q.q === "pon") { r.pon -= 1; p.pon += 1; } else { v = Math.min(r.oro, 6 + azar(s, 7)); r.oro -= v; p.oro += v; p.robo += v; } s.op = null; s.ef = { k: "robo", i, a: q.a, q: q.q, v }; pasa(s, "roba", now, T.roba);
  }
  /** No quiso nada: sigue caminando. */
  function sin(s, now) { s.op = null; return s.faltan > 0 ? camina(s, now) : cae(s, now); }

  function move(s, seat, d, now) {
    const p = s.players[seat]; if (!p || !d || typeof d !== "object" || s.over) return false;
    if (s.phase === "juego") { const i = adentro(s, seat); if (i < 0 || d.g !== s.juego.id || d.j === undefined || !R(s).move(s.juego.s, i, d.j, now)) return false; s.toques += 1; p.aus = 0; return true; }
    if (d.l === 1) { if (s.phase !== "anuncia" || d.g !== s.juego.id || s.listos.includes(seat)) return false; s.listos.push(seat); if (s.listos.length >= s.players.length) s.until = Math.max(s.at + T.anuncia, now + 250); return true; }
    if (s.phase === "orden") { if (s.orden.includes(seat)) return false; s.orden.push(seat); p.aus = 0; if (s.orden.length === s.players.length) s.until = now + 500; return true; }
    if (d.k !== s.k) return false; const va = (ok) => { if (ok) { s.toques += 1; p.aus = 0; } return ok; };
    if (s.phase === "tira" && seat === turno(s)) { if (d.u !== undefined) return va(usa(s, seat, d, now)); if (d.d !== 1) return false; va(true); dadoNormal(s, now); return true; }
    if (s.op && s.op.i === seat && escoge(s)) { const o = d.o; if (!Number.isInteger(o) || o >= s.op.ops.length || o < (["tienda", "perona"].includes(s.phase) ? -1 : 0)) return false; va(true); elige(s, now, o); return true; }
    return false;
  }

  // ---------- El reloj ----------
  const acabado = (s) => Boolean(R(s).places(s.juego.s));
  function wakeAt(s) { if (s.over) return null; if (s.phase !== "juego") return s.until; return R(s).wakeAt(s.juego.s) ?? 0; }
  function advance(s, now) {
    if (s.over) return;
    if (s.phase === "juego") { const G = R(s); if (!acabado(s) && G.wakeAt(s.juego.s) !== null) G.advance(s.juego.s, now); if (acabado(s)) acabo(s, now); else if (now - s.juego.de > 8 * 60_000) { s.juego.places = s.juego.quien.map((_, i) => ({ seat: i, place: 1, score: 0 })); s.juego.da = s.players.map(() => 0); pasa(s, "podio", now, 500); } return; }
    if (now < s.until) return; const i = turno(s);
    switch (s.phase) {
      case "intro": s.orden = []; return pasa(s, "orden", now, T.orden);
      case "orden": s.orden = s.players.map((_, j) => j).sort((a, b) => s.sale[b] - s.sale[a]); return pasa(s, "ordena", now, T.ordena);
      case "ordena": case "reparte": return s.phase === "reparte" && s.tur < s.orden.length ? sigue(s, now) : ronda(s, now);
      case "ronda": case "nuevo": s.mas = 1; return sigue(s, now);
      case "tira": s.players[i].aus += 1; return dadoNormal(s, now);
      case "dado": return camina(s, now);
      case "usa": if (s.ef.k === "u_burst" && s.pon.includes(s.players[i].n) && caro(s, s.players[i])) { s.volo = true; return compra(s, now); } return tira(s, now);
      case "camina": return llega(s, now);
      case "compra": s.ef = null; if (s.volo) { s.volo = false; return tira(s, now); } return sin(s, now);
      case "cruce": case "elige": case "reta": case "tienda": case "perona": { const q = s.op.i; s.players[q].aus += 1; return elige(s, now, s.op.def); }
      case "cae2": case "roba": return sin(s, now);
      case "cae": case "evento": return sigue(s, now);
      case "sortea": return anuncia(s, now, s.lista[s.ef.x]);
      case "anuncia": return juega(s, now);
      case "podio": return reparte(s, now);
      case "cuenta": s.phase = "over"; s.over = true; s.at = s.until = now; return;
    }
  }
  /** Después de una pausa todo sigue donde iba. */
  function resume(s, now, pausedAt) { if (s.over) return; if (s.phase === "juego") { const d = Math.max(0, now - pausedAt); s.juego.de += d; return R(s).resume(s.juego.s, now, pausedAt); } const d = Math.max(0, now - pausedAt) + 600; s.at += d; s.until += d; }

  /** Mientras se juega, del tablero no va nada más que lo del marcador: cada aviso pesa casi lo mismo que en ese juego solo. */
  function view(s) {
    const { rng, bolsa, juego, usados, ids, ...v } = s; if (!juego) return v; const { s: dentro, seed, o, ...g } = juego;
    if ((s.phase === "juego" || s.phase === "podio") && dentro) return { phase: s.phase, at: s.at, until: s.until, k: s.k, level: s.level, ronda: s.ronda, rondas: s.rondas, over: false, tur: s.tur, orden: s.orden, players: s.players, juego: { ...g, v: R(s).view(dentro) } };
    return { ...v, juego: g };
  }
  /** Un pedacito del juego de la ronda (alguien caminó). */
  function ligero(s, seat, d) { if (s.phase !== "juego" || d?.j === undefined) return null; const G = R(s), b = G.ligero?.(s.juego.s, adentro(s, seat), d.j); return b ? { g: s.juego.id, d: b } : null; }
  const toca = (s, bit, seat) => { if (!bit?.g || s.phase !== "juego") return true; const t = R(s).toca; return !t || t(s.juego.s, bit.d, seat < 0 ? -1 : adentro(s, seat)); };
  /** Lo secreto de ese juego (dónde se escondió cada quien en La luz de Imu) se queda en la sala. */
  function para(v, seat) { const G = v?.juego?.v && GAMES[v.juego.key]; return G?.para ? { ...v, juego: { ...v.juego, v: G.para(v.juego.v, seat < 0 ? -1 : v.juego.quien.indexOf(seat)) } } : v; }
  /** `score` = Poneglyphs. */
  function places(s) { if (!s.over) return null; return orden(s).map((seat, i) => ({ seat, place: i + 1, score: s.players[seat].pon })); }
  return { KEY, MIN, MAX, INTRO, create, move, advance, wakeAt, resume, view, ligero, toca, para, places, relleno: () => [] };
}
