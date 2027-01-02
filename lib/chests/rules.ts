/**
 * Juegos de Ohara chan — lo que comparten el servidor, la web pública y Studio (puro).
 *
 * Una FICHA = una partida (`ChestPlay`) sin jugar (dueño 2026-12-27): la trae cada sobre que se compra en el live, sirve para cualquier juego,
 * se guarda para otros lives y vence a los 30 días. Se gasta cuando empieza el juego. Hay juegos de una persona («Los dos cofres», «El
 * expreso del tesoro») y de mesa, para varios a la vez (`table`). Quién juega y cuándo: lib/chests/sala.ts.
 *
 * «Los dos cofres»: cada ronda hay dos y uno trae la llave; el primero vacío termina la partida. Un juego de una persona lo gana
 * quien haga más EN ESE LIVE; el empate se resuelve con una partida de desempate, que no cambia el marcador.
 */

/** La portada en grande, para donde ocupa todo el ancho: la chica (640 px, scripts/juegos-portadas.mjs) o la completa (960 px), según la pantalla. `w` = qué tanto se nota de verdad. */
export const coverSet = (cover: string, w = "(min-width:768px) 600px, 62vw") => ({ src: cover, srcSet: `${cover} 640w, ${cover.replace("-chica", "")} 960w`, sizes: w });

