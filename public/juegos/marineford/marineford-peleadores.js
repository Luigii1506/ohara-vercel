// Los peleadores de «La batalla de Marineford»: puros números, sin dibujo. Agregar uno = otro bloque aquí (todos traen los MISMOS golpes, con otros datos) + su forma de verse en marineford-gente.js.
//
// Un golpe: t = cuánto dura · de/a = de qué cuadro a qué cuadro pega · m = por dónde va la punta [cuadro, x, y] (viendo a la derecha, desde sus pies) · r = tamaño · d = daño ·
// dir = hacia dónde avienta · b + g × daño/100 = cuánto · con = con qué pega (R L manos · PR PRL pies · E espada · G gira todo · F a su alrededor · C cabezazo · B panza · M metralleta) ·
// sigue = desde cuándo sale el siguiente · lag = lo que tardas al caer con él a medias · largo = si le das con el brazo (o el filo cerca de la mano) y no con la punta, cuánto vale ·
// carga = el cuadro donde se detiene mientras lo mantienes · espera / pasa = si lo mantienes se vuelve ese otro · lados = avienta a cada quien para su lado · cada = vuelve a pegar cada tantos cuadros ·
// aguanta = [de, a] lo que le peguen no lo mueve · agarre = le gana al escudo y lo avienta · rebota = lo que le peguen se regresa · contra = [de, a, golpe] para y contesta ·
// avanza = [de, a, qué tan rápido] · despega = [cuadro, para arriba, cuánto se dirige] · tira = [cuadro, qué, x, y] · mantiene = [cuadro, golpe] si sigues apretando Especial · otra = [a qué cuadro regresa, veces, con qué acaba]
//
// Cada quien: toca · lado · abajo · sube son sus cuatro especiales. Regla del dueño: TODOS pueden regresar al escenario (lado avanza y sube despega); lo revisa prueba-marineford.mjs.
const LUFFY = {
  j1: { es: "Combo 1", t: 22, sigue: 12, con: "R", de: 7, a: 10, r: 0.42, d: 3, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [4, -0.7, 1], [7, 2.2, 1], [11, 2.2, 1], [19, 0.4, 0.9]] },
  j2: { es: "Combo 2", t: 21, sigue: 11, con: "L", de: 5, a: 8, r: 0.42, d: 3, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [2, -0.5, 1.1], [5, 2.4, 1.15], [9, 2.4, 1.15], [18, 0.4, 0.9]] },
  j3: { es: "Combo 3", t: 36, con: "RL", de: 9, a: 12, r: 0.55, d: 6, dir: [0.82, 0.57], b: 3.6, g: 11, largo: 0.8, m: [[0, 0.4, 0.9], [7, -1.2, 1], [9, 2.9, 1.05], [14, 2.9, 1.05], [28, 0.4, 0.9]] },
  arriba: { es: "Patada arriba", t: 28, espera: 5, pasa: "cielo", con: "PR", de: 7, a: 13, r: 0.5, d: 7, dir: [0.12, 0.99], b: 4.6, g: 10, m: [[0, 0.3, 0.2], [4, 0.9, 0.2], [7, 1.7, 1.5], [10, 0.6, 3.3], [13, -0.7, 2.9], [23, 0.2, 0.2]] },
  barre: { es: "Barrida", t: 25, espera: 5, pasa: "vuelta", con: "PR", de: 6, a: 10, r: 0.4, d: 6, dir: [0.3, 0.95], b: 3.4, g: 4, m: [[0, 0.3, 0.2], [3, -0.4, 0.3], [6, 2.7, 0.25], [11, 2.6, 0.25], [20, 0.3, 0.2]] },
  fuerte: { es: "Bazuca", t: 46, carga: 10, con: "RL", de: 14, a: 17, r: 0.62, d: 14, dir: [0.8, 0.6], b: 5, g: 20, largo: 0.75, m: [[0, 0.4, 1], [10, -2.1, 1.1], [14, 3.7, 1.05], [20, 3.6, 1.05], [38, 0.4, 0.9]] },
  cielo: { es: "Patada al cielo", t: 46, carga: 10, con: "PR", de: 13, a: 20, r: 0.62, d: 13, dir: [0.1, 0.995], b: 5, g: 12, largo: 0.8, m: [[0, 0.3, 0.2], [10, -0.7, 0.25], [13, 1.7, 0.7], [16, 1.5, 3.2], [20, -0.3, 4.2], [25, -0.3, 4], [38, 0.3, 0.2]] },
  vuelta: { es: "Barrida doble", t: 48, carga: 10, con: "PR", de: 13, a: 24, r: 0.5, d: 12, lados: true, dir: [0.9, 0.44], b: 5, g: 16, largo: 0.8, m: [[0, 0.3, 0.2], [10, -0.7, 0.3], [13, 2.9, 0.3], [16, 2.9, 0.3], [20, -2.9, 0.3], [24, -2.9, 0.3], [38, 0.3, 0.2]] },
  carrera: { es: "Barrida corriendo", t: 36, con: "PR", de: 6, a: 17, r: 0.5, d: 8, dir: [0.55, 0.83], b: 4.5, g: 9, m: [[0, 0.3, 0.2], [6, 1.5, 0.45], [18, 1.5, 0.4], [30, 0.3, 0.2]] },
  giro: { es: "Aire: giro", t: 36, con: "G", de: 5, a: 20, r: 1.3, d: 7, dir: [0.75, 0.66], b: 3.4, g: 11, lag: 5, m: [[0, 0, 0.95]] },
  frente: { es: "Aire: rifle", t: 36, con: "R", de: 9, a: 13, r: 0.5, d: 10, dir: [0.85, 0.52], b: 4, g: 16, lag: 9, largo: 0.75, m: [[0, 0.4, 0.9], [7, -1.3, 1.1], [9, 2.9, 0.95], [14, 2.9, 0.95], [27, 0.4, 0.9]] },
  atras: { es: "Aire: coz", t: 34, con: "PR", de: 7, a: 10, r: 0.5, d: 11, dir: [-0.87, 0.5], b: 4.5, g: 18, lag: 8, largo: 0.75, m: [[0, 0.2, 0.3], [5, 0.7, 0.5], [7, -2.5, 0.9], [11, -2.5, 0.9], [24, 0, 0.3]] },
  techo: { es: "Aire: para arriba", t: 31, con: "RL", de: 6, a: 11, r: 0.55, d: 8, dir: [0.08, 0.997], b: 3.4, g: 13, lag: 7, m: [[0, 0.3, 0.9], [4, 0.2, 0.4], [6, 0.2, 3.7], [12, 0.2, 3.6], [24, 0.3, 0.9]] },
  pisa: { es: "Aire: pisotón", t: 38, con: "PRL", de: 13, a: 19, r: 0.55, d: 11, dir: [0.12, -0.99], b: 4, g: 13, lag: 13, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0, 0.2], [9, 0, 0.8], [13, 0, -2], [20, 0, -1.9], [32, 0, 0.1]] },
  toca: { es: "Pistola", t: 42, mantiene: [9, "metralla"], con: "R", de: 12, a: 19, r: 0.5, d: 9, dir: [0.88, 0.47], b: 3.4, g: 11, lag: 9, largo: 0.6, m: [[0, 0.4, 0.9], [9, -1.6, 1.1], [15, 6.4, 1.05], [20, 6.2, 1.05], [31, 0.4, 0.9]] },
  metralla: { es: "Metralleta", t: 12, otra: [6, 18, "j3"], con: "M", de: 7, a: 9, r: 0.75, d: 1.6, dir: [0.97, 0.24], b: 0.55, g: 0.05, lag: 12, m: [[0, 0.4, 1], [7, 3, 1.05], [11, 2.8, 1]] },
  lado: { es: "Campana", t: 46, avanza: [10, 25, 0.42], con: "C", de: 11, a: 25, r: 0.85, d: 10, dir: [0.8, 0.6], b: 4.8, g: 14, lag: 14, m: [[0, 0.2, 1.1], [11, 0.7, 1]] },
  abajo: { es: "Globo", t: 48, rebota: [4, 29], con: "B", de: 5, a: 29, r: 1.4, d: 5, dir: [0.84, 0.54], b: 6.5, g: 3, lag: 14, m: [[0, 0, 0.95]] },
  sube: { es: "Cohete", t: 44, despega: [9, 0.46, 0.2], con: "RL", de: 9, a: 24, r: 0.65, d: 7, dir: [0.2, 0.98], b: 4.5, g: 6, lag: 18, m: [[0, 0.3, 0.9], [7, 0.3, 0.2], [10, 0.5, 3], [24, 0.4, 2.6], [32, 0.3, 1.6]] },
  agarra: { es: "Agarrar", t: 36, con: "RL", de: 7, a: 10, r: 0.5, d: 0, dir: [1, 0], b: 0, g: 0, m: [[0, 0.4, 0.9], [4, -0.3, 1], [7, 2.3, 1], [11, 2.3, 1], [24, 0.4, 0.9]] },
  parate: { es: "Levantarse pegando", t: 36, con: "G", de: 10, a: 17, r: 1.4, d: 6, dir: [0.85, 0.52], b: 5, g: 3, m: [[0, 0, 0.5]] },
  subeG: { es: "Subir pegando", t: 42, con: "R", de: 16, a: 20, r: 0.5, d: 8, dir: [0.85, 0.52], b: 5, g: 6, m: [[0, 0.4, 0.9], [12, -0.6, 1], [16, 2.5, 0.8], [21, 2.5, 0.8], [34, 0.4, 0.9]] },
  tiraA: { es: "Aventar al frente", t: 28, suelta: 11, con: "RL", d: 8, dir: [0.8, 0.6], b: 5, g: 6, m: [[0, 1, 1], [8, -0.6, 1.3], [11, 2.4, 1.2], [22, 0.4, 0.9]] },
  tiraB: { es: "Aventar atrás", t: 34, suelta: 16, con: "RL", d: 10, dir: [-0.8, 0.6], b: 6, g: 14, m: [[0, 1, 1], [8, 0.4, 2.3], [16, -2.3, 1.3], [26, 0.4, 0.9]] },
};

