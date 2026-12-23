import { SHOP_TZ } from "@/lib/time/shopZone";
import type { LiveViewer } from "@prisma/client";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { COLOR_BREAK_META, colorBreakStatus } from "@/lib/live-overlay/colorBreak";
import { DUEL_SIDE_META, duelStatus } from "@/lib/live-overlay/duel";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { sortScores } from "@/lib/live-overlay/wordGame";
import { getOverlayColorBreak } from "@/lib/live-stream/colorBreak";
import { getOverlayDuel } from "@/lib/live-stream/duel";
import { GAME_EVENT_KIND, readGameResult, type GameResult } from "@/lib/live-stream/gameLog";
import { loadOrderQueue } from "@/lib/live-stream/orderQueue";
import { getOverlayPoll } from "@/lib/live-stream/polls";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { getOverlayWordGame } from "@/lib/live-stream/wordGame";
import { ago, at, clock, dayLabel, optOutKeys } from "./chat";
import { birthdayLabel, birthdaySoon, daysUntilBirthday } from "@/lib/customers/birthday";
import { birthdaysByViewerKey } from "@/lib/customers/birthdays";
import { buyerTotals, firstTimeBuyers } from "./rankings";
import { currentLive } from "./run";
import { ASSISTANT_NAME, ASSISTANT_PLATFORM, ASSISTANT_VOICE_USERNAME, LORE_KIND_LABEL, normalizeDigestData, normalizeViewerProfile, type LoreKind } from "./types";
import { isWho, matchViewers, squash, whoKeys, whoOf, type Who } from "./who";

/**
 * Lo que hace que Ohara chan se sienta una persona del chat (dueño 2026-12-17): memoria de lo que ya le dijo a cada
 * quien, rivalidades y amistades, el ánimo del chat (cuándo hablar y cuándo no), «cumplemeses» con la tienda, rachas de
 * mala suerte en Mystery, sus apuestas de los juegos, recuerdos de lives pasados y a quién premiar.
 *
 * Todo se cuenta con SQL sobre lo guardado; nada de contacto, dirección ni pagos. Respeta !olvidame.
 */

