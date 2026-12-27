// La música baja sola mientras Ohara habla (los efectos no). Solo cuando el juego está abierto dentro de /juegos con el live: esa página oye la
// voz y avisa aquí. `bajaMusica(ctx, salida)` = a dónde se conecta la música.
let habla = false; const salidas = [];
addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.data?.ohara !== "habla") return; habla = e.data.on === true;
  for (const [ctx, g] of salidas) g.gain.setTargetAtTime(habla ? 0.22 : 1, ctx.currentTime, habla ? 0.09 : 0.5);
});
export const bajaMusica = (ctx, salida) => { const g = ctx.createGain(); g.gain.value = habla ? 0.22 : 1; g.connect(salida); salidas.push([ctx, g]); return g; };