// ---------- Ace: dispara. Ligero y rápido; de lejos manda, de cerca pega menos ----------
const ACE = {
  j1: { es: "Combo 1", t: 20, sigue: 11, con: "R", de: 6, a: 9, r: 0.42, d: 2.5, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [3, -0.5, 1], [6, 1.9, 1], [10, 1.9, 1], [17, 0.4, 0.9]] },
  j2: { es: "Combo 2", t: 20, sigue: 11, con: "L", de: 5, a: 8, r: 0.42, d: 2.5, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [2, -0.4, 1.1], [5, 2, 1.15], [9, 2, 1.15], [17, 0.4, 0.9]] },
  j3: { es: "Combo 3", t: 35, con: "PR", de: 8, a: 12, r: 0.6, d: 6, fuego: 1, dir: [0.8, 0.6], b: 3.8, g: 11, largo: 0.8, m: [[0, 0.3, 0.3], [5, -0.5, 0.5], [8, 2.3, 1.2], [13, 2.3, 1.3], [27, 0.3, 0.2]] },
  arriba: { es: "Gancho de fuego", t: 27, espera: 5, pasa: "cielo", con: "R", fuego: 1, de: 6, a: 12, r: 0.5, d: 6.5, dir: [0.1, 0.995], b: 4.6, g: 9.5, m: [[0, 0.4, 0.8], [4, 0.9, 0.5], [6, 1.5, 1.3], [9, 0.7, 2.9], [13, -0.3, 2.9], [22, 0.3, 0.9]] },
  barre: { es: "Barrida", t: 24, espera: 5, pasa: "vuelta", con: "PR", de: 6, a: 10, r: 0.4, d: 5.5, dir: [0.3, 0.95], b: 3.4, g: 4, m: [[0, 0.3, 0.2], [3, -0.4, 0.3], [6, 2.3, 0.25], [11, 2.3, 0.25], [19, 0.3, 0.2]] },
  fuerte: { es: "Puño de fuego", t: 48, carga: 10, con: "R", fuego: 2, de: 14, a: 19, r: 0.85, d: 13, dir: [0.84, 0.54], b: 5, g: 19, largo: 0.75, m: [[0, 0.4, 1], [10, -1.1, 1.1], [14, 3, 1.05], [18, 3.9, 1.05], [24, 3.4, 1.05], [38, 0.4, 0.9]] },
  cielo: { es: "Llamarada", t: 47, carga: 10, con: "RL", fuego: 2, de: 13, a: 21, r: 0.75, d: 12, dir: [0.06, 0.998], b: 5, g: 11.5, largo: 0.85, m: [[0, 0.3, 0.8], [10, 0.3, 0.3], [13, 0.6, 1.6], [17, 0.3, 3.9], [22, 0.2, 3.9], [36, 0.3, 0.9]] },
  vuelta: { es: "Aro de fuego", t: 47, carga: 10, con: "F", fuego: 2, de: 13, a: 20, r: 2, d: 11.5, lados: true, dir: [0.86, 0.51], b: 5, g: 16, m: [[0, 0, 0.7]] },
  carrera: { es: "Patada corriendo", t: 35, con: "PR", fuego: 1, de: 6, a: 16, r: 0.5, d: 7.5, dir: [0.6, 0.8], b: 4.5, g: 9, m: [[0, 0.3, 0.3], [6, 1.5, 0.8], [17, 1.5, 0.7], [30, 0.3, 0.2]] },
  giro: { es: "Aire: giro", t: 34, con: "G", fuego: 1, de: 5, a: 18, r: 1.25, d: 6.5, dir: [0.75, 0.66], b: 3.4, g: 11, lag: 5, m: [[0, 0, 0.95]] },
  frente: { es: "Aire: patada", t: 34, con: "PR", fuego: 1, de: 8, a: 13, r: 0.55, d: 9, dir: [0.86, 0.51], b: 4, g: 15.5, lag: 9, largo: 0.8, m: [[0, 0.3, 0.3], [5, -0.5, 0.5], [8, 2.3, 0.9], [14, 2.2, 0.8], [26, 0.2, 0.2]] },
  atras: { es: "Aire: codazo", t: 33, con: "L", fuego: 1, de: 7, a: 11, r: 0.55, d: 10.5, dir: [-0.87, 0.5], b: 4.4, g: 17, lag: 8, largo: 0.8, m: [[0, 0.3, 0.9], [5, 0.7, 1], [7, -2, 1.1], [12, -2, 1.1], [24, 0.2, 0.9]] },
  techo: { es: "Aire: para arriba", t: 30, con: "PR", fuego: 1, de: 6, a: 12, r: 0.55, d: 7.5, dir: [0.08, 0.997], b: 3.4, g: 12.5, lag: 7, m: [[0, 0.3, 0.3], [4, 1, 0.7], [6, 1, 2.2], [9, 0.1, 3], [13, -0.8, 2.3], [23, 0.2, 0.2]] },
  pisa: { es: "Aire: meteoro", t: 38, con: "PRL", fuego: 1, de: 12, a: 19, r: 0.55, d: 10.5, dir: [0.12, -0.99], b: 4, g: 12.5, lag: 13, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0, 0.2], [8, 0, 0.8], [12, 0, -1.4], [20, 0, -1.3], [32, 0, 0.1]] },
  toca: { es: "Pistola de fuego", t: 30, mantiene: [13, "rafaga"], con: "R", dedo: 1, tira: [9, "bala", 1.2, 1.08], lag: 6, m: [[0, 0.4, 0.9], [6, 0.9, 1.05], [9, 1.15, 1.08], [20, 1.05, 1.05], [28, 0.4, 0.9]] },
  rafaga: { es: "Ráfaga", t: 11, otra: [2, 7, null], con: "RL", dedo: 1, tira: [5, "chispa", 1.2, 1.08], lag: 9, m: [[0, 1, 1.05], [5, 1.2, 1.1], [11, 1, 1.05]] },
  lado: { es: "Kagero", t: 44, avanza: [9, 24, 0.43], con: "F", fuego: 2, de: 10, a: 24, r: 1, d: 9, dir: [0.8, 0.6], b: 4.8, g: 13.5, lag: 13, m: [[0, 0, 0.95], [10, 0.45, 0.95]] },
  abajo: { es: "Luciérnagas", t: 38, con: "RL", dedo: 1, tira: [15, "luz", 1.6, 1], lag: 8, m: [[0, 0.3, 0.9], [8, -0.3, 1.2], [15, 1.2, 1.2], [26, 0.9, 1]] },
  sube: { es: "Pilar de fuego", t: 44, despega: [9, 0.465, 0.2], con: "F", fuego: 2, de: 9, a: 27, cada: 5, r: 1.05, d: 2.2, dir: [0.1, 0.99], b: 4, g: 1.5, lag: 18, m: [[0, 0, 0.9]] },
  agarra: { es: "Agarrar", t: 36, con: "RL", de: 7, a: 10, r: 0.5, d: 0, dir: [1, 0], b: 0, g: 0, m: [[0, 0.4, 0.9], [4, -0.3, 1], [7, 2, 1], [11, 2, 1], [24, 0.4, 0.9]] },
  parate: { ...LUFFY.parate, fuego: 1 }, subeG: { ...LUFFY.subeG, con: "PR", fuego: 1 },
  tiraA: { es: "Aventar al frente", t: 28, suelta: 11, con: "RL", fuego: 1, d: 8, dir: [0.84, 0.54], b: 5.2, g: 6, m: LUFFY.tiraA.m }, tiraB: { ...LUFFY.tiraB, d: 9, g: 13 },
};

