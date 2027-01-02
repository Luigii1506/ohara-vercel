# ohara-juegos: las mesas (de 2 a 8)

Un worker de Cloudflare con una sala por mesa (Durable Object). El plan gratis alcanza. Va aparte de `cloudflare-live`: un error aquí
nunca toca el overlay del stream.

## Subirlo (una vez, y cada que cambien las reglas de un juego de mesa)

1. `cd cloudflare-juegos && npm install`
2. `npx wrangler whoami` → tiene que decir la MISMA cuenta de Cloudflare donde está `ohara-live-worker`.
3. `npm run deploy` → al final dice la dirección (`https://ohara-juegos.….workers.dev`).
4. `npx wrangler secret put JUEGOS_SECRET` → pegar el MISMO valor que `JUEGOS_SECRET` en Vercel (solo la primera vez; lo hace el dueño). Es una llave solo de los juegos: el overlay usa otra (`LIVE_BROADCAST_SECRET`) y no se toca.
5. En Vercel: `JUEGOS_URL` = la dirección del paso 3 → volver a desplegar.

Sin `JUEGOS_URL`, Studio → Juegos avisa «Falta conectar las mesas» y lo demás sigue igual. Vercel NO despliega este worker: si cambias
`public/juegos/<juego>/<juego>-reglas.js`, hay que repetir el paso 3, o el teléfono y la sala jugarían con reglas distintas.

## Tu voz y los comentarios dentro de los juegos (`src/vivo.ts`)

Los comentarios funcionan con solo subir el worker. La voz necesita una app de Cloudflare Realtime (la crea el dueño, una vez):

1. Panel de Cloudflare, en la MISMA cuenta de `ohara-juegos` → Realtime → Serverless SFU → crear una app («ohara-voz»).
2. `npx wrangler secret put REALTIME_APP_ID` → pegar el App ID.
3. `npx wrangler secret put REALTIME_APP_SECRET` → pegar el App Secret (solo se ve al crearla).

Probar sin live: Studio → Ajustes → Voz → «Empezar a escuchar» y «Probar sin live»; en el teléfono, `/juegos#vivo`.

## Probarlo aquí

`npm run dev` (puerto 8788, con `JUEGOS_SECRET=secreto-local` en `.dev.vars`) y `node prueba.mjs`: 4 jugadores por WebSocket,
uno se va y regresa, y el resultado se insiste hasta que Ohara contesta. Correrla sola: cuenta los avisos de la sala de espera.

