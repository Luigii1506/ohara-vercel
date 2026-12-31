import { randomInt } from "crypto";
import type { FichaGiveaway, FichaGiveawayEntry } from "@prisma/client";
import prisma from "@/lib/prisma";
import { createPlay } from "@/lib/chests/fichas";
import { gamesOnline, liveNow } from "@/lib/chests/onair";
import { queueChanged } from "@/lib/chests/sala";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";
import {
  GIVEAWAY_GRACE_MS,
  GIVEAWAY_MAX_SEC,
  GIVEAWAY_MAX_WINNERS,
  GIVEAWAY_MIN_SEC,
  GIVEAWAY_SPIN_MS,
  giveawayShowMs,
  type GiveawayBoard,
  type GiveawayEntrant,
  type GiveawayPerson,
  type GiveawayView,
  type GiveawayWinner,
  type LiveOverlayGiveaway,
} from "./rules";

/**
 * Giveaway de fichas (servidor; reglas en rules.ts).
 *
 * - Se guarda a TODO el que escribe «!ficha», con su cuenta del chat. Quién participa se decide al leer: su cliente tiene cuenta web y de Palmstreet
 *   unidas. Así, quien se vincula con «!cuenta» a medio giveaway entra solo, y dos cuentas de la misma persona cuentan una vez.
 * - Sin cron propio: lo sortea quien lo lea primero después del cierre (overlay, Studio, chat); de respaldo, el cron de cada minuto. Una sola vez.
 * - La ficha es la misma que da el dueño a mano («extra»): dura 30 días y sirve para cualquier juego.
 */

export class GiveawayError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "GiveawayError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Lo que se ve en el stream del que está abierto. */
const RECENT = 24;
/** El reloj de quien manda el chat puede ir un poco distinto. */
const CLOCK_SLACK_MS = 3_000;
/** Hasta cuándo se reintenta dar una ficha que falló. */
const RETRY_MS = 24 * 3600_000;

const activeOne = () => prisma.fichaGiveaway.findFirst({ where: { status: "ACTIVE" }, orderBy: { id: "desc" } });
const isDue = (g: Pick<FichaGiveaway, "status" | "endsAt">, now = Date.now()) => g.status === "ACTIVE" && g.endsAt.getTime() + GIVEAWAY_GRACE_MS <= now;

// ─── El chat ──────────────────────────────────────────────────────────────

/** Alguien escribió «!ficha». Regresa true si es nuevo en el giveaway abierto (el overlay cambia). */
export async function enterGiveaway(author: { identityKey: string; username: string; avatarUrl: string | null }, at: Date): Promise<boolean> {
  const giveaway = await activeOne();
  if (!giveaway || isDue(giveaway)) return false;
  // Un mensaje de antes (reconexión) o que se escribió ya cerrado no entra.
  if (at.getTime() < giveaway.startedAt.getTime() - CLOCK_SLACK_MS || at.getTime() > giveaway.endsAt.getTime() + CLOCK_SLACK_MS) return false;
  const { count } = await prisma.fichaGiveawayEntry.createMany({
    data: [{ giveawayId: giveaway.id, identityKey: author.identityKey, username: author.username.replace(/^@+/, "").trim().slice(0, 120), avatarUrl: author.avatarUrl }],
    skipDuplicates: true,
  });
  return count > 0;
}

// ─── Quién participa ──────────────────────────────────────────────────────

type Entrant = GiveawayEntrant & { entry: FichaGiveawayEntry };

