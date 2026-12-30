"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, HandCoins, RotateCcw, Undo2, X } from "lucide-react";
import { PlatformIcon } from "@/components/live-stream/PlatformIcon";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioChips,
  StudioEmpty,
  StudioIconButton,
  StudioInput,
  StudioPage,
  StudioSearchInput,
  StudioStatStrip,
  StudioToolbar,
} from "@/components/studio/ui";
import { customerHref } from "@/lib/customers/links";
import { formatPesos, parsePesos } from "@/lib/debts/money";
import { DEBT_STATUS_LABEL, type DebtRow, type DebtStatus } from "@/lib/debts/types";
import { SHOP_TZ } from "@/lib/time/shopZone";

/**
 * Studio → Pedidos → Deudas (dueño 2026-12-30): lo que cada persona escribió con «!debo …» en el chat, junto por
 * persona y con su total. El precio de cada una se guarda solo (Enter o salir del campo). «Pagada» y «Descartar» (era
 * broma) se deshacen; nada se borra.
 */

type Filter = "OPEN" | "UNPRICED" | "PAID" | "DISCARDED";

const when = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: SHOP_TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso)
  );

const matches = (row: DebtRow, filter: Filter) =>
  filter === "UNPRICED" ? row.status === "OPEN" && row.amountCents === null : row.status === filter;

const sumOf = (rows: DebtRow[]) => rows.reduce((sum, row) => sum + (row.amountCents ?? 0), 0);

const EMPTY: Record<Filter, string> = {
  OPEN: "Nadie debe nada",
  UNPRICED: "Todas tienen precio",
  PAID: "Todavía no hay pagadas",
  DISCARDED: "No has descartado ninguna",
};

