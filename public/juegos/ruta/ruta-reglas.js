// Reglas de «La ruta del Grand Line» (dueño 2027-01-02: pidió juegos «más pesados, como el Smash y el Mario Kart» y aprobó este: un tablero donde cada ronda se juega uno de sus juegos), sin nada de dibujo.
// Las usan la sala (cloudflare-juegos/) y la prueba del teléfono. Es la mecánica de los juegos de tablero con minijuegos; el mapa, los personajes, los objetos y los nombres son de One Piece.
//   · Cada ronda: TODOS tiran y caminan al mismo tiempo, cada quien a su paso (dueño 2027-01-02: con turnos, de 8 personas cada una se pasaba más de la mitad de la partida sin hacer nada) y luego juegan uno de los juegos de Ohara, corto. Ganarlo da oro.
//   · Con `PRECIO` de oro, Robin te lee el Poneglyph al pasar por ahí. Se queda en su lugar hasta que todos acaban: lo lee cualquiera que pase con oro en esa ronda (no gana quien toca primero) y luego se muda a otra isla.
//   · Cómo se friega: Perona roba oro o Poneglyphs, la bomba de Buggy, el rayo de Foxy, el cambio de lugar de Law, las sorpresas de las islas y los duelos (los demás apuestan a quién gana).
//   · Para que no decida la suerte: ganar juegos es lo que más oro da, el último lugar escoge a qué se juega y quien más juegos ganó se lleva un Poneglyph al final (se sabe desde el principio).
//   · El último tercio (máximo tres rondas) es el Nuevo Mundo: todo el oro vale doble.
//
// EL JUEGO DE LA RONDA CORRE AQUÍ ADENTRO: `s.juego.s` es el estado completo de ese juego y estas reglas le pasan el reloj, las jugadas y lo que ve cada quien (`conJuegos(GAMES)`, GAMES = las reglas de todos). Nadie
// cambia de sala ni de conexión: el teléfono abre la página de ese juego encima del tablero y ésta habla con él (motor/sala.js, `desdeElTablero`).
//   · A quién le toca jugar: `quien` = los lugares del tablero que juegan, en orden; `col` = qué color o lugar de equipo lleva cada uno. En un duelo juegan dos y los demás miran.
//
// El teléfono manda { k, … } (`k` de su propio momento, `s.t[yo].k`): { d: 1 } tira · { u: objeto, a: a quién, n: qué número } usa un objeto · { o: cuál } escoge (camino, tienda, Perona, duelo, juego) ·
// { l: 1, g } ya cargó el juego · { g, v: 0 | 1 } a quién le va en un duelo · { j: jugada } una jugada del juego de la ronda.
// El azar (`rng`, `bolsa`) y lo secreto de cada juego NUNCA salen en `view`.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
import { JUEGOS, duelos, salen } from "./ruta-juegos.js";
import { LUGARES, NODOS, REGRESA, SUBE, dePaso, pasos } from "./ruta-mapa.js";

export const KEY = "ruta", MIN = 2, MAX = 8;
/** La entrada: el mar y las islas · Roger · tres jugadas de muestra. */
export const TOMAS = { lugar: 4600, roger: 5200, muestra: 10_200 }, INTRO = TOMAS.lugar + TOMAS.roger + TOMAS.muestra;
export const PRECIO = 15, EMPIEZA = 10, CARGA = 3, CASILLA = 3, NUEVO = 3, ROBO = 5, ROBA_PON = 30, DOS = 3, APUESTA = 10, BOMBA = 8, ARENA = 3, CAMPANA = 10, TRIBUTO = 6, VA = 3;
/** Lo que da ganar el juego de la ronda, por lugar, según cuántos son. En equipos y contra el jefe: `GANAN` a cada quien del lado que gana y `PIERDEN` a los demás. */
export const PREMIO = { 2: [10, 4], 3: [10, 6, 3], 4: [10, 7, 4, 2], 5: [10, 7, 5, 3, 2], 6: [10, 8, 6, 4, 3, 2], 7: [10, 8, 6, 5, 4, 3, 2], 8: [10, 8, 7, 6, 5, 4, 3, 2] }, GANAN = 10, PIERDEN = 3;
/** Los objetos: lo que cuestan en la tienda de Nami y si se escoge a alguien. */
export const OBJETOS = { doble: { $: 5 }, lento: { $: 4, a: 1 }, bomba: { $: 5 }, justo: { $: 9, n: 1 }, room: { $: 10, a: 1 }, burst: { $: 18 } };
export const OFRECE = ["doble", "lento", "bomba", "justo", "room", "burst"];
/** ms. `PASO` = de una casilla a otra. */
export const PASO = 340, T = { ronda: 2300, nuevo: 4800, dado: 1300, usa: 2000, compra: 2700, cae: 1500, compro: 1000, evento: 3300, roba: 2900, vuela: 1700, juntos: 600, muda: 2700, otra: 1500, sortea: 2600, anuncia: 4600, vota: 9000, espera: 15_000, podio: 7000, reparte: 4600, cuenta: 11_500 };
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
const ELIGE = ["cruce", "tienda", "perona", "reta"];
/** La partida vista por alguien: mientras todos navegan, su propio momento (`t[i]`) va encima de lo de todos. */
export const deQuien = (s, i) => (s.muestra ? (i === s.tur ? s : s.t?.[i]?.phase ? { ...s, ...s.t[i], tur: i } : { ...s, phase: "listo", ef: null, via: [], tur: i }) : s.phase === "mar" && i >= 0 ? { ...s, ...s.t[i], tur: i } : s);
/** De quién es lo que se está viendo (−1 = de todos). */
export const turno = (v) => v.tur ?? -1;
/** Lo que esa persona puede escoger ahorita: { i, ops, def } o null. */
export const escoge = (s, i) => (s.phase === "mar" ? (ELIGE.includes(s.t[i]?.phase) ? s.t[i].op : null) : s.phase === "elige" && s.op?.i === i ? s.op : null);
/** ¿Puede usar ese objeto ahorita? Con el Coup de Burst sin oro se perdía el viaje. */
export const sirve = (s, i, o) => (o === "burst" ? s.players[i].oro >= PRECIO && !s.pon.includes(s.players[i].n) : o === "doble" ? !s.players[i].lento : true);

