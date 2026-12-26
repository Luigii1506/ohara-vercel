"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Eye, Gift, Loader2, Minus, Play, Plus, Trophy, Undo2, X } from "lucide-react";
import { chestApi, errorText, sinceLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import {
  StudioAlerts,
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardHeader,
  StudioEmpty,
  StudioIconButton,
  StudioPage,
  StudioSearchInput,
  StudioSegmented,
} from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { ChestSettings } from "@/lib/chests";
import type { PrizeBoard } from "@/lib/chests/prizes";
import { MAX_CHANCES, PRIZE_LEVELS, demoHref, watchHref } from "@/lib/chests/rules";
import { customerHref } from "@/lib/customers/links";

/**
 * Studio → Juegos → Cartas de premio (dueño 2026-12-25): el dueño elige qué cartas FÍSICAS se pueden ganar en «El expreso del
 * tesoro» y qué tan difícil es la ruta, y aquí queda el registro de quién ganó cada una. Se empacan en Pedidos → Empaque.
 */

type Board = PrizeBoard & { settings: ChestSettings };
type Found = { id: number; name: string; code: string; imageUrl: string | null; alternateArt: string | null; rarity: string | null; setTitle: string | null };

const STAGE = {
  todo: { label: "Por empacar", tone: "warning" },
  packed: { label: "Empacada", tone: "info" },
  shipped: { label: "Enviada", tone: "success" },
} as const;

export default function PrizesClient() {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(
    () =>
      chestApi<Board>("?prizes=1")
        .then((next) => {
          setBoard(next);
          setError(null);
        })
        .catch((e) => setError(errorText(e))),
    [],
  );
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const act = async (body: Record<string, unknown>, done: string | null = null) => {
    setBusy(true);
    setNotice(null);
    try {
      setBoard(await chestApi<Board>("", body));
      setError(null);
      setNotice(done);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  /** Se guarda solo: primero se ve el cambio. */
  const route = async (patch: Partial<Pick<ChestSettings, "prizeLevel" | "prizeChances">>) => {
    setBoard((prev) => prev && { ...prev, settings: { ...prev.settings, ...patch } });
    try {
      await chestApi("", { op: "settings", ...patch });
      setError(null);
    } catch (e) {
      setError(errorText(e));
      void load();
    }
  };

  if (!board) return <StudioPage>{error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />}</StudioPage>;

  const { stock, won, settings } = board;
  const total = stock.reduce((sum, row) => sum + row.free + row.held, 0);
  const level = PRIZE_LEVELS.find((l) => l.value === settings.prizeLevel);

  return (
    <StudioPage>
      <StudioAlerts
        alerts={[
          ...(error ? [{ key: "error", tone: "danger" as const, content: error }] : []),
          ...stock
            .filter((row) => row.folder)
            .map((row) => ({
              key: `folder-${row.cardId}`,
              tone: "warning" as const,
              content: `${row.card.name} ${row.card.code} también está a la venta en ${row.folder}. Si es la misma copia, quítala de uno de los dos.`,
            })),
        ]}
      />
      {notice ? (
        <StudioBanner tone="success" onDismiss={() => setNotice(null)}>
          {notice}
        </StudioBanner>
      ) : null}

      <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_320px]">
        <StudioCard>
          <StudioCardHeader
            title="Se pueden ganar"
            description={total ? `${total === 1 ? "1 carta" : `${total} cartas`}. A cada partida le toca una al azar.` : undefined}
            actions={
              <StudioButton variant="primary" onClick={() => setAdding(true)}>
                <Plus className="h-4 w-4" /> Agregar cartas
              </StudioButton>
            }
          />
          {stock.length ? (
            <ul className="divide-y divide-st-border-soft">
              {stock.map((row) => (
                <li key={row.cardId} className="flex items-center gap-3 px-4 py-3">
                  <Thumb src={row.card.image} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-st-ink">{row.card.name}</span>
                    <span className="text-xs text-st-subtle">{row.card.code}</span>
                    {row.held ? <span className="text-xs text-st-live-ink">{row.held === 1 ? "Alguien juega por ella" : `${row.held} jugando por ella`}</span> : null}
                  </div>
                  <div className="flex items-center gap-1">
                    <StudioIconButton label={`Quitar una ${row.card.code}`} disabled={busy || !row.free} onClick={() => void act({ op: "prize_remove", cardId: row.cardId })}>
                      <Minus className="h-4 w-4" />
                    </StudioIconButton>
                    <span className="w-7 text-center text-sm font-semibold tabular-nums text-st-ink">{row.free + row.held}</span>
                    <StudioIconButton label={`Agregar otra ${row.card.code}`} disabled={busy} onClick={() => void act({ op: "prize_add", cardId: row.cardId, quantity: 1 })}>
                      <Plus className="h-4 w-4" />
                    </StudioIconButton>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <StudioEmpty icon={Gift} title="No hay cartas de premio" description="Sin cartas la vía dorada no sale y solo se juntan berries." />
          )}
        </StudioCard>

        <StudioCard className="flex flex-col gap-4 p-4">
          <h2 className="text-sm font-semibold text-st-ink">Ruta de la carta</h2>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-st-text">Qué tan difícil</span>
            <StudioSegmented
              fullWidth
              value={String(settings.prizeLevel)}
              onChange={(value) => void route({ prizeLevel: Number(value) as ChestSettings["prizeLevel"] })}
              options={PRIZE_LEVELS.map((l) => ({ value: String(l.value), label: l.label }))}
            />
            <p className="text-xs text-st-subtle">{level?.hint}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-st-text">Intentos por partida</span>
            <StudioSegmented
              fullWidth
              value={String(settings.prizeChances)}
              onChange={(value) => void route({ prizeChances: Number(value) })}
              options={Array.from({ length: MAX_CHANCES }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
            />
            <p className="text-xs text-st-subtle">Si choca en la ruta, pierde la carta. Con más intentos la vía dorada vuelve a salir más adelante.</p>
          </div>
          <a
            href={demoHref("tren", settings.model, settings.prizeLevel)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-st border border-st-border bg-st-surface text-sm font-medium text-st-ink hover:bg-st-hover"
          >
            <Play className="h-4 w-4" /> Probar esta dificultad
          </a>
        </StudioCard>
      </div>

      <StudioCard>
        <StudioCardHeader title="Cartas ganadas" description={won.length ? "Ya están en Pedidos → Empaque a nombre de cada quien." : undefined} />
        {won.length ? (
          <ul className="divide-y divide-st-border-soft">
            {won.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="flex min-w-[220px] flex-1 items-center gap-3">
                  <Thumb src={row.card.image} />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium text-st-ink">{row.card.name}</span>
                    <span className="text-xs text-st-subtle">{row.card.code}</span>
                  </div>
                </div>
                <div className="flex min-w-[180px] flex-1 items-center gap-2.5">
                  <Avatar url={row.avatarUrl} name={row.name} size={28} />
                  <div className="flex min-w-0 flex-col">
                    {row.customerId ? (
                      <Link href={customerHref(row.customerId)} className="truncate text-sm font-medium text-st-ink hover:underline">
                        @{row.name}
                      </Link>
                    ) : null}
                    {row.wonAt ? <span className="text-xs text-st-subtle">Ganada {sinceLabel(row.wonAt)}</span> : null}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <StudioBadge tone={STAGE[row.stage].tone}>{STAGE[row.stage].label}</StudioBadge>
                  {row.playId ? (
                    <a
                      href={watchHref({ game: "tren", id: row.playId })}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-st-sm border border-st-border bg-st-surface px-2.5 text-[13px] font-medium text-st-ink hover:bg-st-hover"
                    >
                      <Eye className="h-3.5 w-3.5" /> Ver cómo la ganó
                    </a>
                  ) : null}
                  {row.stage === "todo" ? <ReturnButton busy={busy} onReturn={() => void act({ op: "prize_return", id: row.id }, `${row.card.name} volvió a estar en juego.`)} /> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <StudioEmpty icon={Trophy} title="Nadie ha ganado una carta todavía" description="Cuando alguien termine la ruta dorada, su carta queda registrada aquí." />
        )}
      </StudioCard>

      <AddDrawer open={adding} onClose={() => setAdding(false)} onAdd={(cardId) => act({ op: "prize_add", cardId, quantity: 1 })} stock={stock} busy={busy} />
    </StudioPage>
  );
}

function Thumb({ src }: { src: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded-[3px] bg-st-muted object-cover" /> : <span className="h-14 w-10 shrink-0 rounded-[3px] bg-st-muted" />;
}

/** Quitarle el premio a alguien se confirma: un toque pregunta y el segundo lo hace. */
function ReturnButton({ busy, onReturn }: { busy: boolean; onReturn: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = window.setTimeout(() => setSure(false), 5000);
    return () => window.clearTimeout(timer);
  }, [sure]);
  return sure ? (
    <StudioButton size="sm" variant="danger" disabled={busy} onClick={onReturn}>
      ¿Quitarle la carta?
    </StudioButton>
  ) : (
    <StudioIconButton label="Anular premio" disabled={busy} onClick={() => setSure(true)}>
      <Undo2 className="h-4 w-4" />
    </StudioIconButton>
  );
}

/** Buscar en el catálogo y tocar «Agregar»: cada toque es una copia que tienes en la mano. */
function AddDrawer({
  open,
  onClose,
  onAdd,
  stock,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (cardId: number) => Promise<void>;
  stock: PrizeBoard["stock"];
  busy: boolean;
}) {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<"US" | "JP">("US");
  const [found, setFound] = useState<Found[] | null>(null);
  const [failed, setFailed] = useState(false);
  const text = query.trim();

  useEffect(() => {
    setFound(null);
    setFailed(false);
    if (!open || text.length < 2) return;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/admin/mystery?search=${encodeURIComponent(text)}&region=${region}`, { cache: "no-store", signal: abort.signal })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
        .then((json: { cards: Found[] }) => setFound(json.cards))
        .catch(() => !abort.signal.aborted && setFailed(true));
    }, 300);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [open, text, region]);

  const copies = (cardId: number) => {
    const row = stock.find((s) => s.cardId === cardId);
    return row ? row.free + row.held : 0;
  };

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-3xl">
      <div className="flex max-h-[80vh] flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <h2 className="text-lg font-semibold text-st-ink">Agregar cartas de premio</h2>
            <span className="text-[13px] text-st-subtle">Solo cartas que tengas en la mano: quien la gane se la lleva.</span>
          </div>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <StudioSearchInput value={query} onChange={setQuery} placeholder="Código (OP05-119) o nombre" autoFocus containerClassName="sm:flex-1" />
          <StudioSegmented
            value={region}
            onChange={setRegion}
            options={[
              { value: "US", label: "Inglés" },
              { value: "JP", label: "Japonés" },
            ]}
          />
        </div>
        {text.length < 2 ? null : failed ? (
          <StudioBanner tone="danger">No se pudo buscar. Intenta otra vez.</StudioBanner>
        ) : !found ? (
          <Loader2 className="h-5 w-5 animate-spin text-st-subtle" aria-label="Buscando" />
        ) : found.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {found.map((card) => {
              const n = copies(card.id);
              return (
                <li key={card.id} className="flex flex-col gap-1.5">
                  {card.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={card.imageUrl} alt="" loading="lazy" className="aspect-[63/88] w-full rounded-st-sm bg-st-muted object-cover" />
                  ) : (
                    <span className="aspect-[63/88] w-full rounded-st-sm bg-st-muted" />
                  )}
                  <span className="truncate text-[13px] font-medium text-st-ink">{card.name}</span>
                  <span className="truncate text-xs text-st-subtle">{[card.code, card.rarity, card.alternateArt].filter(Boolean).join(" · ")}</span>
                  <StudioButton size="sm" variant={n ? "gold" : "secondary"} disabled={busy} onClick={() => void onAdd(card.id)}>
                    <Plus className="h-3.5 w-3.5" /> {n ? `Agregada ×${n}` : "Agregar"}
                  </StudioButton>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-st-subtle">No hay cartas con ese código o nombre.</p>
        )}
      </div>
    </BaseDrawer>
  );
}
