"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  ArrowRight,
  ArrowRightLeft,
  AtSign,
  Check,
  ChevronUp,
  Gift,
  Inbox,
  Loader2,
  LogIn,
  MessageSquare,
  Minus,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import TransferCatalog, { type CatalogTile } from "./TransferCatalog";
import {
  TRANSFER_MAX_ITEMS,
  TRANSFER_MAX_QTY,
  TRANSFER_STATUS_LABEL,
  type TransferRecipient,
  type TransferRow,
  type TransferStatus,
} from "@/lib/transfers/types";

/**
 * /intercambios (dueño 2026-12-19): darle cartas a otra persona del live. Con
 * sesión: eliges las cartas (todo el catálogo con filtros), a quién (solo
 * clientes registrados) y listo, sin que el otro confirme. El dueño lo lleva
 * en Studio. En el live también: «!cambio OP12-004 @usuario».
 */

const TZ = "America/Mexico_City";
const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso)
  );

type Picked = Map<number, { tile: CatalogTile; quantity: number }>;
type Mine = { customerId: number | null; sent: TransferRow[]; received: TransferRow[] };

const STATUS_TONE: Record<TransferStatus, string> = {
  PENDING: "bg-amber-100 text-amber-900 ring-amber-200",
  ACCEPTED: "bg-sky-100 text-sky-900 ring-sky-200",
  PACKED: "bg-emerald-100 text-emerald-900 ring-emerald-200",
  REJECTED: "bg-rose-100 text-rose-900 ring-rose-200",
  CANCELLED: "bg-zinc-100 text-zinc-600 ring-zinc-200",
};

