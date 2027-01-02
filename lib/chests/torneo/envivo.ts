import prisma from "@/lib/prisma";
import { readPresence } from "@/lib/chests/room";
import { gameNow, matchName, membersOf, nextMatch, rollOf, tally, teamName, verdict } from "@/lib/chests/torneo/bracket";
import { readTorneo, type Torneo } from "@/lib/chests/torneo/data";
import { publicFaces } from "@/lib/chests/torneo/publico";
import type { StreamPerson, TorneoOnStream } from "@/lib/chests/torneo/vista";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/**
 * Lo de un torneo que sale solo en el stream: la lista («Escribe !torneo») y a quién le toca. Se arma al leer el overlay (lib/live-overlay/store.ts), sin escribir sus escenas:
 * varios «!torneo» a la vez no se borran entre sí.
 */

/** Cuántas caras se mandan: en la pantalla van pasando. */
const FACES = 64;
/** Si las salas no contestan rápido, el overlay no las espera. */
const PRESENCE_MS = 1200;

/** `fresh` = alguien acaba de entrar o salir: se vuelve a preguntar quién está. */
export async function torneoOnStream(fresh = false): Promise<TorneoOnStream | null> {
  const rows = await prisma.gameTournament.findMany({ where: { status: { in: ["ACTIVE", "DRAFT"] } }, orderBy: { id: "desc" }, take: 20 });
  const all = rows.map(readTorneo);
  const roll = all.find((t) => t.status === "DRAFT" && t.config.roll?.open);
  if (roll) return listOf(roll);
  for (const t of all) {
    const duel = t.status === "ACTIVE" && t.config.stream ? await duelOf(t, fresh) : null;
    if (duel) return duel;
  }
  return null;
}

async function listOf(t: Torneo): Promise<TorneoOnStream> {
  const { here, missing } = rollOf(t);
  const order = new Map(t.config.roll!.people.map((p, i) => [p.id, i]));
  // El que acaba de llegar, primero; el dueño, al final.
  const came = [...here].sort((a, b) => (order.get(b.id) ?? -1) - (order.get(a.id) ?? -1)).slice(0, FACES);
  const faces = await publicFaces([...came, ...missing].map((p) => p.id));
  // Quien pidió que lo olvidáramos cuenta, pero no sale.
  const shown = (people: Torneo["players"]) => people.flatMap((p): StreamPerson[] => (faces.get(p.id) ? [faces.get(p.id)!] : []));
  return { kind: "lista", id: t.id, name: t.name, total: t.players.length, count: here.length, people: shown(came), missing: shown(missing), open: t.config.walkIn };
}

/** La que espera a su gente o, si todavía no se llama, la que sigue. Con una jugándose, nada: ya se ve la partida. */
async function duelOf(t: Torneo, fresh: boolean): Promise<TorneoOnStream | null> {
  const called = t.matches.find((m) => m.table !== null);
  if (called && (await prisma.gameTable.count({ where: { id: called.table!, status: { not: "WAITING" } } }))) return null;
  const m = called ?? t.matches.find((x) => x.calling) ?? nextMatch(t.matches);
  if (!m) return null;
  const { team } = t.config;
  const units = m.slots.flatMap((s) => s.id ?? []);
  const who = units.flatMap((unit, side) => membersOf(t.players, unit).map((p) => ({ p, unit, side })));
  const [faces, presence] = await Promise.all([publicFaces(who.map(({ p }) => p.id)), Promise.race([readPresence(fresh), new Promise<null>((done) => setTimeout(() => done(null), PRESENCE_MS))])]);
  const sum = tally(m);
  const long = m.games.length > 1 || m.plays.length > 0;
  return {
    kind: "duelo",
    id: t.id,
    name: t.name,
    match: matchName(t.matches, m).es,
    of: m.id,
    game: gameNow(m),
    part: !long ? "" : verdict(m).tie ? "Desempate" : m.games.length > 1 ? `Partida ${m.plays.length + 1} de ${m.games.length}` : "",
    people: who.map(({ p, unit, side }, i) => ({
      ...(faces.get(p.id) ?? { name: `Jugador ${i + 1}`, avatarUrl: null }),
      here: p.host ? true : presence ? presence.here.has(p.id) : null,
      score: m.plays.length && !team ? (sum.get(unit)?.points ?? 0) : null,
      ...(team ? { side } : {}),
    })),
    ...(team ? { teams: units.map((unit) => ({ name: teamName(unit).es, score: m.plays.length ? (sum.get(unit)?.points ?? 0) : null })) } : {}),
  };
}

let told = "";
/** Avisa al overlay si cambió lo que sale. `now` = lo cambió el dueño: se avisa siempre. */
export async function tellStream(now = false) {
  try {
    const next = JSON.stringify(await torneoOnStream(true));
    if (!now && next === told) return;
    told = next;
    await pushOverlayState();
  } catch (error) {
    console.error("[torneos] stream", error);
  }
}
