"use client";

import { browserTimeZone } from "@/lib/time/localZone";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useSession } from "next-auth/react";
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  ChevronUp,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  HelpButton,
  HelpSheet,
  LoginGate,
  NeedsLogin,
  ShopEmpty,
  ShopHero,
  ShopShell,
  ShopSkeleton,
  ShopTabs,
  StickerPanel,
  btnGhost,
  btnInk,
  fieldCls,
} from "@/components/shop/kit";
import { Badge, DisplayTitle } from "@/components/oh";
import { cn } from "@/lib/utils";
import { HELP } from "@/components/tienda/help";
import TransferCatalog, { type CatalogTile } from "./TransferCatalog";
import { useI18n } from "@/components/i18n/I18nProvider";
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
 * Noir & Oro (docs/DESIGN_NOIR_ORO.md): en celular el intercambio va en una barra abajo (sobre las pestañas) que
 * abre una hoja; en escritorio va en un panel fijo a la derecha. «Mis intercambios»: tarjetas apiladas en celular,
 * dos columnas (las que diste · las que te dieron) en escritorio.
 */

// Hora local de cada quien (los datos llegan por fetch: solo se pinta en el navegador).
const TZ = browserTimeZone();
const dayLabel = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso)
  );
const rise = (i: number) => ({ "--i": i }) as CSSProperties;

type Picked = Map<number, { tile: CatalogTile; quantity: number }>;
type Mine = { customerId: number | null; sent: TransferRow[]; received: TransferRow[] };

const STATUS_TONE: Record<TransferStatus, "warn" | "gold" | "ok" | "live" | "neutral"> = {
  PENDING: "warn",
  ACCEPTED: "gold",
  PACKED: "ok",
  REJECTED: "live",
  CANCELLED: "neutral",
};