export type GameKey = "ruta" | "marineford" | "dice" | "domino" | "lluvia" | "haki" | "cuerda" | "carta" | "mantra" | "bombas" | "puente" | "kaido" | "caceria" | "saqueo" | "foto" | "hancock" | "nieve" | "mueca" | "colores" | "plaga" | "crocodile" | "estampida" | "libro" | "castillo" | "banquete" | "pajaros" | "bandera" | "buggy" | "jaula" | "sumo" | "pica" | "bigmom" | "memorama" | "hielo" | "impel" | "katakuri" | "puertas" | "nervioso" | "dressrosa" | "imu" | "kizaru" | "banaro" | "coliseo" | "espadas" | "devuelvela" | "manotas" | "boxeo" | "patadas" | "sogeking" | "corte" | "futbol" | "jala" | "wavers" | "poker" | "ocho" | "tren" | "cofres";
export const isGameKey = (value: unknown): value is GameKey => value === "ruta" || value === "marineford" || value === "memorama" || value === "wavers" || value === "poker" || value === "ocho" || value === "dice" || value === "domino" || value === "lluvia" || value === "haki" || value === "cuerda" || value === "carta" || value === "mantra" || value === "bombas" || value === "puente" || value === "kaido" || value === "caceria" || value === "saqueo" || value === "foto" || value === "hancock" || value === "nieve" || value === "mueca" || value === "colores" || value === "plaga" || value === "crocodile" || value === "estampida" || value === "libro" || value === "castillo" || value === "banquete" || value === "pajaros" || value === "bandera" || value === "buggy" || value === "jaula" || value === "sumo" || value === "pica" || value === "bigmom" || value === "hielo" || value === "impel" || value === "katakuri" || value === "puertas" || value === "nervioso" || value === "dressrosa" || value === "imu" || value === "kizaru" || value === "banaro" || value === "coliseo" || value === "espadas" || value === "devuelvela" || value === "manotas" || value === "boxeo" || value === "patadas" || value === "sogeking" || value === "corte" || value === "futbol" || value === "jala" || value === "tren" || value === "cofres";
export const gameOf = (value: unknown): GameKey => (isGameKey(value) ? value : "cofres");
export type Text = { es: string; en: string };
/** Juegos en 3D donde OBS va atrás de alguien (dueño 2026-12-30): `auto` = a quién sigue solo · `top` = también se puede ver todo desde arriba · `secret` = ver a alguien que se esconde enseña dónde está. */
/** `una` = este juego puede ir con dos cámaras a la vez o con una sola (Reglas), y qué enseña si es una. */
export type GameCamera = { auto: Text; hint: Text; una?: Text; top?: Text; secret?: true };
export const GAMES: Record<GameKey, { name: Text; hint: Text; goal: Text; cover: string; score: (n: number) => Text; table?: { min: number; max: number; /** De equipos: rojos contra azules (lib/chests/teams.ts). */ teams?: true; /** Uno contra todos los demás: cómo se llama el jefe. Lo es el lugar 1, en todas las rondas (lib/chests/teams.ts). */ boss?: string; camera?: GameCamera } }> = {
  dice: {
    name: { es: "Ohara chan dice", en: "Ohara chan Says" },
    hint: { es: "Ohara chan baila y sus pasos quedan en el pizarrón: apréndetelos antes de que se borren y repítelos. Se queda el último que no se equivoque.", en: "Ohara chan dances and her moves stay on the board: learn them before they are wiped, then repeat them. The last one standing wins." },
    goal: { es: "Se juega entre 4 personas del live. Gana la última que quede en pie.", en: "Four people from the live play together. The last one standing wins." },
    cover: "/juegos/dice/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "paso" : "pasos"}`, en: `${n} ${n === 1 ? "move" : "moves"}` }),
    table: { min: 2, max: 4 },
  },
  domino: {
    name: { es: "Dominó de recompensas", en: "Bounty Dominoes" },
    hint: { es: "Cada toque planta un cartel de SE BUSCA en tu fila. Tienes 10 segundos: ¡toca lo más rápido que puedas!", en: "Every tap plants a WANTED poster in your row. You have 10 seconds: tap as fast as you can!" },
    goal: { es: "Se juega entre 4 personas del live. Al final todas las filas caen como dominó y gana la más larga.", en: "Four people from the live play together. At the end every row falls like dominoes and the longest one wins." },
    cover: "/juegos/domino/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "cartel" : "carteles"}`, en: `${n} ${n === 1 ? "poster" : "posters"}` }),
    table: { min: 2, max: 4 },
  },
  lluvia: {
    name: { es: "Lluvia de tesoros", en: "Treasure Rain" },
    hint: { es: "Del techo de la gruta caen monedas, gemas y coronas: inclínate y atrápalas con tu cofre. Esquiva las bombas.", en: "Coins, gems and crowns fall from the cave ceiling: lean over and catch them in your chest. Dodge the bombs." },
    goal: { es: "Se juega entre 4 personas del live, a todos les cae lo mismo. Gana quien junte más cuando cae el último tesoro.", en: "Four people from the live play together and everyone gets the same drops. Whoever collects the most by the last treasure wins." },
    cover: "/juegos/lluvia/portada-chica.webp",
    score: (n) => ({ es: `${n.toLocaleString("es-MX")} ${n === 1 ? "punto" : "puntos"}`, en: `${n.toLocaleString("en-US")} ${n === 1 ? "point" : "points"}` }),
    table: { min: 2, max: 4 },
  },
  haki: {
    name: { es: "Haki de armadura", en: "Armament Haki" },
    hint: { es: "Un barco pirata te dispara sus cañones: toca cuando el aro llegue a lo verde y es ¡perfecto!, no pierdes nada y la bala le regresa al barco. En lo amarillo pierdes poquito, y muy pronto o sin haki, más. La vida no se recupera.", en: "A pirate ship fires its cannons at you: tap when the ring reaches green for a perfect: you lose nothing and the ball flies back at the ship. Yellow costs a little, too early or no haki costs more. Life never comes back." },
    goal: { es: "Se juega entre 4 personas del live, a todos les disparan lo mismo. Gana la última que quede en pie.", en: "Four people from the live play together and everyone gets the same shots. The last one standing wins." },
    cover: "/juegos/haki/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "bala parada" : "balas paradas"}`, en: `${n} ${n === 1 ? "ball blocked" : "balls blocked"}` }),
    table: { min: 2, max: 4 },
  },
  cuerda: {
    name: { es: "Cuerda de fuego", en: "Fire Rope" },
    hint: { es: "Ace y Sabo giran una cuerda de fuego en la playa: salta justo antes de que llegue a tus pies. Cada vez va más rápido.", en: "Ace and Sabo swing a rope of fire on the beach: jump right before it reaches your feet. It keeps getting faster." },
    goal: { es: "Se juega entre 4 personas del live y todas saltan la misma cuerda. Un toque y quedas fuera: gana la última en pie.", en: "Four people from the live play together and everyone jumps the same rope. One touch and you're out: the last one standing wins." },
    cover: "/juegos/cuerda/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "salto" : "saltos"}`, en: `${n} ${n === 1 ? "jump" : "jumps"}` }),
    table: { min: 2, max: 4 },
  },
  carta: {
    name: { es: "La carta enterrada", en: "The Buried Card" },
    hint: { es: "Hay una carta enterrada en la isla: corre, escarba y la bandera te dice qué tan cerca estás. Cuando sale el cofre empieza la batalla: llena tu barra, da palazos y avienta bombas.", en: "There's a card buried on the island: run, dig, and the flag tells you how close you are. Once the chest is out, the battle begins: fill your bar, swing your shovel and throw bombs." },
    goal: { es: "Se juega entre 4 personas del live en la misma isla. Gana el primero que junte las cartas que se piden; todos juegan hasta el final.", en: "Four people from the live share the same island. The first to collect the cards needed wins; everyone plays until the end." },
    cover: "/juegos/carta/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "carta" : "cartas"}`, en: `${n} ${n === 1 ? "card" : "cards"}` }),
    table: { min: 2, max: 4 },
  },
  mantra: {
    name: { es: "El Mantra de Enel", en: "Enel's Mantra" },
    hint: { es: "Sale una carta tapada por la tormenta y se va aclarando poco a poco. ¿Quién es? Toca su nombre: mientras antes, más puntos. Si fallas, Enel te manda un rayo.", en: "A card hidden by the storm slowly clears up. Who is it? Tap the name: the sooner, the more points. Miss and Enel strikes you with lightning." },
    goal: { es: "Se juega entre 4 personas del live con las mismas cartas a la vez. Gana quien junte más puntos.", en: "Four people from the live see the same cards at the same time. The most points wins." },
    cover: "/juegos/mantra/portada-chica.webp",
    score: (n) => ({ es: `${n.toLocaleString("es-MX")} ${n === 1 ? "punto" : "puntos"}`, en: `${n.toLocaleString("en-US")} ${n === 1 ? "point" : "points"}` }),
    table: { min: 2, max: 4 },
  },
  bombas: {
    name: { es: "Bombazo en Alabasta", en: "Alabasta Blast" },
    hint: { es: "Deja bombas, rompe barriles y junta poderes. Truenan en cruz: quítate a tiempo y encierra a los demás.", en: "Drop bombs, break barrels and grab powers. They blast in a cross: get out in time and trap the others." },
    goal: { es: "Se juega entre 4 personas del live en el mismo patio. Gana la ronda quien quede en pie.", en: "Four people from the live share the same courtyard. The last one standing wins the round." },
    cover: "/juegos/bombas/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "ronda" : "rondas"}`, en: `${n} ${n === 1 ? "round" : "rounds"}` }),
    table: { min: 2, max: 4 },
  },
  puente: {
    name: { es: "El puente Bari Bari", en: "The Bari Bari Bridge" },
    hint: { es: "En cada paso hay dos cristales: uno aguanta y el otro se rompe. Nadie sabe el camino. Si te equivocas, te caes y vuelves a empezar: acuérdate de cuál era.", en: "Every step has two glass panes: one holds, the other breaks. Nobody knows the path. Pick wrong and you fall and start over: remember which one it was." },
    goal: { es: "Se juega entre 2 y 8 personas del live, todas a la vez en el mismo puente. Gana quien llega primero al otro lado.", en: "2 to 8 people from the live cross the same bridge at the same time. First one to the other side wins." },
    cover: "/juegos/puente/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "puente" : "puentes"}`, en: `${n} ${n === 1 ? "bridge" : "bridges"}` }),
    table: { min: 2, max: 8 },
  },
  kaido: {
    name: { es: "Kaido dormido", en: "Sleeping Kaido" },
    hint: { es: "Mantén para caminar de puntitas y suelta para detenerte. Agarra tu bulto y sácalo. Si Kaido abre un ojo y te estabas moviendo, sales volando.", en: "Hold to tiptoe, let go to stop. Grab your bundle and get it out. If Kaido opens an eye while you’re moving, you go flying." },
    goal: { es: "Se juega entre 4 personas del live, todas a la vez. Gana quien saca primero su tesoro.", en: "Four people from the live sneak in at the same time. The first one to get their treasure out wins." },
    cover: "/juegos/kaido/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "robo" : "robos"}`, en: `${n} ${n === 1 ? "heist" : "heists"}` }),
    table: { min: 2, max: 4 },
  },
  caceria: {
    name: { es: "Cacería en Thriller Bark", en: "Thriller Bark Hunt" },
    hint: { es: "Toca los murciélagos para dispararles: son de quien les dé primero. Los dorados valen 5, los de rayo te dan un rayo para tus rivales y las bombas te quitan puntos. Al final, todos contra el dorado gigante.", en: "Tap the bats to shoot them: first to hit gets it. Golden ones are worth 5, lightning ones give you a bolt to zap your rivals, and bombs cost you points. In the end, everyone takes on the giant golden bat." },
    goal: { es: "Se juega entre 4 personas del live, todas contra los mismos murciélagos. Gana quien junte más puntos.", en: "Four people from the live shoot at the same bats. Whoever scores the most points wins." },
    cover: "/juegos/caceria/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n.toLocaleString("es-MX")} puntos`, en: n === 1 ? "1 point" : `${n.toLocaleString("en-US")} points` }),
    table: { min: 2, max: 4 },
  },
  saqueo: {
    name: { es: "Davy Back: ¡al saqueo!", en: "Davy Back: Plunder!" },
    hint: { es: "Lleva a tu barco el tesoro que cae del cielo: carga todo lo que quieras, pero vas más lento. Golpea a los demás para que suelten lo suyo y párate en su barco para robarles. Al final todo vale doble.", en: "Carry the treasure falling from the sky to your ship: haul as much as you like, but you slow down. Hit the others so they drop theirs, and stand at their ship to steal it. At the end, everything counts double." },
    goal: { es: "Se juega entre 4 personas del live en la isla de Foxy. Gana quien tenga más tesoro en su barco.", en: "Four people from the live play on Foxy's island. Whoever has the most treasure on their ship wins." },
    cover: "/juegos/saqueo/portada-chica.webp",
    score: (n) => ({ es: `${n.toLocaleString("es-MX")} de tesoro`, en: `${n.toLocaleString("en-US")} treasure` }),
    table: { min: 2, max: 4 },
  },
  foto: {
    name: { es: "La foto de SE BUSCA", en: "The WANTED Photo" },
    hint: { es: "Un fotógrafo de la Marina apunta a un blanco en la plaza y dispara cuando menos te lo esperas. Que te agarre lo más al centro posible, y empuja a quien te estorbe: quien está tirado no sale. Son 7 fotos y la última vale doble.", en: "A Marine photographer aims at a target in the plaza and shoots when you least expect it. Be as close to the center as you can, and shove whoever's in your way: if you're knocked down, you don't count. 7 photos, and the last one counts double." },
    goal: { es: "Se juega entre 4 personas del live en Loguetown. Gana quien junte más puntos: 5 en el centro, 2 en medio y 1 en la orilla.", en: "Four people from the live play in Loguetown. Most points wins: 5 in the center, 2 in the middle and 1 on the edge." },
    cover: "/juegos/foto/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 4 },
  },
  hancock: {
    name: { es: "La mirada de Hancock", en: "Hancock's Gaze" },
    hint: { es: "Uno es Hancock y los demás se salvan: si volteas hacia el mismo lado que ella, te hace de piedra. Engaña y cambia a escondidas. A todos les toca ser Hancock.", en: "One player is Hancock and the rest must escape: look the same way as her and you turn to stone. Bluff and switch in secret. Everyone gets to be Hancock." },
    goal: { es: "Se juega entre 4 personas del live en Amazon Lily, 3 contra 1. Gana quien haga más estatuas cuando le toque ser Hancock.", en: "Four people from the live play on Amazon Lily, 3 against 1. Whoever makes the most statues as Hancock wins." },
    cover: "/juegos/hancock/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 estatua" : `${n} estatuas`, en: n === 1 ? "1 statue" : `${n} statues` }),
    table: { min: 2, max: 4 },
  },
  mueca: {
    name: { es: "La cara de Mr. 2", en: "Mr. 2's Rubber Face" },
    hint: { es: "Mr. 2 hace una mueca y tú jalas tu cara, que es de hule, para que quede igual: ojos, nariz, boca, cachetes… Todos a la vez y contra el reloj. Luego se califica del 0 al 100.", en: "Mr. 2 pulls a funny face and you stretch yours, made of rubber, until it matches: eyes, nose, mouth, cheeks… Everyone at once, against the clock. Then you're graded from 0 to 100." },
    goal: { es: "Se juega entre 4 personas del live en el barco cisne de Mr. 2. Gana quien junte más puntos en todas las caras.", en: "Four people from the live play on Mr. 2's swan ship. Whoever scores the most points across all the faces wins." },
    cover: "/juegos/mueca/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 4 },
  },
  nieve: {
    name: { es: "Guerra de nieve en Drum", en: "Drum Snowball War" },
    hint: { es: "Uno es Wapol con sus soldados y los demás van contra él. Mantén el botón para hacer la bola y suelta para aventarla: un golpe y te congelas. Carga a un compañero congelado y úsalo de escudo. A todos les toca ser Wapol.", en: "One player is Wapol with his soldiers and everyone else is against him. Hold the button to make a snowball and release to throw it: one hit and you freeze. Carry a frozen teammate and use them as a shield. Everyone gets to be Wapol." },
    goal: { es: "Se juega entre 4 personas del live en la isla Drum, 3 contra 1. Gana quien congele a más cuando le toque ser Wapol; si empatan, quien lo hizo más rápido.", en: "Four people from the live play on Drum Island, 3 against 1. Whoever freezes the most as Wapol wins; if tied, the fastest one does." },
    cover: "/juegos/nieve/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 congelado" : `${n} congelados`, en: `${n} frozen` }),
    table: { min: 2, max: 4 },
  },
  colores: {
    name: { es: "La trampa de colores", en: "The Colors Trap" },
    hint: { es: "Camina para pintar la isla de tu color y da la vuelta completa a un pedazo para llenarlo de golpe. Con el rodillazo mandas a volar a los demás y donde caen queda tu mancha. Cuidado con los botes de Miss Goldenweek: dan risa o tristeza.", en: "Walk to paint the island in your color, and circle a patch to fill it in all at once. Your knee kick sends the others flying and leaves your splat where they land. Watch out for Miss Goldenweek's buckets: they bring laughter or sadness." },
    goal: { es: "Se juega entre 4 personas del live en Little Garden. Gana quien pinte más isla.", en: "Four people from the live paint Little Garden. Whoever covers the most of the island wins." },
    cover: "/juegos/colores/portada-chica.webp",
    score: (n) => ({ es: `${(n / 10).toFixed(1)}% de la isla`, en: `${(n / 10).toFixed(1)}% of the island` }), // en décimas de porcentaje
    table: { min: 2, max: 4 },
  },
  plaga: {
    name: { es: "La plaga de Queen", en: "Queen's Plague" },
    hint: { es: "Preparen la cura en 3 calderos y corre a la puerta que se abre. Uno trae la plaga y contagia a quien toca: empuja a otro para salvarte. A quien contagian también persigue. Son 4 rondas.", en: "Brew the cure in 3 cauldrons and run to the door that opens. Someone has the plague and infects whoever they touch: push someone else to save yourself. Once you're infected, you chase too. 4 rounds." },
    goal: { es: "Se juega entre 4 y 8 personas del live, entre los pasillos del concierto de Queen. Gana quien junte más puntos: 3, 2 y 1 por escapar, 1 por terminar un caldero y 2 por cada persona que contagias.", en: "4 to 8 people from the live play in the halls of Queen's concert. Most points wins: 3, 2 and 1 for escaping, 1 for finishing a cauldron and 2 for each person you infect." },
    cover: "/juegos/plaga/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 4, max: 8 },
  },
  crocodile: {
    name: { es: "Las arenas de Crocodile", en: "Crocodile's Quicksand" },
    hint: { es: "Sale una carta y corres a la piedra de ese color: todas las demás se hunden. Cada vez va más rápido y la piedra se hace más chica. Brinca sobre los demás para aplastarlos y que no lleguen; toca otra vez en el aire y los aplastas más fuerte.", en: "A card comes up and you run to the stone of that color: all the others sink. It keeps getting faster and the stone keeps shrinking. Jump on the others to squash them so they don't make it; tap again in the air to squash them harder." },
    goal: { es: "Se juega entre 2 y 8 personas del live en el desierto de Alabasta. Son 3 arenas. Gana quien junte más puntos: 1 por cada persona que cae antes que tú, y en la última arena valen doble.", en: "2 to 8 people from the live play in the Alabasta desert. There are 3 arenas. Most points wins: 1 for each person who falls before you, and double in the last arena." },
    cover: "/juegos/crocodile/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8 },
  },
  estampida: {
    name: { es: "La estampida de los dugongos", en: "Dugong Stampede" },
    hint: { es: "Luffy avienta carne al río y toda la manada de dugongos corre por el muelle contigo en medio. Métete en los huecos para que no te lleven, y empuja a los demás para que se los lleven a ellos.", en: "Luffy throws meat in the river and the whole dugong herd charges down the pier with you in the way. Slip through the gaps so they don't carry you off, and push the others into the herd." },
    goal: { es: "Se juega entre 2 y 8 personas del live en un muelle de Alabasta. El último que siga de pie gana la ronda, y gana la partida el primero que junte las rondas que diga Ohara.", en: "2 to 8 people from the live play on a pier in Alabasta. Last one standing wins the round, and the first to win the number of rounds Ohara sets wins the game." },
    cover: "/juegos/estampida/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "ronda" : "rondas"}`, en: `${n} ${n === 1 ? "round" : "rounds"}` }),
    table: { min: 2, max: 8 },
  },
  libro: {
    name: { es: "El libro de Mont-d'Or", en: "Mont-d'Or's Book" },
    hint: { es: "Estás parado en un libro gigante y sus páginas te caen encima: párate donde la página trae un hoyo. Fíjate bien: lo de arriba de la página cae adelante. Cada vez caen más rápido y con menos hoyos, y puedes empujar a los demás para que no quepan.", en: "You're standing on a giant book and its pages fall on you: stand where the page has a hole. Look closely: the top of the page lands in front. They keep falling faster with fewer holes, and you can push the others so they don't fit." },
    goal: { es: "Se juega entre 2 y 8 personas del live en la biblioteca de Mont-d'Or. Son 3 libros. Gana quien junte más puntos: 1 por cada persona que queda atrapada antes que tú, y en el último libro valen doble.", en: "2 to 8 people from the live play in Mont-d'Or's library. There are 3 books. Most points wins: 1 for each person trapped before you, and double in the last book." },
    cover: "/juegos/libro/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8 },
  },
  castillo: {
    name: { es: "Castillos en Playa Ángel", en: "Castles on Angel Beach" },
    hint: { es: "Haz tu castillo de nube lo más alto que puedas: cada toque lo sube. O sé malo: tira a patadas el de los demás. Tirar no te da ni un metro y te da tanta risa que te quedas ahí parado, listo para que te saquen volando. Tú decides.", en: "Build your cloud castle as tall as you can: every tap makes it grow. Or be evil: kick down everyone else's. Knocking them down gives you nothing, and you'll laugh so hard you just stand there, ready to be sent flying. Your call." },
    goal: { es: "Se juega entre 2 y 4 personas del live en la playa de nubes de Skypiea. Cuando sube la marea se miden los castillos y gana el más alto. También se dice cuánto tiró cada quien.", en: "2 to 4 people from the live play on Skypiea's cloud beach. When the tide comes in the castles are measured and the tallest one wins. You also see how much everyone knocked down." },
    cover: "/juegos/castillo/portada-chica.webp",
    score: (n) => ({ es: `${n} m`, en: `${n} m` }),
    table: { min: 2, max: 4 },
  },
  banquete: {
    name: { es: "La mesa de Luffy", en: "Luffy's Table" },
    hint: { es: "Come lo más que puedas en 60 segundos: toca tu plato. ¿Se acabó? Estira el brazo de goma y róbale a los demás. Si una mano viene por tu comida, tócala y clávale el tenedor. Y está el chile: no te da nada, solo deja a alguien echando lumbre.", en: "Eat as much as you can in 60 seconds: tap your plate. All gone? Stretch your rubber arm and steal from everyone else. If a hand comes for your food, tap it and stab it with your fork. And then there's the chili: it gives you nothing, it just leaves someone breathing fire." },
    goal: { es: "Se juega entre 2 y 8 personas del live en el comedor del Sunny. Gana quien coma más bocados. En los últimos segundos los números se tapan y al final se descubren uno por uno, a eructos.", en: "2 to 8 people from the live play in the Sunny's dining room. Whoever eats the most bites wins. The numbers are hidden for the last few seconds and then revealed one by one, burp by burp." },
    cover: "/juegos/banquete/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 bocado" : `${n} bocados`, en: n === 1 ? "1 bite" : `${n} bites` }),
    table: { min: 2, max: 8 },
  },
  pajaros: {
    name: { es: "Los pájaros del sur", en: "The South Birds" },
    hint: { es: "Agarra un pájaro, póntelo en la cabeza y llévalo a tu corral. Si brincas de lo alto con uno, ¡vuelas! También se los puedes quitar a los demás, hasta en el aire, o robarlos de sus corrales. El dorado sale en la cima y vale 3.", en: "Grab a bird, put it on your head and bring it to your pen. Jump off a high place with one and you glide! You can also snatch them from other people, even in midair, or steal from their pens. The golden one shows up at the top and is worth 3." },
    goal: { es: "Se juega entre 2 y 8 personas del live en la isla de Jaya, durante 100 segundos y con el teléfono acostado. Gana quien tenga más puntos en su corral al final: cada pájaro vale 1 y el dorado 3.", en: "2 to 8 people from the live play on Jaya for 100 seconds, phone held sideways. Whoever has the most points in their pen at the end wins: each bird is worth 1 and the golden one 3." },
    cover: "/juegos/pajaros/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8, camera: { auto: { es: "Dos cámaras", en: "Two cameras" }, hint: { es: "A la vez, quien va ganando y lo más emocionante que hace alguien más, con el mapa.", en: "Whoever is winning and the most exciting thing someone else is doing, at once, with the map." }, una: { es: "Empieza con quien va ganando y se va sola a donde pasa algo bueno; luego regresa. También trae el mapa.", en: "Starts on whoever is winning, cuts to where the action is, then comes back. The map is there too." }, top: { es: "Toda la isla", en: "Whole island" } } },
  },
  bandera: {
    name: { es: "La bandera de Barbablanca", en: "Whitebeard's Flag" },
    hint: { es: "Hay una sola bandera y todos la quieren. Cada segundo que la traigas es un punto. Si la trae otro, pégale para que la suelte y agárrala tú. Si la traes tú, corre y quítatelos de encima a banderazos.", en: "There's only one flag and everybody wants it. Every second you carry it is one point. If someone else has it, hit them so they drop it and grab it yourself. If you have it, run, and swing it to knock them all away." },
    goal: { es: "Se juega entre 2 y 8 personas del live en la plaza de Marineford, con la bahía congelada. Gana quien primero junte los segundos que dice arriba. Nadie queda fuera: si te mandan al agua, regresas en un momento.", en: "2 to 8 people from the live play in the plaza at Marineford, with the bay frozen over. The first to hold the flag for the time shown at the top wins. Nobody is ever out: if you get knocked into the water, you're back in a moment." },
    cover: "/juegos/bandera/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 segundo" : `${n} segundos`, en: n === 1 ? "1 second" : `${n} seconds` }),
    table: { min: 2, max: 8 },
  },
  buggy: {
    name: { es: "Las manos de Buggy", en: "Buggy's Hands" },
    hint: { es: "Avienta tu mano: corta de ida y de regreso, y vuelve sola a ti. Mientras anda fuera estás indefenso. De cerca, un cuchillazo corta o desvía la mano que venga: si te la desvían, tienes que ir por ella.", en: "Throw your hand: it cuts on the way out and on the way back, and returns to you on its own. While it's away you're defenseless. Up close, a slash cuts or knocks away an incoming hand. If yours gets knocked away, you have to go get it." },
    goal: { es: "Se juega entre 2 y 8 personas del live en la carpa de Buggy, todos contra todos. Cada corte es un punto y gana quien primero junte los que dice arriba. Si te cortan, te desarmas y regresas en la siguiente ronda.", en: "2 to 8 people from the live play in Buggy's circus tent, everyone against everyone. Each cut is one point, and the first to reach the number shown at the top wins. If you get cut, you fall to pieces and come back next round." },
    cover: "/juegos/buggy/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 corte" : `${n} cortes`, en: n === 1 ? "1 cut" : `${n} cuts` }),
    table: { min: 2, max: 8 },
  },
  jaula: {
    name: { es: "La jaula de Doflamingo", en: "Doflamingo's Birdcage" },
    hint: { es: "Apunta con el dedo y tu personaje va hacia allá, sin detenerse nunca y dejando un hilo. Si tocas un hilo, también el tuyo, o la jaula, quedas fuera de esa ronda. Cada hilo trae un hueco entre dos agujas doradas: por ahí sí se pasa.", en: "Aim with your finger and your character heads that way, never stopping and leaving a string behind. If you touch a string, even your own, or the cage, you're out for that round. Every string has a gap between two golden needles: you can go through there." },
    goal: { es: "Se juega entre 2 y 8 personas del live en la plaza de Dressrosa, todos contra todos. Ciérrales el paso y aguanta: 3 puntos a quien quede de pie, 2 al segundo y 1 al tercero. La jaula se va cerrando y todos regresan en la siguiente ronda.", en: "2 to 8 people from the live play in Dressrosa's plaza, everyone against everyone. Cut them off and outlast them: 3 points for the last one standing, 2 for second and 1 for third. The cage keeps closing in, and everyone comes back next round." },
    cover: "/juegos/jaula/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8 },
  },
  sumo: {
    name: { es: "El sumo de Wano", en: "Wano Sumo" },
    hint: { es: "Jala el dedo hacia donde quieres salir: mientras más lejos, más fuerte. Nadie ve tu flecha. Al acabarse el tiempo salen todos a la vez, y quien se salga del ring queda fuera de esa ronda. La orilla roja se cae después de cada choque.", en: "Drag toward where you want to launch: the farther, the harder. Nobody sees your arrow. When time runs out everyone launches at once, and whoever leaves the ring is out for that round. The red edge collapses after every clash." },
    goal: { es: "Se juega entre 2 y 8 personas del live en el pueblo de Bakura, todos contra todos. Adivina a dónde van a salir los demás y sácalos del ring: 3 puntos a quien quede al último, 2 al que sigue y 1 al otro. Todos regresan en la siguiente ronda.", en: "2 to 8 people from the live play in Bakura Town, everyone against everyone. Guess where the others will launch and knock them out of the ring: 3 points for the last one in, 2 for the next and 1 for the one after. Everyone is back for the next round." },
    cover: "/juegos/sumo/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8 },
  },
  pica: {
    name: { es: "Los muros de Pica", en: "Pica's Walls" },
    hint: { es: "Vienen muros de piedra de tres lados. Métete por los huecos (alfombra verde) o brinca lo bajo (alfombra naranja). Si un muro te agarra, córrete a un hueco antes de que te tire. También puedes empujar a los demás.", en: "Stone walls come from three sides. Slip through the gaps (green carpet) or jump the low parts (orange carpet). If a wall catches you, run to a gap before it shoves you off. You can push the others, too." },
    goal: { es: "Se juega entre 2 y 8 personas del live en una plaza de Dressrosa, todos contra todos. Los muros salen cada vez más rápido y con menos por dónde pasar: 3 puntos a quien quede al último, 2 al que sigue y 1 al otro. Todos regresan en la siguiente ronda.", en: "2 to 8 people from the live play in a Dressrosa plaza, everyone against everyone. The walls keep getting faster, with fewer ways through: 3 points for the last one standing, 2 for the next and 1 for the one after. Everyone is back for the next round." },
    cover: "/juegos/pica/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8 },
  },
  bigmom: {
    name: { es: "El berrinche de Big Mom", en: "Big Mom's Tantrum" },
    hint: { es: "Por turnos, cada quien le avienta un postre a la boca de Big Mom. Si le gusta, te salvaste. Pero uno es el malo: cuenta 3, 2, 1… y su grito te manda a volar. Quien sale esconde el siguiente postre malo, y puede decir la verdad o mentir.", en: "Take turns tossing a dessert into Big Mom's mouth. If she likes it, you're safe. But one of them is the bad one: 3, 2, 1… and her scream sends you flying. Whoever is out hides the next bad dessert, and can tell the truth or lie." },
    goal: { es: "Se juega entre 2 y 8 personas del live en la mesa de Big Mom. Gana quien quede al último.", en: "2 to 8 people from the live play at Big Mom's table. Last one left wins." },
    cover: "/juegos/bigmom/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "fiesta" : "fiestas"}`, en: `${n} ${n === 1 ? "party" : "parties"}` }),
    table: { min: 2, max: 8 },
  },
  ruta: {
    name: { es: "La ruta del Grand Line", en: "The Grand Line Route" },
    hint: { es: "Un tablero gigante con las islas del Grand Line. Todos tiran el dado y navegan al mismo tiempo, y cada casilla hace algo; al final de cada ronda todos juegan uno de los juegos de Ohara, cortito, y ganarlo da oro. Con 15 de oro lees un Poneglyph. Hay tienda, robos, bombas y duelos.", en: "A giant board with the islands of the Grand Line. Everyone rolls and sails at the same time, and every space does something; at the end of each round everyone plays a short version of one of Ohara's games, and winning it earns gold. 15 gold reads a Poneglyph. There's a shop, stealing, bombs and duels." },
    goal: { es: "Se juega entre 2 y 8 personas del live, como 15 minutos. Gana quien junte más Poneglyphs.", en: "2 to 8 people from the live play, for about 15 minutes. Most Poneglyphs wins." },
    cover: "/juegos/ruta/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "Poneglyph" : "Poneglyphs"}`, en: `${n} ${n === 1 ? "Poneglyph" : "Poneglyphs"}` }),
    table: { min: 2, max: 8 },
  },
  memorama: {
    name: { es: "Los recuerdos de Pudding", en: "Pudding's Memories" },
    hint: { es: "El memorama de siempre con cartas de One Piece. En tu turno tocas dos cartas: si son par, te las llevas y sigues; si no, se tapan y le toca a otra persona. Pero ojo: cada tanto, Pudding cambia cartas de lugar a la vista de todos.", en: "The classic memory match with One Piece cards. On your turn, tap two cards: if they match, keep them and go again; if not, they flip back and it's someone else's turn. Watch out: every so often, Pudding swaps cards around in plain sight." },
    goal: { es: "Se juega entre 2 y 8 personas del live en la chocolatería de Pudding. Gana quien junte más parejas.", en: "2 to 8 people from the live play at Pudding's chocolate shop. Most pairs wins." },
    cover: "/juegos/memorama/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "pareja" : "parejas"}`, en: `${n} ${n === 1 ? "pair" : "pairs"}` }),
    table: { min: 2, max: 8 },
  },
  hielo: {
    name: { es: "El hielo de Aokiji", en: "Aokiji's Ice" },
    hint: { es: "El hielo que pisas se rompe y ya no regresa. Brinca de pedazo en pedazo: correr gasta más piso. Toca otra vez en el aire para lanzarte más lejos. Si te caes, sigues en el piso de abajo; del último caes al mar.", en: "The ice you step on breaks and won't come back. Jump from piece to piece: running uses up more floor. Tap again in the air to dive farther. If you fall, you keep going one floor down. Below the last floor is the sea." },
    goal: { es: "Se juega entre 2 y 8 personas del live sobre los pisos de hielo de Aokiji. Gana cada ronda la última persona que no se cae: 3 puntos, 2 la que sigue y 1 la tercera. Si te caes, regresas en la siguiente ronda.", en: "2 to 8 people from the live play on Aokiji's floors of ice. The last one standing wins each round: 3 points, then 2 for the next and 1 for the third. If you fall, you're back next round." },
    cover: "/juegos/hielo/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8 },
  },
  katakuri: {
    name: { es: "La subida de Katakuri", en: "Katakuri's Climb" },
    hint: { es: "Corre y brinca por la torre de pasteles hasta la mesa de la merienda, antes de que te alcance la masa que sube. Puedes agarrar a los demás y jalarlos para atrás. Si la masa te traga pierdes una vida y regresas a la bandera de la mitad, o a la salida. Solo ganan puntos los primeros en llegar.", en: "Run and jump up the cake tower to the snack table before the rising mochi catches you. You can grab others and yank them back. If the mochi gets you, you lose a life and go back to the halfway flag, or to the start. Only the first ones there score." },
    goal: { es: "Se juega entre 2 y 8 personas del live en la torre de dulces de Katakuri. En cada ronda, los primeros en llegar ganan 3, 2 y 1 puntos. Gana quien junte más; si hay empate, corren otra vez solo los empatados.", en: "2 to 8 people from the live race up Katakuri's tower of sweets. Each round, the first ones to the top get 3, 2 and 1 points. Most points wins; if it's a tie, only the tied ones race again." },
    cover: "/juegos/katakuri/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8, camera: { auto: { es: "Dos cámaras", en: "Two cameras" }, hint: { es: "A la vez, quien va adelante y lo más emocionante que hace alguien más.", en: "Whoever is in front and the most exciting thing someone else is doing, at once." }, una: { es: "Empieza con quien va adelante y se va sola a donde pasa algo bueno; luego regresa.", en: "Starts on whoever is in front, cuts to where the action is, then comes back." }, top: { es: "Toda la torre", en: "Whole tower" } } },
  },
  puertas: {
    name: { es: "Las puertas de Enies Lobby", en: "The Doors of Enies Lobby" },
    hint: { es: "Siete filas de puertas iguales: unas se rompen y otras son pared. Corre contra una para saber cuál es. Si te adelantas, les enseñas el camino a los demás. Puedes agarrar a alguien y lanzarlo contra una puerta para que la pruebe por ti. Solo ganan puntos los primeros en llegar.", en: "Seven rows of identical doors: some smash open, others are solid walls. Run into one to find out. Go first and you show everyone the way. You can grab someone and throw them at a door so they test it for you. Only the first ones there score." },
    goal: { es: "Se juega entre 2 y 8 personas del live en Enies Lobby. En cada ronda las puertas buenas son otras, y los primeros en llegar ganan 3, 2 y 1 puntos. Gana quien junte más; si hay empate, corren otra vez solo los empatados.", en: "2 to 8 people from the live race through Enies Lobby. The right doors change every round, and the first ones there get 3, 2 and 1 points. Most points wins; if it's a tie, only the tied ones race again." },
    cover: "/juegos/puertas/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8, camera: { auto: { es: "Quien va adelante", en: "Whoever is in front" }, hint: { es: "Sigue a quien va adelante en la carrera.", en: "Follows whoever is leading the race." }, top: { es: "Todo el grupo", en: "The whole group" } } },
  },
  nervioso: {
    name: { es: "El Nervioso de Hawkins", en: "Hawkins’s Nervous Slap" },
    hint: { es: "El juego de manotazos con cartas. Las cartas caen solas mientras se cuenta. Pégale a la pila si la carta es el número de la cuenta. El último en pegar se lleva todas, y quien se equivoca también. Con 3 personas o más, también se pega con dos iguales seguidas.", en: "The card-slapping game. Cards drop on their own while the count goes up. Slap the pile when the card matches the count. The last one to slap takes them all, and so does anyone who slaps by mistake. With 3 or more players, two in a row counts too." },
    goal: { es: "Juegan entre 2 y 8 personas del live. Gana la ronda quien se quede sin cartas. Con 2 personas son las reglas de siempre: del As al Rey.", en: "2 to 8 people from the live play. Run out of cards to win the round. With 2 players it’s the classic rules: Ace to King." },
    cover: "/juegos/nervioso/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8 },
  },
  poker: {
    name: { es: "Póker en el Gran Tesoro", en: "Poker at Gran Tesoro" },
    hint: { es: "Texas Hold’em en el casino de Gild Tesoro. Te dan 2 cartas que solo tú ves y en la mesa van saliendo 5. Cada quien en su turno: pasa, paga, sube o retírate. Gana la mejor mano de 5… o quien logre que los demás se retiren.", en: "Texas Hold’em in Gild Tesoro’s casino. You get 2 cards only you can see, and 5 come out on the table. On your turn: check, call, raise or fold. The best 5-card hand wins… or whoever gets everyone else to fold." },
    goal: { es: "Juegan entre 2 y 8 personas del live. A quien se queda sin nada, Tesoro lo vuelve estatua de oro. Gana quien tenga más al final.", en: "2 to 8 people from the live play. If you lose it all, Tesoro turns you into a golden statue. Whoever has the most at the end wins." },
    cover: "/juegos/poker/portada-chica.webp",
    score: (n) => ({ es: `terminó con ${n.toLocaleString("es-MX")}`, en: `finished with ${n.toLocaleString("en-US")}` }),
    table: { min: 2, max: 8 },
  },
  ocho: {
    name: { es: "El ocho loco de Law", en: "Law’s Crazy Eights" },
    hint: { es: "El juego de cartas de siempre, con las cartas de Law. En tu turno echa una del mismo color o del mismo número que la de arriba; si no tienes, tomas una. Con +2, +4, reversa y «¡Te salto!» friegas a los demás. Cuando te quede una carta grita «¡Última!» antes de que te cachen.", en: "The card game everyone knows, with Law’s own deck. On your turn, play a card with the same color or number as the top one; if you can’t, draw. Use +2, +4, reverse and skip to mess with everyone. Down to one card? Shout “Last one!” before someone catches you." },
    goal: { es: "Juegan entre 2 y 8 personas del live, por turnos. Gana quien se quede sin cartas; los demás quedan según cuántas les quedaron.", en: "2 to 8 people from the live take turns. First to run out of cards wins; the rest are ranked by how many they have left." },
    cover: "/juegos/ocho/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8 },
  },
  marineford: {
    name: { es: "La batalla de Marineford", en: "Battle of Marineford" },
    hint: { es: "Pelea de 2 a 4 en la plaza de Marineford. Escoge a uno de 8 peleadores: cada golpe sube el % del otro y, mientras más %, más lejos vuela. Desliza Ataque para el golpe fuerte y sácalo del escenario. ¿Te caíste? Regresa con Brinco y Especial para arriba.", en: "A 2 to 4 player brawl in Marineford's plaza. Pick one of 8 fighters: every hit raises your rival's %, and the higher it gets the farther they fly. Slide Attack for a smash and launch them off the stage. Falling? Get back with Jump and Special up." },
    goal: { es: "Cada quien tiene 3 vidas y pierde una cuando lo sacan del escenario. Gana el último que quede. Si se acaba el tiempo y van iguales, muerte súbita.", en: "Everyone has 3 lives and loses one when launched off the stage. Last one standing wins. If time runs out in a tie, it's sudden death." },
    cover: "/juegos/marineford/portada-chica.webp",
    score: (n) => ({ es: `sacó a ${n}`, en: `${n} ${n === 1 ? "KO" : "KOs"}` }),
    table: { min: 2, max: 4 },
  },
  wavers: {
    name: { es: "Carrera de wavers", en: "Waver Race" },
    hint: { es: "Carreras de wavers en Skypiea. Desliza a los lados para dar vuelta; si te quedas de ese lado derrapas y al soltar sale el turbo. En las rampas toca la pantalla: haces un truco y sale turbo. Toca para usar tus objetos. ¡El primero en la meta gana!", en: "Waver racing in Skypiea. Slide sideways to steer; hold it to drift and let go for a boost. Tap on ramps for a trick and a boost. Tap to use your items. First across the line wins!" },
    goal: { es: "Corren entre 2 y 8 personas del live en una de las tres pistas de Skypiea, con objetos y atajos. Gana quien llegue primero; en la copa, quien junte más puntos en las tres.", en: "2 to 8 people from the live race on one of Skypiea's three tracks, with items and shortcuts. First across the line wins; in the cup, most points over all three." },
    cover: "/juegos/wavers/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8, camera: { auto: { es: "Dos cámaras", en: "Two cameras" }, hint: { es: "A la vez, quien va ganando y la mejor pelea de atrás, con el mapa.", en: "Whoever is winning and the best fight behind them, at once, with the map." }, una: { es: "Empieza con el primer lugar y se va sola a la mejor pelea; luego regresa. En la recta final no se despega del primero.", en: "Starts on first place, cuts to the best fight, then comes back. On the final stretch it stays with the leader." } } },
  },
  impel: {
    name: { es: "La fuga de Impel Down", en: "Escape from Impel Down" },
    hint: { es: "Escoge una de tus 3 piezas y ponla en la torre: algo para pisar, o una trampa. Luego todos corren a la puerta de arriba, con una sola vida, antes de que los alcance el veneno de Magellan. Si llegan todos, nadie suma.", en: "Pick one of your 3 pieces and place it in the tower: something to stand on, or a trap. Then everyone races to the door at the top, with just one life, before Magellan's poison catches up. If everyone makes it, nobody scores." },
    goal: { es: "Se juega entre 2 y 8 personas del live en la torre de Impel Down. Llegar a la puerta vale 3 puntos; llegar primero, 1 más, y si nadie más llega, 2 más. Salir con la bolsa de Berries da otros 2, y cada persona que cae en tu trampa, 1. Gana quien junte más puntos.", en: "2 to 8 people from the live play in the tower of Impel Down. Reaching the door is worth 3 points; getting there first, 1 more, or 2 more if nobody else makes it. Escaping with the bag of Berries adds 2, and each person who falls for your trap, 1. Most points wins." },
    cover: "/juegos/impel/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8 },
  },
  dressrosa: {
    name: { es: "Escondidos en Dressrosa", en: "Hide & Seek in Dressrosa" },
    hint: { es: "Uno es Sugar y busca. Los demás apuntan a un objeto del pueblo, se vuelven ese y se esconden donde se vea normal. Cada rato silban y se oye más o menos por dónde andan. Si Sugar te toca, te vuelves su juguete y le ayudas a buscar.", en: "One player is Sugar, the seeker. Everyone else aims at an object in town, turns into it and hides where it looks natural. Every so often they whistle, so you can hear roughly where they are. If Sugar touches you, you become her toy and help her seek." },
    goal: { es: "Se juega entre 2 y 8 personas del live, con el teléfono acostado. A todos les toca buscar. Encontrar a alguien vale 2 puntos, seguir escondido cuando encuentran a otro 1, y que no te encuentren 3. Gana quien junte más puntos.", en: "2 to 8 people from the live play, phone held sideways. Everyone takes a turn seeking. Finding someone is worth 2 points, staying hidden when someone else is found 1, and never being found 3. Most points wins." },
    cover: "/juegos/dressrosa/portada-chica.webp",
    score: (n) => ({ es: n === 1 ? "1 punto" : `${n} puntos`, en: n === 1 ? "1 point" : `${n} points` }),
    table: { min: 2, max: 8, camera: { auto: { es: "Dos cámaras", en: "Two cameras" }, hint: { es: "A la vez, dos de los que buscan, con el mapa. Nunca enseña dónde están los demás.", en: "Two of the seekers at once, with the map. It never shows where the others are." }, una: { es: "Sigue a una Sugar y se va sola con quien anda más cerca de alguien. Nunca enseña dónde están los demás.", en: "Follows a Sugar and cuts to whoever is closest to someone. It never shows where the others are." }, secret: true } },
  },
  imu: {
    name: { es: "La luz de Imu", en: "Imu's Light" },
    hint: { es: "Uno es Imu contra todos los demás. Se apaga la luz: corre, escóndete y, si no hay lugar, saca a alguien de un empujón. Imu no ve nada: escoge a ciegas a cuáles escondites les cae su luz. ¿Te tocó? De fantasma asusta a los que quedan: si sacas a alguien y le cae la luz, regresas tú.", en: "One player is Imu against everyone else. The lights go out: run, hide, and if there's no room, shove someone out. Imu can't see a thing and picks blindly which hiding spots get hit. Got you? As a ghost, scare the ones left: if you push someone out and the light gets them, you come back." },
    goal: { es: "Se juega entre 3 y 9 personas del live, una contra todas. Cada ronda quedan menos escondites. Gana el último que quede en pie; si Imu acaba con todos, gana Imu.", en: "3 to 9 people from the live play, one against all. Every round leaves fewer hiding spots. The last one standing wins; if Imu gets everyone, Imu wins." },
    cover: "/juegos/imu/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "ronda" : "rondas"}`, en: `${n} ${n === 1 ? "round" : "rounds"}` }),
    table: { min: 3, max: 9, boss: "Imu" },
  },
  kizaru: {
    name: { es: "Kizaru dispara", en: "Kizaru Fires" },
    hint: { es: "Uno es Kizaru y dispara su luz desde lo alto de Sabaody. Los demás hacen una carrera hacia él, de refugio en refugio, porque en la sombra no les pega. En cada ronda solo cuentan los tres primeros que cruzan la línea: 3, 2 y 1 puntos. Si la luz te da, vuelves a empezar. Y no te quedes escondido: a media ronda sube el agua por atrás.", en: "One player is Kizaru, firing his light from high above Sabaody. Everyone else races toward him from cover to cover, because it can't hit them in the shade. Each round only the first three across the line count: 3, 2 and 1 points. If the light hits you, you start over. And don't stay hidden: halfway through, the water rises behind you." },
    goal: { es: "Se juega entre 2 y 9 personas del live. Gana quien junte más puntos; si hay empate, siguen solo esas personas hasta que una pase primero. Kizaru no compite: solo trata de que nadie pase. También puede haber dos Kizarus.", en: "2 to 9 people from the live play. Most points wins; if there's a tie, those players keep going until one makes it first. Kizaru doesn't compete: he just tries to stop everyone. There can also be two Kizarus." },
    cover: "/juegos/kizaru/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "punto" : "puntos"}`, en: `${n} ${n === 1 ? "point" : "points"}` }),
    table: { min: 2, max: 9, boss: "Kizaru" },
  },
  banaro: {
    name: { es: "Akainu en Marineford", en: "Akainu at Marineford" },
    hint: { es: "Uno es Akainu y avienta puños de magma cuesta abajo; los demás suben corriendo a rescatar a Ace. El puño chico va rápido, pero se brinca. El gigante no se brinca: hay que rodearlo, taparse con un muro o meterse a un cráter. Cuando se le acaba el magma se le enfría el brazo, y ahí es cuando se sube. Si te da, ruedas un tramo y sigues. En cada ronda solo cuentan los tres primeros en llegar: 3, 2 y 1 puntos.", en: "One player is Akainu, hurling magma fists downhill; everyone else runs up to rescue Ace. Small fists are fast, but you can jump them. You can't jump the giant ones: go around, hide behind a wall or drop into a crater. When he runs out of magma his arm goes cold, and that's when you climb. If you get hit you roll back a bit and keep going. Each round only the first three to the top count: 3, 2 and 1 points." },
    goal: { es: "Se juega entre 2 y 9 personas del live. Gana quien junte más puntos; si hay empate, siguen solo esas personas hasta que una llegue primero. Akainu no compite: solo trata de que nadie llegue con Ace.", en: "2 to 9 people from the live play. Most points wins; if there's a tie, those players keep going until one gets there first. Akainu doesn't compete: he just tries to keep everyone away from Ace." },
    cover: "/juegos/banaro/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "punto" : "puntos"}`, en: `${n} ${n === 1 ? "point" : "points"}` }),
    table: { min: 2, max: 9, boss: "Akainu" },
  },
  coliseo: {
    name: { es: "Duelo en el Coliseo", en: "Colosseum Duel" },
    hint: { es: "Piedra, papel o tijera en el Coliseo Corrida. Primero todos ven tu mano: ¡engaña! Luego se cubre de haki y todavía puedes cambiar en secreto.", en: "Rock, paper, scissors at the Corrida Colosseum. First everyone sees your hand: bluff! Then haki covers it and you can still switch in secret." },
    goal: { es: "Es un 1 contra 1. Gana quien se lleve las rondas primero.", en: "It's one on one. The first to win the rounds takes it." },
    cover: "/juegos/coliseo/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "ronda" : "rondas"}`, en: `${n} ${n === 1 ? "round" : "rounds"}` }),
    table: { min: 2, max: 2 },
  },
  espadas: {
    name: { es: "Duelo de espadas", en: "Sword Duel" },
    hint: { es: "Las dos quietas, en silencio, a la luz de la luna de Wano. Cuando todo se pone rojo, ¡toca! Quien toca primero corta; quien se adelanta, pierde la ronda.", en: "Both stand still, in silence, under the Wano moon. When everything turns red, tap! The first one cuts; tap too early and you lose the round." },
    goal: { es: "Es un 1 contra 1 de puros reflejos. Gana quien se lleve las rondas primero.", en: "It's one on one, pure reflexes. The first to win the rounds takes it." },
    cover: "/juegos/espadas/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "ronda" : "rondas"}`, en: `${n} ${n === 1 ? "round" : "rounds"}` }),
    table: { min: 2, max: 2 },
  },
  devuelvela: {
    name: { es: "¡Devuélvela!", en: "Send It Back!" },
    hint: { es: "Garp contra Luffy, a puñetazos con una bala de cañón. Pégale justo cuando el aro llegue a lo verde: cada golpe va más rápido. ¿Y si la mandas de globo para que el otro se adelante?", en: "Garp vs. Luffy, punching a cannonball back and forth. Hit it right when the ring reaches the green: every hit gets faster. Or send a slow lob and make them swing too early!" },
    goal: { es: "Es un 1 contra 1. Quien falla, truena. Gana quien llegue primero a los puntos.", en: "It's one on one. Miss and it blows up. The first to reach the points wins." },
    cover: "/juegos/devuelvela/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "punto" : "puntos"}`, en: `${n} ${n === 1 ? "point" : "points"}` }),
    table: { min: 2, max: 2 },
  },
  manotas: {
    name: { es: "Las manotas de Robin", en: "Robin's Giant Hands" },
    hint: { es: "Franky contra Rob Lucci en Enies Lobby. Brinca y cae en tu botón: sale una mano gigante y le pega al otro. Pero si la brinca… ¡te pega a ti!", en: "Franky vs. Rob Lucci at Enies Lobby. Jump and slam your button: a giant hand pops out and slaps your rival. But if they jump over it… it slaps you!" },
    goal: { es: "Es un 1 contra 1. Con 5 manotazos pierdes la ronda. Amaga, aguanta los nervios y brinca justo a tiempo.", en: "It's one on one. Take 5 slaps and you lose the round. Fake them out, keep your cool and jump right on time." },
    cover: "/juegos/manotas/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "ronda" : "rondas"}`, en: `${n} ${n === 1 ? "round" : "rounds"}` }),
    table: { min: 2, max: 2 },
  },
  boxeo: {
    name: { es: "Boxeo pirata", en: "Pirate Boxing" },
    hint: { es: "Luffy con afro contra Foxy, el asalto final del Davy Back. Cuando veas venir el golpe, ¡esquiva! Luego luego pega tú: ese golpe es mucho más fuerte.", en: "Afro Luffy vs. Foxy, the final bout of the Davy Back. When you see the punch coming, dodge! Then hit right back: that punch is much stronger." },
    goal: { es: "Es un 1 contra 1. Quien se quede sin vida pierde la ronda. Lee al otro y no toques a lo loco: te cansas.", en: "It's one on one. Run out of health and you lose the round. Read your rival and don't just mash: you'll get tired." },
    cover: "/juegos/boxeo/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "ronda" : "rondas"}`, en: `${n} ${n === 1 ? "round" : "rounds"}` }),
    table: { min: 2, max: 2 },
  },
  patadas: {
    name: { es: "Duelo de patadas", en: "Kick Duel" },
    hint: { es: "Sanji contra Mr. 2 en Alabasta. Brinca y, en el aire, patea: sales disparado en picada. Mantén ATRÁS para alejarte. Un solo golpe ya es un punto, así que fíjate bien cuándo.", en: "Sanji vs. Mr. 2 in Alabasta. Jump and, in the air, kick: you dive straight at your rival. Hold BACK to get away. One hit is already a point, so pick your moment." },
    goal: { es: "Es un 1 contra 1. Cada patada que conecta es un punto. Si se acaba el tiempo, se lo lleva quien esté más cerca de la raya de en medio.", en: "It's one on one. Every kick that lands is a point. If time runs out, it goes to whoever is closer to the center line." },
    cover: "/juegos/patadas/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "punto" : "puntos"}`, en: `${n} ${n === 1 ? "point" : "points"}` }),
    table: { min: 2, max: 2 },
  },
  sogeking: {
    name: { es: "Sogeking contra Van Augur", en: "Sogeking vs Van Augur" },
    hint: { es: "Un duelo de francotiradores, cada quien en su azotea. Mantén para apuntar con la mira y suelta para disparar. Un tiro en la cabeza gana la ronda. ¡Y tápate mientras recargas: los escondites se rompen!", en: "A sniper duel, each player on their own rooftop. Hold to look through the scope and release to shoot. One headshot wins the round. And take cover while you reload: cover breaks!" },
    goal: { es: "Es un 1 contra 1 de pura puntería, en primera persona. Gana quien llegue primero a 5 rondas (o a las que escojas).", en: "One on one, pure aim, in first person. First to 5 rounds wins (or however many you choose)." },
    cover: "/juegos/sogeking/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "ronda" : "rondas"}`, en: `${n} ${n === 1 ? "round" : "rounds"}` }),
    table: { min: 2, max: 2 },
  },
  corte: {
    name: { es: "El corte de Sanji", en: "Sanji's Perfect Cut" },
    hint: { es: "En el Baratie, entre dos llevan un cuchillo larguísimo: tú mueves una punta y tu pareja la otra. Pónganse de acuerdo y partan la carne justo a la mitad.", en: "On the Baratie, two people hold one very long knife: you move one end and your partner moves the other. Line it up together and cut the meat exactly in half." },
    goal: { es: "Son 2 contra 2 y 3 cortes. Cada corte se califica en el momento y lo gana la pareja que quedó más cerca de 50 y 50. El último vale doble.", en: "It's 2 vs. 2 over 3 cuts. Each cut is scored right away, and the pair closest to 50/50 wins it. The last one is worth double." },
    cover: "/juegos/corte/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "punto" : "puntos"}`, en: `${n} ${n === 1 ? "point" : "points"}` }),
    table: { min: 2, max: 4, teams: true },
  },
  futbol: {
    name: { es: "Futbol pirata", en: "Pirate Football" },
    hint: { es: "Luffy contra Buggy, en una cancha con paredes: el balón nunca sale. Tres botones de un toque: pase, tiro y burlar; y sin el balón, pídela, quítalo o pega un pique. Gana quien meta más goles.", en: "Luffy vs. Buggy on a walled pitch: the ball never goes out. Three one-tap buttons: pass, shoot and trick; without the ball, call for it, steal it or dash. Most goals wins." },
    goal: { es: "Van de 1 contra 1 hasta 4 contra 4, y Koby cuida las dos porterías. Si acaba empatado, el siguiente gol gana.", en: "From 1 vs. 1 up to 4 vs. 4, with Koby guarding both goals. If it ends in a tie, the next goal wins." },
    cover: "/juegos/futbol/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "gol" : "goles"}`, en: `${n} ${n === 1 ? "goal" : "goals"}` }),
    table: { min: 2, max: 8, teams: true },
  },
  jala: {
    name: { es: "La cuerda de Enies Lobby", en: "Enies Lobby Tug-of-War" },
    hint: { es: "Luffy contra el CP9, con el vacío en medio. ¡Pícale rápido al botón que brilla! Cada toque es un jalón. Cuando brille otro, cámbiale; a veces brillan dos, y a veces salen todos juntos en uno gigante.", en: "Luffy vs. CP9 with the abyss in between. Tap the glowing button as fast as you can! Every tap is a pull. When another one glows, switch; sometimes two glow, and sometimes they all merge into a giant one." },
    goal: { es: "Van de 1 contra 1 hasta 4 contra 4. Gana el equipo que tire al otro al vacío dos veces (o las que escojas). Al final se ve cuánto jaló cada quien.", en: "From 1 vs. 1 up to 4 vs. 4. The team that drags the other into the abyss twice wins (or however many you choose). At the end you see how much each person pulled." },
    cover: "/juegos/jala/portada-chica.webp",
    score: (n) => ({ es: `${n.toLocaleString("es-MX")} Doriki`, en: `${n.toLocaleString("en-US")} Doriki` }),
    table: { min: 2, max: 8, teams: true },
  },
  tren: {
    name: { es: "El expreso del tesoro", en: "Treasure Express" },
    hint: { es: "Cambia de vía y junta monedas: cada 10 son 1 berry. La vía dorada lleva a una carta de verdad.", en: "Switch tracks and grab coins: every 10 make 1 berry. The golden track leads to a real card." },
    goal: { es: "Gana quien junte más berries en ese live. Cada nivel va más rápido, sin final. Y si terminas la ruta dorada sin chocar, la carta es tuya.", en: "Whoever grabs the most berries in that live wins. Every level gets faster, with no end. And if you finish the golden track without crashing, the card is yours." },
    cover: "/juegos/tren/portada-chica.webp",
    score: (n) => ({ es: `${n.toLocaleString("es-MX")} ${n === 1 ? "berry" : "berries"}`, en: `${n.toLocaleString("en-US")} ${n === 1 ? "berry" : "berries"}` }),
  },
  cofres: {
    name: { es: "Los dos cofres", en: "Two Chests" },
    hint: { es: "Uno trae la llave. ¿Cuántos abres seguidos?", en: "One has the key. How many can you open in a row?" },
    goal: { es: "Gana quien abra más cofres en ese live.", en: "Whoever opens the most chests in that live wins." },
    cover: "/juegos/cofres/portada-chica.webp",
    score: (n) => ({ es: `${n} ${n === 1 ? "cofre" : "cofres"}`, en: `${n} ${n === 1 ? "chest" : "chests"}` }),
  },
};
export const GAME_KEYS = Object.keys(GAMES) as GameKey[];
export const isTableGame = (game: GameKey): game is TableGameKey => Boolean(GAMES[game].table);
/** Los de equipos («El corte de Sanji», 2 contra 2; «Futbol pirata» y «La cuerda de Enies Lobby», hasta 4 contra 4): ganan todos los del equipo, y si falta gente la computadora completa. Quién va con quién: lib/chests/teams.ts. */
export const isTeamGame = (game: GameKey) => Boolean(GAMES[game].table?.teams);
/** Uno contra todos («La luz de Imu» y «Kizaru dispara», dueño 2026-12-29): el dueño escoge quién es el jefe. Cómo se guarda: lib/chests/teams.ts. */
export const isBossGame = (game: GameKey) => Boolean(GAMES[game].table?.boss);
/** En una sala privada, «quién es el jefe»: una computadora. */
export const COMPU = "compu";
export const bossName = (game: GameKey) => GAMES[game].table?.boss ?? "";
export type Team = 0 | 1;
export const TEAMS = [
  { name: { es: "Equipo rojo", en: "Red team" }, color: "#e23b32" },
  { name: { es: "Equipo azul", en: "Blue team" }, color: "#2f7fe0" },
] as const;
/** Cómo se dice el lugar en el que quedó. */
export const placeText = (game: GameKey, place: number): Text => (isTeamGame(game) && place === 1 ? { es: "Equipo ganador", en: "Winning team" } : { es: `${place}.º lugar`, en: `Place ${place}` });
/** Lo que da Berries en un juego de mesa: cada lugar o, en los de parejas, cada equipo. */
export const berryLabels = (game: GameKey, size: number) => (isTeamGame(game) ? ["Cada quien del equipo ganador", "Cada quien del otro equipo"] : Array.from({ length: size }, (_, i) => `${i + 1}.º lugar`));
/** «1 vs 1», «2 vs 2», «1 vs 8»… `bosses` = cuántos van contra los demás. */
export const sizeLabel = (game: GameKey, size: number, bosses = 1) => (isBossGame(game) ? `${bosses} vs ${size - bosses}` : size === 2 ? "1 vs 1" : size % 2 === 0 && isTeamGame(game) ? `${size / 2} vs ${size / 2}` : String(size));
/** El botón que arma los equipos de otra forma: con más de 4 personas ya no son parejas. */
export const mixText = (game: GameKey): Text => ((GAMES[game].table?.max ?? 0) > 4 ? { es: "Cambiar equipos", en: "Change teams" } : { es: "Cambiar parejas", en: "Change teams" });
/** Para cuántas personas puede ser una mesa. */
export const sizesOf = (game: GameKey) => {
  const table = GAMES[game].table;
  return table ? Array.from({ length: table.max - table.min + 1 }, (_, i) => table.min + i) : [1];
};