// ---------- Mihawk: la espada más grande. Llega lejos y la punta pega más; tarda un poquito más en salir ----------
const MIHAWK = {
  j1: { es: "Tajo 1", t: 26, sigue: 14, con: "E", de: 9, a: 12, r: 0.34, d: 3.5, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.5, 0.4], [5, -1.1, 2.4], [8, 1, 3.1], [10, 2.6, 1.8], [13, 2.6, 0.5], [22, 0.6, 0.4]] },
  j2: { es: "Tajo 2", t: 25, sigue: 14, con: "E", de: 7, a: 10, r: 0.34, d: 3.5, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 2.2, 0.4], [4, 1.4, 0.2], [7, 2.7, 0.9], [10, 2.3, 2.3], [13, 0.9, 3.1], [21, 0.6, 0.5]] },
  j3: { es: "Tajo 3", t: 40, con: "E", de: 11, a: 15, r: 0.42, d: 7, dir: [0.84, 0.54], b: 3.8, g: 11.5, largo: 0.8, m: [[0, 0.5, 1], [8, -2.1, 1.3], [11, 1.6, 0.9], [13, 3.1, 1.05], [17, 3, 1.3], [31, 0.5, 0.5]] },
  arriba: { es: "Tajo arriba", t: 32, espera: 5, pasa: "cielo", con: "E", de: 8, a: 14, r: 0.42, d: 7.5, dir: [0.12, 0.99], b: 4.6, g: 10, largo: 0.85, m: [[0, 0.5, 0.4], [5, 1.3, 0.2], [8, 2.6, 1.1], [11, 1.8, 3], [14, -0.4, 3.6], [25, 0.5, 0.5]] },
  barre: { es: "Tajo bajo", t: 29, espera: 5, pasa: "vuelta", con: "E", de: 8, a: 12, r: 0.34, d: 6.5, dir: [0.35, 0.94], b: 3.4, g: 4.5, m: [[0, 0.5, 0.4], [5, -0.6, 0.3], [8, 2.2, 0.15], [10, 3, 0.25], [13, 2.9, 0.35], [23, 0.5, 0.4]] },
  fuerte: { es: "Tajo negro", t: 52, carga: 12, con: "E", de: 17, a: 21, r: 0.5, d: 15, dir: [0.8, 0.6], b: 5, g: 20, largo: 0.75, m: [[0, 0.5, 0.6], [12, -1.9, 2.5], [16, 0.6, 3.5], [18, 3, 2.2], [20, 3.3, 0.9], [24, 2.9, 0.3], [42, 0.5, 0.5]] },
  cielo: { es: "Luna creciente", t: 52, carga: 12, con: "E", de: 15, a: 23, r: 0.55, d: 13.5, dir: [0.08, 0.997], b: 5, g: 12.5, largo: 0.8, m: [[0, 0.5, 0.4], [12, 1.4, 0.15], [15, 2.9, 1], [18, 2, 3.4], [21, -0.4, 4], [24, -1.9, 3], [40, 0.5, 0.5]] },
  vuelta: { es: "Molino", t: 52, carga: 12, con: "E", de: 15, a: 27, r: 0.42, d: 12.5, lados: true, dir: [0.9, 0.44], b: 5, g: 16, largo: 0.8, m: [[0, 0.5, 0.4], [12, -1, 0.5], [15, 2.4, 0.25], [18, 3, 0.35], [20, 1.2, 0.5], [23, -2.4, 0.3], [27, -3, 0.35], [42, 0.5, 0.4]] },
  carrera: { es: "Tajo corriendo", t: 38, con: "E", de: 8, a: 16, r: 0.42, d: 8.5, dir: [0.6, 0.8], b: 4.5, g: 9, m: [[0, 0.5, 0.6], [5, -1.4, 0.9], [8, 2, 0.5], [12, 2.5, 0.8], [17, 2, 1.8], [30, 0.5, 0.5]] },
  giro: { es: "Aire: molino", t: 38, con: "E", de: 7, a: 21, r: 0.45, d: 7.5, lados: true, dir: [0.75, 0.66], b: 3.4, g: 11, lag: 6, m: [[0, 0.5, 0.6], [5, 0.5, 3], [9, 2.5, 1.4], [13, 0.9, -0.9], [17, -2.1, 0.8], [21, -0.9, 2.9], [30, 0.5, 0.6]] },
  frente: { es: "Aire: tajo", t: 38, con: "E", de: 10, a: 15, r: 0.44, d: 10.5, dir: [0.84, 0.54], b: 4, g: 16, lag: 10, largo: 0.78, m: [[0, 0.5, 0.6], [7, -1, 2.9], [10, 1.9, 2.9], [12, 3.1, 1.4], [15, 2.4, -0.2], [28, 0.5, 0.5]] },
  atras: { es: "Aire: revés", t: 36, con: "E", de: 8, a: 12, r: 0.44, d: 11, dir: [-0.87, 0.5], b: 4.5, g: 17, lag: 9, largo: 0.78, m: [[0, 0.5, 0.6], [5, 1, 1.5], [8, -1.6, 2.2], [10, -2.9, 1.2], [13, -2.7, 0.5], [26, 0.5, 0.5]] },
  techo: { es: "Aire: para arriba", t: 34, con: "E", de: 7, a: 13, r: 0.46, d: 8.5, dir: [0.08, 0.997], b: 3.4, g: 13, lag: 8, m: [[0, 0.5, 0.6], [4, 1.9, 1.1], [7, 1.8, 2.7], [10, 0.1, 3.9], [13, -1.8, 2.7], [26, 0.5, 0.6]] },
  pisa: { es: "Aire: estocada abajo", t: 42, con: "E", de: 14, a: 21, r: 0.42, d: 11.5, dir: [0.12, -0.99], b: 4, g: 13, lag: 15, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0.5, 0.6], [10, 0.3, 2.6], [14, 0.1, -1.9], [22, 0.1, -1.8], [35, 0.5, 0.5]] },
  toca: { es: "Corte volador", t: 44, mantiene: [13, "corteG"], con: "E", tira: [17, "corte", 1.8, 1.05], lag: 10, m: [[0, 0.5, 0.6], [12, -1.8, 2], [17, 2.2, 1.9], [21, 2.5, 0.4], [34, 0.5, 0.5]] },
  corteG: { es: "Corte mayor", t: 62, con: "E", tira: [33, "media", 2, 1.2], lag: 14, aura: 30, m: [[0, -1.8, 2], [28, -2, 2.5], [33, 2.4, 2.4], [38, 2.7, 0.3], [52, 0.5, 0.5]] },
  lado: { es: "Estocada", t: 47, avanza: [11, 24, 0.45], con: "E", de: 12, a: 24, r: 0.42, d: 9.5, dir: [0.84, 0.54], b: 4.8, g: 13.5, lag: 15, largo: 0.85, m: [[0, 0.5, 0.6], [9, -0.9, 1], [12, 2.7, 1], [25, 2.7, 1], [37, 0.5, 0.5]] },
  abajo: { es: "Contra", t: 50, contra: [5, 30, "replica"], con: "E", lag: 14, m: [[0, 0.5, 0.6], [5, 0.8, 2.9], [30, 0.8, 2.9], [42, 0.5, 0.5]] },
  replica: { es: "Contestación", t: 38, con: "E", de: 6, a: 11, r: 0.6, d: 9, dir: [0.84, 0.54], b: 5.5, g: 13, m: [[0, 0.8, 2.9], [4, -1.8, 1.5], [6, 1.8, 1], [9, 3.4, 1.1], [13, 3.2, 1.2], [28, 0.5, 0.5]] },
  sube: { es: "Tajo ascendente", t: 46, despega: [10, 0.46, 0.2], con: "E", de: 9, a: 25, r: 0.5, d: 8, dir: [0.15, 0.98], b: 4.5, g: 7, lag: 19, m: [[0, 0.5, 0.5], [8, 0.9, 0.1], [11, 2.5, 1.2], [15, 1.4, 3.3], [25, 0.3, 3.5], [34, 0.5, 1]] },
  agarra: { es: "Agarrar", t: 36, con: "L", de: 7, a: 10, r: 0.5, d: 0, dir: [1, 0], b: 0, g: 0, m: [[0, 0.4, 0.9], [4, 0.1, 1], [7, 1.8, 1], [11, 1.8, 1], [24, 0.4, 0.9]] },
  parate: { es: "Levantarse pegando", t: 37, con: "E", de: 11, a: 20, r: 0.42, d: 6.5, lados: true, dir: [0.85, 0.52], b: 5, g: 3, m: [[0, 0.5, 0.3], [8, -0.9, 0.4], [11, 2.3, 0.3], [14, 2.6, 0.4], [17, -1.8, 0.4], [20, -2.5, 0.3], [30, 0.5, 0.4]] },
  subeG: { es: "Subir pegando", t: 43, con: "E", de: 17, a: 21, r: 0.42, d: 8, dir: [0.85, 0.52], b: 5, g: 6, m: [[0, 0.5, 0.6], [12, -0.8, 1.6], [17, 2.5, 1], [22, 2.6, 0.5], [34, 0.5, 0.5]] },
  tiraA: { es: "Aventar al frente", t: 28, suelta: 11, con: "L", d: 8, dir: [0.8, 0.6], b: 5, g: 6, m: LUFFY.tiraA.m }, tiraB: { ...LUFFY.tiraB, con: "L" },
};

