/**
 * Las computadoras de una mesa (dueño 2026-12-29: «si creo una lobby, poder poner computadoras»): juegan aquí, en la sala, con las mismas jugadas que un
 * teléfono y las mismas que en la prueba de cada juego. Un juego nuevo = su `crearBots` (public/juegos/motor/computadora.js) y su renglón aquí.
 */
import * as dice from "../../public/juegos/dice/dice-bot.js";
import * as domino from "../../public/juegos/domino/domino-bot.js";
import * as lluvia from "../../public/juegos/lluvia/lluvia-bot.js";
import * as haki from "../../public/juegos/haki/haki-bot.js";
import * as cuerda from "../../public/juegos/cuerda/cuerda-bot.js";
import * as carta from "../../public/juegos/carta/carta-bot.js";
import * as bombas from "../../public/juegos/bombas/bombas-bot.js";
import * as mantra from "../../public/juegos/mantra/mantra-bot.js";
import * as puente from "../../public/juegos/puente/puente-bot.js";
import * as kaido from "../../public/juegos/kaido/kaido-bot.js";
import * as caceria from "../../public/juegos/caceria/caceria-bot.js";
import * as saqueo from "../../public/juegos/saqueo/saqueo-bot.js";
import * as foto from "../../public/juegos/foto/foto-bot.js";
import * as hancock from "../../public/juegos/hancock/hancock-bot.js";
import * as nieve from "../../public/juegos/nieve/nieve-bot.js";
import * as mueca from "../../public/juegos/mueca/mueca-bot.js";
import * as colores from "../../public/juegos/colores/colores-bot.js";
import * as castillo from "../../public/juegos/castillo/castillo-bot.js";
import * as banquete from "../../public/juegos/banquete/banquete-bot.js";
import * as pajaros from "../../public/juegos/pajaros/pajaros-bot.js";
import * as bandera from "../../public/juegos/bandera/bandera-bot.js";
import * as buggy from "../../public/juegos/buggy/buggy-bot.js";
import * as jaula from "../../public/juegos/jaula/jaula-bot.js";
import * as sumo from "../../public/juegos/sumo/sumo-bot.js";
import * as pica from "../../public/juegos/pica/pica-bot.js";
import * as bigmom from "../../public/juegos/bigmom/bigmom-bot.js";
import * as memorama from "../../public/juegos/memorama/memorama-bot.js";
import * as hielo from "../../public/juegos/hielo/hielo-bot.js";
import * as impel from "../../public/juegos/impel/impel-bot.js";
import * as katakuri from "../../public/juegos/katakuri/katakuri-bot.js";
import * as puertas from "../../public/juegos/puertas/puertas-bot.js";
import * as marineford from "../../public/juegos/marineford/marineford-bot.js";
import * as nervioso from "../../public/juegos/nervioso/nervioso-bot.js";
import * as wavers from "../../public/juegos/wavers/wavers-bot.js";
import * as poker from "../../public/juegos/poker/poker-bot.js";
import * as ocho from "../../public/juegos/ocho/ocho-bot.js";
import * as plaga from "../../public/juegos/plaga/plaga-bot.js";
import * as crocodile from "../../public/juegos/crocodile/crocodile-bot.js";
import * as estampida from "../../public/juegos/estampida/estampida-bot.js";
import * as libro from "../../public/juegos/libro/libro-bot.js";
import * as coliseo from "../../public/juegos/coliseo/coliseo-bot.js";
import * as espadas from "../../public/juegos/espadas/espadas-bot.js";
import * as devuelvela from "../../public/juegos/devuelvela/devuelvela-bot.js";
import * as manotas from "../../public/juegos/manotas/manotas-bot.js";
import * as boxeo from "../../public/juegos/boxeo/boxeo-bot.js";
import * as patadas from "../../public/juegos/patadas/patadas-bot.js";
import * as sogeking from "../../public/juegos/sogeking/sogeking-bot.js";
import * as corte from "../../public/juegos/corte/corte-bot.js";
import * as futbol from "../../public/juegos/futbol/futbol-bot.js";
import * as jala from "../../public/juegos/jala/jala-bot.js";
import * as imu from "../../public/juegos/imu/imu-bot.js";
import * as dressrosa from "../../public/juegos/dressrosa/dressrosa-bot.js";
import * as kizaru from "../../public/juegos/kizaru/kizaru-bot.js";
import * as banaro from "../../public/juegos/banaro/banaro-bot.js";
import { conBots } from "../../public/juegos/ruta/ruta-bot.js";
import { relleno } from "../../public/juegos/wavers/wavers-reglas.js";

/** Juega un ratito por todas: `juega(lugar, jugada)` regresa si valió. */
export type Paso = (state: any, now: number, juega: (seat: number, data: any) => boolean) => void;
export const COMPUTADORAS: Record<string, (lugares: number[]) => Paso> = Object.fromEntries(
  Object.entries({ dice, domino, lluvia, haki, cuerda, carta, bombas, mantra, puente, kaido, caceria, saqueo, foto, hancock, nieve, mueca, colores, castillo, banquete, pajaros, bandera, buggy, jaula, sumo, pica, bigmom, memorama, hielo, impel, katakuri, puertas, plaga, crocodile, estampida, libro, coliseo, espadas, devuelvela, manotas, boxeo, patadas, sogeking, corte, futbol, jala, imu, kizaru, banaro, dressrosa, wavers, poker, ocho, nervioso, marineford }).map(([game, bot]) => [game, (bot as { crearBots: (lugares: number[]) => Paso }).crearBots]),
);
// En el tablero, cada juego de la ronda lo juega la computadora de ese juego.
COMPUTADORAS.ruta = conBots(COMPUTADORAS, { wavers: { relleno } }) as (lugares: number[]) => Paso;