Del sacrificio (todos los juegos): `node prueba-sacrificio-reglas.mjs` (solo reglas, sin sala; también juega «a lo loco» con pausas) y
`node prueba-sacrificio.mjs` (5 juegos a la vez, con 4 y con 3 personas).
De la sala con todos los juegos a la vez, con computadoras: `node prueba-mesas.mjs [juego,juego…]`; con `REINICIA=40` delante, apaga la sala de golpe a los 40 s y revisa que
todas sigan y terminen.
De las computadoras (todos los juegos, partidas completas con el reloj acelerado): `node prueba-computadoras.mjs [juego] [partidas]`.
De la cámara de OBS (a quién enseña y cuándo corta): `node prueba-director.mjs`. Del póker: `node prueba-poker.mjs [partidas]` (solo reglas, sin sala) y `node prueba-poker-sala.mjs` (con la sala prendida: quién recibe las cartas de todos; con `ocho` al final, el ocho loco). De El ocho loco de Law: `node prueba-ocho.mjs [partidas] [--sim]` (solo reglas, sin sala; `--sim` = cuánto dura y qué tan parejo es). De La ruta del Grand Line: `node prueba-ruta.mjs [partidas] [--largo] [--juegos]` (sin sala; `--juegos` = cada juego adentro del tablero con todas las cantidades de gente, tarda unos 10 min). De La batalla de Marineford: `node prueba-marineford.mjs [peleas]` (motor, sala y teléfonos con retraso, sin sala de verdad). De El Nervioso de Hawkins: `node prueba-nervioso.mjs [partidas] [--sim]` (solo reglas, sin sala; `--sim` = cuánto dura y qué tan parejo es). De Las puertas de Enies Lobby: `node prueba-puertas.mjs [partidas]` (solo reglas, sin sala). De la Carrera de wavers: `node prueba-wavers.mjs [carreras] [--sim]` (solo reglas, sin sala). De Los recuerdos de Pudding: `node prueba-memorama.mjs [partidas] [--sim]` (solo reglas, sin sala). De El berrinche de Big Mom: `node prueba-bigmom.mjs [partidas] [--sim]` (solo reglas, sin sala). Del puente: `node prueba-puente.mjs` (solo reglas, sin sala). De Kaido dormido: `node prueba-kaido.mjs` (igual). De Cacería en Thriller Bark: `node prueba-caceria.mjs` (igual). De Davy Back: `node prueba-saqueo.mjs` (igual). De La foto de SE BUSCA: `node prueba-foto.mjs [partidas]` (igual; tarda, con 150 basta). De Guerra de nieve en Drum: `node prueba-nieve.mjs` (igual). De La mirada de Hancock: `node prueba-hancock.mjs` (igual; `--sim` = cuánto dura y qué tan parejo es). De La cara de Mr. 2: `node prueba-mueca.mjs` (igual; `--sim`). De La trampa de colores: `node prueba-colores.mjs` (igual). De La plaga: `node prueba-plaga.mjs` (igual). De Las manotas de Robin: `node prueba-manotas.mjs` (igual; `--sim` = cuánto dura y qué tan parejo es). De Boxeo pirata: `node prueba-boxeo.mjs` (igual; `--sim` = cuánto dura). De Los muros de Pica: `node prueba-pica.mjs [partidas]` (igual; con `--sim` al final = cuánto dura). De Duelo de patadas: `node prueba-patadas.mjs` (igual; `--sim` = quién gana y cuánto dura). De Sogeking contra Van Augur: `node prueba-sogeking.mjs` (igual; también juega cada configuración entre computadoras). De El corte de Sanji: `node prueba-corte.mjs` (igual). De Las arenas de Crocodile: `node prueba-crocodile.mjs [partidas]` (igual). De El libro de Mont-d'Or: `node prueba-libro.mjs [partidas]` (igual; `--sim` = cuánto dura y qué tan parejo es). De La estampida de los dugongos: `node prueba-estampida.mjs [partidas]` (igual; con 14 basta). De Castillos en Playa Ángel: `node prueba-castillo.mjs [partidas]` (igual; `--sim` = cuánto se construye y cuánto se tira). De La mesa de Luffy: `node prueba-banquete.mjs [partidas]` (igual; `--sim` = más partidas para medir qué tan parejo es). De Los pájaros del sur: `node prueba-pajaros.mjs [partidas]` (igual). De La bandera de Barbablanca: `node prueba-bandera.mjs [partidas]` (igual; `--sim` = cuánto dura). De Las manos de Buggy: `node prueba-buggy.mjs [partidas]` (igual; revisa que siempre gane una sola persona). De La jaula de Doflamingo: `node prueba-jaula.mjs [partidas]` (igual). De El sumo de Wano: `node prueba-sumo.mjs [partidas]` (solo reglas). De El hielo de Aokiji: `node prueba-hielo.mjs [partidas]` (igual; con 140 basta, `--sim` = cuánto dura). De La fuga de Impel Down: `node prueba-impel.mjs [partidas]` (igual; `--rutas` = vuelve a sacar las salidas de las torres vacías). De La subida de Katakuri: `node prueba-katakuri.mjs [partidas]` (igual; `--muestra` = busca partidas en que la jugada de la entrada sale bien). De Escondidos en Dressrosa: `node prueba-dressrosa.mjs [partidas]` (igual; revisa que nadie sepa quién es cada objeto. Si cambian el mapa o los objetos: `node acomodos-dressrosa.mjs`). De La luz de Imu: `node prueba-imu.mjs [partidas]` (igual; revisa que a Imu, a OBS y a quien mira nunca les llegue dónde está nadie; `--sim` = cuánto gana Imu y cuánto dura). De Kizaru dispara: `node prueba-kizaru.mjs` (igual; `--sim`). De Futbol pirata: `node prueba-futbol.mjs [partidas]` (igual; `--sim` = cuánto dura y qué tan parejo es). De La cuerda de Enies Lobby: `node prueba-jala.mjs [partidas] [--sim]` (igual).

