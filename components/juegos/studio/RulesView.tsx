"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Heart, Play } from "lucide-react";
import { useTyping } from "@/components/juegos/studio/parts";
import { useSetup } from "@/components/juegos/studio/useSetup";
import { StudioBanner, StudioButton, StudioCard, StudioCardHeader, StudioChips, StudioField, StudioInput } from "@/components/studio/ui";
import type { ChestSettings } from "@/lib/chests";
import { CAMERAS, cameraHint, camerasOf, hasCameras, SOLDIER_LIVES, BUGGY_CUTS, ESCONDE, PARTIES, DRESSROSA_MAPS, DRESSROSA_SECONDS, entradaOf, PUBLICO, QUIETOS, SIEMPRE, ICE_FLOORS, ICE_ROUNDS, CHEST_MODELS, FLAG_SECONDS, GAMES, GAME_KEYS, JAULA_POINTS, SUMO_POINTS, PICA_POINTS, KICK_POINTS, IMPEL_ROUNDS, CLIMB_LIVES, CLIMB_ROUNDS, DOOR_ROUNDS, SLAP_ROUNDS, MALDADES, MANTRA_CARDS, MATCH_SECONDS, MAX_BERRIES, TREN_MODES, berryLabels, bossesIn, demoHref, hasKamikaze, hasMaldad, isTableGame, isBossGame, bossName, countsOf, isTeamGame, kamikazeMax, ladoOf, ladoText, levelOf, levelsOf, publicoOn, publicoTo, tableDemoHref, withLevel, type DiceOptions, type GameKey, type GameLevel, type Kamikaze, type KamikazeGame, type MaldadGame } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Lo que dura «El hielo de Aokiji» con la entrada, redondeado a medios minutos (medido en Normal). */
const iceTime = (rondas: number, pisos: 3 | 4 | 5) => {
  const half = Math.round((15 + rondas * { 3: 36, 4: 46, 5: 54 }[pisos]) / 30);
  return `unos ${half >> 1} minutos${half % 2 ? " y medio" : ""}`.replace("unos 1 minutos", "un minuto");
};

/**
 * Las reglas de un juego (dueño 2026-12-25; misma forma para todos desde 2026-12-26): Dificultad → Cómo se juega (lo propio del juego) →
 * Kamikaze (los de mesa) → Maldad (los que la tienen) → Berries. Todo se guarda solo.
 */
