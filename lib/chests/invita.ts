import type { GameTable } from "@prisma/client";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import prisma from "@/lib/prisma";
import { whoPlays, type Who } from "@/lib/chests/door";
import { ChestError } from "@/lib/chests/errors";
import { hostKey } from "@/lib/chests/guests";
import { guestOnObs, obsOf, setObsCam } from "@/lib/chests/obs";
import { fitLevel } from "@/lib/chests/plan";
import { readPresence, readRoom, roomToken, roomsReady } from "@/lib/chests/room";
import { newCode } from "@/lib/chests/codes";
import { COMPU, GAMES, GUEST_MODE, GUEST_MS, bossesIn, gameOf, isBossGame, isGameKey, isTableGame, optionsOfMesa, readOwn, tableHref, watchHref, type GameKey, type GameLevel, type GameOptions, type MesaOwn } from "@/lib/chests/rules";
import { createTable, guestOf, syncSala } from "@/lib/chests/sala";
import { CHANGED, cancelTable, chiefsIn, dropFree, freePlay, json, optionsNow, pauseTable, readSeats, reseat, seatOf, startTable, tidy, waiting, type Seat } from "@/lib/chests/tables";
import { bossesOf, seatBoss, teamsOf, turnTeams } from "@/lib/chests/teams";
import { ensureCustomers } from "@/lib/customers";
import { foldName } from "@/lib/customers/names";

/**
 * La sala privada de un ADMIN (dueño 2026-12-27: «invitar a uno de mis seguidores a jugar aunque no exista el live, que no tenga que ver con las
 * monedas»). Se hace y se maneja en /juegos, solo la ve su dueño y entra solo quien él invitó: con su cuenta o escribiendo su usuario ahí mismo.
 *
 *   · Es una `GameTable` normal con `mode: GUEST_MODE` y `mesaId: "u:<admin>"`: una por admin. Nadie gasta ficha y no da Berries.
 *   · No toca nada del live: ni la fila, ni las mesas de la Sala, ni los resultados (`STREAM_TABLES`); se puede jugar al mismo tiempo.
 *   · En OBS solo sale si él lo prende en su sala (`own.obs`, lib/chests/obs.ts); se queda prendido en «Otra vez».
 *   · Los invitados entran solos al abrir /juegos. El admin no: se queda viendo quién llegó, y entra al tocar «Empezar».
 *   · También los juegos de UNA persona (dueño 2026-12-29: «poder crear de 1 persona aunque yo no juegue»): juega solo el invitado, se le abre al
 *     empezar y el admin lo puede ver. Esos no tienen sala en Cloudflare: la partida es un `ChestPlay`.
 *   · En los de mesa puede poner COMPUTADORAS, las que quepan (mismo día): un lugar con `bot`, sin cliente ni partida. Juegan en la sala de Cloudflare
 *     (cloudflare-juegos/src/computadoras.ts). Basta una persona: él solo contra ellas también.
 *   · Se puede hacer sin escoger a nadie: cada sala trae UN link para todos y cada quien escribe su nombre (`own.link`, lib/chests/link.ts).
 */
export type Host = { userId: number; name: string; avatarUrl: string | null; /** La llave de su teléfono en los juegos. */ key: unknown };

/** Quién hace la petición, si es un ADMIN. `key` = la llave de su teléfono en los juegos. */
export async function hostOf(key: unknown): Promise<Host | null> {
  const { success, user } = await getAuthenticatedUser();
  return success && user?.role === "ADMIN" ? { userId: user.id, name: user.name || "Ohara", avatarUrl: user.image ?? null, key } : null;
}

/** Con qué cliente juega el admin: el mismo con el que ya entra a los juegos o, si no tiene, el de su cuenta de Ohara. */
export async function meOf(host: Host): Promise<Pick<Who, "id" | "name" | "avatarUrl">> {
  const who = await whoPlays(host.userId, host.key);
  if (who) return who;
  const key = hostKey(host.userId);
  const id = (await ensureCustomers([{ key, label: host.name, avatarUrl: host.avatarUrl }])).get(key);
  if (!id) throw new ChestError("No encontramos tu cuenta.");
  const person = await guestOf(id);
  return { id: person.customerId, name: person.name, avatarUrl: person.avatarUrl };
}

