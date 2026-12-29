import type { ChestBoard, ChestPerson, OwnerChestPlay } from "@/lib/chests";
import { GAMES, type GameKey } from "@/lib/chests/rules";
import type { SacrificeCount } from "@/lib/chests/sacrifices";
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
export const fichasLabel = (n: number) => (n === 1 ? "1 ficha" : `${n} fichas`);
export const timesLabel = (n: number) => (n === 1 ? "1 vez" : `${n} veces`);
/** Sacrificios: «@roy ×2, @ana». */
export const whoLabel = (all: SacrificeCount[]) => all.map((p) => `@${p.name}${p.times > 1 ? `\u00a0×${p.times}` : ""}`).join(", ");
/** Rey, Yonko o VIP. */
export const LEVELS = ["", "VIP", "Yonko", "Rey"];

export const liveLabel = (live: ChestBoard["lives"][number]) =>
  `${new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: SHOP_TZ }).format(new Date(live.at)).replace(/\./g, "")}${live.online ? " · al aire" : ""}`;

const dayOf = (at: Date) => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: SHOP_TZ }).format(at);
/** «las 10:32 a.m.» o, si no fue hoy, «el 24 dic, 10:32 a.m.» (hora de la tienda). */
export function sinceLabel(iso: string) {
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: SHOP_TZ }).format(at);
  return dayOf(at) === dayOf(new Date()) ? `las ${time}` : `el ${dayOf(at)}, ${time}`;
}
/** «26 ene». */
export const dayLabel = (iso: string) => dayOf(new Date(iso));