export default function TransfersClient() {
  const { status } = useSession();
  const [tab, setTab] = useState<"give" | "mine">("give");
  const [picked, setPicked] = useState<Picked>(new Map());
  const [recipient, setRecipient] = useState<TransferRecipient | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<TransferRow | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const loadMine = useCallback(async () => {
    const res = await fetch("/api/intercambios", { cache: "no-store" });
    if (res.ok) setMine((await res.json()) as Mine);
  }, []);

  useEffect(() => {
    if (status === "authenticated") void loadMine();
  }, [status, loadMine]);

  const count = useMemo(() => Array.from(picked.values()).reduce((sum, row) => sum + row.quantity, 0), [picked]);

  const add = useCallback((tile: CatalogTile) => {
    setError(null);
    setPicked((prev) => {
      const next = new Map(prev);
      const row = next.get(tile.id);
      if (row) next.set(tile.id, { tile, quantity: Math.min(TRANSFER_MAX_QTY, row.quantity + 1) });
      else if (next.size < TRANSFER_MAX_ITEMS) next.set(tile.id, { tile, quantity: 1 });
      return next;
    });
  }, []);

  const setQty = useCallback((id: number, quantity: number) => {
    setPicked((prev) => {
      const next = new Map(prev);
      const row = next.get(id);
      if (!row) return prev;
      if (quantity <= 0) next.delete(id);
      else next.set(id, { ...row, quantity: Math.min(TRANSFER_MAX_QTY, quantity) });
      return next;
    });
  }, []);

  const submit = async () => {
    if (!recipient || !picked.size || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/intercambios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "create",
          toCustomerId: recipient.customerId,
          items: Array.from(picked.values()).map((row) => ({ cardId: row.tile.id, quantity: row.quantity })),
          note: note.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { transfer?: TransferRow; error?: string };
      if (!res.ok || !data.transfer) throw new Error(data.error || "No se pudo guardar");
      setDone(data.transfer);
      setPicked(new Map());
      setRecipient(null);
      setNote("");
      setSheetOpen(false);
      void loadMine();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setSending(false);
    }
  };

  const cancel = async (id: number) => {
    const res = await fetch("/api/intercambios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "cancel", id }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) window.alert(data.error || "No se pudo cancelar");
    void loadMine();
  };

  const pendingMine = (mine?.sent ?? []).filter((row) => row.status === "PENDING").length;

  return (
    <div className="min-h-full w-full flex-1 self-start bg-[#f5f5f2] pb-28 text-zinc-900 lg:pb-16">
      <header className="relative overflow-hidden bg-[#0b0b0e] text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            background:
              "radial-gradient(60% 90% at 85% 0%, rgba(251,191,36,0.20), transparent 60%), radial-gradient(50% 80% at 0% 100%, rgba(56,189,248,0.14), transparent 60%)",
          }}
        />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-5 px-4 pb-6 pt-7 sm:px-6 sm:pb-8 sm:pt-10">
          <div className="flex flex-col gap-2">
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200/90 ring-1 ring-white/15">
              <Sparkles className="h-3.5 w-3.5" /> Ohara TCG
            </span>
            <h1 className="font-spaceGrotesk text-3xl font-bold tracking-tight sm:text-5xl">Intercambios</h1>
            <p className="max-w-2xl text-sm text-white/65 sm:text-base">
              ¿Le regalaste o le vendiste cartas a alguien del live? Elige las cartas y a quién se las das. Nosotros nos
              encargamos de que le lleguen.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/70">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5 ring-1 ring-white/10">
              <MessageSquare className="h-3.5 w-3.5 text-amber-200" />
              En el live escribe{" "}
              <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] text-amber-100">!cambio OP12-004 @usuario</code>
            </span>
          </div>
          {status === "authenticated" ? (
            <nav className="flex gap-1 self-start rounded-2xl bg-white/[0.07] p-1 ring-1 ring-white/10">
              {(
                [
                  { key: "give", label: "Dar cartas", icon: Gift },
                  { key: "mine", label: "Mis intercambios", icon: Inbox, badge: pendingMine || null },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                      active ? "bg-white text-zinc-950 shadow" : "text-white/75 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                    {"badge" in item && item.badge ? (
                      <span className="grid h-5 min-w-[20px] place-items-center rounded-full bg-amber-300 px-1.5 text-[11px] font-bold text-zinc-950">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          ) : null}
        </div>
      </header>

      {status === "loading" ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
        </div>
      ) : status !== "authenticated" ? (
        <LoginGate />
      ) : tab === "mine" ? (
        <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 pt-6 sm:px-6">
          <History title="Las que diste" empty="Todavía no le das cartas a nadie." rows={mine?.sent ?? null} side="sent" onCancel={cancel} />
          <History title="Las que te dieron" empty="Nadie te ha dado cartas todavía." rows={mine?.received ?? null} side="received" />
        </main>
      ) : (
        <main className="mx-auto grid max-w-7xl gap-6 px-4 pt-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:pt-6">
          {done ? <DoneBanner transfer={done} onClose={() => setDone(null)} onSeeMine={() => setTab("mine")} /> : null}
          <TransferCatalog selected={picked} onAdd={add} onSetQty={setQty} />

          {/* Escritorio: el intercambio a la derecha, siempre a la vista */}
          <aside className="hidden lg:block">
            <div className="sticky top-4">
              <TransferPanel
                picked={picked}
                count={count}
                recipient={recipient}
                setRecipient={setRecipient}
                note={note}
                setNote={setNote}
                onQty={setQty}
                onSubmit={submit}
                sending={sending}
                error={error}
              />
            </div>
          </aside>

          {/* Celular: barra abajo → hoja con el intercambio */}
          <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="flex w-full items-center gap-3 rounded-2xl bg-zinc-950 px-4 py-3 text-left text-white shadow-[0_12px_30px_-10px_rgba(0,0,0,0.6)] ring-1 ring-white/10"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-300 text-zinc-950">
                <ArrowRightLeft className="h-5 w-5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-bold">{count ? `${count} carta${count === 1 ? "" : "s"} para dar` : "Toca las cartas que vas a dar"}</span>
                <span className="truncate text-xs text-white/60">{recipient ? `A @${recipient.handle}` : "Luego eliges a quién"}</span>
              </span>
              <ChevronUp className="h-5 w-5 text-white/60" />
            </button>
          </div>
          {sheetOpen ? (
            <div className="fixed inset-0 z-[80] flex flex-col justify-end bg-black/50 backdrop-blur-[2px] lg:hidden" onClick={() => setSheetOpen(false)}>
              <div
                className="max-h-[88vh] overflow-y-auto rounded-t-[28px] bg-[#f5f5f2] px-3 pb-[max(16px,env(safe-area-inset-bottom))] pt-2"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-zinc-300" />
                <TransferPanel
                  picked={picked}
                  count={count}
                  recipient={recipient}
                  setRecipient={setRecipient}
                  note={note}
                  setNote={setNote}
                  onQty={setQty}
                  onSubmit={submit}
                  sending={sending}
                  error={error}
                  onClose={() => setSheetOpen(false)}
                />
              </div>
            </div>
          ) : null}
        </main>
      )}
    </div>
  );
}