/**
 * Berries por jugar, los de verdad (dueño 2026-12-26: «que en ningún juego puedas ganar infinitas», 50 el primer lugar). Todos con tope:
 *   de mesa → uno por lugar · tren → [máximo]: lo que juntó, hasta ahí · cofres → [por cada cofre, máximo]
 *   de equipos («El corte de Sanji», «Futbol pirata») → [cada quien del equipo ganador, cada quien del otro]: entre cuatro, lo mismo que en una mesa normal
 * El tope del tren sale de simular partidas: alguien normal junta 24–50; sin tope, uno muy bueno más de 200.
 */
export type GameBerries = Record<GameKey, number[]>;
export const MAX_BERRIES = 1000;
const BY_PLACE = [50, 25, 15, 10];
/** Los de más de 4 personas: del 5.º en adelante, por haber jugado. */
const BY_PLACE_8 = [...BY_PLACE, 5, 5, 5, 5];
const BY_PLACE_9 = [...BY_PLACE_8, 5];
const DEFAULT_BERRIES: GameBerries = { ruta: BY_PLACE_8, marineford: BY_PLACE, dice: BY_PLACE, domino: BY_PLACE, lluvia: BY_PLACE, haki: BY_PLACE, cuerda: BY_PLACE, carta: BY_PLACE, mantra: BY_PLACE, bombas: BY_PLACE, puente: BY_PLACE_8, kaido: BY_PLACE, caceria: BY_PLACE, saqueo: BY_PLACE, foto: BY_PLACE, hancock: BY_PLACE, nieve: BY_PLACE, mueca: BY_PLACE, colores: BY_PLACE, plaga: BY_PLACE_8, crocodile: BY_PLACE_8, estampida: BY_PLACE_8, libro: BY_PLACE_8, castillo: BY_PLACE, banquete: BY_PLACE_8, pajaros: BY_PLACE_8, bandera: BY_PLACE_8, buggy: BY_PLACE_8, jaula: BY_PLACE_8, sumo: BY_PLACE_8, pica: BY_PLACE_8, bigmom: BY_PLACE_8, memorama: BY_PLACE_8, hielo: BY_PLACE_8, impel: BY_PLACE_8, katakuri: BY_PLACE_8, puertas: BY_PLACE_8, nervioso: BY_PLACE_8, wavers: BY_PLACE_8, poker: BY_PLACE_8, ocho: BY_PLACE_8, dressrosa: BY_PLACE_8, imu: BY_PLACE_9, kizaru: BY_PLACE_9, banaro: BY_PLACE_9, coliseo: [50, 25], espadas: [50, 25], devuelvela: [50, 25], manotas: [50, 25], boxeo: [50, 25], patadas: [50, 25], sogeking: [50, 25], corte: [40, 10], futbol: [40, 10], jala: [40, 10], tren: [50], cofres: [10, 50] };
/** Lo guardado sin esta versión es de antes (30 el primer lugar; tren y cofres por partida): no cuenta. */
export const BERRIES_V = 2;
const readAmounts = (game: GameKey, raw: unknown) =>
  DEFAULT_BERRIES[game].map((base, i) => {
    const n = Array.isArray(raw) ? (raw as unknown[])[i] : undefined;
    return typeof n === "number" && Number.isFinite(n) ? Math.min(MAX_BERRIES, Math.max(0, Math.trunc(n))) : base;
  });
export function readBerries(raw: unknown): GameBerries {
  const all = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const saved = all.v === BERRIES_V ? all : {};
  const read = (game: GameKey) => readAmounts(game, saved[game]);
  return { ruta: read("ruta"), marineford: read("marineford"), dice: read("dice"), domino: read("domino"), lluvia: read("lluvia"), haki: read("haki"), cuerda: read("cuerda"), carta: read("carta"), mantra: read("mantra"), bombas: read("bombas"), puente: read("puente"), kaido: read("kaido"), caceria: read("caceria"), saqueo: read("saqueo"), foto: read("foto"), hancock: read("hancock"), nieve: read("nieve"), mueca: read("mueca"), colores: read("colores"), plaga: read("plaga"), crocodile: read("crocodile"), estampida: read("estampida"), libro: read("libro"), castillo: read("castillo"), banquete: read("banquete"), pajaros: read("pajaros"), bandera: read("bandera"), buggy: read("buggy"), jaula: read("jaula"), sumo: read("sumo"), pica: read("pica"), bigmom: read("bigmom"), memorama: read("memorama"), hielo: read("hielo"), impel: read("impel"), katakuri: read("katakuri"), puertas: read("puertas"), nervioso: read("nervioso"), wavers: read("wavers"), poker: read("poker"), ocho: read("ocho"), dressrosa: read("dressrosa"), imu: read("imu"), kizaru: read("kizaru"), banaro: read("banaro"), coliseo: read("coliseo"), espadas: read("espadas"), devuelvela: read("devuelvela"), manotas: read("manotas"), boxeo: read("boxeo"), patadas: read("patadas"), sogeking: read("sogeking"), corte: read("corte"), futbol: read("futbol"), jala: read("jala"), tren: read("tren"), cofres: read("cofres") };
}
/** Cuántos Berries da una partida que ya terminó. `list` = lo configurado para ese juego. */
export function berriesFor(game: GameKey, list: number[], { place, keys }: { place: number | null; keys: number }) {
  if (isTableGame(game)) return place ? (list[place - 1] ?? 0) : 0;
  return game === "tren" ? Math.min(keys, list[0] ?? 0) : Math.min(keys * (list[0] ?? 0), list[1] ?? 0);
}
/** Solo lo que gastó una ficha da Berries: ni desempates, ni links sin usuario, ni juegos rápidos regalados. */
export const FICHA_SOURCES = ["purchase", "extra"];
export const givesBerries = (source: string) => FICHA_SOURCES.includes(source);
/**
 * Dificultad: la MISMA forma en todos los juegos (dueño 2026-12-26: «que todos tengan una estructura similar… varios niveles»).
 * 1 Fácil · 2 Normal · 3 Difícil · 4 Extremo, y «Los dos cofres» además 0 = Clásico (2 cofres, 50/50). Cada partida guarda la suya
 * al empezar: cambiarla vale para las que empiezan después.
 */
export type GameLevel = 0 | 1 | 2 | 3 | 4;
export type GameLevels = Record<GameKey, GameLevel>;
type LevelInfo = { value: GameLevel; label: string; hint: string };
const LEVEL_NAMES = { es: ["Clásico", "Fácil", "Normal", "Difícil", "Extremo"], en: ["Classic", "Easy", "Normal", "Hard", "Extreme"] } as const;
export const levelName = (level: GameLevel, lang: keyof Text = "es") => LEVEL_NAMES[lang][level];
export const GAME_LEVELS: Record<GameKey, LevelInfo[]> = {
  tren: [
    { value: 1, label: "Fácil", hint: "Sube de nivel despacio y salen faroles seguido. Cualquiera aguanta un buen rato." },
    { value: 2, label: "Normal", hint: "Cada nivel se nota: más rápido y más peligros." },
    { value: 3, label: "Difícil", hint: "Muy rápido desde los 3 minutos, casi siempre 2 vías bloqueadas y pocos faroles." },
    { value: 4, label: "Extremo", hint: "Sube de nivel cada pocos segundos y casi sin faroles. Durar 3 minutos ya es mucho." },
  ],
  dice: [
    { value: 1, label: "Fácil", hint: "El mismo patrón, que crece un paso cada ronda. El pizarrón se queda un buen rato." },
    { value: 2, label: "Normal", hint: "Como el original: el mismo patrón crece de 2 en 2 (4, 6, 8…) y cada vez más rápido." },
    { value: 3, label: "Difícil", hint: "Cada ronda es un patrón nuevo, cada vez más largo, y el pizarrón se borra más pronto." },
    { value: 4, label: "Extremo", hint: "Patrones nuevos y largos desde el principio, y casi no da tiempo de ver el pizarrón." },
  ],
  domino: [
    { value: 1, label: "Fácil", hint: "Puro tocar, como el original: 10 segundos y gana la fila más larga." },
    { value: 2, label: "Normal", hint: "Garp voltea 1 vez («¡ALTO!»): quien toque mientras mira pierde 3 carteles." },
    { value: 3, label: "Difícil", hint: "Garp voltea 2 veces y cada toque de más tira 5 carteles." },
    { value: 4, label: "Extremo", hint: "Garp voltea 4 veces, hay menos tiempo para parar y cada toque de más tira 8." },
  ],
  lluvia: [
    { value: 1, label: "Fácil", hint: "70 tesoros. Empieza tranquilo y termina a 3 por segundo, con algunas bombas." },
    { value: 2, label: "Normal", hint: "90 tesoros. Hasta 4 por segundo, con bombas pegadas a los tesoros." },
    { value: 3, label: "Difícil", hint: "120 tesoros, más que el «muy difícil» del original: 6 por segundo y bombas hasta en los descansos." },
    { value: 4, label: "Extremo", hint: "150 tesoros y más de 100 bombas, sin respiro y hasta 7 por segundo. Se puede hacer perfecto, pero es dificilísimo." },
  ],
  haki: [
    { value: 1, label: "Fácil", hint: "Las balas tardan en caer y hay respiro entre una y otra. Casi nunca caen dos seguidas." },
    { value: 2, label: "Normal", hint: "Como el original: cada vez más seguido y más rápido, y a veces dos casi juntas." },
    { value: 3, label: "Difícil", hint: "Rápidas desde el principio y seguido dos o tres balas casi juntas." },
    { value: 4, label: "Extremo", hint: "Casi sin respiro: balas muy rápidas, dobles y triples todo el tiempo." },
  ],
  cuerda: [
    { value: 1, label: "Fácil", hint: "La cuerda va despacio y casi pareja. Se tarda en apretar: cualquiera salta un buen rato." },
    { value: 2, label: "Normal", hint: "Como el original: 5 vueltas lentas y luego cada vuelta dura distinto, cada vez más rápido." },
    { value: 3, label: "Difícil", hint: "Rápida desde el principio y con trucos: se frena arriba y cae de golpe, o llega frenada." },
    { value: 4, label: "Extremo", hint: "Dos vueltas para calentar y se vuelve loca: trucos todo el tiempo y casi dos vueltas por segundo." },
  ],
  carta: [
    { value: 1, label: "Fácil", hint: "Isla chica. 12 paladas llenan la barra y una bomba te quita 20 %. Robin da la primera pista a los 30 segundos." },
    { value: 2, label: "Normal", hint: "Isla grande. 15 paladas llenan la barra y una bomba te quita 22 %. Robin da la primera pista a los 40 segundos." },
    { value: 3, label: "Difícil", hint: "Más isla, 18 paladas y una bomba te quita 24 % de la barra. Las banderas se borran a los 8 segundos: hay que acordarse." },
    { value: 4, label: "Extremo", hint: "La isla más grande, 20 paladas y una bomba te quita 26 % de la barra. Las banderas duran 3 segundos y medio y Robin tarda casi un minuto en ayudar." },
  ],
  mantra: [
    { value: 1, label: "Fácil", hint: "12 segundos por carta y solo personajes muy conocidos. Los otros nombres no se le parecen." },
    { value: 2, label: "Normal", hint: "10 segundos. Personajes conocidos y uno de los otros nombres es de su misma tripulación. Ya salen los relámpagos." },
    { value: 3, label: "Difícil", hint: "8 segundos y medio, empieza más tapada y casi todos los nombres son de su tripulación." },
    { value: 4, label: "Extremo", hint: "7 segundos, nunca se ve completa, salen hasta los menos conocidos y los 4 nombres son de la misma tripulación." },
  ],
  bombas: [
    { value: 1, label: "Fácil", hint: "Menos barriles, más poderes y la mecha dura 3 segundos. Sin fantasmas." },
    { value: 2, label: "Normal", hint: "El clásico: mecha de 2 segundos y medio, y de vez en cuando sale un fantasma con algo malo." },
    { value: 3, label: "Difícil", hint: "Corren más rápido, la mecha es más corta y el fuego empieza más largo. Más fantasmas." },
    { value: 4, label: "Extremo", hint: "Empiezan con 2 bombas, la mecha dura segundo y medio y las piedras caen antes y más rápido." },
  ],
  puente: [
    { value: 1, label: "Fácil", hint: "8 pasos. Cada cristal aguanta 3 segundos desde que lo pisa el primero y el que se rompe tarda 4 en volver: da tiempo de fijarse. Al caer, segundo y medio de mareo." },
    { value: 2, label: "Normal", hint: "10 pasos. Cada cristal aguanta poco más de 2 segundos desde que lo pisa el primero y el que se rompe vuelve a los 2. Al caer, 2 segundos de mareo." },
    { value: 3, label: "Difícil", hint: "12 pasos. Hay menos de 2 segundos para decidir y el cristal roto vuelve luego luego, igualito a los demás. Al caer, 2 segundos y medio de mareo." },
    { value: 4, label: "Extremo", hint: "14 pasos. Hay poco más de 1 segundo para decidir y el cristal roto vuelve casi al instante. Al caer, 3 segundos de mareo." },
  ],
  kaido: [
    { value: 1, label: "Fácil", hint: "Duerme profundo: ratos largos para caminar, avisa como 1 segundo antes de abrir el ojo y nunca engaña." },
    { value: 2, label: "Normal", hint: "Avisa con menos de 1 segundo y a veces es falsa alarma: solo se queja y sigue dormido." },
    { value: 3, label: "Difícil", hint: "Avisa medio segundo antes, engaña seguido y a veces abre el ojo dos veces casi juntas." },
    { value: 4, label: "Extremo", hint: "Duerme ratitos y avisa con menos de medio segundo: hay que soltar en cuanto se le truena la burbuja." },
  ],
  caceria: [
    { value: 1, label: "Fácil", hint: "Vuelan lento, es fácil darles y casi no hay bombas." },
    { value: 2, label: "Normal", hint: "Vuelan más rápido en cada oleada y salen más bombas." },
    { value: 3, label: "Difícil", hint: "Rápidos y en zigzag. Salen los fantasmas de Perona: quien le da a uno se queda triste sin disparar." },
    { value: 4, label: "Extremo", hint: "Muchos a la vez y rapidísimos. Casi todos los dorados traen una bomba pegada." },
  ],
  saqueo: [
    { value: 1, label: "Fácil", hint: "Isla chica y robar tarda más: da tiempo de regresar a defender tu barco." },
    { value: 2, label: "Normal", hint: "Robar toma menos de un segundo. Hay que cuidar tu barco." },
    { value: 3, label: "Difícil", hint: "Isla más grande y Foxy dispara su rayo lento a donde estás parado (avisa con un círculo)." },
    { value: 4, label: "Extremo", hint: "Robar es rapidísimo, hay rayos de Foxy y cruzan animales que te tumban." },
  ],
  foto: [
    { value: 1, label: "Fácil", hint: "Avisa «¡Fuego!» más de un segundo antes y da tiempo de sobra para llegar al centro." },
    { value: 2, label: "Normal", hint: "Una foto cada 4 a 7 segundos y avisa como un segundo antes." },
    { value: 3, label: "Difícil", hint: "Dispara más pronto y casi sin avisar. La plaza es más grande." },
    { value: 4, label: "Extremo", hint: "Como Difícil, y la mitad de las veces se cambia de lugar justo cuando ya habías llegado." },
  ],
  hancock: [
    { value: 1, label: "Fácil", hint: "3.6 segundos para engañar a la vista y 1.5 tapados. Con calma." },
    { value: 2, label: "Normal", hint: "2.6 segundos a la vista y 1.1 tapados." },
    { value: 3, label: "Difícil", hint: "Miradas cortas: 1.9 segundos a la vista y menos de 1 tapado." },
    { value: 4, label: "Extremo", hint: "Miradas cortísimas, y cada una más rápida que la anterior." },
  ],
  mueca: [
    { value: 1, label: "Fácil", hint: "30 segundos por cara, pocas partes jaladas (3 o 4) y unos puntos marcan cuáles son." },
    { value: 2, label: "Normal", hint: "30 segundos por cara. Empieza con 4 partes jaladas y termina con 6." },
    { value: 3, label: "Difícil", hint: "25 segundos por cara, y la última trae 8 partes jaladas." },
    { value: 4, label: "Extremo", hint: "20 segundos por cara, y la última viene jalada por todos lados." },
  ],
  nieve: [
    { value: 1, label: "Fácil", hint: "Bolas lentas: da tiempo de verlas venir y quitarse. Los soldados casi no avientan." },
    { value: 2, label: "Normal", hint: "Bolas a buen paso y soldados que avientan cada 2 segundos." },
    { value: 3, label: "Difícil", hint: "Bolas más rápidas, soldados con mejor puntería y hay que apuntar mejor." },
    { value: 4, label: "Extremo", hint: "Bolas rapidísimas y ventisca: el viento se las lleva de lado (la flecha dice hacia dónde)." },
  ],
  colores: [
    { value: 1, label: "Fácil", hint: "Isla chica y solo caen botes de arcoíris, que ayudan a quien los agarra." },
    { value: 2, label: "Normal", hint: "También caen botes de risa y de tristeza para fregar a los demás." },
    { value: 3, label: "Difícil", hint: "Además cruzan dinosaurios que te tumban y se llevan la pintura (avisan con su raya)." },
    { value: 4, label: "Extremo", hint: "Dinosaurios en pareja y rocas del volcán que queman lo pintado (avisan con un círculo)." },
  ],
  plaga: [
    { value: 1, label: "Fácil", hint: "Los sanos corren más que los infectados y los calderos se llenan rápido." },
    { value: 2, label: "Normal", hint: "Todos corren igual. Hay un caldero de sobra por si cuidan uno." },
    { value: 3, label: "Difícil", hint: "Los infectados corren más y los calderos tardan más en llenarse." },
    { value: 4, label: "Extremo", hint: "Los infectados corren todavía más y solo hay 3 calderos: hay que llenar todos." },
  ],
  crocodile: [
    { value: 1, label: "Fácil", hint: "Hay tiempo de sobra para llegar y la piedra tarda en hacerse chica." },
    { value: 2, label: "Normal", hint: "Cada color da menos tiempo, y desde el quinto la arena se come la orilla de la piedra." },
    { value: 3, label: "Difícil", hint: "Más rápido, y las piedras que se hunden regresan con otro color." },
    { value: 4, label: "Extremo", hint: "Todavía más rápido y a veces la arena tapa los colores: hay que acordarse de dónde estaban." },
  ],
  estampida: [
    { value: 1, label: "Fácil", hint: "Corren más lento, vienen menos y dejan huecos grandes." },
    { value: 2, label: "Normal", hint: "Empiezan con huecos y cada vez vienen más juntos. También salen gigantes." },
    { value: 3, label: "Difícil", hint: "Corren más, vienen más juntos y los huecos son más chicos." },
    { value: 4, label: "Extremo", hint: "Corren todavía más, casi no hay huecos y salen muchos gigantes." },
  ],
  libro: [
    { value: 1, label: "Fácil", hint: "Las páginas caen despacio y casi todas traen 3 o 2 hoyos." },
    { value: 2, label: "Normal", hint: "Como el juego original: 3 hoyos, luego 2 y al final uno solo, cada vez más rápido." },
    { value: 3, label: "Difícil", hint: "Caen más rápido y los hoyos se acaban antes." },
    { value: 4, label: "Extremo", hint: "Desde la octava página solo hay un hoyo, y cae rapidísimo." },
  ],
  castillo: [
    { value: 1, label: "Fácil", hint: "Se construye más rápido y la patada a un castillo se ve venir: da tiempo de defenderlo." },
    { value: 2, label: "Normal", hint: "La patada tarda menos: hay que estar atento a quien se acerca al tuyo." },
    { value: 3, label: "Difícil", hint: "Playa más grande, cuesta más construir y caen rayos de Enel donde estás parado (avisan con un círculo)." },
    { value: 4, label: "Extremo", hint: "Rayos de dos en dos, la patada casi no avisa y construir cuesta todavía más." },
  ],
  banquete: [
    { value: 1, label: "Fácil", hint: "Los brazos van despacio: da tiempo de sobra para ver venir la mano y pincharla." },
    { value: 2, label: "Normal", hint: "Los brazos van más rápido: hay que estar atento a quien estira la mano." },
    { value: 3, label: "Difícil", hint: "Todavía más rápidos, y Sanji voltea de vez en cuando: a quien cacha robando lo patea (avisa antes)." },
    { value: 4, label: "Extremo", hint: "Las manos casi no se ven venir y Sanji voltea más seguido; a veces solo amaga." },
  ],
  pajaros: [
    { value: 1, label: "Fácil", hint: "Hay más pájaros, corren despacio y descansan mucho: se dejan agarrar." },
    { value: 2, label: "Normal", hint: "Los pájaros te ven venir y corren más: hay que cerrarles el paso." },
    { value: 3, label: "Difícil", hint: "Hay menos pájaros, se asustan de más lejos y casi no descansan. Conviene quitárselos a alguien." },
    { value: 4, label: "Extremo", hint: "Muy pocos pájaros y corren casi igual que tú: casi todo es quitar y robar." },
  ],
  bandera: [
    { value: 1, label: "Fácil", hint: "Plaza grande y quien trae la bandera corre casi igual que los demás: da tiempo de escaparse." },
    { value: 2, label: "Normal", hint: "Quien trae la bandera corre un poco más lento: tarde o temprano lo alcanzan." },
    { value: 3, label: "Difícil", hint: "Barbablanca hace temblar todo y se hunden pedazos de hielo de la orilla (antes se ponen rojos). La piedra del centro siempre aguanta." },
    { value: 4, label: "Extremo", hint: "Plaza más chica, tiembla más seguido, se hunden de tres en tres y la bandera pesa más." },
  ],
  buggy: [
    { value: 1, label: "Fácil", hint: "La mano avisa más antes de salir y vuela más lento. Las luces se apagan a los 30 segundos." },
    { value: 2, label: "Normal", hint: "La mano sale en un cuarto de segundo. Las luces se apagan a los 25 segundos." },
    { value: 3, label: "Difícil", hint: "Pista más chica, la mano vuela más rápido y llega más lejos. Las luces se apagan a los 21 segundos." },
    { value: 4, label: "Extremo", hint: "Casi no se ve venir, la pista es la más chica y las luces se apagan a los 17 segundos." },
  ],
  jaula: [
    { value: 1, label: "Fácil", hint: "Caminan despacio y los huecos de los hilos son grandes. La jaula empieza a cerrarse a los 17 segundos." },
    { value: 2, label: "Normal", hint: "Da tiempo de pensar por dónde cerrarle el paso a alguien. La jaula se cierra desde los 13 segundos." },
    { value: 3, label: "Difícil", hint: "Más rápido y con huecos chicos. La jaula se cierra desde los 10 segundos." },
    { value: 4, label: "Extremo", hint: "Rapidísimo, por los huecos apenas se cabe y la jaula se cierra desde los 7 segundos y medio." },
  ],
  sumo: [
    { value: 1, label: "Fácil", hint: "8 segundos y medio para apuntar y el ring se encoge poco." },
    { value: 2, label: "Normal", hint: "6 segundos y medio para apuntar: alcanza para pensar qué van a hacer los demás." },
    { value: 3, label: "Difícil", hint: "5 segundos para apuntar y se cae un pedazo más grande cada vez." },
    { value: 4, label: "Extremo", hint: "3 segundos y medio para apuntar y el ring se acaba rapidísimo." },
  ],
  pica: [
    { value: 1, label: "Fácil", hint: "Muros lentos, se asoman con tiempo y casi siempre hay dos huecos." },
    { value: 2, label: "Normal", hint: "Se asoman 1 segundo antes; como a los 30 segundos ya van rápido y de dos lados." },
    { value: 3, label: "Difícil", hint: "Más rápidos y más seguidos: hay que ir pensando en el siguiente." },
    { value: 4, label: "Extremo", hint: "Casi siempre hay dos muros en la plaza y un solo hueco." },
  ],
  bigmom: [
    { value: 1, label: "Fácil", hint: "9 segundos para escoger y siempre hay un solo postre malo." },
    { value: 2, label: "Normal", hint: "7 segundos para escoger. Con 6 personas o más hay dos postres malos." },
    { value: 3, label: "Difícil", hint: "5 segundos para escoger. Desde 4 personas hay dos postres malos." },
    { value: 4, label: "Extremo", hint: "3 segundos y medio para escoger. Dos postres malos desde 3 personas y tres desde 6." },
  ],
  ruta: [
    { value: 1, label: "Fácil", hint: "15 segundos para tirar el dado y los juegos de cada ronda van en Fácil." },
    { value: 2, label: "Normal", hint: "11 segundos para tirar y los juegos van en Normal." },
    { value: 3, label: "Difícil", hint: "8 segundos para tirar y los juegos van en Difícil." },
    { value: 4, label: "Extremo", hint: "5 segundos y medio para tirar y los juegos van en Extremo." },
  ],
  memorama: [
    { value: 1, label: "Fácil", hint: "12 segundos para escoger cada carta y Pudding no cambia nada." },
    { value: 2, label: "Normal", hint: "10 segundos. Cada 4 turnos sin par, Pudding cambia dos cartas de lugar." },
    { value: 3, label: "Difícil", hint: "8 segundos. La pareja es el mismo personaje con otro dibujo, y Pudding cambia cuatro cartas cada 3 turnos sin par." },
    { value: 4, label: "Extremo", hint: "6 segundos. También con otro dibujo, y Pudding revuelve tres cartas cada 2 turnos sin par." },
  ],
  hielo: [
    { value: 1, label: "Fácil", hint: "El hielo aguanta casi un segundo: da tiempo de pensar. Con 3 pisos, el sol sale a los 45 segundos." },
    { value: 2, label: "Normal", hint: "El hielo aguanta poco más de medio segundo. Con 3 pisos, el sol sale a los 40 segundos y derrite la orilla." },
    { value: 3, label: "Difícil", hint: "Se rompe más rápido, el sol sale antes y uno de cada 10 hielos ya no está desde el principio." },
    { value: 4, label: "Extremo", hint: "Aguanta medio segundo y casi uno de cada 5 hielos ya no está. Con 3 pisos, el sol sale a los 30 segundos." },
  ],
  katakuri: [
    { value: 1, label: "Fácil", hint: "Las trampas van lentas, hay menos y la masa tarda más de 2 minutos y medio en subir." },
    { value: 2, label: "Normal", hint: "Como la pista original: un golpe te cuesta un piso. La masa sube en unos 2 minutos." },
    { value: 3, label: "Difícil", hint: "Más martillos, el cañón dispara más seguido y la masa sube en 110 segundos." },
    { value: 4, label: "Extremo", hint: "Las trampas casi no descansan y la masa llega hasta arriba en 96 segundos: con dos caídas ya no llegas." },
  ],
  marineford: [
    { value: 1, label: "Fácil", hint: "Los golpes avientan menos: hay que pegarse más para salir volando." },
    { value: 2, label: "Normal", hint: "Como en los juegos de pelea de siempre: se sale volando entre 100 y 150 %." },
    { value: 3, label: "Difícil", hint: "Duele más y se sale antes. Las computadoras juegan muy bien." },
    { value: 4, label: "Extremo", hint: "Cualquier golpe fuerte te puede sacar: las vidas duran poquito." },
  ],
  puertas: [
    { value: 1, label: "Fácil", hint: "Se rompen casi todas las de la primera fila y 2 o 3 en las demás. Sin Blueno y sin garrotes." },
    { value: 2, label: "Normal", hint: "Como la pista original: cada fila trae menos puertas buenas. Blueno está atrás de una y los gigantes pegan cada 3 segundos y medio." },
    { value: 3, label: "Difícil", hint: "De la quinta fila en adelante solo una se rompe. Blueno está atrás de dos y los garrotes pegan más seguido." },
    { value: 4, label: "Extremo", hint: "Desde la tercera fila solo una puerta se rompe, Blueno está atrás de tres y los gigantes casi no descansan." },
  ],
  nervioso: [
    { value: 1, label: "Fácil", hint: "Las cartas caen despacio: da tiempo de ver la cuenta y la carta." },
    { value: 2, label: "Normal", hint: "Ritmo parejo que se va apurando mientras más larga es la cuenta." },
    { value: 3, label: "Difícil", hint: "Caen rápido: casi no da tiempo de pensar y es más fácil equivocarse." },
    { value: 4, label: "Extremo", hint: "Rapidísimo y a ratos se esconde el número de la cuenta: hay que llevarla de memoria." },
  ],
  poker: [
    { value: 1, label: "Fácil", hint: "30 segundos para decidir y las ciegas suben cada 5 minutos. Para quien apenas está aprendiendo." },
    { value: 2, label: "Normal", hint: "20 segundos para decidir y las ciegas suben cada 4 minutos." },
    { value: 3, label: "Difícil", hint: "14 segundos para decidir y las ciegas suben cada 3 minutos." },
    { value: 4, label: "Extremo", hint: "9 segundos para decidir y las ciegas suben cada 2 minutos: la partida se calienta rápido." },
  ],
  ocho: [
    { value: 1, label: "Fácil", hint: "20 segundos para escoger tu carta. Para quien nunca lo ha jugado." },
    { value: 2, label: "Normal", hint: "13 segundos por turno: da tiempo de pensar sin que se haga largo." },
    { value: 3, label: "Difícil", hint: "9 segundos por turno: hay que traer la jugada lista." },
    { value: 4, label: "Extremo", hint: "6 segundos por turno: si te distraes, tomas carta y pierdes tu turno." },
  ],
  wavers: [
    { value: 1, label: "Fácil", hint: "Van despacio y las computadoras casi no estorban. Para quien nunca ha jugado carreras." },
    { value: 2, label: "Normal", hint: "Buena velocidad. Una carrera de 2 vueltas dura como 1 minuto y 45 segundos." },
    { value: 3, label: "Difícil", hint: "Más rápido: hay que derrapar en casi todas las curvas." },
    { value: 4, label: "Extremo", hint: "Rapidísimo, y las computadoras manejan casi perfecto." },
  ],
  impel: [
    { value: 1, label: "Fácil", hint: "La sorpresa casi siempre ayuda, las trampas van lentas y hay 28 segundos para llegar." },
    { value: 2, label: "Normal", hint: "La sorpresa a veces es otra trampa. 22 segundos para llegar." },
    { value: 3, label: "Difícil", hint: "Más de la mitad de las sorpresas son trampas, van más rápido y hay 18 segundos." },
    { value: 4, label: "Extremo", hint: "Casi todas las sorpresas son trampas, van rapidísimo y el veneno sube en 15 segundos." },
  ],
  dressrosa: [
    { value: 1, label: "Fácil", hint: "26 segundos para esconderse. Silban cada 10 y el corazón late desde más lejos: es más fácil encontrarlos." },
    { value: 2, label: "Normal", hint: "22 segundos para esconderse. Silban cada 14." },
    { value: 3, label: "Difícil", hint: "20 segundos para esconderse. Silban cada 20." },
    { value: 4, label: "Extremo", hint: "18 segundos para esconderse. Casi no silban (cada 28, menos al final), el corazón late hasta que están muy cerca y equivocarse te detiene más." },
  ],
  imu: [
    { value: 1, label: "Fácil", hint: "10 segundos para esconderse, y la luz le cae a menos escondites. Las partidas duran más." },
    { value: 2, label: "Normal", hint: "8 segundos y medio para esconderse. Imu gana 4 de cada 10 partidas." },
    { value: 3, label: "Difícil", hint: "7 segundos y medio para esconderse, y la luz le cae a más escondites por ronda." },
    { value: 4, label: "Extremo", hint: "6 segundos y medio, y al último en pie solo le quedan 2 escondites: 50 y 50. Aquí manda Imu." },
  ],
  kizaru: [
    { value: 1, label: "Fácil", hint: "Muchísimos refugios y dispara lento: da tiempo de avanzar." },
    { value: 2, label: "Normal", hint: "Un poco menos refugios y dispara más rápido." },
    { value: 3, label: "Difícil", hint: "Pocos refugios y dispara rápido: hay que escoger bien cuándo correr." },
    { value: 4, label: "Extremo", hint: "Poquísimos refugios y dispara rapidísimo. Aquí cuesta mucho pasar." },
  ],
  banaro: [
    { value: 1, label: "Fácil", hint: "Los puños bajan despacio, hay muchos cráteres y a Akainu le tarda en volver a prender el brazo." },
    { value: 2, label: "Normal", hint: "Bajan más rápido y hay menos cráteres donde meterse." },
    { value: 3, label: "Difícil", hint: "Bajan rápido, hay menos muros y el brazo se le prende más pronto: hay que leer bien por dónde vienen." },
    { value: 4, label: "Extremo", hint: "Rapidísimos, casi sin dónde taparse y el brazo se le prende enseguida. Aquí cuesta mucho subir." },
  ],
  coliseo: [
    { value: 1, label: "Fácil", hint: "7 segundos para elegir a la vista y 4 tapados. Con calma." },
    { value: 2, label: "Normal", hint: "5 segundos para elegir a la vista y 3 tapados." },
    { value: 3, label: "Difícil", hint: "4 segundos a la vista y 2 y medio tapados." },
    { value: 4, label: "Extremo", hint: "2 segundos y medio a la vista y casi 2 tapados: puro instinto." },
  ],
  espadas: [
    { value: 1, label: "Fácil", hint: "La señal llega en menos de 6 segundos y nada te engaña." },
    { value: 2, label: "Normal", hint: "Puede tardar hasta 7 segundos y medio, y a veces algo te quiere engañar: cuervos, un farol o un rayo." },
    { value: 3, label: "Difícil", hint: "Hasta 9 segundos y medio de espera, con 1 o 2 engaños. También Shanks alza su copa." },
    { value: 4, label: "Extremo", hint: "Hasta 11 segundos y medio, con 2 a 4 engaños. Uno es la señal, pero en azul: puros nervios." },
  ],
  devuelvela: [
    { value: 1, label: "Fácil", hint: "La bala va tranquila y lo verde es grande. Se acelera poco a poco." },
    { value: 2, label: "Normal", hint: "Empieza cómoda y como al golpe 10 ya va al doble de rápido." },
    { value: 3, label: "Difícil", hint: "Rápida desde el principio, y hay que pegarle mucho más justo." },
    { value: 4, label: "Extremo", hint: "Rapidísima y con lo verde chiquito: un parpadeo y ya tronó." },
  ],
  manotas: [
    { value: 1, label: "Fácil", hint: "La mano tarda en llegar: alcanzas a verla y a brincar." },
    { value: 2, label: "Normal", hint: "Hay que estar bien atento al otro, y cuidarse de sus engaños." },
    { value: 3, label: "Difícil", hint: "La mano sale mucho más rápido: casi hay que adivinarle." },
    { value: 4, label: "Extremo", hint: "Puros nervios: si parpadeas, ya te pegó." },
  ],
  boxeo: [
    { value: 1, label: "Fácil", hint: "Los golpes avisan con tiempo: alcanzas a verlos venir y a esquivar." },
    { value: 2, label: "Normal", hint: "Hay que estar atento: el gancho se ve venir, los otros ya no tanto." },
    { value: 3, label: "Difícil", hint: "Los golpes salen rápido y hay que esquivar mucho más justo." },
    { value: 4, label: "Extremo", hint: "Puros reflejos: casi no avisan." },
  ],
  patadas: [
    { value: 1, label: "Fácil", hint: "Brincan y caen despacio: da tiempo de ver venir la patada." },
    { value: 2, label: "Normal", hint: "Hay que medir la distancia y esperar a que el otro falle." },
    { value: 3, label: "Difícil", hint: "Todo va más rápido: si dudas, ya te dieron." },
    { value: 4, label: "Extremo", hint: "Rapidísimo. Las rondas duran un suspiro." },
  ],
  sogeking: [
    { value: 1, label: "Fácil", hint: "La mira se queda quieta y ayuda a no pasarte. Perdona un poquito y recargas rápido." },
    { value: 2, label: "Normal", hint: "Hay que atinarle justo: no perdona nada. La mira respira un poquito y ves el destello de quien te está apuntando." },
    { value: 3, label: "Difícil", hint: "La mira se mueve más, casi no ayuda y recargar tarda." },
    { value: 4, label: "Extremo", hint: "Sin ayudas ni destello: no sabes si ya te están apuntando. Si fallas, tardas mucho en recargar." },
  ],
  corte: [
    { value: 1, label: "Fácil", hint: "Carnes sencillas: casi parejas de los dos lados." },
    { value: 2, label: "Normal", hint: "Unas tienen hueso, cola o un lado más gordo: la mitad ya no está en el centro." },
    { value: 3, label: "Difícil", hint: "Formas raras: bota, media luna, corazón… hay que cortar chueco." },
    { value: 4, label: "Extremo", hint: "Formas raras, más chicas, y el plato va girando mientras se acomodan." },
  ],
  futbol: [
    { value: 1, label: "Fácil", hint: "Corren despacio, las porterías son grandes y Koby se distrae: caen muchos goles." },
    { value: 2, label: "Normal", hint: "Koby ataja lo de lejos. Para meter gol hay que acercarse, pasarla o engañarlo: ver para un lado y tirar al otro." },
    { value: 3, label: "Difícil", hint: "Todo va más rápido, la portería es más chica, a Koby casi no se le engaña y el público avienta cáscaras de plátano." },
    { value: 4, label: "Extremo", hint: "Rapidísimo, Koby está en su mejor día y el público avienta cáscaras y tomatazos. Cada gol cuesta." },
  ],
  jala: [
    { value: 1, label: "Fácil", hint: "Cada botón brilla unos 3 segundos. Si le das a uno apagado no pasa nada: solo no cuenta." },
    { value: 2, label: "Normal", hint: "Cambian cada 2 o 3 segundos, cada vez más seguido. Darle a uno apagado te hace resbalar un momento." },
    { value: 3, label: "Difícil", hint: "Cambian más seguido y brillan dos casi la mitad de las veces. Un resbalón cuesta medio segundo." },
    { value: 4, label: "Extremo", hint: "Al final cambian casi cada segundo. Hay muy poco tiempo para darte cuenta, y resbalarte cuesta caro." },
  ],
  cofres: [
    { value: 0, label: "Clásico", hint: "Dos cofres y uno trae la llave: 50/50, pura suerte." },
    { value: 1, label: "Fácil", hint: "3 cofres que se revuelven despacio. Cada llave = un nivel: un poco más rápido." },
    { value: 2, label: "Normal", hint: "3 cofres. Cada llave sube el nivel: más cambios, más rápido y, desde el nivel 4, los tres rotan a la vez." },
    { value: 3, label: "Difícil", hint: "4 cofres y movimientos dobles desde el nivel 1 (dos parejas a la vez o tres que rotan). Cada llave: más cambios y más rápido." },
    { value: 4, label: "Extremo", hint: "4 cofres y pocos cambios (2, luego 3 y máximo 4), pero rapidísimos y todos dobles. Cada llave, más rápido." },
  ],
};
const DEFAULT_LEVELS: GameLevels = { ruta: 2, marineford: 2, tren: 3, dice: 3, domino: 1, lluvia: 2, haki: 2, cuerda: 2, carta: 2, mantra: 2, bombas: 2, puente: 2, kaido: 2, caceria: 2, saqueo: 2, foto: 2, hancock: 2, nieve: 2, mueca: 2, colores: 2, plaga: 2, crocodile: 2, estampida: 2, libro: 2, castillo: 2, banquete: 2, pajaros: 2, bandera: 2, buggy: 2, jaula: 2, sumo: 2, pica: 2, bigmom: 2, memorama: 2, hielo: 2, impel: 2, katakuri: 2, puertas: 2, nervioso: 2, wavers: 2, poker: 2, ocho: 2, dressrosa: 2, imu: 2, kizaru: 2, banaro: 2, coliseo: 2, espadas: 2, devuelvela: 2, manotas: 2, boxeo: 2, patadas: 2, sogeking: 2, corte: 2, futbol: 2, jala: 2, cofres: 0 };
const isLevelOf = (game: GameKey, value: unknown): value is GameLevel => GAME_LEVELS[game].some((l) => l.value === value);