const mine = (host: Host) => ({ mode: GUEST_MODE, mesaId: hostKey(host.userId) });
async function own(host: Host, id: unknown) {
  const table = await prisma.gameTable.findFirst({ where: { ...mine(host), id: Math.floor(Number(id)) || 0 } });
  if (!table) throw new ChestError("Esa sala ya no existe.");
  return table;
}

/** Las reglas que él le puso, sin lo que aquí no existe: no hay fila que la llene ni Berries, y OBS va aparte. */
const rulesIn = (game: GameKey, raw: unknown): MesaOwn => ({ ...readOwn(game, raw), manual: undefined, berries: undefined, obs: undefined, yo: undefined, link: undefined });

const botsOf = (table: Pick<GameTable, "seats"> | null) => (table ? readSeats(table.seats).filter((s) => s.bot) : []);

type Wanted = { id?: unknown; game?: unknown; level?: unknown; own?: unknown; people?: unknown; /** Cuántas computadoras. */ bots?: unknown; /** Uno contra todos: quién es el jefe (su cliente, o `COMPU` = una computadora); con dos Kizarus, la lista. */ boss?: unknown; /** A quiénes veía al cambiarla: quien haya entrado con el link mientras tanto se queda. */ seen?: unknown; /** Acaba de entrar con el link. */ joins?: number };
/** Invitar, sacar gente, cambiar las reglas o el juego, y «Otra vez»: cómo queda la sala. Sin `own` o sin `bots`, se queda con lo que tenía. */
export async function setGuestRoom(host: Host, input: Wanted) {
  // Varios pueden entrar con el link en el mismo momento: se vuelve a hacer con la mesa como quedó.
  for (let left = 6; ; left -= 1) {
    try {
      return await change(host, input);
    } catch (error) {
      if (!left || !(error instanceof ChestError) || error.message !== CHANGED) throw error;
      await new Promise((done) => setTimeout(done, 60 + Math.random() * 240));
    }
  }
}
const idsOf = (raw: unknown) => Array.from(new Set((Array.isArray(raw) ? raw : []).slice(0, 20).map((id) => Math.floor(Number(id)) || 0).filter(Boolean)));
const humans = (table: Pick<GameTable, "seats">) => readSeats(table.seats).flatMap((s) => s.customerId ?? []);

