import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import { DUEL_SIDE_META, duelStatus } from "@/lib/live-overlay/duel";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { getOverlayDuel } from "@/lib/live-stream/duel";
import { loadOrderQueue } from "@/lib/live-stream/orderQueue";
import { getOverlayPoll } from "@/lib/live-stream/polls";
import { getVipMatcher } from "@/lib/live-stream/vips";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { findTikTokPerson, tiktokPersonLines, tiktokPersonWhere } from "./tiktokPeople";
import {
  EVENT_SELECT,
  TIKTOK_PLATFORM,
  ago,
  at,
  chatBetweenWhere,
  clock,
  dayLabel,
  lineForMuse,
  liveEventsWhere,
  mentionsAssistant,
  optOutKeys,
  shortWho,
  toLines,
  viewerKeyOf,
} from "./chat";
import { getAssistantConfig, isAssistantReadOnly, personaOf } from "./config";
import { currentLive, refreshCurrentDigestIfStale } from "./run";
import { liveNumbers } from "./rankings";
import { ASSISTANT_NAME, ASSISTANT_PLATFORM, ASSISTANT_VOICE_USERNAME, LORE_KIND_LABEL, normalizeDigestData, normalizeViewerProfile, type LoreKind } from "./types";
import { liveIdeas, personDossier } from "./person";
import { betLines, chatMoodLines } from "./social";
import { matchViewers } from "./who";

/**
 * Lo que recibe Muse (o cualquier asistente) al llamar al conector: texto
 * compacto en español, listo para usar por voz. Ver app/api/mcp/route.ts.
 */

const P = ASSISTANT_PLATFORM;

const GUIDE = [
  `Cómo usar esto: tú eres ${ASSISTANT_NAME}, el compa de Ohara en su live (así te dice el chat); Ohara te habla por voz mientras transmite. Contesta corto (1–3 frases), natural y con humor; no leas esto en voz alta completo.`,
  `Solo Ohara te escucha: él lee en voz alta tus respuestas al chat. Las líneas 🤖 son respuestas TUYAS que él ya leyó en el stream: no repitas chistes, datos ni saludos que ya diste, y fíjate cómo reaccionó el chat para saber qué funcionó. Las líneas 🎙️ son lo que dijo Ohara (no tú).`,
  "Ohara transmite a la vez en Palmstreet y TikTok (mismo video). Las líneas «🎵 TikTok @x» son de TikTok: salúdalos como «la banda de TikTok» si quieres, pero un @ de TikTok y uno de Palmstreet que se llaman igual no son por fuerza la misma persona. La gente de TikTok no tiene perfil ni compras todavía (quien_es te dice lo que escribió).",
  "Las bromas de alguien: con cariño, usando su perfil y el lore; nunca de salud, cuerpo, religión, política, sexualidad, dinero o familia. Si algo no viene aquí, dilo en vez de inventar.",
].join("\n");

type ViewerRow = Prisma.LiveViewerGetPayload<object>;

/** Una línea por persona para listas (gente activa, peleadores…). */
function miniProfile(viewer: ViewerRow, vip: boolean, extra?: string) {
  const profile = normalizeViewerProfile(viewer.profile);
  const bits = [
    `${at(viewer.username)}${vip ? " 👑VIP" : ""} (${viewer.livesCount} lives${extra ? `, ${extra}` : ""})`,
    profile?.summary,
    viewer.ownerNotes ? `Nota de Ohara: ${viewer.ownerNotes}` : null,
    profile?.jokeMaterial.length ? `Carrilla: ${profile.jokeMaterial.slice(0, 2).join("; ")}` : null,
  ].filter(Boolean);
  return `- ${bits.join(" — ")}`;
}

async function findViewersByKeys(keys: string[]) {
  if (!keys.length) return new Map<string, ViewerRow>();
  const rows = await prisma.liveViewer.findMany({ where: { platform: P, viewerKey: { in: keys }, optOut: false } });
  return new Map(rows.map((r) => [r.viewerKey, r]));
}

