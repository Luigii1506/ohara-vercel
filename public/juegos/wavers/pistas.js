// Las 3 pistas de «Carrera de wavers», como lista de tramos: [grados (derecha +, izquierda −) o 0 si es recto, radio o largo en metros, altura a la que llega, orilla, { … }].
//   orilla: "p" = pasto (se puede cortar camino, pero frena) y luego barda · "b" = barda luego luego · "n" = nada: te caes
//   { w: medio ancho · pasto: cuánto · t: de qué está hecho el piso · libre: se estira para que la vuelta cierre }
// Las curvas van de 44 a 75 m de radio, como en Mario Kart (docs/juego-wavers.md). `en`, `de` y `a` = en qué tramo y fracción: 3.5 = a la mitad del tramo 3. `lat` y `l0` = metros a la derecha del centro.
// Lo que hay encima: rampas (planea = te avienta y vuelas; hueco = metros sin piso) · cajas (filas) · chorros (turbo) · oros [dónde, cuántos, de qué lado a qué lado, arco] · zonas (frenan) · muros (macizos)
//   · ramales (atajos) · y lo propio de cada pista: olas, bolas, tuneles, rayos.
export const PISTAS = [
  {
    id: "playa", nombre: "Playa Ángel", ancho: 7, pasto: 8, piso: "nube",
    tramos: [
      [0, 120, 3, "p", { w: 8, t: "arena", libre: true }], [80, 62, 3.5, "p", { w: 8, t: "arena" }], [0, 24, 4, "p", { w: 7.6, t: "arena" }], [-70, 58, 8, "p"], [0, 44, 12, "b"], [80, 56, 17, "b"], [0, 40, 21, "b"],
      [100, 55, 17, "b", { t: "tobogan", w: 6.6 }], [-60, 54, 12, "b", { t: "tobogan", w: 6.6 }], [0, 30, 10, "b", { t: "tobogan", w: 7 }], [0, 120, 3, "n", { w: 8 }], [0, 30, 3, "n", { t: "madera", w: 7.6 }], [100, 58, 3, "n", { t: "madera", w: 7.2 }],
      [0, 50, 3, "p", { t: "arena", libre: true }], [-45, 60, 3, "p", { t: "arena" }], [75, 58, 3, "p", { t: "arena", w: 7.6 }], [0, 60, 3, "p", { w: 8, t: "arena", libre: true }], [100, 58, 3, "p", { w: 8, t: "arena" }], [0, 34, 3, "p", { w: 8, t: "arena" }],
    ],
    rampas: [{ en: 9.98, largo: 10, planea: true, hueco: 104 }],
    cajas: [2.3, 6.4, 13.4, 16.15], chorros: [{ en: 5.2, lat: 3 }, { en: 8.1, lat: -2.5 }, { en: 16.62, lat: 4 }],
    oros: [[1.3, 5, 3, 4], [3.3, 5, -3, -4], [5.3, 6, 3, 4], [7.2, 7, 3, 3.5], [10.2, 8, -3, 3, 2], [12.3, 5, -4, -4], [14.2, 5, -3, -3], [15.3, 5, 4], [16.3, 5, -4], [17.3, 6, 4, 4.5]],
    /** Olas de nube que cruzan la playa: si te agarran arriba, brincas (y al caer, turbo). */
    olas: [{ de: 0.25, a: 0.97, n: 2, v: 7 }, { de: 16.3, a: 16.97, n: 1, v: 7 }],
    // Por debajo del muelle
    ramales: [{ de: 11.3, a: 12.97, lado: 1, ancho: 3.6, baja: 2.6, t: "arena", chorros: [{ en: 0.45 }], oros: 5 }],
  },
  {
    id: "bosque", nombre: "Upper Yard", ancho: 6.6, pasto: 7, piso: "rio",
    tramos: [
      [0, 110, 4, "p", { libre: true }], [-65, 62, 5, "p"], [110, 56, 7, "p"], [0, 60, 8, "b", { libre: true }], [-95, 54, 9, "b"], [70, 52, 10, "b"], [0, 50, 11, "b", { t: "escama", w: 6.2 }], [85, 52, 13, "b", { t: "escama", w: 6.2 }], [0, 70, 14, "p", { t: "pantano", w: 8, pasto: 5 }],
      [90, 58, 15, "b", { t: "hierro" }], [0, 110, 17, "b", { t: "hierro", w: 7.4, libre: true }], [-70, 54, 19, "b", { t: "ruina" }], [0, 50, 21, "b", { t: "ruina" }], [95, 58, 21, "b", { t: "ruina" }], [0, 40, 21, "b", { t: "ruina" }], [0, 100, 6, "n", { w: 7.4, libre: true }], [70, 62, 5, "p"], [70, 60, 4, "p"], [0, 34, 4, "p"],
    ],
    rampas: [{ en: 14.98, largo: 10, planea: true, hueco: 78 }],
    cajas: [1.6, 6.15, 10.05, 16.2], chorros: [{ en: 8.5, lat: -5.2 }, { en: 3.85, lat: 0 }, { en: 17.6, lat: 2.5 }],
    oros: [[0.4, 5, -3, 3], [2.25, 6, 3.5, 4], [6.5, 9, 0], [9.3, 6, 3.5], [11.3, 5, -3.5], [13.3, 6, -3.5, -4], [15.15, 8, 3, -3, 2], [17.2, 5, 3.5]],
    // Las cuatro pruebas: las bolas de Satori, los hilos de Shura, el pantano de Gedatsu y el hierro de Ohm
    bolas: [{ en: 1.95, r: 1.25, va: 4.2, t: 3.1, f: 0 }, { en: 2.3, r: 1.25, va: 4.2, t: 2.7, f: 0.45 }, { en: 2.6, r: 1.25, va: 4.2, t: 3.3, f: 0.2 }, { en: 2.9, r: 1.25, va: 4.2, t: 2.9, f: 0.7 }, { en: 3.3, r: 1.25, va: 3.6, t: 2.6, f: 0.1 }],
    zonas: [{ de: 4.05, a: 4.3, l0: -6, l1: -1, k: "hilo" }, { de: 4.45, a: 4.7, l0: 0.5, l1: 6, k: "hilo" }, { de: 4.86, a: 5.15, l0: -2.5, l1: 2.5, k: "hilo" }, { de: 5.35, a: 5.6, l0: 0.5, l1: 6, k: "hilo" },
      { de: 8.08, a: 8.36, l0: -7.6, l1: 1.5, k: "lodo" }, { de: 8.42, a: 8.68, l0: -2, l1: 7.6, k: "lodo" }, { de: 8.74, a: 9.02, l0: -7.6, l1: 1, k: "lodo" }],
    muros: [[9.35, 4.4], [9.7, -4], [10.14, 0], [10.26, 5.4], [10.26, -5.4], [10.42, -2.6], [10.42, 2.6], [10.58, 0], [10.72, 5], [10.72, -5]].map(([en, lat]) => ({ en, lat, r: 0.95 })),
    tuneles: [{ de: 6.04, a: 7.94 }],
    // Entre las ruinas
    ramales: [{ de: 12.4, a: 14.1, lado: 1, ancho: 3.1, t: "ruina", oros: 5 }],
  },
  {
    id: "tormenta", nombre: "La tormenta de Enel", ancho: 6.4, pasto: 0, piso: "trueno",
    tramos: [
      [0, 50, 4, "n", { w: 7.4 }], [0, 30, 6, "n"], [0, 134, 56, "n", { w: 7 }], [60, 56, 54, "n", { t: "tallo" }], [480, 51, 32, "n", { t: "tallo" }], [0, 50, 30, "n", { libre: true }], [-35, 70, 29, "n"], [35, 70, 28, "n"], [0, 30, 28, "n", { libre: true }],
      [-145, 47, 24, "n", { t: "oro" }], [0, 40, 20, "n", { libre: true }], [-155, 52, 12, "n"], [60, 52, 8, "n"], [-60, 54, 5, "n"], [120, 54, 4, "n", { w: 7 }], [0, 34, 4, "n", { w: 7.4 }],
    ],
    rampas: [{ en: 1.98, largo: 12, planea: true, hueco: 106, v: 34.2, g: 12.47 }],
    cajas: [0.6, 4.45, 8.4, 11.1], chorros: [{ en: 4.2, lat: 2.5 }, { en: 4.7, lat: 2.5 }, { en: 5.75, lat: 0 }, { en: 11.5, lat: -2.5 }, { en: 14.5, lat: 2.5 }],
    oros: [[2.2, 9, -2, 2, 4], [3.4, 5, 3], [4.1, 7, 3.5], [4.55, 7, -3, 3], [5.2, 6, -3, 3], [6.3, 5, -3], [9.3, 6, 3], [10.4, 5, -3, 3], [11.3, 5, -3.5], [13.2, 4, -3], [14.3, 5, 3.5]],
    /** Dónde caen los rayos de Enel. */
    rayos: [{ de: 3.5, a: 4.98, cada: 2.1 }, { de: 5.1, a: 6.95, cada: 1.7 }, { de: 10.1, a: 11.9, cada: 1.9 }],
    // De un brinco, a la otra orilla
    ramales: [{ de: 9.14, a: 9.9, lado: -1, ancho: 2.9, o: "n", t: "oro", rampas: [{ en: 0.36, largo: 7, alto: 1, hueco: 22 }], oros: 3 }],
  },
];
