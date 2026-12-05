import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Auth de la extensión de Chrome: `Authorization: Bearer <llave>`.
 * Usa LIVE_STREAM_INGEST_KEY; si no existe, acepta LIVE_DEVICE_KEY (la misma
 * llave de los dispositivos del live) para no obligar a configurar otra.
 */

const sha256 = (value: string) => createHash("sha256").update(value).digest();

export function liveStreamIngestKeys(): string[] {
  return [process.env.LIVE_STREAM_INGEST_KEY, process.env.LIVE_DEVICE_KEY]
    .map((key) => key?.trim())
    .filter((key): key is string => Boolean(key));
}

/** null = autorizado; si no, la respuesta de error. */
export function authorizeLiveStreamIngest(request: NextRequest): NextResponse | null {
  const keys = liveStreamIngestKeys();
  if (keys.length === 0) {
    return NextResponse.json(
      { error: "LIVE_STREAM_INGEST_KEY (o LIVE_DEVICE_KEY) no está configurada en el servidor" },
      { status: 503 }
    );
  }
  const header = request.headers.get("authorization") ?? "";
  const provided = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const ok =
    provided.length > 0 &&
    keys.some((key) => timingSafeEqual(sha256(provided), sha256(key)));
  return ok ? null : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
