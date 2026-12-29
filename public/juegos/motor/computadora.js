// Las computadoras: quien juega solo en la prueba (`#prueba=1`) y en la sala privada («Invitar a jugar», dueño 2026-12-29), donde juegan adentro de la
// sala (cloudflare-juegos/src/computadoras.ts). Cada <juego>-bot.js exporta lo mismo:
//   crearBots(lugares) → paso(s, t, juega)
//     · `lugares` = qué lugares juegan solos.
//     · `paso` se llama a cada rato mientras se juega: `s` = el estado completo, `t` = la hora de la sala.
//     · `juega(lugar, jugada)` = lo mismo que manda un teléfono. Regresa si valió.
// Después de una pausa se hacen de nuevo: lo que traían planeado ya no es a esa hora.
import { volando } from "./sacrificio-reglas.js";
export { volando };

/** Los juegos donde se camina: cada quien ve lo mismo que un teléfono a esa hora y numera sus jugadas. `crear(lugar)` → piensa(vista, hora) → jugada o null. */
export function caminantes(R, lugares, crear) {
  const bots = lugares.map((i) => ({ i, piensa: crear(i) }));
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s) || t < s.wait || (s.corta ?? null) !== null) return;
    const v = structuredClone(R.view(s)); R.cuenta?.(v, t);
    for (const { i, piensa } of bots) { const d = piensa(v, t); if (d) juega(i, { q: s.players[i].q + 1, t, ...d }); }
  };
}
