// Los peleadores de «La batalla de Marineford»: puros números, sin dibujo. Agregar uno = otro bloque aquí (todos traen los MISMOS golpes, con otros datos) + su forma de verse en marineford-gente.js.
//
// Un golpe: t = cuánto dura · de/a = de qué cuadro a qué cuadro pega · m = por dónde va la punta [cuadro, x, y] (viendo a la derecha, desde sus pies) · r = tamaño · d = daño ·
// dir = hacia dónde avienta · b + g × daño/100 = cuánto · con = con qué pega (R L manos · PR PRL pies · E espada · G gira todo · F a su alrededor · C cabezazo · B panza · M metralleta) ·
// sigue = desde cuándo sale el siguiente · lag = lo que tardas al caer con él a medias · largo = si le das con el brazo (o el filo cerca de la mano) y no con la punta, cuánto vale ·
// carga = el cuadro donde se detiene mientras lo mantienes · espera / pasa = si lo mantienes se vuelve ese otro · lados = avienta a cada quien para su lado · cada = vuelve a pegar cada tantos cuadros ·
// aguanta = [de, a] lo que le peguen no lo mueve · agarre = le gana al escudo y lo avienta · rebota = lo que le peguen se regresa · contra = [de, a, golpe] para y contesta ·
// avanza = [de, a, qué tan rápido] · despega = [cuadro, para arriba, cuánto se dirige] · tira = [cuadro, qué, x, y] · mantiene = [cuadro, golpe] si sigues apretando Especial · otra = [a qué cuadro regresa, veces, con qué acaba]
// suelto = solo pega la mano, no el brazo (Buggy) · intocable = [de, a] hecho luz, nadie le pega · luz = [de, a, para los lados, para arriba, con qué sale] · mal = [cómo queda, cuántos cuadros] no se puede mover ·
// temblor = hasta dónde le pega a quien esté parado en su mismo piso · fuego, arena, brilla, amor, sismo = 1 chico, 2 grande: solo el dibujo
// enlaza (del peleador) = lo que pega se corta con otro golpe o un brinco · punta (del peleador) = con la punta de la espada pega más y con lo demás menos · engancha = al pegar se jala hacia quien le dio · busca = [cuadro, hasta dónde] la mano alcanza la orilla ·
// meta = qué tan rápido se jala · serie = [desde cuándo, el que sigue, { hacia dónde: otro }] volver a tocar Especial · auto = [de, a, qué tan rápido] se maneja con la palanca · rayo = cuadro en que sale (`lejos` = hasta dónde), llega al instante · dirige = el avance también sube y baja ·
// salta = [cuadro, x, y] · rebote = [x, y] al pegar sale brincando · vuela = [de, a, x, y] se dirige en el aire · deja = [de, a, cada cuántos, qué, a qué altura] · jalon = [de, a, qué tan fuerte, hasta dónde] se lleva a todos para allá · llama = cuadro en que su mano regresa ·
// mira = solo a quien la esté viendo · tumba = lo tira al piso · quema = lo deja ardiendo (no se junta) · seca = cuántos cuadros queda seco (corre y brinca menos) · brota = en el aire se sostiene
//
// Cada quien: toca · lado · abajo · sube son sus cuatro especiales. Reglas del dueño: TODOS pueden regresar al escenario, y nadie repite el golpe de otro en el mismo botón; las dos las revisa prueba-marineford.mjs.
const LUFFY = {
  j1: { es: "Combo 1", t: 22, sigue: 12, con: "R", de: 7, a: 10, r: 0.42, d: 3, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [4, -0.7, 1], [7, 2.2, 1], [11, 2.2, 1], [19, 0.4, 0.9]] },
  j2: { es: "Combo 2", t: 21, sigue: 11, con: "L", de: 5, a: 8, r: 0.42, d: 3, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [2, -0.5, 1.1], [5, 2.4, 1.15], [9, 2.4, 1.15], [18, 0.4, 0.9]] },
  j3: { es: "Combo 3", t: 36, con: "RL", de: 9, a: 12, r: 0.55, d: 6, dir: [0.82, 0.57], b: 3.6, g: 11, largo: 0.8, m: [[0, 0.4, 0.9], [7, -1.2, 1], [9, 2.9, 1.05], [14, 2.9, 1.05], [28, 0.4, 0.9]] },
  arriba: { es: "Patada arriba", t: 28, espera: 5, pasa: "cielo", con: "PR", de: 7, a: 13, r: 0.5, d: 7, dir: [0.12, 0.99], b: 4.6, g: 10, m: [[0, 0.3, 0.2], [4, 0.9, 0.2], [7, 1.7, 1.5], [10, 0.6, 3.3], [13, -0.7, 2.9], [23, 0.2, 0.2]] },
  barre: { es: "Barrida rápida", t: 22, espera: 5, pasa: "vuelta", con: "PR", de: 5, a: 9, r: 0.4, d: 5, dir: [0.16, 0.98], b: 3.5, g: 3, m: [[0, 0.3, 0.2], [3, -0.4, 0.3], [5, 2.6, 0.25], [10, 2.6, 0.25], [17, 0.3, 0.2]] },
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
  lado: { es: "Brazo de goma", t: 48, busca: [14, 7], engancha: true, con: "RL", de: 13, a: 20, r: 0.5, d: 4, dir: [1, 0], b: 0, g: 0, lag: 14, m: [[0, 0.4, 0.9], [9, -1.4, 1.1], [13, 3, 1.05], [17, 6, 1.05], [21, 6, 1.05], [34, 0.4, 0.9]] },
  llega: { es: "Se jala", t: 36, meta: 0.72, con: "C", de: 1, a: 24, r: 0.8, d: 5, dir: [0.3, 0.95], b: 3.6, g: 3, lag: 8, m: [[0, 0.3, 0.9], [4, 0.6, 1]] },
  abajo: { es: "Globo", t: 48, rebota: [4, 29], con: "B", de: 5, a: 29, r: 1.4, d: 5, dir: [0.84, 0.54], b: 6.5, g: 3, lag: 14, m: [[0, 0, 0.95]] },
  sube: { es: "Cohete", t: 44, busca: [9, 7.2], despega: [10, 0.455, 0.2], con: "RL", de: 10, a: 24, r: 0.65, d: 7, dir: [0.2, 0.98], b: 4.5, g: 6, lag: 18, m: [[0, 0.3, 0.9], [7, 0.3, 0.2], [10, 0.5, 3], [24, 0.4, 2.6], [32, 0.3, 1.6]] },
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
  j3: { es: "Combo 3", quema: 1, t: 35, con: "PR", de: 8, a: 12, r: 0.6, d: 6, fuego: 1, dir: [0.8, 0.6], b: 3.8, g: 11, largo: 0.8, m: [[0, 0.3, 0.3], [5, -0.5, 0.5], [8, 2.3, 1.2], [13, 2.3, 1.3], [27, 0.3, 0.2]] },
  arriba: { es: "Gancho de fuego", t: 27, espera: 5, pasa: "cielo", con: "R", fuego: 1, de: 6, a: 12, r: 0.5, d: 6.5, dir: [0.1, 0.995], b: 4.6, g: 9.5, m: [[0, 0.4, 0.8], [4, 0.9, 0.5], [6, 1.5, 1.3], [9, 0.7, 2.9], [13, -0.3, 2.9], [22, 0.3, 0.9]] },
  barre: { es: "Prende el piso", t: 30, espera: 5, pasa: "vuelta", con: "R", fuego: 1, quema: 1, tira: [9, "lumbre", 2, 0.3], de: 8, a: 12, r: 0.5, d: 4, dir: [0.4, 0.92], b: 2.8, g: 3, m: [[0, 0.4, 0.8], [5, 0.3, 1.5], [8, 1.7, 0.4], [13, 1.9, 0.2], [24, 0.4, 0.8]] },
  fuerte: { es: "Puño de fuego", quema: 1, t: 48, carga: 10, con: "R", fuego: 2, de: 14, a: 19, r: 0.85, d: 13, dir: [0.84, 0.54], b: 5, g: 19, largo: 0.75, m: [[0, 0.4, 1], [10, -1.1, 1.1], [14, 3, 1.05], [18, 3.9, 1.05], [24, 3.4, 1.05], [38, 0.4, 0.9]] },
  cielo: { es: "Llamarada", quema: 1, t: 47, carga: 10, con: "RL", fuego: 2, de: 13, a: 21, r: 0.75, d: 12, dir: [0.06, 0.998], b: 5, g: 11.5, largo: 0.85, m: [[0, 0.3, 0.8], [10, 0.3, 0.3], [13, 0.6, 1.6], [17, 0.3, 3.9], [22, 0.2, 3.9], [36, 0.3, 0.9]] },
  vuelta: { es: "Aro de fuego", quema: 1, t: 47, carga: 10, con: "F", fuego: 2, de: 13, a: 20, r: 2, d: 11.5, lados: true, dir: [0.86, 0.51], b: 5, g: 16, m: [[0, 0, 0.7]] },
  carrera: { es: "Patada corriendo", t: 35, con: "PR", fuego: 1, de: 6, a: 16, r: 0.5, d: 7.5, dir: [0.6, 0.8], b: 4.5, g: 9, m: [[0, 0.3, 0.3], [6, 1.5, 0.8], [17, 1.5, 0.7], [30, 0.3, 0.2]] },
  giro: { es: "Aire: giro", t: 34, con: "G", fuego: 1, de: 5, a: 18, r: 1.25, d: 6.5, dir: [0.75, 0.66], b: 3.4, g: 11, lag: 5, m: [[0, 0, 0.95]] },
  frente: { es: "Aire: patada", t: 34, con: "PR", fuego: 1, de: 8, a: 13, r: 0.55, d: 9, dir: [0.86, 0.51], b: 4, g: 15.5, lag: 9, largo: 0.8, m: [[0, 0.3, 0.3], [5, -0.5, 0.5], [8, 2.3, 0.9], [14, 2.2, 0.8], [26, 0.2, 0.2]] },
  atras: { es: "Aire: codazo", t: 33, con: "L", fuego: 1, de: 7, a: 11, r: 0.55, d: 10.5, dir: [-0.87, 0.5], b: 4.4, g: 17, lag: 8, largo: 0.8, m: [[0, 0.3, 0.9], [5, 0.7, 1], [7, -2, 1.1], [12, -2, 1.1], [24, 0.2, 0.9]] },
  techo: { es: "Aire: para arriba", t: 30, con: "PR", fuego: 1, de: 6, a: 12, r: 0.55, d: 7.5, dir: [0.08, 0.997], b: 3.4, g: 12.5, lag: 7, m: [[0, 0.3, 0.3], [4, 1, 0.7], [6, 1, 2.2], [9, 0.1, 3], [13, -0.8, 2.3], [23, 0.2, 0.2]] },
  pisa: { es: "Aire: meteoro", t: 38, con: "PRL", fuego: 1, de: 12, a: 19, r: 0.55, d: 10.5, dir: [0.12, -0.99], b: 4, g: 12.5, lag: 13, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0, 0.2], [8, 0, 0.8], [12, 0, -1.4], [20, 0, -1.3], [32, 0, 0.1]] },
  toca: { es: "Pistola de fuego", t: 38, mantiene: [13, "rafaga"], con: "R", dedo: 1, tira: [11, "bala", 1.2, 1.08], lag: 6, m: [[0, 0.4, 0.9], [6, 0.9, 1.05], [9, 1.15, 1.08], [24, 1.05, 1.05], [35, 0.4, 0.9]] },
  rafaga: { es: "Ráfaga", t: 15, otra: [2, 4, "sopla"], con: "RL", dedo: 1, tira: [5, "chispa", 1.2, 1.08], lag: 9, m: [[0, 1, 1.05], [5, 1.2, 1.1], [11, 1, 1.05]] },
  sopla: { es: "Le sopla a su dedo", t: 30, con: "R", dedo: 1, lag: 8, m: [[0, 1, 1.05], [7, 0.55, 1.35], [22, 0.5, 1.3], [30, 0.4, 0.9]] },
  lado: { es: "Camino de fuego", t: 42, avanza: [9, 25, 0.41], deja: [10, 25, 5, "lumbre"], con: "F", fuego: 2, quema: 1, de: 10, a: 24, r: 0.9, d: 5, dir: [0.5, 0.86], b: 3.6, g: 6, lag: 12, m: [[0, 0, 0.95], [10, 0.45, 0.95]] },
  abajo: { es: "Luciérnagas", t: 34, con: "RL", dedo: 1, tira: [13, "luz", 1.6, 1], lag: 8, m: [[0, 0.3, 0.9], [7, -0.3, 1.2], [13, 1.2, 1.2], [23, 0.9, 1]] },
  sube: { es: "Columna de fuego", t: 44, despega: [9, 0.465, 0.24], deja: [9, 9, 1, "columna"], con: "F", fuego: 2, quema: 1, de: 9, a: 27, cada: 5, r: 1.05, d: 2, dir: [0.1, 0.99], b: 4, g: 1.5, lag: 18, m: [[0, 0, 0.9]] },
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
  barre: { es: "Estocada baja", t: 30, espera: 5, pasa: "vuelta", con: "E", de: 8, a: 12, r: 0.34, d: 6, dir: [0.9, 0.44], b: 3, g: 5, largo: 0.8, m: [[0, 0.5, 0.4], [5, -0.5, 0.35], [8, 3.5, 0.3], [13, 3.5, 0.3], [24, 0.5, 0.4]] },
  fuerte: { es: "Tajo negro", t: 52, carga: 12, con: "E", de: 17, a: 21, r: 0.5, d: 15, dir: [0.8, 0.6], b: 5, g: 20, largo: 0.75, m: [[0, 0.5, 0.6], [12, -1.9, 2.5], [16, 0.6, 3.5], [18, 3, 2.2], [20, 3.3, 0.9], [24, 2.9, 0.3], [42, 0.5, 0.5]] },
  cielo: { es: "Luna creciente", t: 52, carga: 12, con: "E", de: 15, a: 23, r: 0.55, d: 13.5, dir: [0.08, 0.997], b: 5, g: 12.5, largo: 0.8, m: [[0, 0.5, 0.4], [12, 1.4, 0.15], [15, 2.9, 1], [18, 2, 3.4], [21, -0.4, 4], [24, -1.9, 3], [40, 0.5, 0.5]] },
  vuelta: { es: "Molino", t: 52, carga: 12, con: "E", de: 15, a: 27, r: 0.42, d: 12.5, lados: true, dir: [0.9, 0.44], b: 5, g: 16, largo: 0.8, m: [[0, 0.5, 0.4], [12, -1, 0.5], [15, 2.4, 0.25], [18, 3, 0.35], [20, 1.2, 0.5], [23, -2.4, 0.3], [27, -3, 0.35], [42, 0.5, 0.4]] },
  carrera: { es: "Tajo corriendo", t: 38, con: "E", de: 8, a: 16, r: 0.42, d: 8.5, dir: [0.6, 0.8], b: 4.5, g: 9, m: [[0, 0.5, 0.6], [5, -1.4, 0.9], [8, 2, 0.5], [12, 2.5, 0.8], [17, 2, 1.8], [30, 0.5, 0.5]] },
  giro: { es: "Aire: molino", t: 38, con: "E", de: 7, a: 21, r: 0.45, d: 7.5, lados: true, dir: [0.75, 0.66], b: 3.4, g: 11, lag: 6, m: [[0, 0.5, 0.6], [5, 0.5, 3], [9, 2.5, 1.4], [13, 0.9, -0.9], [17, -2.1, 0.8], [21, -0.9, 2.9], [30, 0.5, 0.6]] },
  frente: { es: "Aire: tajo", t: 38, con: "E", de: 10, a: 15, r: 0.44, d: 10.5, dir: [0.84, 0.54], b: 4, g: 16, lag: 10, largo: 0.78, m: [[0, 0.5, 0.6], [7, -1, 2.9], [10, 1.9, 2.9], [12, 3.1, 1.4], [15, 2.4, -0.2], [28, 0.5, 0.5]] },
  atras: { es: "Aire: revés", t: 36, con: "E", de: 8, a: 12, r: 0.44, d: 11, dir: [-0.87, 0.5], b: 4.5, g: 17, lag: 9, largo: 0.78, m: [[0, 0.5, 0.6], [5, 1, 1.5], [8, -1.6, 2.2], [10, -2.9, 1.2], [13, -2.7, 0.5], [26, 0.5, 0.5]] },
  techo: { es: "Aire: para arriba", t: 34, con: "E", de: 7, a: 13, r: 0.46, d: 8.5, dir: [0.08, 0.997], b: 3.4, g: 13, lag: 8, m: [[0, 0.5, 0.6], [4, 1.9, 1.1], [7, 1.8, 2.7], [10, 0.1, 3.9], [13, -1.8, 2.7], [26, 0.5, 0.6]] },
  pisa: { es: "Aire: estocada abajo", t: 42, con: "E", de: 14, a: 21, r: 0.42, d: 11.5, dir: [0.12, -0.99], b: 4, g: 13, lag: 15, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0.5, 0.6], [10, 0.3, 2.6], [14, 0.1, -1.9], [22, 0.1, -1.8], [35, 0.5, 0.5]] },
  toca: { es: "Corte volador", t: 50, mantiene: [13, "corteG"], con: "E", tira: [17, "corte", 1.8, 1.05], lag: 10, m: [[0, 0.5, 0.6], [12, -1.8, 2], [17, 2.2, 1.9], [21, 2.5, 0.4], [34, 0.5, 0.5]] },
  corteG: { es: "Corte mayor", t: 62, con: "E", tira: [33, "media", 2, 1.2], lag: 14, aura: 30, m: [[0, -1.8, 2], [28, -2, 2.5], [33, 2.4, 2.4], [38, 2.7, 0.3], [52, 0.5, 0.5]] },
  lado: { es: "Primer tajo", t: 42, serie: [15, "lado2"], brota: 0.06, avanza: [5, 10, 0.2], con: "E", de: 9, a: 13, r: 0.42, d: 4, dir: [0.97, 0.24], b: 2.6, g: 0.6, lag: 10, largo: 0.85, m: [[0, 0.5, 0.6], [6, -1.4, 1.4], [9, 1.9, 1.3], [12, 3, 1], [15, 2.9, 0.8], [29, 0.5, 0.5]] },
  lado2: { es: "Segundo tajo", t: 44, serie: [15, "lado3", { u: "lado3u", d: "lado3d" }], brota: 0.05, avanza: [3, 9, 0.24], con: "E", de: 8, a: 12, r: 0.42, d: 4, dir: [0.9, 0.44], b: 2.4, g: 0.6, lag: 10, largo: 0.85, m: [[0, 2.6, 0.8], [5, 1, 2.9], [8, 2.2, 1.9], [11, 3.1, 0.8], [15, 2.8, 0.5], [29, 0.5, 0.5]] },
  lado3: { es: "Tajo final", t: 54, brota: 0.05, avanza: [4, 11, 0.3], con: "E", de: 11, a: 16, r: 0.48, d: 8, dir: [0.86, 0.51], b: 4.6, g: 15, lag: 14, largo: 0.8, m: [[0, 0.5, 0.6], [8, -1.7, 1.2], [11, 2, 1], [14, 3.4, 1.05], [18, 3.2, 1.1], [34, 0.5, 0.5]] },
  lado3u: { es: "Tajo final arriba", t: 46, brota: 0.08, con: "E", de: 11, a: 17, r: 0.48, d: 7.5, dir: [0.1, 0.995], b: 4.8, g: 11.5, lag: 14, largo: 0.8, m: [[0, 0.5, 0.5], [8, 1.5, 0.2], [11, 2.8, 1.3], [14, 1.8, 3.4], [18, -0.3, 3.8], [34, 0.5, 0.5]] },
  lado3d: { es: "Tajo final abajo", t: 48, brota: 0.05, con: "E", de: 12, a: 17, r: 0.48, d: 8, dir: [0.35, -0.94], b: 3.8, g: 10, lag: 16, largo: 0.8, m: [[0, 0.5, 0.6], [8, 0.4, 3.4], [12, 2.4, 2.2], [15, 2.9, 0.2], [18, 2.3, -0.5], [35, 0.5, 0.5]] },
  abajo: { es: "Contra", t: 50, contra: [5, 30, "replica"], con: "E", lag: 14, m: [[0, 0.5, 0.6], [5, 0.8, 2.9], [30, 0.8, 2.9], [42, 0.5, 0.5]] },
  replica: { es: "Contestación", t: 38, con: "E", de: 6, a: 11, r: 0.6, d: 9, dir: [0.84, 0.54], b: 5.5, g: 13, m: [[0, 0.8, 2.9], [4, -1.8, 1.5], [6, 1.8, 1], [9, 3.4, 1.1], [13, 3.2, 1.2], [28, 0.5, 0.5]] },
  sube: { es: "Tajo ascendente", t: 42, despega: [6, 0.47, 0.2], con: "E", de: 6, a: 21, r: 0.5, d: 8, dir: [0.15, 0.98], b: 4.5, g: 7, lag: 19, m: [[0, 0.5, 0.5], [5, 0.9, 0.1], [8, 2.5, 1.2], [12, 1.4, 3.3], [21, 0.3, 3.5], [31, 0.5, 1]] },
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
  barre: { es: "Pico lejano", t: 36, espera: 5, pasa: "vuelta", con: "R", arena: 1, tira: [8, "pico", 4.1, 0.1], m: [[0, 0.4, 0.7], [6, 0.3, 1.5], [10, 1, 0.3], [20, 1, 0.3], [30, 0.4, 0.8]] },
  fuerte: { es: "Garfio de oro", t: 56, carga: 12, aguanta: [11, 17], con: "L", de: 17, a: 21, r: 0.75, d: 16.5, dir: [0.8, 0.6], b: 5.2, g: 20, largo: 0.75, m: [[0, 0.4, 1], [12, -1.8, 1.5], [17, 3.2, 1.05], [23, 3.2, 1], [43, 0.4, 0.9]] },
  cielo: { es: "Pico de arena", t: 53, carga: 12, con: "RL", arena: 2, de: 15, a: 23, r: 0.8, d: 14, dir: [0.05, 0.999], b: 5.2, g: 12.5, largo: 0.85, m: [[0, 0.3, 0.8], [12, 0.3, 0.3], [15, 0.7, 1.6], [19, 0.5, 3.7], [24, 0.4, 3.7], [41, 0.3, 0.9]] },
  vuelta: { es: "Arena alrededor", t: 53, carga: 12, con: "F", arena: 2, de: 15, a: 22, r: 2.15, d: 13, lados: true, dir: [0.88, 0.47], b: 5.2, g: 16, m: [[0, 0, 0.6]] },
  carrera: { es: "Hombro", t: 39, aguanta: [4, 14], con: "C", arena: 1, de: 7, a: 18, r: 0.8, d: 9, dir: [0.65, 0.76], b: 4.6, g: 9.5, m: [[0, 0.3, 0.9], [7, 0.7, 0.9]] },
  giro: { es: "Aire: remolino", t: 38, con: "F", arena: 1, de: 6, a: 22, r: 1.45, d: 7.5, dir: [0.75, 0.66], lados: true, b: 3.6, g: 11, lag: 7, m: [[0, 0, 0.9]] },
  frente: { es: "Aire: garfio", t: 39, con: "L", de: 11, a: 15, r: 0.58, d: 11.5, dir: [0.84, 0.54], b: 4.2, g: 16, lag: 11, largo: 0.78, m: [[0, 0.4, 0.9], [8, -1, 2], [11, 2.5, 1.5], [15, 2.3, 0.3], [29, 0.4, 0.9]] },
  atras: { es: "Aire: revés", t: 37, con: "R", arena: 1, de: 9, a: 13, r: 0.6, d: 11.5, dir: [-0.87, 0.5], b: 4.6, g: 17, lag: 10, largo: 0.78, m: [[0, 0.4, 0.9], [6, 0.8, 1], [9, -2.4, 1.1], [14, -2.3, 1], [27, 0.3, 0.9]] },
  techo: { es: "Aire: para arriba", t: 35, con: "L", de: 8, a: 14, r: 0.6, d: 9, dir: [0.08, 0.997], b: 3.6, g: 13, lag: 9, m: [[0, 0.4, 0.9], [5, 1.2, 1.1], [8, 1.3, 2.7], [11, 0, 3.4], [14, -1.2, 2.6], [26, 0.3, 0.9]] },
  pisa: { es: "Aire: a plomo", t: 43, con: "PRL", arena: 1, de: 15, a: 23, r: 0.62, d: 12.5, dir: [0.12, -0.99], b: 4.2, g: 13, lag: 16, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0, 0.2], [11, 0, 0.8], [15, 0, -1.3], [24, 0, -1.2], [36, 0, 0.1]] },
  toca: { es: "Espada del desierto", t: 46, con: "R", arena: 1, tira: [17, "ola", 1.5, 0.5], lag: 12, m: [[0, 0.4, 0.9], [11, -0.3, 2.2], [17, 1.4, 0.4], [30, 1.3, 0.4], [41, 0.4, 0.9]] },
  lado: { es: "Garfio largo", t: 58, agarre: true, seca: 240, con: "L", arena: 1, de: 14, a: 21, r: 0.62, d: 0, dir: [1, 0], b: 0, g: 0, lag: 16, m: [[0, 0.4, 0.9], [10, -1.3, 1.2], [14, 2.4, 1.05], [18, 5.5, 1.05], [23, 5.5, 1.05], [40, 0.4, 0.9]] },
  abajo: { es: "Arena pesada", t: 42, con: "RL", arena: 1, tira: [16, "pesada", 3, 0.2], lag: 12, m: [[0, 0.3, 0.9], [10, -0.2, 1.9], [16, 1.2, 0.4], [30, 1, 0.5], [39, 0.3, 0.9]] },
  sube: { es: "Remolino", t: 46, despega: [11, 0.46, 0.245], aguanta: [6, 14], con: "F", arena: 2, seca: 180, de: 11, a: 29, cada: 6, r: 1.35, d: 2.4, dir: [0.05, 0.999], b: 4.6, g: 1.4, lag: 20, m: [[0, 0, 0.9]] },
  agarra: { es: "Agarrar", seca: 240, t: 37, con: "L", de: 8, a: 11, r: 0.55, d: 0, dir: [1, 0], b: 0, g: 0, m: [[0, 0.4, 0.9], [4, -0.3, 1], [8, 2.3, 1], [12, 2.3, 1], [25, 0.4, 0.9]] },
  parate: { ...LUFFY.parate, con: "F", arena: 1, r: 1.55 }, subeG: { ...LUFFY.subeG, con: "L" },
  tiraA: { es: "Azotar al frente", t: 31, suelta: 13, con: "L", d: 9.5, dir: [0.8, 0.6], b: 5.2, g: 8, m: [[0, 1, 1], [9, -0.6, 2.2], [13, 2.2, 1.1], [24, 0.4, 0.9]] }, tiraB: { ...LUFFY.tiraB, con: "L", d: 11, g: 15 },
};

