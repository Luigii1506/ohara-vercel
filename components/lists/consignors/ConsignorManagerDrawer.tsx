"use client";

import { useState, useEffect, useCallback } from "react";
import { Users, Pencil, Trash2, UserX, Check } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { EmptyState, ResponsiveModal, Skeleton } from "@/components/oh";
import { toast } from "react-toastify";
import { CONSIGNOR_COLOR_PALETTE } from "@/lib/consignors/colorPalette";

interface ManagedConsignor {
  id: number;
  name: string;
  color: string | null;
  totalCards: number;
  totalQuantity: number;
  totalValue: number;
}

interface ConsignorManagerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  listId: number;
  /** El nombre y/o color de un consignatario cambió — refleja el cambio en la grilla sin refetch. */
  onConsignorUpdated?: (consignor: { id: number; name: string; color: string | null }) => void;
  /** Se desligaron todas sus cartas de esta carpeta, o se eliminó por completo — en ambos casos sus cartas locales vuelven a ser "Yo". */
  onConsignorClearedFromFolder?: (consignorId: number) => void;
}

const formatCurrency = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// Popover de color: paleta grande y espaciada (no la anterior grilla de 6
// columnas apretujada) montada en un Portal, así nunca queda recortada por
// el scroll del drawer.
const ColorPickerPopover = ({
  color,
  onPick,
  disabled,
}: {
  color: string | null;
  onPick: (color: string) => void;
  disabled?: boolean;
}) => (
  <Popover>
    <PopoverTrigger asChild disabled={disabled}>
      <button
        type="button"
        className="oh-press h-10 w-10 shrink-0 rounded-full border-[3px] border-oh-surface shadow-oh-xs ring-1 ring-oh-border transition-transform hover:scale-105 disabled:opacity-45"
        style={{ backgroundColor: color || "#94a3b8" }}
        title="Cambiar color"
      />
    </PopoverTrigger>
    <PopoverContent
      align="start"
      className="w-60 rounded-oh-card border-oh-border bg-oh-raised p-3.5 font-oh-sans text-oh-ink shadow-oh-pop"
    >
      <p className="block mb-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-oh-subtle">Elegir color</p>
      <div className="grid grid-cols-4 gap-3">
        {CONSIGNOR_COLOR_PALETTE.map((paletteColor) => (
          <button
            key={paletteColor}
            type="button"
            onClick={() => onPick(paletteColor)}
            className={
              "oh-press flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-110 " +
              (color === paletteColor ? "ring-2 ring-oh-gold ring-offset-2 ring-offset-oh-raised" : "")
            }
            style={{ backgroundColor: paletteColor }}
            title={paletteColor}
          >
            {color === paletteColor && <Check className="h-4 w-4 text-white drop-shadow" />}
          </button>
        ))}
      </div>
    </PopoverContent>
  </Popover>
);

