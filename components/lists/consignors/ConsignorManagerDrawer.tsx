"use client";

import { useState, useEffect, useCallback } from "react";
import { Users, Pencil, Trash2, UserX, Check } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { EmptyState, ResponsiveModal, Skeleton } from "@/components/oh";
import { toast } from "react-toastify";
import { CONSIGNOR_COLOR_PALETTE } from "@/lib/consignors/colorPalette";
import { useI18n } from "@/components/i18n/I18nProvider";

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
}) => {
  const { tx } = useI18n();
  return (
  <Popover>
    <PopoverTrigger asChild disabled={disabled}>
      <button
        type="button"
        className="oh-press h-10 w-10 shrink-0 rounded-full border-[3px] border-oh-surface shadow-oh-xs ring-1 ring-oh-border transition-transform hover:scale-105 disabled:opacity-45"
        style={{ backgroundColor: color || "#94a3b8" }}
        title={tx("Cambiar color", "Change color")}
      />
    </PopoverTrigger>
    <PopoverContent
      align="start"
      className="w-60 rounded-oh-card border-oh-border bg-oh-raised p-3.5 font-oh-sans text-oh-ink shadow-oh-pop"
    >
      <p className="block mb-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-oh-subtle">{tx("Elegir color", "Pick a color")}</p>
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
};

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
  const { tx } = useI18n();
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
      toast.error(tx("Error al cargar consignatarios", "Couldn't load consignors"));
    } finally {
      setLoading(false);
    }
  }, [listId, tx]);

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
        if (!res.ok) throw new Error(body.error || tx("Error al renombrar", "Couldn't rename"));
        setConsignors((prev) =>
          prev
            .map((c) => (c.id === id ? { ...c, name } : c))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
        setEditingId(null);
        const color = consignors.find((c) => c.id === id)?.color ?? null;
        onConsignorUpdated?.({ id, name, color });
        toast.success(tx("Renombrado", "Renamed"));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : tx("Error al renombrar", "Couldn't rename"));
      } finally {
        setBusyId(null);
      }
    },
    [editingName, consignors, onConsignorUpdated, tx]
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
        if (!res.ok) throw new Error(body.error || tx("Error al cambiar el color", "Couldn't change the color"));
        setConsignors((prev) => prev.map((c) => (c.id === id ? { ...c, color } : c)));
        const name = consignors.find((c) => c.id === id)?.name ?? "";
        onConsignorUpdated?.({ id, name, color });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : tx("Error al cambiar el color", "Couldn't change the color"));
      } finally {
        setBusyId(null);
      }
    },
    [consignors, onConsignorUpdated, tx]
  );

  const handleRemoveFromFolder = useCallback(
    async (id: number, name: string) => {
      if (
        !window.confirm(
          tx(
            `¿Quitar a "${name}" de TODAS sus cartas en esta carpeta? Las cartas no se borran, solo vuelven a contar como tuyas.`,
            `Remove “${name}” from ALL their cards in this folder? The cards aren't deleted, they just count as yours again.`
          )
        )
      )
        return;
      setBusyId(id);
      try {
        const res = await fetch(`/api/lists/${listId}/consignors/${id}/unassign-all`, {
          method: "PUT",
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || tx("Error al deslindar", "Couldn't unassign"));
        setConsignors((prev) => prev.filter((c) => c.id !== id));
        onConsignorClearedFromFolder?.(id);
        toast.success(tx(`${body.updated ?? 0} carta(s) desligadas de ${name}`, `${body.updated ?? 0} card(s) unassigned from ${name}`));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : tx("Error al deslindar", "Couldn't unassign"));
      } finally {
        setBusyId(null);
      }
    },
    [listId, onConsignorClearedFromFolder, tx]
  );

  const handleDelete = useCallback(
    async (id: number, name: string) => {
      if (
        !window.confirm(
          tx(
            `¿Eliminar a "${name}" por completo? Sus cartas en TODAS tus carpetas quedarán sin asignar (vuelven a ser tuyas).`,
            `Delete “${name}” completely? Their cards in ALL your folders will be unassigned (they go back to being yours).`
          )
        )
      )
        return;
      setBusyId(id);
      try {
        const res = await fetch(`/api/consignors/${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error(tx("Error al eliminar", "Couldn't delete"));
        setConsignors((prev) => prev.filter((c) => c.id !== id));
        onConsignorClearedFromFolder?.(id);
        toast.success(tx("Consignatario eliminado", "Consignor deleted"));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : tx("Error al eliminar", "Couldn't delete"));
      } finally {
        setBusyId(null);
      }
    },
    [onConsignorClearedFromFolder, tx]
  );

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={tx("Consignatarios", "Consignors")}
      description={tx("Colores, totales y gestión en esta carpeta", "Colors, totals and management in this folder")}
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
            title={tx("Nadie tiene cartas aquí", "No one has cards here")}
            description={tx(
              'Nadie tiene cartas asignadas en esta carpeta todavía. Usa "Modo asignar consignatario" para asignarles alguna.',
              "No one has cards assigned in this folder yet. Use “Assign consignor mode” to assign some."
            )}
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
                      title={tx("Renombrar", "Rename")}
                      aria-label={tx(`Renombrar a ${c.name}`, `Rename ${c.name}`)}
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
                  title={tx("Eliminar consignatario", "Delete consignor")}
                  aria-label={tx(`Eliminar a ${c.name}`, `Delete ${c.name}`)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>

              <p className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 font-oh-mono text-xs tabular-nums text-oh-subtle">
                <span>{tx(`${c.totalCards} carta(s)`, `${c.totalCards} card(s)`)}</span>
                <span>{tx(`${c.totalQuantity} unid.`, `${c.totalQuantity} units`)}</span>
                <span className="text-oh-gold-ink">{tx(`${formatCurrency(c.totalValue)} en esta carpeta`, `${formatCurrency(c.totalValue)} in this folder`)}</span>
              </p>

              <button
                type="button"
                onClick={() => handleRemoveFromFolder(c.id, c.name)}
                disabled={busyId === c.id}
                className="oh-press mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-oh-control border border-oh-border bg-oh-surface text-[13px] font-semibold text-oh-ink hover:border-oh-ink/30 disabled:opacity-45"
              >
                <UserX className="h-4 w-4" aria-hidden />
                {busyId === c.id ? tx("Quitando…", "Removing…") : tx(`Quitar de esta carpeta (${c.totalCards})`, `Remove from this folder (${c.totalCards})`)}
              </button>
            </div>
          ))
        )}
      </div>
    </ResponsiveModal>
  );
};

export default ConsignorManagerDrawer;