// ---------- Kizaru: el más rápido y el más ligero. Patadas de luz; aparece donde quiere, pero sale volando antes que nadie ----------
const KIZARU = {
  j1: { es: "Patada 1", t: 19, sigue: 10, con: "PR", brilla: 1, de: 5, a: 8, r: 0.42, d: 2.4, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.3, 0.3], [3, -0.2, 0.5], [5, 2.1, 0.9], [9, 2.1, 0.9], [16, 0.3, 0.3]] },
  j2: { es: "Patada 2", t: 19, sigue: 10, con: "PR", brilla: 1, de: 5, a: 8, r: 0.42, d: 2.4, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.3, 0.3], [2, 0.2, 0.7], [5, 2.1, 1.3], [9, 2.1, 1.3], [16, 0.3, 0.3]] },
  j3: { es: "Patada 3", t: 34, con: "PR", brilla: 1, de: 8, a: 12, r: 0.56, d: 6, dir: [0.84, 0.54], b: 3.7, g: 11, largo: 0.8, m: [[0, 0.3, 0.3], [5, -0.9, 0.7], [8, 2.5, 1], [13, 2.5, 1.1], [26, 0.3, 0.2]] },
  arriba: { es: "Patada arriba", t: 26, espera: 5, pasa: "cielo", con: "PR", brilla: 1, de: 6, a: 12, r: 0.5, d: 6, dir: [0.1, 0.995], b: 4.5, g: 9.5, m: [[0, 0.3, 0.2], [3, 0.9, 0.3], [6, 1.6, 1.6], [9, 0.5, 3.1], [12, -0.6, 2.8], [21, 0.2, 0.2]] },
  barre: { es: "Te pasa por abajo", t: 29, espera: 5, pasa: "vuelta", avanza: [5, 16, 0.3], con: "PR", brilla: 1, de: 6, a: 16, r: 0.45, d: 5, dir: [-0.28, 0.96], b: 3.6, g: 3.6, m: [[0, 0.3, 0.2], [5, 1, 0.3], [17, 1, 0.3], [25, 0.3, 0.2]] },
  fuerte: { es: "Patada a la velocidad de la luz", t: 45, carga: 10, con: "PR", brilla: 2, de: 13, a: 17, r: 0.72, d: 13, dir: [0.86, 0.51], b: 5, g: 19, largo: 0.75, m: [[0, 0.3, 0.3], [10, -1.3, 1], [13, 3.4, 1.05], [19, 3.3, 1.05], [36, 0.3, 0.3]] },
  cielo: { es: "Columna de luz", t: 45, carga: 10, con: "PR", brilla: 2, de: 13, a: 20, r: 0.7, d: 12, dir: [0.06, 0.998], b: 5, g: 11.8, largo: 0.85, m: [[0, 0.3, 0.2], [10, 0.1, 0.3], [13, 1.3, 1.4], [16, 0.7, 3.7], [21, 0.1, 4], [35, 0.3, 0.2]] },
  vuelta: { es: "Aro de luz", t: 46, carga: 10, con: "F", brilla: 2, de: 13, a: 19, r: 2, d: 11, lados: true, dir: [0.9, 0.44], b: 5, g: 15.5, m: [[0, 0, 0.6]] },
  carrera: { es: "Patada corriendo", t: 33, con: "PR", brilla: 1, de: 5, a: 15, r: 0.5, d: 7, dir: [0.65, 0.76], b: 4.4, g: 9, m: [[0, 0.3, 0.3], [5, 1.6, 0.9], [16, 1.6, 0.8], [28, 0.3, 0.2]] },
  giro: { es: "Aire: giro", t: 33, con: "G", brilla: 1, de: 4, a: 17, r: 1.25, d: 6, dir: [0.75, 0.66], b: 3.3, g: 11, lag: 4, m: [[0, 0, 0.95]] },
  frente: { es: "Aire: patada", t: 33, con: "PR", brilla: 1, de: 7, a: 12, r: 0.54, d: 8.5, dir: [0.87, 0.5], b: 4, g: 15.5, lag: 8, largo: 0.8, m: [[0, 0.3, 0.3], [5, -0.5, 0.7], [7, 2.5, 0.95], [13, 2.4, 0.9], [25, 0.2, 0.2]] },
  atras: { es: "Aire: coz", t: 32, con: "PR", brilla: 1, de: 7, a: 10, r: 0.52, d: 10, dir: [-0.87, 0.5], b: 4.4, g: 17, lag: 8, largo: 0.78, m: [[0, 0.2, 0.3], [4, 0.6, 0.5], [7, -2.4, 0.95], [11, -2.4, 0.95], [22, 0, 0.3]] },
  techo: { es: "Aire: para arriba", t: 29, con: "PR", brilla: 1, de: 5, a: 11, r: 0.54, d: 7, dir: [0.08, 0.997], b: 3.3, g: 12.5, lag: 7, m: [[0, 0.3, 0.3], [3, 1.1, 0.9], [5, 1.1, 2.3], [8, 0.1, 3.2], [12, -0.9, 2.3], [22, 0.2, 0.2]] },
  pisa: { es: "Aire: meteoro de luz", t: 37, con: "PRL", brilla: 1, de: 12, a: 18, r: 0.54, d: 10, dir: [0.12, -0.99], b: 4, g: 12.5, lag: 12, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0, 0.2], [8, 0, 0.8], [12, 0, -1.6], [19, 0, -1.5], [31, 0, 0.1]] },
  toca: { es: "Rayo", t: 36, mantiene: [13, "lluvia"], con: "R", dedo: 1, brilla: 1, rayo: 15, lejos: 15, lag: 7, m: [[0, 0.4, 0.9], [9, 0.9, 1.05], [14, 1.15, 1.08], [24, 1.05, 1.05], [33, 0.4, 0.9]] },
  lluvia: { es: "Lluvia de luz", t: 10, otra: [1, 8, null], con: "RL", dedo: 1, tira: [4, "gema", 2, 7], lag: 10, m: [[0, 0.8, 2.2], [4, 0.9, 2.5], [10, 0.8, 2.2]] },
  lado: { es: "Aparece en otro lado", t: 30, avanza: [9, 17, 0.82], dirige: 0.62, intocable: [8, 17], con: "", brilla: 2, lag: 8, m: [[0, 0, 0.9]] },
  abajo: { es: "Espejo de luz", t: 32, con: "L", brilla: 1, tira: [13, "espejo", 2.4, 1.05], lag: 9, m: [[0, 0.4, 0.9], [7, -0.2, 1.3], [13, 1.3, 1.1], [22, 1.1, 1.05], [29, 0.4, 0.9]] },
  sube: { es: "Hecho luz", t: 46, despega: [9, 0.3, 0.2], luz: [9, 16, 0.92, 0.92, 0.25], intocable: [9, 16], con: "F", brilla: 2, de: 17, a: 23, r: 1, d: 5, dir: [0.15, 0.98], b: 4.2, g: 5, lag: 19, m: [[0, 0, 0.95]] },
  agarra: { ...ACE.agarra }, parate: { ...LUFFY.parate, brilla: 1 }, subeG: { ...LUFFY.subeG, con: "PR", brilla: 1 }, tiraA: { ...LUFFY.tiraA }, tiraB: { ...LUFFY.tiraB, d: 9, g: 13 },
};