// Panel de gestión de consignatarios: a diferencia del reporte (que es solo
// preview + descarga) y del picker de asignación (que solo resuelve "a
// quién le asigno estas N cartas seleccionadas"), este es el lugar para ver
// de un vistazo a los consignatarios QUE YA TIENEN algo en esta carpeta —
// su color, cuánto tienen — y gestionarlos: cambiar color, renombrar,
// desligarlos de esta carpeta de golpe, o eliminarlos por completo. Si
// alguien no tiene ninguna carta asignada aquí, simplemente no aparece
// (misma regla que el reporte de consignación).
const ConsignorManagerDrawer: React.FC<ConsignorManagerDrawerProps> = ({
  isOpen,
  onClose,
  listId,
  onConsignorUpdated,
  onConsignorClearedFromFolder,
}) => {
  const [loading, setLoading] = useState(false);
  const [consignors, setConsignors] = useState<ManagedConsignor[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/lists/${listId}/consignment-report`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      const managed: ManagedConsignor[] = (data.groups ?? [])
        .filter((g: any) => g.consignorId != null)
        .map((g: any) => ({
          id: g.consignorId,
          name: g.name,
          color: g.color,
          totalCards: g.totalCards,
          totalQuantity: g.totalQuantity,
          totalValue: g.totalValue,
        }));
      setConsignors(managed);
    } catch {
      toast.error("Error al cargar consignatarios");
    } finally {
      setLoading(false);
    }
  }, [listId]);

  useEffect(() => {
    if (isOpen) fetchAll();
  }, [isOpen, fetchAll]);

  const handleRename = useCallback(
    async (id: number) => {
      const name = editingName.trim();
      if (!name) return;
      setBusyId(id);
      try {
        const res = await fetch(`/api/consignors/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Error al renombrar");
        setConsignors((prev) =>
          prev
            .map((c) => (c.id === id ? { ...c, name } : c))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
        setEditingId(null);
        const color = consignors.find((c) => c.id === id)?.color ?? null;
        onConsignorUpdated?.({ id, name, color });
        toast.success("Renombrado");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Error al renombrar");
      } finally {
        setBusyId(null);
      }
    },
    [editingName, consignors, onConsignorUpdated]
  );

  const handleColorChange = useCallback(
    async (id: number, color: string) => {
      setBusyId(id);
      try {
        const res = await fetch(`/api/consignors/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ color }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Error al cambiar el color");
        setConsignors((prev) => prev.map((c) => (c.id === id ? { ...c, color } : c)));
        const name = consignors.find((c) => c.id === id)?.name ?? "";
        onConsignorUpdated?.({ id, name, color });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Error al cambiar el color");
      } finally {
        setBusyId(null);
      }
    },
    [consignors, onConsignorUpdated]
  );

  const handleRemoveFromFolder = useCallback(
    async (id: number, name: string) => {
      if (
        !window.confirm(
          `¿Quitar a "${name}" de TODAS sus cartas en esta carpeta? Las cartas no se borran, solo vuelven a contar como tuyas.`
        )
      )
        return;
      setBusyId(id);
      try {
        const res = await fetch(`/api/lists/${listId}/consignors/${id}/unassign-all`, {
          method: "PUT",
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Error al deslindar");
        setConsignors((prev) => prev.filter((c) => c.id !== id));
        onConsignorClearedFromFolder?.(id);
        toast.success(`${body.updated ?? 0} carta(s) desligadas de ${name}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Error al deslindar");
      } finally {
        setBusyId(null);
      }
    },
    [listId, onConsignorClearedFromFolder]
  );

  const handleDelete = useCallback(
    async (id: number, name: string) => {
      if (
        !window.confirm(
          `¿Eliminar a "${name}" por completo? Sus cartas en TODAS tus carpetas quedarán sin asignar (vuelven a ser tuyas).`
        )
      )
        return;
      setBusyId(id);
      try {
        const res = await fetch(`/api/consignors/${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Error al eliminar");
        setConsignors((prev) => prev.filter((c) => c.id !== id));
        onConsignorClearedFromFolder?.(id);
        toast.success("Consignatario eliminado");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Error al eliminar");
      } finally {
        setBusyId(null);
      }
    },
    [onConsignorClearedFromFolder]
  );

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Consignatarios"
      description="Colores, totales y gestión en esta carpeta"
      size="md"
    >
      <div className="flex flex-col gap-2.5">
        {loading ? (
          <div className="flex flex-col gap-2.5" aria-busy>
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[124px] w-full rounded-oh-card" />
            ))}
          </div>
        ) : consignors.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" aria-hidden />}
            title="Nadie tiene cartas aquí"
            description='Nadie tiene cartas asignadas en esta carpeta todavía. Usa "Modo asignar consignatario" para asignarles alguna.'
            className="py-10"
          />
        ) : (
          consignors.map((c, index) => (
            <div
              key={c.id}
              className="oh-rise rounded-oh-card border border-oh-border bg-oh-surface p-3.5 shadow-oh-xs"
              style={{ "--i": index } as React.CSSProperties}
            >
              <div className="flex items-center gap-2.5">
                <ColorPickerPopover
                  color={c.color}
                  disabled={busyId === c.id}
                  onPick={(color) => handleColorChange(c.id, color)}
                />

                {editingId === c.id ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <input
                      autoFocus
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleRename(c.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      className="h-10 w-full min-w-0 flex-1 rounded-oh-control border border-oh-border bg-oh-surface px-4 text-base text-oh-ink outline-none placeholder:text-oh-subtle focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30"
                    />
                    <button
                      type="button"
                      onClick={() => handleRename(c.id)}
                      disabled={busyId === c.id}
                      className="oh-press h-10 shrink-0 rounded-oh-control bg-oh-ok-soft px-3.5 text-[13px] font-semibold text-oh-ok disabled:opacity-45"
                    >
                      OK
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="block min-w-0 flex-1 truncate text-[15px] font-semibold text-oh-ink">
                      {c.name}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.id);
                        setEditingName(c.name);
                      }}
                      className="oh-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
                      title="Renombrar"
                      aria-label={`Renombrar a ${c.name}`}
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleDelete(c.id, c.name)}
                  disabled={busyId === c.id}
                  className="oh-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-live-soft hover:text-oh-live disabled:opacity-45"
                  title="Eliminar consignatario"
                  aria-label={`Eliminar a ${c.name}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>

              <p className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 font-oh-mono text-xs tabular-nums text-oh-subtle">
                <span>{c.totalCards} carta(s)</span>
                <span>{c.totalQuantity} unid.</span>
                <span className="text-oh-gold-ink">{formatCurrency(c.totalValue)} en esta carpeta</span>
              </p>

              <button
                type="button"
                onClick={() => handleRemoveFromFolder(c.id, c.name)}
                disabled={busyId === c.id}
                className="oh-press mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-oh-control border border-oh-border bg-oh-surface text-[13px] font-semibold text-oh-ink hover:border-oh-ink/30 disabled:opacity-45"
              >
                <UserX className="h-4 w-4" aria-hidden />
                {busyId === c.id ? "Quitando…" : `Quitar de esta carpeta (${c.totalCards})`}
              </button>
            </div>
          ))
        )}
      </div>
    </ResponsiveModal>
  );
};

export default ConsignorManagerDrawer;
