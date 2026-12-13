"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, FlaskConical, Loader2, MessageSquare, Plus, Trash2 } from "lucide-react";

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
    const t = window.setInterval(load, 4000);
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
  const btn = "flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-bold transition disabled:opacity-50";

  return (
    <section className="flex flex-col gap-3 rounded-3xl border-2 border-dashed border-amber-300 bg-amber-50/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto flex items-center gap-2 text-base font-black text-amber-900">
          <FlaskConical className="h-5 w-5" />
          Fila de prueba (solo local)
        </h2>
        {overlayToken ? (
          <a
            href={`/overlay/${overlayToken}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-xs font-bold text-amber-900 shadow-sm"
          >
            Overlay de prueba <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </div>
      <p className="text-xs text-amber-800">
        Compras y chat falsos en un live y overlay de prueba. El stream real (fila, overlay, teclado de producción) no cambia.
      </p>

      {/* Compras */}
      <div className="flex flex-wrap items-center gap-2">
        {[1, 2, 5].map((n) => (
          <button key={n} type="button" disabled={busy !== null} onClick={() => send(`add${n}`, { op: "add", count: n })} className={`${btn} bg-amber-500 text-white`}>
            {busy === `add${n}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {n} compra{n > 1 ? "s" : ""}
          </button>
        ))}
        {[1, 3].map((n) => (
          <button
            key={`m${n}`}
            type="button"
            disabled={busy !== null}
            onClick={() => send(`mystery${n}`, { op: "add", mystery: true, quantity: n, ...(username.trim() ? { username } : {}) })}
            className={`${btn} bg-violet-600 text-white`}
            title="Compra del producto del pool de mystery activo (saca carta de verdad; «Borrar todas» la regresa)"
          >
            {busy === `mystery${n}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Mystery{n > 1 ? ` ×${n}` : ""}
          </button>
        ))}
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (username.trim()) send("addUser", { op: "add", username }).then(() => setUsername(""));
          }}
        >
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="@usuario"
            className="h-10 w-32 rounded-xl border border-amber-200 bg-white px-3 text-sm"
          />
          <button type="submit" disabled={busy !== null || !username.trim()} className={`${btn} bg-white text-amber-900`}>
            Compra
          </button>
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
            <span className={`text-xs font-black ${side === "a" ? "text-red-600" : "text-blue-600"}`}>
              {side === "a" ? "Rojo" : "Azul"} escribe
            </span>
            <input
              value={numbers[side]}
              onChange={(e) => setNumbers((n) => ({ ...n, [side]: e.target.value }))}
              className="h-10 w-16 rounded-xl border border-amber-200 bg-white px-2 text-sm font-bold"
            />
            <button type="submit" disabled={busy !== null} className={`${btn} bg-white text-slate-800`}>
              {busy === `chat-${side}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
              Enviar
            </button>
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
        <span className="text-xs font-bold text-amber-900">Chat como</span>
        <input value={chatUser} onChange={(e) => setChatUser(e.target.value)} placeholder="@usuario" className="h-9 w-32 rounded-xl border border-amber-200 bg-white px-2 text-sm" />
        <input value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="mensaje (ej. 30)" className="h-9 min-w-0 flex-1 rounded-xl border border-amber-200 bg-white px-2 text-sm" />
        <button type="submit" disabled={busy !== null} className={`${btn} h-9 bg-white text-slate-800`}>
          Enviar
        </button>
      </form>

      {/* Órdenes */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-bold text-amber-900">
          En fila: {pending.length} · total: {orders.length}
        </span>
        {pending.slice(0, 12).map((o) => (
          <span key={o.id} className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm">
            @{o.username}
          </span>
        ))}
        {orders.length ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => send("clear", { op: "clear" })}
            className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Borrar todas
          </button>
        ) : null}
      </div>

      {error ? <p className="text-sm font-semibold text-rose-700">{error}</p> : null}
    </section>
  );
}