// ---------- Hancock: patadas largas y corazones. Lo suyo es petrificar: quien se deja, se lleva el golpe cargado ----------
const HANCOCK = {
  j1: { es: "Patada 1", t: 22, sigue: 12, con: "PR", de: 7, a: 10, r: 0.42, d: 3, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.3, 0.3], [4, -0.3, 0.5], [7, 2.3, 0.8], [11, 2.3, 0.8], [19, 0.3, 0.3]] },
  j2: { es: "Patada 2", t: 22, sigue: 12, con: "PR", de: 6, a: 9, r: 0.42, d: 3, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.3, 0.3], [3, 0.3, 0.8], [6, 2.4, 1.4], [10, 2.4, 1.4], [18, 0.3, 0.3]] },
  j3: { es: "Patada 3", t: 36, con: "PR", amor: 1, de: 9, a: 13, r: 0.56, d: 6.5, dir: [0.82, 0.57], b: 3.7, g: 11, largo: 0.8, m: [[0, 0.3, 0.3], [6, -0.9, 0.8], [9, 2.7, 1.1], [14, 2.7, 1.3], [28, 0.3, 0.2]] },
  arriba: { es: "Tacón arriba", t: 29, espera: 5, pasa: "cielo", con: "PR", de: 7, a: 13, r: 0.5, d: 7, dir: [0.1, 0.995], b: 4.6, g: 10, m: [[0, 0.3, 0.2], [4, 0.9, 0.2], [7, 1.8, 1.6], [10, 0.6, 3.4], [13, -0.6, 3], [24, 0.2, 0.2]] },
  barre: { es: "Taconazo que tumba", t: 30, espera: 5, pasa: "vuelta", con: "PR", amor: 1, tumba: true, de: 9, a: 13, r: 0.44, d: 6, dir: [0.3, 0.95], b: 3.2, g: 3, m: [[0, 0.3, 0.2], [5, 0.6, 1.7], [9, 1.9, 0.5], [13, 2.1, 0.2], [24, 0.3, 0.2]] },
  fuerte: { es: "Fémur perfumado", t: 49, carga: 11, con: "PR", amor: 2, de: 15, a: 19, r: 0.68, d: 14.5, dir: [0.8, 0.6], b: 5, g: 20, largo: 0.75, m: [[0, 0.3, 0.3], [11, -1.5, 0.9], [15, 3.5, 1.05], [21, 3.4, 1.05], [40, 0.3, 0.3]] },
  cielo: { es: "Tacón al cielo", t: 48, carga: 11, con: "PR", amor: 2, de: 14, a: 21, r: 0.66, d: 13, dir: [0.08, 0.997], b: 5, g: 12, largo: 0.8, m: [[0, 0.3, 0.2], [11, -0.5, 0.25], [14, 1.7, 0.9], [17, 1.3, 3.4], [21, -0.3, 4.1], [38, 0.3, 0.2]] },
  vuelta: { es: "Vuelta de tacón", t: 49, carga: 11, con: "PR", amor: 1, de: 14, a: 25, r: 0.52, d: 12, lados: true, dir: [0.9, 0.44], b: 5, g: 16, largo: 0.8, m: [[0, 0.3, 0.2], [11, -0.7, 0.3], [14, 3, 0.3], [17, 3, 0.35], [21, -3, 0.35], [25, -3, 0.3], [40, 0.3, 0.2]] },
  carrera: { es: "Patada corriendo", t: 36, con: "PR", amor: 1, de: 6, a: 16, r: 0.5, d: 8, dir: [0.6, 0.8], b: 4.5, g: 9, m: [[0, 0.3, 0.3], [6, 1.7, 0.8], [17, 1.7, 0.7], [30, 0.3, 0.2]] },
  giro: { es: "Aire: giro", t: 36, con: "G", de: 5, a: 19, r: 1.3, d: 7, dir: [0.75, 0.66], b: 3.4, g: 11, lag: 5, m: [[0, 0, 0.95]] },
  frente: { es: "Aire: patada", t: 36, con: "PR", amor: 1, de: 9, a: 14, r: 0.54, d: 9.5, dir: [0.85, 0.53], b: 4, g: 16, lag: 9, largo: 0.78, m: [[0, 0.3, 0.3], [6, -0.7, 0.6], [9, 2.7, 1], [15, 2.6, 0.9], [27, 0.2, 0.2]] },
  atras: { es: "Aire: coz", t: 35, con: "PR", amor: 1, de: 8, a: 11, r: 0.52, d: 11, dir: [-0.87, 0.5], b: 4.5, g: 18, lag: 8, largo: 0.75, m: [[0, 0.2, 0.3], [5, 0.7, 0.5], [8, -2.6, 0.95], [12, -2.6, 0.95], [25, 0, 0.3]] },
  techo: { es: "Aire: para arriba", t: 32, con: "PR", de: 6, a: 12, r: 0.54, d: 8, dir: [0.08, 0.997], b: 3.4, g: 13, lag: 7, m: [[0, 0.3, 0.3], [4, 1.1, 0.8], [6, 1.2, 2.4], [9, 0.1, 3.5], [13, -1, 2.5], [25, 0.2, 0.2]] },
  pisa: { es: "Aire: taconazo", t: 39, con: "PR", amor: 1, de: 13, a: 19, r: 0.52, d: 11.5, dir: [0.12, -0.99], b: 4, g: 13.5, lag: 13, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0.2, 0.2], [9, 0.9, 1.8], [13, 0.1, -1.8], [20, 0.1, -1.7], [33, 0, 0.1]] },
  toca: { es: "Corazón que te voltea", t: 40, mantiene: [13, "flechas"], con: "RL", amor: 1, tira: [14, "beso", 1.3, 1.1], lag: 8, m: [[0, 0.4, 0.9], [8, 0.5, 1.4], [14, 1.25, 1.15], [25, 1.1, 1.1], [35, 0.4, 0.9]] },
  flechas: { es: "Flechas esclavas", t: 58, con: "RL", amor: 1, aura: 27, tira: [29, "flecha", 1.3, 1.1], lag: 13, m: [[0, 0.6, 1.1], [24, 0.3, 1.2], [29, 1.4, 1.1], [44, 1.2, 1.1], [52, 0.4, 0.9]] },
  lado: { es: "Patada que rebota", t: 46, salta: [8, 0.29, 0.115], rebote: [0.1, 0.235], con: "PR", amor: 2, de: 9, a: 32, r: 0.58, d: 6.5, dir: [0.75, 0.66], b: 3, g: 5.5, lag: 12, largo: 0.85, m: [[0, 0.3, 0.3], [6, -0.5, 0.6], [9, 1.6, 0.5], [33, 1.6, 0.3], [42, 0.3, 0.3]] },
  abajo: { es: "Mero Mero", t: 52, con: "F", amor: 2, mira: true, mal: ["piedra", 84], de: 17, a: 25, r: 2, d: 2, dir: [0.8, 0.6], b: 5, g: 2, lag: 14, m: [[0, 0.5, 1], [17, 0.9, 1], [25, 1.7, 1]] },
  sube: { es: "Salome", t: 46, despega: [10, 0.45, 0.22], con: "F", de: 10, a: 27, cada: 6, r: 1.05, d: 2.3, dir: [0.1, 0.99], b: 4, g: 1.5, deja: [30, 30, 1, "salome", -0.15], lag: 12, m: [[0, 0, 0.4]] },
  agarra: { ...LUFFY.agarra }, parate: { ...LUFFY.parate, amor: 1 }, subeG: { ...LUFFY.subeG, con: "PR", amor: 1 }, tiraA: { ...LUFFY.tiraA }, tiraB: { ...LUFFY.tiraB },
};