const STATUS_LABEL_EN: Record<TransferStatus, string> = {
  PENDING: "Pending",
  ACCEPTED: "Accepted",
  PACKED: "Packed",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export default function TransfersClient() {
  const { status } = useSession();
  const { tx, lang } = useI18n();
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
      if (!res.ok || !data.transfer) throw new Error(data.error || tx("No se pudo guardar", "We couldn’t save it"));
      setDone(data.transfer);
      setPicked(new Map());
      setRecipient(null);
      setNote("");
      setSheetOpen(false);
      void loadMine();
    } catch (err) {
      setError(err instanceof Error ? err.message : tx("No se pudo guardar", "We couldn’t save it"));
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
    if (!res.ok) window.alert(data.error || tx("No se pudo cancelar", "We couldn’t cancel it"));
    void loadMine();
  };

  const pendingMine = (mine?.sent ?? []).filter((row) => row.status === "PENDING").length;

  return (
    <ShopShell className="pb-28 md:pb-16">
      <ShopHero
        band
        title={tx("Intercambios", "Trades")}
        aside={status === "authenticated" ? null : <NeedsLogin loggedIn={false} />}
        help={<HelpButton onClick={() => setHelp(true)} label={tx("¿Cómo funcionan los intercambios?", "How do trades work?")} />}
        subtitle={
          <p>
            {tx(
              "¿Le regalaste o le vendiste cartas a alguien del live? Elige las cartas y a quién se las das. Nosotros nos encargamos de que le lleguen.",
              "Did you gift or sell cards to someone from the live? Pick the cards and who gets them. We’ll make sure they arrive.",
            )}
          </p>
        }
      >
        <div className="flex flex-col gap-4">
          <span className="inline-flex w-fit flex-wrap items-center gap-2 rounded-oh-card border border-oh-border bg-oh-surface px-3.5 py-2.5 text-sm text-oh-subtle shadow-oh-xs">
            <MessageCircle className="h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden />
            {tx("En el live escribe", "In the live, type")}
            <code className="rounded-oh-badge bg-oh-gold-soft px-2.5 py-0.5 font-oh-mono text-[13px] font-medium text-oh-gold-ink">
              {tx("!cambio OP12-004 @usuario", "!cambio OP12-004 @username")}
            </code>
          </span>
          {status === "authenticated" ? (
            <ShopTabs
              value={tab}
              onChange={setTab}
              items={[
                { value: "give", label: tx("Dar cartas", "Give cards") },
                { value: "mine", label: tx("Mis intercambios", "My trades"), badge: pendingMine || null },
              ]}
            />
          ) : null}
        </div>
      </ShopHero>

      {status === "loading" ? (
        <div className="mx-auto grid max-w-7xl grid-cols-3 gap-2.5 px-4 pt-6 md:grid-cols-5 md:gap-4 md:px-8 md:pt-8">
          {Array.from({ length: 10 }).map((_, i) => (
            <ShopSkeleton key={i} className="aspect-[63/88]" />
          ))}
        </div>
      ) : status !== "authenticated" ? (
        <main className="px-4 pt-4 md:px-8 md:pt-6">
          <LoginGate
            callbackUrl="/intercambios"
            title={tx("Inicia sesión para intercambiar", "Sign in to trade")}
            text={
              <>
                {tx("Así sabemos quién da las cartas. En el live también puedes escribir", "That way we know who’s giving the cards. In the live you can also type")}{" "}
                <code className="rounded-oh-badge bg-oh-muted px-2 py-0.5 font-oh-mono text-[13px] text-oh-ink">!cambio</code>{" "}
                {tx("en el chat.", "in the chat.")}
              </>
            }
          />
        </main>
      ) : tab === "mine" ? (
        <main className="mx-auto grid max-w-7xl gap-10 px-4 pt-3 md:grid-cols-2 md:items-start md:gap-8 md:px-8 md:pt-4">
          <History
            title={tx("Las que diste", "Cards you gave")}
            empty={tx("Todavía no le das cartas a nadie.", "You haven’t given cards to anyone yet.")}
            rows={mine?.sent ?? null}
            side="sent"
            onCancel={cancel}
          />
          <History
            title={tx("Las que te dieron", "Cards you got")}
            empty={tx("Nadie te ha dado cartas todavía.", "No one has given you cards yet.")}
            rows={mine?.received ?? null}
            side="received"
          />
        </main>
      ) : (
        <main className="mx-auto grid max-w-7xl gap-5 px-4 pt-3 md:grid-cols-[minmax(0,1fr)_320px] md:gap-6 md:px-8 md:pt-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          {done ? <DoneBanner transfer={done} onClose={() => setDone(null)} onSeeMine={() => setTab("mine")} /> : null}
          <TransferCatalog selected={picked} onAdd={add} onSetQty={setQty} />

          {/* Escritorio: el intercambio a la derecha, siempre a la vista */}
          <aside className="hidden md:block">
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

          {/* Celular: barra abajo (sobre las pestañas) → hoja con el intercambio */}
          <div className="fixed inset-x-0 bottom-[calc(var(--oh-tabbar-h)+env(safe-area-inset-bottom))] z-40 px-3 pb-3 font-oh-sans md:hidden">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="oh-press flex min-h-[64px] w-full items-center gap-3 rounded-oh-card border border-oh-border bg-oh-raised/95 px-3 py-2.5 text-left text-oh-ink shadow-oh-pop backdrop-blur-xl"
            >
              <span
                key={count}
                className={cn(
                  "oh-fade grid h-11 w-11 shrink-0 place-items-center rounded-full font-oh-mono text-lg font-semibold tabular-nums",
                  count ? "bg-oh-primary text-oh-on-primary" : "bg-oh-gold-soft text-oh-gold-ink",
                )}
              >
                {count || <ArrowRightLeft className="h-5 w-5" aria-hidden />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-semibold">
                  {count
                    ? tx(`${count} carta${count === 1 ? "" : "s"} para dar`, `${count} card${count === 1 ? "" : "s"} to give`)
                    : tx("Toca las cartas que vas a dar", "Tap the cards you’ll give")}
                </span>
                <span className="truncate text-[13px] text-oh-subtle">
                  {recipient ? tx(`A @${recipient.handle}`, `To @${recipient.handle}`) : tx("Luego eliges a quién", "Then choose who")}
                </span>
              </span>
              <ChevronUp className="h-5 w-5 text-oh-subtle" aria-hidden />
            </button>
          </div>
          {sheetOpen ? (
            <div
              className="oh-fade fixed inset-0 z-[80] flex flex-col justify-end bg-black/45 font-oh-sans text-oh-ink backdrop-blur-[3px] md:hidden"
              onClick={() => setSheetOpen(false)}
            >
              <div
                className="shop-sheet max-h-[90dvh] overflow-y-auto rounded-t-[28px] border border-b-0 border-oh-border bg-oh-raised px-3 pb-[max(16px,env(safe-area-inset-bottom))] pt-2.5 shadow-oh-pop"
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

      {help ? <HelpSheet content={HELP.intercambios({ priceMxn: null, lang })} onClose={() => setHelp(false)} /> : null}
    </ShopShell>
  );
}

function DoneBanner({ transfer, onClose, onSeeMine }: { transfer: TransferRow; onClose: () => void; onSeeMine: () => void }) {
  const { tx } = useI18n();
  const total = transfer.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <div className="oh-rise flex items-center gap-3 rounded-oh-card border border-oh-ok/25 bg-oh-ok-soft px-4 py-3 text-oh-ink md:col-span-2">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-oh-ok text-oh-surface" aria-hidden>
        <Check className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="block text-[15px] font-semibold leading-tight">
          {tx("¡Listo! Le diste", "Done! You gave")} <span className="font-oh-mono tabular-nums">{total}</span>{" "}
          {tx(`carta${total === 1 ? "" : "s"} a @${transfer.to.name}`, `card${total === 1 ? "" : "s"} to @${transfer.to.name}`)}
        </p>
        <p className="block text-[13px] text-oh-subtle">{tx("Ya nos llegó. Te avisamos aquí cuando lo empaquemos.", "We got it. We’ll let you know here when we pack it.")}</p>
      </div>
      <button
        type="button"
        onClick={onSeeMine}
        className="hidden h-10 shrink-0 rounded-oh-control px-3 text-sm font-semibold text-oh-ok underline-offset-4 hover:underline md:block"
      >
        {tx("Ver mis intercambios", "See my trades")}
      </button>
      <button
        type="button"
        onClick={onClose}
        className="oh-press grid h-11 w-11 shrink-0 place-items-center rounded-full text-oh-subtle hover:bg-oh-surface/60 hover:text-oh-ink"
        aria-label={tx("Cerrar", "Close")}
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

function Step({ n, children, right }: { n: number; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-oh-gold-soft font-oh-mono text-[13px] font-semibold tabular-nums text-oh-gold-ink">
        {n}
      </span>
      <DisplayTitle as="h3" className="text-xl">
        {children}
      </DisplayTitle>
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
  const { tx } = useI18n();
  const rows = Array.from(picked.values());
  return (
    <div className="flex flex-col gap-3 p-1 md:gap-4">
      <StickerPanel className="p-4 shadow-oh-xs">
        <Step
          n={1}
          right={
            onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="oh-press grid h-10 w-10 place-items-center rounded-full bg-oh-muted text-oh-ink"
                aria-label={tx("Cerrar", "Close")}
              >
                <X className="h-[18px] w-[18px]" aria-hidden />
              </button>
            ) : null
          }
        >
          {tx("¿A quién se las das?", "Who are you giving them to?")}
        </Step>
        <RecipientPicker value={recipient} onChange={setRecipient} />
      </StickerPanel>

      <StickerPanel className="p-4 shadow-oh-xs">
        <Step
          n={2}
          right={count ? <span className="font-oh-mono text-xs tabular-nums text-oh-subtle">{tx(`${count} en total`, `${count} total`)}</span> : null}
        >
          {tx("Cartas que das", "Cards you’re giving")}
        </Step>
        {rows.length ? (
          <ul className="flex max-h-[42vh] flex-col gap-2 overflow-y-auto pr-1 md:max-h-[46vh]">
            {rows.map(({ tile, quantity }) => (
              <li key={tile.id} className="oh-fade flex items-center gap-3 rounded-xl bg-oh-muted p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={tile.src} alt="" className="h-14 w-10 shrink-0 rounded-md object-cover shadow-oh-xs" loading="lazy" />
                <div className="min-w-0 flex-1">
                  <p className="block truncate text-sm font-semibold text-oh-ink">{tile.name}</p>
                  <p className="block truncate text-xs text-oh-subtle">
                    <span className="font-oh-mono tabular-nums">{tile.code}</span>
                    {tile.alternateArt ? ` · ${tile.alternateArt}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 rounded-full border border-oh-border bg-oh-surface p-0.5">
                  <button
                    type="button"
                    onClick={() => onQty(tile.id, quantity - 1)}
                    className="oh-press grid h-9 w-9 place-items-center rounded-full text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
                    aria-label={quantity === 1 ? tx("Quitar", "Remove") : tx("Una menos", "One less")}
                  >
                    {quantity === 1 ? <Trash2 className="h-4 w-4" aria-hidden /> : <Minus className="h-4 w-4" aria-hidden />}
                  </button>
                  <span className="w-6 text-center font-oh-mono text-sm font-semibold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => onQty(tile.id, quantity + 1)}
                    className="oh-press grid h-9 w-9 place-items-center rounded-full text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
                    aria-label={tx("Una más", "One more")}
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="block rounded-xl border border-dashed border-oh-border px-4 py-6 text-center text-sm text-oh-subtle">
            {tx("Toca las cartas del catálogo para agregarlas.", "Tap cards in the catalog to add them.")}
          </p>
        )}
        <label className="mt-3 block">
          <span className="text-[13px] font-semibold text-oh-subtle">{tx("Nota (opcional)", "Note (optional)")}</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 300))}
            placeholder={tx("Ej. regalo del live, me la compró por $100…", "E.g. live giveaway, they bought it for $100…")}
            className={`${fieldCls} mt-1.5`}
          />
        </label>
      </StickerPanel>

      {error ? (
        <p className="oh-fade block rounded-oh-card bg-oh-live-soft px-4 py-2.5 text-sm font-semibold text-oh-live">{error}</p>
      ) : null}

      <button
        type="button"
        onClick={onSubmit}
        disabled={!recipient || !rows.length || sending}
        className={cn(btnInk, "h-14 w-full whitespace-normal px-5 text-base")}
      >
        {sending ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden /> : <Send className="h-5 w-5 shrink-0" aria-hidden />}
        <span className="truncate">
          {!rows.length
            ? tx("Elige las cartas", "Choose the cards")
            : !recipient
              ? tx("Elige a quién", "Choose who")
              : tx(`Dar ${count} carta${count === 1 ? "" : "s"} a @${recipient.handle}`, `Give ${count} card${count === 1 ? "" : "s"} to @${recipient.handle}`)}
        </span>
      </button>
      <p className="block px-2 text-center text-xs leading-relaxed text-oh-subtle">
        {tx(
          "No necesita confirmar: en cuanto lo mandes nos llega a nosotros y sale en el live.",
          "They don’t need to confirm: as soon as you send it, it reaches us and shows up in the live.",
        )}
      </p>
    </div>
  );
}

function RecipientPicker({ value, onChange }: { value: TransferRecipient | null; onChange: (value: TransferRecipient | null) => void }) {
  const { tx } = useI18n();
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
      <div className="oh-fade flex items-center gap-3 rounded-oh-card bg-oh-gold-soft p-2 pr-2.5 text-oh-ink">
        <Avatar name={value.handle} url={value.avatarUrl} size={40} />
        <div className="min-w-0 flex-1">
          <p className="block truncate text-[15px] font-semibold">@{value.handle}</p>
          <p className="block text-xs text-oh-gold-ink">{tx("Recibe tus cartas", "Gets your cards")}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setQuery("");
          }}
          className={cn(btnGhost, "h-10 px-3.5 text-[13px]")}
        >
          {tx("Cambiar", "Change")}
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="flex h-12 items-center gap-2 rounded-full border border-oh-border bg-oh-surface pl-4 pr-3 transition-colors focus-within:border-oh-gold focus-within:ring-2 focus-within:ring-oh-gold/30">
        <span className="font-oh-mono text-base text-oh-subtle" aria-hidden>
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
          placeholder={tx("Escribe su usuario del live", "Type their live username")}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-oh-ink placeholder:text-oh-subtle focus:outline-none"
        />
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-oh-subtle" aria-hidden /> : null}
      </div>
      {results ? (
        <div className="oh-fade mt-2 overflow-hidden rounded-oh-card border border-oh-border bg-oh-raised p-1 shadow-oh-pop">
          {results.length ? (
            <ul role="listbox">
              {results.map((row, index) => (
                <li key={row.customerId}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => onChange(row)}
                    className={cn(
                      "flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                      index === active ? "bg-oh-gold-soft text-oh-ink" : "hover:bg-oh-muted",
                    )}
                  >
                    <Avatar name={row.handle} url={row.avatarUrl} size={32} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">@{row.handle}</span>
                    <ArrowRight className="h-4 w-4 text-oh-subtle" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="block px-3 py-2.5 text-[13px] leading-relaxed text-oh-subtle">
              {tx("No encontramos a", "We couldn’t find")} <b className="font-semibold text-oh-ink">@{clean}</b>.{" "}
              {tx(
                "Solo puedes darle cartas a quien ya está registrado en Ohara (ha comprado o platicado en el live).",
                "You can only give cards to someone already registered at Ohara (who has bought or chatted in the live).",
              )}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 block px-1 text-[13px] text-oh-subtle">{tx("Mientras escribes te mostramos a la gente del live.", "As you type, we’ll show people from the live.")}</p>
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
        className="shrink-0 rounded-full border border-oh-border object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-oh-primary font-oh-display uppercase text-oh-on-primary"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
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
  const { tx, lang, locale } = useI18n();
  return (
    <section className="flex min-w-0 flex-col">
      <div className="mb-4 flex items-center justify-between gap-3">
        <DisplayTitle as="h2" className="text-2xl md:text-3xl">
          {title}
        </DisplayTitle>
        {rows?.length ? <Badge className="font-oh-mono tabular-nums">{rows.length}</Badge> : null}
      </div>
      {rows === null ? (
        <ShopSkeleton className="h-36 rounded-oh-card" />
      ) : !rows.length ? (
        <ShopEmpty emoji={side === "sent" ? "🎁" : "📭"} title={empty} />
      ) : (
        <ul className="flex flex-col gap-3 md:gap-4">
          {rows.map((row, i) => {
            const other = side === "sent" ? row.to : row.from;
            const total = row.items.reduce((sum, item) => sum + item.quantity, 0);
            return (
              <li
                key={row.id}
                className="oh-rise rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-xs"
                style={rise(i)}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={other.name} url={other.avatarUrl} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="block truncate text-[15px] font-semibold text-oh-ink">
                      {side === "sent" ? tx("A ", "To ") : tx("De ", "From ")}@{other.name}
                    </p>
                    <p className="block text-[13px] text-oh-subtle">
                      {dayLabel(row.createdAt, locale)} · <span className="font-oh-mono tabular-nums">{total}</span>{" "}
                      {tx(`carta${total === 1 ? "" : "s"}`, `card${total === 1 ? "" : "s"}`)}
                      {row.source === "chat" ? tx(" · desde el chat", " · from the chat") : ""}
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[row.status]}>{lang === "en" ? STATUS_LABEL_EN[row.status] : TRANSFER_STATUS_LABEL[row.status]}</Badge>
                  {side === "sent" && row.status === "PENDING" && onCancel ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(tx(`¿Cancelar las ${total} carta(s) para @${other.name}?`, `Cancel the ${total} card(s) for @${other.name}?`)))
                          onCancel(row.id);
                      }}
                      className={cn(btnGhost, "h-10 px-3.5 text-[13px]")}
                    >
                      {tx("Cancelar", "Cancel")}
                    </button>
                  ) : null}
                </div>
                <div className="oh-scroll-x -mx-4 mt-4 flex gap-3 px-4 pb-1 pt-1">
                  {row.items.map((item, index) => (
                    <div key={`${item.code}-${index}`} className="relative w-[66px] shrink-0">
                      {item.src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.src}
                          alt={item.name}
                          className="aspect-[63/88] w-full rounded-lg bg-oh-muted object-cover shadow-oh-xs"
                          loading="lazy"
                        />
                      ) : (
                        <div className="grid aspect-[63/88] w-full place-items-center rounded-lg bg-oh-muted font-oh-mono text-[10px] text-oh-subtle">
                          {item.code}
                        </div>
                      )}
                      {item.quantity > 1 ? (
                        <span className="absolute -right-1.5 -top-1.5 grid h-6 min-w-[24px] place-items-center rounded-full bg-oh-gold px-1.5 font-oh-mono text-xs font-semibold tabular-nums text-oh-on-gold shadow-oh-xs">
                          ×{item.quantity}
                        </span>
                      ) : null}
                      <p className="mt-1.5 block truncate text-center font-oh-mono text-[11px] tabular-nums text-oh-subtle">{item.code}</p>
                    </div>
                  ))}
                </div>
                {row.note ? (
                  <p className="mt-3 block rounded-xl bg-oh-muted px-3 py-2 text-sm text-oh-ink">“{row.note}”</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