## Quién manda

La sala NO empieza sola (a menos que `auto` sea true): Ohara le dice `/start` (con las opciones), `/pause`, `/resume`, `/end` (terminar sin
ganador) y `/cancel`. En pausa nadie puede jugar y el reloj no corre; una pausa olvidada 2 horas termina la partida.

## Qué se guarda y cuándo duerme (dueño 2026-12-29)

Mientras se juega, la partida y su reloj viven en la memoria de la sala: cada cosa que se guarda detiene un momento los avisos a los teléfonos y se cobra
(antes ~470 por partida, ahora ~26). Solo se guarda una foto (`foto` = `{ at, state }`) cada `FOTO_MS` 10 s, y un despertador de respaldo cada
`RESPALDO_MS` 60 s. **Nunca poner un `storage.put` ni un `setAlarm` en cada jugada o cada paso.** Lo que sí se guarda al momento: entrar, empezar, pausar y terminar.

- **Si Cloudflare reinicia la sala**, sigue desde la última foto como después de una pausa (`volviendo`: espera `VUELVEN_MS` a los teléfonos y sigue con 3, 2, 1):
  nadie pierde por el corte y se repiten cuando mucho 10 segundos. Por eso el estado es JSON puro y `resume` tiene que aguantar cualquier momento.
- **Cuando no se juega** (esperando, en pausa, al terminar) la sala duerme con todos conectados y no se cobra: el teléfono manda «p» suelto y Cloudflare lo contesta
  solo. Un `setTimeout` o `setInterval` olvidado la dejaría despierta.
- **Subir una versión** con una partida en curso ya no la corta: esa sala sigue con la suya hasta que duerme (`code_update_strategy` en `wrangler.toml`, máximo 30 min;
  pide wrangler 4: `npm install`). Cloudflare no lo garantiza, así que con el live al aire mejor entre mesas.

Cada lugar está abierto en un teléfono a la vez (`locks`); si en el de antes ya no está, otro puede entrar, también a media partida. Quien ya entró
(`came`) sigue en la partida aunque se haya salido al empezar; quien no estuvo nunca llega a Ohara con `out` y recupera su ficha. `/free` suelta un lugar.

## Un juego nuevo

1. Reglas puras en `public/juegos/<juego>/<juego>-reglas.js` y en `GAMES` de `src/index.ts`:
   - `KEY`, `MIN`, `MAX`
   - `create(cuántos, seed, now, options)` → estado (JSON puro: si la sala se reinicia, sigue donde iba). `options` = lo que el dueño eligió
     en Studio → Juegos → Reglas
     (`mantra` recibe además `options.lote` = las cartas con sus respuestas: las arma Ohara, quitarlo de `view`)
   - `move(state, seat, data, now)` → ¿valió la jugada? · `advance(state, now)` lo que pasa con el tiempo · `wakeAt(state)` cuándo despertar
   - `resume(state, now, pausedAt)` → seguir después de una pausa sin que nadie pierda por ella
   - `ligero(state, seat, data)` (opcional) → el pedacito que basta mandar cuando esa jugada fue solo caminar (`{ t: "v", d }`), o null = mandar todo. Un
     sacrificio siempre manda todo (lo cuida `conSacrificio`): si no, nadie ve la animación.
     Lo usa `carta`, donde los cuatro se mueven todo el tiempo
   - Nombres reservados: además de los de esta lista, la sala usa `para`, `toca`, `registro` y `sacrificios` si las reglas los exportan. Una función propia que se llame `toca` hace que los pedacitos no le lleguen a
     nadie y todos se vean a brincos (pasó en Impel Down; con `#prueba=1` no se nota). `prueba-mesas.mjs` lo revisa: un juego con `ligero` que manda 0 pedacitos sale mal.
   - `registro(state)` (opcional) → cómo jugó cada lugar, para revisar trampas: va SOLO a Ohara al terminar (`saveTaps`). Lo usan `domino` y `espadas`; quitarlo de `view`
   - (quién se sacrificó y a quién se llevó también va a Ohara al terminar, `sacrificios`: lo hace `conSacrificio`, el juego no pone nada)
   - `view(state)` lo que se manda a TODOS (quitar aquí lo que nadie debe saber) · `places(state)` lugares, o null si no ha terminado
   - `relleno(state)` (opcional) → lugares que maneja la sala además de las computadoras de la mesa, y `previo(options, seed)` (opcional) → lo que el teléfono necesita desde que espera (`msg.previo`). Los usa `wavers`: llena la carrera hasta 8, maneja a quien se le fue el internet y arma la pista que tocó.
   - `para(view, seat)` y `toca(state, bit, seat)` (opcionales, juegos con secretos) → lo que le toca ver a ese lugar (−1 = quien mira y OBS; −2 = OBS con la llave que ve todo: `poker` y `ocho`) y si le llega ese pedacito. Lo usa `imu`: Imu y el stream no saben dónde se escondió nadie.