/** Separa a los que participan (cuenta vinculada, uno por persona) de los que solo lo escribieron. En el orden en que llegaron. */
async function sortEntries(entries: FichaGiveawayEntry[]): Promise<{ people: Entrant[]; outside: Entrant[] }> {
  if (!entries.length) return { people: [], outside: [] };
  const identities = await prisma.customerIdentity.findMany({
    where: { key: { in: entries.map((e) => e.identityKey) } },
    select: { key: true, customer: { select: { id: true, avatarUrl: true, identities: { orderBy: { id: "asc" }, select: { key: true, label: true } } } } },
  });
  const byKey = new Map(identities.map((row) => [row.key, row.customer]));
  const seen = new Set<string>();
  const [people, outside]: [Entrant[], Entrant[]] = [[], []];
  for (const entry of entries) {
    const customer = byKey.get(entry.identityKey);
    const who = customer ? `c:${customer.id}` : entry.identityKey;
    if (seen.has(who)) continue;
    seen.add(who);
    const tiktok = entry.identityKey.startsWith("tt:");
    const palmstreet = customer?.identities.find((i) => i.key.startsWith("ps:"));
    const linked = Boolean(palmstreet && customer?.identities.some((i) => i.key.startsWith("u:")));
    (linked ? people : outside).push({
      id: entry.id,
      // Quien participa desde TikTok sale con su @ de Palmstreet: es con el que juega.
      name: (tiktok && linked ? palmstreet!.label : entry.username).replace(/^@+/, ""),
      avatarUrl: entry.avatarUrl ?? customer?.avatarUrl ?? null,
      customerId: customer?.id ?? null,
      platform: tiktok ? "tiktok" : "palmstreet",
      at: entry.createdAt.toISOString(),
      entry,
    });
  }
  return { people, outside };
}
const entriesOf = (giveawayId: number) => prisma.fichaGiveawayEntry.findMany({ where: { giveawayId }, orderBy: { id: "asc" } });

// ─── El sorteo ────────────────────────────────────────────────────────────

/** `count` distintos al azar, todos con la misma probabilidad, en el orden en que salieron. */
export function pickWinners<T>(list: T[], count: number): T[] {
  const bag = [...list];
  const out: T[] = [];
  while (bag.length && out.length < count) out.push(bag.splice(randomInt(bag.length), 1)[0]);
  return out;
}

/** Sortea el que ya cerró. true = lo sorteó esta llamada. */
async function draw(giveaway: FichaGiveaway): Promise<boolean> {
  const { people } = await sortEntries(await entriesOf(giveaway.id));
  const winners = pickWinners(people, giveaway.winners);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    // Dos lecturas a la vez: solo una lo cierra. Y si justo le sumaron tiempo, sigue abierto.
    const { count } = await tx.fichaGiveaway.updateMany({
      where: { id: giveaway.id, status: "ACTIVE", endsAt: { lte: new Date(now.getTime() - GIVEAWAY_GRACE_MS) } },
      data: {
        status: "DONE",
        drawnAt: now,
        entrants: people.length,
        ...(winners.length ? { shownAt: now, overlayUntil: new Date(now.getTime() + GIVEAWAY_SPIN_MS + giveawayShowMs(winners.length)) } : {}),
      },
    });
    if (!count) return false;
    for (const [i, winner] of Array.from(winners.entries())) await tx.fichaGiveawayEntry.update({ where: { id: winner.id }, data: { place: i + 1 } });
    return true;
  });
}

/** Las fichas de los que ganaron y todavía no la tienen. Se puede repetir: nunca da dos. */
async function payWinners() {
  const unpaid = await prisma.fichaGiveawayEntry.findMany({
    where: { place: { not: null }, playId: null, giveaway: { status: "DONE", drawnAt: { gte: new Date(Date.now() - RETRY_MS) } } },
    orderBy: { id: "asc" },
  });
  if (!unpaid.length) return 0;
  const liveId = await liveNow();
  let paid = 0;
  for (const winner of (await sortEntries(unpaid)).people) {
    const sourceKey = `sorteo:${winner.entry.giveawayId}:${winner.id}`;
    const already = () => prisma.chestPlay.findUnique({ where: { sourceKey }, select: { id: true } });
    const play = (await already()) ?? (await createPlay({ game: "cofres", customerId: winner.customerId!, name: winner.name, source: "extra", sourceKey, liveId })) ?? (await already());
    if (!play) continue;
    await prisma.fichaGiveawayEntry.update({ where: { id: winner.id }, data: { playId: play.id } });
    paid += 1;
  }
  // Con su ficha ya están en la fila de juegos.
  if (paid) await queueChanged();
  return paid;
}

/** Studio, el chat y el cron: sortea si ya es hora y da las fichas. */
export async function settleGiveaway() {
  const giveaway = await activeOne();
  const drawn = giveaway && isDue(giveaway) ? await draw(giveaway) : false;
  if (drawn) await pushOverlayState();
  await payWinners();
  return drawn;
}

// ─── El overlay ───────────────────────────────────────────────────────────

const forStream = ({ id, name, avatarUrl }: GiveawayPerson): GiveawayPerson => ({ id, name, avatarUrl });