// ---------- Crocodile: el pesado. Cuesta sacarlo, agarra de lejos y estorba con arena; camina lento ----------
const CROCODILE = {
  j1: { es: "Garfio 1", t: 24, sigue: 13, con: "L", de: 8, a: 11, r: 0.46, d: 3.5, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [5, -0.7, 1.4], [8, 2.1, 1.2], [12, 2.1, 0.9], [20, 0.4, 0.9]] },
  j2: { es: "Garfio 2", t: 24, sigue: 13, con: "R", arena: 1, de: 6, a: 9, r: 0.46, d: 3.5, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [3, -0.5, 1.1], [6, 2.3, 1.1], [10, 2.3, 1.1], [20, 0.4, 0.9]] },
  j3: { es: "Garfio 3", t: 40, con: "L", de: 11, a: 15, r: 0.6, d: 7.5, dir: [0.78, 0.62], b: 4, g: 11.5, largo: 0.8, m: [[0, 0.4, 0.9], [8, -1.3, 0.6], [11, 2.2, 0.7], [15, 2.3, 2], [30, 0.4, 0.9]] },
  arriba: { es: "Garfio arriba", t: 31, espera: 5, pasa: "cielo", con: "L", de: 8, a: 14, r: 0.56, d: 8, dir: [0.1, 0.995], b: 4.8, g: 10, m: [[0, 0.4, 0.8], [5, 1.1, 0.4], [8, 1.9, 1.3], [11, 1, 3.1], [14, -0.4, 3.2], [25, 0.4, 0.9]] },
  barre: { es: "Arena al piso", t: 28, espera: 5, pasa: "vuelta", con: "R", arena: 1, de: 7, a: 12, r: 0.44, d: 6.5, dir: [0.3, 0.95], b: 3.6, g: 4.5, m: [[0, 0.4, 0.7], [4, 0.2, 0.4], [7, 2.5, 0.25], [12, 2.9, 0.25], [22, 0.4, 0.8]] },
  fuerte: { es: "Garfio de oro", t: 54, carga: 12, aguanta: [6, 17], con: "L", de: 17, a: 21, r: 0.75, d: 16.5, dir: [0.8, 0.6], b: 5.2, g: 20, largo: 0.75, m: [[0, 0.4, 1], [12, -1.8, 1.5], [17, 3.2, 1.05], [23, 3.2, 1], [43, 0.4, 0.9]] },
  cielo: { es: "Pico de arena", t: 53, carga: 12, con: "RL", arena: 2, de: 15, a: 23, r: 0.8, d: 14, dir: [0.05, 0.999], b: 5.2, g: 12.5, largo: 0.85, m: [[0, 0.3, 0.8], [12, 0.3, 0.3], [15, 0.7, 1.6], [19, 0.5, 3.7], [24, 0.4, 3.7], [41, 0.3, 0.9]] },
  vuelta: { es: "Arena alrededor", t: 53, carga: 12, con: "F", arena: 2, de: 15, a: 22, r: 2.15, d: 13, lados: true, dir: [0.88, 0.47], b: 5.2, g: 16, m: [[0, 0, 0.6]] },
  carrera: { es: "Hombro", t: 39, aguanta: [4, 14], con: "C", arena: 1, de: 7, a: 18, r: 0.8, d: 9, dir: [0.65, 0.76], b: 4.6, g: 9.5, m: [[0, 0.3, 0.9], [7, 0.7, 0.9]] },
  giro: { es: "Aire: remolino", t: 38, con: "F", arena: 1, de: 6, a: 22, r: 1.45, d: 7.5, dir: [0.75, 0.66], lados: true, b: 3.6, g: 11, lag: 7, m: [[0, 0, 0.9]] },
  frente: { es: "Aire: garfio", t: 39, con: "L", de: 11, a: 15, r: 0.58, d: 11.5, dir: [0.84, 0.54], b: 4.2, g: 16, lag: 11, largo: 0.78, m: [[0, 0.4, 0.9], [8, -1, 2], [11, 2.5, 1.5], [15, 2.3, 0.3], [29, 0.4, 0.9]] },
  atras: { es: "Aire: revés", t: 37, con: "R", arena: 1, de: 9, a: 13, r: 0.6, d: 11.5, dir: [-0.87, 0.5], b: 4.6, g: 17, lag: 10, largo: 0.78, m: [[0, 0.4, 0.9], [6, 0.8, 1], [9, -2.4, 1.1], [14, -2.3, 1], [27, 0.3, 0.9]] },
  techo: { es: "Aire: para arriba", t: 35, con: "L", de: 8, a: 14, r: 0.6, d: 9, dir: [0.08, 0.997], b: 3.6, g: 13, lag: 9, m: [[0, 0.4, 0.9], [5, 1.2, 1.1], [8, 1.3, 2.7], [11, 0, 3.4], [14, -1.2, 2.6], [26, 0.3, 0.9]] },
  pisa: { es: "Aire: a plomo", t: 43, con: "PRL", arena: 1, de: 15, a: 23, r: 0.62, d: 12.5, dir: [0.12, -0.99], b: 4.2, g: 13, lag: 16, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0, 0.2], [11, 0, 0.8], [15, 0, -1.3], [24, 0, -1.2], [36, 0, 0.1]] },
  toca: { es: "Espada del desierto", t: 46, con: "R", arena: 1, tira: [17, "ola", 1.5, 0.5], lag: 12, m: [[0, 0.4, 0.9], [11, -0.3, 2.2], [17, 1.4, 0.4], [30, 1.3, 0.4], [41, 0.4, 0.9]] },
  lado: { es: "Garfio de arena", t: 50, avanza: [12, 27, 0.4], agarre: true, con: "L", arena: 2, de: 13, a: 28, r: 0.62, d: 0, dir: [1, 0], b: 0, g: 0, lag: 16, m: [[0, 0.4, 0.9], [10, -0.6, 1], [13, 1.4, 1], [28, 1.5, 1], [42, 0.4, 0.9]] },
  abajo: { es: "Tormenta", t: 46, con: "RL", arena: 1, tira: [18, "torbellino", 2.2, 0], lag: 12, m: [[0, 0.3, 0.9], [11, -0.2, 1.9], [18, 1.2, 1.3], [34, 1, 1.1], [42, 0.3, 0.9]] },
  sube: { es: "Torre de arena", t: 46, despega: [11, 0.46, 0.245], aguanta: [6, 14], con: "F", arena: 2, de: 11, a: 29, cada: 6, r: 1.15, d: 2.6, dir: [0.1, 0.99], b: 4.2, g: 1.6, lag: 20, m: [[0, 0, 0.9]] },
  agarra: { es: "Agarrar", t: 37, con: "L", de: 8, a: 11, r: 0.55, d: 0, dir: [1, 0], b: 0, g: 0, m: [[0, 0.4, 0.9], [4, -0.3, 1], [8, 2.3, 1], [12, 2.3, 1], [25, 0.4, 0.9]] },
  parate: { ...LUFFY.parate, con: "F", arena: 1, r: 1.55 }, subeG: { ...LUFFY.subeG, con: "L" },
  tiraA: { es: "Azotar al frente", t: 31, suelta: 13, con: "L", d: 9.5, dir: [0.8, 0.6], b: 5.2, g: 8, m: [[0, 1, 1], [9, -0.6, 2.2], [13, 2.2, 1.1], [24, 0.4, 0.9]] }, tiraB: { ...LUFFY.tiraB, con: "L", d: 11, g: 15 },
};

