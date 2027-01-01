// Bajar lo del juego sin que un tropiezo de internet lo deje a medias (dueño 2027-01-01: «que siempre carguen los juegos»). Lo de la página completa lo cuida arranque.js.
const espera = (ms) => new Promise((f) => setTimeout(f, ms));
/** `baja()` las veces que haga falta, cada vez con más calma; sin internet, en cuanto regrese. Lo que no existe (404) no se vuelve a pedir. */
export async function insiste(baja, veces = 5) {
  for (let i = 1; ; i++) {
    try { return await baja(); } catch (e) {
      if (i >= veces || e?.response?.status === 404) throw e;
      await (navigator.onLine === false ? Promise.race([new Promise((f) => addEventListener("online", f, { once: true })), espera(15_000)]) : espera(400 * 2 ** i));
    }
  }
}
/** Un archivo que está junto al index.html del juego. Publicado lleva su huella en el nombre (scripts/juegos-build.mjs), así el teléfono lo guarda para siempre. */
export const archivo = (nombre) => globalThis.JUEGO_ARCHIVOS?.[nombre] ?? nombre;
/** Para el `catch` del arranque: lo intenta otra vez solo. true = ya no hay más que hacer y se lo dijo a la persona. */
export function noCargo(e, { T, stop }) {
  console.error(e); if (globalThis.arranque?.otraVez()) return false;
  stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); globalThis.arranque?.boton(); return true;
}