export default function DebtsClient() {
  const [rows, setRows] = useState<DebtRow[] | null>(null);
  const [filter, setFilter] = useState<Filter>("OPEN");
  // ?q= = abrir filtrado en una persona (desde su ficha de cliente).
  const [query, setQuery] = useState(useSearchParams()?.get("q") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: number; prev: DebtStatus; label: string } | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  // Cambios sin terminar: la lista que se pidió antes no debe pisarlos.
  const writes = useRef(0);

  const load = useCallback(async () => {
    const before = writes.current;
    try {
      const res = await fetch("/api/admin/debts", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as { debts?: DebtRow[]; error?: string };
      if (!res.ok || !data.debts) throw new Error(data.error || "No pudimos cargar las deudas");
      if (writes.current === before) setRows(data.debts);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos cargar las deudas");
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(load, 20_000);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(undoTimer.current);
    };
  }, [load]);

  const patch = (id: number, change: Partial<DebtRow>) =>
    setRows((list) => list?.map((row) => (row.id === id ? { ...row, ...change } : row)) ?? list);

  const post = async (body: Record<string, unknown>) => {
    writes.current += 1;
    try {
      const res = await fetch("/api/admin/debts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; amountCents?: number | null };
      if (!res.ok) throw new Error(data.error || "No pudimos guardar el cambio");
      setError(null);
      return data;
    } finally {
      writes.current += 1;
    }
  };

  /** Regresa si se guardó (si no, el campo vuelve al precio de antes). */
  const savePrice = async (row: DebtRow, amount: string) => {
    try {
      const data = await post({ op: "price", id: row.id, amount });
      patch(row.id, { amountCents: data.amountCents ?? null });
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos guardar el precio");
      return false;
    }
  };

  const setStatus = async (row: DebtRow, status: DebtStatus, withUndo = true) => {
    patch(row.id, { status });
    try {
      await post({ op: "status", id: row.id, status });
      window.clearTimeout(undoTimer.current);
      setUndo(withUndo ? { id: row.id, prev: row.status, label: `@${row.customer.name}: ${DEBT_STATUS_LABEL[status].toLowerCase()}` } : null);
      if (withUndo) undoTimer.current = window.setTimeout(() => setUndo(null), 10_000);
    } catch (err) {
      patch(row.id, { status: row.status });
      setError(err instanceof Error ? err.message : "No pudimos guardar el cambio");
    }
  };

  const open = useMemo(() => (rows ?? []).filter((row) => row.status === "OPEN"), [rows]);
  /** Sin lista (cargando o falló) no hay conteo: un 0 diría que nadie debe. */
  const countOf = (value: Filter) => rows?.filter((row) => matches(row, value)).length;

  /** Por persona: primero quien debe más; sin precio cuenta como 0, así que esas quedan por fecha. */
  const people = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@+/, "");
    const groups = new Map<number, DebtRow[]>();
    for (const row of rows ?? []) {
      if (!matches(row, filter)) continue;
      if (q && !row.customer.name.toLowerCase().includes(q) && !row.text.toLowerCase().includes(q)) continue;
      groups.set(row.customer.id, [...(groups.get(row.customer.id) ?? []), row]);
    }
    return Array.from(groups.values()).sort((a, b) => sumOf(b) - sumOf(a) || b[0].id - a[0].id);
  }, [rows, filter, query]);

  const unpriced = countOf("UNPRICED");

  return (
    <StudioPage>
      {rows ? (
        <StudioStatStrip
          items={[
            { label: "Por cobrar", value: formatPesos(sumOf(open)), sub: "Solo lo que ya tiene precio" },
            { label: "Personas que deben", value: new Set(open.map((row) => row.customer.id)).size },
            { label: "Sin precio", value: unpriced ?? 0, tone: unpriced ? "warn" : undefined },
          ]}
        />
      ) : null}

      <StudioToolbar
        sticky
        left={
          <>
            <StudioSearchInput
              value={query}
              onChange={setQuery}
              onClear={() => setQuery("")}
              placeholder="Usuario o qué debe"
              controlSize="sm"
              containerClassName="w-full sm:w-64"
            />
            <StudioChips<Filter>
              label="Filtrar deudas"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "OPEN", label: "Por cobrar", count: countOf("OPEN") },
                { value: "UNPRICED", label: "Sin precio", count: unpriced },
                { value: "PAID", label: "Pagadas", count: countOf("PAID") },
                { value: "DISCARDED", label: "Descartadas", count: countOf("DISCARDED") },
              ]}
            />
          </>
        }
      />

      {error ? (
        <StudioBanner
          tone="danger"
          onDismiss={rows === null ? undefined : () => setError(null)}
          action={
            rows === null ? (
              <StudioButton size="xs" onClick={() => void load()}>
                Reintentar
              </StudioButton>
            ) : undefined
          }
        >
          {error}
        </StudioBanner>
      ) : null}

      {rows === null ? (
        error ? null : (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-st-lg border border-st-border bg-st-surface" />
            ))}
          </div>
        )
      ) : !people.length ? (
        <StudioEmpty
          icon={HandCoins}
          title={query.trim() ? "Nada con esa búsqueda" : EMPTY[filter]}
          description="Llegan solas cuando alguien escribe en el chat «!debo una caja» o «!debo 200»."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {people.map((debts) => (
            <PersonCard key={debts[0].customer.id} debts={debts} onPrice={savePrice} onStatus={setStatus} />
          ))}
        </div>
      )}

      {undo ? (
        <div className="fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 sm:bottom-6">
          <div className="flex min-w-0 items-center gap-3 rounded-lg bg-st-primary py-2 pl-4 pr-2 text-sm text-st-on-primary shadow-lg">
            <span className="truncate">{undo.label}</span>
            <button
              type="button"
              onClick={() => {
                const row = rows?.find((item) => item.id === undo.id);
                if (row) void setStatus(row, undo.prev, false);
              }}
              className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-st-on-primary underline underline-offset-4 hover:bg-st-on-primary/10"
            >
              <Undo2 className="h-3.5 w-3.5" /> Deshacer
            </button>
          </div>
        </div>
      ) : null}
    </StudioPage>
  );
}

type RowActions = {
  onPrice: (row: DebtRow, amount: string) => Promise<boolean>;
  onStatus: (row: DebtRow, status: DebtStatus) => void;
};