// ---------- Buggy: se desarma. Sus manos pegan de lejos, pero SOLO la mano: si te metes entre él y su mano, no te hace nada ----------
const BUGGY = {
  j1: { es: "Mano suelta 1", t: 22, sigue: 12, con: "R", suelto: 1, de: 7, a: 11, r: 0.5, d: 3, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.5, 0.9], [4, 0.2, 1], [7, 1.5, 1], [11, 2.4, 1], [19, 0.5, 0.9]] },
  j2: { es: "Mano suelta 2", t: 22, sigue: 12, con: "L", suelto: 1, de: 6, a: 10, r: 0.5, d: 3, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.5, 0.9], [3, 0.3, 1.1], [6, 1.5, 1.1], [10, 2.5, 1.1], [18, 0.5, 0.9]] },
  j3: { es: "Las dos manos", t: 37, con: "RL", suelto: 1, de: 9, a: 14, r: 0.66, d: 6.5, dir: [0.82, 0.57], b: 3.7, g: 11, m: [[0, 0.5, 0.9], [7, 0.2, 1], [9, 1.7, 1.05], [14, 3.2, 1.05], [29, 0.5, 0.9]] },
  arriba: { es: "Mano arriba", t: 29, espera: 5, pasa: "cielo", con: "R", suelto: 1, de: 7, a: 14, r: 0.56, d: 7, dir: [0.1, 0.995], b: 4.6, g: 10, m: [[0, 0.5, 0.8], [5, 0.9, 0.6], [7, 1.3, 1.3], [10, 0.8, 2.8], [14, 0, 3.6], [24, 0.4, 0.9]] },
  barre: { es: "Pies que caminan", t: 32, espera: 5, pasa: "vuelta", con: "PR", tira: [8, "pies", 0.9, 0], m: [[0, 0.4, 0.2], [8, 0.5, 0.2], [32, 0.4, 0.2]] },
  fuerte: { es: "Cañón Bara Bara", t: 50, carga: 11, con: "R", suelto: 1, de: 14, a: 21, r: 0.72, d: 14, dir: [0.82, 0.57], b: 5, g: 19.5, m: [[0, 0.5, 1], [11, -1, 1.2], [14, 1.5, 1.05], [19, 4.4, 1.05], [23, 4.4, 1.05], [41, 0.5, 0.9]] },
  cielo: { es: "Mano al cielo", t: 49, carga: 11, con: "RL", suelto: 1, de: 14, a: 22, r: 0.74, d: 12.5, dir: [0.06, 0.998], b: 5, g: 12, m: [[0, 0.4, 0.8], [11, 0.3, 0.4], [14, 0.7, 1.5], [18, 0.4, 3.8], [23, 0.2, 4.5], [39, 0.4, 0.9]] },
  vuelta: { es: "Partes al piso", t: 50, carga: 11, con: "F", de: 14, a: 22, r: 2.05, d: 12, lados: true, dir: [0.9, 0.44], b: 5, g: 15.5, m: [[0, 0, 0.55]] },
  carrera: { es: "Cabezazo suelto", t: 36, con: "C", de: 6, a: 17, r: 0.75, d: 8, dir: [0.6, 0.8], b: 4.5, g: 9, m: [[0, 0.3, 1], [6, 1.1, 1.05], [17, 1.1, 1.05], [28, 0.2, 1]] },
  giro: { es: "Aire: se desarma", t: 37, con: "F", de: 5, a: 20, r: 1.5, d: 7, lados: true, dir: [0.75, 0.66], b: 3.4, g: 11, lag: 6, m: [[0, 0, 0.95]] },
  frente: { es: "Aire: mano suelta", t: 37, con: "R", suelto: 1, de: 9, a: 15, r: 0.56, d: 9.5, dir: [0.85, 0.53], b: 4, g: 16, lag: 9, m: [[0, 0.5, 0.9], [7, -0.3, 1.1], [9, 1.5, 1], [15, 3.3, 0.9], [28, 0.5, 0.9]] },
  atras: { es: "Aire: pie suelto", t: 35, con: "PR", suelto: 1, de: 8, a: 13, r: 0.56, d: 10.5, dir: [-0.87, 0.5], b: 4.5, g: 17, lag: 8, m: [[0, 0.1, 0.3], [5, 0.5, 0.5], [8, -1.5, 0.9], [12, -3, 1], [14, -3, 1], [25, 0, 0.3]] },
  techo: { es: "Aire: cabeza suelta", t: 33, con: "C", de: 6, a: 13, r: 0.72, d: 8, dir: [0.06, 0.998], b: 3.4, g: 13, lag: 8, m: [[0, 0, 1.2], [6, 0, 2.2], [9, 0, 3.2], [13, 0, 3.2], [24, 0, 1.2]] },
  pisa: { es: "Aire: pies sueltos", t: 39, con: "PRL", suelto: 1, de: 13, a: 20, r: 0.56, d: 11, dir: [0.12, -0.99], b: 4, g: 13, lag: 13, m: [[0, 0, 0.2], [9, 0, 0.8], [13, 0, -1], [18, 0, -2.5], [21, 0, -2.5], [33, 0, 0.1]] },
  toca: { es: "Bara Bara Hou", t: 40, mantiene: [12, "cuchillos"], con: "R", suelto: 1, tira: [13, "mano", 1.3, 1.05], lag: 8, m: [[0, 0.5, 0.9], [9, -0.9, 1.2], [13, 1.2, 1.05], [24, 1, 1], [35, 0.5, 0.9]] },
  cuchillos: { es: "Cuchillos", t: 46, con: "L", tira: [22, "cuchillo", 1.3, 1.1], lag: 10, m: [[0, 0.5, 0.9], [17, -0.9, 1.5], [22, 1.3, 1.1], [32, 1.1, 1], [41, 0.5, 0.9]] },
  llama: { es: "Regresa, mano", t: 24, con: "L", llama: 8, lag: 6, m: [[0, 0.5, 0.9], [8, 0.9, 1.5], [16, 0.8, 1.3], [22, 0.5, 0.9]] },
  lado: { es: "Buggy en carrito", t: 142, auto: [12, 122, 0.29], con: "F", de: 13, a: 121, r: 0.95, d: 8, dir: [0.62, 0.78], b: 4.4, g: 9, lag: 12, m: [[0, 0, 0.6], [12, 0.35, 0.6]] },
  abajo: { es: "Bomba Buggy", t: 40, con: "R", tira: [17, "bomba", 1, 1], lag: 10, m: [[0, 0.5, 0.9], [10, -0.2, 1.7], [17, 1, 1], [28, 0.9, 0.9], [36, 0.5, 0.9]] },
  sube: { es: "Festival volador", t: 92, vuela: [9, 78, 0.185, 0.135], con: "F", de: 10, a: 76, cada: 24, r: 1, d: 3.5, dir: [0.3, 0.95], b: 3.6, g: 3, lag: 19, m: [[0, 0, 1.1]] },
  agarra: { es: "Agarrar", t: 38, con: "RL", suelto: 1, de: 8, a: 12, r: 0.55, d: 0, dir: [1, 0], b: 0, g: 0, m: [[0, 0.5, 0.9], [5, 0.2, 1], [8, 1.4, 1], [12, 2.6, 1], [26, 0.5, 0.9]] },
  parate: { ...LUFFY.parate, con: "F", r: 1.5 }, subeG: { ...LUFFY.subeG, suelto: 1 }, tiraA: { ...LUFFY.tiraA }, tiraB: { ...LUFFY.tiraB },
};

