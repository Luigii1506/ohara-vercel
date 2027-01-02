export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { ChestError } from "@/lib/chests/errors";
import { hostOf, meOf } from "@/lib/chests/invita";
import { addPeople, callMatch, callRoll, cancelTorneo, decideMatch, drawAgain, dropPeople, keepHere, newTorneo, redoMatch, replacePerson, reshape, setGame, setLive, setPrize, setTorneo, showBracket, skipMatch, startTorneo, swapPlayers, torneoBoard } from "@/lib/chests/torneo";

/**
 * Studio → Juegos → Torneos (solo ADMIN, lo cuida middleware.ts; lib/chests/torneo/index.ts). Todo contesta el tablero como quedó.
 *   GET ?id=      → el tablero; sin id, el que se juega o el borrador más nuevo
 *   POST { op, id, … }:
 *     new { open }                               → un borrador con la gente del último live; open = vacío, entra quien escriba «!torneo» y tenga ficha
 *     set { name, config }                       → los ajustes que cambiaron
 *     live { liveIds, open }                        → la gente de otro live (los que puso el dueño se quedan)
 *     add { customerIds } | me { key } | drop { customerIds } | swap { a, b } | draw { what: "gente" | "juegos" }
 *     roll { on, again } | keep                  → pasar lista («!torneo» en el stream) | la llave solo con quienes confirmaron
 *     game { match | round, index, game }        → el juego de una partida o de toda una ronda
 *     prize { prizeId, place, add }
 *     start | cancel                             → un borrador se borra; uno empezado se cancela y regresa las fichas
 *     reshape { config, order, games, mark }     → cambiar la llave a medio torneo: quiénes siguen (en orden), de cuántos y a qué; lo jugado se guarda
 *     skip { match }                             → falta alguien: le toca a la que sigue de la misma ronda y luego se regresa a esta
 *     call { match } | decide { match, ids } | redo { match } | replace { customerId, into }
 *     show { on }                                → la llave en el stream
 */

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: unknown) => {
  if (error instanceof ChestError) return json({ error: error.message }, 409);
  console.error("[admin/torneos]", error);
  return json({ error: "Algo falló" }, 500);
};

export async function GET(request: NextRequest) {
  try {
    return json(await torneoBoard(request.nextUrl.searchParams.get("id")));
  } catch (error) {
    return fail(error);
  }
}

type Body = Record<string, unknown>;
/** Con qué cliente juega el dueño. */
async function addMe(body: Body) {
  const host = await hostOf(body.key);
  if (!host) throw new ChestError("No encontramos tu cuenta.");
  const { id: customerId, name, avatarUrl } = await meOf(host);
  return addPeople(body.id, [], { customerId, name, avatarUrl });
}
const OPS: Record<string, (body: Body) => Promise<unknown>> = {
  set: (b) => setTorneo(b.id, b),
  live: (b) => setLive(b.id, b.liveIds, typeof b.open === "boolean" ? b.open : undefined),
  add: (b) => addPeople(b.id, b.customerIds),
  me: addMe,
  drop: (b) => dropPeople(b.id, b.customerIds),
  roll: (b) => callRoll(b.id, b.on === true, b.again === true),
  keep: (b) => keepHere(b.id),
  swap: (b) => swapPlayers(b.id, b.a, b.b),
  draw: (b) => drawAgain(b.id, b.what),
  game: (b) => setGame(b.id, b),
  prize: (b) => setPrize(b.id, b.prizeId, b.place, b.add === true),
  start: (b) => startTorneo(b.id),
  reshape: (b) => reshape(b.id, b),
  call: (b) => callMatch(b.id, b.match),
  skip: (b) => skipMatch(b.id, b.match),
  decide: (b) => decideMatch(b.id, b.match, b.ids),
  redo: (b) => redoMatch(b.id, b.match),
  replace: (b) => replacePerson(b.id, b.customerId, b.into),
  show: (b) => showBracket(b.id, b.on === true),
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Body;
    if (body.op === "new") return json(await torneoBoard(await newTorneo(body.open === true), true));
    if (body.op === "cancel") {
      await cancelTorneo(body.id);
      return json(await torneoBoard(null, true));
    }
    const run = OPS[String(body.op)];
    if (!run) return json({ error: "Operación desconocida" }, 400);
    await run(body);
    return json(await torneoBoard(body.id, true));
  } catch (error) {
    return fail(error);
  }
}