/** «Los dos cofres»: cuántos cofres hay y cómo se revuelven en la ronda `round` (desde 1). Nivel 0 = clásico, no se revuelve. */
export const chestCount = (level: GameLevel) => (level === 0 ? 2 : level <= 2 ? 3 : 4);
/**
 * Versión 1 (las partidas de antes del 2026-12-26 se repiten igual): sube poquito por llave y siempre se cambian solo dos.
 * Versión 2 (dueño 2026-12-26: «en extremo se me hizo muy fácil… que cada llave suba el nivel, más rápido y se revuelva más»): cada
 * llave = nivel nuevo; los cambios se acortan un % por llave (`f`) y entran «combos» (`combo`): con 4 cofres, dos parejas a la vez o
 * tres que rotan; con 3, los tres rotan. Cambiar una versión que ya se jugó cambia lo que pasa a media partida: hacer una nueva.
 */
export const CHEST_VERSION = 4;
const SHUFFLE_V1: Record<1 | 2 | 3 | 4, { swaps: number; per: number; ms: number; step: number; min: number }> = {
  1: { swaps: 3, per: 1 / 3, ms: 650, step: 15, min: 420 },
  2: { swaps: 5, per: 1 / 2, ms: 520, step: 15, min: 300 },
  3: { swaps: 6, per: 1 / 2, ms: 420, step: 14, min: 230 },
  4: { swaps: 8, per: 1, ms: 340, step: 14, min: 170 },
};
const SHUFFLE_V2: Record<1 | 2 | 3 | 4, { swaps: number; per: number; ms: number; f: number; min: number; combo: (round: number) => number }> = {
  1: { swaps: 3, per: 1 / 2, ms: 620, f: 0.95, min: 320, combo: () => 0 },
  2: { swaps: 4, per: 1, ms: 520, f: 0.93, min: 220, combo: (r) => (r < 4 ? 0 : Math.min(0.35, 0.07 * (r - 3))) },
  3: { swaps: 6, per: 1, ms: 420, f: 0.92, min: 160, combo: (r) => (r < 2 ? 0 : Math.min(0.5, 0.1 * (r - 1))) },
  4: { swaps: 8, per: 3 / 2, ms: 330, f: 0.9, min: 110, combo: (r) => Math.min(0.75, 0.25 + 0.07 * (r - 1)) },
};
/** Versión 3 (dueño 2026-12-26: «el difícil, un escalón más… no al nivel de extremo»): solo cambia Difícil, a la mitad entre el de
 *  antes y Extremo: más cambios, más rápido y movimientos dobles desde el nivel 1. */
const SHUFFLE_V3: typeof SHUFFLE_V2 = { ...SHUFFLE_V2, 3: { swaps: 7, per: 5 / 4, ms: 380, f: 0.91, min: 140, combo: (r) => Math.min(0.6, 0.15 + 0.08 * (r - 1)) } };
/**
 * Versión 4 (dueño 2026-12-27: «que sí se sienta más extremo que difícil», 4 cofres, y luego «máximo 4 cambios»): solo cambia Extremo. Pocos cambios
 * (2 · 3 · 3 · 4 y ya nunca más), pero rapidísimos y todos dobles: el cofre de la llave se mueve en cada uno y ninguno deshace el anterior.
 */
const EXTREMO = { swaps: [2, 3, 3, 4], ms: 240, f: 0.92, min: 110 };
function extremeShuffle(round: number, rand: () => number): ChestShuffle {
  const any = (n: number) => Math.floor(rand() * n), start = any(4), swaps: ChestSwap[] = [];
  const key = (moves: [number, number][]) => moves.map(String).sort().join("|");
  let at = start, undo = "";
  for (let left = EXTREMO.swaps[Math.min(round, EXTREMO.swaps.length) - 1]; left > 0; left--) {
    let step: ChestSwap;
    do {
      const free = [0, 1, 2, 3];
      step = Array.from({ length: rand() < 0.7 ? 4 : 3 }, () => free.splice(any(free.length), 1)[0]);
    } while (!step.includes(at) || key(chestMoves(step)) === undo);
    swaps.push(step);
    undo = key(chestMoves(step).map(([from, to]) => [to, from]));
    at = chestMoves(step).find(([from]) => from === at)![1];
  }
  return { start, swaps, dur: Math.round(Math.max(EXTREMO.min, EXTREMO.ms * EXTREMO.f ** (round - 1))) };
}
/**
 * Un movimiento: [a, b] = esos dos se cambian · [a, b, c, d] = dos parejas a la vez · [a, b, c] = rotan (el de a va a b, el de b a c y
 * el de c a a). Los lugares son posiciones (0 = izquierda).
 */
export type ChestSwap = number[];
export type ChestShuffle = { start: number; swaps: ChestSwap[]; dur: number };
/** Cada movimiento como [de dónde, a dónde] de cada cofre que se mueve. */
export const chestMoves = (step: ChestSwap): [number, number][] =>
  step.length === 3
    ? [[step[0], step[1]], [step[1], step[2]], [step[2], step[0]]]
    : step.length === 4
      ? [[step[0], step[1]], [step[1], step[0]], [step[2], step[3]], [step[3], step[2]]]
      : [[step[0], step[1]], [step[1], step[0]]];
/** `rand` da números en [0, 1). Lo usa el servidor con su semilla secreta. */
export function chestShuffle(level: GameLevel, round: number, rand: () => number, version = 1): ChestShuffle | null {
  if (level === 0) return null;
  if (level === 4 && version >= 4) return extremeShuffle(round, rand);
  const n = chestCount(level);
  const pair = () => {
    const a = Math.floor(rand() * n);
    let b = Math.floor(rand() * (n - 1));
    if (b >= a) b += 1;
    return [a, b];
  };
  if (version < 2) {
    const cfg = SHUFFLE_V1[level], many = Math.min(30, cfg.swaps + Math.floor((round - 1) * cfg.per));
    const swaps: ChestSwap[] = [];
    for (let k = 0; k < many; k += 1) swaps.push(pair());
    return { start: Math.floor(rand() * n), swaps, dur: Math.max(cfg.min, cfg.ms - cfg.step * (round - 1)) };
  }
  const cfg = (version >= 3 ? SHUFFLE_V3 : SHUFFLE_V2)[level], many = Math.min(30, cfg.swaps + Math.floor((round - 1) * cfg.per)), combo = cfg.combo(round);
  const swaps: ChestSwap[] = [];
  for (let k = 0; k < many; k += 1) {
    const [a, b] = pair();
    if (rand() >= combo) swaps.push([a, b]);
    else {
      const rest = Array.from({ length: n }, (_, i) => i).filter((i) => i !== a && i !== b);
      const c = rest[Math.floor(rand() * rest.length)];
      // Con 4: casi siempre dos parejas a la vez; a veces tres que rotan. Con 3: rotan los tres.
      if (n === 4 && rand() < 0.7) swaps.push([a, b, c, rest.find((i) => i !== c) as number]);
      else swaps.push([a, b, c]);
    }
  }
  return { start: Math.floor(rand() * n), swaps, dur: Math.round(Math.max(cfg.min, cfg.ms * cfg.f ** (round - 1))) };
}
/** Dónde termina la llave después de revolver. */
export const chestKeyAt = (shuffle: ChestShuffle) =>
  shuffle.swaps.reduce((at, step) => chestMoves(step).find(([from]) => from === at)?.[1] ?? at, shuffle.start);

/**
 * «El expreso del tesoro» tiene dos formas de jugarse (dueño 2026-12-26), cada una con su dificultad: `clasico` = eliges la vía ANTES de
 * cada cruce (reglas v4, su nivel es `levels.tren`) · `libre` = cambias de vía cuando quieras y saltas (reglas v5, su nivel es `tren.libre`).
 */
export type TrenMode = "clasico" | "libre";
export type TrenOptions = { mode: TrenMode; libre: GameLevel };
export const TREN_MODES: { value: TrenMode; label: string; hint: string }[] = [
  { value: "clasico", label: "Clásico", hint: "La vía se elige antes de cada cruce y ahí cambia. Es de pensar con tiempo." },
  { value: "libre", label: "Libre", hint: "Cambias de vía cuando quieras y saltas. Las ranas y las bombas salen de la nada: es de reflejos." },
];
const LIBRE_LEVELS: LevelInfo[] = [
  { value: 1, label: "Fácil", hint: "Arranca tranquilo, con espacio para reaccionar. Un jugador normal dura unos 3 minutos." },
  { value: 2, label: "Normal", hint: "Se siente rápido desde el primer minuto. Un jugador normal dura unos 2 minutos." },
  { value: 3, label: "Difícil", hint: "Casi siempre hay 2 vías tapadas y no hay respiro. Un jugador normal dura minuto y medio." },
  { value: 4, label: "Extremo", hint: "Sale a toda velocidad. Pasar del minuto ya es de presumir." },
];
/** Las dificultades de un juego y la elegida, según cómo se juega. */
export const levelsOf = (game: GameKey, options: GameOptions) => (game === "tren" && options.tren.mode === "libre" ? LIBRE_LEVELS : GAME_LEVELS[game]);
export const levelOf = (game: GameKey, options: GameOptions): GameLevel => (game === "tren" && options.tren.mode === "libre" ? options.tren.libre : options.levels[game]);
export const withLevel = (game: GameKey, options: GameOptions, level: GameLevel): GameOptions =>
  game === "tren" && options.tren.mode === "libre"
    ? { ...options, tren: { ...options.tren, libre: level } }
    : { ...options, levels: { ...options.levels, [game]: level }, ...(game === "dice" ? { dice: { ...options.dice, mode: diceModeOf(level) } } : {}) };

/** Cómo se juega «Ohara chan dice» (dueño 2026-12-25). El juego lo entiende en public/juegos/dice/dice-reglas.js. */
export type DiceMode = "facil" | "normal" | "dificil" | "extremo";
const DICE_MODE_OF: Record<1 | 2 | 3 | 4, DiceMode> = { 1: "facil", 2: "normal", 3: "dificil", 4: "extremo" };
export const diceModeOf = (level: GameLevel): DiceMode => DICE_MODE_OF[(level || 3) as 1 | 2 | 3 | 4];
export type DiceOptions = {
  mode: DiceMode;
  /** Corazones de cada quien, también en los desempates. */
  lives: 1 | 2 | 3;
  /** Empieza sola cuando ya entraron todos; apagado = la empieza el dueño. Lo de cada juego va en `autos`; esto es para el que nadie ha tocado (antes era uno para todos). */
  auto: boolean;
};
/**
 * Kamikaze (dueño 2026-12-26): el botón «Sacrificio» de los juegos de mesa. Cada juego dice si existe y a los cuántos segundos de juego
 * se prende. Las reglas están en public/juegos/motor/sacrificio-reglas.js (`options.sac`).
 */
export type Kamikaze = { on: boolean; sec: number };
export type TableGameKey = Exclude<GameKey, "tren" | "cofres">;
/** Los que tienen kamikaze: pide más de 2 en pie, así que en un 1 contra 1 no existe. En «La mirada de Hancock» y «Guerra de nieve» tampoco (explotar rompería el 3 contra 1), ni en «La cara de Mr. 2» (cada quien está en su espejo), ni en «Escondidos en Dressrosa» (diría dónde anda cada quien), ni en los de parejas, ni en los de uno contra todos. */
export type KamikazeGame = Exclude<TableGameKey, "ruta" | "marineford" | "coliseo" | "espadas" | "devuelvela" | "manotas" | "boxeo" | "patadas" | "sogeking" | "corte" | "futbol" | "jala" | "hancock" | "nieve" | "mueca" | "dressrosa" | "wavers" | "poker" | "ocho" | "nervioso" | "memorama" | "imu" | "kizaru" | "banaro">;
export const hasKamikaze = (game: GameKey): game is KamikazeGame => (GAMES[game].table?.max ?? 0) > 2 && game !== "ruta" && game !== "marineford" && game !== "hancock" && game !== "nieve" && game !== "mueca" && game !== "dressrosa" && game !== "wavers" && game !== "poker" && game !== "ocho" && game !== "nervioso" && game !== "memorama" && !isTeamGame(game) && !isBossGame(game);
/** Dominó dura 10 segundos: a los 5, y nunca después de los 9. El puente y La fuga de Impel Down también empiezan en 5, pero duran más y se puede subir. */
export const kamikazeMax = (game: KamikazeGame) => (game === "domino" ? 9 : 60);
/** Los segundos que se ofrecen con un toque, con el que ya tenga. */
export const kamikazeSeconds = (game: KamikazeGame, now: number) => Array.from(new Set([...(kamikazeMax(game) < 15 ? [3, 5, 7, 9] : [5, 10, 15, 20, 30]), now])).sort((a, b) => a - b);
const readKamikaze = (game: KamikazeGame, raw: unknown): Kamikaze => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const sec = Number.isInteger(r.sec) ? (r.sec as number) : game === "domino" || game === "puente" || game === "impel" ? 5 : 10;
  return { on: r.on !== false, sec: Math.min(kamikazeMax(game), Math.max(1, sec)) };
};
/**
 * Maldad (dueño 2026-12-28): una forma de fregar a los demás en juegos que no la traían, para que haya qué narrar. Viene APAGADA y, apagada, el juego
 * es exactamente el de siempre. Vienen PRENDIDAS en «La subida de Katakuri» (agarrar es parte del juego) en «Los muros de Pica» (dueño 2026-12-31) y en «Las puertas de Enies Lobby» (agarrar y lanzar, dueño 2027-01-01). Se prende por juego (Reglas) o solo en una mesa; a la sala le llega como `options.maldad` y lo que hace está en las reglas de
 * cada juego. El malo no gana puntos por ser malo.
 */