// ---------- Barbablanca: el más pesado y el que más duele. Lento para todo; su bisento llega lejos y sus puños rompen el aire ----------
const BARBA = {
  j1: { es: "Puño 1", t: 27, sigue: 15, con: "R", de: 9, a: 12, r: 0.52, d: 4, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [6, -0.6, 1], [9, 2, 1.05], [13, 2, 1.05], [23, 0.4, 0.9]] },
  j2: { es: "Puño 2", t: 27, sigue: 15, con: "L", de: 8, a: 11, r: 0.52, d: 4, dir: [0.94, 0.34], b: 0.7, g: 0.4, m: [[0, 0.4, 0.9], [5, -0.5, 1.1], [8, 2.1, 1.1], [12, 2.1, 1.1], [23, 0.4, 0.9]] },
  j3: { es: "Bisento", t: 44, con: "E", de: 13, a: 18, r: 0.48, d: 8.5, dir: [0.8, 0.6], b: 4, g: 11.5, largo: 0.8, m: [[0, 0.5, 1], [9, -1.7, 2.4], [13, 1.4, 3], [16, 3.2, 1.3], [19, 3, 0.5], [34, 0.5, 0.6]] },
  arriba: { es: "Bisento arriba", t: 35, espera: 5, pasa: "cielo", con: "E", de: 10, a: 17, r: 0.48, d: 8.5, dir: [0.1, 0.995], b: 4.8, g: 10, largo: 0.85, m: [[0, 0.5, 0.4], [6, 1.4, 0.2], [10, 2.7, 1.2], [13, 1.7, 3.3], [17, -0.8, 3.6], [28, 0.5, 0.5]] },
  barre: { es: "Pisotón", t: 36, espera: 5, pasa: "vuelta", con: "F", sismo: 1, aguanta: [5, 12], de: 12, a: 16, r: 1.75, d: 8, lados: true, dir: [0.55, 0.84], b: 3.8, g: 5, m: [[0, 0, 0.35]] },
  fuerte: { es: "Puño que rompe el aire", t: 60, carga: 13, aguanta: [10, 18], con: "R", sismo: 2, de: 19, a: 24, r: 1, d: 17.5, dir: [0.8, 0.6], b: 5.3, g: 20, largo: 0.75, m: [[0, 0.4, 1], [13, -1.1, 1.3], [19, 2.4, 1.05], [26, 2.4, 1.05], [47, 0.4, 0.9]] },
  cielo: { es: "Cielo roto", t: 57, carga: 13, con: "L", sismo: 2, de: 17, a: 25, r: 1, d: 15, dir: [0.05, 0.999], b: 5.2, g: 12.5, largo: 0.85, m: [[0, 0.4, 0.8], [13, 0.5, 0.4], [17, 0.8, 1.7], [20, 0.5, 3.2], [26, 0.4, 3.3], [45, 0.4, 0.9]] },
  vuelta: { es: "Bisento completo", t: 58, carga: 13, con: "E", de: 17, a: 30, r: 0.5, d: 14, lados: true, dir: [0.9, 0.44], b: 5.2, g: 16, largo: 0.8, m: [[0, 0.5, 0.4], [13, -1.2, 0.6], [17, 2.5, 0.3], [20, 3.2, 0.4], [22, 1.2, 0.6], [26, -2.5, 0.35], [30, -3.2, 0.4], [47, 0.5, 0.5]] },
  carrera: { es: "Hombro", t: 42, aguanta: [4, 15], con: "C", de: 8, a: 19, r: 0.85, d: 10, dir: [0.65, 0.76], b: 4.7, g: 9.5, m: [[0, 0.3, 0.9], [8, 0.75, 0.95]] },
  giro: { es: "Aire: bisento girando", t: 42, con: "E", de: 8, a: 23, r: 0.5, d: 8.5, lados: true, dir: [0.75, 0.66], b: 3.6, g: 11, lag: 9, m: [[0, 0.5, 0.6], [6, 0.5, 3], [10, 2.7, 1.5], [14, 1, -0.9], [19, -2.3, 0.8], [23, -1, 3], [33, 0.5, 0.6]] },
  frente: { es: "Aire: bisento", t: 43, con: "E", de: 12, a: 17, r: 0.5, d: 12, dir: [0.84, 0.54], b: 4.2, g: 16, lag: 13, largo: 0.78, m: [[0, 0.5, 0.6], [9, -1, 2.9], [12, 2, 3], [15, 3.3, 1.4], [18, 2.5, -0.2], [32, 0.5, 0.5]] },
  atras: { es: "Aire: codazo", t: 39, con: "L", sismo: 1, de: 10, a: 14, r: 0.7, d: 12.5, dir: [-0.87, 0.5], b: 4.7, g: 17.5, lag: 11, largo: 0.78, m: [[0, 0.3, 0.9], [7, 0.7, 1], [10, -2, 1.1], [15, -2, 1.1], [28, 0.2, 0.9]] },
  techo: { es: "Aire: para arriba", t: 38, con: "R", sismo: 1, de: 9, a: 15, r: 0.72, d: 10, dir: [0.08, 0.997], b: 3.7, g: 13, lag: 10, m: [[0, 0.4, 0.9], [6, 0.6, 0.6], [9, 0.7, 2.4], [12, 0.4, 3], [16, 0.3, 2.9], [28, 0.4, 0.9]] },
  pisa: { es: "Aire: a plomo", t: 46, con: "PRL", de: 16, a: 24, r: 0.64, d: 13.5, dir: [0.12, -0.99], b: 4.3, g: 13, lag: 18, largo: 0.6, alto: [0.4, 0.92], m: [[0, 0, 0.2], [12, 0, 0.8], [16, 0, -1.3], [25, 0, -1.2], [38, 0, 0.1]] },
  toca: { es: "Rompe el aire", t: 50, mantiene: [15, "grietaG"], con: "R", sismo: 2, tira: [19, "quebrada", 1.9, 1.05], de: 18, a: 21, r: 0.8, d: 6, dir: [0.9, 0.44], b: 2.6, g: 4, lag: 13, m: [[0, 0.4, 0.9], [12, -0.9, 1.2], [18, 1.9, 1.05], [32, 1.6, 1.05], [44, 0.4, 0.9]] },
  grietaG: { es: "Rompe el aire con todo", t: 78, aguanta: [20, 34], con: "RL", sismo: 2, aura: 32, tira: [37, "quebradota", 2.3, 1.2], de: 36, a: 40, r: 1.1, d: 9, dir: [0.9, 0.44], b: 3.4, g: 6, lag: 16, m: [[0, -0.9, 1.2], [31, -1.1, 1.4], [36, 2.1, 1.1], [54, 1.7, 1.1], [65, 0.4, 0.9]] },
  lado: { es: "Jala el aire", t: 54, aguanta: [8, 34], jalon: [18, 36, 0.19, 9], con: "RL", lag: 15, m: [[0, 0.4, 0.9], [12, -1, 1.5], [18, -0.4, 1.3], [34, 1.6, 1], [46, 0.4, 0.9]] },
  abajo: { es: "Terremoto", t: 62, aguanta: [8, 24], con: "F", sismo: 2, temblor: 8, de: 25, a: 30, r: 1.7, d: 12, lados: true, dir: [0.4, 0.92], b: 5, g: 9, largo: 0.6, lag: 17, m: [[0, 0, 0.5]] },
  sube: { es: "Golpe al aire", t: 48, despega: [12, 0.455, 0.215], aguanta: [6, 15], con: "F", sismo: 2, de: 11, a: 18, r: 1.9, d: 10, lados: true, dir: [0.7, 0.71], b: 4.6, g: 10, lag: 21, m: [[0, 0, 0.6]] },
  agarra: { es: "Agarrar", t: 39, con: "R", de: 9, a: 12, r: 0.56, d: 0, dir: [1, 0], b: 0, g: 0, m: [[0, 0.4, 0.9], [5, -0.3, 1], [9, 2.1, 1], [13, 2.1, 1], [27, 0.4, 0.9]] },
  parate: { ...LUFFY.parate, con: "F", sismo: 1, r: 1.55 }, subeG: { ...LUFFY.subeG },
  tiraA: { es: "Azotar al frente", t: 32, suelta: 13, con: "R", d: 10, dir: [0.8, 0.6], b: 5.3, g: 8, m: [[0, 1, 1], [9, -0.4, 2.4], [13, 2.2, 1.1], [25, 0.4, 0.9]] }, tiraB: { ...LUFFY.tiraB, con: "R", d: 11.5, g: 15 },
};

