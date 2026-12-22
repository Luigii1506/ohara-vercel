"use client";

import { useState, useEffect, useCallback } from "react";
import { Camera, Loader2, Trash2, Eye, History } from "lucide-react";
import { toast } from "react-toastify";
import { cn } from "@/lib/utils";
import { Button, EmptyState, ResponsiveModal, Skeleton } from "@/components/oh";
import type { UserListSnapshot } from "@/types";
import { useI18n } from "@/components/i18n/I18nProvider";

interface SnapshotsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  listId: number;
  listName: string;
  /** Snapshot que se está viendo actualmente en la página (null = estado en vivo). */
  currentSnapshotId: number | null;
  /** Cambia qué se muestra: un snapshot puntual, o null para el estado en vivo. */
  onSelectSnapshot: (snapshotId: number | null) => void;
}

const formatCurrency = (value: number | string, currency?: string | null) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency || "USD",
    minimumFractionDigits: 2,
  }).format(Number(value));

const formatDate = (iso: string | Date) =>
  new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

const SnapshotsDrawer: React.FC<SnapshotsDrawerProps> = ({
  isOpen,
  onClose,
  listId,
  listName,
  currentSnapshotId,
  onSelectSnapshot,
}) => {
  const { tx } = useI18n();
  const [loading, setLoading] = useState(false);
  const [snapshots, setSnapshots] = useState<UserListSnapshot[]>([]);
  const [creating, setCreating] = useState(false);
  const [labelInput, setLabelInput] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchSnapshots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/lists/${listId}/snapshots`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setSnapshots(data.snapshots ?? []);
    } catch {
      toast.error(tx("Error al cargar los snapshots", "Couldn't load the snapshots"));
    } finally {
      setLoading(false);
    }
  }, [listId]);

  useEffect(() => {
    if (isOpen) fetchSnapshots();
  }, [isOpen, fetchSnapshots]);

  const handleCreateSnapshot = async () => {
    setCreating(true);
    try {
      const res = await fetch(`/api/lists/${listId}/snapshots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: labelInput.trim() || undefined }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || tx("Error al crear el snapshot", "Couldn't create the snapshot"));
      }
      toast.success(tx("Snapshot creado", "Snapshot created"));
      setLabelInput("");
      fetchSnapshots();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : tx("Error al crear el snapshot", "Couldn't create the snapshot")
      );
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (
    e: React.MouseEvent,
    snapshotId: number
  ) => {
    e.stopPropagation();
    setDeletingId(snapshotId);
    try {
      const res = await fetch(
        `/api/lists/${listId}/snapshots/${snapshotId}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error();
      toast.success(tx("Snapshot eliminado", "Snapshot deleted"));
      if (currentSnapshotId === snapshotId) onSelectSnapshot(null);
      fetchSnapshots();
    } catch {
      toast.error(tx("Error al eliminar el snapshot", "Couldn't delete the snapshot"));
    } finally {
      setDeletingId(null);
    }
  };

  const busy = creating || deletingId !== null;

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title="Snapshots"
      description={listName}
      size="md"
    >
      <div className="flex flex-col gap-4">
        {/* Crear: nota opcional + botón. Celular: apilados; escritorio: en una fila. */}
        <div className="flex flex-col gap-2.5 rounded-oh-card border border-oh-border bg-oh-muted/60 p-3.5 md:flex-row md:items-center">
          <input
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder={tx("Nota (opcional), ej. Antes de la feria", "Note (optional), e.g. Before the fair")}
            className={INPUT}
          />
          <Button
            onClick={handleCreateSnapshot}
            disabled={creating}
            className="shrink-0"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Camera className="h-4 w-4" aria-hidden />
            )}
            {tx("Crear snapshot", "Create snapshot")}
          </Button>
        </div>

        {currentSnapshotId != null && (
          <button
            type="button"
            onClick={() => {
              onSelectSnapshot(null);
              onClose();
            }}
            className="oh-press flex min-h-12 w-full items-center gap-2.5 rounded-oh-card bg-oh-ok-soft px-4 text-left text-sm font-semibold text-oh-ok"
          >
            <Eye className="h-4 w-4 shrink-0" aria-hidden />
            {tx("Volver a la vista actual (en vivo)", "Back to the current view (live)")}
          </button>
        )}

        {loading ? (
          <div className="flex flex-col gap-2" aria-busy>
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[76px] w-full rounded-oh-card" />
            ))}
          </div>
        ) : snapshots.length === 0 ? (
          <EmptyState
            icon={<History className="h-6 w-6" aria-hidden />}
            title={tx("Aún no hay snapshots", "No snapshots yet")}
            description={tx("Crea uno para empezar a llevar el historial de esta carpeta.", "Create one to start tracking this folder's history.")}
            className="py-10"
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {snapshots.map((s, index) => {
              const active = s.id === currentSnapshotId;
              return (
                <li
                  key={s.id}
                  className="oh-rise"
                  style={{ "--i": index } as React.CSSProperties}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-current={active ? "true" : undefined}
                    onClick={() => {
                      onSelectSnapshot(s.id);
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        onSelectSnapshot(s.id);
                        onClose();
                      }
                    }}
                    className={cn(
                      "oh-press flex w-full cursor-pointer items-start gap-3 rounded-oh-card border p-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
                      active
                        ? "border-transparent bg-oh-gold-soft"
                        : "border-oh-border bg-oh-surface hover:border-oh-ink/30"
                    )}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <span
                        className={cn(
                          "truncate text-[15px] font-semibold",
                          active ? "text-oh-gold-ink" : "text-oh-ink"
                        )}
                      >
                        {s.label || formatDate(s.createdAt)}
                      </span>
                      {s.label && (
                        <span className="font-oh-mono text-xs tabular-nums text-oh-subtle">
                          {formatDate(s.createdAt)}
                        </span>
                      )}
                      <span className="flex flex-wrap gap-x-3 gap-y-0.5 font-oh-mono text-xs tabular-nums text-oh-subtle">
                        <span>{tx(`${s.totalCards} cartas`, `${s.totalCards} cards`)}</span>
                        <span>{tx(`${s.totalUnique} únicas`, `${s.totalUnique} unique`)}</span>
                        <span className="text-oh-ok">
                          {tx(`${s.soldCount} vendidas`, `${s.soldCount} sold`)} ·{" "}
                          {formatCurrency(s.soldValue, s.currency)}
                        </span>
                      </span>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-oh-mono text-[15px] font-semibold tabular-nums text-oh-gold-ink">
                        {formatCurrency(s.totalValue, s.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, s.id)}
                        disabled={deletingId === s.id}
                        aria-label={tx("Eliminar snapshot", "Delete snapshot")}
                        title={tx("Eliminar snapshot", "Delete snapshot")}
                        className="oh-press -mr-2 flex h-10 w-10 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-live-soft hover:text-oh-live disabled:opacity-45"
                      >
                        {deletingId === s.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <Trash2 className="h-4 w-4" aria-hidden />
                        )}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ResponsiveModal>
  );
};

const INPUT =
  "h-12 w-full min-w-0 flex-1 rounded-oh-control border border-oh-border bg-oh-surface px-4 text-base text-oh-ink outline-none placeholder:text-oh-subtle focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30";

export default SnapshotsDrawer;
