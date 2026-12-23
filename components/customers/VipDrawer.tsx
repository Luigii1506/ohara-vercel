"use client";

import { SHOP_TZ } from "@/lib/time/shopZone";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, Crown, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { StudioButton, StudioIconButton, StudioInput, StudioSearchInput } from "@/components/studio/ui";
import { customerHref, customerHrefForViewer } from "@/lib/customers/links";

/**
 * VIPs (suscriptores): la ÚNICA lista para agregar y quitar. Vive en Clientes y
 * el live la abre igual (👑 VIPs en Compras). Cada VIP abre su ficha. Las
 * acciones van a /api/admin/live-stream (`vip_add` / `vip_remove`).
 */

export type VipItem = {
  id: number;
  userId: string | null;
  username: string;
  /** Cancelada con acceso hasta (ISO) o null. */
  until: string | null;
  createdBy: string | null;
  /** Vigente (sin `until` o antes de esa fecha). */
  active: boolean;
  /** Su cliente, si ya lo conocemos (si no, la ficha se abre por su cuenta). */
  customerId?: number | null;
};

export type VipAct = (payload: Record<string, unknown>, key: string) => Promise<boolean>;

const untilLabel = (until: string) =>
  new Date(until).toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: SHOP_TZ });

export default function VipDrawer({
  open,
  onClose,
  vips,
  act,
  busy,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  vips: VipItem[];
  act: VipAct;
  busy: string | null;
  /** Abajo del cajón (el live pone «Probar anuncio»). */
  footer?: ReactNode;
}) {
  const [username, setUsername] = useState("");
  const [until, setUntil] = useState("");
  const [query, setQuery] = useState("");
  const sorted = [...vips]
    .filter((vip) => !query || vip.username.toLowerCase().includes(query.toLowerCase().replace(/^@+/, "")))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.username.localeCompare(b.username, "es", { sensitivity: "base" }));
  const active = vips.filter((vip) => vip.active).length;

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg" maxHeight="90vh">
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col md:max-h-[calc(85vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2">
          <div className="flex flex-col">
            <h2 className="flex items-center gap-2 text-base font-semibold text-st-ink">
              <Crown className="h-4 w-4 fill-st-warn-dot text-st-warn-ink" /> VIPs
              <span className="text-xs font-medium tabular-nums text-st-subtle">{active}</span>
            </h2>
            <span className="text-xs text-st-subtle">Sus compras se saltan la fila. Quien se suscribe en el live entra solo.</span>
          </div>
          <StudioIconButton size="sm" variant="ghost" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>

        <form
          className="flex shrink-0 flex-col gap-2 px-5 pb-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await act({ action: "vip_add", username, until: until || null }, "vip-add")) {
              setUsername("");
              setUntil("");
            }
          }}
        >
          <div className="flex gap-2">
            <StudioInput
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Usuario de Palmstreet"
              className="min-w-0 flex-1"
            />
            <StudioButton type="submit" variant="primary" disabled={!username.trim() || busy === "vip-add"}>
              Agregar
            </StudioButton>
          </div>
          <label className="flex items-center gap-2 text-xs text-st-subtle">
            Solo si canceló, tiene acceso hasta
            <StudioInput
              type="date"
              controlSize="sm"
              value={until}
              onChange={(event) => setUntil(event.target.value)}
              className="w-auto"
            />
          </label>
        </form>

        {vips.length > 8 && (
          <div className="shrink-0 px-5 pb-2">
            <StudioSearchInput
              controlSize="sm"
              value={query}
              onChange={setQuery}
              onClear={() => setQuery("")}
              placeholder="Buscar…"
            />
          </div>
        )}

        <ul className="min-h-0 flex-1 divide-y divide-st-border-soft overflow-y-auto px-5">
          {sorted.map((vip) => (
            <li
              key={vip.id}
              className="flex items-center gap-1"
              title={vip.userId ? `userId ${vip.userId}` : "Sin cuenta todavía: se reconoce por el nombre"}
            >
              <Link
                href={vip.customerId ? customerHref(vip.customerId) : customerHrefForViewer(vip)}
                className="group flex min-w-0 flex-1 items-center gap-2 py-2.5"
              >
                <span className={`min-w-0 flex-1 truncate text-sm font-medium group-hover:underline ${vip.active ? "text-st-ink" : "text-st-subtle line-through"}`}>
                  {vip.username}
                </span>
                <span className="shrink-0 text-xs text-st-subtle">
                  {[
                    vip.until ? `hasta ${untilLabel(vip.until)}` : null,
                    vip.createdBy?.startsWith("Palmstreet") ? "auto" : null,
                    !vip.userId ? "por nombre" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-st-faint" />
              </Link>
              <StudioIconButton
                size="sm"
                variant="ghost"
                aria-label={`Quitar a ${vip.username} de VIPs`}
                disabled={busy === `vip-del-${vip.id}`}
                onClick={() => act({ action: "vip_remove", id: vip.id }, `vip-del-${vip.id}`)}
                className="text-st-subtle hover:bg-st-live-soft hover:text-st-live-ink"
              >
                <X className="h-3.5 w-3.5" />
              </StudioIconButton>
            </li>
          ))}
          {!vips.length && <li className="py-6 text-center text-sm text-st-subtle">Nadie todavía.</li>}
        </ul>

        {footer ? (
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-st-border-soft px-5 py-3 text-xs text-st-subtle">
            {footer}
          </div>
        ) : null}
      </div>
    </BaseDrawer>
  );
}