/** Lo que vuela solo: v = qué tan rápido · vida = cuántos cuadros dura · r = tamaño · solo = cuántos tuyos a la vez · piso = va pegado al piso · queda = no se deshace al pegar · cada = vuelve a pegar · fuerza = quién gana si chocan dos. */
export const TIROS = {
  bala: { es: "Bala de fuego", v: 0.44, vida: 30, r: 0.34, d: 4.5, dir: [0.9, 0.44], b: 2.2, g: 5, solo: 2, fuerza: 1 },
  chispa: { es: "Chispa", v: 0.48, vida: 20, r: 0.28, d: 1.7, dir: [0.95, 0.3], b: 1, g: 0.6, solo: 5, fuerza: 0 },
  luz: { es: "Luciérnaga", v: 0.055, frena: 0.96, vida: 110, r: 0.5, d: 6, dir: [0.35, 0.94], b: 4, g: 6, solo: 3, n: [[0.9, 0.8], [1.15, -0.2], [0.55, 1.9]], arma: 22, fuerza: 1 },
  corte: { es: "Corte volador", v: 0.3, vida: 34, r: 0.62, alto: 1, d: 6.5, dir: [0.86, 0.5], b: 3.4, g: 8, solo: 1, fuerza: 2 },
  media: { es: "Corte mayor", v: 0.36, vida: 42, r: 0.85, alto: 1.5, d: 12, dir: [0.84, 0.54], b: 5, g: 13, solo: 1, fuerza: 3 },
  ola: { es: "Espada del desierto", v: 0.25, vida: 40, r: 0.7, d: 8, dir: [0.25, 0.97], b: 4.6, g: 7, solo: 1, piso: true, fuerza: 2 },
  torbellino: { es: "Tormenta", v: 0.035, vida: 80, r: 0.85, alto: 1.5, d: 1.8, dir: [0.12, 0.99], b: 3, g: 0.6, solo: 1, piso: true, queda: true, cada: 13, fuerza: 3 },
};

