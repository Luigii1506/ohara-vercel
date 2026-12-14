import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  geminiAvailable,
  LIVE_VOICE_MODEL,
  recentSpeech,
  parseTimeMap,
  saveSpeech,
  SPEECH_KIND,
  transcribeWithGemini,
  voiceTarget,
  VOICE_ENGINES,
  type VoiceEngine,
} from "@/lib/live-assistant/voice";
import { ASSISTANT_PLATFORM as P } from "@/lib/live-assistant/types";

/**
 * Voz del live (/studio/ajustes/voz). Solo ADMIN (middleware).
 *  GET                       estado: live al aire, motor Gemini, últimas frases.
 *  POST audio/wav            Gemini transcribe (encabezados x-segment-id,
 *                            x-spoken-at, x-duration-ms, x-delay-ms, x-save=1,
 *                            x-time-map = [[ms audio, ms reales]…] de las pausas recortadas).
 *  POST JSON op=save         guarda texto ya transcrito (Whisper en el navegador).
 *  POST JSON op=delete       borra una frase mal transcrita.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 3 * 1024 * 1024; // ~90 s de WAV 16 kHz mono

export async function GET() {
  const target = await voiceTarget();
  const rows = target.liveId ? await recentSpeech(target.liveId, 40) : [];
  return NextResponse.json({
    target,
    gemini: { available: geminiAvailable(), model: LIVE_VOICE_MODEL },
    recent: rows.map((r) => ({ id: r.id, text: r.text, createdAt: r.createdAt, liveId: r.liveId, payload: r.payload })),
  });
}

export async function POST(request: NextRequest) {
  const type = request.headers.get("content-type") ?? "";

  if (type.startsWith("audio/")) {
    const audio = Buffer.from(await request.arrayBuffer());
    if (!audio.length) return NextResponse.json({ error: "Audio vacío" }, { status: 400 });
    if (audio.length > MAX_AUDIO_BYTES) return NextResponse.json({ error: "Audio muy largo" }, { status: 413 });
    const started = Date.now();
    try {
      // El live decide la lista de nombres (quién está escribiendo) y dónde se guarda.
      const target = await voiceTarget();
      const result = await transcribeWithGemini(audio, target.liveId);
      const save =
        request.headers.get("x-save") === "1" && result.text
          ? await saveSpeech({
              segmentId: request.headers.get("x-segment-id") ?? `${Date.now()}`,
              text: result.text,
              pieces: result.pieces,
              timeMap: parseTimeMap(request.headers.get("x-time-map")),
              spokenAt: Number(request.headers.get("x-spoken-at")) || Date.now(),
              durationMs: Number(request.headers.get("x-duration-ms")) || 0,
              delayMs: Number(request.headers.get("x-delay-ms")) || 0,
              engine: "gemini",
            }, target)
          : { saved: false as const, reason: result.text ? "solo prueba" : "vacío" };
      return NextResponse.json({ ...result, ...save, ms: Date.now() - started });
    } catch (error) {
      console.error("[live-voice] gemini:", error);
      const status = Number((error as { status?: number }).status) || 0;
      if (status === 402)
        return NextResponse.json({ error: "Gemini se quedó sin saldo (recarga en AI Studio). Usa Whisper mientras.", code: "no_credits" }, { status: 502 });
      if (status === 429)
        return NextResponse.json({ error: "Gemini llegó a su límite por minuto. Reintenta o usa Whisper.", code: "rate_limit" }, { status: 502 });
      return NextResponse.json({ error: (error as Error).message || "Gemini falló" }, { status: 502 });
    }
  }

  const body = await request.json().catch(() => ({}));
  if (body.op === "save") {
    const engine: VoiceEngine = VOICE_ENGINES.includes(body.engine) ? body.engine : "whisper";
    const result = await saveSpeech({
      segmentId: String(body.segmentId ?? Date.now()),
      text: String(body.text ?? ""),
      spokenAt: Number(body.spokenAt) || Date.now(),
      durationMs: Number(body.durationMs) || 0,
      delayMs: Number(body.delayMs) || 0,
      engine,
    });
    return NextResponse.json(result);
  }
  if (body.op === "delete") {
    await prisma.liveStreamEvent.deleteMany({ where: { id: Number(body.id), platform: P, kind: SPEECH_KIND } });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Operación desconocida" }, { status: 400 });
}