/**
 * De todos: `phase` = ronda | nuevo | mar (todos navegan) | muda (el Poneglyph se cambia) | elige | sortea | anuncia | juego | podio | reparte | cuenta · `k` = cambia con cada cosa que pasa: una jugada de antes no cuenta en la siguiente ·
 * `pon` = en qué casillas hay Poneglyph (uno; dos desde `DOS` personas) · `leidos` = los que alguien leyó en esta ronda · `op` = lo que escoge el último lugar · `ef` = lo que está pasando (para verlo) · `lista` = los tres juegos de esta ronda ·
 * `reto` = el duelo que se juega cuando todos acaben: { i, a } · `retado` = ya hubo duelo en esta ronda · `juego` = el que se juega: { id, key, quien, col, duelo, votos: { quién: a quién le va (0 | 1) }, s, places } · `listos` = a quién ya le cargó ·
 * `bombas` = [{ n, i }] · `usados` = los que ya salieron · `toques` = jugadas en esta ronda: si nadie toca nada, se acaba.
 * Mientras navegan, `t[i]` = en qué va cada quien: { phase: tira | dado | usa | camina | cruce | tienda | perona | reta | compra | cae | compro | roba | evento | llevado | listo, at, until, k } · `dado` = { v: lo que salió, n: cuánto camina } ·
 * `faltan` = pasos que le quedan · `rama` = el camino que escogió · `via` = por dónde va caminando (`de` = desde dónde) · `op`, `ef` lo suyo · `luego` = qué sigue después de leer · `leyo` = los que ya leyó en esta ronda · `otra` = ya tiró otra vez.
 * De cada quien: `oro`, `pon`, `ob` objetos, `gano` juegos, `pasos`, `mal` maldades, `robo` oro que les quitó a otros, `duel` duelos ganados · `uso` ya usó objeto en esta ronda · `lento` el rayo de Foxy · `aus` veces sin tocar ·
 * `mov` = la última vez que algo lo llevó volando: { de, a, at, ms, c: qué, k }.
 */
