"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Bot, Check, Copy, ExternalLink, Keyboard, Mic, MonitorPlay, Puzzle, ScanLine, Sparkles, Truck } from "lucide-react";
import { STUDIO_VOICE_PATH } from "@/lib/studio/nav";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardBody,
  StudioCardHeader,
  StudioPage,
} from "@/components/studio/ui";

/**
 * Ohara Studio → Ajustes: lo que se configura una vez (OBS, extensión, voz,
 * teclado). Las llaves nunca se muestran: solo si están puestas.
 */

function StatusFlag({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <StudioBadge tone={ok ? "success" : "warning"} dot className="w-fit">
      {children}
    </StudioBadge>
  );
}

export default function StudioSettingsClient({
  overlayToken,
  sandbox,
  extLatest,
  deviceKey,
  ingestKey,
}: {
  overlayToken: string | null;
  sandbox: boolean;
  extLatest: string;
  deviceKey: boolean;
  ingestKey: boolean;
}) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const overlayUrl = overlayToken && origin ? `${origin}/overlay/${overlayToken}` : null;

  const copy = async () => {
    if (!overlayUrl) return;
    await navigator.clipboard.writeText(overlayUrl).catch(() => null);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <StudioPage size="default">
      {sandbox ? (
        <StudioBanner tone="warning">
          <b>Sandbox local prendido (LIVE_SANDBOX=1):</b> el overlay y la fila son de prueba, el stream real no se toca.
        </StudioBanner>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Overlay OBS */}
        <StudioCard className="lg:col-span-2">
          <StudioCardHeader
            icon={MonitorPlay}
            title="Overlay en OBS"
            description="Agrega una Fuente de navegador de 1080×1920 con este link secreto."
            actions={
              overlayUrl ? (
                <a
                  href={overlayUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Ver overlay
                </a>
              ) : null
            }
          />
          <StudioCardBody className="flex flex-col gap-3">
            {overlayUrl ? (
              <div className="flex min-w-0 items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
                  {overlayUrl}
                </code>
                <StudioButton variant="primary" size="md" onClick={copy}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copiado" : "Copiar URL"}
                </StudioButton>
              </div>
            ) : (
              <StatusFlag ok={false}>Falta LIVE_OVERLAY_TOKEN en las variables del servidor</StatusFlag>
            )}
          </StudioCardBody>
        </StudioCard>

        {/* Extensión Chrome */}
        <StudioCard>
          <StudioCardHeader
            icon={Puzzle}
            title="Extensión de Chrome (Palmstreet)"
            description={`Versión más reciente: ${extLatest}`}
          />
          <StudioCardBody className="flex flex-col gap-3">
            <p className="text-xs leading-relaxed text-zinc-600">
              Lee el chat, las compras, el stock y las direcciones de Palmstreet. Déjala abierta con la pestaña del live o Seller Hub; el encabezado avisa si se desconecta o necesita actualización.
            </p>
            <StatusFlag ok={ingestKey}>
              {ingestKey ? "Llave de la extensión configurada" : "Falta LIVE_STREAM_INGEST_KEY (o LIVE_DEVICE_KEY)"}
            </StatusFlag>
          </StudioCardBody>
        </StudioCard>

        {/* Voz del live */}
        <StudioCard>
          <StudioCardHeader
            icon={Mic}
            title="Voz del live"
            description="Transcripción continua para Ohara chan (Muse)"
          />
          <StudioCardBody className="flex flex-col gap-3">
            <p className="text-xs leading-relaxed text-zinc-600">
              Puedes prender y apagar el micrófono en 1 clic desde el botón <b>Voz</b> arriba a la derecha. Aquí ajustas el motor (Gemini / Whisper), micrófono, sensibilidad y retraso.
            </p>
            <Link
              href={STUDIO_VOICE_PATH}
              className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
            >
              <Mic className="h-3.5 w-3.5" /> Configurar voz del live
            </Link>
          </StudioCardBody>
        </StudioCard>

        {/* Teclado Logitech */}
        <StudioCard>
          <StudioCardHeader
            icon={Keyboard}
            title="Teclado Logitech (MX Creative Keypad)"
            description="Atajos físicos para fila, break y duelo"
          />
          <StudioCardBody className="flex flex-col gap-3">
            <p className="text-xs leading-relaxed text-zinc-600">
              Manda acciones directas a <code className="rounded bg-zinc-100 px-1 py-0.5 text-[11px]">/api/live/device</code>. Guía en{" "}
              <code className="rounded bg-zinc-100 px-1 py-0.5 text-[11px]">integrations/logitech/README.md</code>.
            </p>
            <StatusFlag ok={deviceKey}>
              {deviceKey ? "Llave del teclado configurada" : "Falta LIVE_DEVICE_KEY"}
            </StatusFlag>
          </StudioCardBody>
        </StudioCard>

        {/* Más ajustes y herramientas */}
        <StudioCard>
          <StudioCardHeader
            icon={Sparkles}
            title="Más ajustes y herramientas"
            description="Accesos directos a configuraciones por sección"
          />
          <StudioCardBody className="p-0">
            <ul className="divide-y divide-zinc-100 text-xs">
              <li>
                <Link href="/studio/mystery" className="flex items-center justify-between gap-2 px-4 py-3 transition-colors hover:bg-zinc-50">
                  <span className="flex items-center gap-2 font-medium text-zinc-900">
                    <Sparkles className="h-3.5 w-3.5 text-zinc-400" /> Mystery 24/7
                  </span>
                  <span className="text-zinc-500">Videos de Ohara chan, carrusel, «quedan N»</span>
                </Link>
              </li>
              <li>
                <Link href="/studio/pedidos/envios" className="flex items-center justify-between gap-2 px-4 py-3 transition-colors hover:bg-zinc-50">
                  <span className="flex items-center gap-2 font-medium text-zinc-900">
                    <Truck className="h-3.5 w-3.5 text-zinc-400" /> Envíos (J&T)
                  </span>
                  <span className="text-zinc-500">Tamaños de paquete y valores por defecto</span>
                </Link>
              </li>
              <li>
                <Link href="/studio/muse?tab=muse" className="flex items-center justify-between gap-2 px-4 py-3 transition-colors hover:bg-zinc-50">
                  <span className="flex items-center gap-2 font-medium text-zinc-900">
                    <Bot className="h-3.5 w-3.5 text-zinc-400" /> Muse
                  </span>
                  <span className="text-zinc-500">Llave del conector y estilo de tu stream</span>
                </Link>
              </li>
              <li>
                <Link href="/studio/en-vivo/escaner" className="flex items-center justify-between gap-2 px-4 py-3 transition-colors hover:bg-zinc-50">
                  <span className="flex items-center gap-2 font-medium text-zinc-900">
                    <ScanLine className="h-3.5 w-3.5 text-zinc-400" /> Escáner de cartas
                  </span>
                  <span className="text-zinc-500">Herramienta experimental con cámara</span>
                </Link>
              </li>
            </ul>
          </StudioCardBody>
        </StudioCard>
      </div>
    </StudioPage>
  );
}
