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
          "oh-press relative flex items-center gap-3.5 rounded-oh-card border bg-oh-surface py-3 pl-3.5 pr-1 shadow-oh-xs transition-colors duration-300",
          favorite ? "border-oh-gold/55" : "border-oh-border",
        )}
      >
        {/* Toda la tarjeta se toca (botón que la cubre; ★ y ⋯ quedan encima). */}
        <button
          type="button"
          onClick={() => onView(list)}
          aria-label={tx(`Abrir ${list.name}`, `Open ${list.name}`)}
          className="absolute inset-0 rounded-oh-card outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
        />
        <FolderSwatch color={list.color} className="pointer-events-none relative" />

        {/* Nombre · valor (su propio renglón: nunca se corta) · cartas y etiquetas. */}
        <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="line-clamp-2 break-words text-base font-semibold leading-snug text-oh-ink">{list.name}</h3>
          {model.value ? (
            <span className="font-oh-mono text-[15px] font-semibold leading-snug tabular-nums text-oh-gold-ink">
              {model.value}
            </span>
          ) : null}
          <div className="flex min-w-0 items-center gap-2 pt-1 text-[13px] text-oh-subtle">
            <span className="shrink-0">
              <span className="font-oh-mono tabular-nums">{model.cardCount}</span> {tx("cartas", "cards")}
            </span>
            {/* En la pestaña Venta todas son de venta: la etiqueta sobra y le quitaba lugar a «de Juan · Ventas». */}
            {list.section !== "sale" ? (
              <Badge className="h-5 shrink-0 px-2 text-[11px]">{model.purposeLabel}</Badge>
            ) : null}
            {!list.isPublic ? (
              <Badge className="h-5 shrink-0 px-2 text-[11px]" title={tx("Privada", "Private")}>
                <VisibilityBadgeIcon isPublic={false} />
                <span className="sr-only">{tx("Privada", "Private")}</span>
              </Badge>
            ) : null}
            {model.sharedBy ? (
              <SharedByLine owner={model.sharedBy} roleLabel={model.roleLabel} className="min-w-0 text-xs" />
            ) : null}
          </div>
        </div>

        {/* ★ arriba y ⋯ abajo (uno sobre otro): el texto se queda con el ancho. */}
        <div className="relative -my-1 flex flex-col items-center justify-between self-stretch">
          {onToggleFavorite ? (
            <FavoriteStar
              active={favorite}
              name={list.name}
              onToggle={() => onToggleFavorite(list)}
              className="h-10 w-10"
            />
          ) : null}
          <ActionMenu
            title={list.name}
            items={model.items}
            trigger={
              <IconButton aria-label={tx("Más opciones", "More options")} tone="ghost" className="h-10 w-10">
                <MoreHorizontal className="h-5 w-5" />
              </IconButton>
            }
          />
        </div>
      </div>
    </div>
  );
}
