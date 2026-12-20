"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, FlaskConical, Loader2, MessageSquare, Plus, Trash2 } from "lucide-react";
import { StudioBanner, StudioButton, StudioInput } from "@/components/studio/ui";

/**
 * Fila de prueba (solo local, LIVE_SANDBOX=1): compras falsas y chat simulado
 * para ensayar la fila, el duelo y el break sin tocar el stream real.
 * Ver lib/live-stream/sandbox.ts.
 */

type SandboxOrder = { id: number; username: string; productName: string; quantity: number; status: string };

export default function SandboxPanel({
  overlayToken,
  onChanged,
}: {
  overlayToken: string | null;
  /** Recarga el estado del desk (en local no hay socket que lo avise). */
  onChanged?: () => void;
}) {
  const [orders, setOrders] = useState<SandboxOrder[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [numbers, setNumbers] = useState<{ a: string; b: string }>({ a: "30", b: "25" });
  const [chatUser, setChatUser] = useState("");
  const [chatText, setChatText] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/live-sandbox", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setOrders(data.orders ?? []);
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 4000);
    return () => window.clearInterval(t);
  }, [load]);

  const send = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch("/api/admin/live-sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "No se pudo");
      else setOrders(data.orders ?? []);
      onChanged?.();
    } finally {
      setBusy(null);
    }
  };

  const pending = orders.filter((o) => o.status === "PENDING");

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-dashed border-st-warn-line bg-st-warn-soft/50 p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-st-warn-ink">
          <FlaskConical className="h-4 w-4" />
          Sandbox local (solo pruebas)
        </h2>
        {overlayToken ? (
          <a
            href={`/overlay/${overlayToken}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-st-warn-line bg-st-surface px-2 text-xs font-medium text-st-warn-ink hover:bg-st-warn-soft"
          >
            Overlay de prueba <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </div>
      <p className="text-xs text-st-warn-ink/80">
        Compras y chat simulados para ensayar sin tocar producción.
      </p>

      {/* Compras */}
      <div className="flex flex-wrap items-center gap-1.5">
        {[1, 2, 5].map((n) => (
          <StudioButton key={n} variant="primary" size="sm" disabled={busy !== null} onClick={() => send(`add${n}`, { op: "add", count: n })}>
            {busy === `add${n}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            {n} compra{n > 1 ? "s" : ""}
          </StudioButton>
        ))}
        {[1, 3].map((n) => (
          <StudioButton
            key={`m${n}`}
            variant="secondary"
            size="sm"
            disabled={busy !== null}
            onClick={() => send(`mystery${n}`, { op: "add", mystery: true, quantity: n, ...(username.trim() ? { username } : {}) })}
            title="Compra del producto del pool de mystery activo"
          >
            {busy === `mystery${n}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Mystery{n > 1 ? ` ×${n}` : ""}
          </StudioButton>
        ))}
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (username.trim()) send("addUser", { op: "add", username }).then(() => setUsername(""));
          }}
        >
          <StudioInput value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@usuario" className="h-8 w-28 text-xs" />
          <StudioButton type="submit" variant="secondary" size="sm" disabled={busy !== null || !username.trim()}>
            Compra
          </StudioButton>
        </form>
      </div>

      {/* Chat simulado: número de los peleadores */}
      <div className="flex flex-wrap items-center gap-2">
        {(["a", "b"] as const).map((side) => (
          <form
            key={side}
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              send(`chat-${side}`, { op: "chat", side, text: numbers[side] });
            }}
          >
            <span className={`text-xs font-semibold ${side === "a" ? "text-st-live-ink" : "text-st-info-ink"}`}>
              {side === "a" ? "Rojo" : "Azul"}:
            </span>
            <StudioInput
              value={numbers[side]}
              onChange={(e) => setNumbers((n) => ({ ...n, [side]: e.target.value }))}
              className="h-8 w-16 text-xs font-semibold tabular-nums"
            />
            <StudioButton type="submit" variant="secondary" size="sm" disabled={busy !== null}>
              {busy === `chat-${side}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageSquare className="h-3.5 w-3.5" />}
              Enviar
            </StudioButton>
          </form>
        ))}
      </div>
      <form
        className="flex flex-wrap items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (chatUser.trim() && chatText.trim()) send("chat-free", { op: "chat", username: chatUser, text: chatText });
        }}
      >
        <span className="text-xs font-medium text-st-warn-ink">Chat como</span>
        <StudioInput value={chatUser} onChange={(e) => setChatUser(e.target.value)} placeholder="@usuario" className="h-8 w-28 text-xs" />
        <StudioInput value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="mensaje (ej. 30)" className="h-8 min-w-0 flex-1 text-xs" />
        <StudioButton type="submit" variant="secondary" size="sm" disabled={busy !== null}>
          Enviar
        </StudioButton>
      </form>

      {/* Órdenes */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium tabular-nums text-st-warn-ink">
          En fila: {pending.length} · total: {orders.length}
        </span>
        {pending.slice(0, 12).map((o) => (
          <span key={o.id} className="rounded-md border border-st-border bg-st-surface px-2 py-0.5 text-[11px] font-medium text-st-text">
            @{o.username}
          </span>
        ))}
        {orders.length ? (
          <StudioButton variant="danger-ghost" size="xs" disabled={busy !== null} onClick={() => send("clear", { op: "clear" })} className="ml-auto">
            <Trash2 className="h-3.5 w-3.5" /> Borrar todas
          </StudioButton>
        ) : null}
      </div>

      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
    </section>
  );
}