/** Lo que vuela solo: v = qué tan rápido · vida = cuántos cuadros dura · r = tamaño · solo = cuántos tuyos a la vez · piso = va pegado al piso · queda = no se deshace al pegar · cada = vuelve a pegar · fuerza = quién gana si chocan dos ·
 * abanico = cada uno sale a otra altura · vuelve = desde qué cuadro regresa a su dueño · truena = al tocar a alguien o acabarse se vuelve eso otro · centro = avienta desde donde está. `n` = varios a la vez [x, y, qué tanto sube] ·
 * espera = desde qué cuadro regresa sola (la mano de Buggy; antes, solo si la llama) · zona = quema o pesa a quien esté adentro (de ancho `r`, de alto `alto`) · sola = no le pega a nadie · prende = con el fuego de Ace se vuelve eso otro · patea = cualquiera se la lleva de un golpe ·
 * fragil = los demás lo rompen de un golpe · voltea = a quien toca lo voltea, cuántos cuadros · cielo = caen regados desde arriba. */
export const TIROS = {
  bala: { es: "Bala de fuego", v: 0.44, vida: 24, r: 0.34, d: 3, quema: 1, dir: [0.9, 0.44], b: 2, g: 4.5, solo: 2, fuerza: 1 },
  chispa: { es: "Chispa", v: 0.48, vida: 14, r: 0.28, d: 1.3, fuego: 1, dir: [0.95, 0.3], b: 1, g: 0.6, solo: 5, fuerza: 0 },
  luz: { es: "Luciérnaga", v: 0.055, frena: 0.96, vida: 240, r: 0.45, d: 2, quema: 1, prende: "reviente", avisa: 1, dir: [0.35, 0.94], b: 2.6, g: 2, solo: 3, n: [[0.9, 0.7], [1.5, -0.1], [0.7, 1.9]], arma: 16, fuerza: 0 },
  corte: { es: "Corte volador", v: 0.3, vida: 27, r: 0.62, alto: 1, d: 5.5, dir: [0.86, 0.5], b: 3.4, g: 8, solo: 1, fuerza: 2 },
  media: { es: "Corte mayor", v: 0.36, vida: 42, r: 0.85, alto: 1.5, d: 12, dir: [0.84, 0.54], b: 5, g: 13, solo: 1, fuerza: 3 },
  ola: { es: "Espada del desierto", v: 0.25, vida: 40, r: 0.7, d: 8, dir: [0.25, 0.97], b: 4.6, g: 7, solo: 1, piso: true, fuerza: 2 },
  rayo: { es: "Rayo", d: 3.4, dir: [0.96, 0.28], b: 0.9, g: 0.8, r: 0.3 },
  gema: { es: "Lluvia de luz", v: 0.1, cielo: 1.05, vida: 40, r: 0.36, d: 3.2, dir: [0.5, 0.87], b: 1.4, g: 1, solo: 8, n: [[0, 0, -0.34]], fuerza: 0 },
  beso: { es: "Corazón", v: 0.1, vida: 105, r: 0.5, d: 3, voltea: 30, dir: [0.9, 0.44], b: 0.7, g: 0, solo: 1, fuerza: 1 },
  flecha: { es: "Flecha esclava", v: 0.5, vida: 27, r: 0.34, d: 5, dir: [0.84, 0.54], b: 3.6, g: 7, solo: 3, n: [[0, 0, 0], [-0.1, 0.25, 0.085], [-0.1, -0.2, -0.03]], fuerza: 1 },
  mano: { es: "Bara Bara Hou", v: 0.5, frena: 0.89, espera: 300, vida: 460, r: 0.48, d: 6.5, dir: [0.8, 0.6], b: 3.4, g: 7.5, solo: 1, queda: true, fuerza: 2 },
  cuchillo: { es: "Cuchillo", v: 0.5, vida: 24, r: 0.3, d: 3.2, dir: [0.9, 0.44], b: 2, g: 4, solo: 3, n: [[0, 0, 0], [0, 0.2, 0.06], [0, -0.15, -0.025]], fuerza: 0 },
  bomba: { es: "Bomba Buggy", v: 0.17, frena: 0.965, vida: 130, arma: 12, r: 0.42, alto: 0.4, patea: true, d: 0, dir: [0, 1], b: 0, g: 0, solo: 1, piso: true, n: [[0, 0, 0.2]], truena: "estallido", fuerza: 0 },
  estallido: { es: "Bomba Buggy", v: 0, vida: 9, r: 1.5, d: 9.5, dir: [0.62, 0.78], b: 4.8, g: 11, solo: 3, queda: true, centro: true, fuerza: 9 },
  reviente: { es: "Luciérnaga que truena", v: 0, vida: 9, r: 1.25, d: 7, quema: 1, dir: [0.5, 0.86], b: 4.6, g: 9, solo: 4, queda: true, centro: true, fuerza: 9 },
  lumbre: { es: "Fuego en el piso", v: 0, vida: 180, r: 0.45, alto: 0.7, zona: "quema", quema: 1, d: 0, piso: true, solo: 3, arma: 6, fuerza: 0 },
  columna: { es: "Columna de fuego", v: 0, vida: 70, r: 0.5, alto: 2.6, zona: "quema", quema: 1, d: 0, piso: true, solo: 1, fuerza: 0 },
  pesada: { es: "Arena pesada", v: 0, vida: 200, r: 1.5, alto: 3.4, zona: "pesa", d: 0, piso: true, solo: 1, arma: 8, fuerza: 0 },
  pico: { es: "Pico de arena", v: 0, vida: 22, arma: 5, r: 0.62, alto: 1.1, d: 7.5, dir: [0.1, 0.995], b: 4.4, g: 7, solo: 1, piso: true, queda: true, fuerza: 3 },
  rayito: { es: "Rayo del espejo", d: 5.5, dir: [0.6, 0.8], b: 3, g: 6.5, r: 0.3 },
  espejo: { es: "Espejo de luz", v: 0, vida: 330, r: 0.55, alto: 0.6, fragil: true, d: 0, solo: 1, fuerza: 0 },
  salome: { es: "Salome", v: 0, vida: 130, r: 1.5, sola: true, d: 0, solo: 1, fuerza: 0 },
  pies: { es: "Pies que caminan", v: 0.15, vida: 52, r: 0.42, alto: 0.3, d: 5.5, dir: [0.25, 0.97], b: 3.6, g: 4, solo: 1, piso: true, fuerza: 1 },
  quebrada: { es: "Grieta", v: 0, vida: 78, r: 0.8, sola: true, avisa: 1, d: 0, solo: 1, truena: "revienta", fuerza: 0 },
  quebradota: { es: "Grieta enorme", v: 0, vida: 78, r: 1.2, sola: true, avisa: 1, d: 0, solo: 1, truena: "revientota", fuerza: 0 },
  revienta: { es: "La grieta truena", v: 0, vida: 9, r: 1.6, d: 11, dir: [0.66, 0.75], b: 4.8, g: 13, solo: 2, queda: true, centro: true, fuerza: 9 },
  revientota: { es: "La grieta enorme truena", v: 0, vida: 10, r: 2.3, d: 15, dir: [0.66, 0.75], b: 5.4, g: 16, solo: 1, queda: true, centro: true, fuerza: 9 },
};