async function stateLines() {
  const lines: string[] = [];
  const [{ rows }, poll] = await Promise.all([loadOrderQueue(P).catch(() => ({ rows: [] as Awaited<ReturnType<typeof loadOrderQueue>>["rows"] })), getOverlayPoll().catch(() => null)]);
  if (rows.length) {
    const next = rows.slice(0, 4).map((r) => `${at(r.username)}${r.vip ? " 👑" : ""}`);
    lines.push(`Fila de sobres: ${rows.length} pendientes. Siguen: ${next.join(", ")}.`);
  } else lines.push("Fila de sobres: vacía.");
  const token = getLiveOverlayToken();
  const duelRow = token ? await getOverlayDuel(token).catch(() => null) : null;
  const duel = duelRow?.duel;
  if (duel?.active && duel.phase !== "idle") {
    const s = duelStatus(duel);
    const side = (k: "a" | "b") => {
      const f = k === "a" ? duel.a : duel.b;
      if (!f) return `${DUEL_SIDE_META[k].label}: (vacío)`;
      return `${DUEL_SIDE_META[k].label} ${at(f.username)} número ${f.target ?? "sin elegir"}, lleva ${s.score[k]}`;
    };
    const phase =
      duel.phase === "lobby"
        ? "preparando"
        : duel.phase === "fight"
          ? `en batalla, turno de ${s.turn ? DUEL_SIDE_META[s.turn].label : "nadie (falta finalizar)"}${s.leader ? `, va ganando ${DUEL_SIDE_META[s.leader].label}` : ""}`
          : duel.result?.winner
            ? `terminado, ganó ${DUEL_SIDE_META[duel.result.winner].label}`
            : "terminado en empate";
    lines.push(`Duelo #${duel.number} (${phase}): ${side("a")} vs ${side("b")}.`);
  }
  if (poll) {
    const options = poll.options.map((o) => `${o.label} ${o.pct}%`).join(", ");
    lines.push(`Encuesta ${poll.status === "ACTIVE" ? "abierta" : "cerrada"}: "${poll.question}" — ${options} (${poll.total} votos).`);
  }
  return lines;
}

async function salesLine(liveId: string) {
  const orders = await prisma.liveStreamOrder.findMany({
    where: { platform: P, liveId, status: { not: "REJECTED" } },
    select: { quantity: true, priceCents: true, platformStatus: true, paymentStatus: true, username: true },
  });
  const valid = orders.filter((o) => !isPlatformVoided(o));
  if (!valid.length) return "Ventas del live: todavía ninguna.";
  const units = valid.reduce((s, o) => s + (o.quantity || 1), 0);
  const buyers = new Set(valid.map((o) => o.username.toLowerCase())).size;
  return `Ventas del live: ${valid.length} órdenes, ${units} artículos, ${buyers} compradores.`;
}