async function change(host: Host, input: Wanted) {
  if (!roomsReady()) throw new ChestError("Falta conectar las mesas (JUEGOS_URL).");
  if (!isGameKey(input.game)) throw new ChestError("Elige el juego.");
  const game = input.game;
  const size = GAMES[game].table?.max ?? 1;
  const level = fitLevel(game, input.level);
  const ids = idsOf(input.people);
  if (ids.length > size) throw new ChestError(`«${GAMES[game].name.es}» es para ${size === 1 ? "una persona: deja solo a quien va a jugar" : `${size}. Quita a alguien`}.`);

  const open = await prisma.gameTable.findMany({ where: { ...mine(host), status: { in: ["WAITING", "PLAYING"] } } });
  if (open.some((t) => t.status === "PLAYING")) throw new ChestError("Tu partida sigue en juego. Termínala primero.");
  const seen = idsOf(input.seen);
  const now = open[0] ? humans(open[0]) : [];
  if (input.joins) {
    // Lo demás se queda como esté en este momento. Si está llena de computadoras, toma el lugar de una.
    if (now.includes(input.joins)) return;
    if (!open[0] || open[0].id !== Number(input.id) || now.length >= size) throw new ChestError(FULL);
    ids.splice(0, ids.length, ...now, input.joins);
  } else if (Array.isArray(input.seen)) ids.push(...now.filter((id) => !seen.includes(id) && !ids.includes(id)).slice(0, size - ids.length));
  const people = new Map((await Promise.all(ids.map(guestOf))).map((p) => [p.customerId, p]));
  const same = open.find((t) => t.id === Number(input.id) && t.game === game) ?? null;
  const last = same ?? (await lastRoom(host, open));
  const kept = await keptLink(host);
  const had = last && readOwn(gameOf(last.game), last.own);
  // La que sigue sale en OBS si la que tenía a la vista también.
  const own = readOwn(game, { ...rulesIn(game, input.own ?? (last?.game === game ? had : {})), obs: had?.obs, link: kept?.link ?? newLink() });
  // A quien sacó no vuelve a entrar con el link, hasta que él lo invite o cierre la sala. Al cambiar a un juego más chico no es sacarlo.
  const skipped = Array.from(new Set([...(kept?.skipped ?? []), ...(same ? now : [])])).filter((id) => !people.has(id));
  const table: GameTable = same
    ? await prisma.gameTable.update({ where: { id: same.id }, data: { level, own: json(own) } })
    : await createTable(prisma, { game, size, level, mode: GUEST_MODE, mesaId: hostKey(host.userId), free: true, liveId: null, own, skipped });

  // Alguien entró entre que se leyó y se guardó.
  if (same && JSON.stringify(same.seats) !== JSON.stringify(table.seats)) throw new ChestError(CHANGED);

  const compus = isTableGame(game) ? Math.min(size - people.size, Math.max(0, Math.floor(Number(input.bots ?? (last?.game === game ? botsOf(last).length : 0))) || 0)) : 0;
  const before = readSeats(table.seats);
  // Uno contra todos: a quien escogió; si no, el que ya lo era (también una computadora) y, en una nueva, él mismo si juega.
  const options = await optionsNow();
  const count = bossesIn(game, optionsOfMesa(game, options, level, own), people.size + compus);
  const lastSeats = last?.game === game ? readSeats(last.seats) : [];
  const lastBoss = bossesOf(game, lastSeats, guestChiefs(options, last ?? table)).flatMap((boss, i) => (boss ? [lastSeats[i].customerId ?? COMPU] : []));
  const chosen: unknown[] = !isBossGame(game) ? [] : input.boss ? [input.boss].flat().slice(0, 2) : lastBoss.length || input.joins ? lastBoss : [(await meOf(host)).id];
  const made: number[] = [];
  try {
    // Quien ya estaba conserva su lugar y su color; los demás toman los libres.
    const seats: Seat[] = before.filter((s) => people.has(s.customerId!));
    const free = () => Array.from({ length: size }, (_, i) => i).find((c) => !seats.some((s) => s.color === c))!;
    for (const person of Array.from(people.values())) {
      if (seats.some((s) => s.customerId === person.customerId)) continue;
      const playId = await freePlay(person.customerId, person.name, game, "gift", null);
      made.push(playId);
      const linked = person.customerId === input.joins || [...open, ...(last ? [last] : [])].some((t) => readSeats(t.seats).some((s) => s.link && s.customerId === person.customerId));
      // Dos que escribieron lo mismo: «Beto» y «Beto 2».
      let name = person.name;
      for (let n = 2; linked && seats.some((s) => foldName(s.name) === foldName(name)); n += 1) name = `${person.name} ${n}`;
      seats.push({ ...seatOf({ ...person, name, playId }, free(), true), ...(linked ? { link: true as const } : {}) });
    }
    const bots = botsOf(table);
    for (let n = 0; n < compus; n += 1) {
      const old = bots[n];
      const color = old && !seats.some((s) => s.color === old.color) ? old.color : free();
      seats.push({ ...(old ?? seatOf({ playId: null, customerId: null, name: "", avatarUrl: null }, color)), color, name: `Compu ${n + 1}`, bot: true });
    }
    const compu = seats.filter((s) => s.bot).sort((a, b) => a.color - b.color);
    const chiefs = chosen.flatMap((who) => (who === COMPU ? compu.shift() : seats.find((s) => s.customerId !== null && s.customerId === Number(who))) ?? []);
    // El último en entrar queda primero.
    await reseat(table, chiefs.reverse().reduce((all, chief) => seatBoss(game, all, all.find((s) => s.k === chief.k)?.color, { count }), seatBoss(game, seats)), skipped);
  } catch (error) {
    if (same) await dropFree(made);
    else {
      await cancelTable(table.id).catch(() => null);
      await dropFree(made);
    }
    throw error;
  }
  for (const old of open) if (old.id !== table.id) await cancelTable(old.id).catch((error) => console.error("[juegos] sala privada", error));
  await syncSala();
}

