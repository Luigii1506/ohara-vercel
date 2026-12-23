"use client";

import { SHOP_TZ } from "@/lib/time/shopZone";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowRightLeft, Check, Clock, ExternalLink, MessageSquare, Package, RotateCcw, Undo2, X } from "lucide-react";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioChips,
  StudioEmpty,
  StudioPage,
  StudioSearchInput,
  StudioSelect,
  StudioStat,
  StudioToolbar,
  type StudioTone,
} from "@/components/studio/ui";
import { customerHref } from "@/lib/customers/links";
import { TRANSFER_STATUS_LABEL, type OwnerTransferRow, type TransferStatus } from "@/lib/transfers/types";

/**
 * Studio → Pedidos → Intercambios (dueño 2026-12-19): todo lo que la gente se
 * da entre sí (página /intercambios o «!cambio» en el chat). Pendiente →
 * Aceptado → Empacado, o Rechazado. Siempre se puede corregir (+ «Deshacer»).
 * Nota privada del dueño: se guarda sola al salir del campo.
 */

type Filter = "PENDING" | "ACCEPTED" | "PACKED" | "CLOSED" | "ALL";

const TZ = SHOP_TZ;
const when = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso)
  );

const TONE: Record<TransferStatus, StudioTone> = {
  PENDING: "warning",
  ACCEPTED: "info",
  PACKED: "success",
  REJECTED: "danger",
  CANCELLED: "neutral",
};

const matchesFilter = (row: OwnerTransferRow, filter: Filter) =>
  filter === "ALL"
    ? true
    : filter === "CLOSED"
      ? row.status === "REJECTED" || row.status === "CANCELLED"
      : row.status === filter;