function PersonCard({ debts, ...actions }: { debts: DebtRow[] } & RowActions) {
  const { customer } = debts[0];
  const unpriced = debts.filter((row) => row.amountCents === null).length;
  return (
    <StudioCard>
      <div className="flex items-center gap-3 border-b border-st-border-soft px-4 py-3 sm:px-[18px]">
        <Link href={customerHref(customer.id)} className="group flex min-w-0 flex-1 items-center gap-2.5" title="Abrir ficha del cliente">
          {customer.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={customer.avatarUrl} alt="" className="h-[38px] w-[38px] shrink-0 rounded-full object-cover ring-1 ring-st-border" />
          ) : (
            <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-st-muted text-sm font-semibold uppercase text-st-subtle ring-1 ring-st-border">
              {customer.name.slice(0, 1)}
            </span>
          )}
          <span className="truncate text-[15px] font-semibold text-st-ink group-hover:underline">@{customer.name}</span>
        </Link>
        {unpriced ? <StudioBadge tone="warning">{unpriced} sin precio</StudioBadge> : null}
        {unpriced < debts.length ? (
          <span className="shrink-0 text-lg font-semibold tabular-nums text-st-ink">{formatPesos(sumOf(debts))}</span>
        ) : null}
      </div>
      <ul>
        {debts.map((row) => (
          <DebtLine key={row.id} row={row} {...actions} />
        ))}
      </ul>
    </StudioCard>
  );
}

const inputValue = (cents: number | null) => (cents === null ? "" : formatPesos(cents).slice(1));

function DebtLine({ row, onPrice, onStatus }: { row: DebtRow } & RowActions) {
  const [price, setPrice] = useState(inputValue(row.amountCents));
  useEffect(() => setPrice(inputValue(row.amountCents)), [row.amountCents]);

  const save = async () => {
    const written = price.trim();
    const cents = parsePesos(written);
    // Sin cambio: nada que guardar. Lo que no es un precio sí se manda, para que salga el aviso.
    const same = (!written || cents !== null) && cents === row.amountCents;
    if (same || !(await onPrice(row, written))) setPrice(inputValue(row.amountCents));
  };

  return (
    <li className="flex flex-col gap-2 border-b border-st-border-soft px-4 py-2.5 last:border-b-0 sm:flex-row sm:items-center sm:gap-3 sm:px-[18px]">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="break-words text-sm font-medium text-st-ink">{row.text}</span>
        <span className="flex items-center gap-1.5 text-xs text-st-subtle">
          <PlatformIcon platform={row.platform} className="h-3 w-3" /> {when(row.createdAt)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {row.status === "OPEN" ? (
          <>
            <div className="relative w-32 shrink-0">
              <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-st-subtle">
                $
              </span>
              <StudioInput
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                onBlur={() => void save()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
                inputMode="decimal"
                placeholder="Precio"
                aria-label={`Precio de «${row.text}»`}
                className="pl-6 text-right tabular-nums"
              />
            </div>
            <StudioButton variant="secondary" className="ml-auto sm:ml-0" onClick={() => onStatus(row, "PAID")}>
              <Check className="h-4 w-4" /> Pagada
            </StudioButton>
            <StudioIconButton
              variant="ghost"
              onClick={() => onStatus(row, "DISCARDED")}
              aria-label={`Descartar «${row.text}»`}
              title="Descartar (no era una deuda)"
            >
              <X className="h-4 w-4" />
            </StudioIconButton>
          </>
        ) : (
          <>
            <span className="text-sm font-semibold tabular-nums text-st-ink">
              {row.amountCents === null ? "Sin precio" : formatPesos(row.amountCents)}
            </span>
            <StudioButton variant="ghost" className="ml-auto sm:ml-0" onClick={() => onStatus(row, "OPEN")}>
              <RotateCcw className="h-3.5 w-3.5" /> Regresar a por cobrar
            </StudioButton>
          </>
        )}
      </div>
    </li>
  );
}
