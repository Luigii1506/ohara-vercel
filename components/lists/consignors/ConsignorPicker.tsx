"use client";

import { useState, useCallback } from "react";
import { Loader2, User, Check, Pencil, Trash2 } from "lucide-react";
import { Slot } from "@radix-ui/react-slot";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, Skeleton, useIsDesktop } from "@/components/oh";
import { cn } from "@/lib/utils";
import { toast } from "react-toastify";

export interface Consignor {
  id: number;
  name: string;
  color: string | null;
}

interface ConsignorPickerProps {
  listId: number;
  /** Ids de fila (UserListCard.id) a las que se les va a asignar el consignatario. */
  selectedListCardIds: number[];
  /** Se llama tras asignar con éxito, con el consignatario elegido (null = "Yo"). */
  onAssigned: (consignor: Consignor | null) => void;
  trigger: React.ReactNode;
  disabled?: boolean;
}

// Popover para asignar (o quitar) el consignatario de varias cartas
// seleccionadas de golpe. Lista los consignatarios existentes del dueño de
// la cuenta (compartidos entre todas sus carpetas) y permite crear uno
// nuevo escribiendo su nombre.
const ConsignorPicker: React.FC<ConsignorPickerProps> = ({
  listId,
  selectedListCardIds,
  onAssigned,
  trigger,
  disabled,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [consignors, setConsignors] = useState<Consignor[]>([]);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");

  const fetchConsignors = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/consignors");
      if (!res.ok) throw new Error();
      const data = await res.json();
      setConsignors(data.consignors ?? []);
    } catch {
      toast.error("Error al cargar consignatarios");
    } finally {
      setLoading(false);
    }
  }, []);

  const assign = useCallback(
    async (consignorId: number | null, consignor: Consignor | null) => {
      if (selectedListCardIds.length === 0) return;
      setBusy(true);
      try {
        const res = await fetch(`/api/lists/${listId}/cards/assign-consignor`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ listCardIds: selectedListCardIds, consignorId }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Error al asignar");
        }
        toast.success(
          consignor
            ? `${selectedListCardIds.length} carta(s) asignadas a ${consignor.name}`
            : `${selectedListCardIds.length} carta(s) marcadas como tuyas`
        );
        onAssigned(consignor);
        setIsOpen(false);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Error al asignar");
      } finally {
        setBusy(false);
      }
    },
    [listId, selectedListCardIds, onAssigned]
  );

  const handleCreateAndAssign = useCallback(async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    try {
      const res = await fetch("/api/consignors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // 409: ya existe con ese nombre -> usar el existente en vez de fallar
        if (res.status === 409 && data.consignor) {
          setNewName("");
          await assign(data.consignor.id, data.consignor);
          return;
        }
        throw new Error(data.error || "Error al crear consignatario");
      }
      setNewName("");
      setConsignors((prev) => [...prev, data.consignor].sort((a, b) => a.name.localeCompare(b.name)));
      await assign(data.consignor.id, data.consignor);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al crear consignatario");
      setBusy(false);
    }
  }, [newName, assign]);

  const handleRename = useCallback(
    async (consignorId: number, e: React.MouseEvent | React.KeyboardEvent) => {
      e.stopPropagation();
      const name = editingName.trim();
      if (!name) return;
      setBusy(true);
      try {
        const res = await fetch(`/api/consignors/${consignorId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Error al renombrar");
        setConsignors((prev) =>
          prev
            .map((c) => (c.id === consignorId ? { ...c, name } : c))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
        setEditingId(null);
        toast.success("Renombrado");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Error al renombrar");
      } finally {
        setBusy(false);
      }
    },
    [editingName]
  );

  const handleDelete = useCallback(async (consignorId: number, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`¿Eliminar a "${name}"? Sus cartas quedarán sin asignar (vuelven a ser tuyas).`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/consignors/${consignorId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Error al eliminar");
      setConsignors((prev) => prev.filter((c) => c.id !== consignorId));
      toast.success("Consignatario eliminado");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al eliminar");
    } finally {
      setBusy(false);
    }
  }, []);

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open) fetchConsignors();
  };

  // Celular: hoja que sube desde abajo, con toques grandes. Escritorio: menú desplegable compacto.
  const desktop = useIsDesktop();
  const rowPad = desktop ? "min-h-10 px-2.5" : "min-h-12 px-3";

  const body = (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => !busy && assign(null, null)}
        className={cn(
          "oh-press flex w-full items-center gap-2.5 rounded-xl text-left text-sm font-semibold text-oh-ink hover:bg-oh-muted",
          rowPad
        )}
      >
        <User className="h-4 w-4 text-oh-subtle" aria-hidden />
        <span>Yo (quitar asignación)</span>
      </button>

      <div className="my-1 border-t border-oh-border" />

      <div className={cn("overflow-y-auto", desktop ? "max-h-48" : "max-h-[40dvh]")}>
        {loading ? (
          <div className="flex flex-col gap-1.5 py-1" aria-busy>
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full rounded-xl" />
            ))}
          </div>
        ) : consignors.length === 0 ? (
          <p className="block px-2.5 py-2 text-[13px] text-oh-subtle">
            Aún no tienes consignatarios — crea uno abajo.
          </p>
        ) : (
          consignors.map((c) =>
            editingId === c.id ? (
              <div key={c.id} className="flex items-center gap-1.5 px-1 py-1.5">
                <input
                  autoFocus
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleRename(c.id, e);
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  className={INPUT}
                />
                <button
                  type="button"
                  onClick={(e) => handleRename(c.id, e)}
                  disabled={busy}
                  className="oh-press h-10 shrink-0 rounded-oh-control bg-oh-ok-soft px-3.5 text-[13px] font-semibold text-oh-ok disabled:opacity-45"
                >
                  OK
                </button>
              </div>
            ) : (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                onClick={() => !busy && assign(c.id, c)}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !busy) assign(c.id, c);
                }}
                className={cn(
                  "oh-press group flex cursor-pointer items-center gap-2.5 rounded-xl text-sm text-oh-ink outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold",
                  rowPad
                )}
              >
                {/* El color del consignatario es un dato (lo elige el dueño), no un color de UI. */}
                <span
                  className="h-3 w-3 shrink-0 rounded-full ring-1 ring-oh-border"
                  style={{ backgroundColor: c.color || "#94a3b8" }}
                />
                <span className="flex-1 truncate font-semibold">{c.name}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingId(c.id);
                    setEditingName(c.name);
                  }}
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-raised hover:text-oh-ink",
                    desktop && "opacity-0 focus:opacity-100 group-hover:opacity-100"
                  )}
                  title="Renombrar"
                  aria-label={`Renombrar a ${c.name}`}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDelete(c.id, c.name, e)}
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-live-soft hover:text-oh-live",
                    desktop && "opacity-0 focus:opacity-100 group-hover:opacity-100"
                  )}
                  title="Eliminar"
                  aria-label={`Eliminar a ${c.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            )
          )
        )}
      </div>

      <div className="my-1 border-t border-oh-border" />

      <div className="flex gap-1.5 px-1 pt-1">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleCreateAndAssign();
          }}
          placeholder="Nuevo consignatario…"
          className={INPUT}
          disabled={busy}
        />
        <button
          type="button"
          onClick={handleCreateAndAssign}
          disabled={busy || !newName.trim()}
          className="oh-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-oh-primary text-oh-on-primary disabled:opacity-45"
          title="Crear y asignar"
          aria-label="Crear y asignar"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Check className="h-4 w-4" aria-hidden />
          )}
        </button>
      </div>
    </div>
  );

  const title = `Asignar ${selectedListCardIds.length} carta(s) a…`;

  if (!desktop) {
    return (
      <>
        <Slot
          onClick={() => {
            if (!disabled) handleOpenChange(true);
          }}
        >
          {trigger}
        </Slot>
        <Sheet open={isOpen} onOpenChange={handleOpenChange} title={title}>
          {body}
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild disabled={disabled}>
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-72 rounded-oh-card border-oh-border bg-oh-raised p-2 font-oh-sans text-oh-ink shadow-oh-pop"
      >
        <p className="block px-2.5 pb-1.5 pt-1 text-xs font-semibold uppercase tracking-[0.12em] text-oh-subtle">
          {title}
        </p>
        {body}
      </PopoverContent>
    </Popover>
  );
};

/** Campo píldora (16 px: iOS no hace zoom). */
const INPUT =
  "h-10 w-full min-w-0 flex-1 rounded-oh-control border border-oh-border bg-oh-surface px-4 text-base text-oh-ink outline-none placeholder:text-oh-subtle focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30 disabled:opacity-45";

export default ConsignorPicker;
