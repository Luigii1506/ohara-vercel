export const dynamic = "force-dynamic";
export const maxDuration = 30;

import { NextRequest, NextResponse } from "next/server";
import { ChestError, cancelLink, chestBoard, createGameLinks, gameLinks, getChestSettings, saveChestSettings, saveRules, watchPlay } from "@/lib/chests";
import { dropFichasOf, fichaProducts, giftFichas, issueFichas, restorePlay, takeBackFichas, takeFicha } from "@/lib/chests/fichas";
import { hostOf, meOf } from "@/lib/chests/invita";
import { setNotice } from "@/lib/chests/notice";
import { chestsOnAir, setChestsOnAir, setObsCam } from "@/lib/chests/obs";
import { peopleBoard, personBoard } from "@/lib/chests/people";
import { addMesa, mesaBack, orderMesas, setProduct } from "@/lib/chests/plan";
import { addPrize, givePrize, prizeBoard, removePrize, returnPrize } from "@/lib/chests/prizes";
import { STREAM_TABLES, productKey } from "@/lib/chests/rules";
import { dayResults, showResults } from "@/lib/chests/results";
import { changeMesa, closeSala, endMesa, hostAlways, hostIn, makeBoss, mesaFirst, openSala, prizeFor, putIn, quickGame, removeMesa, restPerson, salaBoard, showSala, swapTeams, syncSala, takeOut, tiebreak } from "@/lib/chests/sala";
import { rankOut, studioMatches, studioRanking } from "@/lib/chests/rankingServer";
import { sacrificeBoard } from "@/lib/chests/sacrifices";
import { pullsBoard, reactionsBoard, tapsBoard } from "@/lib/chests/tapsBoard";
import { cancelTable, freeSeat, nameSeat, newSeatLink, pauseTable, startTable, testTable } from "@/lib/chests/tables";
import { tickTorneos } from "@/lib/chests/torneo";