export default function TransfersOwnerClient() {
  const [rows, setRows] = useState<OwnerTransferRow[] | null>(null);
  const [days, setDays] = useState("90");
  const [filter, setFilter] = useState<Filter>("PENDING");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: number; prev: TransferStatus; label: string } | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/transfers?days=${days}`, { cache: "no-store" });
      const data = (await res.json()) as { transfers?: OwnerTransferRow[]; error?: string };
      if (!res.ok) throw new Error(data.error || "No se pudo cargar");
      setRows(data.transfers ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar");
    }
  }, [days]);

  useEffect(() => {
    void load();
    const id = window.setInterval(load, 20_000);
    return () => window.clearInterval(id);
  }, [load]);

  const post = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/admin/transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(data.error || "No se pudo guardar");
  };

  const setStatus = async (row: OwnerTransferRow, status: TransferStatus, withUndo = true) => {
    const prev = row.status;
    setRows((list) => list?.map((item) => (item.id === row.id ? { ...item, status } : item)) ?? list);
    try {
      await post({ op: "status", id: row.id, status });
      if (withUndo) {
        window.clearTimeout(undoTimer.current);
        setUndo({ id: row.id, prev, label: `#${row.id} → ${TRANSFER_STATUS_LABEL[status]}` });
        undoTimer.current = window.setTimeout(() => setUndo(null), 10_000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
    }
    void load();
  };

  const saveNote = async (row: OwnerTransferRow, note: string) => {
    if ((row.ownerNote ?? "") === note.trim()) return;
    try {
      await post({ op: "note", id: row.id, note });
      setRows((list) => list?.map((item) => (item.id === row.id ? { ...item, ownerNote: note.trim() || null } : item)) ?? list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
    }
  };

  const counts = useMemo(() => {
    const all = rows ?? [];
    return {
      PENDING: all.filter((r) => r.status === "PENDING").length,
      ACCEPTED: all.filter((r) => r.status === "ACCEPTED").length,
      PACKED: all.filter((r) => r.status === "PACKED").length,
      CLOSED: all.filter((r) => r.status === "REJECTED" || r.status === "CANCELLED").length,
      ALL: all.length,
    };
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@+/, "");
    return (rows ?? []).filter((row) => {
      if (!matchesFilter(row, filter)) return false;
      if (!q) return true;
      return (
        row.from.name.toLowerCase().includes(q) ||
        row.to.name.toLowerCase().includes(q) ||
        row.items.some((item) => item.code.toLowerCase().includes(q) || item.name.toLowerCase().includes(q)) ||
        String(row.id) === q
      );
    });
  }, [rows, filter, query]);

  return (
    <StudioPage>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StudioStat label="Pendientes" value={counts.PENDING} icon={Clock} active={filter === "PENDING"} onClick={() => setFilter("PENDING")} />
        <StudioStat label="Aceptados · por empacar" value={counts.ACCEPTED} icon={Check} active={filter === "ACCEPTED"} onClick={() => setFilter("ACCEPTED")} />
        <StudioStat label="Empacados" value={counts.PACKED} icon={Package} active={filter === "PACKED"} onClick={() => setFilter("PACKED")} />
        <StudioStat label="Total" value={counts.ALL} icon={ArrowRightLeft} active={filter === "ALL"} onClick={() => setFilter("ALL")} />
      </div>

      <StudioToolbar
        sticky
        left={
          <>
            <StudioChips<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { value: "PENDING", label: "Pendientes", count: counts.PENDING },
                { value: "ACCEPTED", label: "Aceptados", count: counts.ACCEPTED },
                { value: "PACKED", label: "Empacados", count: counts.PACKED },
                { value: "CLOSED", label: "Rechazados", count: counts.CLOSED },
                { value: "ALL", label: "Todos" },
              ]}
            />
            <StudioSearchInput
              value={query}
              onChange={setQuery}
              onClear={() => setQuery("")}
              placeholder="Usuario, carta o código"
              controlSize="sm"
              containerClassName="w-full sm:w-64"
            />
          </>
        }
        right={
          <StudioSelect value={days} onChange={(event) => setDays(event.target.value)} controlSize="sm" className="w-36">
            <option value="30">30 días</option>
            <option value="90">90 días</option>
            <option value="365">1 año</option>
            <option value="all">Todo</option>
          </StudioSelect>
        }
      />

      {error ? (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      ) : null}
      {undo ? (
        <StudioBanner
          tone="neutral"
          onDismiss={() => setUndo(null)}
          action={
            <StudioButton
              size="xs"
              onClick={() => {
                const row = rows?.find((item) => item.id === undo.id);
                setUndo(null);
                if (row) void setStatus(row, undo.prev, false);
              }}
            >
              <Undo2 className="h-3.5 w-3.5" /> Deshacer
            </StudioButton>
          }
        >
          {undo.label}
        </StudioBanner>
      ) : null}

      {rows === null ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-st-border bg-st-surface" />
          ))}
        </div>
      ) : !visible.length ? (
        <StudioEmpty
          icon={ArrowRightLeft}
          title={filter === "PENDING" && !query ? "Sin intercambios pendientes" : "Nada por aquí"}
          description="Los intercambios llegan de /intercambios o del chat con «!cambio OP12-004 @usuario»."
        />
      ) : (
        <div className="flex flex-col gap-2">
          {visible.map((row) => (
            <TransferCard key={row.id} row={row} onStatus={(status) => setStatus(row, status)} onNote={(note) => saveNote(row, note)} />
          ))}
        </div>
      )}
    </StudioPage>
  );
}

function Person({ person }: { person: OwnerTransferRow["from"] }) {
  return (
    <Link href={customerHref(person.customerId)} className="group flex min-w-0 items-center gap-2" title="Abrir ficha del cliente">
      {person.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={person.avatarUrl} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-st-border" />
      ) : (
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-st-muted text-xs font-semibold uppercase text-st-subtle ring-1 ring-st-border">
          {person.name.slice(0, 1)}
        </span>
      )}
      <span className="truncate text-sm font-medium text-st-ink group-hover:underline">@{person.name}</span>
    </Link>
  );
}