const P = ASSISTANT_PLATFORM;
const DAY = 24 * 60 * 60 * 1000;
const mxn = (n: number) => `$${Math.round(n).toLocaleString("es-MX")}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const clip = (text: string | null | undefined, max = 220) => (text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// ─── Mala suerte en Mystery ───────────────────────────────────────────────

export type Luck = {
  key: string;
  username: string;
  packs: number;
  hits: number;
  /** Sobres seguidos sin hit (desde el último hit, o desde siempre). */
  streak: number;
  lastHitAt: Date | null;
  lastAt: Date;
  /** Lo que valen sus cartas vs lo que pagó por los sobres (MXN). */
  valueMxn: number;
  paidMxn: number;
};

/** Suerte en Mystery por persona (llave = userId o `name:<usuario>`). Sin sorteos de prueba, devueltos ni sandbox. */
export async function mysteryLuck(opts: { keys?: string[]; since?: Date } = {}): Promise<Luck[]> {
  if (opts.keys && !opts.keys.length) return [];
  const now = new Date();
  const since = opts.since ? Prisma.sql`AND d."revealAt" >= ${opts.since}` : Prisma.empty;
  const rows = await prisma.$queryRaw<(Omit<Luck, "valueMxn" | "paidMxn"> & { valueMxn: number | null; paidMxn: number | null })[]>`
    WITH d AS (
      SELECT coalesce(d."userId", 'name:' || lower(d.username)) AS key, d.username, d.tier, d."revealAt",
        coalesce(d."valueMxn", 0) AS v, coalesce(p."priceMxn", 0) AS price
      FROM "MysteryDraw" d LEFT JOIN "MysteryPool" p ON p.id = d."poolId"
      WHERE d.platform = ${P} AND d."returnedAt" IS NULL AND d."cardName" IS NOT NULL AND d."orderId" > 0
        AND d."revealAt" <= ${now} AND coalesce(d."liveId", '') <> ${LIVE_SANDBOX_LIVE_ID} ${since}
    ), l AS (SELECT key, max("revealAt") FILTER (WHERE tier = 'hit') AS "lastHit" FROM d GROUP BY key)
    SELECT d.key, max(d.username) AS username, count(*)::int AS packs,
      count(*) FILTER (WHERE d.tier = 'hit')::int AS hits,
      count(*) FILTER (WHERE l."lastHit" IS NULL OR d."revealAt" > l."lastHit")::int AS streak,
      l."lastHit" AS "lastHitAt", max(d."revealAt") AS "lastAt", sum(d.v)::float AS "valueMxn", sum(d.price)::float AS "paidMxn"
    FROM d JOIN l ON l.key = d.key
    ${opts.keys ? Prisma.sql`WHERE d.key = ANY(${opts.keys})` : Prisma.empty}
    GROUP BY d.key, l."lastHit"`;
  return rows.map((r) => ({ ...r, valueMxn: r.valueMxn ?? 0, paidMxn: r.paidMxn ?? 0 }));
}

/** Junta la suerte de varias cuentas de la misma persona. */
function mergeLuck(rows: Luck[]): Luck | null {
  if (!rows.length) return null;
  const lastHitAt = rows.map((r) => r.lastHitAt).filter((d): d is Date => Boolean(d)).sort((a, b) => +b - +a)[0] ?? null;
  return {
    key: rows[0].key,
    username: rows.sort((a, b) => b.packs - a.packs)[0].username,
    packs: rows.reduce((s, r) => s + r.packs, 0),
    hits: rows.reduce((s, r) => s + r.hits, 0),
    // Con varias cuentas la racha exacta necesitaría el orden de todas: la más larga es una buena aproximación.
    streak: Math.max(...rows.map((r) => r.streak)),
    lastHitAt,
    lastAt: rows.map((r) => r.lastAt).sort((a, b) => +b - +a)[0],
    valueMxn: rows.reduce((s, r) => s + r.valueMxn, 0),
    paidMxn: rows.reduce((s, r) => s + r.paidMxn, 0),
  };
}

/** Mala suerte de verdad: muchos sobres sin hit, o pocos sin hit Y sus cartas valen menos de lo que pagó. */
export const isUnlucky = (luck: Luck) => luck.streak >= 6 || (luck.streak >= 3 && luck.valueMxn < luck.paidMxn);

export function luckLine(luck: Luck, now = new Date()): string | null {
  if (!isUnlucky(luck)) return null;
  const since = luck.lastHitAt ? `desde su último hit (${dayLabel(luck.lastHitAt)})` : "y NUNCA le ha salido un hit";
  const balance = luck.paidMxn > 0 ? ` Sus cartas valen ${mxn(luck.valueMxn)} de ${mxn(luck.paidMxn)} que pagó.` : "";
  return `🍀 Mala racha: ${plural(luck.streak, "sobre", "sobres")} de Mystery seguidos sin hit ${since}.${balance} (Último sobre ${ago(luck.lastAt, now)}.)`;
}

// ─── «Cumplemeses» con la tienda ──────────────────────────────────────────

/** Primera compra pagada por llave (live + historial de Palmstreet; sin regalos). */
export async function firstPurchases(keys: string[]): Promise<Map<string, Date>> {
  if (!keys.length) return new Map();
  const rows = await prisma.$queryRaw<{ key: string; first: Date }[]>`
    SELECT key, min(t) AS first FROM (
      SELECT coalesce("userId", 'name:' || lower(username)) AS key, "createdAt" AS t FROM "LiveStreamOrder"
      WHERE platform = ${P} AND status::text <> 'REJECTED' AND coalesce("liveId", '') <> ${LIVE_SANDBOX_LIVE_ID}
        AND coalesce("saleType", '') <> 'giveaway'
      UNION ALL
      SELECT "buyerKey" AS key, "orderedAt" AS t FROM "PlatformOrderRecord"
      WHERE platform = ${P} AND coalesce(status, '') <> 'Canceled'
    ) x WHERE key = ANY(${keys}) GROUP BY key`;
  return new Map(rows.map((r) => [r.key, r.first]));
}

const ymdFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: SHOP_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
/** Día de calendario en México como número de días (para comparar fechas sin horas). */
const localDay = (date: Date) => {
  const [y, m, d] = ymdFormatter.format(date).split("-").map(Number);
  return { y, m, d, n: Math.round(Date.UTC(y, m - 1, d) / DAY) };
};

/** ¿Cumple meses (o años) cerca de hoy (días de calendario en México)? `windowDays` hacia los dos lados. */
export function monthsaryNear(first: Date, now: Date, windowDays = 2) {
  const f = localDay(first);
  const today = localDay(now).n;
  for (let months = 1; months <= 120; months += 1) {
    const total = f.m - 1 + months;
    const y = f.y + Math.floor(total / 12);
    const m = total % 12;
    // 31 ene + 1 mes = 28/29 feb (el último día del mes).
    const d = Math.min(f.d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate());
    const day = Math.round(Date.UTC(y, m, d) / DAY);
    const days = day - today;
    if (Math.abs(days) <= windowDays) return { months, days };
    if (days > windowDays) break;
  }
  return null;
}

export const monthsLabel = (months: number) =>
  months % 12 === 0 ? plural(months / 12, "año", "años") : plural(months, "mes", "meses");

const whenLabel = (days: number) => (days === 0 ? "hoy" : days === 1 ? "mañana" : days === -1 ? "ayer" : days > 0 ? `en ${days} días` : `hace ${-days} días`);

/** Línea de aniversario (primera compra o primer mensaje), o null. */
export function anniversaryLine(firstBuy: Date | null, firstChat: Date | null, now: Date): string | null {
  const buy = firstBuy ? monthsaryNear(firstBuy, now) : null;
  if (buy) return `🎂 ${whenLabel(buy.days)} cumple ${monthsLabel(buy.months)} de su primera compra (${dayLabel(firstBuy!)}).`;
  const chat = firstChat ? monthsaryNear(firstChat, now) : null;
  if (chat) return `🎂 ${whenLabel(chat.days)} cumple ${monthsLabel(chat.months)} de su primer mensaje en el chat (${dayLabel(firstChat!)}).`;
  return null;
}

// ─── Juegos (historia) ────────────────────────────────────────────────────

export type GameRow = { at: Date; liveId: string | null; text: string; result: GameResult };

export async function gameRows(where: { liveId?: string; since?: Date; until?: Date } = {}): Promise<GameRow[]> {
  const rows = await prisma.liveStreamEvent.findMany({
    where: {
      platform: P,
      kind: GAME_EVENT_KIND,
      liveId: where.liveId ?? { not: LIVE_SANDBOX_LIVE_ID },
      ...(where.since || where.until ? { createdAt: { ...(where.since ? { gte: where.since } : {}), ...(where.until ? { lte: where.until } : {}) } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 2000,
    select: { createdAt: true, liveId: true, text: true, payload: true },
  });
  return rows.flatMap((r) => {
    const result = readGameResult(r.payload);
    return result ? [{ at: r.createdAt, liveId: r.liveId, text: r.text ?? "", result }] : [];
  });
}

type DuelRecord = { liveId: string; number: number; at: Date; players: { key: string; username: string }[]; winner: string | null; known: boolean };

const keyOfPlayer = (p: { userId?: string | null; username: string }) => p.userId || `name:${p.username.replace(/^@+/, "").toLowerCase()}`;

/**
 * Todos los duelos: los registrados con ganador (desde que existe la historia) + los de antes, reconstruidos de las
 * órdenes que el duelo despachó («Duelo #N» en su historial), sin ganador.
 */
export async function duelRecords(): Promise<DuelRecord[]> {
  const [games, pairs] = await Promise.all([
    gameRows(),
    prisma.$queryRaw<{ liveId: string; duel: string; at: string; players: { u: string; k: string }[] }[]>`
      SELECT o."liveId", h->>'by' AS duel, min(h->>'at') AS at,
        json_agg(DISTINCT jsonb_build_object('u', o.username, 'k', coalesce(o."userId", 'name:' || lower(o.username)))) AS players
      FROM "LiveStreamOrder" o
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(o."statusHistory"::jsonb) = 'array' THEN o."statusHistory"::jsonb ELSE '[]'::jsonb END) h
      WHERE o.platform = ${P} AND h->>'by' LIKE 'Duelo #%' AND coalesce(o."liveId", '') <> ${LIVE_SANDBOX_LIVE_ID}
      GROUP BY 1, 2`,
  ]);
  const out = new Map<string, DuelRecord>();
  for (const p of pairs) {
    const number = Number(p.duel.replace(/\D+/g, ""));
    if (!p.liveId || !number) continue;
    const players = Array.from(new Map(p.players.map((x) => [x.k, { key: x.k, username: x.u }])).values());
    if (players.length < 2) continue;
    out.set(`${p.liveId}|${number}`, { liveId: p.liveId, number, at: new Date(p.at), players, winner: null, known: false });
  }
  for (const g of games) {
    if (g.result.game !== "duel" || !g.liveId) continue;
    const r = g.result;
    out.set(`${g.liveId}|${r.number}`, {
      liveId: g.liveId,
      number: r.number,
      at: g.at,
      players: r.players.map((p) => ({ key: keyOfPlayer(p), username: p.username })),
      winner: r.winner ? keyOfPlayer(r.winner) : null,
      known: true,
    });
  }
  return Array.from(out.values()).sort((a, b) => +a.at - +b.at);
}

// ─── Rivalidades y amistades ──────────────────────────────────────────────

const MENTION_RE = /@([A-Za-z0-9_.]{3,30})/g;
const isHouseName = (name: string) => /ohara/i.test(name);

/** Con quién habla más (a quién arroba y quién lo arroba). */
async function mentionsOf(who: Who, optOutNames: Set<string>) {
  const keys = whoKeys(who);
  const [mine, toMe] = await Promise.all([
    prisma.$queryRaw<{ text: string }[]>`
      SELECT text FROM "LiveStreamEvent"
      WHERE platform = ${P} AND kind = 'chat' AND text LIKE '%@%' AND coalesce("userId", 'name:' || lower(username)) = ANY(${keys})
      ORDER BY id DESC LIMIT 800`,
    who.names.length
      ? prisma.$queryRaw<{ username: string; n: number }[]>`
          SELECT max(username) AS username, count(*)::int AS n FROM "LiveStreamEvent"
          WHERE platform = ${P} AND kind = 'chat' AND text ILIKE ANY(${who.names.map((n) => `%@${n.replace(/[_%\\]/g, "\\$&")}%`)})
            AND NOT (coalesce("userId", 'name:' || lower(username)) = ANY(${keys}))
            AND coalesce("userId", '') <> ${PALMSTREET_SELLER_ID}
          GROUP BY coalesce("userId", 'name:' || lower(username)) ORDER BY 2 DESC LIMIT 8`
      : Promise.resolve([]),
  ]);
  const counts = new Map<string, number>();
  for (const row of mine) {
    for (const m of Array.from(row.text.matchAll(MENTION_RE))) {
      const name = m[1].toLowerCase().replace(/[._]+$/, "");
      if (who.names.includes(name) || isHouseName(name) || optOutNames.has(name)) continue;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return {
    mentions: Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
    mentionedBy: toMe.filter((r) => !optOutNames.has(r.username.toLowerCase()) && !isHouseName(r.username)).slice(0, 5),
  };
}

async function optOutNames(): Promise<Set<string>> {
  const rows = await prisma.liveViewer.findMany({ where: { platform: P, optOut: true }, select: { username: true, aliases: true } });
  return new Set(rows.flatMap((r) => [r.username, ...r.aliases]).map((n) => n.replace(/^@+/, "").toLowerCase()));
}

/** Rivales y amigos de UNA persona (líneas para `quien_es` y `rivales`). `full` = más detalle. */
export async function rivalLines(viewer: LiveViewer, who: Who, opts: { full?: boolean; now?: Date } = {}): Promise<string[]> {
  const now = opts.now ?? new Date();
  const monthAgo = new Date(now.getTime() - 30 * DAY);
  const [duels, games, luckAll, luckMonth, hidden] = await Promise.all([
    duelRecords(),
    gameRows(),
    mysteryLuck(),
    mysteryLuck({ since: monthAgo }),
    optOutNames(),
  ]);
  const keys = new Set(whoKeys(who));
  const out: string[] = [];

  // Duelos: cara a cara contra cada rival.
  const mine = duels.filter((d) => d.players.some((p) => keys.has(p.key)));
  if (mine.length) {
    const vs = new Map<string, { username: string; n: number; w: number; l: number; t: number; last: Date }>();
    let wins = 0;
    let losses = 0;
    for (const d of mine) {
      const me = d.players.find((p) => keys.has(p.key))!;
      for (const o of d.players.filter((p) => !keys.has(p.key) && !hidden.has(p.username.toLowerCase()))) {
        const e = vs.get(o.key) ?? { username: o.username, n: 0, w: 0, l: 0, t: 0, last: d.at };
        e.n += 1;
        e.last = d.at;
        if (d.known) {
          if (d.winner === me.key) e.w += 1;
          else if (d.winner) e.l += 1;
          else e.t += 1;
        }
        vs.set(o.key, e);
      }
      if (d.known && d.winner === me.key) wins += 1;
      else if (d.known && d.winner) losses += 1;
    }
    const top = Array.from(vs.values()).sort((a, b) => b.n - a.n || +b.last - +a.last).slice(0, opts.full ? 6 : 3);
    const record = wins + losses ? ` (con resultado guardado: ${wins} ganados, ${losses} perdidos)` : "";
    out.push(`⚔️ Duelos 1vs1: ${plural(mine.length, "duelo", "duelos")}${record}. Contra: ${top
      .map((e) => `${at(e.username)} ${plural(e.n, "vez", "veces")}${e.w + e.l + e.t ? ` (${e.w}-${e.l}${e.t ? `-${e.t}` : ""})` : ""}`)
      .join(", ")}.`);
    const last = mine[mine.length - 1];
    const lastOpp = last.players.find((p) => !keys.has(p.key));
    if (lastOpp && !hidden.has(lastOpp.username.toLowerCase())) {
      const result = !last.known ? "" : last.winner === null ? " y empataron" : keys.has(last.winner) ? " y GANÓ" : " y PERDIÓ";
      out.push(`Su último duelo: contra ${at(lastOpp.username)} el ${dayLabel(last.at)}${result}.`);
    }
  }

  // Juegos ganados (palabra y break).
  const wordWins = games.filter((g) => g.result.game === "word" && g.result.winner && isWho(who, g.result.winner)).length;
  const wordPodiums = games.filter((g) => g.result.game === "word" && g.result.podium.some((p) => isWho(who, p))).length;
  const breakWins = games.filter((g) => g.result.game === "break" && g.result.winners.some((p) => isWho(who, p))).length;
  if (wordPodiums || breakWins) {
    out.push(`🏆 Juegos: ${[wordPodiums ? `Adivina la palabra ${wordWins} ganados (${wordPodiums} en el podio)` : null, breakWins ? `break de colores ${breakWins} ganados` : null].filter(Boolean).join(" · ")}.`);
  }

  // Carrera de hits en Mystery: quién va justo arriba y abajo.
  const race = (rows: Luck[], label: string) => {
    const byPerson = rows.filter((r) => r.hits > 0 && !hidden.has(r.username.toLowerCase())).sort((a, b) => b.hits - a.hits || a.packs - b.packs);
    const idx = byPerson.findIndex((r) => keys.has(r.key));
    if (idx < 0) return null;
    const above = byPerson[idx - 1];
    const below = byPerson[idx + 1];
    return `🎯 Hits de Mystery ${label}: lugar #${idx + 1} con ${plural(byPerson[idx].hits, "hit", "hits")}${above ? `; arriba ${at(above.username)} (${above.hits})` : " (va PRIMERO)"}${below ? `; abajo ${at(below.username)} (${below.hits})` : ""}.`;
  };
  const raceMonth = race(luckMonth, "del mes");
  const raceAll = race(luckAll, "de siempre");
  if (raceMonth) out.push(raceMonth);
  else if (raceAll) out.push(raceAll);
  if (opts.full && raceMonth && raceAll) out.push(raceAll);

  // Amistades: con quién se arroba y lo que vio el perfil.
  const { mentions, mentionedBy } = await mentionsOf(who, hidden);
  const profile = normalizeViewerProfile(viewer.profile);
  const friends = profile?.friends.filter((f) => !hidden.has(f.replace(/^@+/, "").toLowerCase())) ?? [];
  if (friends.length || mentions.length || mentionedBy.length) {
    const bits = [
      friends.length ? `se lleva con ${friends.slice(0, 4).map(at).join(", ")}` : null,
      mentions.length ? `arroba más a ${mentions.slice(0, opts.full ? 5 : 3).map(([n, c]) => `${at(n)} (${c})`).join(", ")}` : null,
      mentionedBy.length ? `lo arroban más ${mentionedBy.slice(0, opts.full ? 5 : 3).map((r) => `${at(r.username)} (${r.n})`).join(", ")}` : null,
    ].filter(Boolean);
    out.push(`🤝 Amistades: ${bits.join("; ")}.`);
  }
  return out;
}

