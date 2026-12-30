// Sacrificio (dueño 2026-12-26): en TODOS los juegos de mesa, mientras queden MÁS de 2 jugando, cualquiera puede sacrificarse: agarra a un
// rival AL AZAR, sale volando y explota con él. Los dos quedan fuera y así gana otro. Es una capa sobre las reglas de cada juego (no las cambia):
//   const R = conSacrificio(juego)   → la usan la sala (cloudflare-juegos/) y el teléfono.
//   · `move` con { x: 1 } = me sacrifico. El rival y la animación los escoge la sala; nadie los sabe antes.
//   · El dueño decide en Studio → Juegos → Reglas → Kamikaze, juego por juego, si existe y a los cuántos segundos se prende el botón: `options.sac` =
//     { on, sec } → `espera` (ms; null = no hay). Sin decir nada: a los 10 s; en Dominó, que dura 10, a los 5; en el puente también (sin contar mientras se ve el puente). `libre` = a qué hora se prende.
//   · En la cuerda es de UN TOQUE (`toque`, dueño 2026-12-26): manteniendo el dedo te alcanzaba el fuego.
//   · Mientras dura la animación (`DURA`) el juego está quieto, como en pausa: `t0` = la hora en que se quedó su reloj.
//   · Al acabar salen los dos. Si queda una sola persona, ganó. Si quedan más, el juego sigue con su 3, 2, 1 (`resume` del juego).
//   · Lugares: primero los que se quedaron, luego a quien se llevaron, luego quien se sacrificó, y al final los que ya estaban fuera.
//   · Con 4 personas solo puede pasar una vez: después quedan 2 (o 1).
//   · Un juego por rondas puede decir `REGRESAN = true` (La carta enterrada, dueño 2026-12-27; Kaido dormido, 2026-12-28): mueren en ESA ronda y vuelven en la que sigue
//     (el juego los regresa: `vuelve`). Por eso no los manda al final de la tabla, se puede otra vez en cada ronda y, si queda una sola persona,
//     gana la ronda (`queda(s, quién, hora)`), no la partida.
//   s.sac = { a: quién, b: a quién, v: animación, t0, at, end, vivos: [lugares que se quedan], fin }
//   s.muertes = [[quién, a quién, a qué hora], …] todos los de la partida (`sac` solo es el último). No sale a los teléfonos: al terminar la sala se lo
//     manda a Ohara (`sacrificios`), que lleva el récord (lib/chests/sacrifices.ts).
export const DURA = 5600, ANIMACIONES = 3, ESPERA = 10, ESPERA_DE = { domino: 5, puente: 5, impel: 5 }, DE_UN_TOQUE = ["cuerda"];
/** Lo que eligió el dueño, en ms (null = este juego no lo tiene). */
const esperaDe = (key, sac) => (sac?.on === false ? null : Math.round(1000 * Math.min(60, Math.max(1, Number(sac?.sec) || ESPERA_DE[key] || ESPERA))));

/** ¿Sigue en juego? Sirve con el estado y con lo que ve el teléfono. En «Ohara chan dice» se juega con corazones. */
const activo = (p) => (p.lives !== undefined ? p.lives > 0 : p.in && (p.out === null || p.out === undefined));
export const activos = (s) => s.players.flatMap((p, i) => (activo(p) ? [i] : []));
export const volando = (s) => Boolean(s?.sac && !s.sac.fin);
/** ¿Puede sacrificarse ahorita? La misma cuenta en la sala y para prender el botón. */
export const puede = (s, seat, now) => sale(s, seat, now) && s.libre !== null && now >= s.libre;
/** ¿Se enseña el botón? (Puede salir apagado: todavía no pasan sus segundos.) */
export function sale(s, seat, now) {
  if (!s || s.over || s.sac || !s.espera || !s.players[seat]) return false;
  const live = activos(s); if (live.length <= 2 || !live.includes(seat)) return false;
  if (s.players[seat].lives !== undefined) return s.phase === "show" || s.phase === "play" || s.phase === "reveal";
  return s.phase === "play" && now < s.until && now >= (s.wait || 0);
}
/** Queda fuera, en lo que use cada juego. */
function fuera(s, p) {
  if (p.lives !== undefined) { p.lives = 0; p.lost = false; p.state = "out"; p.out = s.round; return; }
  p.in = false; if (p.on) p.on = false; if (p.n !== undefined && p.fuerza !== undefined) p.n = 0; // haki: suelta · dominó: su fila voló con él
}

