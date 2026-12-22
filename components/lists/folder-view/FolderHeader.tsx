"use client";

import { ArrowLeft, MoreHorizontal, Users } from "lucide-react";
import { ActionMenu, DisplayTitle, IconButton, Segmented, type ActionItem } from "@/components/oh";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

export type FolderView = "binder" | "grid" | "table";

export type FolderViewOption = { value: FolderView; label: string; icon: React.ReactNode };

/**
 * Encabezado de la carpeta (Noir & Oro). Dos versiones, las dos en el HTML y CSS esconde una (md = 768 px):
 *   · Escritorio: título grande (Plus Jakarta 700) + meta a la izquierda; vistas, acciones principales y ⋯ a la derecha.
 *   · Celular: UN renglón (volver · título + datos · vista · ⋯). Dueño 2026-12-22: «se ven más pequeñas las cartas»: cada
 *     renglón de arriba le quitaba alto a la carpeta, que en celular se limita por el alto. Lo que iba en el 2.º renglón
 *     se mudó: la vista a un botón con menú, la compartida a la línea de datos y el precio de venta (admin) al ⋯.
 * Las acciones de venta del público (carrito, «Mis compras») y las páginas van abajo en celular (FolderSaleBar).
 */
export function FolderHeader({
  title,
  kindLabel,
  color,
  cardCount,
  valueLabel,
  shared,
  pageLabel,
  onBack,
  view,
  views,
  onViewChange,
  desktopActions,
  menuItems,
  mobileMenuItems = [],
}: {
  title: string;
  /** «Carpeta» / «Lista». */
  kindLabel: string;
  /** Color que eligió el dueño (dato de la carpeta). */
  color?: string | null;
  cardCount: number;
  /** Valor total ya formateado (null = no se enseña: vista pública). */
  valueLabel?: string | null;
  /** Carpeta compartida contigo: «de <dueño> · <permiso>». */
  shared?: { ownerName: string | null; roleLabel: string | null } | null;
  /** «Página 2 de 10» (carpeta en celular). */
  pageLabel?: string | null;
  onBack: () => void;
  view: FolderView;
  views: FolderViewOption[];
  onViewChange: (view: FolderView) => void;
  desktopActions?: React.ReactNode;
  /** ⋯ en los dos (reporte, snapshots…). */
  menuItems: ActionItem[];
  /** Solo en el ⋯ del celular: lo que en escritorio va como botón (compartir, importar). */
  mobileMenuItems?: ActionItem[];
}) {
  const { tx } = useI18n();
  const sharedText = shared
    ? `${shared.ownerName ? `${tx("de", "by")} ${shared.ownerName.split(" ")[0]} · ` : ""}${shared.roleLabel ?? ""}`
    : null;

  const meta = (
    <>
      <span className="tabular-nums">
        <span className="text-oh-ink">{cardCount}</span> {tx("cartas", "cards")}
      </span>
      {valueLabel ? (
        <>
          <span aria-hidden className="text-oh-faint">
            ·
          </span>
          <span className="font-semibold tabular-nums text-oh-gold-ink">{valueLabel}</span>
        </>
      ) : null}
    </>
  );

  const sharedChip = sharedText ? (
    <span
      className="inline-flex h-7 min-w-0 items-center gap-1.5 rounded-oh-badge bg-oh-muted px-2.5 font-oh-sans text-xs font-semibold text-oh-ink"
      title={tx("Carpeta compartida contigo", "Folder shared with you")}
    >
      <Users className="h-3.5 w-3.5 shrink-0 text-oh-subtle" aria-hidden />
      <span className="truncate">{sharedText}</span>
    </span>
  ) : null;

  const menuOf = (items: ActionItem[]) =>
    items.length ? (
      <ActionMenu
        title={tx("Más opciones", "More options")}
        items={items}
        trigger={
          <IconButton aria-label={tx("Más opciones", "More options")}>
            <MoreHorizontal className="h-5 w-5" aria-hidden />
          </IconButton>
        }
      />
    ) : null;

  const dot = color ? (
    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-oh-border" style={{ backgroundColor: color }} />
  ) : null;

  const viewSwitch = (compact: boolean) =>
    views.length > 1 ? (
      <Segmented<FolderView>
        ariaLabel={tx("Cómo ver la carpeta", "How to view the folder")}
        value={view}
        onChange={onViewChange}
        className="shrink-0"
        options={views.map((option) => ({
          value: option.value,
          label: compact ? (
            <>
              {option.icon}
              <span className="sr-only">{option.label}</span>
            </>
          ) : (
            <>
              {option.icon}
              <span className={cn("hidden xl:inline")}>{option.label}</span>
              <span className="sr-only xl:hidden">{option.label}</span>
            </>
          ),
        }))}
      />
    ) : null;

  // Celular: la vista es UN botón (el ícono de la vista actual) que abre el menú: el título se queda con el ancho.
  const currentOption = views.find((option) => option.value === view) ?? views[0];
  const viewMenu =
    views.length > 1 && currentOption ? (
      <ActionMenu
        title={tx("Cómo ver la carpeta", "How to view the folder")}
        items={views.map((option) => ({
          label: option.label,
          icon: option.icon,
          selected: option.value === view,
          onSelect: () => onViewChange(option.value),
        }))}
        trigger={
          <IconButton aria-label={`${tx("Vista", "View")}: ${currentOption.label}`} className="shrink-0">
            {currentOption.icon}
          </IconButton>
        }
      />
    ) : null;

  // Compacto a propósito (dueño 2026-12-20: «los espacios son importantes»): todo el alto que no usa el
  // encabezado se lo lleva la carpeta.
  return (
    <>
      {/* ─── Celular: un renglón (volver · título + datos · vista · ⋯) ─── */}
      <header className="oh-rise flex shrink-0 items-center gap-1 border-b border-oh-border/70 px-2 py-1 md:hidden">
        <IconButton aria-label={tx("Volver a mis carpetas", "Back to my folders")} tone="ghost" onClick={onBack} className="shrink-0">
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </IconButton>
        <div className="flex min-w-0 flex-1 flex-col">
          <DisplayTitle className="truncate text-[19px] leading-tight">{title}</DisplayTitle>
          <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap font-oh-mono text-[12px] text-oh-subtle">
            {dot}
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              {pageLabel ? (
                <>
                  <span className="text-oh-ink">{pageLabel}</span>
                  <span aria-hidden className="text-oh-faint">
                    ·
                  </span>
                </>
              ) : null}
              {meta}
              {sharedText ? (
                <>
                  <span aria-hidden className="text-oh-faint">
                    ·
                  </span>
                  <span className="inline-flex min-w-0 items-center gap-1 font-oh-sans font-semibold text-oh-ink" title={tx("Carpeta compartida contigo", "Folder shared with you")}>
                    <Users className="h-3 w-3 shrink-0 text-oh-subtle" aria-hidden />
                    <span className="truncate">{sharedText}</span>
                  </span>
                </>
              ) : null}
            </span>
          </div>
        </div>
        {viewMenu}
        {menuOf([...mobileMenuItems, ...menuItems])}
      </header>

      {/* ─── Escritorio: un renglón ─── */}
      <header className="oh-rise hidden shrink-0 items-center justify-between gap-4 px-6 pb-2 pt-4 md:flex lg:px-10">
        <div className="flex min-w-0 items-center gap-3">
          <IconButton aria-label={tx("Volver a mis carpetas", "Back to my folders")} onClick={onBack} className="shrink-0">
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </IconButton>
          <div className="flex min-w-0 flex-col">
            <DisplayTitle className="truncate text-[26px] leading-tight lg:text-[30px]">{title}</DisplayTitle>
            <div className="flex min-w-0 items-center gap-x-2 whitespace-nowrap font-oh-mono text-[13px] text-oh-subtle">
              {dot}
              <span className="font-oh-sans text-xs font-semibold uppercase tracking-[0.14em]">{kindLabel}</span>
              <span aria-hidden className="text-oh-faint">
                ·
              </span>
              {meta}
              {sharedChip ? <span className="ml-1">{sharedChip}</span> : null}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {viewSwitch(false)}
          {desktopActions}
          {menuOf(menuItems)}
        </div>
      </header>
    </>
  );
}
