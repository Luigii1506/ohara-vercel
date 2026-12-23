import { zoneOr } from "@/lib/time/shopZone";

/** Zona que mandó el navegador (`x-tz`, `lib/time/localZone.ts`); sin ella o inválida = la de la tienda. */
export const timeZoneOf = (request: Request) => zoneOr(request.headers.get("x-tz"));
