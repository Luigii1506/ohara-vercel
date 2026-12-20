"use client";

import React, { useState } from "react";
import {
  Lock,
  Globe,
  MoreHorizontal,
  Eye,
  Share2,
  Pencil,
  Trash2,
  UserPlus,
  LogOut,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { UserList } from "@/types";
import { getListPurposeLabel } from "@/lib/lists/purpose";

interface CollectionCardProps {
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
  formatCurrency: (
    value: number,
    currency?: string | null,
    listForCurrency?: UserList | null
  ) => string;
}

export const CollectionCard: React.FC<CollectionCardProps> = ({
  list,
  onView,
  onAddCards,
  onEdit,
  onShare,
  onDelete,
  onShareAccess,
  onLeave,
  onPreview,
  formatCurrency,
}) => {
  // Mía o compartida (lib/lists/access.ts): qué botones salen. El servidor lo vuelve a revisar.
  const role = list.access?.role ?? "OWNER";
  const isMine = role === "OWNER";
  const canEditCards = role === "OWNER" || role === "ADMIN" || role === "EDIT";
  const canEditSettings = role === "OWNER" || role === "ADMIN";
  const sharedBy = !isMine ? list.access?.owner ?? null : null;
  const [showMenu, setShowMenu] = useState(false);
  const runAndClose = (action: () => void) => {
    setShowMenu(false);
    action();
  };
  const cardCount = list._count?.cards || 0;
  const hasValue = list.totalValue !== undefined && list.totalValue > 0;
  const themeColor = list.color || "#3B82F6";

  return (
    <div className="bg-white rounded-lg border border-slate-200 hover:border-slate-300 hover:shadow-sm transition-all overflow-hidden">
      {/* Color strip at top */}
      <div className="h-1.5 w-full" style={{ backgroundColor: themeColor }} />
      
      {/* Main content */}
      <div 
        className="p-3 sm:p-4 cursor-pointer"
        onClick={() => onView(list)}
      >
        <div className="flex items-start justify-between gap-3">
          {/* Left: Color indicator + Info */}
          <div className="flex items-start gap-3 flex-1 min-w-0">
            {/* Color circle indicator */}
            <div 
              className="w-3 h-3 rounded-full flex-shrink-0 mt-1.5"
              style={{ backgroundColor: themeColor }}
            />

            {/* Info */}
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-slate-900 truncate text-base sm:text-lg">
                {list.name}
              </h3>
              
              <div className="flex items-center gap-2 sm:gap-3 mt-1 text-sm text-slate-500">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600">
                  {getListPurposeLabel(list.purpose)}
                </span>
                <span>{cardCount} cartas</span>
                {list.totalPages && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span>{list.totalPages} págs</span>
                  </>
                )}
              </div>

              {sharedBy ? (
                <div className="mt-2 flex w-fit max-w-full items-center gap-1.5 rounded-full bg-slate-50 py-0.5 pl-0.5 pr-2.5 text-xs text-slate-600 ring-1 ring-slate-200">
                  {sharedBy.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={sharedBy.image} alt="" className="h-5 w-5 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold uppercase text-slate-600">
                      {sharedBy.name.slice(0, 1)}
                    </span>
                  )}
                  <span className="truncate">
                    de <b className="font-semibold text-slate-800">{sharedBy.name.split(" ")[0]}</b> · {list.access?.roleLabel}
                  </span>
                </div>
              ) : null}

              {hasValue && (
                <p className="mt-2 text-base sm:text-lg font-bold text-slate-900">
                  {formatCurrency(list.totalValue!, list.currency, list)}
                </p>
              )}
            </div>
          </div>

          {/* Right: Visibility icon */}
          <div className="flex-shrink-0">
            {list.isPublic ? (
              <Globe className="w-4 h-4 text-emerald-500" />
            ) : (
              <Lock className="w-4 h-4 text-slate-400" />
            )}
          </div>
        </div>
      </div>

      {/* Actions footer */}
      <div className="px-3 sm:px-4 pb-3 flex items-center gap-2">
        <button
          onClick={() => onView(list)}
          className="flex-1 h-9 sm:h-10 rounded-md text-sm font-medium text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: themeColor }}
        >
          Ver
        </button>
        {canEditCards ? (
          <button
            onClick={() => onAddCards(list)}
            className="flex-1 h-9 sm:h-10 rounded-md text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
          >
            Agregar
          </button>
        ) : null}
        {/* Popover (portal): no lo recorta el overflow-hidden de la tarjeta. */}
        <Popover open={showMenu} onOpenChange={setShowMenu}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Más opciones"
              onClick={(e) => e.stopPropagation()}
              className="w-9 sm:w-10 h-9 sm:h-10 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 data-[state=open]:bg-slate-100 data-[state=open]:text-slate-700 transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            side="top"
            sideOffset={6}
            collisionPadding={12}
            className="w-52 p-1.5 rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div role="menu" className="flex flex-col">
              <MenuItem
                icon={Eye}
                label="Vista rápida"
                onSelect={() => runAndClose(() => onPreview(list))}
              />
              {isMine && onShareAccess && !list.isCollection ? (
                <MenuItem
                  icon={UserPlus}
                  label="Dar acceso"
                  hint="Invitar"
                  onSelect={() => runAndClose(() => onShareAccess(list))}
                />
              ) : null}
              <MenuItem
                icon={Share2}
                label="Copiar enlace"
                hint={list.isPublic ? undefined : "Privada"}
                onSelect={() => runAndClose(() => onShare(list))}
              />
              {canEditSettings ? (
                <MenuItem
                  icon={Pencil}
                  label="Editar"
                  onSelect={() => runAndClose(() => onEdit(list))}
                />
              ) : null}
              {!isMine && onLeave && !list.masterSetCode ? (
                <>
                  <div className="my-1 h-px bg-slate-100" />
                  <MenuItem
                    icon={LogOut}
                    label="Salir de la carpeta"
                    destructive
                    onSelect={() => runAndClose(() => onLeave(list))}
                  />
                </>
              ) : null}
              {isMine && list.isDeletable && (
                <>
                  <div className="my-1 h-px bg-slate-100" />
                  <MenuItem
                    icon={Trash2}
                    label="Eliminar"
                    destructive
                    onSelect={() => runAndClose(() => onDelete(list))}
                  />
                </>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
};

type MenuItemProps = {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint?: string;
  destructive?: boolean;
  onSelect: () => void;
};

const MenuItem = ({ icon: Icon, label, hint, destructive, onSelect }: MenuItemProps) => (
  <button
    type="button"
    role="menuitem"
    onClick={onSelect}
    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors focus:outline-none ${
      destructive
        ? "text-red-600 hover:bg-red-50 focus-visible:bg-red-50"
        : "text-slate-700 hover:bg-slate-100 focus-visible:bg-slate-100"
    }`}
  >
    <Icon className={`h-4 w-4 shrink-0 ${destructive ? "text-red-500" : "text-slate-400"}`} />
    <span className="flex-1">{label}</span>
    {hint ? (
      <span className="text-[11px] font-normal text-slate-400">{hint}</span>
    ) : null}
  </button>
);

export default CollectionCard;
