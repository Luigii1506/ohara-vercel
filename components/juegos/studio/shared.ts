import { extensionCanMessage, extensionVersion, sendPalmstreetMessage } from "@/components/shipping/extensionBridge";
import type { ChestBoard, ChestPerson, OwnerChestPlay } from "@/lib/chests";
import { GAMES, formatCode, type GameKey } from "@/lib/chests/rules";
import type { GamePerson } from "@/lib/chests/people";
import type { Turn } from "@/lib/chests/tables";
import { SHOP_TZ } from "@/lib/time/shopZone";

export async function chestApi<T>(query = "", body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`/api/admin/juegos${query}`, {
    cache: "no-store",
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error || "Algo falló");
  return json as T;
}

/** Qué se dice al terminar algo; con `undo` (fichas que se quitaron) sale «Deshacer». */
export type Done = string | { text: string; undo: number[] } | null;

export const errorText = (e: unknown) => (e instanceof Error ? e.message : "Algo falló");
export const score = (game: GameKey, n: number) => GAMES[game].score(n).es;
export const handle = (person: ChestPerson | undefined, plays: OwnerChestPlay[]) => {
  const name = person?.palmstreet?.username ?? plays[0]?.name ?? person?.name ?? "?";
  return `@${name.replace(/^@+/, "")}`;
};

export const liveLabel = (live: ChestBoard["lives"][number]) =>
  `${new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: SHOP_TZ }).format(new Date(live.at)).replace(/\./g, "")}${live.online ? " · al aire" : ""}`;

/** «las 10:32 a.m.» o, si no fue hoy, «el 24 dic, 10:32 a.m.» (hora de la tienda). */
export function sinceLabel(iso: string) {
  const at = new Date(iso);
  const day = (d: Date) => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: SHOP_TZ }).format(d);
  const time = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: SHOP_TZ }).format(at);
  return day(at) === day(new Date()) ? `las ${time}` : `el ${day(at)}, ${time}`;
}

/** Lo que recibe la persona. El link va solo en su renglón (como los de dirección). */
export function codeMessage(play: OwnerChestPlay, name: string) {
  const link = `${window.location.origin}/juegos#${formatCode(play.code)}`;
  const game = GAMES[play.game].name.es;
  const intro =
    play.source === "tiebreak"
      ? `Quedaste en empate en «${game}». Esta es tu partida de desempate:`
      : play.source === "extra"
        ? `Te regalamos una partida de «${game}»:`
        : `Aquí está tu partida de «${game}»:`;
  return `Hola ${name} 👋\n\n${intro}\n\nLINK:\n${link}\n\nSirve una sola vez.`;
}

/** Para quien no tiene cuenta (dueño 2026-12-26: «no un link, si no el código»): lo pone en Juegos y entra directo a la sala. Sirve todo el live. */
export const callMessage = (game: GameKey, name: string, code: string) =>
  `Hola @${name} 👋\n\nTienes lugar para jugar «${GAMES[game].name.es}» en el live. No necesitas cuenta.\n\nTU CÓDIGO:\n${formatCode(code)}\n\n1. Entra a oharatcg.com y abre Juegos\n2. Escribe tu código\n\nEntras directo a la sala y ahí esperas a que Ohara empiece. Si te sales, vuelve a poner el mismo código.`;

/** Abre su chat de Palmstreet con el mensaje ya escrito (la extensión nunca lo envía) o, sin ella, lo copia. Regresa qué pasó. */
export async function messagePerson(palmstreet: { userId: string; username: string } | null | undefined, name: string, text: string) {
  if (palmstreet && extensionCanMessage(extensionVersion()) && (await sendPalmstreetMessage({ ...palmstreet, text }))) return `Se abrió el chat de @${name} con el mensaje escrito: revísalo y presiona Enter.`;
  await navigator.clipboard.writeText(text);
  return `Mensaje para @${name} copiado: pégalo en su chat.`;
}

/** Cómo está ahorita alguien del juego. */
export const stateLabel = (p: Pick<GamePerson, "now">) => (!p.now ? "" : p.now.kind === "queue" ? `#${p.now.at} en la fila` : p.now.kind === "playing" ? "Jugando" : "En la tanda");

/** Lo que se dice de alguien en la fila. */
const LEVEL = ["", "VIP", "Yonko", "Rey"];
export const turnNote = (turn: Turn) =>
  [LEVEL[turn.level], turn.fichas === 1 ? "1 ficha" : `${turn.fichas} fichas`, turn.seated ? "está jugando" : "", turn.played ? `ya jugó ${turn.played === 1 ? "1 vez" : `${turn.played} veces`}` : "", turn.hasAccount ? "" : turn.byChat ? "entró por el chat" : "sin cuenta"].filter(Boolean).join(" · ");