/**
 * Studio → Juegos y la Sala de En vivo (solo ADMIN, lo cuida middleware.ts).
 *   GET                       → la sala: mesas, fila de juegos y quién está adentro (lib/chests/sala.ts)
 *   GET ?game=<juego>&live=   → la tabla de un juego en un live
 *   GET ?setup=1              → ajustes y cómo está en OBS            · ?products=1 → qué productos dan ficha
 *   GET ?prizes=1 · ?links=1  → premios · links sin usuario           · ?play=<id>  → una partida, para verla
 *   GET ?taps=1&live=         → Dominó: cómo tocó cada quien, para revisar trampas (lib/chests/taps.ts); con &game=espadas, qué tan rápido reaccionó
 *   GET ?people=1&live=<id|all> · ?person=<cliente>                   → fichas de cada quien
 *   GET ?sacrifices=1&live=<id|all|guest>                            → quién se sacrificó y a quién se llevó
 *   GET ?ranking=1&game=&live=<id|all|semana|guest>                  → tabla, marcas y récords · ?matches=1&game=&live=&who=&before= → el historial, de 20 en 20
 *   POST, casi todo contesta { ok } y las que mueven la sala, { sala }:
 *     `ref` = "t12" (una mesa que espera) o el id de una de la lista.
 *     sala_open | sala_close | mesa_add { game, size, level } | mesa_set { ref, game, size, level, own } | mesa_drop { ref }
 *     rules_set { game, level, own } (las reglas de ese juego, desde una mesa o un juego rápido: quedan guardadas para siempre y para todos los admins; `own` = solo lo que cambió)
 *     mesa_back { mesa, at } (deshacer; at "now" = era la que se llenaba) | mesa_order { ids } | mesa_first { id } (↑) | mesa_prize { ref, prizeId, add }
 *     mesa_teams { ref, back } (El corte de Sanji: otra forma de armar las parejas)
 *     mesa_boss { ref, customerId, instead, fixed } (los de uno contra todos: quién va contra todos los demás; `instead` y `fixed` = al deshacer con dos Kizarus)
 *     put { ref, customerId, from, instead, loose } (ponerlo, pasarlo o cambiarlo por alguien) | out { ref, customerId, back } | rest { customerId, on, old }
 *     quick { game, size, level, own, free, people, prizes, boss, me, corro, key } (juego rápido; `boss` = quién es el jefe, o la lista con dos Kizarus, `me` = el dueño también juega, `corro` = contra el jefe, `key` = la llave de su teléfono)
 *     quick_me { ref, on, corro, boss, size, key } (el dueño se mete, se cambia de lado o se sale de cualquier mesa que espera o que sigue) | sala_me { on, key } (el dueño juega en todas las mesas) | me { key } → con quién juega el dueño | tiebreak { game, people }
 *     table_start | table_pause { stop } | table_end | table_free { place } ← { id }
 *     test { game } | test_name { id, place, customerId | name } | test_link { id, place } | test_end { id }
 *     ficha_give { customerIds, count } → { ids } | ficha_take { customerId } (una) o { ids } (deshacer) | ficha_back { ids } | product { name, on }
 *     settings | link_create { game, count, name } | link_cancel { id } | notice { show } | sala_show { show } | results_show { show: id | "all" | null } | obs { playId, tableId, follow, sound, box }
 *     obs_cam { id, cam: "auto" | "arriba" | <color de alguien> } (a quién sigue la cámara en OBS, en los juegos en 3D)
 *     rank_out { playId, out } (que la partida de alguien no cuente en el ranking)
 *     prize_add | prize_remove { key } | prize_return { id } | prize_give { prizeId, playId }
 */

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const int = (value: unknown) => Math.floor(Number(value)) || 0;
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
      const play = await watchPlay(int(params.get("play")));
      return play ? json({ play }) : json({ error: "Esa partida no existe" }, 404);
    }
    if (params.has("taps")) return json(await (params.get("game") === "espadas" ? reactionsBoard : params.get("game") === "jala" ? pullsBoard : tapsBoard)(params.get("live")));
    if (params.has("results")) return json(await dayResults());
    if (params.has("people")) return json(await peopleBoard(params.get("live")));
    if (params.has("sacrifices")) return json(await sacrificeBoard(params.get("live")));
    if (params.has("ranking")) return json(await studioRanking(params.get("game"), params.get("live")));
    if (params.has("matches")) return json(await studioMatches(params.get("game"), params.get("live"), params.get("who"), params.get("before")));
    if (params.has("person")) return json(await personBoard(int(params.get("person"))));
    if (params.has("products")) return json({ products: await fichaProducts() });
    if (params.has("prizes")) return json(await prizes());
    if (params.has("links")) return json({ links: await gameLinks() });
    if (params.has("setup")) return json({ settings: await getChestSettings(), onAir: await chestsOnAir() });
    if (params.has("game")) return json(await chestBoard(params.get("live"), params.get("game")));
    await tickTorneos(); // por si la sala de una partida de torneo no alcanzó a avisar
    return json({ sala: await salaBoard() });
  } catch (error) {
    return fail(error);
  }
}

