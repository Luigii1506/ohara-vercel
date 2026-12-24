"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { History, Loader2, RefreshCw } from "lucide-react";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardBody,
  StudioCardHeader,
  StudioField,
  StudioInput,
  StudioPage,
  StudioSegmented,
  studioButtonClass,
} from "@/components/studio/ui";
import { PlatformIcon } from "@/components/live-stream/PlatformIcon";

/**
 * Studio → Ajustes → TikTok (dueño 2026-12-24): el worker de Cloudflare se conecta SOLO a tu live de TikTok cuando
 * entras en vivo y guarda comentarios, regalos, follows, entradas y avisos de la tienda (platform "tiktok"). Se guarda
 * al cambiar (sin botón «Guardar»). Los lives se ven en Historial de lives con el ícono de TikTok.
 */

type Status = {
  ok: boolean;
  connected: boolean;
  username: string | null;
  watch?: boolean;
  roomId?: string | null;
  connectedSince?: number | null;
  lastMessageAt?: number | null;
  lastCheckAt?: number | null;
  checkMode?: "api" | "socket" | null;
  error?: string;
};

const ago = (ms: number | null | undefined) => {
  if (!ms) return null;
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return `hace ${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`;
};

export default function TikTokConnectionClient() {
  const [status, setStatus] = useState<Status | null>(null);
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/tiktok", { cache: "no-store" });
      const json = (await res.json()) as { status: Status };
      setStatus(json.status);
      setUsername((prev) => prev || json.status.username || "");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, [load]);

  const save = async (enabled: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/tiktok", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "watch", username, enabled }),
      });
      const json = (await res.json()) as { status?: Status; error?: string };
      if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
      if (json.status) setStatus(json.status);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const oldWorker = Boolean(status?.ok && status.watch === undefined);
  const watching = Boolean(status?.watch);
  const state = !status
    ? null
    : status.connected
      ? { tone: "danger" as const, label: `En vivo · guardando @${status.username}` }
      : watching
        ? { tone: "info" as const, label: "Esperando a que entres en vivo" }
        : { tone: "neutral" as const, label: "Apagado" };

  return (
    <StudioPage size="narrow">
      <StudioCard>
        <StudioCardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <PlatformIcon platform="tiktok" className="h-4 w-4" /> Conexión con TikTok LIVE
            </span>
          }
          description="Se conecta sola al entrar en vivo y guarda todo el chat."
          actions={
            state ? (
              <StudioBadge tone={state.tone} dot>
                {state.label}
              </StudioBadge>
            ) : (
              <Loader2 className="h-4 w-4 animate-spin text-st-subtle" />
            )
          }
        />
        <StudioCardBody className="flex flex-col gap-4">
          {oldWorker ? (
            <StudioBanner tone="warning">
              El worker de Cloudflare es la versión vieja: no sabe conectarse solo. Despliégalo una vez (carpeta{" "}
              <code>cloudflare-live</code> → <code>npm run deploy</code>).
            </StudioBanner>
          ) : null}
          {status && !status.ok && status.error ? <StudioBanner tone="danger">No se pudo hablar con el worker: {status.error}</StudioBanner> : null}
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <StudioField label="Tu @ de TikTok" hint="La cuenta con la que transmites.">
              <StudioInput
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
                onBlur={() => {
                  if (watching && username && username !== status?.username) save(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && watching) save(true);
                }}
                placeholder="@tu_cuenta"
                autoCapitalize="none"
                spellCheck={false}
              />
            </StudioField>
            <StudioSegmented
              value={watching ? "on" : "off"}
              onChange={(value) => save(value === "on")}
              options={[
                { value: "off", label: "Apagado", disabled: busy },
                { value: "on", label: "Conectar sola", disabled: busy || !username.replace(/^@/, "") },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-st-subtle">
            {status?.connected && status.lastMessageAt ? <span>Último mensaje {ago(status.lastMessageAt)}</span> : null}
            {watching && !status?.connected && status?.lastCheckAt ? (
              <span>
                Revisó {ago(status.lastCheckAt)}
                {status.checkMode === "socket" ? " · revisa cada 20 min (plan gratis de Eulerstream). Al empezar tu live, toca «Revisar ahora»" : " · revisa cada 2 min"}
              </span>
            ) : null}
            {status?.roomId ? <span>Live {status.roomId}</span> : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StudioButton variant="secondary" size="sm" disabled={busy || !watching} onClick={() => save(true)}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Revisar ahora
            </StudioButton>
            <Link href="/studio/historial" className={studioButtonClass("ghost", "sm")}>
              <History className="h-3.5 w-3.5" /> Ver lives guardados
            </Link>
          </div>
        </StudioCardBody>
      </StudioCard>
    </StudioPage>
  );
}