export const MALDADES = {
  puente: { name: "Tú primero", hint: "Si dos están en el mismo cristal, uno puede empujar al otro al de enfrente para que él lo pruebe. Si aguanta, le regaló el avance.", en: { name: "You first", hint: "If two players share a panel, one can shove the other onto the next one to test it. If it holds, that was a free step." } },
  mueca: { name: "Métete a la cara de otro", hint: "Tocas el espejo de un rival y le das un jalón a su cara. Si te toca la mano, te saca y se deshace. Después nadie puede entrar a esa cara por 5 segundos.", en: { name: "Mess with their face", hint: "Tap a rival’s mirror and give their face one pull. If they slap your hand, you’re out and it’s undone. Nobody can get in there again for 5 seconds." } },
  kaido: { name: "La piedra", hint: "Un botón para aventarle una piedra a Kaido: se despierta y quien iba caminando sale volando, también quien la aventó. Una cada 8 segundos por persona.", en: { name: "The rock", hint: "A button to throw a rock at Kaido: he wakes up and anyone walking goes flying, the thrower included. One every 8 seconds per player." } },
  libro: { name: "Empujón", hint: "Un botón para empujar: sirve para sacar a alguien del hoyo justo cuando cae la página.", en: { name: "Shove", hint: "A button to push: knock someone out of the hole just as the page falls." } },
  katakuri: { name: "Agarrar", hint: "Un botón para agarrar a quien tienes enfrente: lo detienes, lo arrastras y al soltarlo lo jalas para atrás. Quien está agarrado se zafa picándole a Brincar.", en: { name: "Grab", hint: "A button to grab whoever is in front of you: hold them, drag them and yank them back when you let go. Mash Jump to break free." } },
  pica: { name: "Tomatazos", hint: "Quien ya se cayó le avienta tomates a los que siguen: toca la plaza y cae ahí un segundo después. Si le da a alguien, lo tumba medio segundo. Se ve venir y se puede esquivar.", en: { name: "Tomatoes", hint: "Whoever already fell off throws tomatoes at the players still standing: tap the plaza and it lands there a second later. A hit knocks them down for half a second. You can see it coming and dodge it." } },
  puertas: { name: "Agarrar y lanzar", hint: "Un botón para cargar a quien tienes enfrente y otra vez para lanzarlo hacia donde corres: contra una puerta la prueba por ti, contra la gente los tumba. Un clavado contra alguien también lo tumba. Quien va cargado se zafa picándole a Brincar.", en: { name: "Grab and throw", hint: "A button to pick up whoever is in front of you, and again to throw them where you’re running: at a door, they test it for you; at people, they knock them down. Diving into someone knocks them down too. Mash Jump to break free." } },
  nervioso: { name: "Amagar", hint: "Un botón para aventar la mano y detenerla antes de pegar: quien se la cree, pega y se lleva la pila. Una cada 4 segundos por persona.", en: { name: "Fake", hint: "A button to lunge your hand and stop short: whoever falls for it slaps and takes the pile. One every 4 seconds per player." } },
} as const satisfies Partial<Record<GameKey, { name: string; hint: string; en: { name: string; hint: string } }>>;
export type MaldadGame = keyof typeof MALDADES;
/** Las que vienen prendidas mientras el dueño no diga otra cosa. */
const MALDAD_ON: readonly GameKey[] = ["katakuri", "pica", "puertas"];
export const hasMaldad = (game: GameKey): game is MaldadGame => game in MALDADES;
/** Los 1 contra 1 («Duelo en el Coliseo», «Duelo de espadas», «¡Devuélvela!», «Las manotas de Robin», «Boxeo pirata»): a cuántas rondas o puntos es el duelo. */
export type DuelOptions = { gana: 1 | 2 | 3 };
/** «La carta enterrada»: gana el primero que junte estas cartas. */
export type CartaOptions = { cartas: 1 | 2 | 3 };
/** «El Mantra de Enel»: cuántas cartas salen en una partida. */
export type MantraOptions = { cartas: 5 | 6 | 8 };
export const MANTRA_CARDS = [5, 6, 8] as const;
const mantraCards = (value: unknown) => MANTRA_CARDS.find((n) => n === value);
/** «Bombazo en Alabasta»: a cuántas rondas ganadas es la partida. */
export type BombasOptions = { gana: 1 | 2 | 3 };
/** «El puente Bari Bari»: a cuántos puentes ganados es la partida. */
export type PuenteOptions = { gana: 1 | 2 | 3 };
/** «Kaido dormido»: a cuántos robos es la partida. */
export type KaidoOptions = { gana: 1 | 2 | 3 };
/** «La estampida de los dugongos»: a cuántas rondas ganadas es la partida. */
export type EstampidaOptions = { gana: 1 | 2 | 3 };
/**
 * Jugarse acostado (dueño 2026-12-31: «todos los juegos por default parados y todos con la opción de jugarse acostados»): una opción de TODOS los juegos, apagada por
 * defecto, en `GameOptions.lados`. Prendida, el teléfono lo dibuja acostado aunque lo traigan parado (public/juegos/motor/acostado.js) y hay que girarlo. Las reglas de cada
 * juego no la usan: la sala la pasa como `lado` en cada estado.
 */
const ACOSTADO = {
  name: "Acostado en el teléfono",
  hint: "Tienen que girar el celular para jugar. En OBS y en computadora se ve igual que siempre.",
  off: "Cada quien lo juega como traiga su celular, parado o acostado.",
  en: { name: "Sideways on phones", hint: "Phones have to be turned sideways to play.", off: "Everyone plays however they hold their phone, upright or sideways." },
};
/** En La estampida cambia también OBS y la computadora: la manada va de derecha a izquierda en todas las pantallas. */
const DE_LADO: typeof ACOSTADO = {
  name: "Siempre de lado",
  hint: "Va de derecha a izquierda para todos, también en OBS. En el celular se juega acostado: tienen que girarlo.",
  off: "En computadora va de derecha a izquierda; en celular y en OBS, de arriba hacia abajo.",
  en: { name: "Always sideways", hint: "It runs right to left for everyone, on stream too. Phones have to be turned sideways to play.", off: "Right to left on computers; top to bottom on phones and on stream." },
};
/** Kizaru y Akainu se juegan mejor parados (dueño 2026-12-31: «ves más de arriba abajo y así es como se camina»). */
const MEJOR_PARADO: typeof ACOSTADO = {
  ...ACOSTADO,
  hint: "Tienen que girar el celular para jugar. El camino se ve más corto y cuesta más apuntar. En OBS y en computadora se ve igual que siempre.",
  off: "Cada quien lo juega como traiga su celular. Parado es como mejor se ve el camino y como mejor se apunta.",
  en: { name: "Sideways on phones", hint: "Phones have to be turned sideways to play. The path looks shorter, so aiming is harder.", off: "Everyone plays however they hold their phone. Upright shows the path best and makes aiming easier." },
};
/** En «La cuerda de Enies Lobby» parado los botones quedan más grandes y juntos. */
const CUERDA_PARADA: typeof ACOSTADO = {
  ...ACOSTADO,
  hint: "Tienen que girar el celular para jugar: quedan dos botones de cada lado y la cuerda se ve más larga. En OBS y en computadora se ve igual que siempre.",
  off: "Cada quien lo juega como traiga su celular. Parado, los botones quedan más grandes.",
  en: { name: "Sideways on phones", hint: "Phones have to be turned sideways to play: two buttons on each side and a longer view of the rope.", off: "Everyone plays however they hold their phone. Upright, the buttons are bigger." },
};
/** La batalla de Marineford es la única que viene acostada: así se probó y así gustó su manejo (dueño 2027-01-01), con un pulgar de cada lado, como Flash Party. */
const PELEA_ACOSTADA: typeof ACOSTADO = {
  ...ACOSTADO,
  hint: "Con la app instalada empieza acostado; en el navegador, como traigan su celular. Cada quien lo cambia con el botón de girar. En OBS y en computadora se ve igual que siempre.",
  off: "Empieza como cada quien traiga su celular y lo cambia con el botón de girar. Parado, los peleadores se ven más chicos.",
  en: { name: "Sideways on phones", hint: "It starts sideways in the installed app, and however they hold their phone in the browser. Everyone can switch with the turn button.", off: "It starts however they hold their phone, and everyone can switch with the turn button. Upright, the fighters look smaller." },
};
export const ladoText = (game: GameKey) => (game === "marineford" ? PELEA_ACOSTADA : game === "jala" ? CUERDA_PARADA : game === "estampida" ? DE_LADO : game === "kizaru" || game === "banaro" ? MEJOR_PARADO : ACOSTADO);
export const ladoOf = (game: GameKey, options: GameOptions) => options.lados[game] ?? game === "marineford";
/**
 * Los juegos que en el stream van con dos cámaras (dueño 2027-01-01: «quiero tener la opción de solo poner una cámara… que esté mostrando al primer lugar y después de otro rato
 * cambie a otros lugares donde hay más acción»): con una o con dos, la que escoge sola es la misma (public/juegos/motor/director.js). Por defecto, dos.
 */
export const CAMERAS = { name: { es: "Cámaras en el stream", en: "Cameras on stream" }, options: [{ value: 2, label: { es: "Dos cámaras", en: "Two cameras" } }, { value: 1, label: { es: "Una cámara", en: "One camera" } }] } as const;
export const hasCameras = (game: GameKey) => Boolean(GAMES[game].table?.camera?.una);
export const camerasOf = (game: GameKey, options: GameOptions): 1 | 2 => (hasCameras(game) && options.unaCamara[game] ? 1 : 2);
export const cameraHint = (game: GameKey, cameras: 1 | 2) => (cameras === 1 ? GAMES[game].table?.camera?.una : GAMES[game].table?.camera?.hint);
/**
 * «Kizaru dispara» (dueño 2026-12-30: «que eso sea configurable todo eso»): cuántos Kizarus (2026-12-31), rondas, vidas de cada quien por ronda (0 = sin límite), rayos antes de recargar, segundos por
 * ronda y cómo dispara (1 = la luz tarda en caer y se ve dónde · 2 = al instante · 3 = trae los tres rayos y cambia cuando quiera). Los mismos valores que `ESCOGE` en kizaru-reglas.js.
 */
