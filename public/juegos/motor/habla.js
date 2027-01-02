// La salida de la música, aparte de los efectos: se calla sola (botón de sonido, motor/botonera.js) y baja mientras Ohara habla en el live
// (solo cuando el juego está abierto dentro de /juegos: esa página oye la voz y avisa aquí).
// `bajaMusica(ctx, salida)` = a dónde se conecta la música; la `salida` es la final, no la de los efectos.
let habla = false, prendida = true; const salidas = [];
const nivel = () => (prendida ? (habla ? 0.22 : 1) : 0);
const pon = (tarda) => { for (const [ctx, g] of salidas) g.gain.setTargetAtTime(nivel(), ctx.currentTime, tarda); };
addEventListener("message", (e) => { if (e.origin !== location.origin || e.data?.ohara !== "habla") return; habla = e.data.on === true; pon(habla ? 0.09 : 0.5); });
export const ponMusica = (on) => { prendida = on; pon(0.03); };
/** ¿La tiene prendida? (para no bajar una canción que no va a oír). */
export const hayMusica = () => prendida;
export const bajaMusica = (ctx, salida) => { const g = ctx.createGain(); g.gain.value = nivel(); g.connect(salida); salidas.push([ctx, g]); return g; };
