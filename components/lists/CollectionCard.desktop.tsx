"use client";

import { ArrowUpRight, Eye, MoreHorizontal, Plus } from "lucide-react";
import { ActionMenu, Badge, IconButton } from "@/components/oh";
import { cn } from "@/lib/utils";
import {
  FavoriteStar,
  FolderSwatch,
  folderTransitionName,
  SharedByLine,
  VisibilityBadgeIcon,
  useCollectionCardModel,
  type CollectionCardProps,
} from "@/components/lists/CollectionCard.shared";
import { useI18n } from "@/components/i18n/I18nProvider";

/** Solo se esconden con mouse: en tabletas (táctil) siempre se ven. */
const HOVER_REVEAL =
  "transition-opacity duration-200 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100";

/**
 * Escritorio: tarjeta de la cuadrícula. Toda la tarjeta abre la carpeta; al pasar el mouse sube (oh-lift) y
 * aparecen los atajos (Agregar, Vista rápida). El resto en el menú ⋯.
 */
export function CollectionCardDesktop(props: CollectionCardProps) {
  const { list, onView, onAddCards, onPreview, onToggleFavorite, index = 0 } = props;
  const favorite = Boolean(list.isFavorite);
  const model = useCollectionCardModel(props);
  const { tx } = useI18n();

  return (
    // oh-rise y oh-lift en elementos distintos: la animación de entrada fija `transform` y taparía el hover.
    <div
      className="oh-rise h-full"
      style={{ "--i": index, viewTransitionName: folderTransitionName(list.id) } as React.CSSProperties}
    >
      <div
        className={cn(
          "oh-lift group relative flex h-full flex-col gap-4 rounded-oh-card border bg-oh-surface p-5 shadow-oh-xs transition-colors duration-300",
          favorite ? "border-oh-gold/55" : "border-oh-border",
        )}
      >
        <button
          type="button"
          onClick={() => onView(list)}
          aria-label={tx(`Abrir ${list.name}`, `Open ${list.name}`)}
          className="absolute inset-0 rounded-oh-card outline-none focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-bg"
        />

        <div className="relative flex items-start justify-between gap-3">
          <FolderSwatch color={list.color} className="pointer-events-none" />
          <div className="flex items-center gap-1">
            {model.canEditCards ? (
              <IconButton
                aria-label={tx("Agregar cartas", "Add cards")}
                title={tx("Agregar cartas", "Add cards")}
                tone="ghost"
                size="sm"
                onClick={() => onAddCards(list)}
                className={HOVER_REVEAL}
              >
                <Plus className="h-[18px] w-[18px]" />
              </IconButton>
            ) : null}
            <IconButton
              aria-label={tx("Vista rápida", "Quick view")}
              title={tx("Vista rápida", "Quick view")}
              tone="ghost"
              size="sm"
              onClick={() => onPreview(list)}
              className={HOVER_REVEAL}
            >
              <Eye className="h-[18px] w-[18px]" />
            </IconButton>
            {onToggleFavorite ? (
              <FavoriteStar size="sm" active={favorite} name={list.name} onToggle={() => onToggleFavorite(list)} />
            ) : null}
            <ActionMenu
              title={list.name}
              items={model.items}
              trigger={
                <IconButton aria-label={tx("Más opciones", "More options")} tone="ghost" size="sm" className="data-[state=open]:bg-oh-muted">
                  <MoreHorizontal className="h-5 w-5" />
                </IconButton>
              }
            />
          </div>
        </div>

        <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="truncate font-oh-display text-[22px] leading-tight tracking-[-0.01em] text-oh-ink">{list.name}</h3>
          <p className="flex min-w-0 items-baseline gap-1.5 text-sm text-oh-subtle">
            <span className="shrink-0">
              <span className="font-oh-mono tabular-nums">{model.cardCount}</span> {tx("cartas", "cards")}
            </span>
            {list.totalPages ? (
              <>
                <span aria-hidden className="text-oh-faint">
                  ·
                </span>
                <span className="shrink-0">
                  <span className="font-oh-mono tabular-nums">{list.totalPages}</span> {list.totalPages === 1 ? tx("pág", "page") : tx("págs", "pages")}
                </span>
              </>
            ) : null}
          </p>
          {model.value ? (
            <span className="font-oh-mono text-lg font-semibold tabular-nums text-oh-gold-ink">{model.value}</span>
          ) : null}
        </div>

        <div className="pointer-events-none relative flex min-w-0 items-center gap-2 border-t border-oh-border pt-3.5">
          <Badge className="shrink-0">{model.purposeLabel}</Badge>
          <Badge className="shrink-0">
            <VisibilityBadgeIcon isPublic={Boolean(list.isPublic)} />
            {list.isPublic ? tx("Pública", "Public") : tx("Privada", "Private")}
          </Badge>
          {model.sharedBy ? (
            <SharedByLine owner={model.sharedBy} roleLabel={model.roleLabel} className="ml-auto" />
          ) : (
            <ArrowUpRight
              aria-hidden
              className="ml-auto h-[18px] w-[18px] shrink-0 text-oh-faint transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-oh-gold-ink"
            />
          )}
        </div>
      </div>
    </div>
  );
}