/** peso = cuánto cuesta aventarlo · dano = lo último que se mueve para emparejarlos (prueba-marineford.mjs los pone a pelear cientos de veces) · vel, aire, brinco = contra lo medido de Flash Party (1). Todos brincan dos veces y alcanzan todas las plataformas. */
export const PERSONAJES = {
  luffy: { es: "Luffy", en: "Luffy", que: "Encadena golpes y se estira", queEn: "Chains hits and stretches", peso: 1, vel: 1, aire: 1, brinco: 1, dano: 0.89, golpes: LUFFY, especiales: ["Pistola · mantener: metralleta", "Campana: avanza", "Globo: todo rebota", "Cohete: para regresar"], especialesEn: ["Pistol · hold: gatling", "Bell: dashes forward", "Balloon: everything bounces off", "Rocket: gets you back"] },
  ace: { es: "Ace", en: "Ace", que: "Dispara fuego y pone trampas", queEn: "Shoots fire and sets traps", peso: 0.98, vel: 1.05, aire: 1.05, brinco: 1, dano: 1.055, golpes: ACE, especiales: ["Pistola de fuego · mantener: ráfaga", "Kagero: avanza en llamas", "Luciérnagas: trampa que flota", "Pilar de fuego: para regresar"], especialesEn: ["Fire gun · hold: burst", "Kagero: dashes in flames", "Fireflies: floating trap", "Fire pillar: gets you back"] },
  mihawk: { es: "Mihawk", en: "Mihawk", que: "Llega lejos; la punta pega más", queEn: "Long reach; the tip hits harder", peso: 1, vel: 0.95, aire: 0.98, brinco: 1, dano: 1.135, golpes: MIHAWK, especiales: ["Corte volador · mantener: corte mayor", "Estocada: avanza", "Contra: para el golpe y contesta", "Tajo ascendente: para regresar"], especialesEn: ["Flying slash · hold: big slash", "Thrust: dashes forward", "Counter: blocks and strikes back", "Rising slash: gets you back"] },
  crocodile: { es: "Crocodile", en: "Crocodile", que: "Pesado: agarra y estorba con arena", queEn: "Heavy: grabs and blocks with sand", peso: 1.065, vel: 0.88, aire: 0.93, brinco: 0.98, dano: 0.915, golpes: CROCODILE, especiales: ["Espada del desierto: va por el piso", "Garfio de arena: avanza y agarra, le gana al escudo", "Tormenta: remolino que estorba", "Torre de arena: para regresar"], especialesEn: ["Desert sword: runs along the floor", "Sand hook: dashes and grabs, beats shields", "Storm: a twister in the way", "Sand tower: gets you back"] },
};
export const QUIENES = Object.keys(PERSONAJES);
