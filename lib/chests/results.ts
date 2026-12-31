import { isDeepStrictEqual } from "util";
import type { GameTable } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { configured, propsOf } from "@/lib/chests/notice";
import { liveNow } from "@/lib/chests/onair";
import { RESULTS_SCENE_ID, STREAM_TABLES, gameOf, isTableGame, readResults, type ResultsOnAir, type TableResult } from "@/lib/chests/rules";
import { chiefsIn, optionsNow, readSeats } from "@/lib/chests/tables";
import { bossesOf, teamsOf } from "@/lib/chests/teams";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";
import { SHOP_TZ } from "@/lib/time/shopZone";

/**
 * Cómo quedaron las mesas de ese día, para verlas en Studio (En vivo → Sala → «Resultados») y ponerlas en el stream con un toque
 * (scenes/GameResults.tsx): una sola con todos sus lugares, o todas las del día con quién ganó. Son las del live de ahorita (o del último); ni las de
 * prueba ni las salas privadas. Se quita solo cuando empieza otra mesa.
 */

const HOY_MS = 12 * 3600_000;
const titleOf = (tables: TableResult[]) => {
  const last = tables.at(-1);
  if (!last || Date.now() - Date.parse(last.at) < HOY_MS) return "Resultados de hoy";
  return `Resultados del ${new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: SHOP_TZ }).format(new Date(last.at))}`;
};

/** Las que ya terminaron, en el orden en que se jugaron y con el mismo número que en la sala. */
export async function dayResults(): Promise<{ title: string; tables: TableResult[] }> {
  const rows = await prisma.gameTable.findMany({
    where: { ...STREAM_TABLES, liveId: await liveNow(), status: { in: ["PLAYING", "DONE"] }, startedAt: { not: null } },
    orderBy: [{ startedAt: "asc" }, { id: "asc" }],
    select: { id: true, game: true, status: true, endedAt: true, seats: true, own: true, level: true, size: true },
  });
  const options = await optionsNow();
  const tables = rows.flatMap((row, i): TableResult[] => {
    if (row.status !== "DONE" || !row.endedAt) return [];
    const game = gameOf(row.game);
    const seats = readSeats(row.seats);
    const [teams, bosses] = [teamsOf(game, seats), bossesOf(game, seats, chiefsIn(options, row))];
    const people = seats
      .map((s, n) => ({ id: s.customerId ?? 0, name: s.name, avatarUrl: s.avatarUrl, color: s.color, ...(teams[n] === null ? {} : { team: teams[n]! }), ...(bosses[n] === null ? {} : { boss: bosses[n]! }), place: s.place ?? (isTableGame(game) ? 0 : 1), score: s.score }))
      .filter((p) => p.place > 0) // sin lugar = no estuvo en la partida
      .sort((a, b) => a.place - b.place || a.color - b.color);
    return people.length ? [{ id: row.id, number: i + 1, game, at: row.endedAt.toISOString(), people }] : [];
  });
  return { title: titleOf(tables), tables };
}

/** Qué está puesto; null = falta configurar el overlay. */
export async function resultsOnAir(): Promise<ResultsOnAir | null> {
  const overlay = getLiveOverlayToken();
  return overlay ? readResults(await propsOf(overlay, RESULTS_SCENE_ID)) : null;
}
const NOTHING: ResultsOnAir = { show: null, at: "", title: "", tables: [] };
/** `change` regresa null si, al volver a leer, ya no aplica. */
async function put(change: (now: ResultsOnAir) => ResultsOnAir | null) {
  const overlay = configured();
  await updateLiveOverlayScene(overlay, RESULTS_SCENE_ID, (existing) => {
    const now = readResults(existing?.props);
    const props = change(now) ?? now;
    return { id: RESULTS_SCENE_ID, type: "gameresults", z: 25, visible: props.show !== null, props, triggeredAt: null, ttlMs: null };
  });
  await pushOverlayState(overlay);
}
/** De todas solo se ve quién ganó. */
const winners = (tables: TableResult[]) => tables.map((t) => ({ ...t, people: t.people.filter((p) => p.place === 1) }));

/** El dueño pone una mesa (`id`), todas ("all") o lo quita (null). */
export async function showResults(what: unknown) {
  if (what === null || what === undefined) return put(() => NOTHING);
  const { title, tables } = await dayResults();
  const at = new Date().toISOString();
  if (what === "all") {
    if (!tables.length) throw new ChestError("Todavía no termina ninguna mesa.");
    return put(() => ({ show: "all", at, title, tables: winners(tables) }));
  }
  const table = tables.find((t) => t.id === Number(what));
  if (!table) throw new ChestError("Esa mesa ya no está en los resultados de hoy.");
  return put(() => ({ show: table.id, at, title, tables: [table] }));
}

/** Al empezar otra mesa se quita; si están todas, se suma la que acaba de terminar. */
export async function syncResults(open: Pick<GameTable, "status" | "startedAt">[]) {
  const now = await resultsOnAir();
  if (!now?.show) return;
  if (open.some((t) => t.status === "PLAYING" && t.startedAt && t.startedAt.getTime() > Date.parse(now.at))) return put((current) => (current.at === now.at ? NOTHING : null));
  if (now.show !== "all") return;
  const { title, tables } = await dayResults();
  const next = { ...now, title, tables: winners(tables) };
  if (!isDeepStrictEqual(next, now)) await put((current) => (current.at === now.at ? next : null));
}
