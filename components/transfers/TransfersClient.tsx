"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { ArrowRight, ArrowRightLeft, ChevronUp, Loader2, Minus, Plus, Send, Trash2, X } from "lucide-react";
import {
  HelpButton,
  HelpSheet,
  INK,
  LIME,
  LoginGate,
  MINT,
  NeedsLogin,
  PANEL,
  RED,
  SKY,
  ShopEmpty,
  ShopHero,
  ShopSectionTitle,
  ShopShell,
  ShopSkeleton,
  ShopTabs,
  StickerPanel,
  YELLOW,
  btnDark,
  btnLime,
  display,
  fieldCls,
  sticker,
} from "@/components/shop/kit";
import { HELP } from "@/components/tienda/help";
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
 * Estilo de la tienda (components/shop/kit.tsx).
 */

const TZ = "America/Mexico_City";
const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso)
  );

type Picked = Map<number, { tile: CatalogTile; quantity: number }>;
type Mine = { customerId: number | null; sent: TransferRow[]; received: TransferRow[] };

const STATUS_TONE: Record<TransferStatus, { bg: string; fg: string }> = {
  PENDING: { bg: YELLOW, fg: INK },
  ACCEPTED: { bg: SKY, fg: INK },
  PACKED: { bg: MINT, fg: INK },
  REJECTED: { bg: RED, fg: "#fff" },
  CANCELLED: { bg: "#3a3a3a", fg: "#d4d4d4" },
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
  const [help, setHelp] = useState(false);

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
    <ShopShell className="pb-28 lg:pb-16">
      <ShopHero
        tag="OHARA TCG · INTERCAMBIOS"
        title="DA CARTAS"
        accent="A QUIEN QUIERAS"
        compact
        aside={status === "authenticated" ? null : <NeedsLogin loggedIn={false} />}
        help={<HelpButton onClick={() => setHelp(true)} label="¿Cómo funcionan los intercambios?" />}
        subtitle={
          <p>
            ¿Le regalaste o le vendiste cartas a alguien del live? Elige las cartas y a quién se las das. Nosotros nos encargamos de
            que le lleguen.
          </p>
        }
      >
        <div className="flex flex-col gap-4">
          <span className="inline-flex w-fit flex-wrap items-center gap-2 rounded-2xl border border-oh-border bg-oh-surface px-3 py-2 text-sm font-bold text-oh-ink">
            💬 En el live escribe
            <code className="rounded-lg px-2 py-0.5 font-mono text-[13px] font-bold" style={{ background: LIME, color: INK }}>
              !cambio OP12-004 @usuario
            </code>
          </span>
          {status === "authenticated" ? (
            <ShopTabs
              value={tab}
              onChange={setTab}
              items={[
                { value: "give", label: "🎁 Dar cartas" },
                { value: "mine", label: "📥 Mis intercambios", badge: pendingMine || null },
              ]}
            />
          ) : null}
        </div>
      </ShopHero>

      {status === "loading" ? (
        <div className="mx-auto grid max-w-5xl grid-cols-3 gap-3 px-4 pt-8 sm:grid-cols-5 sm:px-8">
          {Array.from({ length: 10 }).map((_, i) => (
            <ShopSkeleton key={i} className="aspect-[63/88]" />
          ))}
        </div>
      ) : status !== "authenticated" ? (
        <main className="px-4 pt-10 sm:px-8">
          <LoginGate
            callbackUrl="/intercambios"
            title="Inicia sesión para intercambiar"
            text={
              <>
                Así sabemos quién da las cartas. En el live también puedes escribir{" "}
                <code className="rounded bg-oh-muted px-1 font-oh-mono font-bold text-oh-ink">!cambio</code> en el chat.
              </>
            }
          />
        </main>
      ) : tab === "mine" ? (
        <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 pt-8 sm:px-8">
          <History title="Las que diste" emoji="🎁" empty="Todavía no le das cartas a nadie." rows={mine?.sent ?? null} side="sent" onCancel={cancel} />
          <History title="Las que te dieron" emoji="📥" empty="Nadie te ha dado cartas todavía." rows={mine?.received ?? null} side="received" />
        </main>
      ) : (
        <main className="mx-auto grid max-w-7xl gap-6 px-4 pt-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:pt-8">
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
              className="shop-press flex w-full items-center gap-3 rounded-2xl border border-oh-border bg-oh-surface px-3 py-2.5 text-left text-oh-ink"
              style={{ boxShadow: `0 0 0 3px ${INK}, 5px 5px 0 3px ${LIME}` }}
            >
              <span
                key={count}
                className={`${display.className} shop-pop grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xl`}
                style={{ background: count ? LIME : INK, color: count ? INK : LIME }}
              >
                {count || <ArrowRightLeft className="h-5 w-5" />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-black">{count ? `${count} carta${count === 1 ? "" : "s"} para dar` : "Toca las cartas que vas a dar"}</span>
                <span className="truncate text-xs font-bold text-oh-subtle">{recipient ? `A @${recipient.handle}` : "Luego eliges a quién"}</span>
              </span>
              <ChevronUp className="h-5 w-5 text-oh-subtle" />
            </button>
          </div>
          {sheetOpen ? (
            <div className="shop-fade fixed inset-0 z-[80] flex flex-col justify-end bg-black/70 backdrop-blur-[2px] lg:hidden" onClick={() => setSheetOpen(false)}>
              <div
                className="shop-sheet max-h-[90dvh] overflow-y-auto rounded-t-[28px] border border-b-0 border-oh-border bg-oh-bg px-3 pb-[max(16px,env(safe-area-inset-bottom))] pt-2 shadow-oh-pop"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-oh-border" />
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

      {help ? <HelpSheet content={HELP.intercambios({ priceMxn: null })} onClose={() => setHelp(false)} /> : null}
    </ShopShell>
  );
}

function DoneBanner({ transfer, onClose, onSeeMine }: { transfer: TransferRow; onClose: () => void; onSeeMine: () => void }) {
  const total = transfer.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <div
      className="shop-pop flex items-center gap-3 rounded-2xl px-4 py-3 lg:col-span-2"
      style={{ background: MINT, color: INK, boxShadow: sticker(5) }}
    >
      <span className={`${display.className} grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#0E0E0E] text-xl text-[#34D399]`}>✓</span>
      <div className="min-w-0 flex-1">
        <p className={`block ${display.className} text-lg leading-tight`}>
          ¡Listo! Le diste {total} carta{total === 1 ? "" : "s"} a @{transfer.to.name}
        </p>
        <p className="block text-xs font-bold opacity-75">Ya nos llegó. Te avisamos aquí cuando lo empaquemos.</p>
      </div>
      <button type="button" onClick={onSeeMine} className="hidden text-xs font-black underline-offset-2 hover:underline sm:block">
        Ver mis intercambios
      </button>
      <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full hover:bg-black/10" aria-label="Cerrar">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function Step({ n, children, right }: { n: number; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2.5">
      <span className={`${display.className} grid h-7 w-7 place-items-center rounded-lg text-base`} style={{ background: INK, color: LIME }}>
        {n}
      </span>
      <span className={`${display.className} text-xl leading-none`}>{children}</span>
      {right ? <span className="ml-auto">{right}</span> : null}
    </h2>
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
    <div className="flex flex-col gap-4 p-1">
      <StickerPanel className="p-4">
        <Step
          n={1}
          right={
            onClose ? (
              <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-oh-subtle hover:bg-oh-muted" aria-label="Cerrar">
                <X className="h-4 w-4" />
              </button>
            ) : null
          }
        >
          ¿A quién se las das?
        </Step>
        <RecipientPicker value={recipient} onChange={setRecipient} />
      </StickerPanel>

      <StickerPanel className="p-4" accent={YELLOW}>
        <Step n={2} right={count ? <span className="text-xs font-black text-oh-subtle tabular-nums">{count} en total</span> : null}>
          Cartas que das
        </Step>
        {rows.length ? (
          <ul className="flex max-h-[42vh] flex-col gap-2 overflow-y-auto pr-1 lg:max-h-[46vh]">
            {rows.map(({ tile, quantity }) => (
              <li key={tile.id} className="shop-pop flex items-center gap-3 rounded-xl bg-oh-muted p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={tile.src} alt="" className="h-14 w-10 shrink-0 rounded-md object-cover" style={{ boxShadow: `0 0 0 2px ${INK}` }} loading="lazy" />
                <div className="min-w-0 flex-1">
                  <p className="block truncate text-sm font-black">{tile.name}</p>
                  <p className="block truncate text-[11px] font-bold text-oh-subtle">
                    {tile.code}
                    {tile.alternateArt ? ` · ${tile.alternateArt}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 rounded-full bg-oh-surface p-0.5 ring-1 ring-oh-border">
                  <button
                    type="button"
                    onClick={() => onQty(tile.id, quantity - 1)}
                    className="shop-press grid h-7 w-7 place-items-center rounded-full text-oh-subtle hover:bg-oh-muted"
                    aria-label={quantity === 1 ? "Quitar" : "Una menos"}
                  >
                    {quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                  </button>
                  <span className="w-5 text-center text-sm font-black tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => onQty(tile.id, quantity + 1)}
                    className="shop-press grid h-7 w-7 place-items-center rounded-full text-oh-subtle hover:bg-oh-muted"
                    aria-label="Una más"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="block rounded-xl border-2 border-dashed border-oh-border px-4 py-6 text-center text-sm font-bold text-oh-subtle">
            Toca las cartas del catálogo para agregarlas.
          </p>
        )}
        <label className="mt-3 block">
          <span className="text-xs font-black text-oh-subtle">Nota (opcional)</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 300))}
            placeholder="Ej. regalo del live, me la compró por $100…"
            className={`${fieldCls} mt-1`}
          />
        </label>
      </StickerPanel>

      {error ? (
        <p className="block shop-pop rounded-xl px-4 py-2.5 text-sm font-black" style={{ background: RED, color: "#fff" }}>
          {error}
        </p>
      ) : null}

      <button
        type="button"
        onClick={onSubmit}
        disabled={!recipient || !rows.length || sending}
        className={`${btnLime} h-14 text-xl`}
        style={!recipient || !rows.length ? undefined : { boxShadow: sticker(5) }}
      >
        {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
        {!rows.length ? "Elige las cartas" : !recipient ? "Elige a quién" : `Dar ${count} carta${count === 1 ? "" : "s"} a @${recipient.handle}`}
      </button>
      <p className="block px-2 text-center text-xs font-bold text-oh-subtle">No necesita confirmar: en cuanto lo mandes nos llega a nosotros y sale en el live.</p>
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
      <div className="shop-pop flex items-center gap-3 rounded-xl p-2 pr-3 text-oh-on-gold" style={{ background: LIME }}>
        <Avatar name={value.handle} url={value.avatarUrl} size={40} />
        <div className="min-w-0 flex-1">
          <p className="block truncate text-sm font-black">@{value.handle}</p>
          <p className="block text-[11px] font-bold opacity-70">Recibe tus cartas</p>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setQuery("");
          }}
          className="shop-press rounded-full bg-[#0E0E0E] px-3 py-1 text-xs font-black text-white"
        >
          Cambiar
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl border border-oh-border bg-oh-surface px-3 ring-2 ring-transparent transition focus-within:border-oh-gold focus-within:ring-oh-gold/30">
        <span className="text-lg font-black text-oh-subtle" aria-hidden>
          @
        </span>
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
          className="h-12 min-w-0 flex-1 bg-transparent text-base font-bold text-oh-ink placeholder:font-semibold placeholder:text-oh-subtle focus:outline-none"
        />
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-oh-subtle" /> : null}
      </div>
      {results ? (
        <div className="shop-rise mt-2 overflow-hidden rounded-xl border border-oh-border bg-oh-raised shadow-oh-pop">
          {results.length ? (
            <ul role="listbox">
              {results.map((row, index) => (
                <li key={row.customerId}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => onChange(row)}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-left transition ${index === active ? "bg-oh-gold-soft" : "hover:bg-oh-muted"}`}
                  >
                    <Avatar name={row.handle} url={row.avatarUrl} size={32} />
                    <span className="min-w-0 flex-1 truncate text-sm font-black">@{row.handle}</span>
                    <ArrowRight className="h-4 w-4 text-oh-subtle" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="block px-4 py-3 text-xs font-semibold text-oh-subtle">
              No encontramos a <b className="text-oh-ink">@{clean}</b>. Solo puedes darle cartas a quien ya está registrado en Ohara
              (ha comprado o platicado en el live).
            </p>
          )}
        </div>
      ) : (
        <p className="block mt-2 px-1 text-xs font-bold text-oh-subtle">Mientras escribes te mostramos a la gente del live.</p>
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
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size, boxShadow: `0 0 0 2px ${INK}` }}
      />
    );
  }
  return (
    <span
      className={`${display.className} grid shrink-0 place-items-center rounded-full uppercase`}
      style={{ width: size, height: size, fontSize: size * 0.45, background: INK, color: LIME, boxShadow: "0 0 0 2px #fff" }}
    >
      {name.replace(/^@/, "").slice(0, 1)}
    </span>
  );
}

function History({
  title,
  emoji,
  empty,
  rows,
  side,
  onCancel,
}: {
  title: string;
  emoji: string;
  empty: string;
  rows: TransferRow[] | null;
  side: "sent" | "received";
  onCancel?: (id: number) => void;
}) {
  return (
    <section className="flex flex-col">
      <ShopSectionTitle emoji={emoji} right={rows?.length ? <span className="text-sm font-black text-oh-subtle">{rows.length}</span> : null}>
        {title}
      </ShopSectionTitle>
      {rows === null ? (
        <ShopSkeleton className="h-28" />
      ) : !rows.length ? (
        <ShopEmpty emoji={side === "sent" ? "🎁" : "📭"} title={empty} />
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map((row, i) => {
            const other = side === "sent" ? row.to : row.from;
            const total = row.items.reduce((sum, item) => sum + item.quantity, 0);
            const tone = STATUS_TONE[row.status];
            return (
              <li
                key={row.id}
                className="shop-rise rounded-2xl p-4"
                style={{ background: PANEL, boxShadow: sticker(), animationDelay: `${Math.min(i, 8) * 50}ms` }}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={other.name} url={other.avatarUrl} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="block truncate text-base font-black">
                      {side === "sent" ? "A " : "De "}@{other.name}
                    </p>
                    <p className="block text-xs font-bold text-oh-subtle">
                      {dayLabel(row.createdAt)} · {total} carta{total === 1 ? "" : "s"}
                      {row.source === "chat" ? " · desde el chat" : ""}
                    </p>
                  </div>
                  <span className="rounded-full px-2.5 py-1 text-[11px] font-black uppercase" style={{ background: tone.bg, color: tone.fg }}>
                    {TRANSFER_STATUS_LABEL[row.status]}
                  </span>
                  {side === "sent" && row.status === "PENDING" && onCancel ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`¿Cancelar las ${total} carta(s) para @${other.name}?`)) onCancel(row.id);
                      }}
                      className={`${btnDark} h-8 px-3 text-xs`}
                    >
                      Cancelar
                    </button>
                  ) : null}
                </div>
                <div className="shop-scroll mt-4 flex gap-3 overflow-x-auto pb-1 pt-1">
                  {row.items.map((item, index) => (
                    <div key={`${item.code}-${index}`} className="relative w-[66px] shrink-0">
                      {item.src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.src}
                          alt={item.name}
                          className="aspect-[63/88] w-full rounded-lg object-cover"
                          style={{ boxShadow: `0 0 0 2px #fff, 3px 3px 0 2px ${INK}` }}
                          loading="lazy"
                        />
                      ) : (
                        <div className="grid aspect-[63/88] w-full place-items-center rounded-lg bg-oh-muted text-[10px] font-black text-oh-subtle">
                          {item.code}
                        </div>
                      )}
                      {item.quantity > 1 ? (
                        <span
                          className={`${display.className} absolute -right-1.5 -top-1.5 grid h-6 min-w-[24px] place-items-center rounded-full px-1 text-xs`}
                          style={{ background: LIME, color: INK, boxShadow: `0 0 0 2px ${INK}` }}
                        >
                          ×{item.quantity}
                        </span>
                      ) : null}
                      <p className="mt-1.5 block truncate text-center text-[10px] font-black text-oh-subtle">{item.code}</p>
                    </div>
                  ))}
                </div>
                {row.note ? <p className="block mt-3 rounded-xl bg-oh-muted px-3 py-2 text-sm font-semibold text-oh-ink">“{row.note}”</p> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