function TransferCard({
  row,
  onStatus,
  onNote,
}: {
  row: OwnerTransferRow;
  onStatus: (status: TransferStatus) => void;
  onNote: (note: string) => void;
}) {
  const [note, setNote] = useState(row.ownerNote ?? "");
  useEffect(() => setNote(row.ownerNote ?? ""), [row.ownerNote]);
  const total = row.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <StudioCard className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-xs font-medium tabular-nums text-st-subtle">#{row.id}</span>
        <div className="flex min-w-0 items-center gap-2">
          <Person person={row.from} />
          <ArrowRight className="h-4 w-4 shrink-0 text-st-subtle" />
          <Person person={row.to} />
        </div>
        <StudioBadge tone={TONE[row.status]} dot>
          {TRANSFER_STATUS_LABEL[row.status]}
        </StudioBadge>
        <StudioBadge tone="neutral">
          {row.source === "chat" ? <MessageSquare className="h-3 w-3" /> : <ExternalLink className="h-3 w-3" />}
          {row.source === "chat" ? "Chat" : "Web"}
        </StudioBadge>
        <span className="text-xs text-st-subtle">
          {when(row.createdAt)} · {total} carta{total === 1 ? "" : "s"}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {row.status === "PENDING" ? (
            <>
              <StudioButton size="sm" variant="danger-ghost" onClick={() => onStatus("REJECTED")}>
                <X className="h-3.5 w-3.5" /> Rechazar
              </StudioButton>
              <StudioButton size="sm" variant="secondary" onClick={() => onStatus("ACCEPTED")}>
                <Check className="h-3.5 w-3.5" /> Aceptar
              </StudioButton>
              <StudioButton size="sm" variant="secondary" onClick={() => onStatus("PACKED")}>
                <Package className="h-3.5 w-3.5" /> Empacado
              </StudioButton>
            </>
          ) : row.status === "ACCEPTED" ? (
            <>
              <StudioButton size="sm" variant="ghost" onClick={() => onStatus("PENDING")}>
                <RotateCcw className="h-3.5 w-3.5" /> Pendiente
              </StudioButton>
              <StudioButton size="sm" variant="secondary" onClick={() => onStatus("PACKED")}>
                <Package className="h-3.5 w-3.5" /> Empacado
              </StudioButton>
            </>
          ) : row.status === "PACKED" ? (
            <StudioButton size="sm" variant="ghost" onClick={() => onStatus("ACCEPTED")}>
              <RotateCcw className="h-3.5 w-3.5" /> Regresar a aceptado
            </StudioButton>
          ) : (
            <StudioButton size="sm" variant="ghost" onClick={() => onStatus("PENDING")}>
              <RotateCcw className="h-3.5 w-3.5" /> Reabrir
            </StudioButton>
          )}
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {row.items.map((item, index) => (
          <div key={`${item.code}-${index}`} className="w-[76px] shrink-0" title={`${item.name} · ${item.code}`}>
            <div className="relative">
              {item.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.src} alt={item.name} className="aspect-[63/88] w-full rounded-md object-cover ring-1 ring-st-border" loading="lazy" />
              ) : (
                <div className="grid aspect-[63/88] w-full place-items-center rounded-md bg-st-muted text-[10px] font-semibold text-st-subtle ring-1 ring-st-border">
                  ¿{item.code}?
                </div>
              )}
              {item.quantity > 1 ? (
                <span className="absolute -right-1 -top-1 rounded-md bg-st-primary px-1.5 text-[11px] font-semibold tabular-nums text-st-on-primary">
                  ×{item.quantity}
                </span>
              ) : null}
            </div>
            <p className="block mt-1 truncate text-[11px] font-medium text-st-text">{item.code}</p>
            <p className="block truncate text-[10px] text-st-subtle">{item.name}</p>
          </div>
        ))}
      </div>

      {row.note || row.status !== "CANCELLED" ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {row.note ? (
            <p className="block min-w-0 flex-1 truncate rounded-md bg-st-hover px-2.5 py-1.5 text-xs text-st-subtle" title={row.note}>
              {row.source === "chat" ? "Chat: " : "Nota: "}“{row.note}”
            </p>
          ) : (
            <span className="flex-1" />
          )}
          <input
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 500))}
            onBlur={() => onNote(note)}
            onKeyDown={(event) => {
              if (event.key === "Enter") (event.target as HTMLInputElement).blur();
            }}
            placeholder="Tu nota (privada)"
            className="h-8 w-full rounded-lg border border-st-border bg-st-surface px-2.5 text-xs text-st-ink placeholder:text-st-faint focus:border-st-subtle/40 focus:outline-none sm:w-72"
          />
        </div>
      ) : null}
    </StudioCard>
  );
}