/** `rivales` sin usuario: las rivalidades de toda la comunidad. */
async function communityRivalries(now: Date): Promise<string[]> {
  const monthAgo = new Date(now.getTime() - 30 * DAY);
  const [duels, games, luckMonth, hidden, mentionRows] = await Promise.all([
    duelRecords(),
    gameRows(),
    mysteryLuck({ since: monthAgo }),
    optOutNames(),
    prisma.$queryRaw<{ username: string; text: string }[]>`
      SELECT username, text FROM "LiveStreamEvent"
      WHERE platform = ${P} AND kind = 'chat' AND text LIKE '%@%' AND "createdAt" >= ${monthAgo}
        AND coalesce("userId", '') <> ${PALMSTREET_SELLER_ID} AND coalesce("liveId", '') <> ${LIVE_SANDBOX_LIVE_ID}
      ORDER BY id DESC LIMIT 6000`,
  ]);
  const ok = (name: string) => !hidden.has(name.replace(/^@+/, "").toLowerCase());
  const out: string[] = [];

  // Duelos: más ganadores y los pares que más se han enfrentado.
  const wins = new Map<string, { username: string; w: number; n: number }>();
  const pairs = new Map<string, { a: string; b: string; n: number; wa: number; wb: number }>();
  for (const d of duels) {
    for (const p of d.players) {
      const e = wins.get(p.key) ?? { username: p.username, w: 0, n: 0 };
      e.n += 1;
      if (d.known && d.winner === p.key) e.w += 1;
      wins.set(p.key, e);
    }
    if (d.players.length === 2) {
      const [x, y] = [...d.players].sort((a, b) => a.key.localeCompare(b.key));
      const id = `${x.key}|${y.key}`;
      const e = pairs.get(id) ?? { a: x.username, b: y.username, n: 0, wa: 0, wb: 0 };
      e.n += 1;
      if (d.winner === x.key) e.wa += 1;
      if (d.winner === y.key) e.wb += 1;
      pairs.set(id, e);
    }
  }
  if (duels.length) {
    const known = duels.filter((d) => d.known).length;
    const champs = Array.from(wins.values()).filter((e) => e.w > 0 && ok(e.username)).sort((a, b) => b.w - a.w || a.n - b.n).slice(0, 5);
    const fighters = Array.from(wins.values()).filter((e) => ok(e.username)).sort((a, b) => b.n - a.n).slice(0, 5);
    out.push("", `## ⚔️ Duelos 1vs1 (${duels.length} en total; con ganador guardado: ${known})`);
    if (champs.length) out.push(`Más ganados: ${champs.map((e) => `${at(e.username)} ${e.w} de ${e.n}`).join(", ")}.`);
    out.push(`Los que más han peleado: ${fighters.map((e) => `${at(e.username)} (${e.n})`).join(", ")}.`);
    const repeat = Array.from(pairs.values()).filter((p) => p.n >= 2 && ok(p.a) && ok(p.b)).sort((a, b) => b.n - a.n).slice(0, 5);
    if (repeat.length) out.push(`Rivalidades (se han enfrentado varias veces): ${repeat.map((p) => `${at(p.a)} vs ${at(p.b)} ×${p.n}${p.wa + p.wb ? ` (${p.wa}-${p.wb})` : ""}`).join("; ")}.`);
  }

  // Juegos de palabra y break.
  const wordWinners = new Map<string, number>();
  const breakWinners = new Map<string, number>();
  for (const g of games) {
    if (g.result.game === "word" && g.result.winner) wordWinners.set(g.result.winner.username, (wordWinners.get(g.result.winner.username) ?? 0) + 1);
    if (g.result.game === "break") for (const w of g.result.winners) breakWinners.set(w.username, (breakWinners.get(w.username) ?? 0) + 1);
  }
  const topOf = (m: Map<string, number>) => Array.from(m.entries()).filter(([n]) => ok(n)).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (wordWinners.size) out.push("", `## 🔤 Adivina la palabra — más ganados: ${topOf(wordWinners).map(([n, c]) => `${at(n)} ${c}`).join(", ")}.`);
  if (breakWinners.size) out.push("", `## 🎨 Break de colores — más ganados: ${topOf(breakWinners).map(([n, c]) => `${at(n)} ${c}`).join(", ")}.`);

  // Carrera de hits del mes.
  const race = luckMonth.filter((r) => r.hits > 0 && ok(r.username)).sort((a, b) => b.hits - a.hits || a.packs - b.packs).slice(0, 6);
  if (race.length) {
    out.push("", "## 🎯 Carrera de hits de Mystery (últimos 30 días)");
    out.push(race.map((r, i) => `${i + 1}. ${at(r.username)} ${plural(r.hits, "hit", "hits")} en ${plural(r.packs, "sobre", "sobres")}`).join(" · "));
    if (race.length >= 2 && race[0].hits - race[1].hits <= 1) out.push(`¡Pelea cerrada arriba entre ${at(race[0].username)} y ${at(race[1].username)}!`);
  }

  // Amistades: quién se arroba con quién (los dos sentidos).
  const pairCount = new Map<string, { a: string; b: string; n: number }>();
  for (const row of mentionRows) {
    const from = row.username.replace(/^@+/, "").toLowerCase();
    if (!ok(from)) continue;
    for (const m of Array.from(row.text.matchAll(MENTION_RE))) {
      const to = m[1].toLowerCase().replace(/[._]+$/, "");
      if (to === from || isHouseName(to) || !ok(to)) continue;
      const [a, b] = [from, to].sort();
      const id = `${a}|${b}`;
      const e = pairCount.get(id) ?? { a, b, n: 0 };
      e.n += 1;
      pairCount.set(id, e);
    }
  }
  const friendships = Array.from(pairCount.values()).filter((p) => p.n >= 3).sort((a, b) => b.n - a.n).slice(0, 8);
  if (friendships.length) out.push("", "## 🤝 Los que más se hablan en el chat (30 días, por @)", friendships.map((p) => `${at(p.a)} ↔ ${at(p.b)} (${p.n})`).join(" · "));

  return out;
}