2. La pantalla en `public/juegos/<juego>/` con las piezas de `public/juegos/motor/` (`sala`, `avatar`, `escena`, `sonido`).
   El sacrificio ya viene hecho: `const R = conSacrificio(REGLAS)`, `crearSacrificio({…})` de `motor/sacrificio.js`, el reloj del juego =
   `sacri.hora(real())`, `sacri.activo()` cuenta como pausa y `sacri.pinta(dt)` antes de `stage.pintar(dt)` (ver `cuerda/cuerda.js`). En la
   sala lo pone `mesa()` en `GAMES`. Si existe y a los cuántos segundos: `options.sac` (Studio → Reglas → Kamikaze). Un juego de 2 va sin sacrificio (`coliseo`, `espadas`, `devuelvela`, `manotas`, `boxeo`, `patadas`, `sogeking`: `R` = sus reglas tal cual), `nervioso` también (toda la pantalla es su botón), y uno de equipos o de uno contra todos (`kizaru`, `banaro`) también (`corte`: `create` recibe en `options.lugares` el color de cada lugar: 0 y 1 un equipo, 2 y 3 el otro; `futbol` y `jala`: pares contra nones); igual `hancock`, `mueca`, `poker` y `ocho`. Pide que cada jugador tenga `in`/`out` (o `lives`) y que `resume` siga con 3, 2, 1.
   Maldad (opcional, apagada: `options.maldad === true` solo si el dueño la prende en Studio → Reglas o en esa mesa): las reglas agregan sus campos y movidas SOLO con ella; sin ella el estado y `view` quedan idénticos.
   La traen `puente`, `mueca`, `kaido` y `libro` (`motor/maldad.js`); cada `prueba-<juego>.mjs` tiene su apartado.
   El botón de sonido (`#mute`) = `botonera({ T, abrir, efectos })` de `motor/botonera.js` (Música · Efectos · Voz de Ohara).
   Si usa su propio sonido: la música va por `bajaMusica` de `motor/habla.js`. Lo pegado a la orilla de arriba usa `var(--sat, env(safe-area-inset-top))`.
3. Sus computadoras en `public/juegos/<juego>/<juego>-bot.js`: `crearBots(lugares) → paso(s, t, juega)` (ver `public/juegos/motor/computadora.js`; donde se camina, `caminantes`), y su renglón
   en `src/computadoras.ts`. Con eso juegan en la prueba (`#prueba=1`) y en la sala privada (un lugar con `bot`). Solo deben ver lo mismo que una persona. `node prueba-computadoras.mjs <juego> 5`.
4. Su nombre y textos, con `table: { min, max }`, en `GAMES` de `lib/chests/rules.ts`.

Fila, fichas, Berries, premios, Studio y OBS ya son comunes.

**Antes de subirlo, ábrelo con UNA sola persona esperando** (`op: quick` con una persona): en el live casi siempre alguien llega primero, y si el juego
da por hecho que ya hay dos, a esa persona le sale «El juego no cargó» (así estaban el Coliseo, Guerra de nieve y La mesa de Luffy).

## Límite conocido

La secuencia completa de la ronda viaja al teléfono cuando empieza a enseñarse, y también lo que ya repitieron los demás (la pantalla lo
esconde mientras tú repites): alguien técnico podría leerlo. Las rondas que siguen no viajan.