/** peso = cuánto cuesta aventarlo · dano = lo último que se mueve para emparejarlos (prueba-marineford.mjs los pone a pelear cientos de veces) · vel, aire, brinco = contra lo medido de Flash Party (1). Todos brincan dos veces y alcanzan todas las plataformas. */
export const PERSONAJES = {
  luffy: { es: "Luffy", en: "Luffy", enlaza: true, que: "Se engancha y encadena golpes", queEn: "Grabs on and chains hits", peso: 1, vel: 1, aire: 1, brinco: 1, dano: 0.862, golpes: LUFFY, especiales: ["Pistola: puño larguísimo · mantener: metralleta", "Brazo de goma: se engancha y llega de un jalón", "Globo: todo rebota", "Cohete: se agarra de la orilla"], especialesEn: ["Pistol: a very long punch · hold: gatling", "Rubber arm: latches on and pulls in", "Balloon: everything bounces off", "Rocket: grabs the ledge"] },
  ace: { es: "Ace", en: "Ace", que: "Deja todo ardiendo", queEn: "Sets everything on fire", peso: 0.98, vel: 1.05, aire: 1.05, brinco: 1, dano: 0.893, golpes: ACE, especiales: ["Pistola de fuego · mantener: ráfaga", "Camino de fuego: avanza y deja lumbre", "Luciérnagas: dispárales y truenan", "Columna de fuego: sube y deja lumbre"], especialesEn: ["Fire gun · hold: burst", "Fire trail: dashes and leaves flames", "Fireflies: shoot them and they blow up", "Fire pillar: goes up and leaves flames"] },
  mihawk: { es: "Mihawk", en: "Mihawk", punta: 1.3, que: "La punta de su espada pega durísimo", queEn: "The tip of his sword hits hardest", peso: 1, vel: 0.95, aire: 0.98, brinco: 1, dano: 0.823, golpes: MIHAWK, especiales: ["Corte volador · mantener: corte mayor", "Tres tajos: pícale tres veces; el último, ▲ ▼ o de frente", "Contra: para el golpe y contesta", "Tajo ascendente: para regresar"], especialesEn: ["Flying slash · hold: big slash", "Three slashes: tap three times; aim the last one", "Counter: blocks and strikes back", "Rising slash: gets you back"] },
  crocodile: { es: "Crocodile", en: "Crocodile", que: "Te seca, te frena y te agarra de lejos", queEn: "Dries you out, slows you, grabs from afar", peso: 1.065, vel: 0.88, aire: 0.93, brinco: 0.98, dano: 1.187, golpes: CROCODILE, especiales: ["Espada del desierto: va por el piso", "Garfio largo: te trae y te seca; le gana al escudo", "Arena pesada: ahí casi no se brinca", "Remolino: se los lleva para arriba"], especialesEn: ["Desert sword: runs along the floor", "Long hook: reels you in, beats shields", "Heavy sand: you can barely jump in it", "Whirlwind: carries them up"] },
  kizaru: { es: "Kizaru", en: "Kizaru", que: "Rápido y de lejos, pero sale volando fácil", queEn: "Fast and far, but flies off easily", peso: 0.93, vel: 1.14, aire: 1.1, brinco: 1, dano: 1.16, golpes: KIZARU, especiales: ["Rayo: llega al instante · mantener: lluvia de luz", "Aparece en otro lado (con la palanca, en diagonal)", "Espejo: dispárale y salen tres rayos", "Hecho luz: hacia donde apuntes"], especialesEn: ["Laser: lands instantly · hold: rain of light", "Blinks somewhere else (stick = diagonal)", "Mirror: shoot it for three lasers", "Turns to light: wherever you aim"] },
  hancock: { es: "Hancock", en: "Hancock", que: "Si la ves, te hace de piedra", queEn: "Look at her and you turn to stone", peso: 0.98, vel: 1.02, aire: 1.03, brinco: 1, dano: 0.95, golpes: HANCOCK, especiales: ["Corazón: te voltea hacia ella · mantener: flechas", "Patada que rebota: pega y da otra", "Mero Mero: de piedra a quien la esté viendo", "Salome: sube y se queda de piso"], especialesEn: ["Heart: turns you to face her · hold: arrows", "Bouncing kick: hit and go again", "Mero Mero: stones anyone looking at her", "Salome: lifts her and stays as a platform"] },
  buggy: { es: "Buggy", en: "Buggy", que: "Deja su mano lejos y te pega por atrás", queEn: "Leaves his hand out and hits from behind", peso: 0.99, vel: 0.98, aire: 1, brinco: 1, dano: 1.13, golpes: BUGGY, especiales: ["Manda su mano; otra vez: la llama · mantener: cuchillos", "Carrito: se maneja; Brinco para bajarte", "Bomba: truena, y cualquiera la patea", "Festival volador: vuela despacio"], especialesEn: ["Sends his hand; again: calls it · hold: knives", "Cart: drive it; Jump to hop off", "Bomb: blows up, and anyone can kick it", "Flying festival: flies slowly"] },
  barbablanca: { es: "Barbablanca", en: "Whitebeard", que: "Lento, pero rompe el aire y te jala", queEn: "Slow, but cracks the air and pulls you in", peso: 1.11, vel: 0.84, aire: 0.9, brinco: 0.97, dano: 0.95, golpes: BARBA, especiales: ["Rompe el aire: truena un rato después · mantener: con todo", "Jala el aire: se lleva a todos hacia ese lado", "Terremoto: a todos los de su piso; bríncalo", "Golpe al aire: avienta a los dos lados"], especialesEn: ["Cracks the air: blows up later · hold: full power", "Pulls the air: drags everyone that way", "Earthquake: everyone on his floor; jump it", "Air punch: launches both sides"] },
};
export const QUIENES = Object.keys(PERSONAJES);
