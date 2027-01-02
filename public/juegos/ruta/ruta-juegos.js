// Qué juegos pueden salir en «La ruta del Grand Line» y cómo se juegan ahí: cortos (una ronda), sin sacrificio. Lo usan la sala, el teléfono y las computadoras. Agregar uno = su renglón.
//   de, a   = entre cuántas personas sale (`a` puede ser menos que lo que admite el juego: con mucha gente algunos se hacen largos)
//   o       = sus opciones, las mismas de Studio → Reglas; la dificultad la pone el tablero
//   e       = "equipos" (rojos contra azules) · "jefe" (uno contra todos) · "duelo" (1 contra 1, solo en las casillas de duelo) · nada = todos contra todos
//   largo   = pasa de ~75 segundos: no sale con «Solo los cortos»
//   sac     = la sala lo lleva envuelto en el sacrificio (motor/sacrificio-reglas.js): la prueba tiene que hacer lo mismo
//   n       = su nombre, igual que en GAMES (lib/chests/rules.ts) · c = qué se hace, en un renglón
// Fuera a propósito: los que no acaban en menos de dos minutos (Hancock, Guerra de nieve, La plaga, Mont-d'Or, Katakuri con tres vidas, Impel Down con cinco rondas, Dressrosa, el póker), los que nunca puede ganar
// el jefe (Kizaru, Akainu) y los que necesitan cartas de la web (Mantra, el memorama).
const J = (es, en, ces, cen, de, a, o = {}, x = {}) => ({ n: [es, en], c: [ces, cen], de, a, o, ...x });
export const JUEGOS = {
  dice: J("Ohara chan dice", "Ohara chan Says", "Apréndete sus pasos y repítelos", "Learn her moves and repeat them", 2, 4, { lives: 1 }, { sac: 1 }),
  domino: J("Dominó de recompensas", "Bounty Dominoes", "¡Toca lo más rápido que puedas!", "Tap as fast as you can!", 2, 4, {}, { sac: 1 }),
  lluvia: J("Lluvia de tesoros", "Treasure Rain", "Atrapa lo dorado y esquiva las bombas", "Catch the gold, dodge the bombs", 2, 4, {}, { sac: 1 }),
  haki: J("Haki de armadura", "Armament Haki", "Toca cuando el aro llegue a lo verde", "Tap when the ring hits green", 2, 4, {}, { sac: 1 }),
  cuerda: J("Cuerda de fuego", "Fire Rope", "Salta la cuerda. Un toque y quedas fuera", "Jump the rope. One touch and you're out", 2, 4, {}, { sac: 1 }),
  carta: J("La carta enterrada", "The Buried Card", "Escarba, encuentra la carta y no dejes que te la quiten", "Dig up the card and don't let them take it", 2, 4, { cartas: 1 }, { sac: 1 }),
  bombas: J("Bombazo en Alabasta", "Alabasta Blast", "Deja bombas y quítate a tiempo", "Drop bombs and get out of the way", 2, 4, { gana: 1 }, { sac: 1, largo: 1 }),
  puente: J("El puente Bari Bari", "The Bari Bari Bridge", "Un cristal aguanta y el otro no. ¡Acuérdate!", "One pane holds, the other doesn't. Remember!", 2, 8, { gana: 1 }, { sac: 1 }),
  kaido: J("Kaido dormido", "Sleeping Kaido", "Camina de puntitas y detente si abre el ojo", "Tiptoe, and freeze if he opens an eye", 2, 4, { gana: 1 }, { sac: 1 }),
  caceria: J("Cacería en Thriller Bark", "Thriller Bark Hunt", "Toca los murciélagos antes que los demás", "Tap the bats before anyone else", 2, 4, {}, { sac: 1, largo: 1 }),
  saqueo: J("Davy Back: ¡al saqueo!", "Davy Back: Plunder!", "Lleva tesoro a tu barco y roba del de los demás", "Haul treasure to your ship and steal from theirs", 2, 4, {}, { sac: 1, largo: 1 }),
  foto: J("La foto de SE BUSCA", "The WANTED Photo", "Que la foto te agarre en el centro", "Be in the center when the photo snaps", 2, 4, {}, { sac: 1 }),
  mueca: J("La cara de Mr. 2", "Mr. 2's Rubber Face", "Jala tu cara hasta que quede igual", "Stretch your face until it matches", 2, 4, { caras: 1 }),
  colores: J("La trampa de colores", "The Colors Trap", "Pinta más piso que nadie", "Paint more ground than anyone", 2, 4, {}, { sac: 1, largo: 1 }),
  castillo: J("Castillos en Playa Ángel", "Castles on Angel Beach", "Haz el castillo más alto… o tira los otros", "Build the tallest castle… or kick theirs down", 2, 4, {}, { sac: 1, largo: 1 }),
  marineford: J("La batalla de Marineford", "Battle of Marineford", "Sácalos del escenario. Una sola vida", "Knock them off the stage. One life", 2, 4, { vidas: 1, dura: 120 }, { largo: 1 }),
  estampida: J("La estampida de los dugongos", "Dugong Stampede", "Busca el hueco y no caigas al río", "Find the gap and stay out of the river", 2, 8, { gana: 1 }, { sac: 1 }),
  banquete: J("La mesa de Luffy", "Luffy's Table", "Come más que todos y cuida tu plato", "Eat the most and guard your plate", 2, 8, {}, { sac: 1 }),
  pajaros: J("Los pájaros del sur", "The South Birds", "Junta pájaros en tu corral", "Gather birds in your pen", 2, 8, {}, { sac: 1, largo: 1 }),
  bandera: J("La bandera de Barbablanca", "Whitebeard's Flag", "Trae la bandera el mayor tiempo posible", "Hold the flag as long as you can", 2, 8, { meta: 15 }, { sac: 1 }),
  buggy: J("Las manos de Buggy", "Buggy's Hands", "Avienta tu mano: va y regresa", "Throw your hand: it comes back", 2, 8, { meta: 5 }, { sac: 1 }),
  jaula: J("La jaula de Doflamingo", "Doflamingo's Birdcage", "No toques ningún hilo", "Don't touch any string", 2, 8, { meta: 6 }, { sac: 1 }),
  sumo: J("El sumo de Wano", "Wano Sumo", "Apunta en secreto y sácalos del ring", "Aim in secret and push them out", 2, 4, { meta: 5 }, { sac: 1, largo: 1 }),
  pica: J("Los muros de Pica", "Pica's Walls", "Métete al hueco o brinca", "Get in the gap or jump", 2, 3, { meta: 5 }, { sac: 1, largo: 1 }),
  bigmom: J("El berrinche de Big Mom", "Big Mom's Tantrum", "Aviéntale un postre. Ojalá le guste", "Feed her a dessert. Hope she likes it", 3, 5, { fiestas: 1 }, { sac: 1, largo: 1 }),
  hielo: J("El hielo de Aokiji", "Aokiji's Ice", "El hielo que pisas se rompe", "The ice you step on breaks", 2, 8, { rondas: 1 }, { sac: 1 }),
  katakuri: J("La subida de Katakuri", "Katakuri's Climb", "Corre a la cima antes de que te alcance la masa", "Race to the top before the mochi gets you", 2, 8, { rondas: 1, vidas: 1 }, { sac: 1, largo: 1 }),
  puertas: J("Las puertas de Enies Lobby", "The Doors of Enies Lobby", "Unas se rompen y otras son pared", "Some doors break, some are walls", 2, 8, { rondas: 1 }, { sac: 1 }),
  nervioso: J("El Nervioso de Hawkins", "Hawkins's Nervous Slap", "Pega cuando la carta sea el número", "Slap when the card matches the count", 2, 8, { rondas: 1 }),
  wavers: J("Carrera de wavers", "Waver Race", "Una vuelta. ¡Derrapa y usa tus objetos!", "One lap. Drift and use your items!", 2, 8, { vueltas: 1, pista: 0 }, { largo: 1 }),
  corte: J("El corte de Sanji", "Sanji's Perfect Cut", "Entre dos, partan la carne a la mitad", "In pairs, cut the meat in half", 3, 4, {}, { e: "equipos", largo: 1 }),
  futbol: J("Futbol pirata", "Pirate Football", "Un minuto. ¡Mete más goles!", "One minute. Score more goals!", 3, 8, { dura: 60 }, { e: "equipos" }),
  jala: J("La cuerda de Enies Lobby", "Enies Lobby Tug-of-War", "Pícale rápido al botón que brilla", "Tap the glowing button fast", 3, 8, { gana: 1, dura: 30 }, { e: "equipos" }),
  imu: J("La luz de Imu", "Imu's Light", "Quien va ganando es Imu. ¡Escóndanse!", "The leader is Imu. Hide!", 4, 6, {}, { e: "jefe", largo: 1 }),
  coliseo: J("Duelo en el Coliseo", "Colosseum Duel", "Piedra, papel o tijera", "Rock, paper, scissors", 2, 2, { gana: 2 }, { e: "duelo" }),
  espadas: J("Duelo de espadas", "Sword Duel", "Cuando todo se ponga rojo, ¡toca!", "When everything turns red, tap!", 2, 2, { gana: 2 }, { e: "duelo" }),
  devuelvela: J("¡Devuélvela!", "Send It Back!", "Regrésale la bala de un puñetazo", "Punch the cannonball back", 2, 2, { gana: 2 }, { e: "duelo" }),
  manotas: J("Las manotas de Robin", "Robin's Giant Hands", "Brinca la mano y pégale de regreso", "Jump the hand and slap back", 2, 2, { gana: 1 }, { e: "duelo" }),
  boxeo: J("Boxeo pirata", "Pirate Boxing", "Esquiva a tiempo y contesta", "Dodge in time and counter", 2, 2, { gana: 1 }, { e: "duelo" }),
  patadas: J("Duelo de patadas", "Kick Duel", "Una patada es un punto", "One kick is one point", 2, 2, { meta: 3 }, { e: "duelo" }),
  sogeking: J("Sogeking contra Van Augur", "Sogeking vs Van Augur", "Asómate, apunta y a la cabeza", "Peek, aim, go for the head", 2, 2, { rondas: 3, vidas: 1, dura: 30 }, { e: "duelo", largo: 1 }),
};
/** Los que pueden salir al final de la ronda con `n` personas. `cortos` = sin los largos. */
export const salen = (n, cortos = false) => Object.keys(JUEGOS).filter((k) => { const j = JUEGOS[k]; return j.e !== "duelo" && n >= j.de && n <= j.a && !(cortos && j.largo); });
/** Los de las casillas de duelo. */
export const duelos = (cortos = false) => Object.keys(JUEGOS).filter((k) => JUEGOS[k].e === "duelo" && !(cortos && JUEGOS[k].largo));