export async function rivals(args: { usuario?: string }): Promise<string> {
  const now = new Date();
  const name = (args.usuario ?? "").trim();
  if (name) {
    const [match] = await matchViewers(name, 1);
    if (!match) return `No encontré a "${name}" en el chat.`;
    if (match.viewer.optOut) return `${at(match.viewer.username)} pidió que no lo recuerdes (!olvidame).`;
    const who = await whoOf(match.viewer);
    const lines = await rivalLines(match.viewer, who, { full: true, now });
    return [
      `# Rivales y amigos de ${at(match.viewer.username)}`,
      ...(lines.length ? lines : ["Todavía no tiene duelos, juegos ganados, hits ni amistades registradas."]),
      "",
      "(Pícalos con cariño: «¿revancha con @x?», «@x ya te alcanzó en hits». Nada de burlas pesadas.)",
    ].join("\n");
  }
  const lines = await communityRivalries(now);
  return [
    "# Rivalidades y amistades de la comunidad",
    ...(lines.length ? lines : ["", "Todavía no hay duelos, juegos ni hits registrados."]),
    "",
    "(Los duelos de antes del 17 dic no tienen ganador guardado: solo quién peleó contra quién.)",
  ].join("\n");
}

// ─── Ánimo del chat: cuándo hablar y cuándo no ────────────────────────────

