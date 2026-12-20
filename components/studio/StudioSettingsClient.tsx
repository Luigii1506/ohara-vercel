"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink, Keyboard, MonitorPlay, Palette, Puzzle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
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
  useStudioTheme,
  type StudioThemeChoice,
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

const THEME_OPTIONS: { value: StudioThemeChoice; label: string; hint: string }[] = [
  { value: "marfil", label: "Marfil", hint: "Claro, para el día" },
  { value: "noche", label: "Noche", hint: "Oscuro, para el live de noche" },
  { value: "sistema", label: "Como el sistema", hint: "Sigue a tu compu o celular" },
];

/** Miniatura del modo: pinta con SUS propios tokens (data-studio-theme en el recuadro). */
function ThemeSwatch({ mode }: { mode: "marfil" | "noche" }) {
  return (
    <div data-studio="" data-studio-theme={mode} className="flex h-full w-full gap-1.5 bg-st-canvas p-2">
      <div className="flex w-5 flex-col gap-1 rounded-sm bg-st-sidebar p-1">
        <span className="h-1.5 w-full rounded-[2px] bg-st-primary" />
        <span className="h-1.5 w-full rounded-[2px] bg-st-border" />
        <span className="h-1.5 w-full rounded-[2px] bg-st-border" />
      </div>
      <div className="flex flex-1 flex-col gap-1 rounded-sm border border-st-border bg-st-surface p-1.5">
        <span className="h-1.5 w-2/3 rounded-[2px] bg-st-ink" />
        <span className="h-1 w-1/2 rounded-[2px] bg-st-faint" />
        <div className="mt-auto flex gap-1">
          <span className="h-2 w-6 rounded-[2px] bg-st-primary" />
          <span className="h-2 w-2 rounded-full bg-st-gold" />
        </div>
      </div>
    </div>
  );
}

function AppearanceCard() {
  const { choice, setChoice } = useStudioTheme();
  return (
    <StudioCard>
      <StudioCardHeader icon={Palette} title="Apariencia" description="Se guarda en este navegador. También cambia con la luna de arriba." />
      <StudioCardBody>
        <div role="radiogroup" aria-label="Modo de Studio" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {THEME_OPTIONS.map((opt) => {
            const on = choice === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setChoice(opt.value)}
                className={cn(
                  "flex flex-col overflow-hidden rounded-st-md border text-left transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-st-focus/35",
                  on ? "border-st-gold ring-1 ring-st-gold" : "border-st-border hover:border-st-subtle/40"
                )}
              >
                <div className="flex h-20 overflow-hidden border-b border-st-border-soft">
                  {opt.value === "sistema" ? (
                    <>
                      <div className="w-1/2 overflow-hidden"><ThemeSwatch mode="marfil" /></div>
                      <div className="w-1/2 overflow-hidden"><ThemeSwatch mode="noche" /></div>
                    </>
                  ) : (
                    <ThemeSwatch mode={opt.value} />
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="flex min-w-0 flex-col">
                    <span className="text-[13px] font-semibold text-st-ink">{opt.label}</span>
                    <span className="truncate text-xs text-st-subtle">{opt.hint}</span>
                  </div>
                  {on ? (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-st-gold text-st-on-gold">
                      <Check className="h-3 w-3" />
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </StudioCardBody>
    </StudioCard>
  );
}

function StatusRow({ label, hint, ok, statusText }: { label: string; hint: string; ok: boolean; statusText: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-col">
        <span className="text-xs font-medium text-st-ink">{label}</span>
        <span className="truncate text-[11px] text-st-subtle">{hint}</span>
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

      <AppearanceCard />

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
              <code className="min-w-0 flex-1 truncate rounded-lg border border-st-border bg-st-hover px-3 py-2 text-xs text-st-text">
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
          <p className="text-xs leading-relaxed text-st-subtle">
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
          <ul className="divide-y divide-st-border-soft">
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
