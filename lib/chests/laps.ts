/**
 * «Carrera de wavers»: lo que guardó la sala de cada quien (`registro` de public/juegos/wavers/wavers-reglas.js). De aquí sale la mejor vuelta de cada pista en el ranking.
 */
export type LapTrack = "playa" | "bosque" | "tormenta";
export type LapLog = { g: "wavers"; nivel: number; espejo: boolean; vueltas: number; /** La acabó la computadora. */ auto: boolean; carreras: { pista: LapTrack; /** Su mejor vuelta, en ms. */ vuelta: number | null; total: number | null; lugar: number }[] };
export const isLapLog = (value: unknown): value is LapLog => Boolean(value) && typeof value === "object" && (value as LapLog).g === "wavers" && Array.isArray((value as LapLog).carreras);
/** Menos que esto no se puede ni en Extremo. */
const LAP_MIN = 20_000;
/** Su mejor vuelta en cada pista; null = no es una carrera o la acabó la computadora. */
export function lapsOf(log: unknown): Partial<Record<LapTrack, number>> | null {
  if (!isLapLog(log) || log.auto) return null;
  return Object.fromEntries(log.carreras.filter((c) => typeof c.vuelta === "number" && c.vuelta >= LAP_MIN).map((c) => [c.pista, c.vuelta]));
}
/** «0:49.41» */
export const lapText = (ms: number) => `${Math.floor(ms / 60_000)}:${((ms % 60_000) / 1000).toFixed(2).padStart(5, "0")}`;