/** live_ahora: todo el contexto del live en una sola llamada. */
export async function liveNow(): Promise<string> {
  const now = new Date();
  const live = await currentLive(P);
  const config = await getAssistantConfig(P);
  const out: string[] = [];

  if (!live) return [`No hay lives registrados todavía.`, "", "## Cómo es el stream", personaOf(config)].join("\n");
  // Números exactos (rankings) en paralelo: así una sola llamada ya contesta «¿quién comentó/compró más?».
  const numbersP = liveNumbers({ top: 5 }).catch(() => null);
  // Ideas de a quién saludar/agradecer (solo al aire), también en paralelo.
  const ideasP = live.online
    ? optOutKeys(P)
        .then((optOut) => liveIdeas(live, optOut, now))
        .catch((error) => {
          console.error("[live-assistant] liveIdeas", error);
          return [] as string[];
        })
    : Promise.resolve([] as string[]);
  // Ánimo del chat (cuándo hablar) y tus apuestas del live, también en paralelo.
  const moodP = live.online
    ? chatMoodLines(live, now).catch((error) => {
        console.error("[live-assistant] chatMood", error);
        return [] as string[];
      })
    : Promise.resolve([] as string[]);
  const betsP = betLines(live.liveId, now, 3).catch(() => [] as string[]);

  if (live.online && !isAssistantReadOnly()) {
    // Si el cron va atrasado, se pone al día aquí (con tope de tiempo).
    await Promise.race([
      refreshCurrentDigestIfStale(P, live.liveId, { staleMs: 3 * 60 * 1000, deadline: Date.now() + 8000 }).catch(() => null),
      new Promise((resolve) => setTimeout(resolve, 9000)),
    ]);
  }
  const digest = await prisma.liveStreamDigest.findUnique({ where: { platform_liveId: { platform: P, liveId: live.liveId } } });
  const data = normalizeDigestData(digest?.data);

  out.push(
    live.online
      ? `# Live de Ohara — EN VIVO (${live.viewerCount ?? "?"} viendo, empezó ${ago(live.firstSeenAt, now)}${digest ? `, resumen de ${ago(digest.updatedAt, now)}` : ""})`
      : `# No hay live ahorita. Último live: ${dayLabel(live.firstSeenAt)} (terminó ${ago(live.lastSeenAt, now)})`
  );
  out.push(await salesLine(live.liveId));
  if (live.online) out.push(...(await stateLines()));
  out.push(...(await moodP));
  const bets = await betsP;
  if (bets.length) out.push("", "## Tus apuestas de este live (más en apuestas)", ...bets);

  if (data.now) out.push("", `## Ahorita`, `${data.now}${data.mood ? ` · Ánimo: ${data.mood}` : ""}${data.topics.length ? ` · Temas: ${data.topics.join(", ")}` : ""}`);
  if (digest?.summary) out.push("", "## Resumen del live", digest.summary);
  if (live.online && data.openQuestions.length) {
    out.push("", `## Preguntas sin responder (para Ohara o, si dicen "Para ${ASSISTANT_NAME}", para ti)`);
    for (const q of data.openQuestions) out.push(`- ${at(q.username)} (${ago(new Date(q.at), now)}): ${q.question}`);
  }
  if (data.moments.length) {
    out.push("", "## Momentos del live");
    for (const m of data.moments.slice(-8)) out.push(`- ${m.text}`);
  }

  // Últimos mensajes + gente activa (últimos 15 min) con mini perfil.
  const optOut = await optOutKeys(P);
  const recentRows = await prisma.liveStreamEvent.findMany({
    where: await liveEventsWhere(P, live.liveId),
    orderBy: { id: "desc" },
    take: 400,
    select: EVENT_SELECT,
  });
  const recent = toLines(recentRows.reverse(), optOut);

  // Lo que Ohara dijo en voz hace poco (página /studio/ajustes/voz).
  const spoken = recent.filter((l) => l.kind === "speech" && l.voice !== "assistant" && now.getTime() - l.at.getTime() < 10 * 60 * 1000);
  if (spoken.length) {
    out.push("", "## Lo último que dijo Ohara en voz (transcrito, puede traer errores)");
    for (const line of spoken.slice(-6)) out.push(`- [${ago(line.at, now)}] ${line.text.replace(/\s+/g, " ").slice(0, 300)}`);
  }

  // Lo que ya dijiste tú (Ohara lo leyó en voz) y cómo reaccionó el chat.
  const mine = await assistantSaid(live.liveId, optOut, now);
  if (mine.length) {
    out.push("", `## Lo que ya dijiste tú (${ASSISTANT_NAME}) en este live — Ohara lo leyó en voz; no te repitas`);
    out.push(...mine);
  }

  if (recent.length) {
    out.push("", `## Últimos mensajes (con lo que dijo Ohara en voz; «🎵 TikTok» = del live de TikTok)`);
    for (const line of recent.slice(-30)) out.push(lineForMuse(line, now));
  }

  // Lo que el chat le dice al asistente ("Ohara chan, cuéntanos un chiste").
  const forAssistant = recent.filter((l) => l.kind === "chat" && mentionsAssistant(l.text) && now.getTime() - l.at.getTime() < 30 * 60 * 1000);
  if (forAssistant.length) {
    out.push("", `## Te hablan a ti (${ASSISTANT_NAME})`);
    for (const line of forAssistant.slice(-8)) out.push(lineForMuse(line, now));
  }

  if (live.online) {
    const since = now.getTime() - 15 * 60 * 1000;
    const counts = new Map<string, number>();
    const tiktokCounts = new Map<string, number>();
    for (const line of recent) {
      if (line.at.getTime() < since || line.kind !== "chat") continue;
      if (line.platform === TIKTOK_PLATFORM) {
        tiktokCounts.set(line.username, (tiktokCounts.get(line.username) ?? 0) + 1);
        continue;
      }
      const key = viewerKeyOf(line);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const tiktokActive = Array.from(tiktokCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const activeKeys = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k]) => k);
    const viewers = await findViewersByKeys(activeKeys);
    if (viewers.size) {
      const isVip = await getVipMatcher();
      out.push("", "## Gente activa ahorita");
      for (const key of activeKeys) {
        const v = viewers.get(key);
        if (v) out.push(miniProfile(v, isVip({ userId: v.userId, username: v.username }), `${counts.get(key)} msgs en los últimos 15 min (para rankings usa numeros_live)`));
      }
    }
    if (tiktokActive.length) {
      out.push("", "## Activos en TikTok ahorita (últimos 15 min; sin perfil todavía)");
      out.push(tiktokActive.map(([name, n]) => `${at(name)} (${n})`).join(" · "));
    }
  }

  const lore = await prisma.liveCommunityLore.findMany({
    where: { platform: P, hidden: false },
    orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
    take: 10,
  });
  if (lore.length) {
    out.push("", "## Lore de la comunidad (más en la herramienta chisme)");
    for (const l of lore) out.push(`- ${l.title}: ${l.text}`);
  }

  out.push(...(await ideasP));

  const numbers = await numbersP;
  if (numbers) out.push("", numbers.replace(/^# /, "## ").replace(/\n## /g, "\n### "), "(Rankings completos: herramienta numeros_live.)");

  out.push("", "## Cómo es el stream", personaOf(config), "", GUIDE);
  return out.join("\n");
}

/**
 * Respuestas de la IA que Ohara leyó en voz en este live (las últimas), cada
 * una con las reacciones del chat del minuto siguiente.
 */
async function assistantSaid(liveId: string, optOut: Set<string>, now: Date, take = 8) {
  const rows = await prisma.liveStreamEvent.findMany({
    where: { platform: P, liveId, kind: "speech", username: ASSISTANT_VOICE_USERNAME },
    orderBy: { createdAt: "desc" },
    take,
    select: EVENT_SELECT,
  });
  const out: string[] = [];
  for (const row of rows.reverse()) {
    out.push(`- [${ago(row.createdAt, now)}] "${(row.text ?? "").replace(/\s+/g, " ").slice(0, 300)}"`);
    const replies = await prisma.liveStreamEvent.findMany({
      where: chatBetweenWhere(liveId, row.createdAt, new Date(row.createdAt.getTime() + 60_000)),
      orderBy: { createdAt: "asc" },
      take: 10,
      select: EVENT_SELECT,
    });
    const lines = toLines(replies, optOut).slice(0, 4);
    out.push(lines.length ? `  El chat: ${lines.map((l) => `${shortWho(l)}: ${l.text.replace(/\s+/g, " ").slice(0, 100)}`).join(" | ")}` : "  El chat: (nadie reaccionó en el minuto siguiente)");
  }
  return out;
}

// ─── quien_es ─────────────────────────────────────────────────────────────

export async function whoIs(name: string): Promise<string> {
  const matches = await matchViewers(name);
  if (!matches.length) {
    // Quizá es de TikTok (no tiene ficha de Palmstreet).
    const tiktok = await tiktokPersonLines(name).catch(() => null);
    return tiktok ? tiktok.join("\n") : `No encontré a nadie parecido a "${name}" en el chat (ni en Palmstreet ni en TikTok).`;
  }
  const [{ viewer }] = matches;
  const others = matches.slice(1).map((m) => at(m.viewer.username));
  if (viewer.optOut) return `${at(viewer.username)} pidió que no lo recuerdes (!olvidame). No tengo nada de esa persona.`;

  const now = new Date();
  const [dossier, isVip, rows, lore] = await Promise.all([
    personDossier(viewer, now).catch((error) => {
      console.error("[live-assistant] personDossier", error);
      return [] as string[];
    }),
    getVipMatcher(),
    prisma.liveStreamEvent.findMany({
      where: {
        platform: P,
        kind: "chat",
        ...(viewer.userId ? { userId: viewer.userId } : { username: { equals: viewer.username, mode: "insensitive" } }),
      },
      orderBy: { id: "desc" },
      take: 60,
      select: EVENT_SELECT,
    }),
    prisma.liveCommunityLore.findMany({ where: { platform: P, hidden: false, usernames: { has: viewer.username } }, take: 6 }),
  ]);
  const profile = normalizeViewerProfile(viewer.profile);
  const vip = isVip({ userId: viewer.userId, username: viewer.username });
  const lastSeen = rows[0] && rows[0].createdAt > viewer.lastSeenAt ? rows[0].createdAt : viewer.lastSeenAt;
  const out = [
    `# ${at(viewer.username)}${vip ? " 👑 VIP" : ""}${viewer.aliases.length > 1 ? ` (antes: ${viewer.aliases.filter((a) => a !== viewer.username).map(at).join(", ")})` : ""}`,
    `Viene desde ${dayLabel(viewer.firstSeenAt)}, ${viewer.livesCount} lives, ${viewer.messageCount} mensajes; última vez ${ago(lastSeen, now)}.`,
  ];
  if (viewer.ownerNotes) out.push(`Notas tuyas: ${viewer.ownerNotes}`);
  if (profile) {
    out.push("", profile.summary);
    if (profile.vibe) out.push(`Cómo es en el chat: ${profile.vibe}`);
    if (profile.likes.length) out.push(`Le gusta: ${profile.likes.join(", ")}`);
    if (profile.collects.length) out.push(`Colecciona/busca: ${profile.collects.join(", ")}`);
    if (profile.catchphrases.length) out.push(`Sus frases: ${profile.catchphrases.map((c) => `"${c}"`).join(", ")}`);
    if (profile.jokeMaterial.length) out.push(`Para echarle carrilla: ${profile.jokeMaterial.join("; ")}`);
    if (profile.moments.length) out.push(`Momentos: ${profile.moments.map((m) => m.text).join("; ")}`);
    if (profile.facts.length) out.push(`Datos: ${profile.facts.map((f) => f.text).join("; ")}`);
    if (profile.friends.length) out.push(`Se lleva con: ${profile.friends.map(at).join(", ")}`);
    if (profile.avoid.length) out.push(`NO tocar: ${profile.avoid.join(", ")}`);
  } else out.push("", "Todavía no tengo su perfil (casi no ha escrito o falta procesarlo).");
  if (lore.length) out.push("", "En el lore:", ...lore.map((l) => `- ${l.title}: ${l.text}`));
  out.push(...dossier);
  const lines = toLines(rows.reverse(), new Set()).slice(-10);
  if (lines.length) out.push("", "Lo último que escribió:", ...lines.map((l) => lineForMuse(l, now)));
  if (others.length) out.push("", `(Si no era esa persona, también se parece: ${others.join(", ")})`);
  const tiktok = await tiktokPersonLines(name, { alsoPalmstreet: true }).catch(() => null);
  if (tiktok) out.push("", ...tiktok);
  return out.join("\n");
}

// ─── buscar_chat ──────────────────────────────────────────────────────────

export async function searchChat(args: { texto?: string; usuario?: string; todo?: boolean; limite?: number }): Promise<string> {
  const limit = Math.min(Math.max(Number(args.limite) || 20, 1), 40);
  const live = await currentLive(P);
  // Las dos plataformas: «este live» = el de Palmstreet + los comentarios de TikTok de mientras.
  const scope: Prisma.LiveStreamEventWhereInput =
    !args.todo && live ? await liveEventsWhere(P, live.liveId, ["chat"]) : { platform: { in: [P, TIKTOK_PLATFORM] }, kind: "chat" };
  const where: Prisma.LiveStreamEventWhereInput = {};
  const label: string[] = [args.todo || !live ? "todos los lives" : "este live"];
  if (args.usuario) {
    const [match] = await matchViewers(args.usuario, 1);
    const tiktok = match ? null : await findTikTokPerson(args.usuario);
    if (match) {
      if (match.viewer.optOut) return `${at(match.viewer.username)} pidió que no lo recuerdes.`;
      Object.assign(where, { platform: P }, match.viewer.userId ? { userId: match.viewer.userId } : { username: { equals: match.viewer.username, mode: "insensitive" } });
      label.push(at(match.viewer.username));
    } else if (tiktok) {
      if (tiktok.optOut) return `${at(tiktok.username)} pidió que no lo recuerdes.`;
      Object.assign(where, tiktokPersonWhere(tiktok));
      label.push(`🎵 TikTok ${at(tiktok.username)}`);
    } else return `No encontré a "${args.usuario}" en el chat (ni en Palmstreet ni en TikTok).`;
  }
  const words = (args.texto ?? "").trim().split(/\s+/).filter((w) => w.length >= 2).slice(0, 4);
  if (words.length) label.push(`"${words.join(" ")}"`);
  if (!args.usuario && !words.length) return "Dime qué buscar (texto) o de quién (usuario).";
  const rows = await prisma.liveStreamEvent.findMany({
    where: { AND: [scope, where, ...words.map((w) => ({ text: { contains: w, mode: "insensitive" as const } }))] },
    orderBy: { id: "desc" },
    take: limit * 2,
    select: EVENT_SELECT,
  });
  const lines = toLines(rows.reverse(), await optOutKeys(P)).slice(-limit);
  if (!lines.length) return `Nada en ${label.join(" · ")}.`;
  const now = new Date();
  return [`# Chat: ${label.join(" · ")} (${lines.length})`, ...lines.map((l) => lineForMuse(l, now))].join("\n");
}

// ─── chisme ───────────────────────────────────────────────────────────────

export async function gossip(args: { tema?: string }): Promise<string> {
  const tema = (args.tema ?? "").trim();
  const where: Prisma.LiveCommunityLoreWhereInput = { platform: P, hidden: false };
  if (tema) {
    const name = tema.replace(/^@+/, "");
    where.OR = [
      { title: { contains: tema, mode: "insensitive" } },
      { text: { contains: tema, mode: "insensitive" } },
      { usernames: { has: name } },
    ];
  }
  const [lore, digests] = await Promise.all([
    prisma.liveCommunityLore.findMany({ where, orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }], take: 30 }),
    prisma.liveStreamDigest.findMany({
      where: { platform: P, summary: { not: "" }, ...(tema ? { summary: { contains: tema, mode: "insensitive" } } : {}) },
      orderBy: { createdAt: "desc" },
      take: tema ? 4 : 3,
    }),
  ]);
  const out: string[] = [];
  if (lore.length) {
    out.push(`# Lore de la comunidad${tema ? ` sobre "${tema}"` : ""}`);
    for (const l of lore) out.push(`- [${LORE_KIND_LABEL[l.kind as LoreKind] ?? l.kind}] ${l.title}: ${l.text}`);
  } else out.push(`No hay lore${tema ? ` sobre "${tema}"` : " todavía"}.`);

  // Resúmenes de lives pasados (lo más reciente primero).
  if (digests.length) {
    out.push("", "## Lives anteriores");
    for (const d of digests) out.push(`- ${dayLabel(d.createdAt)}: ${d.summary.slice(0, 700)}`);
  }
  return out.join("\n");
}