/** La que tiene a la vista: la que espera o la que acaba de terminar. */
const lastRoom = async (host: Host, open: GameTable[]) => open[0] ?? (await prisma.gameTable.findFirst({ where: { ...mine(host), status: "DONE", endedAt: { gte: new Date(Date.now() - DONE_MS) } }, orderBy: { id: "desc" } }));
/** El link y a quién sacó siguen de una partida a otra; «Cancelar sala» o cerrarla los borra (`mesaId` null, `closeGuestRoom`). */
async function keptLink(host: Host) {
  const table = await prisma.gameTable.findFirst({ where: { ...mine(host), createdAt: { gte: new Date(Date.now() - GUEST_MS) } }, orderBy: { id: "desc" } });
  const link = table && readOwn(gameOf(table.game), table.own).link;
  return link ? { link, skipped: table.skipped } : null;
}
/** Ya no cupo quien venía con el link (o empezó justo antes). */
export const FULL = "full";
const newLink = () => `${newCode()}${newCode()}`.slice(0, 10);
export const camGuestRoom = async (host: Host, id: unknown, cam: unknown) => setObsCam({ id: (await own(host, id)).id }, cam);
export const obsGuestRoom = async (host: Host, id: unknown, on: boolean) => guestOnObs({ id: (await own(host, id)).id }, on);

export async function startGuestRoom(host: Host, id: unknown) {
  await startTable((await own(host, id)).id);
  await syncSala();
}
/** Aquí la gente ya está decidida: cuenta cuántos son, no cuántos caben. */
const guestChiefs = (options: GameOptions, table: GameTable) => chiefsIn(options, { ...table, size: readSeats(table.seats).length });
/** «Cambiar parejas»: otra forma de armarlas (solo en los juegos de 2 contra 2). */
export async function swapGuests(host: Host, id: unknown) {
  const table = await waiting((await own(host, id)).id);
  await reseat(table, turnTeams(readSeats(table.seats), table.size));
}
/** «Que sea Imu» (o Kizaru): el lugar `place` va contra todos los demás. Puede ser una computadora. Con dos Kizarus, si uno es él, se queda. */
export async function bossOfGuests(host: Host, id: unknown, place: unknown) {
  const table = await waiting((await own(host, id)).id);
  const [seats, me, options] = [readSeats(table.seats), await meOf(host), await optionsNow()];
  await reseat(table, seatBoss(gameOf(table.game), seats, Number(place), { count: guestChiefs(options, table), keep: seats.find((s) => s.customerId === me.id)?.color }));
}
export const pauseGuestRoom = async (host: Host, id: unknown, stop: boolean) => pauseTable((await own(host, id)).id, stop);
/** Cancelarla o, si ya se jugó, quitarla de la vista: su link deja de servir. Terminarla a media partida no: con el mismo link entran a la que sigue. */
export async function closeGuestRoom(host: Host, id: unknown) {
  const table = await own(host, id);
  if (table.status === "WAITING" || table.status === "PLAYING") await cancelTable(table.id);
  if (table.status !== "PLAYING") await prisma.gameTable.updateMany({ where: { ...mine(host), status: { in: ["DONE", "CANCELLED"] } }, data: { mesaId: null } });
  await syncSala();
}

/** Cuánto se queda a la vista la que ya terminó, para «Otra vez». */
const DONE_MS = 2 * 3600_000;

