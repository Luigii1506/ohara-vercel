export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { setNotice } from "@/lib/chests/notice";
import { chestsOnAir, setChestsOnAir } from "@/lib/chests/obs";
import { peopleBoard, personBoard } from "@/lib/chests/people";
import { addPrize, givePrize, prizeBoard, removePrize, returnPrize } from "@/lib/chests/prizes";
import { callTable, cancelTable, freeSeat, moveSeat, nameSeat, newSeatLink, pauseTable, seatPlayer, skipPlayer, startTable, tablePrize, testTable, unseatPlayer } from "@/lib/chests/tables";
import { ChestError, chestBoard, createGameLinks, expelPerson, gameLinks, getChestSettings, giftPlays, previewProduct, removePlay, restorePlay, saveChestSettings, takePlay, watchPlay } from "@/lib/chests";

/**
 * Studio → Juegos (solo ADMIN, lo cuida middleware.ts).
 *   GET ?live=<liveId>&game=<juego> → tabla del live, fila y mesas, ajustes y lives con partidas
 *   GET ?setup=1         → solo los ajustes y cómo está en OBS (pestañas «Reglas» y «En el stream»)
 *   GET ?prizes=1        → cartas de premio: las que quedan y las que ya se ganaron
 *   GET ?people=1&live=<liveId|all>&game= → todas las personas del juego y cómo van (pestaña «Personas»)
 *   GET ?person=<cliente>&game= → una persona: sus fichas una por una
 *   GET ?play=<id>       → una partida con todo lo que pasó (el juego la repite o la sigue en vivo)
 *   GET ?product=<texto> → qué productos recientes atrapa ese texto
 *   GET ?links=1         → los links sin usuario que se generaron (pestaña «Links»)
 *   POST op: settings | gift { game, customerIds, source, liveId } | remove { id } (también cancela un link)
 *           | link_create { game, count, name } → links para jugar sin cuenta (lib/chests `createGameLinks`)
 *           | take { customerId, game } (quitarle una ficha) | expel { customerId, game } (sacarla de la fila: todas) | restore { ids } (deshacer)
 *           | notice { show, auto } → el aviso «¡Les toca!» del stream (lib/chests/notice.ts)
 *           | prize_add { cardId | key | name, code, imageUrl, quantity } | prize_remove { key } | prize_return { id }
 *           | prize_give { prizeId, playId } → premios físicos (lib/chests/prizes.ts)
 *           | table_call { game, customerIds } | table_test { game } | table_name { id, place, customerId | name } (mesa de prueba) | table_free { id, place } (que entre otro teléfono) | table_link { id, place } (link nuevo, mesa de prueba) | table_start { id } | table_pause { id, stop } | table_cancel { id }
 *           | table_skip { id, customerId } | table_seat { id, customerId, outId } | table_prize { id, prizeId, add } → mesas (lib/chests/tables.ts)
 *           | obs { playId | tableId | null, auto, sound, box } → qué sale en OBS, dónde y de qué tamaño (lib/chests/obs.ts)
 */

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const prizes = async () => {
  const [board, settings] = await Promise.all([prizeBoard(), getChestSettings()]);
  return { ...board, settings };
};
const fail = (error: unknown) => {
  if (error instanceof ChestError) return json({ error: error.message }, 409);
  console.error("[admin/juegos]", error);
  return json({ error: "Algo falló" }, 500);
};

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    if (params.has("play")) {
      const play = await watchPlay(Math.floor(Number(params.get("play"))) || 0);
      return play ? json({ play }) : json({ error: "Esa partida no existe" }, 404);
    }
    if (params.has("product")) return json({ products: await previewProduct(params.get("product") ?? "") });
    if (params.has("people")) return json(await peopleBoard(params.get("live"), params.get("game")));
    if (params.has("person")) return json(await personBoard(Math.floor(Number(params.get("person"))) || 0, params.get("game")));
    if (params.has("prizes")) return json(await prizes());
    if (params.has("links")) return json({ links: await gameLinks() });
    if (params.has("setup")) return json({ settings: await getChestSettings(), onAir: await chestsOnAir() });
    return json(await chestBoard(params.get("live"), params.get("game")));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    switch (body.op) {
      case "settings":
        return json({ settings: await saveChestSettings(body) });
      case "gift":
        return json({ made: await giftPlays({ game: body.game, customerIds: body.customerIds, source: body.source, liveId: body.liveId }) });
      case "link_create":
        return json({ made: await createGameLinks({ game: body.game, count: body.count, name: body.name }) });
      case "remove":
        await removePlay(Math.floor(Number(body.id)));
        return json({ ok: true });
      case "take":
        return json({ id: await takePlay(body.customerId, body.game) });
      case "restore":
        for (const id of Array.isArray(body.ids) ? body.ids.slice(0, 500) : [body.id]) await restorePlay(Math.floor(Number(id)) || 0);
        return json({ ok: true });
      case "expel":
        return json({ ids: await expelPerson(body.customerId, body.game) });
      case "notice":
        return json({ notice: await setNotice({ show: body.show, auto: body.auto }) });
      case "prize_add":
        await addPrize(body);
        return json(await prizes());
      case "prize_remove":
        await removePrize(body.key);
        return json(await prizes());
      case "prize_return":
        await returnPrize(Math.floor(Number(body.id)));
        return json(await prizes());
      case "prize_give":
        await givePrize(body.prizeId, body.playId);
        return json({ ok: true });
      case "table_call":
        await callTable(body.game, body.customerIds);
        return json({ ok: true });
      case "table_test":
        await testTable(body.game);
        return json({ ok: true });
      case "table_name":
        await nameSeat(body.id, body.place, { customerId: body.customerId, name: body.name });
        return json({ ok: true });
      case "table_free":
        await freeSeat(body.id, body.place);
        return json({ ok: true });
      case "table_link":
        return json({ href: await newSeatLink(body.id, body.place) });
      case "table_start":
        await startTable(body.id);
        return json({ ok: true });
      case "table_pause":
        await pauseTable(body.id, body.stop === true);
        return json({ ok: true });
      case "table_seat":
        await seatPlayer(body.id, body.customerId, body.place);
        return json({ ok: true });
      case "table_move":
        await moveSeat(body.id, body.from, body.to);
        return json({ ok: true });
      case "table_unseat":
        await unseatPlayer(body.id, body.customerId);
        return json({ ok: true });
      case "table_cancel":
        await cancelTable(body.id);
        return json({ ok: true });
      case "table_skip":
        await skipPlayer(body.id, body.customerId);
        return json({ ok: true });
      case "table_prize":
        await tablePrize(body.id, body.prizeId, body.add === true);
        return json({ ok: true });
      case "obs":
        return json({ onAir: await setChestsOnAir({ playId: body.playId, tableId: body.tableId, auto: body.auto, sound: body.sound, box: body.box }) });
      default:
        return json({ error: "Operación desconocida" }, 400);
    }
  } catch (error) {
    return fail(error);
  }
}