type Body = Record<string, unknown>;
/** Con qué cliente juega el dueño. */
async function meFor(body: Body) {
  const host = await hostOf(body.key);
  if (!host) throw new ChestError("No encontramos tu cuenta.");
  const { id: customerId, name, avatarUrl } = await meOf(host);
  return { customerId, name, avatarUrl };
}
/** Lo que mueve la sala: contesta cómo quedó, para verlo al instante. */
const SALA: Record<string, (body: Body) => Promise<unknown>> = {
  sala_open: openSala,
  sala_close: closeSala,
  mesa_add: async (body) => (await addMesa(body), syncSala()),
  mesa_set: (body) => changeMesa(body.ref, body),
  rules_set: async (body) => (await saveRules(body.game, body.level, body.own), syncSala()),
  mesa_drop: (body) => removeMesa(body.ref),
  mesa_back: async (body) => (await mesaBack(body.mesa, body.at), body.at === "now" ? mesaFirst((body.mesa as Body).id) : syncSala()),
  mesa_prize: (body) => prizeFor(body.ref, body.prizeId, body.add === true),
  mesa_teams: (body) => swapTeams(body.ref, body.back === true),
  mesa_boss: (body) => makeBoss(body.ref, body.customerId, { instead: body.instead, fixed: body.fixed }),
  mesa_order: async (body) => (await orderMesas(body.ids), syncSala()),
  mesa_first: (body) => mesaFirst(body.id),
  put: (body) => putIn(body.ref, body.customerId, { from: body.from, instead: body.instead, loose: body.loose }),
  out: (body) => takeOut(body.ref, body.customerId, body.back === true),
  rest: (body) => restPerson(body.customerId, body.on === true, body.old === true),
  quick: async (body) => quickGame(body, body.me === true ? await meFor(body) : null),
  quick_me: async (body) => hostIn(body.ref, body.on === true ? await meFor(body) : null, { corre: body.corro === true, boss: Number(body.boss) || undefined, size: Number(body.size) || undefined }),
  sala_me: async (body) => hostAlways(body.on === true ? await meFor(body) : null),
  tiebreak: (body) => tiebreak(body.game, body.people),
  table_start: async (body) => (await startTable(body.id), syncSala()),
  table_pause: (body) => pauseTable(body.id, body.stop === true),
  table_end: (body) => endMesa(body.id),
  table_free: (body) => freeSeat(body.id, body.place),
  obs_cam: (body) => setObsCam({ id: int(body.id), ...STREAM_TABLES }, body.cam),
  notice: (body) => setNotice(body.show === true),
  sala_show: (body) => showSala(body.show === true),
  results_show: (body) => showResults(body.show),
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Body;
    const move = SALA[String(body.op)];
    if (move) {
      await move(body);
      return json({ sala: await salaBoard() });
    }
    switch (body.op) {
      case "me":
        return json({ me: await meFor(body) });
      case "test":
        await testTable(body.game);
        return json({ sala: await salaBoard() });
      case "test_name":
        await nameSeat(body.id, body.place, { customerId: body.customerId, name: body.name });
        return json({ sala: await salaBoard() });
      case "test_link":
        return json({ href: await newSeatLink(body.id, body.place) });
      case "test_end":
        await cancelTable(body.id);
        return json({ sala: await salaBoard() });
      case "ficha_give": {
        const ids = await giftFichas(body.customerIds, body.count);
        await syncSala();
        return json({ ids, sala: await salaBoard() });
      }
      case "ficha_take": {
        if (Array.isArray(body.ids)) {
          await takeBackFichas(body.ids.map(int));
          await syncSala();
          return json({ sala: await salaBoard() });
        }
        const id = await takeFicha(body.customerId);
        await syncSala();
        return json({ id });
      }
      case "ficha_back":
        for (const id of Array.isArray(body.ids) ? body.ids.slice(0, 100) : []) await restorePlay(int(id));
        await syncSala();
        return json({ ok: true });
      case "product":
        await setProduct(body.name, body.on === true);
        if (body.on === true) await issueFichas();
        else await dropFichasOf(productKey(String(body.name ?? "")));
        await syncSala();
        return json({ products: await fichaProducts() });
      case "settings":
        return json({ settings: await saveChestSettings(body) });
      case "link_create":
        return json({ made: await createGameLinks({ game: body.game, count: body.count, name: body.name }) });
      case "link_cancel":
        await cancelLink(int(body.id));
        return json({ ok: true });
      case "prize_add":
        await addPrize(body);
        return json(await prizes());
      case "prize_remove":
        await removePrize(body.key);
        return json(await prizes());
      case "prize_return":
        await returnPrize(int(body.id));
        return json(await prizes());
      case "prize_give":
        await givePrize(body.prizeId, body.playId);
        return json({ ok: true });
      case "rank_out":
        await rankOut(int(body.playId), body.out === true);
        return json({ ok: true });
      case "obs":
        return json({ onAir: await setChestsOnAir(body) });
      default:
        return json({ error: "Operación desconocida" }, 400);
    }
  } catch (error) {
    return fail(error);
  }
}