/** Lo pide cada lectura del overlay: el abierto (aunque el anuncio esté apagado) o los ganadores mientras se enseñan. */
export async function getOverlayGiveaway(): Promise<{ giveaway: LiveOverlayGiveaway; signature: string } | null> {
  const find = () => prisma.fichaGiveaway.findFirst({ where: { OR: [{ status: "ACTIVE" }, { status: "DONE", overlayUntil: { gt: new Date() } }] }, orderBy: { id: "desc" } });
  let row = await find();
  if (row && isDue(row)) {
    await draw(row);
    row = await find();
  }
  if (!row) return null;
  const done = row.status === "DONE";
  const entries = await entriesOf(row.id);
  // Las fichas se dan ya que se vio quién ganó: así la fila del stream no lo dice antes.
  if (done && row.shownAt && Date.now() - row.shownAt.getTime() > GIVEAWAY_SPIN_MS && entries.some((e) => e.place && !e.playId)) {
    await payWinners().catch((error) => console.error("[giveaway] fichas failed:", error));
  }
  const { people } = await sortEntries(entries);
  const won = people.filter((p) => p.entry.place).sort((a, b) => a.entry.place! - b.entry.place!);
  const giveaway: LiveOverlayGiveaway = {
    id: row.id,
    status: done ? "DONE" : "ACTIVE",
    shown: row.showOnOverlay,
    winners: row.winners,
    endsAt: row.endsAt.toISOString(),
    total: people.length,
    recent: people.slice(-RECENT).reverse().map(forStream),
    won: done ? won.map(forStream) : [],
    shownAt: row.shownAt?.toISOString() ?? null,
    hideAt: done ? (row.overlayUntil?.toISOString() ?? null) : null,
  };
  return { giveaway, signature: [giveaway.id, giveaway.status, giveaway.shown ? 1 : 0, giveaway.total, giveaway.endsAt, giveaway.shownAt, giveaway.hideAt].join(".") };
}

// ─── Lo que hace el dueño ─────────────────────────────────────────────────

const whole = (raw: unknown, min: number, max: number, error: string) => {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new GiveawayError(error);
  return n;
};
/** Una transacción no puede chocar con otra que abre a la vez (doble clic, dos pestañas). */
const LOCK = 73_120_260;

