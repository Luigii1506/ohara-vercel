"use client";

import { MoreHorizontal } from "lucide-react";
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

/**
 * Celular: fila de ancho completo. Toda la tarjeta abre la carpeta; ⋯ (44 px) abre la hoja de acciones.
 */
export function CollectionCardMobile(props: CollectionCardProps) {
  const { list, onView, onToggleFavorite, index = 0 } = props;
  const favorite = Boolean(list.isFavorite);
  const model = useCollectionCardModel(props);
  const { tx } = useI18n();

  return (
    <div
      className="oh-rise"
      style={{ "--i": index, viewTransitionName: folderTransitionName(list.id) } as React.CSSProperties}
    >
      <div
        className={cn(
          "oh-press relative flex items-center gap-3 rounded-oh-card border bg-oh-surface p-3.5 pr-1.5 shadow-oh-xs transition-colors duration-300",
          favorite ? "border-oh-gold/55" : "border-oh-border",
        )}
      >
        {/* Toda la tarjeta se toca (botón que la cubre; el ⋯ queda encima). */}
        <button
          type="button"
          onClick={() => onView(list)}
          aria-label={tx(`Abrir ${list.name}`, `Open ${list.name}`)}
          className="absolute inset-0 rounded-oh-card outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
        />
        <FolderSwatch color={list.color} className="pointer-events-none relative" />

        <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="truncate text-base font-semibold leading-tight text-oh-ink">{list.name}</h3>
          <p className="flex min-w-0 items-baseline gap-1.5 text-[13px] text-oh-subtle">
            <span className="shrink-0">
              <span className="font-oh-mono tabular-nums">{model.cardCount}</span> {tx("cartas", "cards")}
            </span>
            {model.value ? (
              <>
                <span aria-hidden className="text-oh-faint">
                  ·
                </span>
                <span className="truncate font-oh-mono font-semibold tabular-nums text-oh-gold-ink">{model.value}</span>
              </>
            ) : null}
          </p>
          <div className="flex min-w-0 items-center gap-2 pt-0.5">
            <Badge className="h-5 shrink-0 px-2 text-[11px]">{model.purposeLabel}</Badge>
            {!list.isPublic ? (
              <Badge className="h-5 shrink-0 px-2 text-[11px]">
                <VisibilityBadgeIcon isPublic={false} /> {tx("Privada", "Private")}
              </Badge>
            ) : null}
            {model.sharedBy ? (
              <SharedByLine owner={model.sharedBy} roleLabel={model.roleLabel} className="text-xs" />
            ) : null}
          </div>
        </div>

        <div className="relative flex items-center">
          {onToggleFavorite ? (
            <FavoriteStar active={favorite} name={list.name} onToggle={() => onToggleFavorite(list)} />
          ) : null}
          <ActionMenu
            title={list.name}
            items={model.items}
            trigger={
              <IconButton aria-label={tx("Más opciones", "More options")} tone="ghost">
                <MoreHorizontal className="h-5 w-5" />
              </IconButton>
            }
          />
        </div>
      </div>
    </div>
  );
}