export function RulesView({ game }: { game: GameKey }) {
  const { setup, error, save } = useSetup();
  const [demo, setDemo] = useState<string | null>(null);
  if (!setup) return error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />;

  const { settings } = setup;
  const dice = settings.options.dice;
  const setDice = (patch: Partial<DiceOptions>) => void save({ options: { ...settings.options, dice: { ...dice, ...patch } } });
  const alone = settings.options.autos[game] ?? dice.auto;
  const setAlone = (on: boolean) => void save({ options: { ...settings.options, autos: { ...settings.options.autos, [game]: on } } });
  const level = levelOf(game, settings.options);
  const setLevel = (next: GameLevel) => void save({ options: withLevel(game, settings.options, next) });
  const levels = levelsOf(game, settings.options);
  const tren = settings.options.tren;

  const start = (
    <Choice label="¿Cuándo empieza?" columns="grid-cols-1 sm:grid-cols-2">
      <Option active={!alone} title="Cuando yo diga" hint="Entran y esperan a que presiones «Empezar»." onClick={() => setAlone(false)} />
      <Option active={alone} title="Sola" hint="En cuanto ya entraron todos los de la mesa." onClick={() => setAlone(true)} />
    </Choice>
  );

  return (
    <>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-[18px]">
          <StudioCard>
            <StudioCardHeader title={game === "tren" ? `Dificultad · ${TREN_MODES.find((m) => m.value === tren.mode)?.label}` : "Dificultad"} description={isTableGame(game) ? "La que usan todas tus mesas de este juego." : "Vale para las partidas que empiecen después."} />
            <div className="p-4">
              <Choice label="Qué tan difícil" columns={levels.length > 4 ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-5" : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"}>
                {levels.map((option) => (
                  <Option key={option.value} active={level === option.value} title={option.label} hint={option.hint} onClick={() => setLevel(option.value)} />
                ))}
              </Choice>
            </div>
          </StudioCard>
          <StudioCard>
            <StudioCardHeader title="Cómo se juega" />
            <div className="flex flex-col gap-5 p-4">
              {game === "dice" ? (
                <>
                  <Choice label="Corazones de cada quien" columns="grid-cols-3">
                    {([1, 2, 3] as const).map((lives) => (
                      <Option
                        key={lives}
                        active={dice.lives === lives}
                        title={
                          <span className="flex items-center gap-1.5" aria-label={lives === 1 ? "1 corazón" : `${lives} corazones`}>
                            {lives}
                            <span className="flex">
                              {Array.from({ length: lives }, (_, i) => (
                                <Heart key={i} className="h-4 w-4 fill-st-live-dot text-st-live-dot" />
                              ))}
                            </span>
                          </span>
                        }
                        hint={lives === 1 ? "Al primer error, fuera." : lives === 2 ? "Se perdona uno." : "Se perdonan dos."}
                        onClick={() => setDice({ lives })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si empatan:</b> los que cayeron en la misma ronda juegan otra vez solo ellos, desde el principio y con sus corazones completos, hasta que quede uno.
                  </p>
                </>
              ) : game === "domino" ? (
                <>
                  <p className="text-sm text-st-text">
                    10 segundos: cada toque planta un cartel de SE BUSCA. Nadie ve los números mientras toca; al final las filas caen como dominó, se cuentan y gana la más larga. Hay un tope de 16 toques por segundo para que un botón turbo no gane por mucho.
                  </p>
                  {start}
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> juegan 5 segundos más solo ellos, hasta 3 veces.
                  </p>
                </>
              ) : game === "lluvia" ? (
                <>
                  <p className="text-sm text-st-text">
                    A las cuatro les cae lo mismo y cada tesoro vale 1. Nunca caen dos a la vez: se puede atrapar todo («¡Perfecto!»). La bomba quita 5 y marea un momento. Se acaba cuando cae el último tesoro (70 a 150 según la dificultad, menos de 1 min).
                  </p>
                  {start}
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> juegan un desempate de 20 segundos solo ellos, hasta 3 veces.
                  </p>
                </>
              ) : game === "haki" ? (
                <>
                  <p className="text-sm text-st-text">
                    El barco pirata les dispara lo mismo a las cuatro, a la misma hora. Alrededor de cada quien se cierra un aro: tocar en lo verde es «¡Perfecto!» (no quita nada y la bala le regresa al barco), en lo amarillo «¡Bien!» (quita 3), antes de eso «¡Muy pronto!» (quita 7) y sin haki el golpe quita 13. Dejarlo prendido también gasta vida, y la vida nunca se recupera. Gana la última en pie.
                  </p>
                  {start}
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si caen a la vez:</b> los últimos juegan un desempate de 30 segundos solo ellos, hasta 3 veces. A los 90 segundos se acaba: gana quien tenga más vida.
                  </p>
                </>
              ) : game === "cuerda" ? (
                <>
                  <p className="text-sm text-st-text">
                    Ace y Sabo giran la cuerda y a las cuatro les pasa a la misma hora. Un botón: tocar = brinquito, mantener = más alto y más tiempo en el aire. Una sola vida: a quien le toque el fuego sale volando al mar. Las primeras vueltas son lentas; después cada una dura distinto y el fuego cambia de color conforme se apura. Gana la última en pie.
                  </p>
                  {start}
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si caen a la vez:</b> las últimas saltan un desempate solo ellas (empieza ya rápido), hasta 3 veces.
                  </p>
                </>
              ) : game === "carta" ? (
                <>
                  <Choice label="¿Con cuántas cartas se gana?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((cartas) => (
                      <Option
                        key={cartas}
                        active={settings.options.carta.cartas === cartas}
                        title={cartas === 1 ? "Una sola" : `El primero con ${cartas}`}
                        hint={cartas === 1 ? "Todo o nada. Como 1 minuto." : cartas === 2 ? "De 2 a 5 cartas: como 2 minutos; en Extremo, casi 4." : "De 3 a 9 cartas: como 4 minutos; en Extremo, de 5 a 10."}
                        onClick={() => void save({ options: { ...settings.options, carta: { ...settings.options.carta, cartas } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Los cuatro corren por la misma isla. Cada palada deja un hoyo con una bandera que ven todos: Frío, Tibio, Caliente o ¡Ardiendo! También hay carne (corres más rápido). Quien encuentra la carta destapa el cofre y empieza la batalla: cada quien llena su barra a paladas y se la lleva quien la llene primero. No hay límite de tiempo. La barra nunca baja sola ni con un palazo: solo una bomba te quita un pedazo.
                  </p>
                  <p className="text-sm text-st-text">
                    Con «Golpear» mandas volando a un rival (en la orilla cae al agua). Las bombas asoman en la arena: escarbas junto a una, la traes contigo y con «Bomba» la avientas al cofre; todos los que estén en el círculo rojo quedan mareados y pierden barra, también tú.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si nadie la encuentra:</b> Robin marca la zona con un círculo, luego otro más chico y al final casi el lugar exacto. <b className="font-semibold text-st-text">Si van 1, 1, 1 y 1:</b> siguen jugando todos, hasta que alguien junte las que se piden.
                  </p>
                </>
              ) : game === "mantra" ? (
                <>
                  <Choice label="¿Cuántas cartas salen?" columns="grid-cols-1 sm:grid-cols-3">
                    {MANTRA_CARDS.map((cartas) => (
                      <Option
                        key={cartas}
                        active={settings.options.mantra.cartas === cartas}
                        title={`${cartas} cartas`}
                        hint={cartas === 5 ? "Rápida: como minuto y medio." : cartas === 6 ? "Como 1 minuto 45, con la entrada." : "Larga: un poco más de 2 minutos."}
                        onClick={() => void save({ options: { ...settings.options, mantra: { cartas } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    A todos les sale la misma carta a la vez, tapada, y se va aclarando de 4 maneras: se despeja la nube, de cerca a lejos, pedazo por pedazo o con relámpagos. Hay 4 nombres y se toca uno: vale 1,000 puntos al principio y baja hasta 200. Quien falla se lleva un rayo de Enel y ya no puede contestar esa carta.
                  </p>
                  <p className="text-sm text-st-text">
                    <b className="font-semibold text-st-ink">Puntos extra:</b> 100 a quien le atina primero, de 50 a 200 por llevar racha, y la última carta (la dorada) vale doble. Las cartas salen de todo el catálogo, así que casi nunca se repiten.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> una carta más, solo ellos, hasta 3 veces.
                  </p>
                </>
              ) : game === "puente" ? (
                <>
                  <Choice label="¿A cuántos puentes?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((gana) => (
                      <Option
                        key={gana}
                        active={settings.options.puente.gana === gana}
                        title={gana === 1 ? "Uno solo" : `A ${gana} ganados`}
                        hint={gana === 1 ? "Quien cruce primero, gana. Como 1 minuto." : gana === 2 ? "Gana quien junte 2 puentes. De 1 a 2 minutos y medio." : "Gana quien junte 3 puentes. De 2 a 4 minutos."}
                        onClick={() => void save({ options: { ...settings.options, puente: { gana } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Bartolomeo hace un puente con sus barreras de cristal: en cada paso hay dos y solo una aguanta. El camino es secreto y nunca se enseña, ni al final. Quien pisa la mala se cae, reaparece al principio y se queda mareado unos segundos antes de poder brincar; el cristal también vuelve, igual que los demás. Gana quien se acuerda, y fijarse en los otros ayuda.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Para que nadie se quede esperando:</b> el cristal se rompe al rato de que lo pisa el primero, y si llega otro la cuenta sigue, no se reinicia. Además, cada puente tiene tiempo límite. <b className="font-semibold text-st-text">Si nadie llega:</b> gana quien esté parado más adelante cuando se acaba el tiempo; si todos se cayeron, nadie gana y se hace otro. Cada puente tiene otro camino.
                  </p>
                </>
              ) : game === "colores" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Cada quien pinta la isla de su color solo con caminar. Si da la vuelta completa a un pedazo, se llena todo de golpe, aunque ya fuera de otro. El rodillazo manda a volar al rival y deja una mancha del color de quien pegó. Miss Goldenweek avienta botes: el arcoíris es una explosión de tu color, el amarillo les da un ataque de risa a los que están cerca y el azul los pone tristes y lentos. Los últimos 15 segundos truena el volcán: todos corren más y ya no se ve quién va ganando. Dura 1 minuto y cuarto.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien tenga más isla pintada al terminar:</b> al final se cuenta con barras que suben. <b className="font-semibold text-st-text">Nadie queda fuera:</b> con el kamikaze los dos regresan en unos segundos y su pintura se queda. <b className="font-semibold text-st-text">Si empatan:</b> gana quien pintó más junto al mantel de Miss Goldenweek.
                  </p>
                </>
              ) : game === "saqueo" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    El tesoro cae en medio de la isla y cada quien lo lleva a su barco: moneda 1, corona 3, cofre 6. Pueden cargar todo lo que quieran, pero mientras más llevan, más despacio caminan. Si los golpean, lo sueltan todo y es de quien lo agarre. Parándose en el barco de otro le van robando una cosa tras otra mientras sigan ahí. La linterna de Foxy deja lento al rival más cercano. Los últimos 20 segundos todo vale doble. Dura 1 minuto y medio.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien tenga más tesoro en su barco:</b> el marcador es el resultado; lo que traigas cargando no cuenta. <b className="font-semibold text-st-text">Nadie queda fuera:</b> con el kamikaze los dos regresan a su barco en unos segundos con todo su tesoro. <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> cae una corona solo para ellos y el primero que la lleve a su barco gana. Si nadie la lleva, gana quien juntó su tesoro primero.
                  </p>
                </>
              ) : game === "foto" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Un fotógrafo de la Marina le apunta a un blanco pintado en la plaza de Loguetown. Grita «¡Fuego!» y dispara un momentito después, nunca al mismo tiempo. Cada quien cuenta según dónde quedó parado: 5 en el centro (solo cabe una persona), 2 en medio y 1 en la orilla. Se pueden empujar todo lo que quieran; quien está tirado cuando dispara no cuenta. Después de cada foto el blanco cambia de lugar. Son 7 fotos y la última vale doble. Dura 1 minuto y medio.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien junte más puntos:</b> el marcador es el resultado. Después de cada foto sale el cartel de «SE BUSCA» con quien quedó más al centro. <b className="font-semibold text-st-text">Nadie queda fuera:</b> con el kamikaze los dos se pierden esa foto y regresan en la siguiente con sus puntos. <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> una foto más solo entre ellos y gana quien quede más cerca del centro.
                  </p>
                </>
              ) : game === "hancock" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Por turnos, uno es Hancock contra los demás. Todos escogen hacia dónde voltear: arriba, abajo, izquierda o derecha. Primero se ve lo que hace cada quien (se vale engañar), luego se tapan y todavía pueden cambiar. Quien voltee hacia el mismo lado que Hancock se hace de piedra. Ella tiene 5 miradas para hacer de piedra a todos y luego le toca a otro. Con 4 personas dura unos 2 minutos y medio.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien haga más estatuas</b> cuando le toque ser Hancock; si empatan, quien usó menos miradas. <b className="font-semibold text-st-text">Si siguen empatados en primer lugar:</b> la verdadera Hancock voltea al azar y gana quien no se haga de piedra. <b className="font-semibold text-st-text">Nadie queda fuera:</b> los de piedra regresan en el siguiente turno. Quien no toca nada cuenta como piedra. Con 2 personas, cada quien es Hancock dos veces. No tiene kamikaze.
                  </p>
                </>
              ) : game === "mueca" ? (
                <>
                  <Choice label="¿Cuántas caras?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((caras) => (
                      <Option
                        key={caras}
                        active={settings.options.mueca.caras === caras}
                        title={caras === 1 ? "Una sola" : `${caras} caras`}
                        hint={caras === 1 ? "Todo o nada. Menos de 1 minuto." : caras === 2 ? "Como 1 minuto y medio." : "Cada una más jalada que la anterior. Poco más de 2 minutos."}
                        onClick={() => void save({ options: { ...settings.options, mueca: { caras } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    En el teatro de su barco cisne, Ohara chan de Mr. 2 copia a alguien y hace una mueca. Todos traen la misma cara, de hule, y la jalan con el dedo (o el mouse) para que quede igual: frente, ojos, nariz, boca, cachetes y barbilla. Lo jalado se queda donde lo sueltan y «Borrar» la regresa como estaba. Todos juegan a la vez y cada quien ve cómo van los demás.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien junte más puntos:</b> cada cara se califica del 0 al 100 según qué tanto se parece a la de Mr. 2. Jalar de más resta igual que quedarse corto; solo quien no le atina a nada saca 0. <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> una cara más de 15 segundos solo entre ellos. <b className="font-semibold text-st-text">Nadie queda fuera</b> y no tiene kamikaze.
                  </p>
                </>
              ) : game === "nieve" ? (
                <>
                  <Choice label="¿Cuántos golpes aguanta cada soldado?" columns="grid-cols-2 sm:grid-cols-4">
                    {SOLDIER_LIVES.map((vidas) => (
                      <Option
                        key={vidas}
                        active={settings.options.nieve.vidas === vidas}
                        title={!vidas ? "No se congelan" : vidas === 1 ? "1 golpe" : `${vidas} golpes`}
                        hint={!vidas ? "Solo se caen un momento." : vidas === 1 ? "Como el original: caen rápido y Wapol se queda solo." : vidas === 2 ? "El más parejo: al primero se cae, al segundo se congela." : "Más ayuda para Wapol."}
                        onClick={() => void save({ options: { ...settings.options, nieve: { ...settings.options.nieve, vidas } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Por turnos de 30 segundos, uno es Wapol con sus soldados contra los demás. Se mantiene el botón para hacer una bola de nieve y se suelta para aventarla hacia donde uno va caminando. Un golpe y quedas congelado el resto del turno. Si dos bolas chocan, se deshacen. Wapol tiene que congelar a todos; a los demás les basta darle a él. Sus soldados avientan solos y lo que congelan cuenta para él; también se congelan, según los golpes que escojas arriba. <b className="font-semibold">Los que van contra Wapol pueden cargar a un compañero congelado y llevarlo de escudo</b>: tapa lo que viene de frente, pero caminan más lento y no pueden aventar hasta bajarlo. Con 4 personas dura unos 2 minutos.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien congele a más</b> cuando le toque ser Wapol. <b className="font-semibold text-st-text">Si empatan:</b> quien lo hizo más rápido; si nadie congeló a nadie, el Wapol que más aguantó y luego quien le dio más veces a Wapol. <b className="font-semibold text-st-text">Nadie queda fuera:</b> los congelados regresan en el siguiente turno. Con 2 o 3 personas, cada quien es Wapol dos veces y tiene menos soldados. No tiene kamikaze.
                  </p>
                </>
              ) : game === "plaga" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 4 a 8 personas entre los pasillos y cuartos del concierto de Queen. En cada ronda uno o dos empiezan con la plaga, y a quien tocan también persigue. Los sanos preparan la cura de Chopper: basta pararse junto a un caldero y se llena solo; entre dos, más rápido. Con 3 llenos se abre una puerta, en un lugar distinto cada vez, y hay 18 segundos para salir. Los sanos pueden empujar a otro; los infectados pueden lanzarse. Son 4 rondas, unos 3 minutos en total, y a todos les toca una vez empezar infectado.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien junte más puntos:</b> al escapar, 3 al primero, 2 al segundo y 1 a los demás; 1 a quien termina un caldero y 2 por cada persona que contagias. <b className="font-semibold text-st-text">Nadie queda fuera:</b> al contagiado le toca perseguir, y con el kamikaze los dos regresan en la siguiente ronda. <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> juegan otra vez solo ellos con la puerta por abrirse y los demás persiguiéndolos; gana el primero que sale o el último que quede.
                  </p>
                </>
              ) : game === "crocodile" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en el desierto de Alabasta, sobre 7 piedras: una de cada color de las cartas y la del centro, que no es de nadie. Sale una carta y todos corren a la piedra de ese color; las demás se hunden y la arena se traga a quien no llegó. Cada color da menos tiempo y la piedra que se salva se va haciendo chica. También pueden brincar sobre otro y aplastarlo: se queda plano un momento sin moverse. Si tocan otra vez en el aire caen de sentón y lo dejan plano el doble. Son 3 arenas de medio minuto, unos 2 minutos y medio en total.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien junte más puntos:</b> 1 por cada persona que cae antes que tú; en la última arena valen doble. <b className="font-semibold text-st-text">Quien cae mira</b> hasta que empieza la siguiente arena, donde regresan todos, también los del kamikaze. <b className="font-semibold text-st-text">Si los últimos caen juntos:</b> cuenta como último quien estaba más cerca de llegar. <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> una arena más solo para ellos.
                  </p>
                </>
              ) : game === "castillo" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Cada quien tiene su castillo de nube en Playa Ángel, en Skypiea. Con Construir lo va subiendo toque por toque; mientras más alto, más cuesta. Con Patada saca volando a los demás o les tumba 10 metros de su castillo. <b className="font-semibold">Tirar no da ni un metro</b>: quien lo hace es por pura maldad, y además le da risa y se queda parado un momento, así que lo pueden sacar volando. De vez en cuando cae un Dial en medio: en tu castillo sube 10 metros de golpe; pateando con él, tumba 20. Los últimos 15 segundos viene la marea y se construye al doble. Dura 1 minuto y 20 segundos.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana el castillo más alto:</b> los metros que se ven son los que cuentan. <b className="font-semibold text-st-text">Para comentar:</b> quien más ha tirado lleva un diablito, y al final se dice cuántos metros tiró cada quien. <b className="font-semibold text-st-text">Nadie queda fuera:</b> con el kamikaze los dos regresan en unos segundos y una nube cuida su castillo mientras. <b className="font-semibold text-st-text">Si empatan:</b> gana quien tiró menos y, si también es igual, quien llegó primero a esa altura.
                  </p>
                </>
              ) : game === "banquete" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en el comedor del Sunny, todos con hambre de Luffy. Tocan su plato para comer y Sanji sirve cada vez más seguido, pero la comida no alcanza: el brazo es de goma y se le puede robar a cualquiera. Si una mano viene por tu comida, la tocas y le clavas el tenedor: suelta lo que traía y le duele un momento. También está <b className="font-semibold">el chile, que es pura maldad</b>: quien lo agarra se lo echa a otro y lo deja echando lumbre sin poder comer, pero no gana ni un bocado. De vez en cuando cae una carne con hueso (5 bocados) y los últimos 12 segundos cae la carne del Rey Marino, que es de todos. Dura 60 segundos.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien coma más bocados:</b> el número que se ve es el que cuenta. En los últimos 12 segundos se tapan los de los demás y al final se descubren uno por uno. <b className="font-semibold text-st-text">Para comentar:</b> al final se dice quién robó más. <b className="font-semibold text-st-text">Nadie queda fuera:</b> con el kamikaze los dos regresan en unos segundos y una campana cuida su plato mientras. <b className="font-semibold text-st-text">Si empatan:</b> gana quien robó menos y, si también es igual, quien llegó primero a ese número.
                  </p>
                </>
              ) : game === "pajaros" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en la isla de Jaya. Agarran un pájaro del sur, se lo ponen en la cabeza y lo llevan a su corral: cada uno vale 1 punto. Cargando se camina más lento, pero <b className="font-semibold">si brincas de lo alto con un pájaro, vuelas</b>: desde la cima se llega hasta el corral. Con el mismo botón se le quita el pájaro a quien lo trae (hasta en el aire) o se roba de su corral. Tres veces sale un pájaro dorado en la cima, que vale 3. Dura 1 minuto y 40 segundos.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien tenga más puntos en su corral al final:</b> el número que se ve es el que cuenta, y lo que traigas en la cabeza no. <b className="font-semibold text-st-text">Para comentar:</b> al final se dice quién robó más. <b className="font-semibold text-st-text">Nadie queda fuera:</b> con el kamikaze los dos regresan en unos segundos. <b className="font-semibold text-st-text">Si empatan:</b> sale un dorado solo para ellos y gana quien lo lleve a su corral.
                  </p>
                </>
              ) : game === "imu" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Uno es Imu contra todos los demás, de 2 a 8. <b className="font-semibold">Tú escoges quién es</b> (la corona, en la mesa) y lo es en todas las rondas. Se apaga la luz del salón del trono: la gente corre a esconderse en jarrones, cofres y sarcófagos, y si ya no hay lugar puede sacar a alguien de un empujón. Imu no ve nada, solo oye. Luego escoge a ciegas a cuáles escondites les cae su luz, y quien estaba adentro sale volando. Los escondites quemados ya no regresan.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana el último que quede en pie;</b> si Imu acaba con todos, gana Imu. <b className="font-semibold text-st-text">Nadie se queda sin jugar:</b> a quien le toca regresa de fantasma, y con un «¡Bu!» por ronda saca del susto a los que quedan: si a esa persona le cae la luz, el fantasma revive. <b className="font-semibold text-st-text">Para comentar:</b> la pantalla de Imu y la del stream se quedan a oscuras mientras se esconden, así nadie le puede soplar.
                  </p>
                </>
              ) : game === "kizaru" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("kizaru", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, kizaru: { ...settings.options.kizaru, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {start}
                  <p className="text-sm text-st-text">
                    Uno es Kizaru y los demás, de 1 a 8, corren hacia él. <b className="font-semibold">Tú escoges quién es</b> (la corona, en la mesa) y lo es toda la partida. Kizaru está en lo alto de Sabaody: arrastra el dedo para apuntar y al soltar dispara; la luz tarda un momento en caer y se ve dónde (o cae al instante, si así lo escoges arriba). Los demás avanzan poco a poco, de refugio en refugio: detrás de uno la luz no les hace nada, y nunca se rompen. Al principio hay muchos y cerca de Kizaru muy pocos. Mientras recarga es cuando conviene cruzar. Con la barrida se adelantan, o sacan a alguien de su escondite.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Con dos Kizarus,</b> uno queda de cada lado: comparten los rayos, recargan juntos y a salvo de los dos solo se está pegado al refugio. Se juega así desde 4 personas. <b className="font-semibold text-st-text">El primero que cruza gana 3 puntos, el segundo 2 y el tercero 1;</b> ahí se acaba la ronda, y los demás no ganan nada. Si corren tres o menos hay menos lugares, para que siempre alguien se quede fuera. Si te da la luz, esperas 3 segundos y vuelves a empezar. A media ronda sube el agua por atrás, así nadie se queda escondido. Cada ronda trae menos refugios y la luz cae más rápido (al instante: dispara más seguido). <b className="font-semibold text-st-text">Gana quien junte más puntos;</b> si hay empate, sigue un desempate solo entre esas personas y el primero que pase gana. <b className="font-semibold text-st-text">Kizaru no compite:</b> no se le puede golpear ni gana, siempre va al final de la tabla.
                  </p>
                </>
              ) : game === "banaro" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("banaro", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, banaro: { ...settings.options.banaro, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {start}
                  <p className="text-sm text-st-text">
                    Uno es Akainu y los demás, de 1 a 8, suben corriendo a rescatar a Ace. <b className="font-semibold">Tú escoges quién es</b> (la corona, en la mesa) y lo es toda la partida. Akainu avienta puños de magma cuesta abajo: arrastra el dedo para apuntar y al soltar lo tira. Escoge entre puño chico (gasta 1, va rápido y se brinca) y puño gigante (gasta 3, es ancho y no se brinca). Los demás corren y brincan; del gigante se salvan rodeándolo, detrás de un muro o metidos en un cráter. Un muro aguanta un puño y se rompe. En el piso se ve por dónde va a pasar cada puño. Cuando se le acaba el magma se le enfría el brazo, y ahí es cuando conviene subir.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">El primero que llega arriba gana 3 puntos, el segundo 2 y el tercero 1;</b> ahí se acaba la ronda, y los demás no ganan nada. Si corren tres o menos hay menos lugares, para que siempre alguien se quede fuera. Si te da un puño, ruedas un tramo cuesta abajo y sigues; si te caes al agua, sales ahí mismo: nadie queda eliminado. A la mitad del camino hay una grieta: por el puente es seguro y brincándola es más corto. A media ronda se hunde el hielo por atrás, así nadie se queda escondido. Cada ronda trae menos cráteres y menos muros, y los puños bajan más rápido. <b className="font-semibold text-st-text">Gana quien junte más puntos;</b> si hay empate, sigue un desempate solo entre esas personas y el primero que llegue gana. <b className="font-semibold text-st-text">Akainu no compite:</b> siempre va al final de la tabla, con a cuántos tumbó.
                  </p>
                </>
              ) : game === "libro" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas paradas en un libro gigante abierto, en la biblioteca de Mont-d&apos;Or. Las páginas se les caen encima y solo se salva quien está donde la página trae un hoyo (sol, luna o estrella). Lo de arriba de la página cae adelante y lo de abajo cae atrás. Los dibujos parecen hoyos, pero no lo son. Al principio hay 3 hoyos, luego 2 y al final uno solo, y cada página cae más rápido. Solo se camina, y caminando contra alguien lo empujas. Son 3 libros, unos 3 minutos en total.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien junte más puntos:</b> 1 por cada persona que queda atrapada antes que tú; en el último libro valen doble. A quienes atrapa la misma página les cuenta igual. <b className="font-semibold text-st-text">Quien queda atrapado mira</b> hasta el siguiente libro, donde regresan todos, también los del kamikaze. <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> un libro más solo para ellos.
                  </p>
                </>
              ) : game === "caceria" ? (
                <>
                  {start}
                  <p className="text-sm text-st-text">
                    A todos les salen los mismos murciélagos y son de quien les dé primero. Normal +1, dorado +5. El de rayo te da un rayo para aventárselo a un rival, que se queda 2 segundos sin disparar. La bomba quita 3 puntos y te deja 1 segundo sin disparar. Son tres oleadas y al final sale el dorado gigante: cada golpe +1 y el último +10. Dura unos 2 minutos.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana quien tenga más puntos en la pantalla:</b> el marcador es el resultado. <b className="font-semibold text-st-text">Nadie queda fuera:</b> con el kamikaze los dos regresan en unos segundos con sus puntos. <b className="font-semibold text-st-text">Si empatan en primer lugar:</b> sale un dorado solo para ellos y quien le dé, gana. Si nadie le da, gana quien juntó sus puntos primero.
                  </p>
                </>
              ) : game === "kaido" ? (
                <>
                  <Choice label="¿A cuántos robos?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((gana) => (
                      <Option
                        key={gana}
                        active={settings.options.kaido.gana === gana}
                        title={gana === 1 ? "Uno solo" : `A ${gana} ganados`}
                        hint={gana === 1 ? "Quien saque su tesoro primero, gana. Menos de 1 minuto." : gana === 2 ? "Gana quien junte 2 robos. De 1 a 3 minutos." : "Gana quien junte 3 robos. De 2 a 5 minutos."}
                        onClick={() => void save({ options: { ...settings.options, kaido: { gana } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Kaido ronca junto a su tesoro y cada quien tiene ahí su bulto. Con el botón mantenido se camina de puntitas, cada vez más rápido; al soltarlo se detiene casi al instante. Hay que ir por el bulto y sacarlo por la entrada. Cuando a Kaido se le truena la burbuja de la nariz, puede abrir un ojo: a quien se esté moviendo lo manda volando al principio y pierde lo que traía.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Nadie queda fuera:</b> quien vuela vuelve a intentarlo, y los dos del Kamikaze regresan en el siguiente robo. <b className="font-semibold text-st-text">Si se acaba el tiempo:</b> gana quien trae su bulto y está más cerca de la salida; si nadie lo trae, nadie gana y se juega otro robo.
                  </p>
                </>
              ) : game === "estampida" ? (
                <>
                  <Choice label="¿A cuántas rondas?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((gana) => (
                      <Option
                        key={gana}
                        active={settings.options.estampida.gana === gana}
                        title={gana === 1 ? "Una sola" : `A ${gana} ganadas`}
                        hint={gana === 1 ? "El último de pie, gana. Menos de 1 minuto." : gana === 2 ? "Gana quien junte 2 rondas. De 1 a 2 minutos y medio." : "Gana quien junte 3 rondas. De 2 a 4 minutos."}
                        onClick={() => void save({ options: { ...settings.options, estampida: { ...settings.options.estampida, gana } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en un muelle de Alabasta. Luffy avienta carne al río y la manada de dugongos Kung-Fu corre hacia allá: si te agarran, te van llevando hasta que caes al agua. Hay que meterse en los huecos, y si ya te traen, hacerse a un lado para soltarse. También pueden empujar a otro contra la manada. Los gigantes no dejan pasar.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana la ronda el último de pie.</b> Quien cae mira desde el río y regresa en la siguiente ronda, también los del kamikaze. <b className="font-semibold text-st-text">Si tardan más de 30 segundos:</b> empieza la estampida final, que se va cerrando hasta que solo queda uno. <b className="font-semibold text-st-text">Si caen juntos:</b> gana la ronda quien estaba más lejos de la orilla.
                  </p>
                </>
              ) : game === "bandera" ? (
                <>
                  <Choice label="¿Con cuántos segundos se gana?" columns="grid-cols-1 sm:grid-cols-3">
                    {FLAG_SECONDS.map((meta) => (
                      <Option
                        key={meta}
                        active={settings.options.bandera.meta === meta}
                        title={`${meta} segundos`}
                        hint={meta === 15 ? "Rápida: de medio minuto a 2 minutos, según cuántos jueguen." : meta === 20 ? "La normal: de medio minuto a 2 minutos y medio." : "Larga: de 1 a 4 minutos. Da tiempo de voltear el marcador."}
                        onClick={() => void save({ options: { ...settings.options, bandera: { meta } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en la plaza de Marineford, con la bahía congelada. Barbablanca avienta su bandera al centro y <b className="font-semibold">cada segundo que alguien la trae es un punto</b>. Si le pegan, la suelta y es de quien la agarre primero; a quien se la tiraron le toca esperar un momento. Quien la trae corre un poco más lento, pero puede barrer a todos los de enfrente con un banderazo. Cerca de la orilla, un golpe te manda al agua helada.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana el primero que junte los segundos:</b> el número que se ve es el que cuenta. <b className="font-semibold text-st-text">Para comentar:</b> cuando a alguien le faltan 5, el letrero les avisa a todos; y al final se dice quién pegó más. <b className="font-semibold text-st-text">Nadie queda fuera:</b> del agua se regresa en 2 segundos y del kamikaze, en unos cuantos. <b className="font-semibold text-st-text">Si se tardan mucho:</b> a 20 segundos el tope son 3 minutos y gana quien lleve más; si van iguales, siguen hasta que uno se adelante.
                  </p>
                </>
              ) : game === "hielo" ? (
                <>
                  <Choice label="¿Cuántas rondas?" columns="grid-cols-2 lg:grid-cols-4">
                    {ICE_ROUNDS.map((rondas) => (
                      <Option
                        key={rondas}
                        active={settings.options.hielo.rondas === rondas}
                        title={rondas === 1 ? "1 ronda" : `${rondas} rondas`}
                        hint={`${rondas === 1 ? "Rápida" : rondas === 2 ? "Corta" : rondas === 3 ? "La normal" : "Larga"}: ${iceTime(rondas, settings.options.hielo.pisos)}.${rondas === 5 ? " Da tiempo de voltear el marcador." : ""}`}
                        onClick={() => void save({ options: { ...settings.options, hielo: { ...settings.options.hielo, rondas } } })}
                      />
                    ))}
                  </Choice>
                  <Choice label="¿Cuántos pisos de hielo?" columns="grid-cols-1 sm:grid-cols-3">
                    {ICE_FLOORS.map((pisos) => (
                      <Option
                        key={pisos}
                        active={settings.options.hielo.pisos === pisos}
                        title={`${pisos} pisos`}
                        hint={pisos === 3 ? "Los de siempre: rondas de medio minuto." : pisos === 4 ? "Un piso más para salvarse: rondas de unos 40 segundos." : "La torre completa: rondas de casi 50 segundos."}
                        onClick={() => void save({ options: { ...settings.options, hielo: { ...settings.options.hielo, pisos } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas sobre {settings.options.hielo.pisos} pisos de hielo, uno encima del otro, todos contra todos. <b className="font-semibold">El hielo que alguien pisa se agrieta y se rompe</b>, y ya no regresa: correr gasta más piso que brincar. Tocando otra vez en el aire se lanzan más lejos, pero caen de panza y se quedan un momento tirados. Quien se cae sigue jugando en el piso de abajo; del último cae al mar.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana la ronda la última persona que no se cae:</b> 3 puntos, 2 la que sigue y 1 la tercera; al final gana quien junte más. <b className="font-semibold text-st-text">Para comentar:</b> le puedes romper el piso a otro cruzándote enfrente, y el letrero dice quién dejó sin piso a quién. <b className="font-semibold text-st-text">Nadie se queda parado:</b> cuando sale el sol se derrite la orilla y todos acaban en el centro (con más pisos sale más tarde). Quien se cae regresa en la siguiente ronda.
                  </p>
                </>
              ) : game === "buggy" ? (
                <>
                  <Choice label="¿Con cuántos cortes se gana?" columns="grid-cols-1 sm:grid-cols-3">
                    {BUGGY_CUTS.map((meta) => (
                      <Option
                        key={meta}
                        active={settings.options.buggy.meta === meta}
                        title={`${meta} cortes`}
                        hint={meta === 5 ? "Rápida: como un minuto." : meta === 7 ? "La normal: de minuto y medio a 2 minutos." : "Larga: de 2 a 3 minutos. Da tiempo de voltear el marcador."}
                        onClick={() => void save({ options: { ...settings.options, buggy: { meta } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en la carpa de Buggy, todos contra todos. Cada quien <b className="font-semibold">avienta su mano con cuchillos</b>: corta de ida y de regreso, y vuelve sola. Mientras anda fuera, su dueño no se puede defender. De cerca está el cuchillazo, que corta o desvía la mano que venga; a quien se la desvían le toca ir por ella.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Cada corte es un punto</b> y gana el primero que junte los de arriba: esconderse no da nada. A quien cortan se desarma y regresa en la siguiente ronda. <b className="font-semibold text-st-text">Para comentar:</b> cuando a alguien le falta un corte, el letrero les avisa a todos; una sola mano puede cortar a varios; y si la ronda se alarga se apagan las luces y hay que quedarse en el reflector.
                  </p>
                </>
              ) : game === "jaula" ? (
                <>
                  <Choice label="¿Con cuántos puntos se gana?" columns="grid-cols-1 sm:grid-cols-3">
                    {JAULA_POINTS.map((meta) => (
                      <Option
                        key={meta}
                        active={settings.options.jaula.meta === meta}
                        title={`${meta} puntos`}
                        hint={meta === 6 ? "Rápida: de 1 a 2 minutos." : meta === 9 ? "La normal: de 2 a 3 minutos." : "Larga: de 2 a 4 minutos. Da tiempo de voltear el marcador."}
                        onClick={() => void save({ options: { ...settings.options, jaula: { meta } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en la plaza de Dressrosa, todos contra todos. Nadie puede dejar de caminar y <b className="font-semibold">cada quien va dejando un hilo</b>. Se maneja como slither.io: apuntas con el dedo (o el ratón) y tu personaje va hacia allá. Quien toque un hilo, también el suyo, o la jaula, queda fuera de esa ronda.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">3 puntos al último de pie, 2 al segundo y 1 al tercero</b>; el último lugar no gana nada. No hay nada al azar: gana quien maneja mejor y sabe cerrarles el paso a los demás. <b className="font-semibold text-st-text">Para comentar:</b> el letrero dice en el hilo de quién cayó cada uno; por los huecos entre dos agujas doradas sí se puede pasar; y cuando la jaula se empieza a cerrar, ya no hay dónde esconderse.
                  </p>
                </>
              ) : game === "sumo" ? (
                <>
                  <Choice label="¿Con cuántos puntos se gana?" columns="grid-cols-1 sm:grid-cols-3">
                    {SUMO_POINTS.map((meta) => (
                      <Option
                        key={meta}
                        active={settings.options.sumo.meta === meta}
                        title={`${meta} puntos`}
                        hint={meta === 5 ? "Rápida: como minuto y medio." : meta === 7 ? "La normal: de 1 minuto y medio a 3." : "Larga: de 2 a 4 minutos. Da tiempo de voltear el marcador."}
                        onClick={() => void save({ options: { ...settings.options, sumo: { meta } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en el ring de Urashima, todos contra todos. <b className="font-semibold">Cada quien apunta en secreto</b> a dónde salir y qué tan fuerte; al acabarse el tiempo salen todos a la vez y chocan. Quien se salga del ring queda fuera de esa ronda, y después de cada choque se cae la orilla roja.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">3 puntos al último en el ring, 2 al que sigue y 1 al otro</b>; con 2 o 3 personas, el último lugar no gana nada. No hay nada al azar: gana quien adivina a los demás. <b className="font-semibold text-st-text">Para comentar:</b> las flechas no salen en el stream hasta que salen todos, así que ver el live no sirve para hacer trampa; si las ves cruzarse, ya sabes quién va a volar; y al final se dice quién sacó a más gente.
                  </p>
                </>
              ) : game === "nervioso" ? (
                <>
                  <Choice label="¿Cuántas rondas?" columns="grid-cols-1 sm:grid-cols-3">
                    {SLAP_ROUNDS.map((rondas) => (
                      <Option
                        key={rondas}
                        active={settings.options.nervioso.rondas === rondas}
                        title={rondas === 1 ? "1 ronda" : `${rondas} rondas`}
                        hint={rondas === 1 ? "Rápida: como 2 minutos." : rondas === 2 ? "La normal: como 3 minutos y medio." : "Larga: como 5 minutos."}
                        onClick={() => void save({ options: { ...settings.options, nervioso: { rondas } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Es El Nervioso (Manotazo), de 2 a 8 personas. Las cartas caen solas mientras se cuenta y <b className="font-semibold">hay que pegarle a la pila cuando la carta es el número de la cuenta</b>. El último en pegar se lleva todas, y quien pega cuando no era también. Gana la ronda quien se quede sin cartas y se salve del siguiente manotazo.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Con 2 personas son las reglas originales:</b> se cuenta del As al Rey y solo se pega si la carta es el número. Dura menos, como 40 segundos por ronda. <b className="font-semibold text-st-text">Con 3 o más</b> se cuenta del 1 al 10 y también se pega con dos iguales seguidas, para que haya manotazos más seguido. <b className="font-semibold text-st-text">Es parejo:</b> cada teléfono mide desde que enseñó la carta, así que no gana quien tiene mejor internet. <b className="font-semibold text-st-text">Puntos:</b> 3, 2 y 1 a quienes acaban con menos cartas; si empatan en primer lugar, juegan otra solo ellos.
                  </p>
                </>
              ) : game === "puertas" ? (
                <>
                  <Choice label="¿Cuántas rondas?" columns="grid-cols-2 sm:grid-cols-4">
                    {DOOR_ROUNDS.map((rondas) => (
                      <Option
                        key={rondas}
                        active={settings.options.puertas.rondas === rondas}
                        title={rondas === 1 ? "1 ronda" : `${rondas} rondas`}
                        hint={rondas === 1 ? "Rápida: como 1 minuto." : rondas === 2 ? "Como minuto y medio." : rondas === 3 ? "La normal: como 2 minutos." : "Larga: como 3 minutos."}
                        onClick={() => void save({ options: { ...settings.options, puertas: { rondas } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Corren de 2 a 8 personas por el pueblo de Enies Lobby hasta la Torre de la Justicia. Son siete filas de puertas iguales: <b className="font-semibold">unas se rompen y otras son pared</b>, y solo se sabe corriendo contra una. Quien se adelanta se puede estampar, y de paso les enseña el camino a los demás. Atrás de alguna está Blueno, que le suelta un puñetazo a quien la abre, y a medio camino los gigantes Oimo y Kashii pegan con su garrote: se ve la sombra antes. Nadie queda fuera: lo que pega, tumba.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Puntos:</b> los primeros en llegar ganan 3, 2 y 1, y siempre alguien se queda sin nada. En cada ronda las puertas buenas son otras. <b className="font-semibold text-st-text">Si empatan en primer lugar</b>, corren otra vez solo ellos, desde la mitad. Nadie puede saber antes cuál se rompe: ni el teléfono lo sabe, y ver el stream no sirve para hacer trampa. <b className="font-semibold text-st-text">Para comentar:</b> en cada pared se queda pintada la silueta de quien se estampó, y al final sale quién fregó más a los demás.
                  </p>
                </>
              ) : game === "katakuri" ? (
                <>
                  <Choice label="¿Cuántas rondas?" columns="grid-cols-2 sm:grid-cols-4">
                    {CLIMB_ROUNDS.map((rondas) => (
                      <Option
                        key={rondas}
                        active={settings.options.katakuri.rondas === rondas}
                        title={rondas === 1 ? "1 ronda" : `${rondas} rondas`}
                        hint={rondas === 1 ? "Rápida: 2 o 3 minutos." : rondas === 2 ? "La normal: 4 o 5 minutos." : rondas === 3 ? "Como 6 minutos." : "Larga: como 10 minutos."}
                        onClick={() => void save({ options: { ...settings.options, katakuri: { ...settings.options.katakuri, rondas } } })}
                      />
                    ))}
                  </Choice>
                  <Choice label="¿Cuántas vidas en cada ronda?" columns="grid-cols-2 sm:grid-cols-5">
                    {CLIMB_LIVES.map((vidas) => (
                      <Option
                        key={vidas}
                        active={settings.options.katakuri.vidas === vidas}
                        title={!vidas ? "Sin límite" : vidas === 1 ? "1 vida" : `${vidas} vidas`}
                        hint={!vidas ? "Regresas cada vez que te traga." : vidas === 1 ? "Si te traga, miras hasta la siguiente." : vidas === 2 ? "Regresas una vez." : `Regresas hasta ${vidas - 1} veces.`}
                        onClick={() => void save({ options: { ...settings.options, katakuri: { ...settings.options.katakuri, vidas } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Corren de 2 a 8 personas por una torre de pasteles de nueve tramos, mientras <b className="font-semibold">la masa de Katakuri sube desde abajo</b>. Hay triángulos que rebotan, puños de Haki que llegan de lado a lado, un cañón que avienta bolas, un piso que se mueve hacia la orilla, troncos, martillos sobre caramelo resbaloso y bolas que cuelgan al final. Lo que pega no saca a nadie: lo avienta, y casi siempre al piso de abajo, de donde tiene que volver a subir. Quien cae en la masa pierde una vida y regresa a la <b className="font-semibold">bandera de la mitad</b> si ya había pasado por ahí, o a la salida si no; para que alcance a correr, la masa baja y vuelve a subir. Cuando se acaba el tiempo de la masa («¡Última subida!») ya nadie regresa. Brincar otra vez en el aire es un clavado: llega más lejos, pero cae de panza.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Puntos:</b> los primeros en llegar a la merienda ganan 3, 2 y 1, y siempre alguien se queda sin nada. Si no llegan suficientes, los lugares son de quienes subieron más. Cada ronda va un poco más rápida. <b className="font-semibold text-st-text">Si empatan en primer lugar</b>, corren otra vez solo ellos, desde la mitad. Las trampas van siempre al mismo ritmo para todos: gana quien mejor las cruza, no la suerte. <b className="font-semibold text-st-text">Para comentar:</b> tu stream sigue a quien va adelante, y arriba se ve por dónde va cada quien y hasta dónde llegó la masa.
                  </p>
                </>
              ) : game === "bigmom" ? (
                <>
                  <Choice label="¿Con cuántas fiestas se gana?" columns="grid-cols-2 sm:grid-cols-4">
                    {PARTIES.map((fiestas) => (
                      <Option
                        key={fiestas}
                        active={settings.options.bigmom.fiestas === fiestas}
                        title={fiestas === 0 ? "Automático" : fiestas === 1 ? "Una sola" : `A ${fiestas} ganadas`}
                        hint={fiestas === 0 ? "Una sola; con dos personas, a 3." : fiestas === 1 ? "De 1 a 3 minutos." : fiestas === 2 ? "Más o menos el doble." : "Largo: mejor con 2 o 3 personas."}
                        onClick={() => void save({ options: { ...settings.options, bigmom: { ...settings.options.bigmom, fiestas } } })}
                      />
                    ))}
                  </Choice>
                  <Choice label="¿Quién escoge el postre malo?" columns="grid-cols-1 sm:grid-cols-2">
                    {[true, false].map((esconde) => (
                      <Option key={String(esconde)} active={settings.options.bigmom.esconde === esconde} title={esconde ? "Quien acaba de salir" : "Siempre al azar"} hint={esconde ? ESCONDE.hint : ESCONDE.off} onClick={() => void save({ options: { ...settings.options, bigmom: { ...settings.options.bigmom, esconde } } })} />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en la mesa de Big Mom, frente a su castillo de pastel. Por turnos, cada quien toca un postre y se lo avienta a la boca. Si le gusta, se salvó. Si era el malo, Big Mom cuenta 3, 2, 1 y su grito lo manda a volar. Gana quien quede al último.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">El postre malo es secreto:</b> no sale en el stream ni en ningún teléfono, solo en el de quien lo escondió. <b className="font-semibold text-st-text">Si se acaban los buenos:</b> todos se salvan y sirven otra mesa. <b className="font-semibold text-st-text">Si alguien no escoge a tiempo:</b> se avienta uno al azar.
                  </p>
                </>
              ) : game === "pica" ? (
                <>
                  <Choice label="¿Con cuántos puntos se gana?" columns="grid-cols-1 sm:grid-cols-3">
                    {PICA_POINTS.map((meta) => (
                      <Option
                        key={meta}
                        active={settings.options.pica.meta === meta}
                        title={`${meta} puntos`}
                        hint={meta === 5 ? "Rápida: de 1 minuto y medio a 2 y medio." : meta === 7 ? "La normal: de 2 minutos a 3 y medio." : "Larga: de 3 a 6 minutos. Da tiempo de voltear el marcador."}
                        onClick={() => void save({ options: { ...settings.options, pica: { ...settings.options.pica, meta } } })}
                      />
                    ))}
                  </Choice>
                  <Choice label="¿Cuándo se pueden brincar los muros amarillos?" columns="grid-cols-1 sm:grid-cols-2">
                    {[true, false].map((siempre) => (
                      <Option key={String(siempre)} active={settings.options.pica.siempre === siempre} title={siempre ? "Siempre" : "Solo antes de que te agarren"} hint={siempre ? SIEMPRE.hint : SIEMPRE.off} onClick={() => void save({ options: { ...settings.options, pica: { ...settings.options.pica, siempre } } })} />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en una plaza de Dressrosa, todos contra todos. <b className="font-semibold">Pica avienta muros de piedra de tres lados</b>: hay que meterse por los huecos o brincar lo bajo, y si un muro te agarra, correrte a un hueco{settings.options.pica.siempre ? " o brincarlo (si es bajo)" : ""} antes de que te tire. Quien brinca antes de tiempo se tropieza y el muro lo arrastra. También se puede empujar a los demás. Quien se cae queda fuera de esa ronda y regresa en la siguiente.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">3 puntos a quien quede al último, 2 al que sigue y 1 al otro</b>; el último lugar no gana nada. Los muros son los mismos para todos y cada vez van más rápido; a los 36 segundos Pica se enoja y al minuto ya no deja huecos, así que ninguna ronda se hace eterna. <b className="font-semibold text-st-text">Para comentar:</b> cada muro se asoma con su forma antes de salir (verde en el piso = hueco, naranja = se brinca); y al final se dice quién tiró a más gente.
                  </p>
                </>
              ) : game === "impel" ? (
                <>
                  <Choice label="¿Cuántas rondas?" columns="grid-cols-1 sm:grid-cols-3">
                    {IMPEL_ROUNDS.map((rondas) => (
                      <Option
                        key={rondas}
                        active={settings.options.impel.rondas === rondas}
                        title={`${rondas} rondas`}
                        hint={rondas === 3 ? "La más rápida: como 2 minutos." : rondas === 4 ? "Como 2 minutos y medio. Con 7 u 8 personas se juegan 3." : "Como 3 minutos. Con 5 o 6 personas se juegan 4; con 7 u 8, 3."}
                        onClick={() => void save({ options: { ...settings.options, impel: { rondas } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en la torre de Impel Down. En cada ronda cada quien <b className="font-semibold">escoge una de sus 3 piezas y la pone</b> (una trampa, algo que ayuda o una sorpresa) y luego todos corren a la puerta de arriba con una sola vida, antes de que los alcance el veneno de Magellan. Las piezas se quedan: cada ronda es más difícil. Hay 4 torres distintas y sale una al azar.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Puntos:</b> llegar a la puerta 3; llegar primero 1 más (si nadie más llega, 2); llegar después de dos rondas sin lograrlo, 2; salir con la bolsa de Berries, 2; y 1 por cada persona que cae en tu trampa. <b className="font-semibold text-st-text">Si llegan todos, o no llega nadie, nadie suma</b>. Si llegaron todos, en la siguiente salen más trampas; si no llegó nadie, bombas para quitar piezas. <b className="font-semibold text-st-text">Los bloques defienden:</b> tapan la bala, la lumbre y el mazo. Gana quien junte más; si empatan, corren solo ellos y gana quien llegue antes. <b className="font-semibold text-st-text">Siempre se puede salir:</b> el juego no deja poner una pieza que cierre el paso. <b className="font-semibold text-st-text">Para comentar:</b> cuando alguien cae, sale de quién era la trampa.
                  </p>
                </>
              ) : game === "dressrosa" ? (
                <>
                  <Choice label="¿Cuánto tiempo para buscar?" columns="grid-cols-2 sm:grid-cols-4">
                    {DRESSROSA_SECONDS.map((dura) => (
                      <Option
                        key={dura}
                        active={settings.options.dressrosa.dura === dura}
                        title={`${dura} segundos`}
                        hint={dura === 45 ? "Rápida." : dura === 60 ? "Unos 6 minutos la partida." : dura === 90 ? "Con más calma: hasta 8 minutos." : "La más larga: hasta 10 minutos."}
                        onClick={() => void save({ options: { ...settings.options, dressrosa: { ...settings.options.dressrosa, dura } } })}
                      />
                    ))}
                  </Choice>
                  <Choice label="¿De qué tamaño es el pueblo?" columns="grid-cols-1 sm:grid-cols-3">
                    {DRESSROSA_MAPS.map((mapa) => (
                      <Option
                        key={mapa}
                        active={settings.options.dressrosa.mapa === mapa}
                        title={["Automático", "Solo el centro", "Pueblo completo"][mapa]}
                        hint={["El centro hasta con 4 personas; completo desde 5.", "Más chico: es más fácil encontrarlos.", "Con el puerto: más lugares para esconderse, y cuesta más encontrarlos."][mapa]}
                        onClick={() => void save({ options: { ...settings.options, dressrosa: { ...settings.options.dressrosa, mapa } } })}
                      />
                    ))}
                  </Choice>
                  <Choice label="¿Se pueden mover los escondidos?" columns="grid-cols-1 sm:grid-cols-2">
                    {[false, true].map((quietos) => (
                      <Option key={String(quietos)} active={settings.options.dressrosa.quietos === quietos} title={quietos ? "Quietos" : "Se pueden mover"} hint={quietos ? QUIETOS.hint : QUIETOS.off} onClick={() => void save({ options: { ...settings.options, dressrosa: { ...settings.options.dressrosa, quietos } } })} />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Juegan de 2 a 8 personas en el pueblo de Dressrosa, en 3D y con el teléfono acostado: un pulgar camina y el otro mueve la vista. Uno es Sugar y busca (con 5 personas o más, a veces son dos); los demás se vuelven objetos del pueblo y se esconden. A quien encuentran se vuelve juguete y ayuda a buscar. A todos les toca buscar.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Puntos:</b> encontrar a alguien 2, seguir escondido cuando encuentran a otro 1 y que no te encuentren 3. Tocar algo que no era te deja tieso un momento. <b className="font-semibold text-st-text">El silbido</b> pinta un círculo en la zona donde anda alguien (nunca el lugar exacto), y en los últimos 20 segundos silban cada 5. <b className="font-semibold text-st-text">El corazón</b> de quien busca late más rápido entre más cerca tenga a alguien. Ninguno dice qué objeto es. <b className="font-semibold text-st-text">En el stream</b> se ve lo mismo que ve quien busca: nadie puede hacer trampa viendo el live.
                  </p>
                </>
              ) : game === "bombas" ? (
                <>
                  <Choice label="¿A cuántas rondas?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((gana) => (
                      <Option
                        key={gana}
                        active={settings.options.bombas.gana === gana}
                        title={gana === 1 ? "Una sola" : `A ${gana} ganadas`}
                        hint={gana === 1 ? "Quien quede en pie, gana. Como 1 minuto." : gana === 2 ? "Gana quien junte 2 rondas. De 2 a 4 minutos." : "Gana quien junte 3 rondas. De 3 a 7 minutos."}
                        onClick={() => void save({ options: { ...settings.options, bombas: { gana } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Cada quien empieza en una esquina. La bomba truena en cruz, rompe barriles y prende a las demás bombas. De los barriles salen poderes: más bombas, más fuego, más rápido, patear y aventar bombas; el fantasma te da algo malo 10 segundos y se pega al tocar a alguien. Un toque del fuego y quedas fuera, pero en tu pato sigues aventando bombas desde la barda.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si tardan:</b> caen piedras por la orilla y paran, dejando el centro abierto para pelear; si aun así nadie gana, se cierra todo. <b className="font-semibold text-st-text">Si los últimos caen juntos:</b> una ronda de desempate, solo ellos.
                  </p>
                </>
              ) : game === "coliseo" ? (
                <>
                  <Choice label="¿A cuántas rondas?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((gana) => (
                      <Option
                        key={gana}
                        active={settings.options.coliseo.gana === gana}
                        title={gana === 1 ? "Una sola" : `Gana quien llegue a ${gana}`}
                        hint={gana === 1 ? "Todo o nada. Menos de 1 minuto." : gana === 2 ? "2 o 3 rondas. Como 1 minuto." : "De 3 a 5 rondas. Como 2 minutos."}
                        onClick={() => void save({ options: { ...settings.options, coliseo: { gana } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Entran los dos al coliseo y luego es piedra, papel o tijera. Primero se ven las manos y cómo cambian (se vale engañar); después se cubren de haki y nadie ve nada, pero todavía pueden cambiar. Al final se destapan a la vez.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si sacan lo mismo:</b> esa ronda se repite. A quien no elija le toca una mano al azar.
                  </p>
                </>
              ) : game === "espadas" ? (
                <>
                  <Choice label="¿A cuántas rondas?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((gana) => (
                      <Option
                        key={gana}
                        active={settings.options.espadas.gana === gana}
                        title={gana === 1 ? "Una sola" : `Gana quien llegue a ${gana}`}
                        hint={gana === 1 ? "Todo o nada. Como medio minuto." : gana === 2 ? "2 o 3 rondas. Como 1 minuto." : "De 3 a 5 rondas. Como 2 minutos."}
                        onClick={() => void save({ options: { ...settings.options, espadas: { gana } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    De noche, en un lago de Wano, llegan Ohara chan de Zoro y Ohara chan de Mihawk; Ohara chan de Shanks es el testigo. Se quedan quietas, en silencio, y de pronto todo se pone rojo: quien toca primero corta. Quien toca antes pierde la ronda.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Es parejo:</b> cada teléfono mide lo suyo, así que no gana quien tiene mejor internet. <b className="font-semibold text-st-text">Si tocan casi a la vez:</b> chocan las espadas y se repite; a la tercera decide el milisegundo.
                  </p>
                </>
              ) : game === "devuelvela" ? (
                <>
                  <Choice label="¿A cuántos puntos?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((gana) => (
                      <Option
                        key={gana}
                        active={settings.options.devuelvela.gana === gana}
                        title={gana === 1 ? "Un solo punto" : `Gana quien llegue a ${gana}`}
                        hint={gana === 1 ? "Todo o nada. Como medio minuto." : gana === 2 ? "2 o 3 puntos. Un poco más de 1 minuto." : "De 3 a 5 puntos. Como 2 minutos."}
                        onClick={() => void save({ options: { ...settings.options, devuelvela: { gana } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    Frente a Water 7, Ohara chan de Garp y Ohara chan de Luffy se regresan una bala de cañón a puñetazos; Ohara chan de Usopp dispara y presenta. Cada golpe va más rápido y a quien falla le truena en la cara.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Tres perfectos seguidos</b> = golpe con haki. <b className="font-semibold text-st-text">El globo</b> va lento, para que el otro le pegue antes de tiempo; si le atina perfecto, remata. <b className="font-semibold text-st-text">Es parejo:</b> cuenta cuándo tocó cada quien en su teléfono, no quién tiene mejor internet.
                  </p>
                </>
              ) : game === "patadas" ? (
                <>
                  <Choice label="¿Con cuántos puntos se gana?" columns="grid-cols-1 sm:grid-cols-3">
                    {KICK_POINTS.map((meta) => (
                      <Option
                        key={meta}
                        active={settings.options.patadas.meta === meta}
                        title={`${meta} puntos`}
                        hint={meta === 3 ? "Rápida. Como 1 minuto." : meta === 5 ? "La normal. Como minuto y medio." : "Larga. Como 2 minutos: da tiempo de voltear el marcador."}
                        onClick={() => void save({ options: { ...settings.options, patadas: { ...settings.options.patadas, meta } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    En la plaza de Alubarna, Ohara chan de Sanji contra Ohara chan de Mr. 2; Ohara chan de Vivi presenta el duelo desde su balcón. Dos botones: Brinca y Patada. En el aire, la patada sale en picada; en el piso, te hace para atrás. <b className="font-semibold">Un solo golpe ya es un punto.</b>
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Quien falla queda vendido</b> un momento: ahí es cuando se le pega. <b className="font-semibold text-st-text">Si se acaban los 15 segundos,</b> el punto es de quien esté más cerca de la raya de en medio; así, esconderse no sirve. <b className="font-semibold text-st-text">Es parejo:</b> no hay nada al azar y cuenta cuándo tocó cada quien en su teléfono, no quién tiene mejor internet.
                  </p>
                </>
              ) : game === "marineford" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("marineford", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, marineford: { ...settings.options.marineford, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {start}
                  <p className="text-sm text-st-text">
                    Pelean de 2 a 4 personas en la plaza rota de Marineford, todos contra todos. Antes de empezar cada quien escoge en su teléfono a Luffy, Ace, Mihawk, Crocodile, Kizaru, Hancock, Buggy o Barbablanca (se vale repetir). Cada golpe le sube el % al otro y, mientras más %, más lejos sale volando. Al que sacan del escenario pierde una vida y regresa con las llamas de Marco.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Gana el último que quede con vidas.</b> Si se acaba el tiempo, quien tenga más; si van iguales, muerte súbita solo entre ellos. Nunca hay empate. <b className="font-semibold text-st-text">Los cuatro son parejos:</b> cada uno pega distinto, y todos pueden regresar si se caen. <b className="font-semibold text-st-text">Nada al azar:</b> no salen objetos ni ayudas. <b className="font-semibold text-st-text">En el celular</b> viene acostado, porque así se pelea mejor; se puede cambiar aquí mismo.
                  </p>
                </>
              ) : game === "sogeking" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("sogeking", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, sogeking: { ...settings.options.sogeking, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {start}
                  <p className="text-sm text-st-text">
                    En la isla de los francotiradores, Ohara chan de Sogeking contra Ohara chan de Van Augur, cada quien en su azotea y en primera persona. Con un pulgar caminan y con el otro apuntan: mantener el botón abre la mira y al soltarlo sale el tiro. Después de cada tiro hay que recargar: por eso sirve asomarse y meterse rápido, para que el otro gaste su tiro.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Pura puntería:</b> el tiro va derecho a donde está la mira, nada al azar. <b className="font-semibold text-st-text">Si ya estás tapado cuando llega la bala,</b> no te da. <b className="font-semibold text-st-text">Si se dan casi a la vez,</b> nadie suma y se repite. <b className="font-semibold text-st-text">Es parejo:</b> cuenta lo que cada quien vio en su teléfono, no quién tiene mejor internet. <b className="font-semibold text-st-text">En el stream</b> se ve a los dos a la vez, cada quien en su mitad, y cuando alguien cae se ve el golpe y luego la repetición con la bala.
                  </p>
                </>
              ) : game === "ruta" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("ruta", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, ruta: { ...settings.options.ruta, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {start}
                  <p className="text-sm text-st-text">
                    Un tablero de 2 a 8 personas con las islas del Grand Line; recibe Ohara chan de Roger. Cada quien tira el dado en su turno y, al final de cada ronda, todos juegan uno de los juegos de Ohara en versión corta, sin repetir hasta que ya salieron todos: hay 33 para 3 o 4 personas y unos 15 para 5 o más. Ganarlo da oro; con 20 de oro se lee un Poneglyph, que luego aparece en otra isla. Gana quien junte más Poneglyphs y, si empatan, quien tenga más oro.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Es para un rato largo:</b> 4 rondas son entre 10 y 16 minutos, 6 entre 13 y 20, y 10 más de 20. <b className="font-semibold text-st-text">Cómo se friegan:</b> Perona roba oro o Poneglyphs, la bomba de Buggy, el rayo de Foxy, el cambio de lugar de Law y los duelos. <b className="font-semibold text-st-text">Las últimas rondas son el Nuevo Mundo:</b> todo el oro vale doble. <b className="font-semibold text-st-text">A quien se le va el internet,</b> se le tira el dado solo para no detener a los demás. <b className="font-semibold text-st-text">Las reglas de cada juego no cambian las tuyas:</b> aquí siempre van cortos y sin kamikaze.
                  </p>
                </>
              ) : game === "memorama" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("memorama", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, memorama: { ...settings.options.memorama, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {start}
                  <p className="text-sm text-st-text">
                    El memorama de siempre, de 2 a 8 personas, en una barra de chocolate gigante con una carta de One Piece en cada cuadrito: de 16 a 30 cartas según cuántos jueguen. En tu turno tocas dos: si son par, te las llevas y sigues; si no, se tapan y le toca a otra persona. Gana quien junte más parejas. Cada partida trae otros personajes.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Pudding cambia los recuerdos:</b> cada tanto abre su tercer ojo, marca cartas y las cambia de lugar a la vista de todos; quien las siga con la mirada no pierde la cuenta. En Fácil no lo hace. <b className="font-semibold text-st-text">Nadie puede hacer trampa viendo el stream:</b> dónde está cada carta no sale en ningún teléfono hasta que alguien la voltea. <b className="font-semibold text-st-text">Si empatan en primer lugar,</b> salen 6 cartas más solo entre ellos: la primera pareja gana.
                  </p>
                </>
              ) : game === "poker" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("poker", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, poker: { ...settings.options.poker, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {settings.options.poker.entrada ? (
                    <StudioBanner tone="warning">Con esto la gente apuesta Berries que se cambian por premios. En México los juegos con apuesta piden permiso de Gobernación: consúltalo antes de usarlo en un live.</StudioBanner>
                  ) : null}
                  {start}
                  <p className="text-sm text-st-text">
                    Texas Hold’em de verdad, de 2 a 8 personas, en el casino flotante de Ohara chan de Gild Tesoro. A cada quien le dan 2 cartas que solo ve en su teléfono y en la mesa van saliendo 5. En su turno cada quien pasa, paga, sube o se retira. A quien se queda sin nada, Tesoro lo vuelve estatua de oro.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Jugando, nadie ve las cartas de nadie:</b> se enseñan hasta el final de la mano. El stream sí ve las de todos, con lo que tiene cada quien y su porcentaje de ganar; se apaga arriba. <b className="font-semibold text-st-text">Con entrada de Berries:</b> se cobran al empezar y al terminar cada quien se lleva lo que tenga enfrente; si cancelas o terminas la partida antes, se le regresan completos a todos. Solo entra quien acepte en su teléfono, con su cuenta y su Palmstreet vinculado. <b className="font-semibold text-st-text">Si tú juegas,</b> también pones y te llevas Berries de tu saldo. <b className="font-semibold text-st-text">A quien se le va el internet,</b> se le pasa o se retira solo hasta que vuelva. No tiene kamikaze.
                  </p>
                </>
              ) : game === "ocho" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("ocho", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, ocho: { ...settings.options.ocho, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {start}
                  <p className="text-sm text-st-text">
                    El ocho loco de siempre (tipo UNO), de 2 a 8 personas, en la cubierta del submarino de Ohara chan de Trafalgar Law. En su turno cada quien echa una carta del mismo color o del mismo número que la de arriba; si no tiene, toma una. El +2, el +4, la reversa y «¡Te salto!» son para fregar a los demás, y el 8 loco se echa cuando sea y escoge el color. Gana quien se quede sin cartas.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Con una carta hay que gritar «¡Última!»:</b> si se le pasa, cualquiera lo cacha con un botón y toma 2. <b className="font-semibold text-st-text">Jugando, nadie ve las cartas de nadie;</b> el stream sí ve las de todos y se apaga arriba. <b className="font-semibold text-st-text">A quien se le acaba el tiempo o se le va el internet,</b> se le juega solo para que nadie espere. <b className="font-semibold text-st-text">Mientras espera,</b> cada quien puede tocar una carta para dejarla lista y sale sola en su turno. <b className="font-semibold text-st-text">A los 4 minutos</b> sale la última vuelta y gana quien tenga menos cartas. <b className="font-semibold text-st-text">Si empatan en primer lugar,</b> juegan otra de 3 cartas solo entre ellos. No tiene kamikaze.
                  </p>
                </>
              ) : game === "wavers" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("wavers", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, wavers: { ...settings.options.wavers, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {start}
                  <p className="text-sm text-st-text">
                    Carreras en Skypiea, de 2 a 8 personas, cada quien en su waver. El waver acelera solo: se desliza el dedo para dar vuelta y, si se quedan de ese lado, derrapan; mientras más aguantan, más grande es el turbo al soltar. Hay cajas con objetos, monedas, rampas para planear y atajos.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Objetos:</b> Dial de turbo, nubes que se quedan tiradas, bolas que rebotan, tiburones del cielo que persiguen al de adelante, el rayo de Enel para quien va primero, Pierre para quien va hasta atrás… Al de atrás siempre le tocan los mejores. <b className="font-semibold text-st-text">Cada quien escoge en su teléfono</b> si maneja en Automático o Manual. <b className="font-semibold text-st-text">Es parejo:</b> lo que te pega se decide en tu teléfono, no en el de quien lo aventó. <b className="font-semibold text-st-text">A quien se le vaya el internet</b> lo maneja la computadora hasta que vuelva. En el ranking sale la mejor vuelta de cada pista. No tiene kamikaze.
                  </p>
                </>
              ) : game === "boxeo" ? (
                <>
                  <Choice label="¿A cuántas rondas?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((gana) => (
                      <Option
                        key={gana}
                        active={settings.options.boxeo.gana === gana}
                        title={gana === 1 ? "Una sola ronda" : `Gana quien se lleve ${gana}`}
                        hint={gana === 1 ? "Todo o nada. Como medio minuto de pelea." : gana === 2 ? "2 o 3 rondas. Como minuto y medio." : "De 3 a 5 rondas. Un poco más de 2 minutos."}
                        onClick={() => void save({ options: { ...settings.options, boxeo: { gana } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    En el barco de Foxy, Ohara chan de Luffy con afro contra Ohara chan de Foxy; Ohara chan de Usopp presenta la pelea. Dos botones: Golpe y Esquivar. Quien esquiva justo a tiempo contesta con un golpe mucho más fuerte.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Tocar a lo loco cansa:</b> sin aire te quedas parado un momento y te pegan más fuerte. <b className="font-semibold text-st-text">Quien no tira golpes</b> se lleva un tomatazo del público. <b className="font-semibold text-st-text">Es parejo:</b> cuenta cuándo tocó cada quien en su teléfono, no quién tiene mejor internet.
                  </p>
                </>
              ) : game === "manotas" ? (
                <>
                  <Choice label="¿A cuántas rondas?" columns="grid-cols-1 sm:grid-cols-3">
                    {([1, 2, 3] as const).map((gana) => (
                      <Option
                        key={gana}
                        active={settings.options.manotas.gana === gana}
                        title={gana === 1 ? "Una sola ronda" : `Gana quien se lleve ${gana}`}
                        hint={gana === 1 ? "Todo o nada. Como 45 segundos." : gana === 2 ? "2 o 3 rondas. Un poco más de 1 minuto." : "De 3 a 5 rondas. Como 2 minutos."}
                        onClick={() => void save({ options: { ...settings.options, manotas: { gana } } })}
                      />
                    ))}
                  </Choice>
                  {start}
                  <p className="text-sm text-st-text">
                    En Enies Lobby, Ohara chan de Franky contra Ohara chan de Rob Lucci, cada quien en su botón y Ohara chan de Robin en medio. Brincas, caes en tu botón y sale una mano gigante que le pega al otro; si la brinca, la mano da la vuelta y te pega a ti.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Cinco manotazos</b> y pierdes la ronda; al minuto la pierde quien lleve más. <b className="font-semibold text-st-text">Si nadie se anima,</b> Robin se aburre y les pega a los dos. <b className="font-semibold text-st-text">Es parejo:</b> cuenta cuándo tocó cada quien en su teléfono.
                  </p>
                </>
              ) : game === "corte" ? (
                <>
                  <p className="text-sm text-st-text">
                    Son 2 contra 2 en el Baratie. Cada pareja tiene la misma carne y un cuchillo larguísimo: uno mueve la punta de cerca y el otro la de lejos, y a los 10 segundos se corta donde quedó. Son 3 cortes, y después de cada uno salen los platos: se ve cuánto pesó cada mitad y cómo van. Dura menos de 2 minutos.
                  </p>
                  {start}
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Cada corte lo gana</b> la pareja que quedó más cerca de 50 y 50. <b className="font-semibold text-st-text">El último vale doble:</b> aunque alguien vaya 2 a 0, todavía se lo pueden empatar. <b className="font-semibold text-st-text">Si van iguales después de los 3:</b> una carne más. <b className="font-semibold text-st-text">Las parejas:</b> los lugares 1 y 2 son el equipo rojo y el 3 y 4 el azul; en la Sala, «Cambiar parejas» las arma de otra forma. <b className="font-semibold text-st-text">Si son menos de 4,</b> la computadora completa; también ayuda a quien se salga. <b className="font-semibold text-st-text">Ganan los dos:</b> Berries para cada quien y, si pones 2 premios, uno para cada uno. No tiene kamikaze.
                  </p>
                </>
              ) : game === "futbol" ? (
                <>
                  <Choice label="¿Cuánto dura el partido?" columns="grid-cols-1 sm:grid-cols-3">
                    {MATCH_SECONDS.map((dura) => (
                      <Option
                        key={dura}
                        active={settings.options.futbol.dura === dura}
                        title={dura === 60 ? "1 minuto" : `${dura / 60} minutos`}
                        hint={dura === 60 ? "Rápido: a veces lo decide un solo gol." : dura === 120 ? "El normal." : "Largo: da tiempo de voltear el marcador."}
                        onClick={() => void save({ options: { ...settings.options, futbol: { ...settings.options.futbol, dura } } })}
                      />
                    ))}
                  </Choice>
                  <Choice label="¿El público avienta cosas?" columns="grid-cols-1 sm:grid-cols-2">
                    {[true, false].map((on) => (
                      <Option key={String(on)} active={publicoOn(settings.options) === on} title={on ? "Sí, avienta" : "No, futbol limpio"} hint={on ? PUBLICO.hint : PUBLICO.off} onClick={() => void save({ options: { ...settings.options, futbol: { ...settings.options.futbol, publico: publicoTo(settings.options, on) } } })} />
                    ))}
                  </Choice>
                  <p className="text-xs text-st-subtle">Si no lo mueves, va con la dificultad: en Difícil y Extremo avientan; en Fácil y Normal, no.</p>
                  {start}
                  <p className="text-sm text-st-text">
                    La final de la Copa Grand Line: los Piratas de Luffy contra los Piratas de Buggy, de 1 contra 1 hasta 4 contra 4. Ohara chan de Koby cuida las dos porterías y Ohara chan de Helmeppo pita. Palanca y tres botones de un toque: con el balón, Pase, Tiro y Burlar; sin el balón, Pídela, Quitar y Pique.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Si acaba empatado,</b> sigue con gol de oro: el primero que meta gol gana. <b className="font-semibold text-st-text">El balón nunca sale:</b> rebota en las paredes. <b className="font-semibold text-st-text">Los equipos</b> se arman turnándose, para que siempre queden parejos; en la Sala, «Cambiar equipos» los arma de otra forma. <b className="font-semibold text-st-text">Con número impar,</b> la computadora completa; también juega por quien se salga. <b className="font-semibold text-st-text">Ganan todos los del equipo:</b> Berries para cada quien y, si pones premios, uno para cada uno. No tiene kamikaze.
                  </p>
                </>
              ) : game === "jala" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {countsOf("jala", settings.options).map((count) => (
                      <StudioField key={count.key} label={count.label} hint={count.hint}>
                        <StudioChips label={count.label} value={count.value} options={count.options} onChange={(n) => void save({ options: { ...settings.options, jala: { ...settings.options.jala, [count.key]: n } } })} />
                      </StudioField>
                    ))}
                  </div>
                  {start}
                  <p className="text-sm text-st-text">
                    La banda de Luffy contra el CP9 en Enies Lobby, de 1 contra 1 hasta 4 contra 4, con el vacío en medio. Una sola regla: picarle rápido al botón que brilla; cada toque es un jalón. Cada 2 o 3 segundos brilla otro y hay que cambiarse; a veces brillan dos (uno con cada pulgar) y a media ronda salen todos juntos en uno gigante. Quien se cambia más rápido da un tirón más fuerte. Quien pierde cae al vacío y rebota en la lona del Going Merry.
                  </p>
                  <p className="text-[13px] text-st-subtle">
                    <b className="font-semibold text-st-text">Al final</b> se ve cuánto jaló cada quien: su parte de la fuerza de su equipo, sus Doriki, cuántos toques dio, a qué velocidad y cuántas veces se resbaló. <b className="font-semibold text-st-text">Si se acaba el tiempo,</b> cae el equipo que tenga la cuerda más lejos. <b className="font-semibold text-st-text">Cuenta el promedio del equipo:</b> dos contra uno es parejo. <b className="font-semibold text-st-text">Picarle a los cuatro no sirve:</b> los apagados te hacen resbalar, y nadie suma más de 15 toques por segundo. <b className="font-semibold text-st-text">A quien no toque nada en unos 3 segundos</b> lo ayuda la computadora hasta que vuelva. <b className="font-semibold text-st-text">¿Alguien usa un programa?</b> Revísalo en Trampas. <b className="font-semibold text-st-text">Ganan todos los del equipo:</b> Berries para cada quien y, si pones premios, uno para cada uno. No tiene kamikaze.
                  </p>
                </>
              ) : game === "cofres" ? (
                <Choice label="¿Quién atiende?" columns="grid-cols-2 sm:max-w-md">
                  {CHEST_MODELS.map((model) => (
                    <Option key={model.value} active={settings.model === model.value} title={model.label} image={`/juegos/cofres/${model.value}.webp`} onClick={() => void save({ model: model.value })} />
                  ))}
                </Choice>
              ) : (
                <>
                  <Choice label="Cómo se maneja (cada forma guarda su dificultad)" columns="grid-cols-1 sm:grid-cols-2">
                    {TREN_MODES.map((option) => (
                      <Option key={option.value} active={tren.mode === option.value} title={option.label} hint={option.hint} onClick={() => void save({ options: { ...settings.options, tren: { ...tren, mode: option.value } } })} />
                    ))}
                  </Choice>
                  <p className="text-sm text-st-text">
                    {GAMES.tren.hint.es} Qué tan difícil es la vía dorada se elige junto a las cartas, en{" "}
                    <Link href="/studio/juegos/todos?juego=tren&ver=premios" className="font-semibold text-st-ink underline underline-offset-2">
                      Premios
                    </Link>
                    .
                  </p>
                </>
              )}
            </div>
          </StudioCard>
          <StudioCard>
            <StudioCardHeader title="¿Cómo se ve?" />
            <div className="p-4">
              <Choice label="En el teléfono" columns="grid-cols-1 sm:grid-cols-2">
                {[false, true].map((on) => (
                  <Option key={String(on)} active={ladoOf(game, settings.options) === on} title={on ? ladoText(game).name : game === "estampida" ? "Según la pantalla" : "Parado, o como lo traigan"} hint={on ? ladoText(game).hint : ladoText(game).off} onClick={() => void save({ options: { ...settings.options, lados: { ...settings.options.lados, [game]: on } } })} />
                ))}
              </Choice>
              {hasCameras(game) ? (
                <div className="mt-5">
                  <Choice label="En el stream" columns="grid-cols-1 sm:grid-cols-2">
                    {CAMERAS.options.map((o) => (
                      <Option key={o.value} active={camerasOf(game, settings.options) === o.value} title={o.label.es} hint={cameraHint(game, o.value)?.es ?? ""} onClick={() => void save({ options: { ...settings.options, unaCamara: { ...settings.options.unaCamara, [game]: o.value === 1 } } })} />
                    ))}
                  </Choice>
                </div>
              ) : null}
            </div>
          </StudioCard>
          {hasKamikaze(game) ? <KamikazeCard key={`kamikaze-${game}`} game={game} settings={settings} save={save} /> : null}
          {hasMaldad(game) ? <MaldadCard game={game} settings={settings} save={save} /> : null}
          {entradaOf(game, settings.options) ? null : <Berries key={game} game={game} settings={settings} save={save} />}
        </div>

        <StudioCard className="overflow-hidden lg:sticky lg:top-4">
          <StudioCardHeader title="Pruébalo" />
          {demo ? (
            <iframe key={demo} src={demo} title={`Probar ${GAMES[game].name.es}`} allow="autoplay" className="block h-[620px] w-full bg-black" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={GAMES[game].cover} alt="" className="block aspect-[4/3] w-full bg-st-muted object-cover" />
          )}
          <div className="flex flex-col gap-2 p-4">
            <StudioButton size="lg" onClick={() => setDemo(`${isTableGame(game) ? tableDemoHref(game, settings.options) : demoHref(game, settings.model, settings.prizeLevel, settings.options)}&t=${Date.now()}`)}>
              <Play className="h-4 w-4" /> {demo ? "Otra vez" : "Probar con estas reglas"}
            </StudioButton>
            <p className="text-xs text-st-subtle">{isTableGame(game) ? `${isTeamGame(game) ? "Es 2 contra 2: tu pareja y los otros dos juegan solos" : isBossGame(game) ? bossesIn(game, settings.options, 6) > 1 ? "Tú y una computadora son los Kizarus, contra cuatro que juegan solos" : `Tú eres ${bossName(game)} contra cinco que juegan solos` : `Juegas tú contra ${GAMES[game].table?.max === 2 ? "uno que juega solo" : GAMES[game].table?.max === 8 ? "cinco que juegan solos" : "tres que juegan solos"}`}. No guarda nada.` : "No guarda nada."}</p>
          </div>
        </StudioCard>
      </div>
    </>
  );
}

function Choice({ label, columns, children }: { label: string; columns: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-st-text">{label}</span>
      <div role="radiogroup" aria-label={label} className={cn("grid gap-2.5", columns)}>
        {children}
      </div>
    </div>
  );
}

function Option({ active, title, hint, image, onClick }: { active: boolean; title: React.ReactNode; hint?: string; image?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn("flex flex-col gap-1 rounded-st-md border bg-st-surface p-3 text-left transition-colors", active ? "border-st-gold ring-[3px] ring-st-gold/15" : "border-st-border hover:border-st-subtle/40")}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image ? <img src={image} alt="" className="mb-1 aspect-square w-full rounded-st-sm bg-st-muted object-cover" /> : null}
      <span className="flex items-center justify-between gap-1 text-sm font-semibold text-st-ink">
        {title}
        {active ? <Check className="h-4 w-4 shrink-0 text-st-gold-ink" /> : null}
      </span>
      {hint ? <span className="text-xs text-st-subtle">{hint}</span> : null}
    </button>
  );
}

type Save = (patch: Partial<ChestSettings>) => Promise<void>;

/** Si el juego tiene el botón «Sacrificio» y a los cuántos segundos se prende (dueño 2026-12-26). */
function KamikazeCard({ game, settings, save }: { game: KamikazeGame; settings: ChestSettings; save: Save }) {
  const { on, sec } = settings.options.kamikaze[game];
  const max = kamikazeMax(game);
  const set = (patch: Partial<Kamikaze>) => void save({ options: { ...settings.options, kamikaze: { ...settings.options.kamikaze, [game]: { on, sec, ...patch } } } });
  const fits = (text: string) => Math.floor(Number(text)) >= 1 && Math.floor(Number(text)) <= max;
  const { shown: draft, type, flush } = useTyping(String(sec), (text) => set({ sec: Math.floor(Number(text)) }), fits);
  const good = fits(draft);
  return (
    <StudioCard>
      <StudioCardHeader title="Kamikaze" description="El botón «Sacrificio»: agarras a un rival al azar y explotan juntos. Solo sale con más de 2 en pie." />
      <div className="flex flex-col gap-5 p-4">
        <Choice label="¿Hay kamikaze en este juego?" columns="grid-cols-1 sm:grid-cols-2">
          <Option active={on} title="Sí" hint={game === "cuerda" ? "Se activa con un toque, para que no te alcance la cuerda." : "Se activa manteniendo presionado el botón."} onClick={() => set({ on: true })} />
          <Option active={!on} title="No" hint="El botón no sale." onClick={() => set({ on: false })} />
        </Choice>
        {on ? (
          <StudioField label="¿A los cuántos segundos se activa?" hint={good ? `Antes sale apagado con su cuenta regresiva.${game === "domino" ? " La partida dura 10 segundos." : ""}` : `Pon un número del 1 al ${max}.`}>
            <StudioInput type="number" inputMode="numeric" min={1} max={max} value={draft} aria-invalid={!good} className="w-28" onChange={(e) => type(e.target.value)} onBlur={flush} />
          </StudioField>
        ) : null}
      </div>
    </StudioCard>
  );
}

/** Una forma de fregar a los demás en juegos que no la traían (dueño 2026-12-28). Viene apagada, menos en La subida de Katakuri, Los muros de Pica y Las puertas de Enies Lobby. */
function MaldadCard({ game, settings, save }: { game: MaldadGame; settings: ChestSettings; save: Save }) {
  const on = settings.options.maldad[game];
  const set = (value: boolean) => void save({ options: { ...settings.options, maldad: { ...settings.options.maldad, [game]: value } } });
  return (
    <StudioCard>
      <StudioCardHeader title="Maldad" description="Para fregar a los demás. Ser malo no da puntos; al final sale quién fue el más malo." />
      <div className="p-4">
        <Choice label="¿Hay maldad en este juego?" columns="grid-cols-1 sm:grid-cols-2">
          <Option active={!on} title="No" hint="Se juega como siempre." onClick={() => set(false)} />
          <Option active={on} title={`Sí: ${MALDADES[game].name.toLowerCase()}`} hint={MALDADES[game].hint} onClick={() => set(true)} />
        </Choice>
      </div>
    </StudioCard>
  );
}

function Berries({ game, settings, save }: { game: GameKey; settings: ChestSettings; save: Save }) {
  const { shown: draft, type, flush } = useTyping(settings.berries[game], (next) => void save({ berries: { ...settings.berries, [game]: next } }));
  const table = isTableGame(game);
  const labels = table ? berryLabels(game, draft.length) : game === "tren" ? ["Máximo por partida"] : ["Por cada cofre", "Máximo por partida"];
  const how = isTeamGame(game) ? (game === "corte" ? "Ganan los dos de la pareja." : "Ganan todos los del equipo.") : table ? "Por lugar, no por puntos." : game === "tren" ? "Gana los berries que junte (10 monedas = 1), hasta este máximo." : "Por cada cofre que abra, hasta el máximo.";
  return (
    <StudioCard>
      <StudioCardHeader title="Berries" description={`${how} Llegan a su saldo al terminar. 0 = sin Berries.`} />
      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
        {draft.map((amount, i) => (
          <label key={i} className="flex flex-col gap-1 text-xs text-st-subtle">
            {labels[i]}
            <StudioInput
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_BERRIES}
              value={amount}
              onChange={(e) => {
                const value = Math.min(MAX_BERRIES, Math.max(0, Math.floor(Number(e.target.value)) || 0));
                type(draft.map((n, k) => (k === i ? value : n)));
              }}
              onBlur={flush}
            />
          </label>
        ))}
      </div>
    </StudioCard>
  );
}
