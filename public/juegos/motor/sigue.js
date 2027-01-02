// A quién sigue la cámara en los juegos en 3D cuando nadie juega en esta pantalla: OBS y quien solo mira (dueño 2026-12-30: «que siga a la persona que va
// ganando, o una random si están en empate, o que yo pueda elegir»). Lo escogido llega del overlay (components/live-overlay/scenes/Chests.tsx) y cambia a media partida.
//   const lente = crearSigue({ llave: (k) => sala?.camara(k) })
//   lente.elige(lista, room.seats, sirve) = a qué lugar seguir en este cuadro (−1 = a nadie). lista = [{ i, puntos }] entre quienes escoge sola · sirve(i) = ¿se puede seguir al que escogió el dueño?
//   lente.cuantas(room.camaras) = una o dos cámaras a la vez, en los juegos que las tienen (Studio → Reglas, o «Cámara en OBS» a media partida)
//   lente.lugar(room.seats) = el que escogió el dueño (−1 = ninguno) · lente.arriba = todo desde arriba · lente.por = "gana" | "empate" | "mano"
// Para probar: &sigue=2 (el lugar 2), &sigue=arriba o &camaras=1.
const CAMBIA = 12_000, MINIMO = 3_000; // cada cuánto pasa a otro si van empatados · lo menos que se queda con alguien, para no andar brincando
export function crearSigue({ llave, alto = true } = {}) { // alto = este juego se puede ver todo desde arriba
  const hash = new URLSearchParams(location.hash.slice(1)).get("sigue"), pide = Number(new URLSearchParams(location.hash.slice(1)).get("camaras"));
  let cam = hash === "arriba" ? hash : "auto", camaras = 0, desde = -1e9, quien = -1;
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== parent || parent === window || !e.data || !("camara" in e.data)) return;
    cam = e.data.camara === "arriba" || Number.isInteger(e.data.camara) ? e.data.camara : "auto"; if (e.data.camaras === 1 || e.data.camaras === 2) camaras = e.data.camaras; llave?.(e.data.llave ?? null);
  });
  const lente = {
    por: "gana",
    get arriba() { return alto && cam === "arriba"; },
    cuantas: (sala) => ((camaras || pide || sala) === 1 ? 1 : 2),
    lugar: (seats) => (Number(hash) > 0 ? Math.min(seats.length, Number(hash)) - 1 : typeof cam === "number" ? seats.findIndex((s) => s.color === cam) : -1),
    elige(lista, seats, sirve = (i) => lista.some((q) => q.i === i)) {
      const t = performance.now(), mano = lente.lugar(seats), pasa = (i, por) => { if (i !== quien) { quien = i; desde = t; } lente.por = por; return i; };
      if (mano >= 0 && sirve(mano)) return pasa(mano, "mano");
      if (lente.arriba || !lista.length) return pasa(-1, "gana");
      const top = Math.max(...lista.map((q) => q.puntos)), van = lista.filter((q) => q.puntos === top).map((q) => q.i), por = van.length > 1 ? "empate" : "gana", va = van.includes(quien);
      if (lista.some((q) => q.i === quien) && lente.por !== "mano" && t - desde < (va ? (por === "gana" ? Infinity : CAMBIA) : MINIMO)) return pasa(quien, va ? por : lente.por);
      const otros = van.length > 1 ? van.filter((i) => i !== quien) : van; return pasa(otros[Math.floor(Math.random() * otros.length)], por);
    },
  };
  return lente;
}
