"use client";

import { useState } from "react";
import { Eye, FolderOpen, Globe, Lock, LogOut, Pencil, Plus, Share2, Star, Trash2, UserPlus } from "lucide-react";
import type { ActionItem } from "@/components/oh";
import { cn } from "@/lib/utils";
import type { UserList } from "@/types";
import { useI18n } from "@/components/i18n/I18nProvider";
import { purposeLabelOf } from "@/components/lists/purposeText";
import { roleLabelOf } from "@/components/lists/sharing/roleText";

/**
 * Lo que comparten la tarjeta de carpeta de celular y la de escritorio (CollectionCard.tsx elige):
 * permisos (qué acciones salen), el menú ⋯ y piezas chicas (muestra de color, «de Ana · Editor»).
 */

export interface CollectionCardProps {
  list: UserList;
  onView: (list: UserList) => void;
  onAddCards: (list: UserList) => void;
  onEdit: (list: UserList) => void;
  onShare: (list: UserList) => void;
  onDelete: (list: UserList) => void;
  /** Dar acceso a otra persona (solo el dueño). */
  onShareAccess?: (list: UserList) => void;
  /** Salir de una carpeta que me compartieron. */
  onLeave?: (list: UserList) => void;
  onPreview: (list: UserList) => void;
  formatCurrency: (value: number, currency?: string | null, listForCurrency?: UserList | null) => string;
  /** Posición en la lista: entrada escalonada (oh-rise). */
  index?: number;
  /** ★ Marcar / quitar de favoritas (salen primero). */
  onToggleFavorite?: (list: UserList) => void;
}

/** Nombre único para View Transitions: la tarjeta «vuela» a su lugar nuevo al marcarla favorita. */
export const folderTransitionName = (id: number) => `oh-folder-${id}`;

/**
 * ★ de la carpeta. Al marcarla: la estrella se llena con un brinco y suelta chispas doradas (solo al tocarla, nunca al
 * cargar la página). Con «reducir movimiento» solo cambia.
 */
export function FavoriteStar({
  active,
  name,
  onToggle,
  size = "md",
  className,
}: {
  active: boolean;
  name: string;
  onToggle: () => void;
  size?: "sm" | "md";
  className?: string;
}) {
  const { tx } = useI18n();
  const [burst, setBurst] = useState(0);
  const label = active
    ? tx(`Quitar «${name}» de favoritas`, `Remove “${name}” from favorites`)
    : tx(`Marcar «${name}» como favorita`, `Mark “${name}” as favorite`);
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={active ? tx("Quitar de favoritas", "Remove from favorites") : tx("Marcar como favorita", "Mark as favorite")}
      onClick={(event) => {
        event.stopPropagation();
        if (!active) setBurst((value) => value + 1);
        onToggle();
      }}
      className={cn(
        "oh-press relative flex shrink-0 items-center justify-center rounded-oh-control outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oh-gold",
        size === "md" ? "h-11 w-11" : "h-9 w-9",
        active ? "text-oh-gold" : "text-oh-faint hover:bg-oh-muted hover:text-oh-gold-ink",
        className,
      )}
    >
      <Star
        key={active ? `on-${burst}` : "off"}
        aria-hidden
        strokeWidth={active ? 1.6 : 2}
        className={cn(
          "h-5 w-5 transition-transform duration-200",
          active && "fill-current drop-shadow-[0_1px_2px_rgb(var(--oh-gold)/0.45)]",
          active && burst > 0 && "oh-star-pop",
        )}
      />
      {active && burst > 0 ? (
        <span key={burst} aria-hidden className="oh-star-burst pointer-events-none absolute inset-0">
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} style={{ "--a": `${i * 45 + 22}deg` } as React.CSSProperties} />
          ))}
        </span>
      ) : null}
    </button>
  );
}