/** Para `live_ahora` (solo al aire): ritmo del chat, compras, juegos y un consejo de qué hacer. */
export async function chatMoodLines(live: { liveId: string; firstSeenAt: Date }, now = new Date()): Promise<string[]> {
  const { liveId } = live;
  const token = getLiveOverlayToken();
  const [pace, buys, lastMine, lastOhara, overlay, poll] = await Promise.all([
    prisma.$queryRaw<{ total: number; last5: number; prev15: number; people10: number; firstAt: Date | null; lastAt: Date | null }[]>`
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE "createdAt" >= ${new Date(now.getTime() - 5 * 60_000)})::int AS last5,
        count(*) FILTER (WHERE "createdAt" >= ${new Date(now.getTime() - 20 * 60_000)} AND "createdAt" < ${new Date(now.getTime() - 5 * 60_000)})::int AS prev15,
        count(DISTINCT coalesce("userId", lower(username))) FILTER (WHERE "createdAt" >= ${new Date(now.getTime() - 10 * 60_000)})::int AS people10,
        min("createdAt") AS "firstAt", max("createdAt") AS "lastAt"
      FROM "LiveStreamEvent"
      WHERE platform = ${P} AND "liveId" = ${liveId} AND kind = 'chat' AND "createdAt" <= ${now}
        AND coalesce("userId", '') <> ${PALMSTREET_SELLER_ID}`,
    prisma.liveStreamOrder.count({ where: { platform: P, liveId, status: { not: "REJECTED" }, createdAt: { gte: new Date(now.getTime() - 10 * 60_000), lte: now } } }),
    prisma.liveStreamEvent.findFirst({ where: { platform: P, liveId, kind: "speech", username: ASSISTANT_VOICE_USERNAME, createdAt: { lte: now } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.liveStreamEvent.findFirst({ where: { platform: P, liveId, kind: "speech", NOT: { username: ASSISTANT_VOICE_USERNAME }, createdAt: { lte: now } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    token ? prisma.liveOverlayState.findUnique({ where: { token }, select: { duel: true, colorBreak: true, wordGame: true } }) : Promise.resolve(null),
    getOverlayPoll().catch(() => null),
  ]);
  const p = pace[0];
  if (!p) return [];
  const minutes = p.firstAt ? Math.max(5, (now.getTime() - p.firstAt.getTime()) / 60_000) : 5;
  const avg5 = (p.total / minutes) * 5;
  const quietMin = p.lastAt ? (now.getTime() - p.lastAt.getTime()) / 60_000 : Infinity;
  const isOn = (raw: unknown) => Boolean(raw && typeof raw === "object" && (raw as { active?: unknown }).active);
  const phaseOf = (raw: unknown) => (raw && typeof raw === "object" ? String((raw as { phase?: unknown }).phase ?? "") : "");
  const games = [
    isOn(overlay?.duel) && phaseOf(overlay?.duel) !== "idle" ? "duelo" : null,
    isOn(overlay?.colorBreak) ? "break de colores" : null,
    isOn(overlay?.wordGame) && !["idle", "finished"].includes(phaseOf(overlay?.wordGame)) ? "Adivina la palabra" : null,
  ].filter(Boolean) as string[];
  const pollOpen = poll?.status === "ACTIVE";

  const ratio = avg5 > 0 ? p.last5 / avg5 : 0;
  const pace5 = `${p.last5} mensajes en 5 min (promedio del live: ${avg5.toFixed(0)} cada 5 min), ${plural(p.people10, "persona", "personas")} escribiendo en 10 min`;
  const level = quietMin >= 4 || ratio <= 0.4 ? "muerto" : ratio <= 0.7 ? "lento" : ratio >= 1.5 || (p.last5 >= 60 && ratio >= 1.15) ? "prendido" : "normal";
  const label = { muerto: "😴 casi nadie escribe", lento: "🐢 más lento que de costumbre", normal: "🙂 normal", prendido: "🔥 a tope" }[level];

  const out = ["", `## Ánimo del chat ahorita: ${label}`, `${pace5}; último mensaje ${p.lastAt ? ago(p.lastAt, now) : "nunca"}; ${plural(buys, "compra", "compras")} en 10 min.${games.length ? ` En juego: ${games.join(", ")}.` : ""}${pollOpen ? " Hay encuesta abierta." : ""}`];
  const advice: string[] = [];
  const mineMin = lastMine ? (now.getTime() - lastMine.createdAt.getTime()) / 60_000 : Infinity;
  const oharaMin = lastOhara ? (now.getTime() - lastOhara.createdAt.getTime()) / 60_000 : Infinity;
  if (mineMin < 2) advice.push(`Acabas de hablar (${ago(lastMine!.createdAt, now)}): no metas otro comentario hasta que te pregunten.`);
  if (buys >= 3) advice.push("Ohara está vendiendo/despachando: si hablas, corto y de apoyo (agradece compras), sin distraerlo.");
  if (level === "prendido") advice.push("El chat va solo: NO interrumpas; contesta corto solo si te hablan a ti o te pregunta Ohara.");
  if (level === "muerto" || level === "lento") {
    const ideas = [
      pollOpen ? null : "una encuesta rápida (p. ej. «¿qué set abrimos?» o «¿qué color sale en el break?»)",
      games.length ? null : "un juego: Adivina la palabra o un duelo 1vs1",
      "pregúntale algo a alguien de «Ideas para ti» por su nombre",
      "un dato curioso de una carta del set que abre",
    ].filter(Boolean);
    advice.push(`El chat está ${level}: es buen momento para que propongas algo (de uno): ${ideas.join("; ")}.`);
  }
  if (oharaMin < 1 && level !== "muerto") advice.push("Ohara está hablando ahorita: espera a que termine.");
  if (!advice.length) advice.push("Ritmo normal: habla si te preguntan o si hay algo bueno que decir (una compra grande, un hit, alguien que regresó).");
  out.push(...advice.map((a) => `- ${a}`));
  return out;
}

// ─── Apuestas (predicciones de Ohara chan) ────────────────────────────────

const BET_RE = /(apuest|predig|predicc|pron[oó]stic|va a ganar|van a ganar|le voy a|le voy al|mi favorit|seguro gana|seguro sale|va a salir|me la juego)/i;

/** Apuestas tuyas en un live y qué resultado vino después de cada una. */
export async function betLines(liveId: string, now: Date, take = 6): Promise<string[]> {
  const [said, results] = await Promise.all([
    prisma.liveStreamEvent.findMany({
      where: { platform: P, liveId, kind: "speech", username: ASSISTANT_VOICE_USERNAME },
      orderBy: { createdAt: "asc" },
      select: { text: true, createdAt: true },
    }),
    gameRows({ liveId }),
  ]);
  const bets = said.filter((s) => BET_RE.test(s.text ?? "")).slice(-take);
  return bets.map((b) => {
    const next = results.find((r) => r.at > b.createdAt);
    return `- [${clock(b.createdAt)}, ${ago(b.createdAt, now)}] 🤖 "${clip(b.text, 200)}" → ${next ? `después: ${next.text}` : "todavía sin resultado"}`;
  });
}

export async function predictions(): Promise<string> {
  const now = new Date();
  const live = await currentLive(P);
  if (!live) return "No hay lives registrados todavía.";
  const token = getLiveOverlayToken();
  const [duelRow, breakRow, wordRow, poll, bets, results] = await Promise.all([
    token ? getOverlayDuel(token).catch(() => null) : null,
    token ? getOverlayColorBreak(token).catch(() => null) : null,
    token ? getOverlayWordGame(token).catch(() => null) : null,
    getOverlayPoll().catch(() => null),
    betLines(live.liveId, now, 10),
    gameRows({ liveId: live.liveId }),
  ]);
  const out = [`# Apuestas — ${live.online ? "live EN VIVO" : `último live (${dayLabel(live.firstSeenAt)})`}`];

  const now_: string[] = [];
  const duel = duelRow?.duel;
  if (duel?.active && duel.phase !== "idle" && duel.a && duel.b) {
    const s = duelStatus(duel);
    const side = (k: "a" | "b") => {
      const f = duel[k]!;
      const left = f.target === null ? "sin número" : `número ${f.target}, lleva ${s.score[k]} (a ${Math.abs(f.target - s.score[k])}${s.score[k] > f.target ? ", ya se pasó" : ""}), sobres ${s.opened[k]}/${s.packs[k]}`;
      return `${DUEL_SIDE_META[k].label} ${at(f.username)}: ${left}`;
    };
    const state = duel.phase === "lobby" ? "eligiendo números" : duel.phase === "fight" ? "en batalla" : "terminado";
    now_.push(`⚔️ Duelo #${duel.number} (${state}): ${side("a")} · ${side("b")}.${s.leader ? ` Va más cerca: ${at(duel[s.leader]!.username)}.` : ""}`);
    now_.push("  (Gana el más cercano a su número; pasarse no pierde. Con sobres por abrir, un sobre fuerte cambia todo.)");
  }
  const cb = breakRow?.colorBreak;
  if (cb?.active) {
    const st = colorBreakStatus(cb);
    const seats = cb.seats
      .filter((seat) => seat.username)
      .sort((a, b) => st.counts[b.color] - st.counts[a.color])
      .map((seat) => `${COLOR_BREAK_META[seat.color].label} ${at(seat.username!)} ${st.counts[seat.color]}`);
    now_.push(`🎨 Break de colores: ${st.opened}/${cb.boxSize} sobres. ${seats.join(", ") || "Sin lugares tomados"}.${st.streak && st.streak.length >= 2 ? ` Racha: ${COLOR_BREAK_META[st.streak.color].label} ×${st.streak.length}.` : ""}`);
  }
  const word = wordRow?.wordGame;
  if (word?.active && word.phase !== "idle") {
    const top = sortScores(word.scores).slice(0, 4).map((s, i) => `${i + 1}. ${at(s.username)} ${s.points}`);
    now_.push(`🔤 Adivina la palabra (palabra ${word.number}/${word.total}${word.target ? `, meta ${word.target} pts` : ""}): ${top.join(", ") || "nadie lleva puntos"}.`);
  }
  if (poll?.status === "ACTIVE") now_.push(`📊 Encuesta "${poll.question}": ${poll.options.map((o) => `${o.label} ${o.pct}%`).join(", ")} (${poll.total} votos).`);
  out.push("", "## En juego ahorita", ...(now_.length ? now_ : ["Nada en juego ahorita (ni duelo, ni break, ni palabra, ni encuesta)."]));

  out.push("", "## Tus apuestas en este live (lo que dijiste y qué pasó después)", ...(bets.length ? bets : ["Todavía no has apostado nada en este live."]));
  if (results.length) out.push("", "## Resultados de este live", ...results.slice(-8).map((r) => `- ${clock(r.at)} · ${r.text}`));
  out.push(
    "",
    `Cómo apostar: dilo en tu respuesta («apuesto a que gana @x», «mi favorito es el rojo»); Ohara lo lee en voz y queda guardado. Cuando termine, vuelve a llamar a apuestas: si le atinaste, presume; si no, acepta que perdiste con humor. Una apuesta por juego; nunca apuestes dinero ni prometas premios (eso lo decide Ohara).`
  );
  return out.join("\n");
}

// ─── Recuerdos (callbacks a lives pasados) ────────────────────────────────

export async function memories(args: { tema?: string; usuario?: string }): Promise<string> {
  const now = new Date();
  const tema = (args.tema ?? "").trim();
  const words = tema.split(/\s+/).map((w) => w.replace(/^@+/, "")).filter((w) => w.length >= 3).slice(0, 4);
  const name = (args.usuario ?? "").trim();
  if (!words.length && !name) return "Dime un tema (p. ej. «caja», «Shanks», «reloj») o un usuario.";

  let viewer: LiveViewer | null = null;
  let who: Who | null = null;
  if (name) {
    const [match] = await matchViewers(name, 1);
    if (!match) return `No encontré a "${name}" en el chat.`;
    if (match.viewer.optOut) return `${at(match.viewer.username)} pidió que no lo recuerdes (!olvidame).`;
    viewer = match.viewer;
    who = await whoOf(viewer);
  }
  const hidden = await optOutNames();
  const hiddenKeys = await optOutKeys(P);
  const has = (text: string | null | undefined) => {
    const t = (text ?? "").toLowerCase();
    return words.every((w) => t.includes(w.toLowerCase()));
  };
  const nameVariants = who ? Array.from(new Set(who.names.flatMap((n) => [n, n.replace(/[_.]+/g, " ").trim()]))).filter((n) => n.length >= 3) : [];
  const mentionsWho = (text: string | null | undefined) => {
    if (!who) return true;
    const t = squash(text ?? "");
    return nameVariants.some((n) => t.includes(squash(n)));
  };
  const textAnd = words.map((w) => ({ text: { contains: w, mode: "insensitive" as const } }));
  const whoOr = who
    ? [
        ...(who.userIds.length ? [{ userId: { in: who.userIds } }] : []),
        ...(who.names.length ? [{ username: { in: who.names, mode: "insensitive" as const } }] : []),
      ]
    : [];

  const [lore, digests, profiles, speech, chat, games] = await Promise.all([
    prisma.liveCommunityLore.findMany({
      where: {
        platform: P,
        hidden: false,
        AND: [
          ...(words.length ? [{ OR: words.map((w) => ({ OR: [{ title: { contains: w, mode: "insensitive" as const } }, { text: { contains: w, mode: "insensitive" as const } }] })) }] : []),
          ...(viewer ? [{ OR: [{ usernames: { has: viewer.username } }, ...nameVariants.map((n) => ({ text: { contains: n, mode: "insensitive" as const } }))] }] : []),
        ],
      },
      orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
      take: 12,
    }),
    prisma.liveStreamDigest.findMany({ where: { platform: P }, orderBy: { createdAt: "asc" }, select: { liveId: true, createdAt: true, summary: true, data: true } }),
    viewer
      ? Promise.resolve([viewer])
      : prisma.$queryRaw<LiveViewer[]>`
          SELECT * FROM "LiveViewer" WHERE platform = ${P} AND NOT "optOut"
            AND ${Prisma.join(words.map((w) => Prisma.sql`profile::text ILIKE ${`%${w}%`}`), " AND ")}
          ORDER BY "messageCount" DESC LIMIT 15`,
    prisma.liveStreamEvent.findMany({
      where: {
        platform: P,
        kind: "speech",
        liveId: { not: LIVE_SANDBOX_LIVE_ID },
        AND: [...textAnd, ...(who ? [{ OR: nameVariants.map((n) => ({ text: { contains: n, mode: "insensitive" as const } })) }] : [])],
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { text: true, username: true, createdAt: true },
    }),
    words.length
      ? prisma.liveStreamEvent.findMany({
          where: { platform: P, kind: "chat", liveId: { not: LIVE_SANDBOX_LIVE_ID }, AND: textAnd, ...(whoOr.length ? { OR: whoOr } : {}) },
          orderBy: { createdAt: "desc" },
          take: 30,
          select: { text: true, username: true, userId: true, createdAt: true },
        })
      : Promise.resolve([]),
    gameRows(),
  ]);

  const out = [`# Recuerdos${words.length ? ` de "${words.join(" ")}"` : ""}${viewer ? ` con ${at(viewer.username)}` : ""}`];
  out.push("Úsalos como callback con su fecha real («¿se acuerdan el 14 dic cuando…?»). Uno a la vez y solo si viene al caso.");

  if (lore.length) {
    out.push("", "## Lore");
    for (const l of lore) out.push(`- [${LORE_KIND_LABEL[l.kind as LoreKind] ?? l.kind}, ${dayLabel(l.createdAt)}] ${l.title}: ${clip(l.text, 260)}`);
  }

  // Momentos de los resúmenes de cada live.
  const moments = digests.flatMap((d) =>
    normalizeDigestData(d.data)
      .moments.filter((m) => (!words.length || has(m.text)) && (!viewer || m.usernames.some((u) => isWho(who!, { username: u })) || mentionsWho(m.text)))
      .filter((m) => !m.usernames.some((u) => hidden.has(u.replace(/^@+/, "").toLowerCase())))
      .map((m) => ({ at: m.at ? new Date(m.at) : d.createdAt, text: m.text }))
  );
  const summaries = words.length && !viewer ? digests.filter((d) => has(d.summary)) : [];
  if (moments.length || summaries.length) {
    out.push("", "## Momentos de lives pasados");
    for (const m of moments.slice(-12)) out.push(`- ${dayLabel(m.at)}: ${clip(m.text, 240)}`);
    for (const d of summaries.slice(-3)) {
      const sentence = d.summary.split(/(?<=[.!?])\s+/).find((s) => has(s)) ?? d.summary;
      out.push(`- ${dayLabel(d.createdAt)} (resumen): ${clip(sentence, 260)}`);
    }
  }

  const profileBits = profiles.flatMap((v) => {
    const profile = normalizeViewerProfile(v.profile);
    if (!profile) return [];
    const items = [...profile.moments.map((m) => m.text), ...profile.facts.map((f) => f.text), ...profile.jokeMaterial];
    const hits = words.length ? items.filter((t) => has(t)) : items;
    return hits.slice(0, viewer ? 10 : 3).map((t) => `- ${at(v.username)}: ${clip(t, 200)}`);
  });
  if (profileBits.length) out.push("", viewer ? "## De su perfil (momentos, datos, carrilla)" : "## De los perfiles", ...profileBits.slice(0, 14));

  if (speech.length) {
    out.push("", "## Lo que se dijo en voz");
    for (const s of speech) {
      const whoSaid = s.username === ASSISTANT_VOICE_USERNAME ? `🤖 tú (${ASSISTANT_NAME})` : "🎙️ Ohara";
      out.push(`- ${dayLabel(s.createdAt)} ${clock(s.createdAt)} · ${whoSaid}: "${clip(s.text, 220)}"`);
    }
  }

  const chatLines = chat.filter((c) => !hiddenKeys.has(c.userId ?? `name:${(c.username ?? "").toLowerCase()}`)).slice(0, 12);
  if (chatLines.length) {
    out.push("", "## En el chat");
    for (const c of chatLines.reverse()) out.push(`- ${dayLabel(c.createdAt)} ${at(c.username ?? "?")}: ${clip(c.text, 160)}`);
  }

  const gameLines = games.filter((g) => (!words.length || has(g.text)) && (!who || mentionsWho(g.text)));
  if (gameLines.length) out.push("", "## Juegos", ...gameLines.slice(-6).map((g) => `- ${dayLabel(g.at)}: ${g.text}`));

  if (out.length <= 2) out.push("", "No encontré nada guardado sobre eso. Mejor no lo inventes.");
  return out.join("\n");
}

// ─── Lo que tú le has dicho a alguien (para no repetir y retomar chistes) ──

/** Tus frases (🤖) que lo mencionan, con fecha y si contestó en los 2 min siguientes. */
export async function saidToLines(who: Who, now: Date, take = 6): Promise<string[]> {
  const variants = Array.from(new Set(who.names.flatMap((n) => [n, n.replace(/[_.]+/g, " ").trim()]))).filter((n) => n.length >= 3);
  if (!variants.length) return [];
  const said = await prisma.liveStreamEvent.findMany({
    where: {
      platform: P,
      kind: "speech",
      username: ASSISTANT_VOICE_USERNAME,
      OR: variants.map((n) => ({ text: { contains: n, mode: "insensitive" as const } })),
    },
    orderBy: { createdAt: "desc" },
    take,
    select: { text: true, createdAt: true, liveId: true },
  });
  if (!said.length) return [];
  const liveIds = Array.from(new Set(said.map((s) => s.liveId).filter((id): id is string => Boolean(id))));
  const from = new Date(Math.min(...said.map((s) => s.createdAt.getTime())));
  const to = new Date(Math.max(...said.map((s) => s.createdAt.getTime())) + 120_000);
  const replies = await prisma.liveStreamEvent.findMany({
    where: {
      platform: P,
      kind: "chat",
      liveId: { in: liveIds },
      createdAt: { gte: from, lte: to },
      OR: [
        ...(who.userIds.length ? [{ userId: { in: who.userIds } }] : []),
        ...(who.names.length ? [{ username: { in: who.names, mode: "insensitive" as const } }] : []),
      ],
    },
    orderBy: { createdAt: "asc" },
    select: { text: true, createdAt: true, liveId: true },
  });
  return said.reverse().map((s) => {
    const reply = replies.find((r) => r.liveId === s.liveId && r.createdAt >= s.createdAt && r.createdAt.getTime() <= s.createdAt.getTime() + 120_000);
    return `- ${dayLabel(s.createdAt)} ${clock(s.createdAt)} (${ago(s.createdAt, now)}): "${clip(s.text, 200)}"${reply ? ` → contestó: "${clip(reply.text, 100)}"` : ""}`;
  });
}

// ─── A quién premiar ──────────────────────────────────────────────────────

type Candidate = { key: string; username: string; reason: string; detail: string };

export async function prizeCandidates(): Promise<string> {
  const now = new Date();
  const live = await currentLive(P);
  if (!live) return "No hay lives registrados todavía.";
  const recentFrom = live.online ? new Date(now.getTime() - 45 * 60_000) : live.firstSeenAt;
  const optOut = await optOutKeys(P);
  const [chatters, liveOrders, giftRows, queue] = await Promise.all([
    prisma.$queryRaw<{ key: string; username: string; userId: string | null; n: number; recent: number }[]>`
      SELECT coalesce("userId", 'name:' || lower(username)) AS key, max(username) AS username, max("userId") AS "userId",
        count(*)::int AS n, count(*) FILTER (WHERE "createdAt" >= ${recentFrom})::int AS recent
      FROM "LiveStreamEvent"
      WHERE platform = ${P} AND "liveId" = ${live.liveId} AND kind = 'chat' AND username IS NOT NULL
        AND coalesce("userId", '') <> ${PALMSTREET_SELLER_ID}
      GROUP BY 1`,
    prisma.liveStreamOrder.findMany({
      where: { platform: P, liveId: live.liveId, status: { not: "REJECTED" } },
      select: { userId: true, username: true, saleType: true, platformStatus: true, paymentStatus: true },
    }),
    prisma.$queryRaw<{ key: string; last: Date }[]>`
      SELECT coalesce("userId", 'name:' || lower(username)) AS key, max("createdAt") AS last FROM "LiveStreamOrder"
      WHERE platform = ${P} AND "saleType" = 'giveaway' AND status::text <> 'REJECTED' AND coalesce("liveId", '') <> ${LIVE_SANDBOX_LIVE_ID}
      GROUP BY 1`,
    live.online ? loadOrderQueue(P).catch(() => ({ rows: [] as Awaited<ReturnType<typeof loadOrderQueue>>["rows"] })) : Promise.resolve({ rows: [] }),
  ]);
  const people = chatters.filter((c) => c.recent > 0 && !optOut.has(c.key) && !/ohara/i.test(c.username));
  if (!people.length) return `Nadie ha escrito ${live.online ? "en los últimos 45 min" : "en el último live"}: no tengo a quién proponer.`;
  const keys = people.map((p) => p.key);
  const [viewers, totals, luck] = await Promise.all([
    prisma.liveViewer.findMany({ where: { platform: P, viewerKey: { in: keys } }, select: { viewerKey: true, livesCount: true, firstSeenAt: true } }),
    buyerTotals(null).catch(() => []),
    mysteryLuck({ keys }),
  ]);
  const viewerOf = new Map(viewers.map((v) => [v.viewerKey, v]));
  const spentOf = new Map(totals.map((t) => [t.key, t]));
  const luckOf = new Map(luck.map((l) => [l.key, l]));
  const giftOf = new Map(giftRows.map((g) => [g.key, g.last]));
  const giftedToday = new Set(
    liveOrders.filter((o) => o.saleType === "giveaway").map((o) => o.userId || `name:${o.username.toLowerCase()}`)
  );
  const pool = people.filter((p) => !giftedToday.has(p.key));
  const used = new Set<string>();
  const pick = (list: Candidate[]) => {
    const c = list.find((x) => !used.has(x.key));
    if (c) used.add(c.key);
    return c ?? null;
  };

  // 1) El más fiel sin premio: lo gastado + lives, sin regalo en 30 días.
  const loyal = pool
    .map((p) => {
      const spent = spentOf.get(p.username.toLowerCase());
      const lives = viewerOf.get(p.key)?.livesCount ?? 0;
      const lastGift = giftOf.get(p.key) ?? null;
      return { p, spent: spent?.mxn ?? 0, orders: spent?.orders ?? 0, lives, lastGift };
    })
    .filter((x) => (x.spent > 0 || x.lives >= 3) && (!x.lastGift || now.getTime() - x.lastGift.getTime() > 30 * DAY))
    .sort((a, b) => b.spent - a.spent || b.lives - a.lives)
    .map<Candidate>((x) => ({
      key: x.p.key,
      username: x.p.username,
      reason: "💎 El más fiel sin premio",
      detail: `${x.spent ? `${mxn(x.spent)} en ${plural(x.orders, "orden", "órdenes")}` : "sin compras"}, ${plural(x.lives, "live", "lives")}; ${x.lastGift ? `último regalo ${dayLabel(x.lastGift)}` : "nunca ha ganado un regalo"}.`,
    }));

  // 2) La peor suerte en Mystery.
  const unlucky = pool
    .map((p) => ({ p, l: luckOf.get(p.key) }))
    .filter((x): x is { p: (typeof pool)[number]; l: Luck } => Boolean(x.l && isUnlucky(x.l)))
    .sort((a, b) => b.l.streak - a.l.streak || a.l.hits - b.l.hits)
    .map<Candidate>((x) => ({
      key: x.p.key,
      username: x.p.username,
      reason: "🍀 La peor suerte",
      detail: `${plural(x.l.streak, "sobre", "sobres")} de Mystery seguidos sin hit (${plural(x.l.hits, "hit", "hits")} en ${plural(x.l.packs, "sobre", "sobres")}); sus cartas valen ${mxn(x.l.valueMxn)} de ${mxn(x.l.paidMxn)} pagados.`,
    }));

  // 3) El que más ha comentado hoy.
  const chatty = [...pool]
    .sort((a, b) => b.n - a.n)
    .map<Candidate>((p) => ({ key: p.key, username: p.username, reason: "💬 El que más ha comentado hoy", detail: `${plural(p.n, "mensaje", "mensajes")} en este live.` }));

  const main = [pick(loyal), pick(unlucky), pick(chatty)].filter((c): c is Candidate => Boolean(c));

  // Otras opciones.
  const extras: Candidate[] = [];
  const firsts = await firstTimeBuyers(liveOrders.filter((o) => !isPlatformVoided(o)), live.firstSeenAt).catch(() => [] as string[]);
  const firstBuyer = pool.find((p) => firsts.some((f) => f.toLowerCase() === p.username.toLowerCase()) && !used.has(p.key));
  if (firstBuyer) extras.push({ key: firstBuyer.key, username: firstBuyer.username, reason: "🛍️ Compró por primera vez hoy", detail: "un premio lo hace volver." });
  const waiting = [...queue.rows].sort((a, b) => +a.createdAt - +b.createdAt)[0];
  if (waiting && !used.has(waiting.userId || `name:${waiting.username.toLowerCase()}`)) {
    extras.push({ key: "", username: waiting.username, reason: "⏳ El que más lleva esperando en la fila", detail: `compró ${ago(waiting.createdAt, now)}.` });
  }
  const veteran = pool
    .map((p) => ({ p, v: viewerOf.get(p.key) }))
    .filter((x) => x.v && !used.has(x.p.key))
    .sort((a, b) => +a.v!.firstSeenAt - +b.v!.firstSeenAt)[0];
  if (veteran?.v) extras.push({ key: veteran.p.key, username: veteran.p.username, reason: "🫡 El más antiguo en el chat", detail: `viene desde ${dayLabel(veteran.v.firstSeenAt)}.` });
  const lastExtra = loyal.find((c) => !used.has(c.key)) ?? unlucky.find((c) => !used.has(c.key));
  if (lastExtra) extras.push(lastExtra);

  const out = [
    `# ¿A quién premiar? (${live.online ? "gente que escribió en los últimos 45 min" : `gente del último live, ${dayLabel(live.firstSeenAt)}`})`,
    "",
    "## Mis 3 candidatos",
    ...main.map((c, i) => `${i + 1}. ${at(c.username)} — ${c.reason}: ${c.detail}`),
  ];
  if (extras.length) out.push("", "## Otras opciones", ...extras.slice(0, 4).map((c) => `- ${at(c.username)} — ${c.reason}: ${c.detail}`));
  if (giftedToday.size) {
    const names = liveOrders.filter((o) => o.saleType === "giveaway").map((o) => at(o.username));
    out.push("", `Ya ganaron regalo hoy (no los propongas): ${Array.from(new Set(names)).join(", ")}.`);
  }
  out.push("", "Propónselos a Ohara con la razón en una frase; él decide. Para saber más de alguien: quien_es.");
  return out.join("\n");
}

// ─── Para quien_es / Ideas ────────────────────────────────────────────────

/** Llaves de las personas a revisar → líneas de cumplemeses y mala racha (para «Ideas para ti»). */
export async function socialIdeas(people: { key: string; username: string; firstChat?: Date | null }[], now: Date, mentioned: (name: string) => boolean): Promise<string[]> {
  if (!people.length) return [];
  const keys = people.map((p) => p.key);
  const [firsts, luck, viewers, birthdays] = await Promise.all([
    firstPurchases(keys),
    mysteryLuck({ keys }),
    prisma.liveViewer.findMany({ where: { platform: P, viewerKey: { in: keys } }, select: { viewerKey: true, firstSeenAt: true } }),
    birthdaysByViewerKey(keys).catch(() => new Map()),
  ]);
  const chatFirst = new Map(viewers.map((v) => [v.viewerKey, v.firstSeenAt]));
  const out: string[] = [];
  // Cumpleaños de verdad (lo dijeron en el chat o lo puso Ohara): hoy = felicitar; pronto = mencionarlo.
  const bdays = people
    .map((p) => ({ p, b: birthdays.get(p.key) }))
    .filter((x): x is { p: (typeof people)[number]; b: NonNullable<typeof x.b> } => Boolean(x.b) && !mentioned(x.p.username))
    .map((x) => ({ ...x, days: daysUntilBirthday(x.b, now) }))
    .filter((x) => x.days <= 7)
    .sort((a, b) => a.days - b.days);
  const today = bdays.filter((x) => x.days === 0);
  const soon = bdays.filter((x) => x.days > 0);
  if (today.length) out.push(`- 🎉 HOY es su CUMPLEAÑOS: ${today.map((x) => at(x.p.username)).join(", ")} — felicítalos en voz (sin decir edad ni año).`);
  if (soon.length) out.push(`- 🎂 Cumple pronto: ${soon.slice(0, 5).map((x) => `${at(x.p.username)} ${birthdaySoon(x.b, now)} (${birthdayLabel(x.b)})`).join(", ")}.`);
  const anniversaries = people.flatMap((p) => {
    if (mentioned(p.username)) return [];
    const line = anniversaryLine(firsts.get(p.key) ?? null, chatFirst.get(p.key) ?? null, now);
    return line ? [`${at(p.username)} ${line.replace(/^🎂 /, "")}`] : [];
  });
  if (anniversaries.length) out.push(`- 🎂 Cumplemeses con la tienda: ${anniversaries.slice(0, 5).join(" ")}`);
  const byKey = new Map(people.map((p) => [p.key, p]));
  const unlucky = luck
    .filter((l) => isUnlucky(l) && l.streak >= 4 && !mentioned(byKey.get(l.key)?.username ?? l.username))
    .sort((a, b) => b.streak - a.streak)
    .slice(0, 4);
  if (unlucky.length) {
    out.push(`- 🍀 Mala racha en Mystery (dales ánimo o el chiste justo cuando abran): ${unlucky
      .map((l) => `${at(byKey.get(l.key)?.username ?? l.username)} ${l.streak} sobres sin hit${l.lastHitAt ? "" : " (nunca ha sacado hit)"}`)
      .join(", ")}.`);
  }
  return out;
}

/** Cumplemeses + mala racha de UNA persona (para quien_es). */
export async function personSocialLines(who: Who, viewer: LiveViewer, now: Date): Promise<string[]> {
  const keys = whoKeys(who);
  const [firsts, luck, birthdays] = await Promise.all([
    firstPurchases(keys),
    mysteryLuck({ keys }),
    birthdaysByViewerKey(keys).catch(() => new Map()),
  ]);
  const firstBuy = Array.from(firsts.values()).sort((a, b) => +a - +b)[0] ?? null;
  const out: string[] = [];
  const bday = keys.map((k) => birthdays.get(k)).find(Boolean);
  if (bday) {
    const soon = birthdaySoon(bday, now, 30);
    out.push(
      soon === "hoy"
        ? `🎉 ¡HOY es su cumpleaños (${birthdayLabel(bday)})! Felicítalo (sin decir edad ni año).`
        : `🎂 Cumpleaños: ${birthdayLabel(bday)}${soon ? ` (${soon})` : ""}.`
    );
  }
  const anniversary = anniversaryLine(firstBuy, viewer.firstSeenAt, now);
  if (firstBuy) {
    const days = Math.floor((now.getTime() - firstBuy.getTime()) / DAY);
    const months = Math.floor(days / 30.44);
    out.push(`Primera compra: ${dayLabel(firstBuy)} (${months >= 1 ? monthsLabel(months) : plural(days, "día", "días")} comprando con nosotros).`);
  }
  if (anniversary) out.push(anniversary);
  const merged = mergeLuck(luck);
  const bad = merged ? luckLine(merged, now) : null;
  if (bad) out.push(bad);
  return out;
}