export async function guestRoom(host: Host) {
  const [me, found] = await Promise.all([
    meOf(host),
    // Siempre la última: al cancelarla no debe regresar el resultado de una anterior.
    prisma.gameTable.findFirst({ where: mine(host), orderBy: { id: "desc" } }),
  ]);
  const base = { me: { customerId: me.id, name: me.name, avatarUrl: me.avatarUrl }, room: null };
  if (!found || found.status === "CANCELLED" || (found.status === "DONE" && Date.now() - (found.endedAt ?? found.createdAt).getTime() > DONE_MS)) return base;
  // Nadie llegó en horas: se olvida sola.
  if (found.status === "WAITING" && Date.now() - found.createdAt.getTime() > GUEST_MS) {
    await cancelTable(found.id).catch(() => null);
    return base;
  }
  const running = found.status !== "DONE";
  const solo = !isTableGame(gameOf(found.game));
  let [state, presence] = await Promise.all([running && !solo ? readRoom(found.key) : null, readPresence()]);
  if (running) {
    const moved = await tidy(found, state).catch((error) => (console.error("[juegos] sala privada", error), false));
    if (!solo && (moved || !state)) state = await readRoom(found.key);
  }
  const table = await prisma.gameTable.findUniqueOrThrow({ where: { id: found.id } });
  if (table.status === "CANCELLED") return base;
  const game = gameOf(table.game);
  const room = state && state !== "down" ? state : null;
  const own = readSeats(table.seats).find((s) => s.customerId === me.id);
  const playId = solo ? readSeats(table.seats)[0]?.playId : null;
  const obs = running ? await obsOf(table) : null;
  const [teams, bosses] = [teamsOf(game, readSeats(table.seats)), bossesOf(game, readSeats(table.seats), guestChiefs(await optionsNow(), table))];
  return {
    ...base,
    room: {
      id: table.id,
      game,
      size: table.size,
      level: table.level as GameLevel | null,
      own: rulesIn(game, table.own),
      status: table.status as "WAITING" | "PLAYING" | "DONE",
      error: room?.error ?? (state === "down" ? "Las mesas no contestan." : null),
      paused: Boolean(room?.pausedAt),
      /** A dónde entra el admin: a su lugar o, si no juega, a ver. */
      href: !running ? null : solo ? (playId ? watchHref({ game, id: playId }) : null) : tableHref(game, own ? roomToken(table.key, own.k, { own: true }) : roomToken(table.key)),
      plays: Boolean(own),
      link: readOwn(game, table.own).link ?? null,
      /** Si su partida sale en OBS; null = no hay overlay. */
      obs: obs && { ...obs, on: Boolean(readOwn(game, table.own).obs) },
      seats: readSeats(table.seats)
        .map((s, i) => {
          const there = room?.seats[i];
          const id = s.customerId;
          return {
            /** null = una computadora. */
            customerId: id,
            name: s.name,
            avatarUrl: s.avatarUrl,
            color: s.color,
            team: teams[i],
            boss: bosses[i],
            me: id === me.id,
            /** Con el juego abierto (en uno de una persona, en /juegos: ahí se le abre al empezar) · se salió un momento · en /juegos, a punto de entrar · todavía no llega. */
            state: s.bot ? ("ready" as const) : solo ? (presence?.here.has(id!) ? ("ready" as const) : presence?.away.has(id!) ? ("away" as const) : ("none" as const)) : there?.here ? ("ready" as const) : there?.taken ? ("away" as const) : presence?.here.has(id!) ? ("inside" as const) : ("none" as const),
            place: s.place,
            score: s.score,
          };
        })
        .sort((a, b) => (a.place ?? 9) - (b.place ?? 9) || (a.team ?? 0) - (b.team ?? 0) || a.color - b.color),
    },
  };
}
export type GuestBoard = Awaited<ReturnType<typeof guestRoom>>;
export type GuestRoom = NonNullable<GuestBoard["room"]>;