export function useCollectionCardModel(props: CollectionCardProps) {
  const { list, onAddCards, onEdit, onShare, onDelete, onShareAccess, onLeave, onPreview, formatCurrency } = props;
  const { tx, lang } = useI18n();
  // Mía o compartida (lib/lists/access.ts): qué botones salen. El servidor lo vuelve a revisar.
  const role = list.access?.role ?? "OWNER";
  const isMine = role === "OWNER";
  const canEditCards = role === "OWNER" || role === "ADMIN" || role === "EDIT";
  const canEditSettings = role === "OWNER" || role === "ADMIN";
  const sharedBy = !isMine ? list.access?.owner ?? null : null;
  const cardCount = list._count?.cards || 0;
  const hasValue = list.totalValue !== undefined && list.totalValue > 0;
  const value = hasValue ? formatCurrency(list.totalValue!, list.currency, list) : null;

  const items: ActionItem[] = [
    { label: tx("Vista rápida", "Quick view"), icon: <Eye className="h-[18px] w-[18px]" />, onSelect: () => onPreview(list) },
  ];
  if (canEditCards) {
    items.push({ label: tx("Agregar cartas", "Add cards"), icon: <Plus className="h-[18px] w-[18px]" />, onSelect: () => onAddCards(list) });
  }
  if (isMine && onShareAccess && !list.isCollection) {
    items.push({
      label: tx("Dar acceso", "Give access"),
      hint: tx("Invitar por correo", "Invite by email"),
      icon: <UserPlus className="h-[18px] w-[18px]" />,
      onSelect: () => onShareAccess(list),
    });
  }
  items.push({
    label: tx("Copiar enlace", "Copy link"),
    hint: list.isPublic ? undefined : tx("Privada", "Private"),
    icon: <Share2 className="h-[18px] w-[18px]" />,
    onSelect: () => onShare(list),
  });
  if (canEditSettings) {
    items.push({ label: tx("Editar", "Edit"), icon: <Pencil className="h-[18px] w-[18px]" />, onSelect: () => onEdit(list) });
  }
  if (!isMine && onLeave && !list.masterSetCode) {
    items.push({
      label: tx("Salir de la carpeta", "Leave folder"),
      tone: "danger",
      icon: <LogOut className="h-[18px] w-[18px]" />,
      onSelect: () => onLeave(list),
    });
  }
  if (isMine && list.isDeletable) {
    items.push({
      label: tx("Eliminar", "Delete"),
      tone: "danger",
      icon: <Trash2 className="h-[18px] w-[18px]" />,
      onSelect: () => onDelete(list),
    });
  }

  return {
    isMine,
    canEditCards,
    sharedBy,
    cardCount,
    value,
    purposeLabel: purposeLabelOf(list.purpose, lang),
    roleLabel: list.access ? roleLabelOf(list.access.role, lang, list.access.roleLabel) : undefined,
    items,
  };
}

/** Muestra de color de la carpeta con el ícono de carpeta encima. */
export function FolderSwatch({ color, className }: { color?: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl",
        color ? "text-white" : "bg-oh-gold-soft text-oh-gold-ink",
        className,
      )}
      style={color ? { backgroundColor: color } : undefined}
    >
      {color ? <span className="absolute inset-0 bg-gradient-to-br from-white/25 via-transparent to-black/15" /> : null}
      <FolderOpen className="relative h-[22px] w-[22px]" strokeWidth={2} />
    </span>
  );
}

export function VisibilityBadgeIcon({ isPublic }: { isPublic: boolean }) {
  return isPublic ? <Globe className="h-3 w-3" aria-hidden /> : <Lock className="h-3 w-3" aria-hidden />;
}

/** «de Ana · Editor» de una carpeta que me compartieron. */
export function SharedByLine({
  owner,
  roleLabel,
  className,
}: {
  owner: { name: string; image: string | null };
  roleLabel?: string;
  className?: string;
}) {
  const { tx } = useI18n();
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-oh-gold-ink", className)}>
      {owner.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={owner.image} alt="" className="h-4 w-4 shrink-0 rounded-full object-cover" />
      ) : null}
      <span className="truncate">
        {tx("de", "by")} <b className="font-semibold">{owner.name.split(" ")[0]}</b>
        {roleLabel ? ` · ${roleLabel}` : ""}
      </span>
    </span>
  );
}
