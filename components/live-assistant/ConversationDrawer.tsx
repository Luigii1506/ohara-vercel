"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Mic, MessageSquare, Search, ShoppingBag, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { api, formatLongDay, formatTime, inputClass, number, Segmented, type LiveItem } from "./shared";

/**
 * Conversación de un live: lo que Ohara dijo en voz (🎙️) junto al chat y las
 * compras, en orden. "Solo mi voz" deja únicamente las frases; cada una lleva
 * a lo que pasaba en el chat en ese momento.
 */

type Item = {
  id: number;
  kind: "speech" | "chat" | "purchase";
  text: string;
  username: string | null;
  avatarUrl: string | null;
  mine: boolean;
  /** Ohara leyó en voz una respuesta de Ohara chan (la IA). */
  assistant?: boolean;
  at: string;
  spokenAt: string | null;
};
type Page = { items: Item[]; nextCursor: string | null; totals: { speech: number; chat: number; purchase: number } };
type Mode = "all" | "voice";

const STEP_MS = 15 * 60 * 1000;

export default function ConversationDrawer({ live, isOpen, onClose }: { live: LiveItem; isOpen: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>("all");
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [totals, setTotals] = useState<Page["totals"] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);

  // La búsqueda espera a que dejes de escribir.
  useEffect(() => {
    const t = window.setTimeout(() => setQ(query.trim()), 400);
    return () => window.clearTimeout(t);
  }, [query]);

  const fetchPage = useCallback(
    async (next: string | null) => {
      const request = ++requestRef.current;
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ view: "conversation", liveId: live.liveId, limit: "300" });
        if (mode === "voice") params.set("only", "voice");
        if (q) params.set("q", q);
        if (next) params.set("cursor", next);
        else if (from) params.set("from", from);
        const data = await api<Page>(params.toString());
        if (request !== requestRef.current) return;
        setItems((prev) => (next ? [...prev, ...data.items] : data.items));
        setCursor(data.nextCursor);
        setTotals(data.totals);
      } catch (e) {
        if (request === requestRef.current) setError((e as Error).message);
      } finally {
        if (request === requestRef.current) setLoading(false);
      }
    },
    [live.liveId, mode, q, from]
  );

  // Cambió el filtro: empieza de nuevo arriba.
  useEffect(() => {
    if (!isOpen) return;
    setItems([]);
    setCursor(null);
    scrollRef.current?.scrollTo({ top: 0 });
    fetchPage(null);
  }, [isOpen, fetchPage]);

  // Carga la siguiente página al llegar al final.
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !cursor) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loading) fetchPage(cursor);
      },
      { root: scrollRef.current, rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [cursor, loading, fetchPage]);

  // "Ir a": cada 15 min desde que empezó el live.
  const jumps = useMemo(() => {
    const start = new Date(live.startedAt).getTime();
    const end = new Date(live.endedAt).getTime();
    const out: string[] = [];
    for (let t = start; t <= end && out.length < 60; t += STEP_MS) out.push(new Date(t).toISOString());
    return out;
  }, [live.startedAt, live.endedAt]);

  const showChatAt = (item: Item) => {
    setMode("all");
    setQuery("");
    setQ("");
    // La frase va al final de su trozo (~20 s): se abre un poco antes de que empezara.
    setFrom(new Date(new Date(item.at).getTime() - 45_000).toISOString());
  };

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} desktopModal desktopMaxWidth="max-w-3xl" maxHeight="92vh" fullScreenMobile>
      {/* BaseDrawer arrastra con el puntero: sin esto los botones no responden. */}
      <div className="flex max-h-[calc(92dvh-2rem)] min-h-[60vh] flex-col md:max-h-[calc(88vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <header className="flex flex-col gap-3 border-b border-slate-100 px-4 pb-3 pt-1 sm:px-5">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <h2 className="text-lg font-black text-slate-900">Conversación del live</h2>
              <span className="text-xs font-semibold text-slate-500">
                {formatLongDay(live.startedAt)} · {formatTime(live.startedAt)} – {formatTime(live.endedAt)}
              </span>
            </div>
            <button type="button" onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Cerrar">
              <X className="h-5 w-5" />
            </button>
          </div>

          {totals ? (
            <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-500">
              <span className="flex items-center gap-1"><Mic className="h-3.5 w-3.5 text-violet-600" /> {number(totals.speech)} frases tuyas</span>
              <span className="flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5 text-sky-600" /> {number(totals.chat)} mensajes</span>
              <span className="flex items-center gap-1"><ShoppingBag className="h-3.5 w-3.5 text-emerald-600" /> {number(totals.purchase)} compras</span>
            </div>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Segmented<Mode>
              value={mode}
              onChange={(m) => {
                setMode(m);
                setFrom(null);
              }}
              options={[
                { value: "all", label: "Voz + chat" },
                { value: "voice", label: "🎙️ Solo mi voz" },
              ]}
            />
            <label className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar palabra o @usuario" className={`${inputClass} pl-9`} />
            </label>
            <select
              value={from ?? ""}
              onChange={(e) => setFrom(e.target.value || null)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-2 text-sm text-slate-700"
              aria-label="Ir a la hora"
            >
              <option value="">Desde el inicio</option>
              {jumps.map((iso) => (
                <option key={iso} value={iso}>
                  Desde las {formatTime(iso)}
                </option>
              ))}
            </select>
          </div>
        </header>

        <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-5">
          {error ? <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}
          {!loading && !items.length && !error ? (
            <p className="py-12 text-center text-sm text-slate-400">
              {q ? "Nada con esa búsqueda." : mode === "voice" ? "En este live no se grabó tu voz." : "Sin mensajes."}
            </p>
          ) : null}

          <ol className="flex flex-col gap-1.5">
            {items.map((item, i) => (
              <Row key={item.id} item={item} prev={items[i - 1]} voiceMode={mode === "voice"} onShowChat={() => showChatAt(item)} />
            ))}
          </ol>

          <div ref={sentinelRef} className="flex justify-center py-4">
            {loading ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : cursor ? (
              <button type="button" onClick={() => fetchPage(cursor)} className="text-sm font-bold text-sky-700 hover:underline">
                Cargar más
              </button>
            ) : items.length ? (
              <span className="text-xs text-slate-400">Fin del live</span>
            ) : null}
          </div>
        </div>
      </div>
    </BaseDrawer>
  );
}

function Row({ item, prev, voiceMode, onShowChat }: { item: Item; prev?: Item; voiceMode: boolean; onShowChat: () => void }) {
  const time = formatTime(item.at);
  // Separador cada vez que cambia el minuto… cada 5 min, para no llenar de horas.
  const block = (iso: string) => Math.floor(new Date(iso).getTime() / (5 * 60 * 1000));
  const showClock = !prev || block(prev.at) !== block(item.at);

  return (
    <>
      {showClock ? (
        <li className="sticky top-0 z-10 flex justify-center py-1">
          <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-slate-400 shadow-sm ring-1 ring-slate-100">{time}</span>
        </li>
      ) : null}

      {item.kind === "speech" ? (
        <li className="flex justify-end">
          <div
            className={`flex max-w-[88%] flex-col gap-1 rounded-2xl rounded-br-md px-3.5 py-2.5 text-white shadow-sm ${
              item.assistant ? "bg-teal-600" : "bg-violet-600"
            }`}
          >
            <span className={`flex items-center gap-1.5 text-[11px] font-bold ${item.assistant ? "text-teal-100" : "text-violet-200"}`}>
              {item.assistant ? <>🤖 Ohara chan (leído por ti) · {time}</> : <><Mic className="h-3 w-3" /> Tú en voz · {time}</>}
            </span>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{item.text}</p>
            {voiceMode ? (
              <button type="button" onClick={onShowChat} className="self-start text-xs font-bold text-violet-100 underline-offset-2 hover:underline">
                Ver qué decía el chat →
              </button>
            ) : null}
          </div>
        </li>
      ) : item.kind === "purchase" ? (
        <li className="flex justify-center">
          <span className="flex max-w-[92%] items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            <ShoppingBag className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{item.text}</span>
          </span>
        </li>
      ) : item.mine ? (
        <li className="flex justify-end">
          <div className="flex max-w-[80%] flex-col gap-0.5 rounded-2xl rounded-br-md bg-violet-50 px-3 py-2 text-sm text-violet-950 ring-1 ring-violet-100">
            <span className="text-[11px] font-bold text-violet-500">Tú en el chat · {time}</span>
            <span className="whitespace-pre-wrap">{item.text}</span>
          </div>
        </li>
      ) : (
        <li className="flex items-start gap-2">
          <Initial url={item.avatarUrl} name={item.username ?? "?"} />
          <div className="flex min-w-0 max-w-[80%] flex-col rounded-2xl rounded-tl-md bg-slate-100 px-3 py-1.5 text-sm text-slate-800">
            <span className="text-[11px] font-bold text-sky-700">@{item.username ?? "alguien"}</span>
            <span className="whitespace-pre-wrap break-words">{item.text}</span>
          </div>
        </li>
      )}
    </>
  );
}

function Initial({ url, name }: { url: string | null; name: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="mt-0.5 h-7 w-7 shrink-0 rounded-full object-cover" loading="lazy" />;
  }
  return (
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-black uppercase text-slate-600">
      {name.slice(0, 1)}
    </span>
  );
}