export async function startGiveaway(input: { winners?: unknown; durationSec?: unknown; show?: unknown }) {
  const winners = whole(input.winners, 1, GIVEAWAY_MAX_WINNERS, `Pueden ganar de 1 a ${GIVEAWAY_MAX_WINNERS} personas.`);
  const durationSec = whole(input.durationSec, GIVEAWAY_MIN_SEC, GIVEAWAY_MAX_SEC, "Puede durar de 30 segundos a 3 horas.");
  await settleGiveaway();
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK})`;
    if (await tx.fichaGiveaway.findFirst({ where: { status: "ACTIVE" }, select: { id: true } })) throw new GiveawayError("Ya hay un giveaway abierto.", 409);
    const now = new Date();
    // Los ganadores del anterior dejan de verse.
    await tx.fichaGiveaway.updateMany({ where: { overlayUntil: { gt: now } }, data: { overlayUntil: now } });
    await tx.fichaGiveaway.create({ data: { winners, durationSec, showOnOverlay: input.show !== false, startedAt: now, endsAt: new Date(now.getTime() + durationSec * 1000) } });
  });
  await pushOverlayState();
}

/** Cambia el abierto; si ya se cerró mientras tanto, lo dice. */
async function changeActive(data: Parameters<typeof prisma.fichaGiveaway.updateMany>[0]["data"], where: object = {}) {
  const { count } = await prisma.fichaGiveaway.updateMany({ where: { status: "ACTIVE", ...where }, data });
  if (!count) throw new GiveawayError("El giveaway ya se cerró.", 409);
  await pushOverlayState();
}

/** El anuncio, en «En OBS» y en Studio → Giveaway. */
export const showGiveaway = (show: boolean) => changeActive({ showOnOverlay: show });
export const setGiveawayWinners = (raw: unknown) => changeActive({ winners: whole(raw, 1, GIVEAWAY_MAX_WINNERS, `Pueden ganar de 1 a ${GIVEAWAY_MAX_WINNERS} personas.`) });
export async function addGiveawayTime(rawSec: unknown) {
  const sec = whole(rawSec, 1, GIVEAWAY_MAX_SEC, "Tiempo inválido.");
  const giveaway = await activeOne();
  if (!giveaway || giveaway.endsAt.getTime() <= Date.now()) throw new GiveawayError("El tiempo ya se acabó.", 409);
  await changeActive({ endsAt: new Date(giveaway.endsAt.getTime() + sec * 1000) }, { id: giveaway.id, endsAt: giveaway.endsAt });
}
/** «Sortear ya»: se acaba el tiempo en este momento y se sortea igual que siempre. */
export const endGiveaway = () => changeActive({ endsAt: new Date() }, { endsAt: { gt: new Date() } });
export const cancelGiveaway = () => changeActive({ status: "CANCELLED" });

/** Volver a enseñar a los ganadores (sin el giro) o quitarlos del stream. */
export async function showGiveawayWinners(rawId: unknown, show: boolean) {
  const id = whole(rawId, 1, 2_147_483_647, "Falta el giveaway.");
  const winners = await prisma.fichaGiveawayEntry.count({ where: { giveawayId: id, place: { not: null } } });
  if (!winners) throw new GiveawayError("Ese giveaway no tuvo ganadores.");
  if (show && (await activeOne())) throw new GiveawayError("Hay otro giveaway abierto: espera a que termine.", 409);
  const now = Date.now();
  await prisma.fichaGiveaway.updateMany({ where: { id: { not: id }, overlayUntil: { gt: new Date(now) } }, data: { overlayUntil: new Date(now) } });
  await prisma.fichaGiveaway.update({
    where: { id },
    data: show ? { shownAt: new Date(now - GIVEAWAY_SPIN_MS), overlayUntil: new Date(now + giveawayShowMs(winners)) } : { overlayUntil: new Date(now) },
  });
  await pushOverlayState();
}

// ─── Studio ───────────────────────────────────────────────────────────────

const PAST = 20;
const forOwner = ({ entry: _entry, ...rest }: Entrant): GiveawayEntrant => rest;

export async function giveawayBoard(): Promise<GiveawayBoard> {
  await settleGiveaway();
  const [active, live, past] = await Promise.all([
    activeOne(),
    gamesOnline(),
    prisma.fichaGiveaway.findMany({ where: { status: "DONE" }, orderBy: { id: "desc" }, take: PAST, include: { entries: { where: { place: { not: null } }, orderBy: { place: "asc" } } } }),
  ]);
  const [now, sorted, winners] = [Date.now(), active ? await sortEntries(await entriesOf(active.id)) : null, await sortEntriesByGiveaway(past.flatMap((g) => g.entries))];
  const view = (g: FichaGiveaway, entrants: number, won: GiveawayWinner[]): GiveawayView => ({
    id: g.id,
    status: g.status as GiveawayView["status"],
    winners: g.winners,
    durationSec: g.durationSec,
    shown: g.showOnOverlay,
    startedAt: g.startedAt.toISOString(),
    endsAt: g.endsAt.toISOString(),
    entrants,
    won,
    onAir: Boolean(g.overlayUntil && g.overlayUntil.getTime() > now),
  });
  return {
    active: active && sorted ? { ...view(active, sorted.people.length, []), people: sorted.people.map(forOwner).reverse(), outside: sorted.outside.map(forOwner).reverse() } : null,
    past: past.map((g) => view(g, g.entrants ?? 0, winners.get(g.id) ?? [])),
    live,
    now: new Date(now).toISOString(),
  };
}

/** Los ganadores de varios giveaways: la misma persona puede estar en más de uno. */
async function sortEntriesByGiveaway(entries: FichaGiveawayEntry[]) {
  const groups = new Map<number, GiveawayWinner[]>();
  const byGiveaway = new Map<number, FichaGiveawayEntry[]>();
  for (const entry of entries) byGiveaway.set(entry.giveawayId, [...(byGiveaway.get(entry.giveawayId) ?? []), entry]);
  await Promise.all(
    Array.from(byGiveaway, async ([id, list]) => {
      const { people, outside } = await sortEntries(list);
      groups.set(id, [...people, ...outside].map((p) => ({ ...forOwner(p), place: p.entry.place!, paid: p.entry.playId !== null })).sort((a, b) => a.place - b.place));
    })
  );
  return groups;
}