// ─── precio_carta ─────────────────────────────────────────────────────────

export async function cardPrice(args: { nombre: string }): Promise<string> {
  const q = (args.nombre ?? "").trim();
  if (q.length < 2) return "Dime el nombre o el código de la carta.";
  const code = q.toUpperCase().replace(/\s+/g, "");
  const words = q.split(/\s+/).filter((w) => w.length >= 2).slice(0, 4);
  const [cards, rate] = await Promise.all([
    prisma.card.findMany({
      where: {
        region: "US",
        marketPrice: { not: null },
        OR: [
          { code: { equals: code, mode: "insensitive" } },
          { AND: words.map((w) => ({ name: { contains: w, mode: "insensitive" as const } })) },
          { alias: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { marketPrice: "desc" },
      take: 8,
      select: { name: true, code: true, rarity: true, alternateArt: true, marketPrice: true, isFirstEdition: true },
    }),
    getUsdMxnRate()
      .then((r) => r.rate)
      .catch(() => null),
  ]);
  if (!cards.length) return `No encontré precio para "${q}" (solo tengo precios de cartas en inglés de TCGplayer).`;
  const money = (usd: number) => `US$${usd.toFixed(2)}${rate ? ` (~$${Math.round(usd * rate).toLocaleString("es-MX")} MXN)` : ""}`;
  return [
    `# Precios de mercado (TCGplayer, inglés) para "${q}"`,
    ...cards.map(
      (c) =>
        `- ${c.name} ${c.code}${c.rarity ? ` ${c.rarity}` : ""}${c.alternateArt ? ` · ${c.alternateArt}` : ""}: ${money(Number(c.marketPrice))}`
    ),
  ].join("\n");
}

// ─── comunidad ────────────────────────────────────────────────────────────

const COMMUNITY_PAGE = { lista: 200, perfiles: 40 } as const;

/** Fecha "YYYY-MM-DD", ISO o "hace N días" → Date (o null). */
function parseSince(value: string | undefined) {
  if (!value) return null;
  const days = value.match(/(\d+)\s*d/i);
  if (days) return new Date(Date.now() - Number(days[1]) * 86_400_000);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * La comunidad completa, paginada. Solo quien NO pidió !olvidame; nunca
 * contacto ni pagos. Muse la usa para tener a todos en su memoria: le pedimos
 * que borre a quien ya no aparezca (así !olvidame también llega a su copia).
 */
export async function communityList(args: { detalle?: string; orden?: string; cambios_desde?: string; pagina?: number }): Promise<string> {
  const detail: keyof typeof COMMUNITY_PAGE = args.detalle === "lista" ? "lista" : "perfiles";
  const pageSize = COMMUNITY_PAGE[detail];
  const page = Math.max(1, Math.floor(Number(args.pagina) || 1));
  const since = parseSince(args.cambios_desde);
  const orderBy: Prisma.LiveViewerOrderByWithRelationInput[] =
    args.orden === "recientes"
      ? [{ lastSeenAt: "desc" }]
      : args.orden === "nuevos"
        ? [{ firstSeenAt: "desc" }]
        : args.orden === "alfabetico"
          ? [{ username: "asc" }]
          : [{ messageCount: "desc" }];
  const where: Prisma.LiveViewerWhereInput = {
    platform: P,
    optOut: false,
    ...(since ? { OR: [{ profiledAt: { gte: since } }, { lastSeenAt: { gte: since } }, { updatedAt: { gte: since } }] } : {}),
  };

  const [total, all, rows, isVip] = await Promise.all([
    prisma.liveViewer.count({ where }),
    prisma.liveViewer.count({ where: { platform: P, optOut: false } }),
    prisma.liveViewer.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
    getVipMatcher(),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const now = new Date();

  const head = [
    `# Comunidad de Ohara: ${all} personas${since ? ` · ${total} con cambios desde ${dayLabel(since)}` : ""} · página ${page} de ${pages} (${detail})`,
    "Solo gente que no pidió !olvidame. Si tienes guardado a alguien que ya NO aparece en la lista completa, bórralo de tu memoria: pidió que lo olvidaran.",
  ];

  const lines = rows.map((v) => {
    const profile = normalizeViewerProfile(v.profile);
    const vip = isVip({ userId: v.userId, username: v.username });
    const stats = `${v.livesCount} lives, ${v.messageCount} msgs, desde ${dayLabel(v.firstSeenAt)}, visto ${ago(v.lastSeenAt, now)}`;
    if (detail === "lista") return `- ${at(v.username)}${vip ? " 👑VIP" : ""} (${stats})`;
    const bits = [
      `${at(v.username)}${vip ? " 👑VIP" : ""} (${stats})`,
      profile?.summary ?? "Sin perfil todavía",
      profile?.vibe ? `Cómo escribe: ${profile.vibe}` : null,
      profile?.likes.length ? `Le gusta: ${profile.likes.join(", ")}` : null,
      profile?.collects.length ? `Colecciona: ${profile.collects.join(", ")}` : null,
      profile?.catchphrases.length ? `Frases: ${profile.catchphrases.map((c) => `"${c}"`).join(", ")}` : null,
      profile?.jokeMaterial.length ? `Carrilla: ${profile.jokeMaterial.join("; ")}` : null,
      profile?.friends.length ? `Se lleva con: ${profile.friends.map(at).join(", ")}` : null,
      profile?.avoid.length ? `NO tocar: ${profile.avoid.join(", ")}` : null,
      v.ownerNotes ? `Nota de Ohara: ${v.ownerNotes}` : null,
    ].filter(Boolean);
    return `- ${bits.join(" — ")}`;
  });

  const tail = page < pages ? [`(Hay más: pide pagina=${page + 1}.)`] : ["(Fin de la lista.)"];
  return [...head, "", ...(lines.length ? lines : ["(Nadie con ese filtro.)"]), "", ...tail].join("\n");
}

// ─── que_dije (voz de Ohara) ──────────────────────────────────────────────

/**
 * Lo que Ohara dijo en voz (transcrito en /studio/ajustes/voz). Con texto busca
 * esas palabras; sin texto, lo último. Cada frase encontrada trae las
 * reacciones del chat del minuto siguiente.
 */
export async function whatISaid(args: { texto?: string; todo?: boolean; limite?: number }): Promise<string> {
  const limit = Math.min(Math.max(Number(args.limite) || 15, 1), 40);
  const live = await currentLive(P);
  const where: Prisma.LiveStreamEventWhereInput = { platform: P, kind: "speech" };
  if (!args.todo && live) where.liveId = live.liveId;
  const words = (args.texto ?? "").trim().split(/\s+/).filter((w) => w.length >= 2).slice(0, 4);
  if (words.length) where.AND = words.map((w) => ({ text: { contains: w, mode: "insensitive" as const } }));

  const rows = await prisma.liveStreamEvent.findMany({ where, orderBy: { createdAt: "desc" }, take: limit, select: EVENT_SELECT });
  const scope = args.todo || !live ? "todos los lives" : "este live";
  if (!rows.length) {
    const any = await prisma.liveStreamEvent.count({ where: { platform: P, kind: "speech" } });
    return any
      ? `No encontré nada${words.length ? ` con "${words.join(" ")}"` : ""} en lo que dijo Ohara (${scope}).`
      : "Todavía no hay voz transcrita: Ohara tiene que abrir /studio/ajustes/voz durante el live.";
  }

  const now = new Date();
  const out = [
    `# Lo que dijo Ohara en voz · ${scope}${words.length ? ` · "${words.join(" ")}"` : ""} (transcripción automática, puede traer errores)`,
    `(Las líneas 🤖 son respuestas tuyas, de ${ASSISTANT_NAME}, que Ohara leyó en voz.)`,
  ];
  const said = rows.reverse();
  // Con búsqueda: las reacciones del chat del minuto siguiente a cada frase.
  const withReplies = words.length > 0 && said.length <= 10;
  const optOut = withReplies ? await optOutKeys(P) : new Set<string>();
  for (const row of said) {
    const reading = row.username === ASSISTANT_VOICE_USERNAME ? "🤖 " : "";
    out.push(`- [${dayLabel(row.createdAt)} ${clock(row.createdAt)}, ${ago(row.createdAt, now)}] ${reading}"${(row.text ?? "").replace(/\s+/g, " ").slice(0, 400)}"`);
    if (!withReplies) continue;
    const replies = await prisma.liveStreamEvent.findMany({
      where: chatBetweenWhere(row.liveId, row.createdAt, new Date(row.createdAt.getTime() + 60_000)),
      orderBy: { createdAt: "asc" },
      take: 12,
      select: EVENT_SELECT,
    });
    const lines = toLines(replies, optOut).slice(0, 5);
    if (lines.length) out.push(`  El chat: ${lines.map((l) => `${shortWho(l)}: ${l.text.replace(/\s+/g, " ").slice(0, 120)}`).join(" | ")}`);
  }
  return out.join("\n");
}