export function conSacrificio(G) {
  return {
    ...G,
    create: (count, seed, now, options) => ({ ...G.create(count, seed, now, options), sac: null, libre: null, muertes: [], espera: esperaDe(G.KEY, options?.sac), toque: DE_UN_TOQUE.includes(G.KEY) }),
    view: ({ muertes, ...s }) => G.view(s),
    sacrificios: (s) => s.muertes ?? [],
    wakeAt: (s) => (volando(s) ? s.sac.end : G.wakeAt(s)),
    move(s, seat, data, now) {
      if (volando(s)) return false;
      if (data?.x === undefined) return G.move(s, seat, data, now);
      if (data.x !== 1 || !puede(s, seat, now)) return false;
      const rivals = activos(s).filter((i) => i !== seat), b = rivals[Math.floor(Math.random() * rivals.length)];
      s.sac = { a: seat, b, v: Math.floor(Math.random() * ANIMACIONES), t0: now, at: now, end: now + DURA, vivos: rivals.filter((i) => i !== b), fin: false };
      return true;
    },
    advance(s, now) {
      if (!volando(s)) { G.advance(s, now); if (G.REGRESAN && s.sac && !s.players[s.sac.a].vuelve) s.sac = s.libre = null; if (s.libre === null && s.espera && (G.REGRESAN ? s.phase === "play" : s.phase !== "intro" && s.phase !== "mira")) s.libre = now + s.espera; return; }
      if (now < s.sac.end) return;
      const { a, b, vivos, t0 } = s.sac; s.sac.fin = true; (s.muertes ??= []).push([a, b, t0]); fuera(s, s.players[a]); fuera(s, s.players[b]); if (G.REGRESAN) s.players[a].vuelve = s.players[b].vuelve = true;
      if (vivos.length > 1) return G.resume(s, now, t0);
      if (G.queda) return G.queda(s, vivos[0], now, t0);
      s.phase = "over"; s.over = true; s.at = s.until = now;
    },
    /** Un sacrificio NUNCA es un pedacito: se manda todo el estado (con `sac`). En La carta y Bombazo salía como si solo hubiera caminado, y nadie veía la animación
     *  hasta que los dos ya no estaban (dueño 2026-12-30). Mientras vuelan no se acepta otra jugada: si vuelan, esta fue la del sacrificio. */
    ...(G.ligero && { ligero: (s, seat, data) => (volando(s) ? null : G.ligero(s, seat, data)) }),
    /** El dueño pausó a media animación: se corre la animación; el juego ya estaba quieto desde `t0`. */
    resume(s, now, pausedAt) {
      const d = Math.max(0, now - pausedAt);
      if (!volando(s)) { G.resume(s, now, pausedAt); if (s.libre !== null) s.libre += d + Math.max(0, (s.wait || 0) - now); return; } // el 3, 2, 1 tampoco cuenta
      s.sac.at += d; s.sac.end += d;
    },
    places(s) {
      const rank = G.places(s); if (!rank || !s.sac) return rank;
      const { a, b, vivos } = s.sac, turno = (r) => (vivos.includes(r.seat) ? 0 : r.seat === b ? 1 : r.seat === a ? 2 : 3);
      return [0, 1, 2, 3].flatMap((k) => rank.filter((r) => turno(r) === k)).map((r, i) => ({ ...r, place: i + 1 }));
    },
  };
}