export const KIZARU_OPTIONS = { kizarus: [1, 2], rondas: [1, 2, 3, 5], vidas: [0, 1, 2, 3, 5], balas: [8, 15, 25], dura: [40, 60, 90], disparo: [1, 2, 3] } as const;
export type KizaruKey = keyof typeof KIZARU_OPTIONS;
/** `v: 2` = guardado desde que Kizaru se juega parado por defecto. */
export type KizaruOptions = { [K in KizaruKey]: (typeof KIZARU_OPTIONS)[K][number] };
const KIZARU_DEFAULT: KizaruOptions = { kizarus: 1, rondas: 3, vidas: 0, balas: 15, dura: 60, disparo: 1 };
/** Con menos personas hay un solo Kizaru (`PARA_DOS` en kizaru-reglas.js). */
export const FOR_TWO = 4;
/** Cuántos van contra los demás si juegan `people`; 0 = el juego no es de esos. */
export const bossesIn = (game: GameKey, options: GameOptions, people: number) => (!isBossGame(game) ? 0 : game === "kizaru" && options.kizaru.kizarus === 2 && people >= FOR_TWO ? 2 : 1);
/** Solo los valores que existen. */
const readKizaru = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(KIZARU_OPTIONS) as KizaruKey[]).filter((k) => (KIZARU_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<KizaruOptions>;
/** «Akainu en Marineford» (por dentro `banaro`: era el de Barbanegra): rondas, cuánto magma trae antes de que se le enfríe el brazo y segundos por ronda. Los mismos valores que `ESCOGE` en banaro-reglas.js. */
export const BANARO_OPTIONS = { rondas: [1, 2, 3, 5], balas: [10, 15, 20], dura: [40, 60, 90] } as const;
export type BanaroKey = keyof typeof BANARO_OPTIONS;
/** `v: 2` = guardado desde que es el de Akainu, que se juega parado por defecto. */
export type BanaroOptions = { [K in BanaroKey]: (typeof BANARO_OPTIONS)[K][number] };
const BANARO_DEFAULT: BanaroOptions = { rondas: 3, balas: 15, dura: 60 };
const readBanaro = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(BANARO_OPTIONS) as BanaroKey[]).filter((k) => (BANARO_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<BanaroOptions>;
/**
 * «Sogeking contra Van Augur» (dueño 2026-12-31: «con todas las opciones razonables configurables»): rondas para ganar, vidas en cada ronda, tiros que aguanta un escondite (0 = no se
 * rompe), segundos por ronda y qué tan lejos están las azoteas (1 cerca · 2 normal · 3 lejos). Los mismos valores que `ESCOGE` en sogeking-reglas.js.
 */
export const SOGEKING_OPTIONS = { rondas: [3, 5, 7], vidas: [1, 2, 3], aguante: [1, 2, 4, 0], dura: [30, 45, 60, 90], lejos: [1, 2, 3] } as const;
export type SogekingKey = keyof typeof SOGEKING_OPTIONS;
export type SogekingOptions = { [K in SogekingKey]: (typeof SOGEKING_OPTIONS)[K][number] };
const SOGEKING_DEFAULT: SogekingOptions = { rondas: 5, vidas: 1, aguante: 2, dura: 45, lejos: 2 };
const readSogeking = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(SOGEKING_OPTIONS) as SogekingKey[]).filter((k) => (SOGEKING_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<SogekingOptions>;
/** «La batalla de Marineford»: cuántas vidas tiene cada quien y cuánto dura como mucho, en segundos (`ESCOGIBLE` en marineford-reglas.js). */
export const MARINEFORD_OPTIONS = { vidas: [1, 2, 3, 5], dura: [120, 180, 240, 360] } as const;
export type MarinefordKey = keyof typeof MARINEFORD_OPTIONS;
export type MarinefordOptions = { [K in MarinefordKey]: (typeof MARINEFORD_OPTIONS)[K][number] };
const MARINEFORD_DEFAULT: MarinefordOptions = { vidas: 3, dura: 240 };
const readMarineford = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(MARINEFORD_OPTIONS) as MarinefordKey[]).filter((k) => (MARINEFORD_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<MarinefordOptions>;
/** «La bandera de Barbablanca»: con cuántos segundos trayéndola se gana (`METAS` en bandera-reglas.js). */
export type BanderaOptions = { meta: 15 | 20 | 30 };
export const FLAG_SECONDS = [15, 20, 30] as const;
const flagSeconds = (value: unknown) => FLAG_SECONDS.find((n) => n === value);
/** «Las manos de Buggy»: con cuántos cortes se gana (`METAS` en buggy-reglas.js). */
export type BuggyOptions = { meta: 5 | 7 | 10 };
export const BUGGY_CUTS = [5, 7, 10] as const;
const buggyCuts = (value: unknown) => BUGGY_CUTS.find((n) => n === value);
/** «La jaula de Doflamingo»: con cuántos puntos se gana (`METAS` en jaula-reglas.js). */
export type JaulaOptions = { meta: 6 | 9 | 12 };
export const JAULA_POINTS = [6, 9, 12] as const;
const jaulaPoints = (value: unknown) => JAULA_POINTS.find((n) => n === value);
/** «El sumo de Wano»: con cuántos puntos se gana (`METAS` en sumo-reglas.js). */
export type SumoOptions = { meta: 5 | 7 | 10 };
export const SUMO_POINTS = [5, 7, 10] as const;
const sumoPoints = (value: unknown) => SUMO_POINTS.find((n) => n === value);
/**
 * «El berrinche de Big Mom»: con cuántas fiestas se gana (`FIESTAS` en bigmom-reglas.js; 0 = automático: una, o tres si solo son dos personas) y si quien acaba de salir
 * esconde el postre malo de la mesa que sigue (`ESCONDE`).
 */
export type BigmomOptions = { fiestas: 0 | 1 | 2 | 3; esconde: boolean };
export const PARTIES = [0, 1, 2, 3] as const;
const parties = (value: unknown) => PARTIES.find((n) => n === value);
export const ESCONDE = {
  name: "Quien sale esconde el postre malo",
  hint: "Quien acaba de salir escoge cuál será el malo de la mesa que sigue, y puede señalar uno: dice la verdad o miente.",
  off: "El postre malo siempre sale al azar.",
  en: { name: "Whoever is out hides the bad dessert", hint: "Whoever just got out picks the next bad dessert, and can point at one: truth or lie.", off: "The bad dessert is always random." },
};
export const hasEsconde = (game: GameKey): game is "bigmom" => game === "bigmom";
/**
 * «Los muros de Pica»: con cuántos puntos se gana (`METAS` en pica-reglas.js) y si los muros bajos (los amarillos) se pueden brincar siempre, también cuando ya te
 * vienen empujando (dueño 2026-12-31; `SIEMPRE`).
 */
export type PicaOptions = { meta: 5 | 7 | 10; siempre: boolean };
export const SIEMPRE = {
  name: "Los muros amarillos se brincan siempre",
  hint: "Aunque uno ya te venga empujando, brincas y lo libras.",
  off: "Hay que brincarlos antes de que te agarren: si ya te vienen empujando, brincar no te salva.",
  en: { name: "Yellow walls can always be jumped", hint: "Even if one is already pushing you, you can jump over it.", off: "You have to jump before they catch you: once they're pushing you, jumping won't save you." },
};
export const hasSiempre = (game: GameKey): game is "pica" => game === "pica";
export const PICA_POINTS = [5, 7, 10] as const;
const picaPoints = (value: unknown) => PICA_POINTS.find((n) => n === value);
/** «Duelo de patadas»: con cuántos puntos se gana (`METAS` en patadas-reglas.js) y si en el teléfono va acostado. */
export type PatadasOptions = { meta: 3 | 5 | 7 };
export const KICK_POINTS = [3, 5, 7] as const;
const kickPoints = (value: unknown) => KICK_POINTS.find((n) => n === value);
/**
 * «Futbol pirata»: cuántos segundos dura el partido (`DURAS` en futbol-reglas.js; si acaba empatado sigue con gol de oro), si en el teléfono va acostado y si el público avienta cosas (dueño 2026-12-31;
 * null = según la dificultad: en Difícil y Extremo sí).
 */
export type FutbolOptions = { dura: 60 | 120 | 180; publico: boolean | null };
export const PUBLICO = {
  name: "El público avienta cosas",
  hint: "Caen cáscaras de plátano: si las pisas, te resbalas y sueltas el balón. En Extremo también tomatazos.",
  off: "Futbol limpio: nadie avienta nada.",
  en: { name: "The crowd throws things", hint: "Banana peels fall on the pitch: step on one and you slip and lose the ball. On Extreme, tomatoes too.", off: "Clean football: nobody throws anything." },
};
export const hasPublico = (game: GameKey): game is "futbol" => game === "futbol";
const publicoBy = (options: GameOptions) => options.levels.futbol >= 3;
/** ¿Avientan cosas? Lo que escogió el dueño o, si no ha movido nada, según la dificultad. */
export const publicoOn = (options: GameOptions) => options.futbol.publico ?? publicoBy(options);
/** Lo que se guarda al mover el interruptor: si queda como dice la dificultad, vuelve a seguirla. */
export const publicoTo = (options: GameOptions, on: boolean) => (on === publicoBy(options) ? null : on);
export const MATCH_SECONDS = [60, 120, 180] as const;
const matchSeconds = (value: unknown) => MATCH_SECONDS.find((n) => n === value);
const MATCH_NAMES = { 60: { button: { es: "1 minuto", en: "1 minute" }, text: { es: "1 minuto", en: "1 minute" } }, 120: { button: { es: "2 minutos", en: "2 minutes" }, text: { es: "2 minutos", en: "2 minutes" } }, 180: { button: { es: "3 minutos", en: "3 minutes" }, text: { es: "3 minutos", en: "3 minutes" } } };
/** «La cuerda de Enies Lobby»: rondas para ganar y segundos por ronda. Los mismos valores que `ESCOGE` en jala-reglas.js. */
export const JALA_OPTIONS = { gana: [1, 2, 3], dura: [20, 30, 45] } as const;
export type JalaKey = keyof typeof JALA_OPTIONS;
export type JalaOptions = { [K in JalaKey]: (typeof JALA_OPTIONS)[K][number] };
const JALA_DEFAULT: JalaOptions = { gana: 2, dura: 30 };
const readJala = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(JALA_OPTIONS) as JalaKey[]).filter((k) => (JALA_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<JalaOptions>;
/** «El hielo de Aokiji»: cuántas rondas se juegan (gana quien junte más puntos) y cuántos pisos de hielo hay (`RONDAS` y `PISOS` en hielo-reglas.js). */
export type HieloOptions = { rondas: 1 | 2 | 3 | 5; pisos: 3 | 4 | 5 };
export const ICE_ROUNDS = [1, 2, 3, 5] as const;
export const ICE_FLOORS = [3, 4, 5] as const;
const iceRounds = (value: unknown) => ICE_ROUNDS.find((n) => n === value);
const iceFloors = (value: unknown) => ICE_FLOORS.find((n) => n === value);
/** «La fuga de Impel Down»: cuántas rondas son (`RONDAS` y `rondasDe` en impel-reglas.js: con 5 o 6 personas, 4 como máximo; con 7 u 8, 3). */
export type ImpelOptions = { rondas: 3 | 4 | 5 };
export const IMPEL_ROUNDS = [3, 4, 5] as const;
const impelRounds = (value: unknown) => IMPEL_ROUNDS.find((n) => n === value);
/** «Guerra de nieve en Drum» (dueño 2027-01-01): cuántos golpes aguanta cada soldado de Wapol antes de quedarse congelado el resto del turno (0 = nunca se congelan; `VIDAS` en nieve-reglas.js). */
export type NieveOptions = { vidas: (typeof SOLDIER_LIVES)[number] };
export const SOLDIER_LIVES = [1, 2, 3, 0] as const;
const soldierLives = (value: unknown) => SOLDIER_LIVES.find((n) => n === value);
/** «La subida de Katakuri»: cuántas rondas se corren y cuántas vidas hay en cada una (0 = sin límite; `RONDAS` y `VIDAS` en katakuri-reglas.js). Con más de una sale la bandera de la mitad. */
export type KatakuriOptions = { rondas: 1 | 2 | 3 | 5; vidas: (typeof CLIMB_LIVES)[number] };
export const CLIMB_LIVES = [1, 2, 3, 5, 0] as const;
const climbLives = (value: unknown) => CLIMB_LIVES.find((n) => n === value);
export const CLIMB_ROUNDS = [1, 2, 3, 5] as const;
const climbRounds = (value: unknown) => CLIMB_ROUNDS.find((n) => n === value);
/** «Las puertas de Enies Lobby»: cuántas rondas se corren (`RONDAS` en puertas-reglas.js). */
export type PuertasOptions = { rondas: 1 | 2 | 3 | 5 };
export const DOOR_ROUNDS = [1, 2, 3, 5] as const;
const doorRounds = (value: unknown) => DOOR_ROUNDS.find((n) => n === value);
/** «El Nervioso de Hawkins»: cuántas rondas se juegan (`RONDAS` en nervioso-reglas.js). */
export type NerviosoOptions = { rondas: 1 | 2 | 3 };
export const SLAP_ROUNDS = [1, 2, 3] as const;
const slapRounds = (value: unknown) => SLAP_ROUNDS.find((n) => n === value);
/**
 * «Escondidos en Dressrosa»: cuántos segundos hay para buscar en cada ronda y si, ya que buscan, quien es objeto se queda quieto (`QUIETOS`). El dueño los pidió
 * configurables el 2026-12-30.
 */
export type DressrosaOptions = { dura: 45 | 60 | 90 | 120; quietos: boolean; mapa: 0 | 1 | 2 };
/** De qué tamaño es el pueblo (dueño 2026-12-30): 0 = según cuántos son · 1 = solo el centro · 2 = completo, con el puerto (`topeDe` en dressrosa-reglas.js). */
export const DRESSROSA_MAPS = [0, 1, 2] as const;
const DRESSROSA_MAP_NAMES = {
  0: { button: { es: "Automático", en: "Automatic" } },
  1: { button: { es: "Solo el centro", en: "Just the center" }, text: { es: "solo el centro", en: "just the center" } },
  2: { button: { es: "Pueblo completo", en: "Whole town" }, text: { es: "pueblo completo", en: "whole town" } },
};
const dressrosaMap = (value: unknown) => DRESSROSA_MAPS.find((n) => n === value);
export const DRESSROSA_SECONDS = [45, 60, 90, 120] as const;
const dressrosaSeconds = (value: unknown) => DRESSROSA_SECONDS.find((n) => n === value);
export const QUIETOS = {
  name: "Escondidos quietos",
  hint: "Cuando Sugar sale a buscar, ya nadie se mueve ni cambia de objeto.",
  off: "Se pueden mover y cambiar de objeto mientras los buscan, pero hacen ruido.",
  en: { name: "Hiders stay still", hint: "Once Sugar starts seeking, nobody can move or change objects.", off: "They can move and change objects while being hunted, but they make noise." },
};
export const hasQuietos = (game: GameKey): game is "dressrosa" => game === "dressrosa";
/**
 * «Carrera de wavers» (dueño 2026-12-31): pista (0 = al azar · 1 Playa Ángel · 2 Upper Yard · 3 la tormenta de Enel · 4 la copa, las tres seguidas), vueltas, objetos (0 = sin · 1 = normales ·
 * 2 = a lo loco), cuántos se traen a la vez y los de sí (1) o no (0). Los mismos valores que `ESCOGE` en wavers-reglas.js.
 */
export const WAVERS_OPTIONS = { pista: [0, 1, 2, 3, 4], vueltas: [1, 2, 3], objetos: [1, 2, 0], traes: [1, 2, 3], frenesi: [1, 0], llena: [1, 0], ayuda: [1, 0], espejo: [0, 1] } as const;
export type WaversKey = keyof typeof WAVERS_OPTIONS;
export type WaversOptions = { [K in WaversKey]: (typeof WAVERS_OPTIONS)[K][number] };
const WAVERS_DEFAULT: WaversOptions = { pista: 0, vueltas: 2, objetos: 1, traes: 3, frenesi: 1, llena: 1, ayuda: 1, espejo: 0 };
const readWavers = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(WAVERS_OPTIONS) as WaversKey[]).filter((k) => (WAVERS_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<WaversOptions>;
/**
 * «Póker en el Gran Tesoro» (dueño 2027-01-01: «donde pueda apostar mis berries»): con cuántos Berries suyos entra cada quien (0 = no se apuesta nada, 100 monedas de juego) y
 * cuántos minutos dura (0 = hasta que alguien se quede con todo) y si el stream ve las cartas de todos (`vistas`). Los mismos valores que `ENTRADAS` y `MINUTOS` en poker-reglas.js. El cobro: lib/chests/apuestas.ts.
 */
export const POKER_OPTIONS = { entrada: [0, 50, 100, 200, 500], dura: [10, 15, 20, 30, 0], vistas: [1, 0] } as const;
export type PokerKey = keyof typeof POKER_OPTIONS;
export type PokerOptions = { [K in PokerKey]: (typeof POKER_OPTIONS)[K][number] };
const POKER_DEFAULT: PokerOptions = { entrada: 0, dura: 15, vistas: 1 };
const readPoker = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(POKER_OPTIONS) as PokerKey[]).filter((k) => (POKER_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<PokerOptions>;
/** Cuántos Berries pone cada quien para entrar; 0 = ese juego no se apuesta. */
export const entradaOf = (game: GameKey, options: GameOptions): number => (game === "poker" ? options.poker.entrada : 0);
/** Donde no se apuesta: salas privadas, de prueba y contra la computadora. */
export const sinApuesta = (options: GameOptions): GameOptions => (options.poker.entrada ? { ...options, poker: { ...options.poker, entrada: 0 } } : options);
/** «La cara de Mr. 2»: cuántas caras hay que copiar en una partida. */
export type MuecaOptions = { caras: 1 | 2 | 3 };
/**
 * «Los recuerdos de Pudding» (dueño 2027-01-01: «el memorama clásico… pero deja también la opción que tú dijiste»): por turnos (0) o todos a la vez (1), y cuántos tableros
 * (0 = automático: uno por turnos, tres si van todos a la vez; `TABLEROS` en memorama-reglas.js).
 */
export const MEMORAMA_OPTIONS = { juntos: [0, 1], tableros: [0, 1, 2, 3] } as const;
export type MemoramaKey = keyof typeof MEMORAMA_OPTIONS;
export type MemoramaOptions = { [K in MemoramaKey]: (typeof MEMORAMA_OPTIONS)[K][number] };
const MEMORAMA_DEFAULT: MemoramaOptions = { juntos: 0, tableros: 0 };
const readMemorama = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(MEMORAMA_OPTIONS) as MemoramaKey[]).filter((k) => (MEMORAMA_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<MemoramaOptions>;

/**
 * «La ruta del Grand Line» (dueño 2027-01-02: juegos «más pesados, como el Smash y el Mario Kart»): el tablero donde cada ronda se juega uno de los demás juegos. Los mismos valores que `ESCOGE` en ruta-reglas.js.
 */
export const RUTA_OPTIONS = { rondas: [4, 6, 8, 10, 12, 15], cortos: [0, 1], entradas: [1, 0], ultimo: [1, 0], premio: [1, 0], duelos: [1, 0] } as const;
export type RutaKey = keyof typeof RUTA_OPTIONS;
export type RutaOptions = { [K in RutaKey]: (typeof RUTA_OPTIONS)[K][number] };
const RUTA_DEFAULT: RutaOptions = { rondas: 6, cortos: 0, entradas: 1, ultimo: 1, premio: 1, duelos: 1 };
const readRuta = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(RUTA_OPTIONS) as RutaKey[]).filter((k) => (RUTA_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<RutaOptions>;

/**
 * «El ocho loco de Law» (dueño 2027-01-02: «Color o número, +2, +4, reversa y «te salto»… el mejor para fregar a los demás»): cuántas rondas, con cuántas cartas se empieza
 * (0 = automático: 7 si son dos, 5 de 3 a 5 personas, 4 desde 6), si los +2 y +4 se juntan, si el 7 cambia manos y si el stream ve las cartas de todos. Los mismos valores que en ocho-reglas.js.
 */
export const OCHO_OPTIONS = { rondas: [1, 2, 3], cartas: [0, 5, 7, 10], acumula: [1, 0], siete: [0, 1], vistas: [1, 0] } as const;
export type OchoKey = keyof typeof OCHO_OPTIONS;
export type OchoOptions = { [K in OchoKey]: (typeof OCHO_OPTIONS)[K][number] };
const OCHO_DEFAULT: OchoOptions = { rondas: 1, cartas: 0, acumula: 1, siete: 0, vistas: 1 };
const readOcho = (raw: Record<string, unknown>) => Object.fromEntries((Object.keys(OCHO_OPTIONS) as OchoKey[]).filter((k) => (OCHO_OPTIONS[k] as readonly unknown[]).includes(raw[k])).map((k) => [k, raw[k]])) as Partial<OchoOptions>;

export type GameOptions = { ruta: RutaOptions; marineford: MarinefordOptions; dice: DiceOptions; tren: TrenOptions; carta: CartaOptions; mantra: MantraOptions; bombas: BombasOptions; puente: PuenteOptions; kaido: KaidoOptions; mueca: MuecaOptions; estampida: EstampidaOptions; bandera: BanderaOptions; buggy: BuggyOptions; jaula: JaulaOptions; sumo: SumoOptions; pica: PicaOptions; bigmom: BigmomOptions; memorama: MemoramaOptions; hielo: HieloOptions; impel: ImpelOptions; nieve: NieveOptions; katakuri: KatakuriOptions; puertas: PuertasOptions; nervioso: NerviosoOptions; wavers: WaversOptions; poker: PokerOptions; ocho: OchoOptions; dressrosa: DressrosaOptions; kizaru: KizaruOptions; banaro: BanaroOptions; coliseo: DuelOptions; espadas: DuelOptions; devuelvela: DuelOptions; manotas: DuelOptions; boxeo: DuelOptions; patadas: PatadasOptions; sogeking: SogekingOptions; futbol: FutbolOptions; jala: JalaOptions; levels: GameLevels; kamikaze: Record<KamikazeGame, Kamikaze>; maldad: Record<MaldadGame, boolean>; /** «Empieza sola», juego por juego. */ autos: PerGame; /** Cuáles se juegan acostados en el teléfono (`ACOSTADO`). */ unaCamara: PerGame; lados: PerGame };
type PerGame = Partial<Record<GameKey, boolean>>;
const readPerGame = (raw: unknown): PerGame => Object.fromEntries(Object.entries((raw ?? {}) as Record<string, unknown>).filter(([game, on]) => isGameKey(game) && typeof on === "boolean"));
export function readOptions(raw: unknown): GameOptions {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const dice = (r.dice ?? {}) as Record<string, unknown>;
  const tren = (r.tren ?? {}) as Record<string, unknown>;
  const carta = (r.carta ?? {}) as Record<string, unknown>;
  const mantra = (r.mantra ?? {}) as Record<string, unknown>;
  const bombas = (r.bombas ?? {}) as Record<string, unknown>;
  const puente = (r.puente ?? {}) as Record<string, unknown>;
  const kaido = (r.kaido ?? {}) as Record<string, unknown>;
  const mueca = (r.mueca ?? {}) as Record<string, unknown>;
  const estampida = (r.estampida ?? {}) as Record<string, unknown>;
  const bandera = (r.bandera ?? {}) as Record<string, unknown>;
  const buggy = (r.buggy ?? {}) as Record<string, unknown>;
  const jaula = (r.jaula ?? {}) as Record<string, unknown>;
  const sumo = (r.sumo ?? {}) as Record<string, unknown>;
  const pica = (r.pica ?? {}) as Record<string, unknown>;
  const bigmom = (r.bigmom ?? {}) as Record<string, unknown>;
  const ruta = (r.ruta ?? {}) as Record<string, unknown>;
  const memorama = (r.memorama ?? {}) as Record<string, unknown>;
  const hielo = (r.hielo ?? {}) as Record<string, unknown>;
  const impel = (r.impel ?? {}) as Record<string, unknown>;
  const nieve = (r.nieve ?? {}) as Record<string, unknown>;
  const katakuri = (r.katakuri ?? {}) as Record<string, unknown>;
  const puertas = (r.puertas ?? {}) as Record<string, unknown>;
  const nervioso = (r.nervioso ?? {}) as Record<string, unknown>;
  const dressrosa = (r.dressrosa ?? {}) as Record<string, unknown>;
  const kizaru = (r.kizaru ?? {}) as Record<string, unknown>;
  const banaro = (r.banaro ?? {}) as Record<string, unknown>;
  const coliseo = (r.coliseo ?? {}) as Record<string, unknown>;
  const espadas = (r.espadas ?? {}) as Record<string, unknown>;
  const devuelvela = (r.devuelvela ?? {}) as Record<string, unknown>;
  const manotas = (r.manotas ?? {}) as Record<string, unknown>;
  const boxeo = (r.boxeo ?? {}) as Record<string, unknown>;
  const patadas = (r.patadas ?? {}) as Record<string, unknown>;
  const futbol = (r.futbol ?? {}) as Record<string, unknown>;
  const jala = (r.jala ?? {}) as Record<string, unknown>;
  const sogeking = (r.sogeking ?? {}) as Record<string, unknown>;
  const marineford = (r.marineford ?? {}) as Record<string, unknown>;
  const wavers = (r.wavers ?? {}) as Record<string, unknown>;
  const poker = (r.poker ?? {}) as Record<string, unknown>;
  const ocho = (r.ocho ?? {}) as Record<string, unknown>;
  const saved = (r.levels ?? {}) as Record<string, unknown>;
  // Antes de los niveles, «Ohara chan dice» guardaba solo fácil/difícil.
  const oldDice: GameLevel = dice.mode === "facil" ? 1 : dice.mode === "normal" ? 2 : dice.mode === "extremo" ? 4 : 3;
  const levels: GameLevels = {
    tren: isLevelOf("tren", saved.tren) ? saved.tren : DEFAULT_LEVELS.tren,
    dice: isLevelOf("dice", saved.dice) ? saved.dice : oldDice,
    domino: isLevelOf("domino", saved.domino) ? saved.domino : DEFAULT_LEVELS.domino,
    lluvia: isLevelOf("lluvia", saved.lluvia) ? saved.lluvia : DEFAULT_LEVELS.lluvia,
    haki: isLevelOf("haki", saved.haki) ? saved.haki : DEFAULT_LEVELS.haki,
    cuerda: isLevelOf("cuerda", saved.cuerda) ? saved.cuerda : DEFAULT_LEVELS.cuerda,
    carta: isLevelOf("carta", saved.carta) ? saved.carta : DEFAULT_LEVELS.carta,
    mantra: isLevelOf("mantra", saved.mantra) ? saved.mantra : DEFAULT_LEVELS.mantra,
    bombas: isLevelOf("bombas", saved.bombas) ? saved.bombas : DEFAULT_LEVELS.bombas,
    puente: isLevelOf("puente", saved.puente) ? saved.puente : DEFAULT_LEVELS.puente,
    kaido: isLevelOf("kaido", saved.kaido) ? saved.kaido : DEFAULT_LEVELS.kaido,
    caceria: isLevelOf("caceria", saved.caceria) ? saved.caceria : DEFAULT_LEVELS.caceria,
    saqueo: isLevelOf("saqueo", saved.saqueo) ? saved.saqueo : DEFAULT_LEVELS.saqueo,
    foto: isLevelOf("foto", saved.foto) ? saved.foto : DEFAULT_LEVELS.foto,
    hancock: isLevelOf("hancock", saved.hancock) ? saved.hancock : DEFAULT_LEVELS.hancock,
    mueca: isLevelOf("mueca", saved.mueca) ? saved.mueca : DEFAULT_LEVELS.mueca,
    nieve: isLevelOf("nieve", saved.nieve) ? saved.nieve : DEFAULT_LEVELS.nieve,
    colores: isLevelOf("colores", saved.colores) ? saved.colores : DEFAULT_LEVELS.colores,
    plaga: isLevelOf("plaga", saved.plaga) ? saved.plaga : DEFAULT_LEVELS.plaga,
    crocodile: isLevelOf("crocodile", saved.crocodile) ? saved.crocodile : DEFAULT_LEVELS.crocodile,
    estampida: isLevelOf("estampida", saved.estampida) ? saved.estampida : DEFAULT_LEVELS.estampida,
    libro: isLevelOf("libro", saved.libro) ? saved.libro : DEFAULT_LEVELS.libro,
    castillo: isLevelOf("castillo", saved.castillo) ? saved.castillo : DEFAULT_LEVELS.castillo,
    banquete: isLevelOf("banquete", saved.banquete) ? saved.banquete : DEFAULT_LEVELS.banquete,
    pajaros: isLevelOf("pajaros", saved.pajaros) ? saved.pajaros : DEFAULT_LEVELS.pajaros,
    bandera: isLevelOf("bandera", saved.bandera) ? saved.bandera : DEFAULT_LEVELS.bandera,
    buggy: isLevelOf("buggy", saved.buggy) ? saved.buggy : DEFAULT_LEVELS.buggy,
    jaula: isLevelOf("jaula", saved.jaula) ? saved.jaula : DEFAULT_LEVELS.jaula,
    sumo: isLevelOf("sumo", saved.sumo) ? saved.sumo : DEFAULT_LEVELS.sumo,
    pica: isLevelOf("pica", saved.pica) ? saved.pica : DEFAULT_LEVELS.pica,
    bigmom: isLevelOf("bigmom", saved.bigmom) ? saved.bigmom : DEFAULT_LEVELS.bigmom,
    ruta: isLevelOf("ruta", saved.ruta) ? saved.ruta : DEFAULT_LEVELS.ruta,
    memorama: isLevelOf("memorama", saved.memorama) ? saved.memorama : DEFAULT_LEVELS.memorama,
    hielo: isLevelOf("hielo", saved.hielo) ? saved.hielo : DEFAULT_LEVELS.hielo,
    impel: isLevelOf("impel", saved.impel) ? saved.impel : DEFAULT_LEVELS.impel,
    katakuri: isLevelOf("katakuri", saved.katakuri) ? saved.katakuri : DEFAULT_LEVELS.katakuri,
    puertas: isLevelOf("puertas", saved.puertas) ? saved.puertas : DEFAULT_LEVELS.puertas,
    nervioso: isLevelOf("nervioso", saved.nervioso) ? saved.nervioso : DEFAULT_LEVELS.nervioso,
    dressrosa: isLevelOf("dressrosa", saved.dressrosa) ? saved.dressrosa : DEFAULT_LEVELS.dressrosa,
    imu: isLevelOf("imu", saved.imu) ? saved.imu : DEFAULT_LEVELS.imu,
    kizaru: isLevelOf("kizaru", saved.kizaru) ? saved.kizaru : DEFAULT_LEVELS.kizaru,
    banaro: isLevelOf("banaro", saved.banaro) ? saved.banaro : DEFAULT_LEVELS.banaro,
    coliseo: isLevelOf("coliseo", saved.coliseo) ? saved.coliseo : DEFAULT_LEVELS.coliseo,
    espadas: isLevelOf("espadas", saved.espadas) ? saved.espadas : DEFAULT_LEVELS.espadas,
    devuelvela: isLevelOf("devuelvela", saved.devuelvela) ? saved.devuelvela : DEFAULT_LEVELS.devuelvela,
    manotas: isLevelOf("manotas", saved.manotas) ? saved.manotas : DEFAULT_LEVELS.manotas,
    boxeo: isLevelOf("boxeo", saved.boxeo) ? saved.boxeo : DEFAULT_LEVELS.boxeo,
    patadas: isLevelOf("patadas", saved.patadas) ? saved.patadas : DEFAULT_LEVELS.patadas,
    wavers: isLevelOf("wavers", saved.wavers) ? saved.wavers : DEFAULT_LEVELS.wavers,
    poker: isLevelOf("poker", saved.poker) ? saved.poker : DEFAULT_LEVELS.poker,
    ocho: isLevelOf("ocho", saved.ocho) ? saved.ocho : DEFAULT_LEVELS.ocho,
    sogeking: isLevelOf("sogeking", saved.sogeking) ? saved.sogeking : DEFAULT_LEVELS.sogeking,
    marineford: isLevelOf("marineford", saved.marineford) ? saved.marineford : DEFAULT_LEVELS.marineford,
    corte: isLevelOf("corte", saved.corte) ? saved.corte : DEFAULT_LEVELS.corte,
    futbol: isLevelOf("futbol", saved.futbol) ? saved.futbol : DEFAULT_LEVELS.futbol,
    jala: isLevelOf("jala", saved.jala) ? saved.jala : DEFAULT_LEVELS.jala,
    cofres: isLevelOf("cofres", saved.cofres) ? saved.cofres : DEFAULT_LEVELS.cofres,
  };
  const kamikaze = (r.kamikaze ?? {}) as Record<string, unknown>;
  const maldad = (r.maldad ?? {}) as Record<string, unknown>;
  return {
    levels,
    maldad: { puente: maldad.puente === true, mueca: maldad.mueca === true, kaido: maldad.kaido === true, libro: maldad.libro === true, katakuri: maldad.katakuri !== false, pica: maldad.pica !== false, puertas: maldad.puertas !== false, nervioso: maldad.nervioso === true },
    kamikaze: {
      dice: readKamikaze("dice", kamikaze.dice),
      domino: readKamikaze("domino", kamikaze.domino),
      lluvia: readKamikaze("lluvia", kamikaze.lluvia),
      haki: readKamikaze("haki", kamikaze.haki),
      cuerda: readKamikaze("cuerda", kamikaze.cuerda),
      carta: readKamikaze("carta", kamikaze.carta),
      mantra: readKamikaze("mantra", kamikaze.mantra),
      bombas: readKamikaze("bombas", kamikaze.bombas),
      puente: readKamikaze("puente", kamikaze.puente),
      kaido: readKamikaze("kaido", kamikaze.kaido),
      caceria: readKamikaze("caceria", kamikaze.caceria),
      saqueo: readKamikaze("saqueo", kamikaze.saqueo),
      foto: readKamikaze("foto", kamikaze.foto),
      colores: readKamikaze("colores", kamikaze.colores),
      plaga: readKamikaze("plaga", kamikaze.plaga),
      crocodile: readKamikaze("crocodile", kamikaze.crocodile),
      estampida: readKamikaze("estampida", kamikaze.estampida),
      libro: readKamikaze("libro", kamikaze.libro),
      castillo: readKamikaze("castillo", kamikaze.castillo),
      banquete: readKamikaze("banquete", kamikaze.banquete),
      pajaros: readKamikaze("pajaros", kamikaze.pajaros),
      bandera: readKamikaze("bandera", kamikaze.bandera),
      buggy: readKamikaze("buggy", kamikaze.buggy),
      jaula: readKamikaze("jaula", kamikaze.jaula),
      sumo: readKamikaze("sumo", kamikaze.sumo),
      pica: readKamikaze("pica", kamikaze.pica),
      bigmom: readKamikaze("bigmom", kamikaze.bigmom),
      hielo: readKamikaze("hielo", kamikaze.hielo),
      impel: readKamikaze("impel", kamikaze.impel),
      katakuri: readKamikaze("katakuri", kamikaze.katakuri),
      puertas: readKamikaze("puertas", kamikaze.puertas),
    },
    tren: { mode: tren.mode === "libre" ? "libre" : "clasico", libre: LIBRE_LEVELS.some((l) => l.value === tren.libre) ? (tren.libre as GameLevel) : 2 },
    carta: { cartas: carta.cartas === 1 || carta.cartas === 3 ? carta.cartas : 2 },
    mantra: { cartas: mantraCards(mantra.cartas) ?? 6 },
    bombas: { gana: bombas.gana === 1 || bombas.gana === 3 ? bombas.gana : 2 },
    puente: { gana: puente.gana === 1 || puente.gana === 3 ? puente.gana : 2 },
    kaido: { gana: kaido.gana === 1 || kaido.gana === 3 ? kaido.gana : 2 },
    mueca: { caras: mueca.caras === 1 || mueca.caras === 2 ? mueca.caras : 3 },
    estampida: { gana: estampida.gana === 1 || estampida.gana === 3 ? estampida.gana : 2 },
    bandera: { meta: flagSeconds(bandera.meta) ?? 20 },
    buggy: { meta: buggyCuts(buggy.meta) ?? 7 },
    jaula: { meta: jaulaPoints(jaula.meta) ?? 9 },
    sumo: { meta: sumoPoints(sumo.meta) ?? 7 },
    pica: { meta: picaPoints(pica.meta) ?? 7, siempre: pica.siempre !== false },
    bigmom: { fiestas: parties(bigmom.fiestas) ?? 0, esconde: bigmom.esconde !== false },
    hielo: { rondas: iceRounds(hielo.rondas) ?? 3, pisos: iceFloors(hielo.pisos) ?? 3 },
    impel: { rondas: impelRounds(impel.rondas) ?? 5 },
    nieve: { vidas: soldierLives(nieve.vidas) ?? 2 },
    katakuri: { rondas: climbRounds(katakuri.rondas) ?? 2, vidas: climbLives(katakuri.vidas) ?? 3 },
    puertas: { rondas: doorRounds(puertas.rondas) ?? 3 },
    nervioso: { rondas: slapRounds(nervioso.rondas) ?? 2 },
    dressrosa: { dura: dressrosaSeconds(dressrosa.dura) ?? 60, quietos: dressrosa.quietos === true, mapa: dressrosaMap(dressrosa.mapa) ?? 0 },
    kizaru: { ...KIZARU_DEFAULT, ...readKizaru(kizaru) },
    banaro: { ...BANARO_DEFAULT, ...readBanaro(banaro) },
    coliseo: { gana: coliseo.gana === 1 || coliseo.gana === 3 ? coliseo.gana : 2 },
    espadas: { gana: espadas.gana === 1 || espadas.gana === 2 ? espadas.gana : 3 },
    devuelvela: { gana: devuelvela.gana === 1 || devuelvela.gana === 2 ? devuelvela.gana : 3 },
    manotas: { gana: manotas.gana === 1 || manotas.gana === 3 ? manotas.gana : 2 },
    boxeo: { gana: boxeo.gana === 1 || boxeo.gana === 3 ? boxeo.gana : 2 },
    patadas: { meta: kickPoints(patadas.meta) ?? 5 },
    sogeking: { ...SOGEKING_DEFAULT, ...readSogeking(sogeking) },
    marineford: { ...MARINEFORD_DEFAULT, ...readMarineford(marineford) },
    wavers: { ...WAVERS_DEFAULT, ...readWavers(wavers) },
    poker: { ...POKER_DEFAULT, ...readPoker(poker) },
    ruta: { ...RUTA_DEFAULT, ...readRuta(ruta) },
    ocho: { ...OCHO_DEFAULT, ...readOcho(ocho) },
    memorama: { ...MEMORAMA_DEFAULT, ...readMemorama(memorama) },
    futbol: { dura: matchSeconds(futbol.dura) ?? 120, publico: typeof futbol.publico === "boolean" ? futbol.publico : null },
    jala: { ...JALA_DEFAULT, ...readJala(jala) },
    dice: { mode: diceModeOf(levels.dice), lives: dice.lives === 1 || dice.lives === 2 ? dice.lives : 3, auto: dice.auto === true },
    autos: readPerGame(r.autos),
    unaCamara: readPerGame(r.unaCamara),
    lados: readPerGame(r.lados), // el `lado` que cada juego guardaba antes ya no cuenta: venía prendido solo
  };
}

/**
 * Lo que UNA mesa tiene distinto a las reglas de siempre. Lo que no está = como en Juegos → Reglas. La dificultad va aparte (`level`). Desde 2026-12-31 las reglas
 * solo van aquí en las salas privadas: en las mesas del live, cambiarlas las guarda para siempre (`optionsToSave`) y aquí queda solo `notRules`.
 */
export type MesaOwn = {
  /** Solo entra quien el dueño ponga: la fila no llena los lugares libres. */
  manual?: true;
  /** Empieza sola cuando ya están todos. */
  auto?: boolean;
  lives?: 1 | 2 | 3;
  cartas?: CartaOptions["cartas"] | MantraOptions["cartas"] | OchoOptions["cartas"];
  gana?: 1 | 2 | 3;
  caras?: MuecaOptions["caras"];
  meta?: BanderaOptions["meta"] | BuggyOptions["meta"] | JaulaOptions["meta"] | PatadasOptions["meta"];
  rondas?: KizaruOptions["rondas"] | HieloOptions["rondas"] | KatakuriOptions["rondas"] | PuertasOptions["rondas"] | NerviosoOptions["rondas"] | OchoOptions["rondas"] | ImpelOptions["rondas"] | SogekingOptions["rondas"] | RutaOptions["rondas"];
  pisos?: HieloOptions["pisos"];
  kizarus?: KizaruOptions["kizarus"];
  disparo?: KizaruOptions["disparo"];
  vidas?: KizaruOptions["vidas"] | MarinefordOptions["vidas"];
  balas?: KizaruOptions["balas"] | BanaroOptions["balas"];
  dura?: KizaruOptions["dura"] | MarinefordOptions["dura"] | DressrosaOptions["dura"] | SogekingOptions["dura"] | FutbolOptions["dura"] | JalaOptions["dura"] | PokerOptions["dura"];
  /** Póker: con cuántos Berries entra cada quien. */
  entrada?: PokerOptions["entrada"];
  vistas?: PokerOptions["vistas"];
  /** Ocho loco: 1 = un +2 se contesta con otro y se juntan. */
  acumula?: OchoOptions["acumula"];
  /** Ocho loco: 1 = quien echa un 7 cambia su mano con alguien. */
  siete?: OchoOptions["siete"];
  /** Memorama: 1 = todos a la vez. */
  juntos?: MemoramaOptions["juntos"];
  tableros?: MemoramaOptions["tableros"];
  /** La ruta del Grand Line: 1 = solo los juegos cortos. */
  cortos?: RutaOptions["cortos"];
  entradas?: RutaOptions["entradas"];
  ultimo?: RutaOptions["ultimo"];
  premio?: RutaOptions["premio"];
  duelos?: RutaOptions["duelos"];
  aguante?: SogekingOptions["aguante"];
  lejos?: SogekingOptions["lejos"];
  pista?: WaversOptions["pista"];
  vueltas?: WaversOptions["vueltas"];
  objetos?: WaversOptions["objetos"];
  traes?: WaversOptions["traes"];
  frenesi?: WaversOptions["frenesi"];
  llena?: WaversOptions["llena"];
  ayuda?: WaversOptions["ayuda"];
  espejo?: WaversOptions["espejo"];
  mode?: TrenMode;
  kamikaze?: Kamikaze;
  maldad?: boolean;
  lado?: boolean;
  /** En el stream, una sola cámara. */
  unaCamara?: boolean;
  quietos?: boolean;
  fiestas?: BigmomOptions["fiestas"];
  esconde?: boolean;
  siempre?: boolean;
  /** null = según la dificultad de esa mesa. */
  publico?: boolean | null;
  mapa?: DressrosaOptions["mapa"];
  berries?: number[];
  /** Solo en la sala privada: su partida también sale en OBS. */
  obs?: true;
  /** Solo en la sala privada: el código de su link («Invitar con link»). */
  link?: string;
  /**
   * En una mesa de la lista: aquí juega el dueño (su cliente) y la fila llena los demás lugares. Vale para esa vuelta; en los de uno contra todos se
   * queda para siempre, y es el jefe.
   */
  yo?: number;
  /** …o juega contra el jefe, con los demás: el jefe es el primero de la fila. */
  corro?: true;
  /** Es la partida de un torneo (lib/chests/torneo): nunca se juega con Berries de entrada. "limpio" = además, sin Kamikaze ni Maldad. */
  torneo?: "limpio" | "normal";
};
const three = (value: unknown) => (value === 1 || value === 2 || value === 3 ? value : undefined);
/**
 * Lo que dura una partida de cada juego (rondas, cartas, caras, corazones…), en `options[juego][own]` y `MesaOwn[own]`. De aquí salen los botones de una
 * mesa en Studio, los de «Invitar a jugar» y los de las pruebas del admin: un juego nuevo que se juegue a N se agrega aquí y sale en todos.
 */
type Count = {
  own: "gana" | "fiestas" | "cartas" | "caras" | "lives" | "meta" | "pisos" | "mapa" | KizaruKey | SogekingKey | JalaKey | WaversKey | PokerKey | OchoKey | MemoramaKey | RutaKey;
  values: readonly number[];
  label: Text;
  one: Text;
  many: Text;
  /** Gana el primero que llegue. */
  race?: true;
  /** Va en los botones, no en el resumen de un renglón. */
  quiet?: true;
  /** Qué cambia al moverle. */
  hint?: Text;
  /** Cómo se dice cuando es 0. */
  none?: { button: Text; text: Text };
  /** Se apuestan Berries de verdad: no sale en las salas privadas ni contra la computadora. */
  bet?: true;
  /** Si no es una cantidad, sino opciones con nombre (el número es solo su clave). Sin `text` = no se dice en el renglón. */
  names?: Record<number, { button: Text; text?: Text }>;
};
const THREE = [1, 2, 3] as const;
const ROUNDS: Count = { own: "gana", values: THREE, label: { es: "Rondas para ganar", en: "Rounds to win" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" }, race: true };
const YES_NO = { 1: { button: { es: "Sí", en: "Yes" } }, 0: { button: { es: "No", en: "No" } } };
const COUNTS: Partial<Record<GameKey, Count | Count[]>> = {
  dice: { own: "lives", values: THREE, label: { es: "Corazones", en: "Hearts" }, one: { es: "corazón", en: "heart" }, many: { es: "corazones", en: "hearts" } },
  carta: { own: "cartas", values: THREE, label: { es: "Cartas para ganar", en: "Cards to win" }, one: { es: "carta", en: "card" }, many: { es: "cartas", en: "cards" }, race: true },
  mantra: { own: "cartas", values: MANTRA_CARDS, label: { es: "Cuántas cartas salen", en: "How many cards" }, one: { es: "carta", en: "card" }, many: { es: "cartas", en: "cards" } },
  mueca: { own: "caras", values: THREE, label: { es: "Cuántas caras", en: "How many faces" }, one: { es: "cara", en: "face" }, many: { es: "caras", en: "faces" } },
  puente: { ...ROUNDS, label: { es: "Puentes para ganar", en: "Bridges to win" }, one: { es: "puente", en: "bridge" }, many: { es: "puentes", en: "bridges" } },
  kaido: { ...ROUNDS, label: { es: "Robos para ganar", en: "Heists to win" }, one: { es: "robo", en: "heist" }, many: { es: "robos", en: "heists" } },
  devuelvela: { ...ROUNDS, label: { es: "Puntos para ganar", en: "Points to win" }, one: { es: "punto", en: "point" }, many: { es: "puntos", en: "points" } },
  bandera: { own: "meta", values: FLAG_SECONDS, label: { es: "Segundos con la bandera para ganar", en: "Seconds with the flag to win" }, one: { es: "segundo", en: "second" }, many: { es: "segundos", en: "seconds" }, race: true },
  buggy: { own: "meta", values: BUGGY_CUTS, label: { es: "Cortes para ganar", en: "Cuts to win" }, one: { es: "corte", en: "cut" }, many: { es: "cortes", en: "cuts" }, race: true },
  jaula: { own: "meta", values: JAULA_POINTS, label: { es: "Puntos para ganar", en: "Points to win" }, one: { es: "punto", en: "point" }, many: { es: "puntos", en: "points" }, race: true },
  sumo: { own: "meta", values: SUMO_POINTS, label: { es: "Puntos para ganar", en: "Points to win" }, one: { es: "punto", en: "point" }, many: { es: "puntos", en: "points" }, race: true },
  pica: { own: "meta", values: PICA_POINTS, label: { es: "Puntos para ganar", en: "Points to win" }, one: { es: "punto", en: "point" }, many: { es: "puntos", en: "points" }, race: true },
  bigmom: { own: "fiestas", values: PARTIES, label: { es: "Fiestas para ganar", en: "Parties to win" }, one: { es: "fiesta", en: "party" }, many: { es: "fiestas", en: "parties" }, race: true, none: { button: { es: "Automático", en: "Automatic" }, text: { es: "", en: "" } }, hint: { es: "Una fiesta se acaba cuando queda una sola persona. Automático: es una sola, o 3 si nada más juegan dos personas.", en: "A party ends when one person is left. Automatic: just one, or 3 when only two people play." } },
  hielo: [
    { own: "rondas", values: ICE_ROUNDS, label: { es: "Rondas", en: "Rounds" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" } },
    { own: "pisos", values: ICE_FLOORS, label: { es: "Pisos de hielo", en: "Floors of ice" }, one: { es: "piso", en: "floor" }, many: { es: "pisos", en: "floors" }, hint: { es: "Con más pisos hay más oportunidades antes de caer al mar: cada ronda dura más y el sol sale más tarde.", en: "More floors, more chances before you hit the sea: rounds last longer and the sun rises later." } },
  ],
  nieve: { own: "vidas", values: SOLDIER_LIVES, label: { es: "Golpes que aguanta un soldado", en: "Hits a soldier can take" }, one: { es: "golpe por soldado", en: "hit per soldier" }, many: { es: "golpes por soldado", en: "hits per soldier" }, none: { button: { es: "No se congelan", en: "Never freeze" }, text: { es: "los soldados no se congelan", en: "soldiers never freeze" } }, hint: { es: "Al llegar a esos golpes, el soldado se queda congelado el resto del turno. Con 1, Wapol se queda solo muy rápido.", en: "After that many hits the soldier stays frozen for the rest of the turn. With 1, Wapol is left alone very quickly." } },
  katakuri: [
    { own: "rondas", values: CLIMB_ROUNDS, label: { es: "Rondas", en: "Rounds" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" }, hint: { es: "Cada ronda dura como minuto y medio y va un poco más rápida.", en: "Each round takes about a minute and a half and is a bit faster." } },
    { own: "vidas", values: CLIMB_LIVES, label: { es: "Vidas por ronda", en: "Lives per round" }, one: { es: "vida", en: "life" }, many: { es: "vidas", en: "lives" }, none: { button: { es: "Sin límite", en: "No limit" }, text: { es: "vidas sin límite", en: "unlimited lives" } }, hint: { es: "Si la masa te traga y te queda una vida, regresas a la bandera de la mitad, o a la salida si todavía no llegabas. Con 1, quedas fuera de esa ronda.", en: "If the mochi gets you and you have a life left, you're back at the halfway flag, or at the start if you hadn't reached it. With 1, you're out for the round." } },
  ],
  nervioso: { own: "rondas", values: SLAP_ROUNDS, label: { es: "Rondas", en: "Rounds" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" }, hint: { es: "Cada ronda dura como minuto y medio; con 2 personas, menos de un minuto.", en: "Each round takes about a minute and a half; under a minute with 2 players." } },
  puertas: { own: "rondas", values: DOOR_ROUNDS, label: { es: "Rondas", en: "Rounds" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" }, hint: { es: "Cada ronda dura como medio minuto y las puertas buenas ya son otras.", en: "Each round takes about half a minute and the right doors change." } },
  ruta: [
    { own: "rondas", values: RUTA_OPTIONS.rondas, label: { es: "Rondas", en: "Rounds" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" }, hint: { es: "En cada ronda todos tiran a la vez y luego se juega un juego. Cada ronda dura como 2 minutos, con 2 personas o con 8.", en: "Each round, everyone rolls at once and then plays a game. A round takes about 2 minutes with any number of people." } },
    { own: "cortos", values: RUTA_OPTIONS.cortos, label: { es: "Solo los juegos cortos", en: "Short games only" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: { 0: { button: { es: "No", en: "No" } }, 1: { button: { es: "Sí", en: "Yes" }, text: { es: "solo juegos cortos", en: "short games only" } } }, hint: { es: "Los cortos acaban en como un minuto. Con «No» también salen los de dos minutos, como la carrera de wavers.", en: "Short ones end in about a minute. With “No”, two-minute games like the waver race can come up too." } },
    { own: "entradas", values: RUTA_OPTIONS.entradas, label: { es: "Explicar cada juego la primera vez", en: "Explain each game the first time" }, one: { es: "", en: "" }, many: { es: "", en: "" }, quiet: true, names: YES_NO, hint: { es: "Con «Sí», la primera vez que sale un juego se ve su entrada completa con la jugada de muestra. Con «No», empieza casi luego luego.", en: "With “Yes”, the first time a game comes up you see its full intro with a sample play. With “No”, it starts almost right away." } },
    { own: "ultimo", values: RUTA_OPTIONS.ultimo, label: { es: "El último lugar escoge a qué se juega", en: "Last place picks the game" }, one: { es: "", en: "" }, many: { es: "", en: "" }, quiet: true, names: YES_NO, hint: { es: "Escoge entre tres. Con «No», sale al azar.", en: "They pick one of three. With “No”, it's random." } },
    { own: "premio", values: RUTA_OPTIONS.premio, label: { es: "Un Poneglyph extra a quien ganó más juegos", en: "Bonus Poneglyph for most games won" }, one: { es: "", en: "" }, many: { es: "", en: "" }, quiet: true, names: YES_NO, hint: { es: "Se da al final, antes de decir quién ganó.", en: "Given at the end, before the winner is announced." } },
    { own: "duelos", values: RUTA_OPTIONS.duelos, label: { es: "Casillas de duelo", en: "Duel spaces" }, one: { es: "", en: "" }, many: { es: "", en: "" }, quiet: true, names: YES_NO, hint: { es: "Quien cae ahí reta a alguien a un juego de 1 contra 1 por oro, y los demás apuestan a quién gana. Como mucho uno por ronda.", en: "Whoever lands there challenges someone to a 1-on-1 game for gold while the rest pick who wins. One per round at most." } },
  ],
  memorama: [
    {
      own: "juntos",
      values: MEMORAMA_OPTIONS.juntos,
      label: { es: "¿Cómo se juega?", en: "How do you play?" },
      one: { es: "", en: "" },
      many: { es: "", en: "" },
      none: { button: { es: "Por turnos", en: "Taking turns" }, text: { es: "", en: "" } },
      names: { 1: { button: { es: "Todos a la vez", en: "Everyone at once" }, text: { es: "todos a la vez", en: "everyone at once" } } },
      hint: { es: "Por turnos es el memorama de siempre: si te sale par, sigues; si no, le toca a otra persona. Todos a la vez: nadie espera turno; la pareja es de quien voltea la segunda carta y, si fallas, esperas 2 segundos.", en: "Taking turns is the classic game: match and go again, miss and it's someone else's turn. Everyone at once: nobody waits; the pair goes to whoever flips the second card, and a miss costs you 2 seconds." },
    },
    {
      own: "tableros",
      values: MEMORAMA_OPTIONS.tableros,
      label: { es: "Cuántos tableros", en: "How many boards" },
      one: { es: "tablero", en: "board" },
      many: { es: "tableros", en: "boards" },
      none: { button: { es: "Automático", en: "Automatic" }, text: { es: "", en: "" } },
      hint: { es: "Las parejas se suman. Automático: uno por turnos (unos 2 minutos) o tres si van todos a la vez (como minuto y medio).", en: "Pairs add up. Automatic: one when taking turns (about 2 minutes), or three when everyone plays at once (about a minute and a half)." },
    },
  ],
  poker: [
    {
      own: "entrada",
      values: POKER_OPTIONS.entrada,
      label: { es: "Entrada con Berries", en: "Berry buy-in" },
      one: { es: "", en: "" },
      many: { es: "", en: "" },
      none: { button: { es: "Sin apuesta", en: "No bet" }, text: { es: "", en: "" } },
      names: Object.fromEntries(POKER_OPTIONS.entrada.filter(Boolean).map((n) => [n, { button: { es: `฿${n}`, en: `฿${n}` }, text: { es: `entrada de ฿${n}`, en: `฿${n} buy-in` } }])),
      hint: { es: "Cada quien entra con esos Berries suyos y al final se lleva los que le queden enfrente. Todos lo aceptan antes en su teléfono, con su cuenta vinculada. Sin apuesta: 100 monedas de juego, y Ohara da los Berries por lugar.", en: "Everyone enters with that many of their own Berries and keeps whatever’s left in front of them at the end. Everyone accepts on their phone first, with their linked account. No bet: 100 play coins, and Ohara gives Berries by place." },
      bet: true,
    },
    {
      own: "dura",
      values: POKER_OPTIONS.dura,
      label: { es: "Minutos de juego", en: "Minutes of play" },
      one: { es: "minuto", en: "minute" },
      many: { es: "minutos", en: "minutes" },
      none: { button: { es: "Sin límite", en: "No limit" }, text: { es: "sin límite de tiempo", en: "no time limit" } },
      hint: { es: "Al acabarse el tiempo se juega la última mano y gana quien tenga más. Si alguien se queda con todo, acaba antes.", en: "When time runs out the last hand is played and whoever has the most wins. It ends sooner if someone takes it all." },
    },
    {
      own: "vistas",
      values: POKER_OPTIONS.vistas,
      label: { es: "Cartas de todos en el stream", en: "Everyone’s cards on stream" },
      one: { es: "", en: "" },
      many: { es: "", en: "" },
      quiet: true,
      names: YES_NO,
      hint: { es: "El stream ve la mano de cada quien y su porcentaje de ganar. Quien juegue con el live abierto también las puede ver: con «No», se enseñan hasta el final de la mano.", en: "The stream sees everyone’s hand and their odds. Anyone playing with the live open can see them too: with “No”, they’re shown at the end of the hand." },
    },
  ],
  ocho: [
    { own: "rondas", values: OCHO_OPTIONS.rondas, label: { es: "Rondas", en: "Rounds" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" }, hint: { es: "Cada ronda dura como 3 minutos. Con más de una se suman puntos: 3, 2 y 1.", en: "Each round takes about 3 minutes. With more than one, points add up: 3, 2 and 1." } },
    {
      own: "cartas",
      values: OCHO_OPTIONS.cartas,
      label: { es: "Con cuántas cartas empiezan", en: "Starting cards" },
      one: { es: "carta", en: "card" },
      many: { es: "cartas", en: "cards" },
      none: { button: { es: "Automático", en: "Automatic" }, text: { es: "", en: "" } },
      hint: { es: "Automático: 7 si son dos, 5 de tres a cinco personas y 4 si son más, para que no se haga eterno.", en: "Automatic: 7 for two people, 5 for three to five and 4 for more, so it doesn’t drag on." },
    },
    { own: "acumula", values: OCHO_OPTIONS.acumula, label: { es: "Los +2 y +4 se juntan", en: "+2 and +4 stack" }, one: { es: "", en: "" }, many: { es: "", en: "" }, quiet: true, names: YES_NO, hint: { es: "A quien le cae un +2 puede contestar con otro +2 o con un +4: se suman y se los come quien ya no pueda.", en: "If you’re hit with a +2 you can answer with another +2 or a +4: they add up until someone can’t." } },
    { own: "siete", values: OCHO_OPTIONS.siete, label: { es: "El 7 cambia manos", en: "7 swaps hands" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: { 0: { button: { es: "No", en: "No" } }, 1: { button: { es: "Sí", en: "Yes" }, text: { es: "el 7 cambia manos", en: "7 swaps hands" } } }, hint: { es: "Quien echa un 7 escoge a alguien y se cambian todas sus cartas. ¡Shambles!", en: "Play a 7, pick someone and swap all your cards. Shambles!" } },
    { own: "vistas", values: OCHO_OPTIONS.vistas, label: { es: "Cartas de todos en el stream", en: "Everyone’s cards on stream" }, one: { es: "", en: "" }, many: { es: "", en: "" }, quiet: true, names: YES_NO, hint: { es: "El stream ve la mano de cada quien. Quien juegue con el live abierto también las puede ver: con «No», salen tapadas.", en: "The stream sees everyone’s hand. Anyone playing with the live open can see them too: with “No”, they’re face down." } },
  ],
  wavers: [
    { own: "pista", values: WAVERS_OPTIONS.pista, label: { es: "Pista", en: "Track" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: { 0: { button: { es: "Al azar", en: "Random" } }, 1: { button: { es: "Playa Ángel", en: "Angel Beach" }, text: { es: "Playa Ángel", en: "Angel Beach" } }, 2: { button: { es: "Upper Yard", en: "Upper Yard" }, text: { es: "Upper Yard", en: "Upper Yard" } }, 3: { button: { es: "Tormenta de Enel", en: "Enel's Storm" }, text: { es: "Tormenta de Enel", en: "Enel's Storm" } }, 4: { button: { es: "Copa: las 3", en: "Cup: all 3" }, text: { es: "copa de 3 pistas", en: "3-track cup" } } }, hint: { es: "La copa son las tres pistas seguidas, como 6 minutos: gana quien junte más puntos.", en: "The cup is all three tracks in a row, about 6 minutes: most points wins." } },
    { own: "vueltas", values: WAVERS_OPTIONS.vueltas, label: { es: "Vueltas", en: "Laps" }, one: { es: "vuelta", en: "lap" }, many: { es: "vueltas", en: "laps" }, hint: { es: "Cada vuelta dura entre 45 segundos y un minuto.", en: "Each lap takes 45 seconds to a minute." } },
    { own: "objetos", values: WAVERS_OPTIONS.objetos, label: { es: "Objetos", en: "Items" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: { 1: { button: { es: "Normales", en: "Normal" } }, 2: { button: { es: "A lo loco", en: "Crazy" }, text: { es: "objetos a lo loco", en: "crazy items" } }, 0: { button: { es: "Sin objetos", en: "None" }, text: { es: "sin objetos", en: "no items" } } }, hint: { es: "A lo loco: las cajas regresan luego luego y el frenesí sale mucho más. Sin objetos: puro manejo.", en: "Crazy: boxes come right back and frenzy is far more common. None: pure driving." } },
    { own: "traes", values: WAVERS_OPTIONS.traes, label: { es: "Objetos que se traen a la vez", en: "Items you can hold" }, one: { es: "objeto", en: "item" }, many: { es: "objetos", en: "items" }, quiet: true, hint: { es: "Cada caja da uno. Aquí se escoge cuántos se pueden guardar.", en: "Each box gives one. This is how many they can hold." } },
    { own: "frenesi", values: WAVERS_OPTIONS.frenesi, label: { es: "Frenesí", en: "Frenzy" }, one: { es: "", en: "" }, many: { es: "", en: "" }, quiet: true, names: YES_NO, hint: { es: "Quien junta tres objetos iguales los usa sin parar unos segundos.", en: "Collect three of a kind and use them non-stop for a few seconds." } },
    { own: "llena", values: WAVERS_OPTIONS.llena, label: { es: "Llenar con computadoras hasta 8", en: "Fill up to 8 with computers" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: { 1: { button: { es: "Sí", en: "Yes" } }, 0: { button: { es: "No", en: "No" }, text: { es: "sin computadoras", en: "no computers" } } }, hint: { es: "Las computadoras corren, pero no ganan: los lugares y las Berries son solo de las personas.", en: "Computers race but can't win: places and Berries are for people only." } },
    { own: "ayuda", values: WAVERS_OPTIONS.ayuda, label: { es: "Volante inteligente", en: "Smart steering" }, one: { es: "", en: "" }, many: { es: "", en: "" }, quiet: true, names: YES_NO, hint: { es: "Evita que se caigan de la pista. Cada quien lo puede apagar en su teléfono; aquí se le quita a todos.", en: "Keeps people from falling off the track. Anyone can turn it off on their phone; here it's off for everyone." } },
    { own: "espejo", values: WAVERS_OPTIONS.espejo, label: { es: "Pistas al revés", en: "Mirror tracks" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: { 0: { button: { es: "No", en: "No" } }, 1: { button: { es: "Sí", en: "Yes" }, text: { es: "en espejo", en: "mirrored" } } }, hint: { es: "La izquierda es la derecha: para quien ya se las sabe.", en: "Left is right: for people who already know them." } },
  ],
  impel: { own: "rondas", values: IMPEL_ROUNDS, label: { es: "Rondas", en: "Rounds" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" }, hint: { es: "Con 5 o 6 personas se juegan 4 como máximo; con 7 u 8, 3.", en: "With 5 or 6 people, it's 4 at most; with 7 or 8, 3." } },
  dressrosa: [
    { own: "dura", values: DRESSROSA_SECONDS, label: { es: "Segundos para buscar", en: "Seconds to seek" }, one: { es: "segundo", en: "second" }, many: { es: "segundos", en: "seconds" }, hint: { es: "Los de cada ronda. A todos les toca buscar una vez.", en: "Per round. Everyone takes a turn seeking." } },
    { own: "mapa", values: DRESSROSA_MAPS, label: { es: "Tamaño del pueblo", en: "Town size" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: DRESSROSA_MAP_NAMES, hint: { es: "Entre más chico, más fácil es encontrarlos. Automático: el centro hasta con 4 personas y completo desde 5.", en: "The smaller the town, the easier they are to find. Automatic: just the center for up to 4 people, the whole town from 5." } },
  ],
  bombas: ROUNDS,
  estampida: ROUNDS,
  coliseo: ROUNDS,
  espadas: ROUNDS,
  manotas: ROUNDS,
  boxeo: ROUNDS,
  patadas: { own: "meta", values: KICK_POINTS, label: { es: "Puntos para ganar", en: "Points to win" }, one: { es: "punto", en: "point" }, many: { es: "puntos", en: "points" }, race: true },
  futbol: { own: "dura", values: MATCH_SECONDS, label: { es: "Cuánto dura el partido", en: "Match length" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: MATCH_NAMES, hint: { es: "Si acaba empatado, sigue con gol de oro: el primero que meta gol gana.", en: "If it ends in a tie, golden goal: the next goal wins." } },
  jala: [
    ROUNDS,
    { own: "dura", values: JALA_OPTIONS.dura, label: { es: "Segundos por ronda", en: "Seconds per round" }, one: { es: "segundo", en: "second" }, many: { es: "segundos", en: "seconds" }, hint: { es: "Lo más que dura. Si un equipo cae antes, ahí se acaba. Los últimos 7 segundos sale el botón gigante y cada toque vale doble.", en: "The longest it can last. It ends sooner if a team falls. In the last 7 seconds the giant button appears and every tap counts double." }, quiet: true },
  ],
  marineford: [
    { own: "vidas", values: MARINEFORD_OPTIONS.vidas, label: { es: "Vidas", en: "Lives" }, one: { es: "vida", en: "life" }, many: { es: "vidas", en: "lives" }, hint: { es: "Cada vez que te sacan del escenario pierdes una. Con 3, una pelea dura como 3 minutos.", en: "You lose one every time you're launched off the stage. With 3, a fight takes about 3 minutes." } },
    { own: "dura", values: MARINEFORD_OPTIONS.dura, label: { es: "Cuánto dura como mucho", en: "Time limit" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: Object.fromEntries(MARINEFORD_OPTIONS.dura.map((n) => [n, { button: { es: `${n / 60} min`, en: `${n / 60} min` } }])), hint: { es: "Si se acaba, gana quien tenga más vidas. Si van iguales, muerte súbita: una vida, 150 % y el primer golpe bueno decide.", en: "When it runs out, whoever has more lives wins. If it's a tie, sudden death: one life, 150 %, and the first good hit decides it." }, quiet: true },
  ],
  sogeking: [
    { ...ROUNDS, own: "rondas", values: SOGEKING_OPTIONS.rondas },
    { own: "vidas", values: SOGEKING_OPTIONS.vidas, label: { es: "Tiros para ganar la ronda", en: "Hits to win a round" }, one: { es: "tiro gana la ronda", en: "hit wins the round" }, many: { es: "tiros ganan la ronda", en: "hits win the round" }, hint: { es: "Con 1, un solo tiro decide la ronda. Con más, cada quien tiene sus vidas.", en: "With 1, a single hit decides the round. With more, everyone has that many lives." } },
    { own: "aguante", values: SOGEKING_OPTIONS.aguante, label: { es: "Tiros que aguanta un escondite", en: "Hits each cover can take" }, one: { es: "tiro", en: "hit" }, many: { es: "tiros", en: "hits" }, none: { button: { es: "No se rompen", en: "Unbreakable" }, text: { es: "escondites que no se rompen", en: "unbreakable cover" } }, hint: { es: "Mientras menos aguanten, menos se puede quedar alguien escondido.", en: "The less they take, the less anyone can stay hidden." }, quiet: true },
    { own: "dura", values: SOGEKING_OPTIONS.dura, label: { es: "Segundos por ronda", en: "Seconds per round" }, one: { es: "segundo", en: "second" }, many: { es: "segundos", en: "seconds" }, hint: { es: "Si se acaban, se caen todos los escondites y quedan 15 segundos sin dónde taparse.", en: "When time runs out, all cover collapses and there are 15 seconds left in the open." }, quiet: true },
    { own: "lejos", values: SOGEKING_OPTIONS.lejos, label: { es: "Distancia entre las azoteas", en: "Distance between rooftops" }, one: { es: "", en: "" }, many: { es: "", en: "" }, names: { 1: { button: { es: "Cerca", en: "Close" }, text: { es: "de cerca", en: "close range" } }, 2: { button: { es: "Normal", en: "Normal" } }, 3: { button: { es: "Lejos", en: "Far" }, text: { es: "de lejos", en: "long range" } } }, hint: { es: "Más lejos, más chico se ve el rival.", en: "The farther, the smaller your rival looks." } },
  ],
  kizaru: [
    {
      own: "kizarus",
      values: KIZARU_OPTIONS.kizarus,
      label: { es: "¿Cuántos Kizarus?", en: "How many Kizarus?" },
      one: { es: "Kizaru", en: "Kizaru" },
      many: { es: "Kizarus", en: "Kizarus" },
      names: { 1: { button: { es: "1", en: "1" } }, 2: { button: { es: "2", en: "2" }, text: { es: "2 Kizarus", en: "2 Kizarus" } } },
      hint: { es: "Con dos, uno dispara de cada lado: comparten los rayos y recargan juntos. Se necesitan 4 personas o más; con menos, hay uno solo.", en: "With two, one fires from each side: they share the same shots and reload together. Needs 4 people or more; with fewer, there's just one." },
    },
    {
      own: "disparo",
      values: KIZARU_OPTIONS.disparo,
      label: { es: "¿Cómo dispara?", en: "How does he fire?" },
      one: { es: "", en: "" },
      many: { es: "", en: "" },
      names: { 1: { button: { es: "Con aviso", en: "With warning" } }, 2: { button: { es: "Al instante", en: "Instant" }, text: { es: "disparo al instante", en: "instant shots" } }, 3: { button: { es: "Los tres rayos", en: "All three" }, text: { es: "tres rayos", en: "three shots" } } },
      hint: { es: "Con aviso: la luz tarda un momento en caer y da tiempo de quitarse. Al instante: cae en cuanto dispara, pero su círculo es más chico y tarda más entre un tiro y otro. Los tres rayos: Kizaru cambia cuando quiera entre rápido, normal y uno grande que agarra mucho más y gasta 3.", en: "With warning: the light takes a moment to land, so there's time to dodge. Instant: it lands right away, but its circle is smaller and there's more time between shots. All three: Kizaru switches anytime between quick, normal and a huge one that covers much more and uses 3." },
    },
    { own: "rondas", values: KIZARU_OPTIONS.rondas, label: { es: "Rondas", en: "Rounds" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" } },
    { own: "vidas", values: KIZARU_OPTIONS.vidas, label: { es: "Vidas por ronda", en: "Lives per round" }, one: { es: "vida", en: "life" }, many: { es: "vidas", en: "lives" }, none: { button: { es: "Sin límite", en: "No limit" }, text: { es: "vidas sin límite", en: "unlimited lives" } }, hint: { es: "Las de cada quien que corre. Sin límite: a quien le da la luz vuelve a empezar las veces que haga falta.", en: "For each runner. No limit: anyone who gets hit just starts over." } },
    { own: "balas", values: KIZARU_OPTIONS.balas, label: { es: "Rayos antes de recargar", en: "Shots before reloading" }, one: { es: "rayo", en: "shot" }, many: { es: "rayos", en: "shots" }, quiet: true },
    { own: "dura", values: KIZARU_OPTIONS.dura, label: { es: "Segundos por ronda", en: "Seconds per round" }, one: { es: "segundo", en: "second" }, many: { es: "segundos", en: "seconds" }, hint: { es: "Lo más que dura. Si se llenan los lugares, se acaba antes.", en: "The longest it can last. It ends sooner if all the spots are taken." }, quiet: true },
  ],
  banaro: [
    { own: "rondas", values: BANARO_OPTIONS.rondas, label: { es: "Rondas", en: "Rounds" }, one: { es: "ronda", en: "round" }, many: { es: "rondas", en: "rounds" } },
    { own: "balas", values: BANARO_OPTIONS.balas, label: { es: "Magma antes de que se le enfríe el brazo", en: "Magma before his arm goes cold" }, one: { es: "de magma", en: "of magma" }, many: { es: "de magma", en: "of magma" }, hint: { es: "Un puño chico gasta 1 y uno gigante 3. Entre menos magma, más seguido tienen chance de subir.", en: "A small fist uses 1 and a giant one 3. The less magma he has, the more often they get to climb." }, quiet: true },
    { own: "dura", values: BANARO_OPTIONS.dura, label: { es: "Segundos por ronda", en: "Seconds per round" }, one: { es: "segundo", en: "second" }, many: { es: "segundos", en: "seconds" }, hint: { es: "Lo más que dura. Si se llenan los lugares, se acaba antes.", en: "The longest it can last. It ends sooner if all the spots are taken." }, quiet: true },
  ],
};
/** Lo que se le puede escoger a un juego: sus botones, cuál está elegido y cómo se dice («a 2 rondas», «6 cartas»). Vacío = siempre dura lo mismo. */
export function countsOf(game: GameKey, options: GameOptions, lang: keyof Text = "es") {
  return [COUNTS[game] ?? []].flat().map((count) => {
    const value = (options[game as "dice"] as unknown as Record<Count["own"], number>)[count.own];
    const named = count.names?.[value];
    const what = named ? named.text?.[lang] : !value && count.none ? count.none.text[lang] : `${value} ${(value === 1 ? count.one : count.many)[lang]}`;
    return {
      key: count.own,
      value,
      options: count.values.map((n) => ({ value: n, label: count.names?.[n]?.button[lang] ?? (!n && count.none ? count.none.button[lang] : String(n)) })),
      label: count.label[lang],
      hint: count.hint?.[lang],
      bet: count.bet ?? false,
      text: count.quiet || !what ? null : count.race && value > 1 ? `${lang === "es" ? "a" : "first to"} ${what}` : what,
      own: (n: number) => ({ [count.own]: n }) as Pick<MesaOwn, Count["own"]>,
    };
  });
}
/** En un renglón: «3 rondas · 2 vidas»; null = no hay nada que decir. */
export const countText = (game: GameKey, options: GameOptions, lang: keyof Text = "es") => countsOf(game, options, lang).flatMap((c) => c.text ?? []).join(" · ") || null;
/** Solo lo que ese juego entiende. */
export function readOwn(game: GameKey, raw: unknown): MesaOwn {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const own: MesaOwn = {
    manual: r.manual === true ? true : undefined,
    auto: isTableGame(game) && typeof r.auto === "boolean" ? r.auto : undefined,
    lives: game === "dice" ? three(r.lives) : undefined,
    cartas: game === "carta" ? three(r.cartas) : game === "mantra" ? mantraCards(r.cartas) : undefined,
    gana: game === "bombas" || game === "puente" || game === "kaido" || game === "estampida" || game === "coliseo" || game === "espadas" || game === "devuelvela" || game === "manotas" || game === "boxeo" || game === "jala" ? three(r.gana) : undefined,
    caras: game === "mueca" ? three(r.caras) : undefined,
    meta: game === "bandera" ? flagSeconds(r.meta) : game === "buggy" ? buggyCuts(r.meta) : game === "jaula" ? jaulaPoints(r.meta) : game === "sumo" ? sumoPoints(r.meta) : game === "pica" ? picaPoints(r.meta) : game === "patadas" ? kickPoints(r.meta) : undefined,
    ...(game === "marineford" ? readMarineford(r) : game === "kizaru" ? readKizaru(r) : game === "banaro" ? readBanaro(r) : game === "sogeking" ? readSogeking(r) : game === "hielo" ? { rondas: iceRounds(r.rondas), pisos: iceFloors(r.pisos) } : game === "impel" ? { rondas: impelRounds(r.rondas) } : game === "nieve" ? { vidas: soldierLives(r.vidas) } : game === "katakuri" ? { rondas: climbRounds(r.rondas), vidas: climbLives(r.vidas) } : game === "puertas" ? { rondas: doorRounds(r.rondas) } : game === "nervioso" ? { rondas: slapRounds(r.rondas) } : game === "dressrosa" ? { dura: dressrosaSeconds(r.dura), mapa: dressrosaMap(r.mapa) } : game === "futbol" ? { dura: matchSeconds(r.dura) } : game === "jala" ? readJala(r) : game === "wavers" ? readWavers(r) : game === "poker" ? readPoker(r) : game === "ocho" ? readOcho(r) : game === "memorama" ? readMemorama(r) : game === "ruta" ? readRuta(r) : {}),
    mode: game === "tren" && (r.mode === "clasico" || r.mode === "libre") ? r.mode : undefined,
    kamikaze: hasKamikaze(game) && r.kamikaze && typeof r.kamikaze === "object" ? readKamikaze(game, r.kamikaze) : undefined,
    maldad: hasMaldad(game) && typeof r.maldad === "boolean" ? r.maldad : undefined,
    lado: typeof r.lado === "boolean" ? r.lado : undefined,
    unaCamara: hasCameras(game) && typeof r.unaCamara === "boolean" ? r.unaCamara : undefined,
    fiestas: game === "bigmom" ? parties(r.fiestas) : undefined,
    esconde: hasEsconde(game) && typeof r.esconde === "boolean" ? r.esconde : undefined,
    siempre: hasSiempre(game) && typeof r.siempre === "boolean" ? r.siempre : undefined,
    quietos: hasQuietos(game) && typeof r.quietos === "boolean" ? r.quietos : undefined,
    publico: hasPublico(game) && (typeof r.publico === "boolean" || r.publico === null) ? r.publico : undefined,
    berries: Array.isArray(r.berries) ? readAmounts(game, r.berries) : undefined,
    obs: r.obs === true ? true : undefined,
    link: isRoomLink(r.link) ? r.link : undefined,
    yo: Number.isInteger(r.yo) && (r.yo as number) > 0 ? (r.yo as number) : undefined,
    torneo: r.torneo === "limpio" || r.torneo === "normal" ? r.torneo : undefined,
  };
  if (own.yo && isBossGame(game) && r.corro === true) own.corro = true;
  return Object.fromEntries(Object.entries(own).filter(([, value]) => value !== undefined)) as MesaOwn;
}
/** Cómo se juega en esa mesa: las reglas de siempre con lo suyo encima. */
export function optionsOfMesa(game: GameKey, base: GameOptions, level: GameLevel | null, own: MesaOwn): GameOptions {
  const mode = own.mode ? { ...base, tren: { ...base.tren, mode: own.mode } } : base;
  const options = level === null ? mode : withLevel(game, mode, level);
  return forTorneo(game, own.torneo, {
    ...options,
    dice: { ...options.dice, lives: own.lives ?? options.dice.lives, auto: own.auto ?? options.autos[game] ?? options.dice.auto },
    carta: { cartas: (game === "carta" && three(own.cartas)) || options.carta.cartas },
    mantra: { cartas: (game === "mantra" && mantraCards(own.cartas)) || options.mantra.cartas },
    bombas: game === "bombas" && own.gana ? { gana: own.gana } : options.bombas,
    puente: game === "puente" && own.gana ? { gana: own.gana } : options.puente,
    kaido: game === "kaido" && own.gana ? { gana: own.gana } : options.kaido,
    mueca: game === "mueca" && own.caras ? { caras: own.caras } : options.mueca,
    estampida: game === "estampida" && own.gana ? { gana: own.gana } : options.estampida,
    bandera: { meta: (game === "bandera" && flagSeconds(own.meta)) || options.bandera.meta },
    buggy: { meta: (game === "buggy" && buggyCuts(own.meta)) || options.buggy.meta },
    jaula: { meta: (game === "jaula" && jaulaPoints(own.meta)) || options.jaula.meta },
    sumo: { meta: (game === "sumo" && sumoPoints(own.meta)) || options.sumo.meta },
    bigmom: game === "bigmom" ? { fiestas: own.fiestas ?? options.bigmom.fiestas, esconde: own.esconde ?? options.bigmom.esconde } : options.bigmom,
    pica: game === "pica" ? { meta: picaPoints(own.meta) ?? options.pica.meta, siempre: own.siempre ?? options.pica.siempre } : options.pica,
    hielo: game === "hielo" ? { rondas: iceRounds(own.rondas) ?? options.hielo.rondas, pisos: iceFloors(own.pisos) ?? options.hielo.pisos } : options.hielo,
    impel: { rondas: (game === "impel" && impelRounds(own.rondas)) || options.impel.rondas },
    nieve: { vidas: (game === "nieve" ? soldierLives(own.vidas) : undefined) ?? options.nieve.vidas },
    katakuri: { rondas: (game === "katakuri" && climbRounds(own.rondas)) || options.katakuri.rondas, vidas: (game === "katakuri" ? climbLives(own.vidas) : undefined) ?? options.katakuri.vidas },
    nervioso: { rondas: (game === "nervioso" && slapRounds(own.rondas)) || options.nervioso.rondas },
    puertas: { rondas: (game === "puertas" && doorRounds(own.rondas)) || options.puertas.rondas },
    dressrosa: game === "dressrosa" ? { dura: dressrosaSeconds(own.dura) ?? options.dressrosa.dura, quietos: own.quietos ?? options.dressrosa.quietos, mapa: own.mapa ?? options.dressrosa.mapa } : options.dressrosa,
    kizaru: game === "kizaru" ? { ...options.kizaru, ...readKizaru(own as Record<string, unknown>) } : options.kizaru,
    banaro: game === "banaro" ? { ...options.banaro, ...readBanaro(own as Record<string, unknown>) } : options.banaro,
    coliseo: game === "coliseo" && own.gana ? { gana: own.gana } : options.coliseo,
    espadas: game === "espadas" && own.gana ? { gana: own.gana } : options.espadas,
    devuelvela: game === "devuelvela" && own.gana ? { gana: own.gana } : options.devuelvela,
    manotas: game === "manotas" && own.gana ? { gana: own.gana } : options.manotas,
    boxeo: game === "boxeo" && own.gana ? { gana: own.gana } : options.boxeo,
    patadas: game === "patadas" ? { meta: kickPoints(own.meta) ?? options.patadas.meta } : options.patadas,
    wavers: game === "wavers" ? { ...options.wavers, ...readWavers(own as Record<string, unknown>) } : options.wavers,
    poker: game === "poker" ? { ...options.poker, ...readPoker(own as Record<string, unknown>) } : options.poker,
    ruta: game === "ruta" ? { ...options.ruta, ...readRuta(own as Record<string, unknown>) } : options.ruta,
    ocho: game === "ocho" ? { ...options.ocho, ...readOcho(own as Record<string, unknown>) } : options.ocho,
    memorama: game === "memorama" ? { ...options.memorama, ...readMemorama(own as Record<string, unknown>) } : options.memorama,
    marineford: game === "marineford" ? { ...options.marineford, ...readMarineford(own as Record<string, unknown>) } : options.marineford,
    sogeking: game === "sogeking" ? { ...options.sogeking, ...readSogeking(own as Record<string, unknown>) } : options.sogeking,
    futbol: game === "futbol" ? { dura: matchSeconds(own.dura) ?? options.futbol.dura, publico: own.publico !== undefined ? own.publico : options.futbol.publico } : options.futbol,
    jala: game === "jala" ? { ...options.jala, ...readJala(own as Record<string, unknown>) } : options.jala,
    kamikaze: own.kamikaze && hasKamikaze(game) ? { ...options.kamikaze, [game]: own.kamikaze } : options.kamikaze,
    maldad: own.maldad !== undefined && hasMaldad(game) ? { ...options.maldad, [game]: own.maldad } : options.maldad,
    unaCamara: own.unaCamara === undefined ? options.unaCamara : { ...options.unaCamara, [game]: own.unaCamara },
    lados: own.lado === undefined ? options.lados : { ...options.lados, [game]: own.lado },
  });
}
/** En un torneo manda quien juega mejor: sin apuesta y, si así se escogió, sin Kamikaze ni Maldad, aunque las reglas de siempre los tengan prendidos. */
function forTorneo(game: GameKey, torneo: MesaOwn["torneo"], options: GameOptions): GameOptions {
  if (!torneo) return options;
  const now = sinApuesta(options);
  if (torneo === "normal") return now;
  return { ...now, ...(hasKamikaze(game) ? { kamikaze: { ...now.kamikaze, [game]: { ...now.kamikaze[game], on: false } } } : {}), ...(hasMaldad(game) ? { maldad: { ...now.maldad, [game]: false } } : {}) };
}
/**
 * Las reglas de siempre después de cambiarle algo a un juego desde una mesa o un juego rápido (dueño 2026-12-31: «todas las opciones que se modifiquen… que se queden
 * guardadas para siempre… así cualquier admin»). `own.berries` va aparte.
 */
export function optionsToSave(game: GameKey, base: GameOptions, level: GameLevel | null, { auto, ...own }: MesaOwn): GameOptions {
  const next = optionsOfMesa(game, base, level, own);
  return { ...next, dice: { ...next.dice, auto: base.dice.auto }, autos: auto === undefined ? base.autos : { ...base.autos, [game]: auto } };
}
/** Lo de una mesa que no son reglas: quién la llena y si juega el dueño. */
export const notRules = (game: GameKey, own: MesaOwn) => readOwn(game, { manual: own.manual, yo: own.yo, corro: own.corro, obs: own.obs, torneo: own.torneo });
/** Un color por lugar de la mesa (los mismos de public/juegos/motor/avatar.js). Nada de morado ni rosa: OBS recorta el magenta del overlay y se los lleva. */
export const SEAT_COLORS = ["#e23b32", "#2f7fe0", "#1fa35c", "#e08a00", "#0f9ea3", "#8f5a34", "#4c4a5c", "#83ad14"] as const;
/** El jefe, en los de uno contra todos. */
export const BOSS_COLOR = "#d4a72c";
/** De qué color se ve un lugar: el suyo; en los de parejas, el de su equipo; en los de uno contra todos, el jefe va de dorado y los demás empiezan en el primero. */
export const seatColor = (seat: { color: number; team?: Team | null; boss?: boolean | null }) =>
  seat.team != null ? TEAMS[seat.team].color : seat.boss ? BOSS_COLOR : SEAT_COLORS[Math.max(0, seat.color - (seat.boss === false ? 1 : 0))];
/** Cómo se llama un lugar de la mesa de prueba mientras no se elija a nadie. */
export const testName = (color: number) => `Jugador ${color + 1}`;

/** La ruta de la carta en el tren: qué tan difícil (lo que cambia está en RUTA de tren-clasico.js y tren-reglas.js). */
export type PrizeLevel = 1 | 2 | 3;
export const PRIZE_LEVELS: { value: PrizeLevel; label: string; hint: string }[] = [
  { value: 1, label: "Fácil", hint: "7 cruces sin chocar (Libre: 22 estorbos). La gana casi cualquiera que ya le agarró la onda." },
  { value: 2, label: "Normal", hint: "9 cruces (Libre: 32 estorbos), más rápido y con menos vista. Hay que ser bueno." },
  { value: 3, label: "Difícil", hint: "12 cruces (Libre: 44 estorbos), mucho más rápido. Solo los más rápidos." },
];
export const isPrizeLevel = (value: unknown): value is PrizeLevel => value === 1 || value === 2 || value === 3;
export const MAX_CHANCES = 3;
/** La carta que se ganó o por la que se jugó. */
export type PrizeCard = { name: string; code: string; image: string | null };

export type ChestModel = "nueva" | "primera";
export const CHEST_MODELS: { value: ChestModel; label: string }[] = [
  { value: "nueva", label: "Ohara chan nueva" },
  { value: "primera", label: "Ohara chan original" },
];
export const isChestModel = (value: unknown): value is ChestModel => value === "nueva" || value === "primera";

/** purchase = la trajo una compra · extra = la dio el dueño · gift = juego rápido sin gastar ficha · tiebreak = desempate · link = link sin usuario. */
/**
 * La sala privada de un ADMIN (dueño 2026-12-27; lib/chests/invita.ts): una `GameTable` con este `mode`. No es del live ni de la fila: no gasta
 * fichas, no da Berries, no sale en OBS (salvo que él lo prenda: `OBS_GUESTS`) y no cuenta en ninguna tabla. `STREAM_TABLES` = todas las demás de verdad.
 */
export const GUEST_MODE = "invita";
/** El link de una sala privada: uno solo para todos; cada quien escribe su nombre (lib/chests/link.ts). */
export const isRoomLink = (raw: unknown): raw is string => typeof raw === "string" && /^[A-Z0-9]{10}$/.test(raw);
export const roomLinkHref = (link: string) => `/juegos?sala=${link}`;
export const STREAM_TABLES = { test: false, mode: { not: GUEST_MODE } };
/** Las privadas que su dueño quiso sacar en OBS (`own.obs`). */
export const OBS_GUESTS = { mode: GUEST_MODE, own: { path: ["obs"], equals: true } };
/** Sin empezar, dura esto; después se olvida sola. */
export const GUEST_MS = 12 * 3600_000;

export type ChestSource = "purchase" | "extra" | "gift" | "tiebreak" | "link";
/** Se abren cuando sea, sin que la sala las llame. Una ficha se juega cuando a su mesa le toca. */
export const playsAnytime = (source: string) => source === "link" || source === "tiebreak";
export type ChestStatus = "READY" | "PLAYING" | "DONE";

/**
 * Una ronda: qué cofre tocó (0 = el de la izquierda), dónde estaba la llave y cuántos segundos lo pensó. Con cofres que se revuelven,
 * también dónde empezó la llave y los cambios (para repetirla igual).
 */
export type ChestPick = { i: number; side: number; wait: number } & Partial<ChestShuffle>;

const slot = (value: unknown) => (Number.isInteger(value) && (value as number) >= 0 && (value as number) < 4 ? (value as number) : 0);
export function readLog(value: unknown): ChestPick[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => {
    const r = (row ?? {}) as Record<string, unknown>;
    const pick: ChestPick = { i: slot(r.i), side: slot(r.side), wait: Number(r.wait) || 0 };
    if (Array.isArray(r.swaps)) {
      pick.start = slot(r.start);
      // 2 = se cambian dos · 3 = rotan tres · 4 = dos parejas a la vez (ver ChestSwap).
      pick.swaps = (r.swaps as unknown[]).filter((s): s is unknown[] => Array.isArray(s) && s.length >= 2 && s.length <= 4).map((s) => s.map(slot));
      pick.dur = Number(r.dur) || 400;
    }
    return pick;
  });
}

// Sin 0/O, 1/I/L: se dictan y se escriben sin confundirse.
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_LENGTH = 8;
export const normalizeCode = (raw: unknown) => {
  const code = String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === CODE_LENGTH ? code : null;
};

/** Entrar desde el chat de Palmstreet (lib/chests/door.ts). */
export const DOOR_COMMAND = "!jugar";
export const DOOR_CODE_RE = /^\s*!\s*jugar\s*#?\s*(\d{4})(?!\d)/i;

/** La página de cada juego (public/juegos/): jugar con un código, ver una partida (Studio) o probar sin guardar. */
const page = (game: GameKey) => `/juegos/${game}/index.html`;
/** Una mesa: `token` dice quién juega o que solo mira (lib/chests/room.ts). */
export const tableHref = (game: GameKey, token: string) => `${page(game)}#m=${token}`;
export const playHref = (play: { game: GameKey; code: string }) => `${page(play.game)}#c=${play.code}`;
export const watchHref = (play: { game: GameKey; id: number }) => `${page(play.game)}#ver=${play.id}`;
export const diceDemoHref = (options: DiceOptions, watch = false) => `${page("dice")}#prueba=1&modo=${options.mode}&vidas=${options.lives}${watch ? "&ver=1&bucle=1" : ""}`;
/** Uno contra todos, contra la computadora (dueño 2026-12-29: «ni de elegir jugar contra las computadoras no siendo Kizaru»): si él es el jefe y cuántos van en su contra. */
export type DemoRole = { boss: boolean; against: number };
const BOTS = ["@luna", "@roy", "@ana", "@beto", "@max", "@sofi", "@leo", "@nico"];
/** Con dos Kizarus, el otro (o los dos) es una computadora. */
const demoBosses = (game: GameKey, options: GameOptions) => bossesIn(game, options, FOR_TWO);
/** Cuántos pueden ir contra el jefe. */
export const againstOf = (game: GameKey, options: GameOptions) => {
  const bosses = demoBosses(game, options);
  return sizesOf(game).filter((n) => bosses === 1 || n >= FOR_TWO).map((n) => n - bosses);
};
/** Los que de verdad van en contra: al cambiar cuántos Kizarus son, los que escogió pueden ya no caber. */
export const againstNow = (game: GameKey, options: GameOptions, { against }: DemoRole) => {
  const all = againstOf(game, options);
  return Math.min(all.at(-1)!, Math.max(all[0], against));
};
const roleHash = (game: GameKey, options: GameOptions, role: DemoRole) => {
  const bosses = demoBosses(game, options);
  const chiefs = [...(role.boss ? ["@tu"] : []), "@Compu", "@Compu 2"].slice(0, bosses);
  return `&yo=${role.boss ? 1 : bosses + 1}&a=${encodeURIComponent([...chiefs, ...(role.boss ? [] : ["@tu"]), ...BOTS].slice(0, againstNow(game, options, role) + bosses).join())}`;
};
/** Un juego de mesa en este aparato, contra los demás que juegan solos (`watch` = juegan todos solos, en bucle: la muestra de Studio). */
export const tableDemoHref = (game: GameKey, options: GameOptions, watch = false, role?: DemoRole) =>
  (game === "dice" ? diceDemoHref(options.dice, watch) : `${page(game)}#prueba=1&d=${options.levels[game]}${game === "coliseo" || game === "espadas" || game === "devuelvela" || game === "manotas" || game === "boxeo" || game === "bombas" || game === "puente" || game === "kaido" || game === "estampida" ? `&g=${options[game].gana}` : game === "carta" ? `&c=${options.carta.cartas}` : game === "mantra" ? `&n=${options.mantra.cartas}` : game === "mueca" ? `&n=${options.mueca.caras}` : game === "bandera" || game === "buggy" || game === "jaula" || game === "sumo" || game === "pica" || game === "patadas" ? `&meta=${options[game].meta}` : game === "bigmom" ? `&f=${options.bigmom.fiestas}${options.bigmom.esconde ? "" : "&esconde=0"}` : game === "hielo" ? `&n=${options.hielo.rondas}&p=${options.hielo.pisos}` : game === "impel" ? `&r=${options.impel.rondas}` : game === "nieve" ? `&vidas=${options.nieve.vidas}` : game === "katakuri" ? `&rondas=${options.katakuri.rondas}&vidas=${options.katakuri.vidas}` : game === "puertas" ? `&rondas=${options.puertas.rondas}` : game === "nervioso" ? `&rondas=${options.nervioso.rondas}` : game === "dressrosa" ? `&dura=${options.dressrosa.dura}${options.dressrosa.quietos ? "&quietos=1" : ""}&mapa=${options.dressrosa.mapa}` : game === "kizaru" ? `&${new URLSearchParams(Object.keys(KIZARU_OPTIONS).map((k) => [k, String(options.kizaru[k as KizaruKey])]))}` : game === "banaro" ? `&${new URLSearchParams(Object.keys(BANARO_OPTIONS).map((k) => [k, String(options.banaro[k as BanaroKey])]))}` : game === "futbol" ? `&dura=${options.futbol.dura}&publico=${publicoOn(options) ? 1 : 0}` : game === "jala" ? `&g=${options.jala.gana}&dura=${options.jala.dura}` : game === "marineford" ? `&vidas=${options.marineford.vidas}&dura=${options.marineford.dura}` : game === "sogeking" ? `&${new URLSearchParams(Object.keys(SOGEKING_OPTIONS).map((k) => [k, String(options.sogeking[k as SogekingKey])]))}` : game === "wavers" ? `&${new URLSearchParams(Object.keys(WAVERS_OPTIONS).map((k) => [k, String(options.wavers[k as WaversKey])]))}` : game === "poker" ? `&dura=${options.poker.dura}&vistas=${options.poker.vistas}` : game === "ocho" ? `&${new URLSearchParams(Object.keys(OCHO_OPTIONS).map((k) => [k, String(options.ocho[k as OchoKey])]))}` : game === "memorama" ? `&juntos=${options.memorama.juntos}&tab=${options.memorama.tableros}` : game === "ruta" ? `&r=${options.ruta.rondas}&c=${options.ruta.cortos}&e=${options.ruta.entradas}&ultimo=${options.ruta.ultimo}&premio=${options.ruta.premio}&duelos=${options.ruta.duelos}` : ""}${watch ? "&ver=1&bucle=1" : ""}`) +
  (hasKamikaze(game) ? `&k=${options.kamikaze[game].on ? options.kamikaze[game].sec : 0}` : "") +
  (hasMaldad(game) ? (options.maldad[game] ? "&mal=1" : MALDAD_ON.includes(game) ? "&mal=0" : "") : "") +
  (camerasOf(game, options) === 1 ? "&camaras=1" : "") +
  (hasSiempre(game) && !options[game].siempre ? "&siempre=0" : "") +
  (ladoOf(game, options) ? "&lado=1" : "") +
  (role && isBossGame(game) ? roleHash(game, options, role) : "");
/** «Ver en OBS» de /juegos: a quiénes se ve jugar. El primero trae un nombre largo a propósito: así se ve si cabe. */
const STAGE_NAMES = ["@capitan_del_norte_99", "@luna", "@roy", "@anita_colecciona", "@beto", "@max", "@sofi", "@leo", "@nico"];
/** Sus pruebas siempre son de 4. */
const ALWAYS_FOUR: GameKey[] = ["dice", "domino", "cuerda", "haki", "lluvia"];
/** Estos 1 contra 1 reciben los nombres en `a` y `b`. */
const NAMES_APART: GameKey[] = ["coliseo", "espadas", "devuelvela", "manotas", "boxeo", "patadas"];
/** Su prueba no se puede empezar sin la entrada. */
const ALWAYS_INTRO: GameKey[] = [...ALWAYS_FOUR, "carta", "bombas"];
export const canSkipIntro = (game: GameKey) => isTableGame(game) && !ALWAYS_INTRO.includes(game);
/** Con cuánta gente se puede ver (una sola opción = no se escoge). */
export const stageSizes = (game: GameKey, options: GameOptions) => (ALWAYS_FOUR.includes(game) ? [4] : sizesOf(game).filter((n) => demoBosses(game, options) < 2 || n >= FOR_TWO));
export const stageNames = (n: number) => STAGE_NAMES.slice(0, n);
/** La misma partida que sale en OBS, jugada por computadoras y en bucle. `obs` = sin botones, en español y solo con efectos, como en el stream. */
export const stageHref = (game: GameKey, options: GameOptions, people: number, intro: boolean) => {
  const names = stageNames(people);
  const all = `&a=${encodeURIComponent(names.join())}`;
  const who = ALWAYS_FOUR.includes(game) ? "" : game === "carta" || game === "bombas" ? `${all}&n=${people}` : NAMES_APART.includes(game) ? `&a=${encodeURIComponent(names[0])}&b=${encodeURIComponent(names[1])}` : all;
  return `${tableDemoHref(game, options, true)}&obs=muestra&s=1${who}${intro || !canSkipIntro(game) ? "" : "&ya=1"}`;
};
/** Probar sin guardar un juego de una persona; `route` = qué tan difícil es la vía dorada del tren. */
export const demoHref = (game: GameKey, model: ChestModel, route: PrizeLevel, options: GameOptions) =>
  `${page(game)}#prueba=1&d=${levelOf(game, options)}${game === "tren" ? `&n=${route}&modo=${options.tren.mode}` : game === "cofres" ? `&m=${model}` : ""}${ladoOf(game, options) ? "&lado=1" : ""}`;

/** Fichas por unidad: una por sobre («(3 Sobres) …» = 3); lo demás, 1. «OP18 Sobre» no son 18. */
export function playsPerUnit(productName: string) {
  const packs = Number(/(?:^|\()\s*(\d{1,2})\s*sobres?\b/i.exec(productName)?.[1] ?? 1);
  return Math.min(10, Math.max(1, packs));
}
/** Cuánto dura guardada una ficha. */
export const FICHA_DAYS = 30;
export const fichaEnds = (createdAt: Date) => new Date(createdAt.getTime() + FICHA_DAYS * 24 * 3600_000);
/** El mismo producto aunque cambien mayúsculas o espacios. */
export const productKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
/**
 * ¿Este producto da ficha? (dueño 2026-12-27): los que dicen «sobre» o «ficha»; los demás («EB05», «OP18»…) si él los prende en
 * Studio → Juegos → Fichas (`products`). Mystery Pack nunca, salvo que lo prenda.
 */
export function givesFicha(productName: string, products: Record<string, boolean> = {}) {
  const key = productKey(productName);
  return products[key] ?? (/sobre|ficha/.test(key) && !/m[iy]ster/.test(key));
}

/** Sigue con la página abierta (los cofres laten cada 15 s; el tren, cada segundo). */
export const PLAYING_NOW_MS = 40_000;
export const isPlayingNow = (play: { status: string; seenAt: string | Date | null }, now = Date.now()) =>
  play.status === "PLAYING" && Boolean(play.seenAt) && now - new Date(play.seenAt!).getTime() < PLAYING_NOW_MS;

export type RankablePlay = { customerId: number; source: string; status: string; keys: number; createdAt: string | Date };
export type ChestRow<P> = {
  customerId: number;
  /** Lugar (los empatados comparten); null = todavía no juega. */
  place: number | null;
  /** Su mejor partida (sin desempates); null = no ha jugado ninguna. */
  best: number | null;
  /** Desempates en orden: cofres, o null si falta jugarlo. */
  tiebreaks: (number | null)[];
  /** Partidas sin terminar. */
  pending: number;
  plays: P[];
};

const at = (list: (number | null)[], i: number) => list[i] ?? -1;
function compare(a: { best: number | null; tiebreaks: (number | null)[] }, b: { best: number | null; tiebreaks: (number | null)[] }) {
  const diff = (b.best ?? -1) - (a.best ?? -1);
  if (diff) return diff;
  for (let i = 0; i < Math.max(a.tiebreaks.length, b.tiebreaks.length); i += 1) {
    const d = at(b.tiebreaks, i) - at(a.tiebreaks, i);
    if (d) return d;
  }
  return 0;
}

/** Tabla de un live (partidas de UN juego): una fila por persona con su mejor partida. */
export function rankPlays<P extends RankablePlay>(plays: P[]) {
  const byCustomer = new Map<number, P[]>();
  for (const play of [...plays].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))) {
    const list = byCustomer.get(play.customerId);
    if (list) list.push(play);
    else byCustomer.set(play.customerId, [play]);
  }
  const rows: ChestRow<P>[] = Array.from(byCustomer, ([customerId, list]) => {
    const played = list.filter((p) => p.source !== "tiebreak" && p.status !== "READY");
    return {
      customerId,
      place: null,
      best: played.length ? Math.max(...played.map((p) => p.keys)) : null,
      tiebreaks: list.filter((p) => p.source === "tiebreak").map((p) => (p.status === "READY" ? null : p.keys)),
      pending: list.filter((p) => p.status !== "DONE").length,
      plays: list,
    };
  }).sort(compare);
  rows.forEach((row, i) => {
    if (!row.best) return; // sin cofres no hay lugar
    row.place = i && compare(rows[i - 1], row) === 0 ? rows[i - 1].place : i + 1;
  });

  const top = rows.filter((row) => row.place === 1 && (row.best ?? 0) > 0);
  const pending = rows.reduce((sum, row) => sum + row.pending, 0);
  return {
    rows,
    pending,
    /** Empatados en 1.er lugar (vacío = no hay empate). Con un desempate sin jugar todavía no se vuelve a ofrecer. */
    tied: top.length > 1 ? top : [],
    /** Solo cuando ya nadie tiene partidas por jugar. */
    winner: top.length === 1 && !pending ? top[0] : null,
  };
}

// ─── En OBS ───────────────────────────────────────────────────────────────

export const CHESTS_SCENE_ID = "chests";
/** El lienzo del overlay y la zona que Palmstreet nunca tapa (components/live-overlay/overlayTheme.ts). */
export const OVERLAY_SIZE = { width: 710, height: 1265 } as const;
/** Dónde y de qué tamaño se ven los juegos en el stream, en píxeles del overlay (dueño 2026-12-25: elegir tamaño y arrastrar). */
export type GameBox = { x: number; y: number; width: number; height: number };
export const GAME_BOX_MIN = { width: 260, height: 200 } as const;
export const DEFAULT_GAME_BOX: GameBox = { x: 82, y: 240, width: 526, height: 402 };
export const GAME_BOXES: { label: string; en: string; box: GameBox }[] = [
  { label: "Zona segura", en: "Safe area", box: DEFAULT_GAME_BOX },
  { label: "Más grande", en: "Bigger", box: { x: 20, y: 200, width: 664, height: 560 } },
  { label: "Vertical", en: "Tall", box: { x: 105, y: 190, width: 500, height: 800 } },
  { label: "Abajo", en: "Lower", box: { x: 82, y: 700, width: 526, height: 402 } },
  { label: "Completa", en: "Full screen", box: { x: 0, y: 0, width: 710, height: 1265 } },
];
export function fitGameBox(raw: unknown): GameBox {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const read = (key: keyof GameBox) => (typeof r[key] === "number" && Number.isFinite(r[key]) ? Math.round(r[key] as number) : DEFAULT_GAME_BOX[key]);
  const width = Math.min(OVERLAY_SIZE.width, Math.max(GAME_BOX_MIN.width, read("width")));
  const height = Math.min(OVERLAY_SIZE.height, Math.max(GAME_BOX_MIN.height, read("height")));
  return { width, height, x: Math.min(OVERLAY_SIZE.width - width, Math.max(0, read("x"))), y: Math.min(OVERLAY_SIZE.height - height, Math.max(0, read("y"))) };
}
/** Con qué se arma «Ver en OBS» (lib/chests/obs.ts). `replays`: los de una persona, su última partida. */
export type StagePreview = { box: GameBox; replays: Partial<Record<GameKey, string | null>> };
/** Lo que guarda la escena "chests" del overlay (`visible` = hay una partida puesta). */
export type ChestsOnAir = {
  /** Sigue a la sala: el juego sale solo al empezar y se quita al terminar. */
  follow: boolean;
  sound: boolean;
  box: GameBox;
  playId: number | null;
  /** Una mesa: su id y la llave para mirarla. */
  tableId: number | null;
  watch: string | null;
  game: GameKey;
  name: string;
  /** Ya se está cargando, pero no se ve: la mesa todavía no empieza. */
  hold: boolean;
  /** A quién sigue la cámara. */
  cam: ObsCam;
  /** Cuántas cámaras, en los juegos que pueden llevar dos: las de esa mesa, o lo que se escogió a media partida. */
  cams: 1 | 2;
  /** De qué mesa es la persona que se escogió. */
  camTable: number | null;
  /** Juegos con secretos: con esto la sala le enseña a OBS lo que ve esa persona. */
  camKey: string | null;
};
/** Solo (lo que toca en cada juego), una o dos cámaras que escogen solas, todo desde arriba o una persona de esa mesa, por su color. */
export type ObsCam = "auto" | "una" | "dos" | "arriba" | number;
/** Lo que se le dice al juego (public/juegos/motor/sigue.js). */
export const camMessage = (cam: ObsCam, cams: 1 | 2, key: string | null) => ({ camara: cam === "una" || cam === "dos" ? "auto" : cam, camaras: cam === "una" ? 1 : cam === "dos" ? 2 : cams, llave: key });
/** Lo escogido, en esa mesa: una persona solo vale en la suya. */
export const camIn = (onAir: Pick<ChestsOnAir, "cam" | "camTable">, tableId: number | null): ObsCam => (typeof onAir.cam === "number" && onAir.camTable !== tableId ? "auto" : onAir.cam);
export function readOnAir(raw: unknown): ChestsOnAir {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const id = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : null);
  return {
    follow: r.follow !== false,
    sound: r.sound !== false,
    box: fitGameBox(r.box),
    playId: id(r.playId),
    tableId: id(r.tableId),
    watch: typeof r.watch === "string" ? r.watch : null,
    game: gameOf(r.game),
    name: typeof r.name === "string" ? r.name : "",
    hold: r.hold === true,
    cam: r.cam === "arriba" || (Number.isInteger(r.cam) && (r.cam as number) >= 0) ? (r.cam as ObsCam) : "auto",
    cams: r.cams === 1 ? 1 : 2,
    camTable: id(r.camTable),
    camKey: typeof r.camKey === "string" ? r.camKey : null,
  };
}
/** El aviso de los juegos en el stream (lib/chests/notice.ts): la invitación a entrar o «¿Quién juega?». */
export const GAME_NOTICE_SCENE_ID = "gamecall";
export const SALA_URL = "oharatcg.com/jugar";
export type GameNoticeOnAir = {
  /** El dueño lo dejó puesto. */
  pinned: boolean;
  /** Un juego rápido para los más rápidos: cuántos lugares quedan. Sale solo mientras haya. */
  offer: { game: GameKey; left: number; size: number } | null;
};
export function readNotice(raw: unknown): GameNoticeOnAir {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const offer = (r.offer && typeof r.offer === "object" ? r.offer : null) as Record<string, unknown> | null;
  return { pinned: r.pinned === true, offer: offer && isGameKey(offer.game) ? { game: offer.game, left: Number(offer.left) || 0, size: Number(offer.size) || 1 } : null };
}
/**
 * La sala en el stream (dueño 2026-12-28: «quiénes están conectados, quiénes faltan… para que el stream sepa»): la mesa que sigue, quién espera
 * adentro y quién tiene ficha y no ha entrado.
 */
export const SALA_SCENE_ID = "gameroom";
export type RoomPerson = { id: number; name: string; avatarUrl: string | null };
export type RoomOnStream = {
  number: number;
  game: GameKey;
  size: number;
  /** Un juego rápido para los más rápidos. */
  quick: boolean;
  /** Los lugares vacíos: los toma quien entre, o los escoge Ohara. */
  open: boolean;
  /** `here`: adentro; "away" = se salió hace un momento; null = no ha llegado. */
  seats: (RoomPerson & { color: number; team?: Team | null; boss?: boolean; here: "here" | "away" | null })[];
  /** Adentro, sin lugar en esta mesa. */
  waiting: RoomPerson[];
  /** Con ficha y sin entrar: primero los que compraron en este live. */
  missing: RoomPerson[];
  /** Cuántos son en total (las listas traen los primeros). */
  waitingCount: number;
  missingCount: number;
};
/** `pinned` = el dueño la dejó puesta. */
export type SalaOnAir = { pinned: boolean; room: RoomOnStream | null };
/** Lo guarda y lo lee solo Ohara. */
export function readSalaOnAir(raw: unknown): SalaOnAir {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<SalaOnAir>;
  return { pinned: r.pinned === true, room: r.room && isGameKey(r.room.game) ? r.room : null };
}
/** Los resultados en el stream (dueño 2026-12-29: «una forma de poner rápido los resultados de la mesa de ese día»; lib/chests/results.ts). */
export const RESULTS_SCENE_ID = "gameresults";
export type TableResult = {
  id: number;
  number: number;
  game: GameKey;
  /** Cuándo terminó. */
  at: string;
  /** Del primero al último; en los de parejas, los dos que ganan van en el lugar 1. */
  people: (RoomPerson & { color: number; team?: Team; boss?: boolean; place: number; score: number })[];
};
/** `show`: el id de una mesa, "all" = todas las de ese día (solo quién ganó) o null = no está puesto. `at` = desde cuándo. */
export type ResultsOnAir = { show: number | "all" | null; at: string; title: string; tables: TableResult[] };
/** Lo guarda y lo lee solo Ohara. */
export function readResults(raw: unknown): ResultsOnAir {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ResultsOnAir>;
  return { show: r.show === "all" || typeof r.show === "number" ? r.show : null, at: r.at ?? "", title: r.title ?? "", tables: (r.tables ?? []).filter((t) => isGameKey(t.game) && t.people.length > 0) };
}
/** El juego dentro del overlay: sin botones, avisa cuando está listo y cuando terminó. */
export const obsHref = (token: string, onAir: Pick<ChestsOnAir, "playId" | "tableId" | "watch" | "game" | "sound">) =>
  `${onAir.tableId ? tableHref(onAir.game, onAir.watch ?? "") : `${page(onAir.game)}#ver=${onAir.playId}`}&obs=${encodeURIComponent(token)}${onAir.sound ? "&s=1" : ""}`;