function LoginGate() {
  return (
    <main className="mx-auto max-w-xl px-4 pt-10 sm:px-6">
      <div className="flex flex-col items-center gap-4 rounded-3xl bg-white px-6 py-10 text-center shadow-[0_8px_24px_-12px_rgba(0,0,0,0.15)] ring-1 ring-black/5">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-zinc-900 text-amber-200">
          <ArrowRightLeft className="h-7 w-7" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="font-spaceGrotesk text-xl font-bold">Inicia sesión para intercambiar</h2>
          <p className="text-sm text-zinc-500">
            Así sabemos quién da las cartas. En el live también puedes escribir <code className="font-mono text-zinc-800">!cambio</code> en
            el chat.
          </p>
        </div>
        <Link
          href="/login?callbackUrl=/intercambios"
          className="inline-flex items-center gap-2 rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-zinc-800"
        >
          <LogIn className="h-4 w-4" /> Iniciar sesión
        </Link>
      </div>
    </main>
  );
}

function DoneBanner({ transfer, onClose, onSeeMine }: { transfer: TransferRow; onClose: () => void; onSeeMine: () => void }) {
  const total = transfer.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200 lg:col-span-2">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
        <Check className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-emerald-950">
          ¡Listo! Le diste {total} carta{total === 1 ? "" : "s"} a @{transfer.to.name}
        </p>
        <p className="text-xs text-emerald-800/80">Ya nos llegó. Te avisamos aquí cuando lo empaquemos.</p>
      </div>
      <button type="button" onClick={onSeeMine} className="hidden text-xs font-bold text-emerald-900 underline-offset-2 hover:underline sm:block">
        Ver mis intercambios
      </button>
      <button type="button" onClick={onClose} className="rounded-full p-1 text-emerald-700 hover:bg-emerald-100" aria-label="Cerrar">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function TransferPanel({
  picked,
  count,
  recipient,
  setRecipient,
  note,
  setNote,
  onQty,
  onSubmit,
  sending,
  error,
  onClose,
}: {
  picked: Picked;
  count: number;
  recipient: TransferRecipient | null;
  setRecipient: (value: TransferRecipient | null) => void;
  note: string;
  setNote: (value: string) => void;
  onQty: (id: number, quantity: number) => void;
  onSubmit: () => void;
  sending: boolean;
  error: string | null;
  onClose?: () => void;
}) {
  const rows = Array.from(picked.values());
  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] ring-1 ring-black/5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-zinc-900 text-[11px] text-white">1</span>
            ¿A quién se las das?
          </h2>
          {onClose ? (
            <button type="button" onClick={onClose} className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100" aria-label="Cerrar">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <RecipientPicker value={recipient} onChange={setRecipient} />
      </section>

      <section className="rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] ring-1 ring-black/5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-zinc-900 text-[11px] text-white">2</span>
          Cartas que das
          {count ? <span className="ml-auto text-xs font-semibold text-zinc-500 tabular-nums">{count} en total</span> : null}
        </h2>
        {rows.length ? (
          <ul className="flex max-h-[42vh] flex-col gap-2 overflow-y-auto pr-1 lg:max-h-[46vh]">
            {rows.map(({ tile, quantity }) => (
              <li key={tile.id} className="flex items-center gap-3 rounded-2xl bg-zinc-50 p-2 ring-1 ring-zinc-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={tile.src} alt="" className="h-14 w-10 shrink-0 rounded-md object-cover shadow-sm" loading="lazy" />
                <div className="min-w-0 flex-1">
                  <p className="block truncate text-sm font-semibold">{tile.name}</p>
                  <p className="block truncate text-[11px] text-zinc-500">
                    {tile.code}
                    {tile.alternateArt ? ` · ${tile.alternateArt}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 rounded-full bg-white p-0.5 ring-1 ring-zinc-200">
                  <button
                    type="button"
                    onClick={() => onQty(tile.id, quantity - 1)}
                    className="grid h-7 w-7 place-items-center rounded-full text-zinc-600 hover:bg-zinc-100"
                    aria-label={quantity === 1 ? "Quitar" : "Una menos"}
                  >
                    {quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                  </button>
                  <span className="w-5 text-center text-sm font-bold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => onQty(tile.id, quantity + 1)}
                    className="grid h-7 w-7 place-items-center rounded-full text-zinc-600 hover:bg-zinc-100"
                    aria-label="Una más"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-zinc-200 px-4 py-6 text-center text-xs text-zinc-500">
            Toca las cartas del catálogo para agregarlas.
          </p>
        )}
        <label className="mt-3 block">
          <span className="text-[11px] font-semibold text-zinc-500">Nota (opcional)</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 300))}
            placeholder="Ej. regalo del live, me la compró por $100…"
            className="mt-1 h-10 w-full rounded-xl bg-zinc-50 px-3 text-sm ring-1 ring-zinc-200 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
        </label>
      </section>

      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 ring-1 ring-rose-200">{error}</p> : null}

      <button
        type="button"
        onClick={onSubmit}
        disabled={!recipient || !rows.length || sending}
        className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-zinc-950 px-5 text-base font-bold text-white shadow-lg transition hover:bg-zinc-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500 disabled:shadow-none"
      >
        {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
        {!rows.length
          ? "Elige las cartas"
          : !recipient
            ? "Elige a quién"
            : `Dar ${count} carta${count === 1 ? "" : "s"} a @${recipient.handle}`}
      </button>
      <p className="px-2 text-center text-[11px] text-zinc-500">
        No necesita confirmar: en cuanto lo mandes nos llega a nosotros y sale en el live.
      </p>
    </div>
  );
}

function RecipientPicker({ value, onChange }: { value: TransferRecipient | null; onChange: (value: TransferRecipient | null) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TransferRecipient[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const seq = useRef(0);
  const clean = query.trim().replace(/^@+/, "");

  useEffect(() => {
    if (clean.length < 2) {
      setResults(null);
      return;
    }
    const mySeq = ++seq.current;
    setLoading(true);
    const id = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/intercambios?q=${encodeURIComponent(clean)}`, { cache: "no-store" });
        const data = (await res.json().catch(() => ({}))) as { recipients?: TransferRecipient[] };
        if (mySeq === seq.current) {
          setResults(data.recipients ?? []);
          setActive(0);
        }
      } finally {
        if (mySeq === seq.current) setLoading(false);
      }
    }, 220);
    return () => window.clearTimeout(id);
  }, [clean]);

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-amber-50 p-2 pr-3 ring-1 ring-amber-200">
        <Avatar name={value.handle} url={value.avatarUrl} size={40} />
        <div className="min-w-0 flex-1">
          <p className="block truncate text-sm font-bold">@{value.handle}</p>
          <p className="block text-[11px] text-amber-800/80">Recibe tus cartas</p>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setQuery("");
          }}
          className="rounded-full px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
        >
          Cambiar
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-2xl bg-zinc-50 px-3 ring-1 ring-zinc-200 focus-within:ring-2 focus-within:ring-zinc-900">
        <AtSign className="h-4 w-4 shrink-0 text-zinc-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (!results?.length) return;
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((i) => Math.min(results.length - 1, i + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            } else if (event.key === "Enter") {
              event.preventDefault();
              onChange(results[active]);
            }
          }}
          placeholder="Escribe su usuario del live"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 bg-transparent text-[15px] placeholder:text-zinc-400 focus:outline-none"
        />
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-zinc-400" /> : null}
      </div>
      {results ? (
        <div className="mt-2 overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200">
          {results.length ? (
            <ul role="listbox">
              {results.map((row, index) => (
                <li key={row.customerId}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => onChange(row)}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-left transition ${index === active ? "bg-zinc-100" : "hover:bg-zinc-50"}`}
                  >
                    <Avatar name={row.handle} url={row.avatarUrl} size={32} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">@{row.handle}</span>
                    <ArrowRight className="h-4 w-4 text-zinc-300" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-xs text-zinc-500">
              No encontramos a <b className="text-zinc-800">@{clean}</b>. Solo puedes darle cartas a quien ya está registrado en
              Ohara (ha comprado o platicado en el live).
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 px-1 text-[11px] text-zinc-500">Mientras escribes te mostramos a la gente del live.</p>
      )}
    </div>
  );
}

function Avatar({ name, url, size }: { name: string; url: string | null; size: number }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={url}
        alt=""
        onError={() => setBroken(true)}
        className="shrink-0 rounded-full object-cover ring-2 ring-white"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-zinc-900 font-bold uppercase text-amber-200 ring-2 ring-white"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.replace(/^@/, "").slice(0, 1)}
    </span>
  );
}

function History({
  title,
  empty,
  rows,
  side,
  onCancel,
}: {
  title: string;
  empty: string;
  rows: TransferRow[] | null;
  side: "sent" | "received";
  onCancel?: (id: number) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 px-1 font-spaceGrotesk text-lg font-bold">
        {title}
        {rows?.length ? <span className="text-sm font-semibold text-zinc-400">{rows.length}</span> : null}
      </h2>
      {rows === null ? (
        <div className="h-24 animate-pulse rounded-3xl bg-zinc-200/70" />
      ) : !rows.length ? (
        <p className="rounded-3xl bg-white px-5 py-8 text-center text-sm text-zinc-500 ring-1 ring-black/5">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => {
            const other = side === "sent" ? row.to : row.from;
            const total = row.items.reduce((sum, item) => sum + item.quantity, 0);
            return (
              <li key={row.id} className="rounded-3xl bg-white p-4 ring-1 ring-black/5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={other.name} url={other.avatarUrl} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="block truncate text-sm font-bold">
                      {side === "sent" ? "A " : "De "}@{other.name}
                    </p>
                    <p className="block text-[11px] text-zinc-500">
                      {dayLabel(row.createdAt)} · {total} carta{total === 1 ? "" : "s"}
                      {row.source === "chat" ? " · desde el chat" : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${STATUS_TONE[row.status]}`}>
                    {TRANSFER_STATUS_LABEL[row.status]}
                  </span>
                  {side === "sent" && row.status === "PENDING" && onCancel ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`¿Cancelar las ${total} carta(s) para @${other.name}?`)) onCancel(row.id);
                      }}
                      className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
                    >
                      Cancelar
                    </button>
                  ) : null}
                </div>
                <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                  {row.items.map((item, index) => (
                    <div key={`${item.code}-${index}`} className="relative w-[64px] shrink-0">
                      {item.src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.src} alt={item.name} className="aspect-[63/88] w-full rounded-lg object-cover shadow-sm" loading="lazy" />
                      ) : (
                        <div className="grid aspect-[63/88] w-full place-items-center rounded-lg bg-zinc-100 text-[10px] font-bold text-zinc-500">
                          {item.code}
                        </div>
                      )}
                      {item.quantity > 1 ? (
                        <span className="absolute -right-1 -top-1 grid h-5 min-w-[20px] place-items-center rounded-full bg-zinc-950 px-1 text-[10px] font-bold text-white">
                          ×{item.quantity}
                        </span>
                      ) : null}
                      <p className="block mt-1 truncate text-center text-[10px] font-semibold text-zinc-500">{item.code}</p>
                    </div>
                  ))}
                </div>
                {row.note ? <p className="mt-2 rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-600">“{row.note}”</p> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
