"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink, Keyboard, MonitorPlay, Puzzle, RefreshCw } from "lucide-react";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardBody,
  StudioCardHeader,
  StudioIconButton,
  StudioPage,
  studioButtonClass,
} from "@/components/studio/ui";

/**
 * Ohara Studio → Ajustes: diagnóstico real de OBS y extensión + resumen compacto
 * de integraciones del servidor. Las llaves nunca se muestran: solo su estado.
 */

type LiveStatus = {
  now: string;
  live: { liveId: string; online: boolean; lastSeenAt: string } | null;
  extension: { version: string | null; latest: string; outdated: boolean; olderAlso: string | null; seenAt: string | null };
  obs: { seenAt: string | null };
};

const EXT_OK_MS = 3 * 60_000;
const OBS_OK_MS = 2 * 60_000;

function agoText(iso: string | null, now: number) {
  if (!iso) return "nunca";
  const sec = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (sec < 60) return "ahora";
  const min = Math.round(sec / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

function StatusRow({ label, hint, ok, statusText }: { label: string; hint: string; ok: boolean; statusText: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-col">
        <span className="text-xs font-medium text-zinc-900">{label}</span>
        <span className="truncate text-[11px] text-zinc-500">{hint}</span>
      </div>
      <StudioBadge tone={ok ? "success" : "warning"} dot>
        {statusText}
      </StudioBadge>
    </li>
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
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [loading, setLoading] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/studio/status", { cache: "no-store" });
      if (res.ok) setStatus((await res.json()) as LiveStatus);
    } catch {
      /* sin red */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOrigin(window.location.origin);
    loadStatus();
  }, [loadStatus]);

  const overlayUrl = overlayToken && origin ? `${origin}/overlay/${overlayToken}` : null;
  const now = status ? Date.parse(status.now) : Date.now();
  const obsAge = status?.obs.seenAt ? now - Date.parse(status.obs.seenAt) : Infinity;
  const obsOk = obsAge < OBS_OK_MS;
  const ext = status?.extension;
  const extAge = ext?.seenAt ? now - Date.parse(ext.seenAt) : Infinity;
  const extConnected = extAge < EXT_OK_MS;

  const copy = async () => {
    if (!overlayUrl) return;
    await navigator.clipboard.writeText(overlayUrl).catch(() => null);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <StudioPage size="narrow">
      {sandbox ? (
        <StudioBanner tone="warning">
          <b>Sandbox local prendido (LIVE_SANDBOX=1):</b> el overlay y la fila son de prueba, el stream real no se toca.
        </StudioBanner>
      ) : null}

      {/* Overlay OBS */}
      <StudioCard>
        <StudioCardHeader
          icon={MonitorPlay}
          title="Overlay en OBS"
          description="Fuente de navegador de 1080×1920 con este link secreto."
          actions={
            <div className="flex items-center gap-1.5">
              {status ? (
                <StudioBadge tone={obsOk ? "success" : "neutral"} dot>
                  {obsOk ? `OBS activo · ${agoText(status.obs.seenAt, now)}` : `Sin señal (${agoText(status.obs.seenAt, now)})`}
                </StudioBadge>
              ) : null}
              {overlayUrl ? (
                <a href={overlayUrl} target="_blank" rel="noreferrer" className={studioButtonClass("secondary", "sm")}>
                  <ExternalLink className="h-3.5 w-3.5" /> Abrir
                </a>
              ) : null}
              <StudioIconButton size="sm" variant="ghost" onClick={loadStatus} aria-label="Actualizar estado" title="Actualizar estado">
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </StudioIconButton>
            </div>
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
            <StudioBanner tone="warning">Falta LIVE_OVERLAY_TOKEN en las variables del servidor.</StudioBanner>
          )}
        </StudioCardBody>
      </StudioCard>

      {/* Extensión Chrome */}
      <StudioCard>
        <StudioCardHeader
          icon={Puzzle}
          title="Extensión de Chrome (Palmstreet)"
          description={`Última versión disponible: v${extLatest}`}
          actions={
            status ? (
              <StudioBadge tone={!extConnected ? "neutral" : ext?.outdated || ext?.olderAlso ? "warning" : "success"} dot>
                {!extConnected
                  ? `Sin señal (${agoText(ext?.seenAt ?? null, now)})`
                  : ext?.outdated
                    ? `v${ext.version} · actualizar`
                    : `v${ext?.version ?? "?"} · activa`}
              </StudioBadge>
            ) : null
          }
        />
        <StudioCardBody className="flex flex-col gap-3">
          <p className="text-xs leading-relaxed text-zinc-600">
            Lee el chat, las compras, el stock y las direcciones de Palmstreet mientras mantengas abierta la pestaña del live o Seller Hub.
          </p>
          {extConnected && ext?.outdated ? (
            <StudioBanner tone="warning">
              Tienes instalada la <b>v{ext.version}</b>; actualiza a <b>v{extLatest}</b> para llenar J&amp;T y abrir chats automático.
            </StudioBanner>
          ) : null}
          {extConnected && ext?.olderAlso ? (
            <StudioBanner tone="warning">
              Otra pestaña o computadora sigue mandando eventos con la versión <b>v{ext.olderAlso}</b>. Actualízala o ciérrala para evitar datos duplicados.
            </StudioBanner>
          ) : null}
        </StudioCardBody>
      </StudioCard>

      {/* Integraciones y llaves */}
      <StudioCard>
        <StudioCardHeader
          icon={Keyboard}
          title="Integraciones y llaves del servidor"
          description="Resumen de configuración (las llaves viven en variables de entorno)."
        />
        <StudioCardBody className="p-0">
          <ul className="divide-y divide-zinc-100">
            <StatusRow
              label="Teclado Logitech (MX Creative Keypad)"
              hint="Atajos físicos para fila, break y duelo (/api/live/device)"
              ok={deviceKey}
              statusText={deviceKey ? "Configurado" : "Falta LIVE_DEVICE_KEY"}
            />
            <StatusRow
              label="Ingesta de extensión Palmstreet"
              hint="Autenticación de /api/live/stream/ingest"
              ok={ingestKey}
              statusText={ingestKey ? "Configurada" : "Falta LIVE_STREAM_INGEST_KEY"}
            />
            <StatusRow
              label="Token del overlay"
              hint="Ruta privada /overlay/[token]"
              ok={Boolean(overlayToken)}
              statusText={overlayToken ? "Configurado" : "Falta LIVE_OVERLAY_TOKEN"}
            />
          </ul>
        </StudioCardBody>
      </StudioCard>
    </StudioPage>
  );
}