export function conJuegos(GAMES) {
  const R = (s) => GAMES[s.juego.key];
  /** El lugar que alguien del tablero tiene en el juego de la ronda (−1 = solo mira). */
  const adentro = (s, seat) => (s.juego ? s.juego.quien.indexOf(seat) : -1);

  function create(count, seed, now, options) {
    const de = (k) => (ESCOGE[k].includes(options?.[k]) ? options[k] : ESCOGE[k][0]), level = NIVEL[options?.level] ? options.level : 2;
    const s = { phase: "intro", at: now, until: now + INTRO, level, over: false, wait: 0, k: 1, rng: seed >>> 0, bolsa: [], usados: [], ronda: 0, rondas: de("rondas"), cortos: de("cortos"), entradas: de("entradas"), ultimo: de("ultimo"), premio: de("premio"), duelos: de("duelos"),
      pon: [], leidos: [], t: [], op: null, ef: null, lista: [], juego: null, listos: [], bombas: [], reto: null, retado: false, toques: 0, ids: 0, extra: [], col: Array.isArray(options?.lugares) && options.lugares.length === count ? options.lugares : Array.from({ length: count }, (_, i) => i),
      players: Array.from({ length: count }, () => ({ oro: EMPIEZA, pon: 0, n: 0, ob: [], gano: 0, pasos: 0, mal: 0, robo: 0, duel: 0, uso: false, lento: false, aus: 0, mov: null })) };
    s.pon = [uno(s, LUGARES.filter((n) => pasos(0, n) >= 6 && pasos(0, n) <= 14))]; if (count >= DOS) s.pon.push(uno(s, LUGARES.filter((n) => NODOS[n].isla !== NODOS[s.pon[0]].isla && pasos(0, n) > 8))); return s;
  }

  // ---------- Rondas y turnos ----------
  function saca(s) { // tres juegos distintos, sin repetir hasta que ya salieron todos
    const pool = salen(s.players.length, s.cortos === 1).filter((k) => GAMES[k]); const l = []; let eq = 0;
    for (let v = 0; l.length < Math.min(3, pool.length) && v < 200; v++) { if (!s.bolsa.some((k) => !l.includes(k))) s.bolsa.push(...revuelve(s, pool.filter((k) => !l.includes(k)))); const k = s.bolsa.shift(); if (l.includes(k) || !pool.includes(k)) continue; if (JUEGOS[k].e && eq) { s.bolsa.push(k); continue; } if (JUEGOS[k].e) eq++; l.push(k); } return l;
  }
  function ronda(s, now) {
    if (s.ronda && !s.toques) return termina(s, now); s.ronda += 1; if (s.ronda > s.rondas) return termina(s, now); Object.assign(s, { toques: 0, retado: false, reto: null, leidos: [], ef: null, op: null, juego: null, t: [], lista: saca(s) });
    return s.ronda === s.rondas - nuevas(s) + 1 && s.ronda > 1 ? pasa(s, "nuevo", now, T.nuevo) : pasa(s, "ronda", now, T.ronda);
  }
  /** El momento de una persona. */
  const va = (s, i, phase, now, ms) => { s.k += 1; Object.assign(s.t[i], { phase, at: now, until: now + ms, k: s.k }); };
  /** ¡Todos a la vez! */
  function zarpa(s, now) { s.t = s.players.map(() => ({ dado: null, faltan: 0, rama: null, via: [], de: 0, op: null, ef: null, mas: 1, leyo: [] })); pasa(s, "mar", now, 0); s.players.forEach((p, i) => { p.uso = false; if (puede(s, i)) lee(s, i, now, "tira"); else tira(s, i, now); }); } // se quedó junto a uno sin oro, lo ganó en el juego y ahora sí lo lee
  /** Ya acabó su parte: solo mira. Cuando están todos, sigue lo que falte de la ronda. */
  function listo(s, i, now) { const { leyo } = s.t[i]; s.t[i] = { leyo, via: [], op: null, ef: null }; va(s, i, "listo", now, 0); if (s.t.every((q) => q.phase === "listo")) s.until = now + T.juntos; }
  const acabaron = (s) => s.t.every((q) => q.phase === "listo");
  /** Lo que queda de la ronda: el Poneglyph que leyeron se cambia de isla, el duelo y el juego de todos. */
  function sigue(s, now) { if (s.leidos.length) return muda(s, now); if (s.reto) return duelo(s, now); escogeJuego(s, now); }
  function muda(s, now) {
    const l = s.leidos.map((de) => { const x = s.pon.indexOf(de), otros = LUGARES.filter((n) => !s.pon.includes(n) && !s.leidos.includes(n)), lejos = (m) => otros.filter((n) => s.pon.every((q) => NODOS[n].isla !== NODOS[q].isla) && pasos(de, n) >= m && !s.players.some((q) => q.n === n)), c = lejos(8).length ? lejos(8) : lejos(4).length ? lejos(4) : otros; s.pon[x] = uno(s, c); return [de, s.pon[x]]; });
    s.leidos = []; s.ef = { k: "muda", l }; pasa(s, "muda", now, T.muda + (l.length - 1) * T.otra);
  }
  function tira(s, i, now) { s.t[i].ef = null; va(s, i, "tira", now, s.players[i].aus ? 1600 : NIVEL[s.level].tira); }
  function lanza(s, i, now, v) { const p = s.players[i], q = s.t[i]; q.dado = { v, n: v.reduce((a, b) => a + b, 0), par: v.length > 1 && v[0] === v[1] }; if (q.dado.par) p.oro += 10; q.faltan = q.dado.n; p.lento = false; q.mas = 1; va(s, i, "dado", now, Math.max(T.dado, p.mov ? p.mov.at + p.mov.ms - now : 0)); }
  const d10 = (s) => 1 + azar(s, 10);
  function dadoNormal(s, i, now) { lanza(s, i, now, s.players[i].lento ? [1 + azar(s, 3)] : s.t[i].mas === 2 ? [d10(s), d10(s)] : [d10(s)]); }

  // ---------- Caminar ----------
  const caro = (p) => p.oro >= PRECIO, cabe = (p) => p.ob.length < CARGA;
  /** ¿Hay aquí un Poneglyph que todavía puede leer? */
  const puede = (s, i) => { const p = s.players[i]; return caro(p) && s.pon.includes(p.n) && !s.t[i].leyo.includes(p.n); };
  /** De quién se puede robar con Perona. */
  const robables = (s, i) => { const p = s.players[i], l = []; if (p.oro >= ROBO) s.players.forEach((q, j) => { if (j === i) return; if (q.oro > 0) l.push({ a: j, q: "oro", $: ROBO }); if (q.pon > 0 && p.oro >= ROBA_PON) l.push({ a: j, q: "pon", $: ROBA_PON }); }); return l; };
  /** Hasta dónde llega de un jalón. El oro cambia mientras camina (todos navegan a la vez): lo que se puede comprar se vuelve a ver al llegar. */
  function camina(s, i, now) {
    const p = s.players[i], q = s.t[i], via = []; let en = p.n, alto = null; q.op = q.ef = null;
    while (q.faltan > 0) {
      const sig = NODOS[en].sig; if (sig.length > 1 && q.rama === null) { alto = "cruce"; break; } const n = sig[sig.length > 1 ? q.rama : 0]; q.rama = null; via.push(n); en = n; if (!dePaso(n)) q.faltan -= 1;
      if (s.pon.includes(n) && !q.leyo.includes(n)) { alto = "compra"; break; } if (NODOS[n].t === "T" && cabe(p)) { alto = "tienda"; break; } if (NODOS[n].t === "P") { alto = "perona"; break; }
    }
    q.de = p.n; q.via = via; q.alto = alto; p.n = en; p.pasos += via.filter((n) => !dePaso(n)).length; if (!via.length) return llega(s, i, now); va(s, i, "camina", now, via.length * PASO + (alto ? 30 : 160));
  }
  const tiempo = (s, i) => (s.players[i].aus ? 900 : NIVEL[s.level].elige);
  function llega(s, i, now) {
    const p = s.players[i], q = s.t[i], alto = q.alto; q.alto = null; q.via = [];
    if (alto === "cruce") { const ops = NODOS[p.n].sig.map((n) => ({ n, f: faltaPara(s, n) + 1 })); q.op = { i, ops, def: ops[0].f <= ops[1].f ? 0 : 1 }; return va(s, i, "cruce", now, tiempo(s, i)); }
    if (alto === "compra" && puede(s, i)) return lee(s, i, now, "sin");
    if (alto === "tienda" && p.oro >= OBJETOS.lento.$) { q.op = { i, ops: OFRECE.filter((o) => OBJETOS[o].$ <= p.oro), def: -1 }; return va(s, i, "tienda", now, tiempo(s, i)); }
    if (alto === "perona") { const ops = robables(s, i); if (ops.length) { q.op = { i, ops, def: -1 }; return va(s, i, "perona", now, tiempo(s, i)); } }
    return sin(s, i, now);
  }
  /** Lee el Poneglyph de su casilla. `luego` = qué sigue: "sin" (sigue su camino) · "tira" (llegó volando antes de tirar) · "listo". */
  function lee(s, i, now, luego) { const p = s.players[i], q = s.t[i]; p.oro -= PRECIO; p.pon += 1; q.leyo.push(p.n); q.luego = luego; if (!s.leidos.includes(p.n)) s.leidos.push(p.n); q.op = null; q.ef = { k: "pon", i, n: p.n }; va(s, i, "compra", now, T.compra); }
  const da = (s, i, n) => { const p = s.players[i], v = Math.max(-p.oro, n); p.oro += v; return v; };
  function regala(s, i) { const p = s.players[i]; if (!cabe(p)) return null; const o = uno(s, ["doble", "doble", "lento", "lento", "bomba", "bomba", "justo", "room"]); p.ob.push(o); return o; }
  /** Lo detiene donde va (a media caminata: en la última casilla que pisó, y le quedan esos pasos). */
  function detiene(s, j, now) {
    const p = s.players[j], q = s.t[j]; if (q.phase !== "camina") return; let x = Math.min(q.via.length, Math.max(0, Math.floor((now - q.at) / PASO))); const en = () => (x ? q.via[x - 1] : q.de); while (x && dePaso(en())) x--;
    const quedan = q.via.slice(x).filter((n) => !dePaso(n)).length; p.n = en(); q.faltan += quedan; p.pasos -= quedan; q.via = []; q.alto = null; q.rama = null;
  }
  /** Algo lo lleva a otra casilla. Quien iba a medio camino sigue desde allá con los pasos que le quedaban. */
  function lleva(s, j, a, now, ms, c) {
    const p = s.players[j], q = s.t[j]; s.k += 1; p.mov = { de: p.n, a, at: now, ms, c, k: s.k }; p.n = a;
    if (q.phase === "camina" || ELIGE.includes(q.phase)) { if (q.phase === "reta") s.retado = false; q.op = null; va(s, j, "llevado", now, ms); } else if (!["listo", "tira"].includes(q.phase)) q.until = Math.max(q.until, now + ms);
  }
  /** Lo que hay en la casilla donde se acabaron sus pasos. */
  function cae(s, i, now) {
    const p = s.players[i], q = s.t[i], n = p.n, x = doble(s) ? 2 : 1, b = s.bombas.findIndex((o) => o.n === n && o.i !== i), t = NODOS[n].t;
    if (b >= 0) { const { i: de } = s.bombas.splice(b, 1)[0], v = -da(s, i, -BOMBA); s.players[de].oro += v; s.players[de].mal += 1; s.players[de].robo += v; q.ef = { k: "bomba", i, de, v, n }; return va(s, i, "cae", now, T.roba); }
    if (t === "D" && s.duelos && !s.retado && s.players.length > 1) { s.retado = true; const ops = s.players.flatMap((_, j) => (j === i ? [] : [j])), l = ops.map((j) => s.players[j].oro); q.op = { i, ops, def: l.indexOf(Math.max(...l)) }; return va(s, i, "reta", now, tiempo(s, i)); }
    if (t === "R") { q.ef = { k: "menos", i, v: -da(s, i, -CASILLA * x) }; return va(s, i, "cae", now, T.cae); }
    if (t === "C") { const o = regala(s, i); q.ef = o ? { k: "cofre", i, o } : { k: "mas", i, v: da(s, i, CASILLA * x) }; return va(s, i, "cae", now, o ? T.cae + 500 : T.cae); }
    if (t === "E") return evento(s, i, now, n, x);
    q.ef = { k: "mas", i, v: da(s, i, CASILLA * x) }; va(s, i, "cae", now, T.cae);
  }
  /** Cada isla hace lo suyo. */
  function evento(s, i, now, n, x) {
    const q = s.t[i], isla = NODOS[n].isla, p = s.players[i], ef = { k: isla, i, n }, quita = (j, m) => { const v = -da(s, j, -m); p.oro += v; p.robo += v; return v; }, rico = (o) => o.reduce((a, b) => (s.players[b].oro > s.players[a].oro ? b : a), o[0]), otros = s.players.flatMap((_, j) => (j === i ? [] : [j]));
    if (isla === "drum") { ef.o = regala(s, i); ef.v = da(s, i, 5 * x); }
    else if (isla === "garden") { const a = orden(s)[0]; if (a === i || !s.players[a].oro) ef.v = da(s, i, 5 * x); else { ef.a = a; ef.v = quita(a, TRIBUTO * x); p.mal += 1; } } // los gigantes cobran: paga quien va ganando
    else if (isla === "marineford") { const a = rico(otros), m = s.players[a], t = p.oro + m.oro, antes = p.oro; ef.a = a; p.oro = Math.ceil(t / 2); m.oro = t - p.oro; ef.v = p.oro - antes; if (ef.v > 0) { p.robo += ef.v; p.mal += 1; } } // la guerra: el oro de los dos se junta y se parte a la mitad
    else if (isla === "alabasta") { ef.v = 0; ef.l = s.players.map((_, j) => { if (j === i) return 0; const v = quita(j, ARENA * x); ef.v += v; return v; }); p.mal += 1; }
    else if (isla === "jaya") ef.v = da(s, i, 5 * x);
    else if (isla === "cielo") ef.v = da(s, i, CAMPANA * x);
    else if (isla === "thriller") { p.lento = true; ef.v = -da(s, i, -2 * x); }
    else if (isla === "sabaody") ef.v = da(s, i, 3 * x);
    else if (isla === "cabo") { if (q.otra) ef.v = da(s, i, 5 * x); else { q.otra = true; ef.otra = 1; } } // Laboon: a tirar otra vez
    q.ef = ef; va(s, i, "evento", now, isla === "cabo" ? T.evento - 900 : T.evento);
    if (isla === "jaya") lleva(s, i, SUBE, now, T.evento, "jaya");
    if (isla === "sabaody") { let en = p.n; for (let j = 0; j < 5; j++) { en = NODOS[en].sig[0]; if (dePaso(en)) j--; } lleva(s, i, en, now, T.evento, "sabaody"); }
    if (isla === "water") { ef.l = []; s.players.forEach((o, j) => { if (NODOS[o.n].isla === "water" && !["camina", "dado"].includes(s.t[j].phase)) { ef.l[j] = 1; if (j !== i) p.mal += 1; lleva(s, j, REGRESA, now, T.evento, "water"); } }); ef.l = s.players.map((_, j) => ef.l[j] ?? 0); } // a quien va corriendo no lo alcanza
  }

  // ---------- El juego de la ronda ----------
  function escogeJuego(s, now) {
    s.op = s.ef = s.juego = null; const l = s.lista; if (!l.length) return ronda(s, now);
    if (s.ultimo && l.length > 1) { const i = orden(s).at(-1); s.op = { i, ops: l, def: azar(s, l.length) }; return pasa(s, "elige", now, s.players[i].aus ? 2200 : NIVEL[s.level].elige); }
    s.ef = { k: "sorteo", x: azar(s, l.length) }; pasa(s, "sortea", now, T.sortea);
  }
  /** El duelo de la ronda, ya que todos acabaron. El oro se cuenta hasta aquí. */
  function duelo(s, now) { const { i, a } = s.reto, l = duelos(s.cortos === 1).filter((k) => GAMES[k]), k = l.filter((x) => !s.usados.includes(x)); s.reto = null; if (!l.length) return sigue(s, now); anuncia(s, now, uno(s, k.length ? k : l), [i, a], { i, a, v: Math.max(5, Math.min(APUESTA, s.players[i].oro, s.players[a].oro)) }); }
  /** Cuándo empieza el juego: ya que a todos les cargó y, si es duelo, ya que los demás dijeron a quién le van. */
  function apura(s, now) { if (s.listos.length < s.players.length) return; const g = s.juego, falta = g.duelo && s.players.some((p, i) => !p.aus && !g.quien.includes(i) && g.votos[i] === undefined); s.until = Math.max(s.at + (falta ? T.vota : T.anuncia), now + 250); }
  function anuncia(s, now, key, quien, duelo = null) {
    const j = JUEGOS[key], n = s.players.length; let col;
    if (!quien) quien = s.players.map((_, i) => i); col = quien.map((i) => s.col[i]); // su mismo color
    if (j.e === "equipos") col = revuelve(s, quien.map((_, i) => i)); // otros equipos cada vez
    if (j.e === "jefe") { const jefe = orden(s)[0]; col = quien.map((i) => (i === jefe ? 0 : i < jefe ? i + 1 : i)); } // el lugar más chico es el jefe
    s.op = s.ef = null; s.juego = { id: (s.ids += 1), key, quien, col, n, duelo, ...(duelo ? { votos: {} } : {}), places: null, s: null, da: null, v1: !s.usados.includes(key) }; if (!s.usados.includes(key)) s.usados.push(key); s.listos = [];
    const g = s.juego; g.o = { level: s.level, ...(g.key === "dice" ? { mode: ["facil", "normal", "dificil", "extremo"][s.level - 1] } : {}), ...j.o, sac: { on: false }, lugares: g.col }; g.seed = Math.floor(next(s) * 2 ** 32) >>> 0; g.previo = GAMES[key].previo?.(g.o, g.seed);
    pasa(s, "anuncia", now, T.espera);
  }
  function juega(s, now) {
    const g = s.juego, G = R(s), j = JUEGOS[g.key], corta = g.duelo && s.entradas && g.v1 ? Math.max(3400, (G.TOMAS?.muestra ?? 0) + (G.TOMAS?.cara ?? 0)) : 3400, antes = s.entradas && g.v1 && !g.duelo ? 0 : Math.max(0, (G.INTRO ?? 0) - corta); // en un duelo los demás esperan: nada más cara a cara y la jugada de muestra
    pasa(s, "juego", now, 0);
    g.s = G.create(g.quien.length, g.seed, now - antes, g.o); g.de = now;
  }
  /** Ya hay lugares: se ve su podio un momento. Lo que gana cada quien se reparte al volver al tablero. */
  function acabo(s, now) {
    const g = s.juego, G = R(s), j = JUEGOS[g.key], x = doble(s) ? 2 : 1, pl = G.places(g.s).filter((p) => g.quien[p.seat] !== undefined); g.places = pl; const por = {};
    if (g.duelo) { const a = pl.find((p) => p.place === 1).seat, gana = g.quien[a], pierde = g.quien[1 - a]; por[gana] = g.duelo.v; por[pierde] = -Math.min(g.duelo.v, s.players[pierde].oro); s.players[gana].duel += 1; g.gana = gana; for (const [i, v] of Object.entries(g.votos)) por[i] = v === a ? VA : -Math.min(VA, s.players[i].oro); }
    else if (j.e === "jefe") { const jefe = g.quien[g.col.indexOf(Math.min(...g.col))], ganaJefe = g.quien[pl.find((p) => p.place === 1).seat] === jefe; for (const p of pl) { const i = g.quien[p.seat]; por[i] = (ganaJefe ? (i === jefe ? GANAN + 5 : PIERDEN) : p.place === 1 ? GANAN : i === jefe ? PIERDEN : 5) * x; if (p.place === 1) s.players[i].gano += 1; } }
    else if (j.e === "equipos") for (const p of pl) { const i = g.quien[p.seat]; por[i] = (p.place === 1 ? GANAN : PIERDEN) * x; if (p.place === 1) s.players[i].gano += 1; }
    else pl.forEach((p, q) => { const i = g.quien[p.seat]; por[i] = (PREMIO[g.quien.length]?.[Math.max(0, (p.place ?? q + 1) - 1)] ?? 2) * x; if (p.place === 1) s.players[i].gano += 1; });
    g.da = s.players.map((_, i) => por[i] ?? 0); pasa(s, "podio", now, T.podio);
  }
  function reparte(s, now) { const g = s.juego; g.s = null; s.ef = { k: g.duelo ? "duelo" : "premios", l: g.da, key: g.key, places: g.places.map((p) => [g.quien[p.seat], p.place]), ...(g.duelo ? { votos: Object.keys(g.votos).map(Number) } : {}) }; g.da.forEach((v, i) => da(s, i, v)); if (g.duelo && g.gana !== undefined) s.players[g.gana].robo += g.duelo.v; pasa(s, "reparte", now, T.reparte); }
  function termina(s, now) {
    s.op = s.ef = s.juego = null; s.t = []; const m = Math.max(...s.players.map((p) => p.gano)); s.extra = s.premio && m > 0 ? s.players.flatMap((p, i) => (p.gano === m ? [i] : [])) : []; for (const i of s.extra) s.players[i].pon += 1; pasa(s, "cuenta", now, T.cuenta);
  }

  // ---------- Lo que mandan los teléfonos ----------
  function usa(s, i, d, now) {
    const p = s.players[i], t = s.t[i], o = d.u, k = p.ob.indexOf(o), Q = Object.hasOwn(OBJETOS, o) ? OBJETOS[o] : null; if (k < 0 || !Q || p.uso || !sirve(s, i, o)) return false;
    if (Q.a && (!Number.isInteger(d.a) || d.a === i || !s.players[d.a])) return false; if (Q.n && !(Number.isInteger(d.n) && d.n >= 1 && d.n <= 10)) return false;
    p.ob.splice(k, 1); p.uso = true; const ef = { k: `u_${o}`, i };
    if (o === "justo") { lanza(s, i, now, [d.n]); return (t.dado.justo = true); }
    if (o === "doble") t.mas = 2;
    if (o === "lento") { s.players[d.a].lento = true; p.mal += 1; ef.a = d.a; }
    if (o === "bomba") { s.bombas = s.bombas.filter((b) => b.n !== p.n); s.bombas.push({ n: p.n, i }); if (s.bombas.length > 10) s.bombas.shift(); ef.n = p.n; }
    t.ef = ef; va(s, i, "usa", now, T.usa);
    if (o === "room") { ef.a = d.a; p.mal += 1; detiene(s, d.a, now); const mio = p.n, suyo = s.players[d.a].n; lleva(s, i, suyo, now, T.usa, "room"); lleva(s, d.a, mio, now, T.usa, "room"); }
    if (o === "burst") lleva(s, i, s.pon.reduce((a, b) => (pasos(p.n, b) < pasos(p.n, a) ? b : a)), now, T.usa, "burst");
    return true;
  }
  function elige(s, i, now, o) {
    const t = s.t[i], p = s.players[i], q = t.op.ops[o], fase = t.phase;
    if (fase === "cruce") { t.rama = o; return camina(s, i, now); }
    if (fase === "reta") { s.reto = { i, a: q }; t.op = null; t.ef = { k: "reto", i, a: q }; return va(s, i, "cae", now, T.cae); }
    if (fase === "tienda") { if (o < 0 || p.oro < OBJETOS[q].$) return sin(s, i, now); p.oro -= OBJETOS[q].$; p.ob.push(q); t.ef = { k: "compro", i, o: q }; t.op = null; return va(s, i, "compro", now, T.compro); }
    const r = q && s.players[q.a]; if (o < 0 || p.oro < q.$ || (q.q === "pon" ? r.pon < 1 : r.oro < 1)) return sin(s, i, now); // mientras escogía, alguien más ya se lo había quitado
    p.oro -= q.$; p.mal += 1; let v = 1; if (q.q === "pon") { r.pon -= 1; p.pon += 1; } else { v = Math.min(r.oro, 6 + azar(s, 7)); r.oro -= v; p.oro += v; p.robo += v; } t.op = null; t.ef = { k: "robo", i, a: q.a, q: q.q, v }; va(s, i, "roba", now, T.roba);
  }
  /** No quiso nada: sigue caminando. */
  function sin(s, i, now) { s.t[i].op = null; return s.t[i].faltan > 0 ? camina(s, i, now) : cae(s, i, now); }

  function move(s, seat, d, now) {
    const p = s.players[seat]; if (!p || !d || typeof d !== "object" || s.over) return false;
    if (s.phase === "juego") { const i = adentro(s, seat); if (i < 0 || d.g !== s.juego.id || d.j === undefined || !R(s).move(s.juego.s, i, d.j, now)) return false; s.toques += 1; p.aus = 0; return true; }
    const cuenta = (ok) => { if (ok) { s.toques += 1; p.aus = 0; } return ok; };
    if (s.phase === "anuncia") {
      const g = s.juego; if (d.g !== g.id) return false;
      if (d.l === 1) { if (s.listos.includes(seat)) return false; s.listos.push(seat); apura(s, now); return true; }
      if (!g.duelo || g.quien.includes(seat) || (d.v !== 0 && d.v !== 1) || g.votos[seat] === d.v) return false; g.votos[seat] = d.v; cuenta(true); apura(s, now); return true;
    }
    const q = s.phase === "mar" ? s.t[seat] : s; if (d.k !== q.k) return false;
    if (q.phase === "tira") { if (d.u !== undefined) return cuenta(usa(s, seat, d, now)); if (d.d !== 1) return false; cuenta(true); dadoNormal(s, seat, now); return true; }
    const op = escoge(s, seat), o = d.o; if (!op || !Number.isInteger(o) || o >= op.ops.length || o < (["tienda", "perona"].includes(q.phase) ? -1 : 0)) return false;
    cuenta(true); if (s.phase === "elige") anuncia(s, now, op.ops[o]); else elige(s, seat, now, o); return true;
  }

  // ---------- El reloj ----------
  const acabado = (s) => Boolean(R(s).places(s.juego.s));
  function wakeAt(s) { if (s.over) return null; if (s.phase === "mar") return acabaron(s) ? s.until : Math.min(...s.t.filter((q) => q.phase !== "listo").map((q) => q.until)); if (s.phase !== "juego") return s.until; return R(s).wakeAt(s.juego.s) ?? 0; }
  function advance(s, now) {
    if (s.over) return;
    if (s.phase === "juego") { const G = R(s); if (!acabado(s) && G.wakeAt(s.juego.s) !== null) G.advance(s.juego.s, now); if (acabado(s)) acabo(s, now); else if (now - s.juego.de > 8 * 60_000) { s.juego.places = s.juego.quien.map((_, i) => ({ seat: i, place: 1, score: 0 })); s.juego.da = s.players.map(() => 0); pasa(s, "podio", now, 500); } return; }
    if (s.phase === "mar") { if (acabaron(s)) { if (now >= s.until) sigue(s, now); return; } for (const i of s.t.map((_, j) => j).filter((j) => s.t[j].phase !== "listo" && s.t[j].until <= now).sort((a, b) => s.t[a].until - s.t[b].until)) if (s.t[i].phase !== "listo" && s.t[i].until <= now) avanza(s, i, now); return; }
    if (now < s.until) return;
    switch (s.phase) {
      case "intro": return ronda(s, now);
      case "ronda": case "nuevo": return zarpa(s, now);
      case "muda": return sigue(s, now);
      case "elige": { const { i, ops, def } = s.op; s.players[i].aus += 1; return anuncia(s, now, ops[def]); }
      case "sortea": return anuncia(s, now, s.lista[s.ef.x]);
      case "anuncia": return juega(s, now);
      case "podio": return reparte(s, now);
      case "reparte": return s.ef.k === "duelo" ? escogeJuego(s, now) : ronda(s, now);
      case "cuenta": s.phase = "over"; s.over = true; s.at = s.until = now; return;
    }
  }
  /** Se acabó un momento de alguien: lo que sigue para esa persona. */
  function avanza(s, i, now) {
    const q = s.t[i], p = s.players[i];
    switch (q.phase) {
      case "tira": p.aus += 1; return dadoNormal(s, i, now);
      case "dado": return camina(s, i, now);
      case "usa": return puede(s, i) ? lee(s, i, now, "tira") : tira(s, i, now);
      case "camina": return llega(s, i, now);
      case "llevado": return puede(s, i) ? lee(s, i, now, "sin") : sin(s, i, now);
      case "compra": q.ef = null; return q.luego === "tira" ? tira(s, i, now) : q.luego === "listo" ? listo(s, i, now) : sin(s, i, now);
      case "cruce": case "reta": case "tienda": case "perona": p.aus += 1; return elige(s, i, now, q.op.def);
      case "compro": case "roba": return sin(s, i, now);
      case "evento": if (q.ef.otra) return tira(s, i, now); return puede(s, i) ? lee(s, i, now, "listo") : listo(s, i, now);
      case "cae": return listo(s, i, now);
    }
  }
  /** Después de una pausa todo sigue donde iba. */
  function resume(s, now, pausedAt) { if (s.over) return; if (s.phase === "juego") { const d = Math.max(0, now - pausedAt); s.juego.de += d; return R(s).resume(s.juego.s, now, pausedAt); } const d = Math.max(0, now - pausedAt) + 600; s.at += d; s.until += d; for (const q of s.t) { q.at += d; q.until += d; } for (const p of s.players) if (p.mov) p.mov = { ...p.mov, at: p.mov.at + d }; }

  /** Mientras se juega, del tablero no va nada más que lo del marcador: cada aviso pesa casi lo mismo que en ese juego solo. */
  function view(s) {
    const { rng, bolsa, juego, usados, ids, ...v } = s; if (!juego) return v; const { s: dentro, seed, o, ...g } = juego;
    if ((s.phase === "juego" || s.phase === "podio") && dentro) return { phase: s.phase, at: s.at, until: s.until, k: s.k, level: s.level, ronda: s.ronda, rondas: s.rondas, over: false, players: s.players.map(({ mov, ...p }) => p), juego: { ...g, v: R(s).view(dentro) } };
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
