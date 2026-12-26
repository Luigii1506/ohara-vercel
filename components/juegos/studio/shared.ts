import type { ChestBoard, ChestPerson, OwnerChestPlay } from "@/lib/chests";
import { GAMES, formatCode, type GameKey } from "@/lib/chests/rules";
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

/** «¡Te toca!» para quien no ha entrado (o no tiene cuenta): con su código entra directo a su lugar. */
export const callMessage = (game: GameKey, name: string, code: string) =>
  `Hola @${name} 👋\n\n¡Ya casi te toca jugar «${GAMES[game].name.es}» en el live! Entra aquí:\n\nLINK:\n${window.location.origin}/juegos#${formatCode(code)}`;
