"use client";

import React, { useState, useEffect, Fragment, useRef, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpDown,
  MoreHorizontal,
  MousePointerClick,
  SlidersHorizontal,
  List,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  X,
  Minus,
  RefreshCw,
  Eye,
  Trash2,
  Package,
  AlertCircle,
  Layers,
  Share2,
  Download,
  Cog,
  AlertTriangle,
  Loader2,
  FilePlus2,
  Camera,
  FileText,
  Users,
  Move,
  UserCog,
  Palette,
} from "lucide-react";
import Link from "next/link";
import { toast } from "react-toastify";
import { useSession } from "next-auth/react";
import { CardWithCollectionData } from "@/types";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Dialog as HeadlessDialog,
  DialogPanel,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ActionMenu,
  Badge as OhBadge,
  Button as OhButton,
  Chip,
  DisplayTitle,
  EmptyState,
  Eyebrow,
  IconButton,
  ResponsiveModal,
  Segmented,
  Sheet,
  Skeleton,
  useIsDesktop,
} from "@/components/oh";
import { versionTag } from "@/components/card-list/CardTile";
import {
  ConfirmAddButton,
  PICK_GRID,
  PendingBar,
  PendingPanel,
  PendingRow,
  PendingSheet,
  PickTile,
} from "@/components/lists/add-cards/AddCardsPieces";
import CardModal from "@/components/CardModal";
import { useI18n } from "@/components/i18n/I18nProvider";
import DonModal from "@/components/DonModal";
import { useAllCards } from "@/hooks/useCards";
import { useQueryClient } from "@tanstack/react-query";
import { useCardStore } from "@/store/cardStore";
import type { CardsFilters } from "@/lib/cards/types";
import { BookFlipContainer } from "@/components/folder";
import { GridCard } from "@/components/folder/types";
import { useFolderDimensions } from "@/hooks/useFolderDimensions";
import { convertForListDisplay } from "@/lib/lists/currency";
import {
  PRICE_SOURCES,
  listRate,
  minPriceOf,
  usdForTotals,
  normalizePriceSource,
  salePrice,
  tcgPrice,
  type ListPriceSource,
  type ListPricing,
  type PricedListCard,
} from "@/lib/lists/pricing";
import { SalePricingDrawer, type SalePricingStats } from "@/components/lists/SalePricingDrawer";
import { SalePriceMenu } from "@/components/lists/SalePriceMenu";
import { pricingStatsFor } from "@/lib/lists/pricingStats";
import { SalePriceContext } from "@/components/folder/SalePriceContext";
import SearchFilters from "@/components/home/SearchFilters";
import DropdownSearch from "@/components/DropdownSearch";
import FiltersSidebar from "@/components/FiltersSidebar";
import MobileFiltersDrawer from "@/components/deckbuilder/MobileFiltersDrawer";
import ViewSwitch from "@/components/ViewSwitch";
import { Option } from "@/components/MultiSelect";
import { useRegion } from "@/components/region/RegionProvider";
import FAB from "@/components/Fab";
import StoreCard from "@/components/StoreCard";
import { DON_CATEGORY, setOptions } from "@/helpers/constants";
import { highlightText } from "@/helpers/functions";
import { rarityFormatter } from "@/helpers/formatters";
import {
  sortByCollectionOrder,
  compareByVariantThenCollectionOrder,
} from "@/lib/cards/sort";
import LazyImage from "@/components/LazyImage";
import {
  matchesCardCode,
  baseCardMatches,
  getFilteredAlternates,
  cardMatchesActiveFilters,
} from "@/lib/cardFilters";
import { clientSearchOf } from "@/lib/cards/setQuery";
import { SnapshotsDrawer } from "@/components/lists/snapshots";
import { CollectionReportDrawer } from "@/components/lists/report";
import {
  ConsignorPicker,
  ConsignmentReportDrawer,
  ConsignorManagerDrawer,
  type Consignor,
} from "@/components/lists/consignors";

const NO_COUNTER_LABEL = "No counter";
const NO_TRIGGER_LABEL = "No trigger";

const sortOptions: Option[] = [
  { value: "Most variants", label: "Most variants" },
  { value: "Less variants", label: "Less variant" },
  { value: "Ascending code", label: "Ascending code" },
  { value: "Descending code", label: "Descending code" },
];

interface UserList {
  id: number;
  name: string;
  description: string | null;
  userId?: number;
  isOrdered: boolean;
  isCollection: boolean;
  purpose?: "GENERAL" | "INVENTORY" | "PERSONAL_COLLECTION";
  maxRows: number | null;
  maxColumns: number | null;
  totalPages: number;
  color: string | null;
  displayCurrency?: string | null;
  exchangeRate?: number | string | null;
  exchangeRateAuto?: boolean;
  priceSource?: string | null;
  minPrice?: number | string | null;
  blendCondition?: string | null;
  blendUpdatedAt?: string | null;
}

interface SimpleListCard {
  card: CardWithCollectionData;
  quantity: number;
  customPrice?: number | string | null;
  customCurrency?: string | null;
  blendPrice?: number | string | null;
  isSold?: boolean;
  isMissing?: boolean;
}

// Un ítem del carrito del modal "Agregar cartas": una carta o un sleeve.
// Es un solo arreglo (no dos separados) para preservar el ORDEN en que el
// usuario los fue agregando — ese orden es el que se respeta al colocarlos.
type CartItem =
  | { kind: "card"; card: CardWithCollectionData; quantity: number }
  | { kind: "sleeve"; id: number; name: string; imageUrl: string; quantity: number };

interface OrderedListChange {
  id: string;
  type: "add" | "remove" | "change";
  position: { page: number; row: number; column: number };
  card?: CardWithCollectionData;
  previousCard?: any;
}

// Menú "Opciones" de la carpeta/lista: un solo componente reusado en las 4
// variantes de header (desktop/mobile × carpeta/lista simple) en vez de que
// cada una repita sus propios botones sueltos.
// Noir & Oro: hoja de acciones en celular, menú desplegable en escritorio.
const FolderOptionsMenu = ({
  listId,
  router,
  onExportCsv,
  onExportZip,
  zipLoading,
  onDeleteClick,
  onRefresh,
  isRefreshing,
  pageTools,
  onOpenSnapshots,
  onOpenReport,
  onOpenConsignmentReport,
  onOpenConsignorManager,
  onToggleMoveMode,
  isMoveModeActive,
  onToggleAssignMode,
  isAssignModeActive,
  variant = "labeled",
}: {
  listId: string;
  router: any;
  onExportCsv: () => void;
  /** Solo admin. */
  onExportZip?: () => void;
  zipLoading: boolean;
  onDeleteClick: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  /** Solo para carpetas (isOrdered): ir a una página + insertar página en blanco. */
  pageTools?: {
    jumpToPageInput: string;
    onJumpToPageInputChange: (value: string) => void;
    onJumpToPage: () => void;
    onInsertPage: () => void;
    canInsertPage: boolean;
  };
  /** Dueño y no-Colección — misma regla que /lists/[id]. */
  onOpenSnapshots?: () => void;
  /** Solo admin — misma regla que /lists/[id]. */
  onOpenReport?: () => void;
  /** Solo admin — reporte de venta agrupado por consignatario. */
  onOpenConsignmentReport?: () => void;
  /** Solo admin — panel para ver/gestionar consignatarios (color, totales, desligar, eliminar). */
  onOpenConsignorManager?: () => void;
  /** Solo dueño, solo carpetas (isOrdered): activa/cancela el modo mover. */
  onToggleMoveMode?: () => void;
  isMoveModeActive?: boolean;
  /** Solo admin, solo carpetas (isOrdered): activa/cancela el modo asignar. */
  onToggleAssignMode?: () => void;
  isAssignModeActive?: boolean;
  variant?: "labeled" | "icon";
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const desktop = useIsDesktop();
  const { tx } = useI18n();

  const items: Array<{
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
    /** Modo prendido (mover / asignar): se pinta en oro. */
    active?: boolean;
    disabled?: boolean;
  }> = [
    {
      label: tx("Ver lista", "View list"),
      icon: <Eye className="h-4 w-4" />,
      onClick: () => router.push(`/lists/${listId}`),
    },
    {
      label: tx("Configurar", "Settings"),
      icon: <Cog className="h-4 w-4" />,
      onClick: () => router.push(`/lists/${listId}/edit`),
    },
    {
      label: tx("Compartir", "Share"),
      icon: <Share2 className="h-4 w-4" />,
      onClick: () => {
        const url = window.location.href.replace("/add-cards", "");
        navigator.clipboard.writeText(url);
        toast.success(tx("Enlace copiado", "Link copied"));
      },
    },
    ...(onRefresh
      ? [
          {
            label: isRefreshing ? tx("Actualizando…", "Updating…") : tx("Actualizar cartas", "Update cards"),
            icon: isRefreshing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            ),
            onClick: onRefresh,
            disabled: isRefreshing,
          },
        ]
      : []),
    {
      label: tx("Exportar CSV", "Export CSV"),
      icon: <Download className="h-4 w-4" />,
      onClick: onExportCsv,
    },
    ...(onExportZip
      ? [
          {
            label: zipLoading ? tx("Generando ZIP…", "Generating ZIP…") : tx("Imágenes ZIP", "Images ZIP"),
            icon: zipLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            ),
            onClick: onExportZip,
            disabled: zipLoading,
          },
        ]
      : []),
    ...(onOpenReport
      ? [
          {
            label: tx("Generar reporte", "Generate report"),
            icon: <FileText className="h-4 w-4" />,
            onClick: onOpenReport,
          },
        ]
      : []),
    ...(onOpenSnapshots
      ? [
          {
            label: "Snapshots",
            icon: <Camera className="h-4 w-4" />,
            onClick: onOpenSnapshots,
          },
        ]
      : []),
    ...(onOpenConsignmentReport
      ? [
          {
            label: tx("Reporte de consignación", "Consignment report"),
            icon: <Users className="h-4 w-4" />,
            onClick: onOpenConsignmentReport,
          },
        ]
      : []),
    ...(onOpenConsignorManager
      ? [
          {
            label: tx("Consignatarios", "Consignors"),
            icon: <Palette className="h-4 w-4" />,
            onClick: onOpenConsignorManager,
          },
        ]
      : []),
    ...(onToggleMoveMode
      ? [
          {
            label: isMoveModeActive ? tx("Cancelar modo mover", "Cancel move mode") : tx("Modo mover", "Move mode"),
            icon: <Move className="h-4 w-4" />,
            onClick: onToggleMoveMode,
            active: isMoveModeActive,
          },
        ]
      : []),
    ...(onToggleAssignMode
      ? [
          {
            label: isAssignModeActive
              ? tx("Cancelar modo asignar", "Cancel assign mode")
              : tx("Modo asignar consignatario", "Assign consignor mode"),
            icon: <UserCog className="h-4 w-4" />,
            onClick: onToggleAssignMode,
            active: isAssignModeActive,
          },
        ]
      : []),
  ];

  const run = (item: (typeof items)[number]) => {
    if (item.disabled) return;
    item.onClick();
    setIsOpen(false);
  };

  // Fila: escritorio = compacta; celular = 56 px con el ícono en su cajita.
  const rowClass = (tone: "default" | "active" | "danger", disabled?: boolean) =>
    cn(
      "oh-press flex w-full items-center text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oh-gold",
      desktop
        ? "gap-3 rounded-xl px-3 py-2.5 text-sm font-medium"
        : "min-h-14 gap-4 rounded-oh-card px-3 text-base font-semibold",
      tone === "active" && "bg-oh-gold-soft text-oh-gold-ink",
      tone === "danger" && "text-oh-live hover:bg-oh-live-soft",
      tone === "default" && "text-oh-ink hover:bg-oh-muted",
      disabled ? "cursor-not-allowed opacity-45" : "cursor-pointer"
    );
  const iconOf = (icon: React.ReactNode) =>
    desktop ? (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center opacity-80">{icon}</span>
    ) : (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oh-muted">{icon}</span>
    );

  const body = (
    <div className="flex flex-col gap-0.5">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          disabled={item.disabled}
          onClick={() => run(item)}
          className={rowClass(item.active ? "active" : "default", item.disabled)}
        >
          {iconOf(item.icon)}
          <span className="min-w-0 truncate">{item.label}</span>
        </button>
      ))}

      {pageTools && (
        <>
          <div className="my-1 border-t border-oh-border" />
          <div className="flex flex-col gap-1.5 px-3 py-2">
            <label className="text-xs font-semibold text-oh-subtle">
              {tx("Ir a la página", "Go to page")}
            </label>
            <div className="flex items-center gap-2">
              <input
                value={pageTools.jumpToPageInput}
                onChange={(e) => pageTools.onJumpToPageInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") pageTools.onJumpToPage();
                }}
                placeholder={tx("Página #", "Page #")}
                inputMode="numeric"
                className={cn(OH_INPUT, desktop && "h-9 text-sm")}
              />
              <OhButton
                onClick={pageTools.onJumpToPage}
                variant="secondary"
                size="sm"
                className={cn("shrink-0", !desktop && "h-12 px-5 text-[15px]")}
              >
                {tx("Ir", "Go")}
              </OhButton>
            </div>
          </div>
          {pageTools.canInsertPage && (
            <button
              type="button"
              onClick={() => {
                pageTools.onInsertPage();
                setIsOpen(false);
              }}
              className={rowClass("default")}
            >
              {iconOf(<FilePlus2 className="h-4 w-4" />)}
              <span>{tx("Insertar página en blanco", "Insert blank page")}</span>
            </button>
          )}
        </>
      )}

      <div className="my-1 border-t border-oh-border" />
      <button
        type="button"
        onClick={() => {
          onDeleteClick();
          setIsOpen(false);
        }}
        className={rowClass("danger")}
      >
        {iconOf(<Trash2 className="h-4 w-4" />)}
        <span>{tx("Eliminar", "Delete")}</span>
      </button>
    </div>
  );

  const trigger = (onClick?: () => void) =>
    variant === "icon" ? (
      <IconButton aria-label={tx("Opciones", "Options")} title={tx("Opciones", "Options")} onClick={onClick}>
        <MoreHorizontal className="h-5 w-5" aria-hidden />
      </IconButton>
    ) : (
      <OhButton variant="secondary" onClick={onClick}>
        {tx("Opciones", "Options")}
        <MoreHorizontal className="h-5 w-5" aria-hidden />
      </OhButton>
    );

  if (!desktop) {
    return (
      <>
        {trigger(() => setIsOpen(true))}
        <Sheet open={isOpen} onOpenChange={setIsOpen} title={tx("Opciones", "Options")}>
          {body}
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>{trigger()}</PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="oh-fade w-64 rounded-oh-card border-oh-border bg-oh-raised p-1.5 font-oh-sans text-oh-ink shadow-oh-pop"
      >
        {body}
      </PopoverContent>
    </Popover>
  );
};

/** Input Noir & Oro (píldora, 16 px para que iOS no haga zoom). */
const OH_INPUT =
  "h-12 w-full min-w-0 flex-1 rounded-oh-control border border-oh-border bg-oh-surface px-4 text-base text-oh-ink outline-none placeholder:text-oh-subtle focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30 disabled:opacity-60";

const OH_CHIP =
  "oh-press inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-oh-control border px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold";

// Botón de filtros: una píldora «Filtros» (con contador, en oro si hay
// filtros) y, pegada, «Quitar filtros» solo cuando hay filtros activos.
const FiltersButton = ({
  totalFilters,
  onOpenFilters,
  isTouchable,
  onClearFilters,
}: {
  totalFilters: number;
  onOpenFilters: () => void;
  isTouchable: boolean;
  onClearFilters: () => void;
}) => {
  const { tx } = useI18n();
  return (
    <>
      <button
        type="button"
        onClick={onOpenFilters}
        aria-pressed={totalFilters > 0}
        className={cn(
          OH_CHIP,
          totalFilters > 0
            ? "border-transparent bg-oh-primary text-oh-on-primary"
            : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30"
        )}
        title={tx("Filtros", "Filters")}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden />
        {tx("Filtros", "Filters")}
        {totalFilters > 0 && (
          <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-oh-primary px-1.5 font-oh-mono text-[11px] tabular-nums text-oh-on-primary">
            {totalFilters}
          </span>
        )}
      </button>
      {isTouchable && (
        <Chip
          onClick={onClearFilters}
          aria-label={tx("Quitar todos los filtros", "Remove all filters")}
          title={tx("Limpiar filtros", "Clear filters")}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
          {tx("Quitar filtros", "Clear filters")}
        </Chip>
      )}
    </>
  );
};

// Delete List Modal Component — hoja en celular, diálogo en escritorio.
const DeleteListModal = ({
  list,
  isOpen,
  setIsOpen,
  onConfirm,
  isDeleting,
}: {
  list: UserList | null;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  onConfirm: () => void;
  isDeleting: boolean;
}) => {
  const [confirmText, setConfirmText] = useState("");
  const { tx } = useI18n();

  const handleConfirm = () => {
    if (confirmText === list?.name) {
      onConfirm();
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setConfirmText("");
    }
  }, [isOpen]);

  if (!list) return null;

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={setIsOpen}
      title={tx("Eliminar Lista", "Delete List")}
      description={tx("Esta acción no se puede deshacer", "This action can't be undone")}
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <OhButton
            variant="secondary"
            onClick={() => setIsOpen(false)}
            disabled={isDeleting}
          >
            {tx("Cancelar", "Cancel")}
          </OhButton>
          <OhButton
            variant="danger"
            onClick={handleConfirm}
            disabled={confirmText !== list.name || isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                {tx("Eliminando...", "Deleting...")}
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" aria-hidden />
                {tx("Eliminar Definitivamente", "Delete Permanently")}
              </>
            )}
          </OhButton>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 rounded-oh-card bg-oh-live-soft p-4">
          <h4 className="flex items-center gap-2 font-semibold text-oh-live">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            {tx("¿Qué se eliminará?", "What will be deleted?")}
          </h4>
          <ul className="flex flex-col gap-1 text-sm text-oh-ink">
            <li>
              • {tx("La lista", "The list")} "<span className="font-semibold">{list.name}</span>"
            </li>
            <li>• {tx("Todas las cartas de la lista", "All the cards in the list")}</li>
            {list.isOrdered && (
              <li>
                • {tx("Configuración de páginas", "Page layout")} (
                <span className="font-oh-mono tabular-nums">
                  {list.maxRows}×{list.maxColumns}
                </span>
                )
              </li>
            )}
            <li>• {tx("Descripción y metadatos", "Description and metadata")}</li>
          </ul>
        </div>

        <label className="flex flex-col gap-2 text-sm font-semibold text-oh-ink">
          {tx("Para confirmar, escribe el nombre de la lista:", "To confirm, type the list name:")}
          <input
            type="text"
            placeholder={tx(`Escribe "${list.name}" para confirmar`, `Type “${list.name}” to confirm`)}
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            className={cn(OH_INPUT, "font-normal")}
            disabled={isDeleting}
            autoComplete="off"
          />
        </label>
        {confirmText && confirmText !== list.name && (
          <p className="-mt-2 text-sm text-oh-live">{tx("El nombre no coincide", "The name doesn't match")}</p>
        )}
      </div>
    </ResponsiveModal>
  );
};

interface DraggedCard {
  card: CardWithCollectionData;
  sourceType: "sidebar" | "grid";
  sourcePosition?: { page: number; row: number; column: number };
}

const AddCardsPage = () => {
  const params = (useParams() ?? {}) as Record<string, string>;
  const router = useRouter();
  const listId = params.id as string;
  const { region } = useRegion();
  const { tx, locale, lang } = useI18n();

  // Core state
  const [list, setList] = useState<UserList | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOwnerFromApi, setIsOwnerFromApi] = useState<boolean | null>(null);
  const [availableCards, setAvailableCards] = useState<
    CardWithCollectionData[]
  >([]);
  const [currentPage, setCurrentPage] = useState(0); // Sync with BookFlipContainer initial state
  const currentPageRef = useRef(0);

  const [simpleListCards, setSimpleListCards] = useState<SimpleListCard[]>([]);
  const [zipLoading, setZipLoading] = useState(false);
  const [pendingChanges, setPendingChanges] = useState<OrderedListChange[]>([]);
  const [existingCards, setExistingCards] = useState<any>({});
  const existingCardsRef = useRef(existingCards);
  const [draggedCard, setDraggedCard] = useState<DraggedCard | null>(null);
  const [dragOverPosition, setDragOverPosition] = useState<{
    page: number;
    row: number;
    column: number;
  } | null>(null);
  // Cartas "levantadas" para mover (tap-to-move o drag-and-drop), en el
  // orden en que se seleccionaron. Una sola carta se mueve/intercambia con
  // el destino; varias se acomodan en orden a partir del destino, saltando
  // casillas ya ocupadas por otras cartas.
  const [movingCards, setMovingCards] = useState<
    Array<{
      card: CardWithCollectionData;
      listCardId: number;
      from: { page: number; row: number; column: number };
    }>
  >([]);
  // Set de ids de FILA (UserListCard.id), no de catálogo — una misma carta
  // puede repetirse varias veces en la carpeta, así que identificar la
  // selección por id de catálogo resaltaría TODAS las copias a la vez.
  const movingCardIds = useMemo(
    () => new Set(movingCards.map((m) => String(m.listCardId))),
    [movingCards]
  );
  // Set aparte, por id de catálogo, solo para resaltar en el sidebar de
  // búsqueda la carta equivalente a la(s) que se están moviendo.
  const movingCatalogCardIds = useMemo(
    () => new Set(movingCards.map((m) => m.card.id)),
    [movingCards]
  );
  // Modo "Insertar": al tocar la casilla destino, las cartas seleccionadas
  // ocupan esa casilla en adelante y TODO lo que ya estaba ahí (y lo que
  // viene después en la carpeta) se recorre exactamente N posiciones para
  // hacerles espacio — a diferencia del modo normal, que solo rellena
  // huecos vacíos sin tocar cartas existentes. Pensado para reemplazar de
  // golpe una hoja completa sin tener que vaciarla primero. Se apaga solo
  // después de cada uso para evitar recorrer cartas por accidente.
  const [insertMode, setInsertMode] = useState(false);
  // Modo explícito de qué se está armando con la selección múltiple: mover
  // (con un paso previo de elegir destino) o asignar a un consignatario
  // (sin destino, se resuelve directo con el picker). null = navegación
  // normal, tocar una carta abre el visor de imagen.
  const [selectMode, setSelectMode] = useState<"move" | "assign" | null>(null);
  // Dentro de selectMode "move": false = tocar cartas las agrega/quita de la
  // cola; true = ya se armó la cola y el siguiente toque en una casilla es
  // el destino (igual que antes se comportaba movingCards.length > 0).
  const [isChoosingDestination, setIsChoosingDestination] = useState(false);
  // Qué debe hacer un tap sobre una carta AHORA MISMO, para CardGrid.
  const cardTapMode: "move-select" | "move-place" | "assign-select" | null =
    selectMode === "move"
      ? isChoosingDestination
        ? "move-place"
        : "move-select"
      : selectMode === "assign"
      ? "assign-select"
      : null;

  // 🎴 Backcard state - Almacena las posiciones que tienen imagen de backcard,
  // mapeadas a la URL de imagen de sleeve elegida (null = reverso genérico).
  const [backcardPositions, setBackcardPositions] = useState<
    Map<string, string | null>
  >(new Map());

  // List/Folder state
  const [windowSize, setWindowSize] = useState({ width: 1920, height: 1080 });
  const [shareUrl, setShareUrl] = useState("");

  // Drag and drop state
  const [selectedCard, setSelectedCard] =
    useState<CardWithCollectionData | null>(null);
  const [showCardModal, setShowCardModal] = useState(false);
  const [alternatesCards, setAlternatesCards] = useState<
    CardWithCollectionData[]
  >([]);
  const addQueueRef = useRef<
    Map<
      string,
      { cardId: number | string; page: number; row: number; column: number }
    >
  >(new Map());
  const pendingDeleteRef = useRef<Map<string, number>>(new Map());
  const addFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const addSaveInFlightRef = useRef(false);
  const addFlushRequestedRef = useRef(false);

  // Mobile card selection modal
  const [showMobileCardModal, setShowMobileCardModal] = useState(false);

  // Carrito del modal "Agregar cartas": cartas y sleeves mezclados, en el
  // orden en que se fueron agregando. Se acomodan desde `targetPosition` en
  // ese mismo orden, saltando casillas ocupadas.
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  // Celular: hoja con la lista de «N por agregar» (solo se ve; no cambia el carrito).
  const [showPendingSheet, setShowPendingSheet] = useState(false);
  useEffect(() => {
    if (!showMobileCardModal || cartItems.length === 0) setShowPendingSheet(false);
  }, [showMobileCardModal, cartItems.length]);
  const [isAddingBatch, setIsAddingBatch] = useState(false);
  // Pestañas del modal de Agregar cartas: Cartas individuales / Sets / Sleeves.
  const [addModalTab, setAddModalTab] = useState<"cards" | "sets" | "sleeves">(
    "cards"
  );
  const [setsTabQuery, setSetsTabQuery] = useState("");
  const [sleevesTabQuery, setSleevesTabQuery] = useState("");
  const [sleeveProducts, setSleeveProducts] = useState<
    Array<{ id: number; name: string; imageUrl: string | null }>
  >([]);
  const [isLoadingSleeves, setIsLoadingSleeves] = useState(false);
  const [isApplyingSleeve, setIsApplyingSleeve] = useState(false);

  // Mobile price drawer state
  const [priceDrawerOpen, setPriceDrawerOpen] = useState(false);
  const [priceDraft, setPriceDraft] = useState<{
    card: CardWithCollectionData;
    position?: { page: number; row: number; column: number };
    quantity: number;
    replaceCardId?: number;
  } | null>(null);
  const [priceInput, setPriceInput] = useState("");
  const [priceCurrency, setPriceCurrency] = useState("USD");
  const [isPriceSaving, setIsPriceSaving] = useState(false);

  // Delete modal states
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Position where user clicked to add a card (mobile)
  const [targetPosition, setTargetPosition] = useState<{
    page: number;
    row: number;
    column: number;
  } | null>(null);

  // Navigation functions from BookFlipContainer (like in page.tsx)
  const [navigationFunctions, setNavigationFunctions] = useState<{
    flipNext: () => void;
    flipPrev: () => void;
  } | null>(null);

  // Touch state for mobile navigation (like in page.tsx)
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(
    null
  );
  const [touchEnd, setTouchEnd] = useState<{ x: number; y: number } | null>(
    null
  );

  // Card-list style filters and view state
  const [search, setSearch] = useState("");
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSets, setSelectedSets] = useState<string[]>([]);
  const [selectedRarities, setSelectedRarities] = useState<string[]>([]);
  const [selectedCosts, setSelectedCosts] = useState<string[]>([]);
  const [selectedPower, setSelectedPower] = useState<string[]>([]);
  const [selectedAttributes, setSelectedAttributes] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedEffects, setSelectedEffects] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedCounter, setSelectedCounter] = useState<string>("");
  const [selectedTrigger, setSelectedTrigger] = useState<string>("");
  const [selectedSort, setSelectedSort] = useState<string>("");
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [selectedAltArts, setSelectedAltArts] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  // Estado independiente para el drawer de filtros en mobile DENTRO del
  // modal de Agregar cartas — antes compartía isModalOpen con el overlay de
  // filtros del panel de escritorio, así que abrir uno abría el otro.
  const [showAddCardsFiltersDrawer, setShowAddCardsFiltersDrawer] =
    useState(false);
  const [viewSelected, setViewSelected] = useState<
    "grid" | "list" | "alternate" | "text"
  >("list");
  const [showFab, setShowFab] = useState(false);
  const [visibleCount, setVisibleCount] = useState(50);
  const [showLargeImage, setShowLargeImage] = useState(false);
  const [isCardFetching, setIsCardFetching] = useState(false);
  const [baseCard, setBaseCard] = useState<CardWithCollectionData>();
  const [isOpen, setIsOpen] = useState(false);
  const simpleModalBaseCard = selectedCard ?? null;
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  // Precio de venta (lib/lists/pricing.ts): lo decide la carpeta (solo ADMIN). Un
  // admin que no es el dueño puede probar otro en su pantalla (previewSource).
  const [showPricing, setShowPricing] = useState(false);
  const [previewSource, setPreviewSource] = useState<ListPriceSource | null>(null);
  // Snapshots y Report: mismos drawers compartidos que usa /lists/[id], con
  // las mismas reglas de acceso (dueño+no-Colección / admin). "Ver" un
  // snapshot puntual desde aquí navega a /lists/[id]?snapshot=X en vez de
  // renderizarlo dentro de esta pantalla de edición — evita mezclar "estoy
  // viendo una foto congelada" con "estoy editando en vivo".
  const [showSnapshotsDrawer, setShowSnapshotsDrawer] = useState(false);
  const [showReportDrawer, setShowReportDrawer] = useState(false);
  const [showConsignmentReport, setShowConsignmentReport] = useState(false);
  const [showConsignorManager, setShowConsignorManager] = useState(false);
  const goToSnapshot = (snapshotId: number | null) => {
    if (snapshotId != null) router.push(`/lists/${listId}?snapshot=${snapshotId}`);
  };

  // Tras asignar un consignatario a las cartas seleccionadas, reflejamos el
  // cambio en el estado local (para que el badge se vea sin refetch) y
  // cerramos la selección múltiple.
  const handleConsignorAssigned = (
    assignedListCardIds: number[],
    consignor: Consignor | null
  ) => {
    const idSet = new Set(assignedListCardIds);
    updateExistingCards((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((key) => {
        if (next[key]?.id != null && idSet.has(next[key].id)) {
          next[key] = { ...next[key], consignor, consignorId: consignor?.id ?? null };
        }
      });
      return next;
    });
    cancelMovingCards();
  };

  // Quita el consignatario de UNA sola carta puntual, desde el menú
  // "Opciones" de esa carta (por si te equivocaste al asignar) — no borra
  // la carta, solo desliga el vínculo; queda como "Yo".
  const handleUnassignConsignor = async (entry: {
    card: CardWithCollectionData;
    listCard: any;
  }) => {
    if (!list || !entry.listCard?.id) return;
    try {
      const res = await fetch(`/api/lists/${listId}/cards/assign-consignor`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listCardIds: [entry.listCard.id], consignorId: null }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || tx("Error al quitar el consignatario", "Couldn't remove the consignor"));
      }
      updateExistingCards((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((key) => {
          if (next[key]?.id === entry.listCard.id) {
            next[key] = { ...next[key], consignor: null, consignorId: null };
          }
        });
        return next;
      });
      toast.success(tx("Consignatario quitado — esta carta vuelve a ser tuya", "Consignor removed — this card is yours again"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx("Error al quitar el consignatario", "Couldn't remove the consignor"));
    }
  };

  // Refleja en la grilla, sin refetch, un cambio de nombre/color hecho desde
  // el panel de gestión de consignatarios (para que el anillo de color y el
  // nombre en las cartas ya asignadas se actualicen al instante).
  const handleConsignorUpdatedInGrid = (consignor: {
    id: number;
    name: string;
    color: string | null;
  }) => {
    updateExistingCards((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((key) => {
        if (next[key]?.consignorId === consignor.id) {
          next[key] = {
            ...next[key],
            consignor: { ...next[key].consignor, ...consignor },
          };
        }
      });
      return next;
    });
  };

  // Tras desligar TODAS las cartas de un consignatario en esta carpeta (o
  // eliminarlo por completo) desde el panel de gestión, sus cartas locales
  // vuelven a contar como "Yo" sin necesidad de refetch.
  const handleConsignorClearedFromFolder = (consignorId: number) => {
    updateExistingCards((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((key) => {
        if (next[key]?.consignorId === consignorId) {
          next[key] = { ...next[key], consignor: null, consignorId: null };
        }
      });
      return next;
    });
  };

  const isSimpleModalDon = simpleModalBaseCard?.category === DON_CATEGORY;
  const primaryModalBaseCard =
    baseCard ?? simpleModalBaseCard ?? undefined;
  const isPrimaryModalDon =
    primaryModalBaseCard?.category === DON_CATEGORY;
  const primaryModalKey = `${isPrimaryModalDon ? "don" : "card"}-${
    primaryModalBaseCard?.id ?? "modal"
  }`;
  const handleSelectedCardChange = (card: CardWithCollectionData) => {
    setSelectedCard(card);
  };

  const [insertPageOpen, setInsertPageOpen] = useState(false);
  const [insertAfterPageInput, setInsertAfterPageInput] = useState("");
  const [isInsertingPage, setIsInsertingPage] = useState(false);
  const [jumpToPageInput, setJumpToPageInput] = useState("");

  const [priceEditOpen, setPriceEditOpen] = useState(false);
  const [priceEditCard, setPriceEditCard] =
    useState<CardWithCollectionData | null>(null);
  const [priceEditListCard, setPriceEditListCard] = useState<any>(null);
  const [priceEditInput, setPriceEditInput] = useState("");
  const [priceEditCurrency, setPriceEditCurrency] = useState("USD");
  const [isPriceEditSaving, setIsPriceEditSaving] = useState(false);

  const [soldEditOpen, setSoldEditOpen] = useState(false);
  const [soldEditCard, setSoldEditCard] =
    useState<CardWithCollectionData | null>(null);
  const [soldEditListCard, setSoldEditListCard] = useState<any>(null);
  const [soldEditPriceInput, setSoldEditPriceInput] = useState("");
  const [isSoldEditSaving, setIsSoldEditSaving] = useState(false);

  // Refs for card-list functionality
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const mobileModalScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    existingCardsRef.current = existingCards;
  }, [existingCards]);

  // ✅ Obtener todas las cartas usando el mismo sistema que deckbuilder y proxies
  const cachedCards = useCardStore((state) => state.allCards);
  const setAllCards = useCardStore((state) => state.setAllCards);
  const isFullyLoaded = useCardStore((state) => state.isFullyLoaded);
  const setIsFullyLoaded = useCardStore((state) => state.setIsFullyLoaded);
  const allCardsSignatureRef = useRef<string | null>(null);

  // Filtros vacíos para traer TODAS las cartas
  // Búsqueda con debounce que se manda al SERVIDOR (misma búsqueda compuesta
  // estricta que /card-list: nombre + color + poder + rareza en AND).
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const fullQueryFilters = useMemo<CardsFilters>(
    () => ({ region, search: debouncedSearch.trim() || undefined }),
    [region, debouncedSearch]
  );

  const {
    data: allCardsData,
    isLoading: isLoadingAllCards,
    isFetching: isFetchingAllCards,
  } = useAllCards(fullQueryFilters, {
    includeRelations: true,
    includeAlternates: true,
    includeCounts: true,
  });

  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  // ✅ Guardar en Zustand cuando lleguen las cartas — SOLO sin búsqueda activa.
  // Este store es global (lo comparten /simulator, /admin/edit-card,
  // /admin/tcg-linker, ShopDeckBuilder) y esas pantallas asumen que contiene
  // el catálogo COMPLETO; si hay una búsqueda activa aquí, `allCardsData` es
  // el subconjunto filtrado por el servidor y NO debe pisar ese cache global.
  const hasActiveSearch = debouncedSearch.trim().length > 0;
  useEffect(() => {
    if (hasActiveSearch) return;
    if (!allCardsData) return;

    if (!allCardsData.length) {
      if (allCardsSignatureRef.current !== "empty") {
        allCardsSignatureRef.current = "empty";
        setAllCards([]);
      }
      return;
    }

    const firstCard = allCardsData[0];
    const lastCard = allCardsData[allCardsData.length - 1];

    const normalizeTimestamp = (value: Date | string | undefined) => {
      if (!value) return "";
      if (value instanceof Date) return value.getTime().toString();
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? String(value) : parsed.toString();
    };

    const signature = [
      allCardsData.length,
      firstCard?.id ?? "",
      lastCard?.id ?? "",
      normalizeTimestamp(firstCard?.updatedAt),
      normalizeTimestamp(lastCard?.updatedAt),
    ].join("-");

    if (allCardsSignatureRef.current !== signature) {
      allCardsSignatureRef.current = signature;
      setAllCards(allCardsData);
    }

    if (!isFetchingAllCards) {
      setIsFullyLoaded(true);
    }
  }, [allCardsData, hasActiveSearch, isFetchingAllCards, setAllCards, setIsFullyLoaded]);

  // ✅ Con búsqueda activa, usar el resultado del servidor (ya filtrado);
  // sin búsqueda, usar el catálogo completo cacheado si ya existe.
  const cards = hasActiveSearch
    ? allCardsData ?? []
    : cachedCards.length > 0
      ? cachedCards
      : allCardsData ?? [];
  const isLoading = isLoadingAllCards;

  // 🔄 Handle refresh with visual feedback
  const handleRefreshCards = async () => {
    if (isRefreshing) return; // Prevent multiple simultaneous refreshes

    setIsRefreshing(true);
    toast.info(tx("🔄 Actualizando cartas...", "🔄 Updating cards..."), {
      position: "top-right",
      autoClose: 1000,
    });

    try {
      queryClient.invalidateQueries({ queryKey: ["cards"] });
      toast.success(tx("✅ Cartas actualizadas correctamente!", "✅ Cards updated!"), {
        position: "top-right",
        autoClose: 2000,
      });
    } catch (error) {
      console.error("Error refreshing cards:", error);
      toast.error(tx("❌ Error al actualizar cartas", "❌ Couldn't update cards"), {
        position: "top-right",
        autoClose: 3000,
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  // Track if we already tried to refresh to prevent infinite loops
  const hasTriedRefresh = useRef(false);

  // Auto-navigate to first content page only on initial load (not on manual navigation)
  const hasUserNavigated = useRef(false);

  // useEffect(() => {
  //   // Auto-navigation disabled for proper synchronization with BookFlipContainer
  //   // Users now always start at page 0 (Interior Cover + Page 1)
  //   if (
  //     currentPage === 0 &&
  //     Object.keys(existingCards || {}).length > 0 &&
  //     !hasUserNavigated.current
  //   ) {
  //     setCurrentPage(0); // This would cause infinite loop
  //   }
  // }, [existingCards, currentPage]);

  // Use the shared hook for folder dimensions
  const folderDimensions = useFolderDimensions(
    list?.maxRows || 3,
    list?.maxColumns || 3,
    windowSize,
    false // TWO PAGE VIEW: Enable double page layout for editing
  );

  // Check if mobile
  const isMobile = windowSize.width < 768;

  // Window resize handler for responsive calculations (same as page.tsx)
  useEffect(() => {
    const handleResize = () => {
      setWindowSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    // Set initial size
    if (typeof window !== "undefined") {
      handleResize();
      window.addEventListener("resize", handleResize);
      return () => window.removeEventListener("resize", handleResize);
    }
  }, []);

  // Calculate max page based on actual content
  const getMaxUsedPage = () => {
    if (!existingCards || Object.keys(existingCards).length === 0) return 0;

    const pages = Object.keys(existingCards).map((key) => {
      const parts = key.split("-");
      return parseInt(parts[0]);
    });

    return Math.max(...pages, 0);
  };

  // Calculate dynamic max page: highest page with content + 1 (for adding new content)
  const getMaxNavigablePage = () => {
    const maxUsedPage = getMaxUsedPage();
    const hasPendingChanges = pendingChanges.some(
      (change) => change.position.page > maxUsedPage
    );

    // Allow navigation to:
    // - All pages with existing content
    // - One page beyond the highest used page (for adding new content)
    // - Any page with pending changes
    return Math.max(
      maxUsedPage + 1,
      hasPendingChanges
        ? Math.max(...pendingChanges.map((c) => c.position.page))
        : 0
    );
  };

  // Keyboard navigation for folders (same logic as page.tsx)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Only handle keyboard navigation for ordered lists (folders)
      if (!list || !list.isOrdered) return;

      // Don't handle if user is typing in an input field
      const activeElement = document.activeElement;
      if (
        activeElement &&
        (activeElement.tagName === "INPUT" ||
          activeElement.tagName === "TEXTAREA" ||
          activeElement.tagName === "SELECT" ||
          (activeElement as HTMLElement).contentEditable === "true")
      ) {
        return;
      }

      const maxNavigablePage = getMaxNavigablePage();
      const safePage = Math.max(0, Math.min(currentPage, maxNavigablePage));

      switch (event.key) {
        case "ArrowLeft":
          event.preventDefault();
          if (navigationFunctions && safePage > 0) {
            navigatePrev();
          }
          break;
        case "ArrowRight":
          event.preventDefault();
          if (navigationFunctions && safePage < maxNavigablePage) {
            navigateNext();
          }
          break;
        case "Home":
          event.preventDefault();
          hasUserNavigated.current = true; // Mark that user has manually navigated
          setCurrentPage(0); // Go to cover page
          break;
        case "End":
          event.preventDefault();
          hasUserNavigated.current = true; // Mark that user has manually navigated
          setCurrentPage(getMaxUsedPage()); // Go to last page with content
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [list, currentPage, existingCards, pendingChanges, navigationFunctions]);

  // Swipe detection functions (same logic as page.tsx)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (!list?.isOrdered || windowSize.width >= 768) return; // Only on mobile and folders

    const touch = e.touches[0];
    setTouchStart({ x: touch.clientX, y: touch.clientY });
    setTouchEnd(null);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStart || !list?.isOrdered || windowSize.width >= 768) return;

    const touch = e.touches[0];
    setTouchEnd({ x: touch.clientX, y: touch.clientY });
  };

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd || !list?.isOrdered || windowSize.width >= 768)
      return;

    const deltaX = touchStart.x - touchEnd.x;
    const deltaY = touchStart.y - touchEnd.y;
    const minSwipeDistance = 50; // Minimum distance for a valid swipe
    const maxVerticalDistance = 100; // Maximum vertical movement allowed

    // Check if it's a horizontal swipe (more horizontal than vertical movement)
    if (
      Math.abs(deltaX) > minSwipeDistance &&
      Math.abs(deltaX) > Math.abs(deltaY) &&
      Math.abs(deltaY) < maxVerticalDistance
    ) {
      const maxNavigablePage = getMaxNavigablePage();

      hasUserNavigated.current = true; // Mark that user has manually navigated

      if (deltaX > 0) {
        // Swipe left (go to next page)
        if (currentPage < maxNavigablePage) {
          setCurrentPage(currentPage + 1);
        }
      } else {
        // Swipe right (go to previous page)
        if (currentPage > 0) {
          setCurrentPage(currentPage - 1);
        }
      }
    }

    // Reset
    setTouchStart(null);
    setTouchEnd(null);
  };

  // Helper functions for mobile-aware navigation (same as page.tsx)
  const navigateNext = () => {
    if (!navigationFunctions) return;
    hasUserNavigated.current = true; // Mark that user has manually navigated
    navigationFunctions.flipNext(); // This now internally handles mobile vs desktop
  };

  const navigatePrev = () => {
    if (!navigationFunctions) return;
    hasUserNavigated.current = true; // Mark that user has manually navigated
    navigationFunctions.flipPrev(); // This now internally handles mobile vs desktop
  };

  // Helper functions for FolderContainer
  const createGrid = (pageCards: any[], pageNumber?: number): GridCard[][] => {
    const maxRows = list?.maxRows || 3;
    const maxColumns = list?.maxColumns || 3;
    const grid = Array(maxRows)
      .fill(null)
      .map(() => Array(maxColumns).fill(null));

    // Determinar el número de página: desde parámetro, desde primera carta, o página actual
    const currentPageNum = pageNumber || pageCards[0]?.page || currentPage;

    // Primero, colocar todas las cartas reales
    pageCards.forEach((listCard) => {
      if (!listCard || !listCard.card) return;
      const row = Math.max(0, Math.min((listCard.row || 1) - 1, maxRows - 1));
      const col = Math.max(
        0,
        Math.min((listCard.column || 1) - 1, maxColumns - 1)
      );

      // Convert to GridCard format
      const gridCard: GridCard = {
        card: listCard.card,
        isPending: listCard.isPending,
        change: listCard.change,
        existing: listCard.existing,
        quantity: listCard.quantity,
      };

      grid[row][col] = gridCard;
    });

    // 🎴 Luego, agregar posiciones con backcard donde no hay cartas
    for (let row = 0; row < maxRows; row++) {
      for (let col = 0; col < maxColumns; col++) {
        if (!grid[row][col]) {
          // Solo si la posición está vacía
          const positionKey = `${currentPageNum}-${row + 1}-${col + 1}`;

          if (backcardPositions.has(positionKey)) {
            // Crear un GridCard especial para backcard
            grid[row][col] = {
              card: null as any, // Será null pero con hasBackcard: true
              hasBackcard: true,
              backcardImageUrl: backcardPositions.get(positionKey) ?? null,
            };
          }
        }
      }
    }

    return grid;
  };

  const getCardsForPage = (pageNumber: number) => {
    if (pageNumber === 0) return []; // Cover page has no cards

    const cards: any[] = [];
    const maxRows = list?.maxRows || 3;
    const maxColumns = list?.maxColumns || 3;

    // Get all cards for this specific page
    for (let row = 1; row <= maxRows; row++) {
      for (let col = 1; col <= maxColumns; col++) {
        // Create the key for this position
        const key = `${pageNumber}-${row}-${col}`;
        const existingCard = existingCards[key];

        // Check for pending changes at this position
        const pendingChange = pendingChanges.find(
          (change) =>
            change.position.page === pageNumber &&
            change.position.row === row &&
            change.position.column === col
        );

        if (pendingChange) {
          cards.push({
            card: pendingChange.card!,
            page: pageNumber,
            row,
            column: col,
            isPending: true,
            change: pendingChange,
          });
        } else if (existingCard) {
          cards.push({
            card: existingCard.card,
            page: pageNumber,
            row,
            column: col,
            isPending: false,
            existing: existingCard,
          });
        }
      }
    }

    return cards;
  };

  useEffect(() => {
    if (cards && cards.length > 0) {
      setAvailableCards(cards);
      hasTriedRefresh.current = false; // Reset flag when cards are loaded successfully
    } else if (!hasTriedRefresh.current) {
      // Si no hay cartas cargadas y no hemos intentado refresh, forzar refresh
      hasTriedRefresh.current = true;
      queryClient.invalidateQueries({ queryKey: ["cards"] });
    }
  }, [cards, queryClient]);

  useEffect(() => {
    if (listId) {
      fetchList();
      fetchExistingCards();
      fetchBackcards(); // 🎴 Cargar backcards desde DB
      // Reset refresh flag when changing lists
      hasTriedRefresh.current = false;
    }
  }, [listId]);

  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = window.location.href.replace("/add-cards", "");
    setShareUrl(url);
  }, [listId]);

  const fetchList = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/lists/${listId}?limit=0`);
      if (response.ok) {
        const data = await response.json();
        setList(data.list || data); // Handle both data.list and data formats
        // Dueño o compartida con permiso de cartas (lib/lists/access.ts): aquí «dueño» = puede editar.
        if (data.access?.can) {
          setIsOwnerFromApi(Boolean(data.access.can.editCards));
        } else if (typeof data.isOwner === "boolean") {
          setIsOwnerFromApi(data.isOwner);
        }
      } else {
        toast.error(tx("Error al cargar la lista", "Couldn't load the list"));
      }
    } catch (error) {
      console.error("Error fetching list:", error);
      toast.error(tx("Error al cargar la lista", "Couldn't load the list"));
    } finally {
      setLoading(false);
    }
  };

  const fetchExistingCards = async () => {
    try {
      const response = await fetch(`/api/lists/${listId}?limit=0`);
      if (response.ok) {
        const data = await response.json();
        const list = data.list || data; // Handle both data.list and data formats
        const cardsMap: any = {};

        if (list.cards) {
          if (list.isOrdered) {
            // For ordered lists (folders), populate existingCards
            list.cards.forEach((listCard: any) => {
              const key = `${listCard.page}-${listCard.row}-${listCard.column}`;
              cardsMap[key] = listCard;
            });
            setExistingCards(cardsMap);
          } else {
            // For simple lists, populate simpleListCards
            const simpleCards: SimpleListCard[] = list.cards.map(
              (listCard: any) => ({
                card: listCard.card,
                quantity: listCard.quantity || 1,
                customPrice: listCard.customPrice ?? null,
                customCurrency: listCard.customCurrency ?? null,
              })
            );
            setSimpleListCards(simpleCards);
          }
        } else {
          // If no cards, set appropriate empty state
          if (list.isOrdered) {
            setExistingCards({});
          } else {
            setSimpleListCards([]);
          }
        }
      }
    } catch (error) {
      console.error("Error fetching existing cards:", error);
    }
  };

  // 📤 Exporta las cartas de la lista a CSV (Excel). Columnas: nombre, code,
  // region (US → "EN"), rareza, alterna, market/mid/diferencia (USD) y precio de
  // subasta sugerido en MXN (80% del market a 18 MXN/USD).
  const exportListToCsv = () => {
    const MXN_RATE = 18;
    const cards = (
      list?.isOrdered
        ? Object.values(existingCards).map((lc: any) => lc?.card)
        : simpleListCards.map((s) => s.card)
    ).filter(Boolean) as CardWithCollectionData[];

    if (!cards.length) {
      toast.info(tx("No hay cartas para exportar", "No cards to export"));
      return;
    }

    const num = (v: any) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };
    const regionOf = (r?: string | null) => (!r || r === "US" ? "EN" : r);
    // Región para el título TikTok (US → ENG).
    const regionTag = (r?: string | null) =>
      !r || r === "US" ? "ENG" : r.toUpperCase();
    // Tag de tipo para el título TikTok: solo las especiales que importan.
    // SEC/TR/SP salen de la rareza; Manga y AA del arte alterno (AA no es una
    // rareza, es "arte alterno"). Rarezas normales (C/UC/R/SR/L/PR) → sin tag.
    const typeTag = (c: any) => {
      const r = (c.rarity ?? "").toLowerCase().trim();
      const alt = (c.alternateArt ?? "").toLowerCase().trim();
      if (/secret|^sec$/.test(r)) return "SEC";
      if (/treasure|^tr$/.test(r)) return "TR";
      if (/special|^sp$|^spc$/.test(r)) return "SP";
      if (/manga/.test(alt)) return "Manga";
      if (alt) return "AA";
      return "";
    };
    // Título para copiar/pegar en TikTok: "(ENG) (SEC) OP01-120" o, sin tag
    // especial, "(ENG) OP01-120".
    const tiktokName = (c: any) => {
      const tag = typeTag(c);
      return `(${regionTag(c.region)})${tag ? ` (${tag})` : ""} ${
        c.code ?? ""
      }`.trim();
    };

    const esc = (val: any) => {
      const s = val === null || val === undefined ? "" : String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const headers = [
      "Nombre",
      "Code",
      "Region",
      "Rareza",
      "Alterna",
      "Market Price (USD)",
      "Mid Price (USD)",
      "Diferencia (USD)",
      "Listado Median (MXN)",
      "Subasta sugerida (MXN)",
    ];

    const rows = cards.map((c) => {
      const market = num(c.marketPrice);
      const mid = num((c as any).midPrice);
      const diff =
        market != null && mid != null
          ? Math.round((market - mid) * 100) / 100
          : "";
      const listedMedianMxn =
        mid != null ? Math.round(mid * MXN_RATE * 100) / 100 : "";
      // Subasta sugerida = 80% del MID price convertido a pesos.
      const suggestedMxn =
        mid != null ? Math.round(mid * MXN_RATE * 0.8 * 100) / 100 : "";
      return [
        tiktokName(c),
        c.code ?? "",
        regionOf(c.region),
        c.rarity ?? "",
        c.alternateArt ?? "",
        market ?? "",
        mid ?? "",
        diff,
        listedMedianMxn,
        suggestedMxn,
      ]
        .map(esc)
        .join(",");
    });

    const csv = "﻿" + [headers.map(esc).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `lista-${listId}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast.success(tx(`${cards.length} cartas exportadas`, `${cards.length} cards exported`));
  };

  // 🖼️ Descarga un ZIP con todas las imágenes de las cartas de la lista.
  const downloadImagesZip = async () => {
    if (zipLoading) return;
    setZipLoading(true);
    const toastId = toast.loading(tx("Generando ZIP de imágenes…", "Generating images ZIP…"));
    try {
      const res = await fetch(`/api/lists/${listId}/images-zip`);
      if (!res.ok) throw new Error("zip failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `lista-${listId}-imagenes.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.update(toastId, {
        render: tx("ZIP de imágenes listo", "Images ZIP ready"),
        type: "success",
        isLoading: false,
        autoClose: 2000,
      });
    } catch {
      toast.update(toastId, {
        render: tx("No se pudo generar el ZIP", "Couldn't generate the ZIP"),
        type: "error",
        isLoading: false,
        autoClose: 3000,
      });
    } finally {
      setZipLoading(false);
    }
  };

  // 🎴 Función para cargar backcards desde la base de datos
  const fetchBackcards = async () => {
    try {
      const response = await fetch(`/api/lists/${listId}/backcards`);
      if (response.ok) {
        const backcards = await response.json();
        // Convertir array de backcards a Map de posición -> imageUrl (o null)
        const backcardsMap = new Map<string, string | null>(
          backcards.map((b: any) => [
            `${b.page}-${b.row}-${b.column}`,
            b.imageUrl ?? null,
          ])
        );
        setBackcardPositions(backcardsMap);
      }
    } catch (error) {
      console.error("Error loading backcards:", error);
      // No mostrar error al usuario, los backcards son opcionales
    }
  };

  // Delete functions
  const handleDeleteClick = () => {
    if (list) {
      setDeleteModalOpen(true);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!list) return;

    setDeletingId(list.id);
    try {
      const response = await fetch(`/api/lists/${list.id}`, {
        method: "DELETE",
      });

      if (response.ok) {
        toast.success(tx("Lista eliminada exitosamente", "List deleted"));
        // Redirect to lists page after successful deletion
        router.push("/lists");
      } else {
        const error = await response.text();
        toast.error(tx(`Error al eliminar la lista: ${error}`, `Couldn't delete the list: ${error}`));
      }
    } catch (error) {
      console.error("Error deleting list:", error);
      toast.error(tx("Error al eliminar la lista", "Couldn't delete the list"));
    } finally {
      setDeletingId(null);
      setDeleteModalOpen(false);
    }
  };

  // Helper functions for card-list functionality
  const handleScrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    setVisibleCount(50);
  };

  const totalFilters =
    selectedColors?.length +
    selectedRarities?.length +
    selectedCategories?.length +
    (selectedCounter !== "" ? 1 : 0) +
    (selectedTrigger !== "" ? 1 : 0) +
    selectedEffects?.length +
    selectedTypes?.length +
    selectedSets?.length +
    selectedCosts?.length +
    selectedPower?.length +
    selectedAttributes?.length +
    selectedCodes?.length +
    selectedAltArts?.length;

  // Limpia todos los filtros de cartas de una vez (usado por FiltersButton
  // en el panel de escritorio y dentro del modal de Agregar cartas).
  const clearAllFilters = () => {
    setSelectedColors([]);
    setSelectedRarities([]);
    setSelectedCategories([]);
    setSelectedCounter("");
    setSelectedTrigger("");
    setSelectedEffects([]);
    setSelectedTypes([]);
    setSelectedSets([]);
    setSelectedCosts([]);
    setSelectedPower([]);
    setSelectedAttributes([]);
    setSelectedCodes([]);
    setSelectedAltArts([]);
  };

  // Estado actual del backcard en la casilla apuntada por el modal:
  // undefined = no hay backcard, null = reverso genérico (en blanco),
  // string = sleeve temático con esa imagen.
  const targetBackcardImageUrl = targetPosition
    ? backcardPositions.get(
        `${targetPosition.page}-${targetPosition.row}-${targetPosition.column}`
      )
    : undefined;

  // Vistas derivadas del carrito unificado, por tipo — el ORDEN real (el que
  // importa al confirmar) vive únicamente en `cartItems`.
  const cartCardItems = cartItems.filter(
    (i): i is Extract<CartItem, { kind: "card" }> => i.kind === "card"
  );
  const cartSleeveItems = cartItems.filter(
    (i): i is Extract<CartItem, { kind: "sleeve" }> => i.kind === "sleeve"
  );

  // Helper functions for price handling
  const getNumericPrice = (value: any) => {
    if (value === null || value === undefined || value === "") return null;
    const numberValue = typeof value === "number" ? value : Number(value);
    return Number.isFinite(numberValue) ? numberValue : null;
  };

  const activeSource: ListPriceSource = previewSource ?? normalizePriceSource(list?.priceSource);
  const pricing: ListPricing | null = list
    ? {
        priceSource: activeSource,
        minPrice: list.minPrice,
        displayCurrency: list.displayCurrency,
        exchangeRate: list.exchangeRate,
      }
    : null;

  /** Precio de TCGplayer de una carta suelta (sin fila de la carpeta), según el precio de venta. */
  const getCardPriceValue = (card: CardWithCollectionData) =>
    tcgPrice({ card: card as PricedListCard["card"] }, activeSource).price ??
    (card.alternates?.[0]
      ? tcgPrice({ card: card.alternates[0] as PricedListCard["card"] }, activeSource).price
      : null);

  /**
   * Precio de venta de una carta de la carpeta, en el número que espera
   * formatCurrency (el mínimo en pesos vuelve a USD con el tipo de cambio de la
   * carpeta para que se muestre exacto).
   */
  const saleValueOf = (listCard: any, settings: ListPricing | null = pricing): number | null => {
    if (!listCard?.card) return null;
    const sale = salePrice(listCard as PricedListCard, settings);
    if (sale.price === null) {
      // Sin precio en la carta: como antes, la primera alterna.
      return getNumericPrice(listCard.customPrice) ?? getCardPriceValue(listCard.card);
    }
    if (sale.from === "min" && sale.currency !== "USD") {
      const rate = listRate(settings);
      return rate ? sale.price / rate : sale.price;
    }
    return sale.price;
  };

  const getListCardPriceValue = (listCard: {
    customPrice?: number | string | null;
    card: CardWithCollectionData;
  }) => saleValueOf(listCard);

  const formatCurrency = (value: number, currency?: string | null) => {
    const sourceCurrency = currency || "USD";
    const { value: displayValue, currency: displayCurrencyCode } =
      sourceCurrency === "USD"
        ? convertForListDisplay(value, list)
        : { value, currency: sourceCurrency };

    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: displayCurrencyCode,
      minimumFractionDigits: 2,
    }).format(displayValue);
  };


  const isOwner =
    isOwnerFromApi ??
    (list &&
      session?.user?.id &&
      Number(session.user.id) === Number(list.userId));

  const openPriceEdit = (entry: {
    card: CardWithCollectionData;
    listCard: any;
  }) => {
    const initialCustomPrice = entry.listCard?.customPrice ?? null;
    const initialCurrency =
      entry.listCard?.customCurrency ??
      entry.card.priceCurrency ??
      "USD";
    setPriceEditCard(entry.card);
    setPriceEditListCard(entry.listCard);
    setPriceEditInput(
      initialCustomPrice !== null && initialCustomPrice !== undefined
        ? Number(initialCustomPrice).toFixed(2)
        : ""
    );
    setPriceEditCurrency(initialCurrency);
    setPriceEditOpen(true);
  };

  const openPriceDrawer = (
    card: CardWithCollectionData,
    options?: {
      position?: { page: number; row: number; column: number };
      quantity?: number;
      replaceCardId?: number;
    }
  ) => {
    const defaultPrice = getCardPriceValue(card);
    setPriceDraft({
      card,
      position: options?.position,
      quantity: options?.quantity ?? 1,
      replaceCardId: options?.replaceCardId,
    });
    setPriceInput(
      defaultPrice !== null && defaultPrice !== undefined
        ? defaultPrice.toFixed(2)
        : ""
    );
    setPriceCurrency(card.priceCurrency || "USD");
    setPriceDrawerOpen(true);
  };

  // Tocar una carta en el modal de agregar la suma a la selección (carrito)
  // en vez de colocarla de inmediato — "Agregar N cartas" las acomoda todas
  // juntas al confirmar.
  const handleMobileCardPick = (card: CardWithCollectionData) => {
    setCartItems((prev) => {
      const idx = prev.findIndex(
        (i) => i.kind === "card" && i.card.id === card.id
      );
      if (idx >= 0) {
        const next = [...prev];
        const item = next[idx];
        next[idx] = { ...item, quantity: item.quantity + 1 };
        return next;
      }
      return [...prev, { kind: "card", card, quantity: 1 }];
    });
  };

  const updateAddSelectionQuantity = (cardId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((i) =>
          i.kind === "card" && i.card.id === cardId
            ? { ...i, quantity: i.quantity + delta }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const removeFromAddSelection = (cardId: string) => {
    setCartItems((prev) =>
      prev.filter((i) => !(i.kind === "card" && i.card.id === cardId))
    );
  };

  const clearAddSelection = () => setCartItems([]);

  // Agrega de golpe todas las cartas de un set al carrito (pestaña "Sets"),
  // sumando cantidad si alguna ya estaba seleccionada.
  const handleAddAllFromSet = (setCards: CardWithCollectionData[]) => {
    setCartItems((prev) => {
      const next = [...prev];
      for (const card of setCards) {
        const idx = next.findIndex(
          (i) => i.kind === "card" && i.card.id === card.id
        );
        if (idx >= 0) {
          const item = next[idx];
          next[idx] = { ...item, quantity: item.quantity + 1 };
        } else {
          next.push({ kind: "card", card, quantity: 1 });
        }
      }
      return next;
    });
  };

  // Agrega/incrementa un sleeve en el mismo carrito que las cartas.
  const handleSleevePick = (sleeve: { id: number; name: string; imageUrl: string }) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.kind === "sleeve" && i.id === sleeve.id);
      if (idx >= 0) {
        const next = [...prev];
        const item = next[idx];
        next[idx] = { ...item, quantity: item.quantity + 1 };
        return next;
      }
      return [...prev, { kind: "sleeve", ...sleeve, quantity: 1 }];
    });
  };

  const updateStagedSleeveQuantity = (sleeveId: number, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((i) =>
          i.kind === "sleeve" && i.id === sleeveId
            ? { ...i, quantity: i.quantity + delta }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const removeStagedSleeve = (sleeveId: number) => {
    setCartItems((prev) =>
      prev.filter((i) => !(i.kind === "sleeve" && i.id === sleeveId))
    );
  };

  // Carga el catálogo de sleeves la primera vez que se abre la pestaña
  // "Sleeves" del modal. Una sola consulta (el filtrado de "Sleeved Booster
  // Pack" ya pasa server-side en /api/products/sleeves).
  useEffect(() => {
    if (addModalTab !== "sleeves" || sleeveProducts.length > 0) return;
    let cancelled = false;
    setIsLoadingSleeves(true);
    fetch("/api/products/sleeves")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setSleeveProducts(
          (data.items ?? []).map((p: any) => ({
            id: p.id,
            name: p.name,
            imageUrl: p.imageUrl ?? p.thumbnailUrl ?? null,
          }))
        );
      })
      .catch((error) => {
        console.error("Error cargando sleeves:", error);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSleeves(false);
      });
    return () => {
      cancelled = true;
    };
  }, [addModalTab, sleeveProducts.length]);

  // Alterna el reverso decorativo de carta en una casilla vacía. Antes esto
  // pasaba automáticamente al tocar cualquier casilla vacía; ahora vive como
  // acción explícita dentro del modal de agregar cartas.
  const toggleBackcardAt = async (position: {
    page: number;
    row: number;
    column: number;
  }) => {
    const positionKey = `${position.page}-${position.row}-${position.column}`;
    try {
      const response = await fetch(`/api/lists/${listId}/backcards/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          page: position.page,
          row: position.row,
          column: position.column,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        setBackcardPositions((prev) => {
          const next = new Map(prev);
          if (result.action === "added") {
            next.set(positionKey, null);
          } else if (result.action === "removed") {
            next.delete(positionKey);
          }
          return next;
        });
      } else {
        const errorData = await response.json();
        toast.error(errorData.error || tx("Error al modificar reverso", "Couldn't update the sleeve"));
      }
    } catch (error) {
      console.error("Error en toggle de backcard:", error);
      toast.error(tx("Error de conexión", "Connection error"));
    }
  };

  // Avanza una posición en orden de lectura (fila por fila, luego página).
  const advancePosition = (
    position: { page: number; row: number; column: number },
    maxRows: number,
    maxColumns: number
  ) => {
    let { page, row, column } = position;
    column++;
    if (column > maxColumns) {
      column = 1;
      row++;
    }
    if (row > maxRows) {
      row = 1;
      page++;
    }
    return { page, row, column };
  };

  // Confirma TODO el carrito de una vez, respetando el ORDEN en que se
  // agregaron las cartas y los sleeves (no "primero todas las cartas"): se
  // agrupa en corridas consecutivas del mismo tipo y se colocan en secuencia,
  // cada corrida arrancando justo donde terminó la anterior.
  const handleConfirmCart = async () => {
    if (!list?.isOrdered || cartItems.length === 0) return;

    const to =
      targetPosition ??
      findFirstAvailablePosition(getVisiblePageNumbers()) ?? {
        page: getMaxUsedPage() + 1,
        row: 1,
        column: 1,
      };
    const maxRows = list.maxRows || 3;
    const maxColumns = list.maxColumns || 3;

    const runs: Array<{ kind: CartItem["kind"]; items: CartItem[] }> = [];
    for (const item of cartItems) {
      const last = runs[runs.length - 1];
      if (last && last.kind === item.kind) {
        last.items.push(item);
      } else {
        runs.push({ kind: item.kind, items: [item] });
      }
    }

    setIsAddingBatch(true);
    setIsApplyingSleeve(true);
    try {
      let cursor = to;
      let cardCount = 0;
      let sleeveCount = 0;

      for (const run of runs) {
        if (run.kind === "card") {
          const cardItemsInRun = run.items.filter(
            (i): i is Extract<CartItem, { kind: "card" }> => i.kind === "card"
          );
          const response = await fetch(`/api/lists/${listId}/cards/add-batch`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              cards: cardItemsInRun.map((i) => ({
                cardId: i.card.id,
                quantity: i.quantity,
              })),
              toPage: cursor.page,
              toRow: cursor.row,
              toColumn: cursor.column,
            }),
          });

          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.error || tx("Error al agregar las cartas", "Couldn't add the cards"));
          }

          const cardById = new Map(
            cardItemsInRun.map((i) => [String(i.card.id), i.card])
          );
          const assignments: Array<{
            cardId: number;
            page: number;
            row: number;
            column: number;
          }> = data.assignments || [];
          updateExistingCards((prev) => {
            const next = { ...prev };
            assignments.forEach((a) => {
              const cardObj = cardById.get(String(a.cardId));
              if (!cardObj) return;
              const key = `${a.page}-${a.row}-${a.column}`;
              next[key] = {
                card: cardObj,
                cardId: a.cardId,
                page: a.page,
                row: a.row,
                column: a.column,
                quantity: 1,
              };
            });
            return next;
          });

          if (list && data.totalPages > (list.totalPages || 1)) {
            setList((prev: any) =>
              prev ? { ...prev, totalPages: data.totalPages } : prev
            );
          }

          cardCount += data.count || 0;

          const lastAssignment = assignments.reduce(
            (max: typeof assignments[number] | null, a) => {
              if (!max) return a;
              if (a.page !== max.page) return a.page > max.page ? a : max;
              if (a.row !== max.row) return a.row > max.row ? a : max;
              return a.column > max.column ? a : max;
            },
            null
          );
          if (lastAssignment) {
            cursor = advancePosition(lastAssignment, maxRows, maxColumns);
          }
        } else {
          const sleeveItemsInRun = run.items.filter(
            (i): i is Extract<CartItem, { kind: "sleeve" }> =>
              i.kind === "sleeve"
          );
          const response = await fetch(
            `/api/lists/${listId}/backcards/set-image-batch`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sleeves: sleeveItemsInRun.map((i) => ({
                  imageUrl: i.imageUrl,
                  quantity: i.quantity,
                })),
                toPage: cursor.page,
                toRow: cursor.row,
                toColumn: cursor.column,
              }),
            }
          );

          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.error || tx("Error al colocar los sleeves", "Couldn't place the sleeves"));
          }

          const assignments: Array<{
            imageUrl: string;
            page: number;
            row: number;
            column: number;
          }> = data.assignments || [];
          setBackcardPositions((prev) => {
            const next = new Map(prev);
            assignments.forEach((a) => {
              next.set(`${a.page}-${a.row}-${a.column}`, a.imageUrl);
            });
            return next;
          });

          if (list && data.totalPages > (list.totalPages || 1)) {
            setList((prev: any) =>
              prev ? { ...prev, totalPages: data.totalPages } : prev
            );
          }

          sleeveCount += data.count || 0;

          const lastSleeveAssignment = assignments.reduce(
            (max: typeof assignments[number] | null, a) => {
              if (!max) return a;
              if (a.page !== max.page) return a.page > max.page ? a : max;
              if (a.row !== max.row) return a.row > max.row ? a : max;
              return a.column > max.column ? a : max;
            },
            null
          );
          if (lastSleeveAssignment) {
            cursor = advancePosition(lastSleeveAssignment, maxRows, maxColumns);
          }
        }
      }

      if (cardCount > 0)
        toast.success(
          tx(`${cardCount} carta(s) agregada(s)`, cardCount === 1 ? "1 card added" : `${cardCount} cards added`)
        );
      if (sleeveCount > 0) {
        toast.success(
          tx(
            `${sleeveCount} sleeve${sleeveCount !== 1 ? "s" : ""} colocado${
              sleeveCount !== 1 ? "s" : ""
            }`,
            `${sleeveCount} sleeve${sleeveCount !== 1 ? "s" : ""} placed`
          )
        );
      }

      clearAddSelection();
      setShowMobileCardModal(false);
      setTargetPosition(null);
    } catch (error: any) {
      console.error("Error confirmando carrito:", error);
      toast.error(error.message || tx("Error al agregar", "Couldn't add"));
    } finally {
      setIsAddingBatch(false);
      setIsApplyingSleeve(false);
    }
  };

  const parsePriceValue = (value: string) => {
    const cleaned = value.replace(/,/g, "").trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const handleSaveCustomPrice = async () => {
    if (!list || !priceEditListCard || !priceEditCard) return;
    if (!isOwner) return;

    setIsPriceEditSaving(true);
    try {
      const customPrice = parsePriceValue(priceEditInput);
      const customCurrency =
        customPrice !== null ? priceEditCurrency || "USD" : null;

      const response = await fetch(
        `/api/lists/${listId}/cards/${priceEditListCard.cardId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            listCardId: priceEditListCard.id,
            customPrice,
            customCurrency,
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || tx("Error al guardar precio", "Couldn't save the price"));
      }

      if (priceEditListCard.page && priceEditListCard.row && priceEditListCard.column) {
        const key = `${priceEditListCard.page}-${priceEditListCard.row}-${priceEditListCard.column}`;
        updateExistingCards((prev) => {
          if (!prev[key]) return prev;
          return {
            ...prev,
            [key]: {
              ...prev[key],
              customPrice,
              customCurrency,
            },
          };
        });
      }

      toast.success(tx("Precio actualizado", "Price updated"));
      setPriceEditOpen(false);
      setPriceEditCard(null);
      setPriceEditListCard(null);
    } catch (error) {
      console.error("Error guardando precio:", error);
      toast.error(tx("Error al guardar el precio", "Couldn't save the price"));
    } finally {
      setIsPriceEditSaving(false);
    }
  };

  const openSoldEdit = (entry: {
    card: CardWithCollectionData;
    listCard: any;
  }) => {
    const alreadySold = Boolean(entry.listCard?.isSold);
    const existingSoldPrice = entry.listCard?.soldPrice ?? null;
    const suggestedPrice =
      entry.listCard?.customPrice ?? getCardPriceValue(entry.card) ?? null;
    setSoldEditCard(entry.card);
    setSoldEditListCard(entry.listCard);
    setSoldEditPriceInput(
      alreadySold && existingSoldPrice !== null
        ? Number(existingSoldPrice).toFixed(2)
        : suggestedPrice !== null
          ? Number(suggestedPrice).toFixed(2)
          : ""
    );
    setSoldEditOpen(true);
  };

  const handleToggleSoldStatus = async (nextIsSold: boolean) => {
    if (!list || !soldEditListCard || !soldEditCard) return;
    if (!isOwner) return;

    setIsSoldEditSaving(true);
    try {
      const soldPrice = nextIsSold ? parsePriceValue(soldEditPriceInput) : null;

      const response = await fetch(
        `/api/lists/${listId}/cards/${soldEditListCard.cardId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            listCardId: soldEditListCard.id,
            isSold: nextIsSold,
            ...(nextIsSold ? { soldPrice } : {}),
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error || tx("Error al actualizar el estado de venta", "Couldn't update the sale status")
        );
      }

      if (
        soldEditListCard.page &&
        soldEditListCard.row &&
        soldEditListCard.column
      ) {
        const key = `${soldEditListCard.page}-${soldEditListCard.row}-${soldEditListCard.column}`;
        updateExistingCards((prev) => {
          if (!prev[key]) return prev;
          return {
            ...prev,
            [key]: {
              ...prev[key],
              isSold: nextIsSold,
              soldPrice: nextIsSold ? soldPrice : null,
              soldAt: nextIsSold ? new Date().toISOString() : null,
            },
          };
        });
      }

      toast.success(
        nextIsSold
          ? tx("Carta marcada como vendida", "Card marked as sold")
          : tx("Carta marcada como disponible", "Card marked as available")
      );
      setSoldEditOpen(false);
      setSoldEditCard(null);
      setSoldEditListCard(null);
    } catch (error) {
      console.error("Error actualizando estado de venta:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : tx("Error al actualizar el estado de venta", "Couldn't update the sale status")
      );
    } finally {
      setIsSoldEditSaving(false);
    }
  };

  const handleToggleMissingStatus = async (entry: {
    card: CardWithCollectionData;
    listCard: any;
  }) => {
    if (!list || !isOwner) return;
    if (list.purpose !== "GENERAL") {
      toast.error(tx("Los faltantes solo se manejan en carpetas generales", "Missing cards are only tracked in general folders"));
      return;
    }

    const nextIsMissing = !Boolean(entry.listCard?.isMissing);

    try {
      const response = await fetch(`/api/lists/${listId}/cards/${entry.listCard.cardId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listCardId: entry.listCard.id,
          isMissing: nextIsMissing,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || tx("Error al actualizar faltante", "Couldn't update missing status"));
      }

      if (entry.listCard.page && entry.listCard.row && entry.listCard.column) {
        const key = `${entry.listCard.page}-${entry.listCard.row}-${entry.listCard.column}`;
        updateExistingCards((prev) => {
          if (!prev[key]) return prev;
          return {
            ...prev,
            [key]: {
              ...prev[key],
              isMissing: nextIsMissing,
              ...(nextIsMissing
                ? {
                    isSold: false,
                    soldAt: null,
                    soldPrice: null,
                  }
                : {}),
            },
          };
        });
      }

      toast.success(
        nextIsMissing
          ? tx("Carta marcada como faltante", "Card marked as missing")
          : tx("Carta marcada como conseguida", "Card marked as acquired")
      );
    } catch (error) {
      console.error("Error actualizando faltante:", error);
      toast.error(
        error instanceof Error ? error.message : tx("Error al actualizar faltante", "Couldn't update missing status")
      );
    }
  };

  const addCardWithPrice = async ({
    card,
    quantity,
    position,
    replaceCardId,
    customPrice,
    customCurrency,
  }: {
    card: CardWithCollectionData;
    quantity: number;
    position?: { page: number; row: number; column: number };
    replaceCardId?: number;
    customPrice: number | null;
    customCurrency: string | null;
  }) => {
    if (!list) return;

    if (list.isOrdered) {
      if (!position) return;
      if (replaceCardId) {
        await fetch(`/api/lists/${listId}/cards/${replaceCardId}`, {
          method: "DELETE",
        });
      }

      const cardToAdd = {
        cardId: card.id,
        page: position.page,
        row: position.row,
        column: position.column,
        customPrice,
        customCurrency,
      };

      const response = await fetch(`/api/lists/${listId}/cards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([cardToAdd]),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(tx(`Error agregando carta: ${errorData.error}`, `Couldn't add card: ${errorData.error}`));
      }

      const data = await response.json();
      const savedCard = data.cards?.[0] || data.card;
      const key = `${position.page}-${position.row}-${position.column}`;
      setExistingCards((prev: any) => ({
        ...prev,
        [key]: savedCard,
      }));
      setPendingChanges((prev) =>
        prev.filter(
          (p) =>
            !(
              p.position.page === position.page &&
              p.position.row === position.row &&
              p.position.column === position.column
            )
        )
      );
      setTargetPosition(null);
      return;
    }

    const existing = simpleListCards.find((item) => item.card.id === card.id);
    if (existing) {
      await handleSimpleQuantityChange(
        card.id,
        existing.quantity + quantity,
        customPrice,
        customCurrency
      );
      return;
    }

    const response = await fetch(`/api/lists/${listId}/cards`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cardId: card.id,
        quantity,
        customPrice,
        customCurrency,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(tx(`Error agregando carta: ${errorData.error}`, `Couldn't add card: ${errorData.error}`));
    }

    const data = await response.json();
    const savedCard = data.card || data.cards?.[0];

    setSimpleListCards((prev) => [
      ...prev,
      {
        card,
        quantity,
        customPrice: savedCard?.customPrice ?? customPrice,
        customCurrency: savedCard?.customCurrency ?? customCurrency,
      },
    ]);
  };

  const handleConfirmPrice = async () => {
    if (!priceDraft) return;
    setIsPriceSaving(true);
    try {
      const customPrice = parsePriceValue(priceInput);
      const customCurrencyValue = priceCurrency || "USD";
      await addCardWithPrice({
        card: priceDraft.card,
        quantity: priceDraft.quantity,
        position: priceDraft.position,
        replaceCardId: priceDraft.replaceCardId,
        customPrice,
        customCurrency: customPrice !== null ? customCurrencyValue : null,
      });
      setPriceDrawerOpen(false);
      setPriceDraft(null);
    } catch (error) {
      console.error("Error guardando precio:", error);
      toast.error(tx("Error al guardar el precio", "Couldn't save the price"));
    } finally {
      setIsPriceSaving(false);
    }
  };

  // Calculate total value of the folder/list
  const folderTotalValue = useMemo(() => {
    let totalValue = 0;
    let currency = "USD";

    if (list?.isOrdered) {
      // For ordered lists (folders)
      Object.values(existingCards).forEach((listCard: any) => {
        if (listCard?.card) {
          const priceValue = getListCardPriceValue(listCard);
          const quantity = listCard.quantity || 1;
          if (priceValue !== null) {
            // Todo a USD antes de sumar: un precio propio en pesos no se suma como dólares.
            totalValue +=
              usdForTotals(priceValue, listCard.customCurrency || listCard.card.priceCurrency, pricing) * quantity;
          }
        }
      });
    } else {
      // For simple lists
      simpleListCards.forEach((simpleCard) => {
        if (simpleCard?.card) {
          const priceValue = getListCardPriceValue(simpleCard);
          const quantity = simpleCard.quantity || 1;
          if (priceValue !== null) {
            totalValue +=
              usdForTotals(priceValue, simpleCard.customCurrency || simpleCard.card.priceCurrency, pricing) * quantity;
          }
        }
      });
    }

    return { totalValue, currency };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingCards, simpleListCards, list?.isOrdered, activeSource, list?.minPrice, list?.exchangeRate, list?.displayCurrency]);

  const folderTotalLabel = formatCurrency(
    folderTotalValue.totalValue,
    folderTotalValue.currency
  );

  // Botón del admin: «Median», «Market · mín $50»…
  const pricingLabel = (() => {
    const short = PRICE_SOURCES.find((p) => p.value === activeSource)?.short ?? "Median";
    const min = minPriceOf(pricing);
    const minText = min ? ` · ${tx("mín", "min")} ${min.currency === "MXN" ? "$" : "US$"}${min.amount}` : "";
    return `${previewSource ? tx("Vista: ", "Preview: ") : ""}${short}${minText}`;
  })();

  // Todas las cartas colocadas (carpeta ordenada o lista simple).
  const placedListCards: any[] = list?.isOrdered
    ? Object.values(existingCards || {}).filter((c: any) => c?.card)
    : simpleListCards;

  // Números del panel de precio (totales con cada fuente y el mínimo que se esté eligiendo).
  const pricingStats: SalePricingStats = useMemo(
    () =>
      pricingStatsFor(
        placedListCards as any[],
        pricing,
        (c, settings) => saleValueOf(c as any, settings),
        (usd) => formatCurrency(usd, "USD")
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [existingCards, simpleListCards, list, activeSource]
  );

  // «Aceptar» del panel: el dueño guarda; otro admin solo lo prueba en su pantalla.
  const [pricingDraftSource, setPricingDraftSource] = useState<ListPriceSource | null>(null);
  const applyPricing = async (next: { priceSource: ListPriceSource; minPrice: number | null }): Promise<boolean> => {
    if (!list) return false;
    if (!isOwner) {
      setPreviewSource(next.priceSource);
      return true;
    }
    const before = list;
    setList({ ...list, priceSource: next.priceSource, minPrice: next.minPrice });
    try {
      const res = await fetch(`/api/lists/${list.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || tx("No se pudo guardar", "Couldn't save"));
      const label = PRICE_SOURCES.find((p) => p.value === next.priceSource)?.label;
      toast.success(
        tx(
          `Listo: vende a ${label}${next.minPrice ? ` con mínimo de ${next.minPrice}` : ""}`,
          `Done: sells at ${label}${next.minPrice ? ` with a minimum of ${next.minPrice}` : ""}`
        )
      );
      return true;
    } catch (error) {
      setList(before);
      toast.error(error instanceof Error ? error.message : tx("No se pudo guardar", "Couldn't save"));
      return false;
    }
  };

  // Después de «Calcular Blend»: trae la fecha del cálculo y los Blend de cada carta (sin recargar la página).
  const reloadAfterBlend = async () => {
    try {
      const res = await fetch(`/api/lists/${listId}?limit=1`);
      const data = res.ok ? await res.json() : null;
      const fresh = data?.list;
      if (fresh) {
        setList((prev: any) =>
          prev
            ? { ...prev, blendCondition: fresh.blendCondition, blendUpdatedAt: fresh.blendUpdatedAt, priceSource: fresh.priceSource }
            : prev
        );
      }
    } catch {
      // Se ve al recargar.
    }
    await fetchExistingCards();
  };

  // Card-list style filtered cards (for sidebar display)
  const allFilteredCards = useMemo(() => {
    if (!cards || cards.length === 0) return [];

    return cards
      .filter((card) => {
        const matchesWithAlternates = (
          predicate: (target: CardWithCollectionData) => boolean
        ) =>
          predicate(card) ||
          (card.alternates ?? []).some((alt) => predicate(alt));

        const matchesSearch =
          cardMatchesActiveFilters(card, {
            search: clientSearchOf(search, selectedAltArts.length > 0),
            selectedSets,
            selectedCodes,
            selectedAltArts,
          }) ||
          (card.alternates ?? []).some((alt) =>
            cardMatchesActiveFilters(alt, {
              search: clientSearchOf(search, selectedAltArts.length > 0),
              selectedSets,
              selectedCodes,
              selectedAltArts,
            })
          ) ||
          matchesCardCode(card.code, search) ||
          (card.alternates ?? []).some((alt) => matchesCardCode(alt.code, search));

        const matchesColors =
          selectedColors?.length === 0 ||
          matchesWithAlternates((target) =>
            target.colors.some((col) =>
              selectedColors.includes(col.color.toLowerCase())
            )
          );

        const baseMatches = baseCardMatches(card, selectedSets, []);
        const altMatches =
          getFilteredAlternates(card, selectedSets, []).length > 0;
        const matchesSets =
          selectedSets?.length === 0 ? true : baseMatches || altMatches;

        const matchesAltArts =
          selectedAltArts?.length === 0 ||
          matchesWithAlternates((target) =>
            selectedAltArts.includes(target.alternateArt ?? "")
          );

        const matchesTypes =
          selectedTypes?.length === 0 ||
          matchesWithAlternates((target) =>
            target.types.some((type) => selectedTypes.includes(type.type))
          );

        const matchesEffects =
          selectedEffects?.length === 0 ||
          matchesWithAlternates((target) =>
            (target.effects ?? []).some((effect) =>
              selectedEffects.includes(effect.effect)
            )
          );

        const matchesRarities =
          selectedRarities?.length === 0 ||
          matchesWithAlternates((target) =>
            selectedRarities.includes(target.rarity || "")
          );

        const matchesCategories =
          selectedCategories?.length === 0 ||
          matchesWithAlternates((target) =>
            selectedCategories.includes(target.category || "")
          );

        const matchesCounter =
          selectedCounter === "" ||
          matchesWithAlternates((target) =>
            selectedCounter === NO_COUNTER_LABEL
              ? !target.counter
              : (target.counter?.toString() ?? "") === selectedCounter
          );

        const matchesTrigger =
          selectedTrigger === "" ||
          matchesWithAlternates((target) =>
            selectedTrigger === NO_TRIGGER_LABEL
              ? !target.triggerCard
              : Boolean(target.triggerCard)
          );

        const matchesCosts =
          selectedCosts?.length === 0 ||
          matchesWithAlternates((target) =>
            selectedCosts.includes(target.cost || "")
          );

        const matchesPower =
          selectedPower?.length === 0 ||
          matchesWithAlternates((target) =>
            selectedPower.includes(target.power || "")
          );

        const matchesAttributes =
          selectedAttributes?.length === 0 ||
          matchesWithAlternates((target) =>
            selectedAttributes.includes(target.attribute || "")
          );

        const matchesCodes =
          selectedCodes?.length === 0 ||
          matchesWithAlternates((target) =>
            selectedCodes.some((code) => target.code.includes(code))
          );

        return (
          matchesSearch &&
          matchesColors &&
          matchesSets &&
          matchesAltArts &&
          matchesRarities &&
          matchesTypes &&
          matchesCategories &&
          matchesCounter &&
          matchesTrigger &&
          matchesEffects &&
          matchesCosts &&
          matchesPower &&
          matchesAttributes &&
          matchesCodes
        );
      })
      .sort(
        selectedSort === "Most variants"
          ? compareByVariantThenCollectionOrder("most")
          : selectedSort === "Less variants"
            ? compareByVariantThenCollectionOrder("less")
            : sortByCollectionOrder
      );
  }, [
    cards,
    search,
    selectedColors,
    selectedSets,
    selectedTypes,
    selectedEffects,
    selectedRarities,
    selectedCategories,
    selectedCounter,
    selectedTrigger,
    selectedCosts,
    selectedPower,
    selectedAttributes,
    selectedCodes,
    selectedAltArts,
    selectedSort,
  ]);

  // Sliced version for display
  const cardListFilteredCards = useMemo(
    () => allFilteredCards.slice(0, visibleCount),
    [allFilteredCards, visibleCount]
  );

  // Infinite scroll para el sidebar de cartas (desktop)
  useEffect(() => {
    if (loading || isMobile) return;

    const container = scrollContainerRef.current;
    if (!container) return;

    const BATCH_SIZE = 50;
    const LOAD_THRESHOLD_PX = 800;
    const isLoadingMoreRef = { current: false };

    const handleScroll = () => {
      const { scrollTop, clientHeight, scrollHeight } = container;
      const remaining = scrollHeight - (scrollTop + clientHeight);

      if (
        remaining <= LOAD_THRESHOLD_PX &&
        !isLoadingMoreRef.current &&
        visibleCount < (allFilteredCards?.length ?? 0)
      ) {
        isLoadingMoreRef.current = true;
        setVisibleCount((prev) =>
          Math.min(prev + BATCH_SIZE, allFilteredCards?.length ?? 0)
        );
        setTimeout(() => {
          isLoadingMoreRef.current = false;
        }, 100);
      }
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [loading, isMobile, visibleCount, allFilteredCards?.length]);

  // Infinite scroll para el modal mobile
  useEffect(() => {
    if (!showMobileCardModal) return;

    const container = mobileModalScrollRef.current;
    if (!container) return;

    const BATCH_SIZE = 50;
    const LOAD_THRESHOLD_PX = 800;
    const isLoadingMoreRef = { current: false };

    const handleScroll = () => {
      const { scrollTop, clientHeight, scrollHeight } = container;
      const remaining = scrollHeight - (scrollTop + clientHeight);

      if (
        remaining <= LOAD_THRESHOLD_PX &&
        !isLoadingMoreRef.current &&
        visibleCount < (allFilteredCards?.length ?? 0)
      ) {
        isLoadingMoreRef.current = true;
        setVisibleCount((prev) =>
          Math.min(prev + BATCH_SIZE, allFilteredCards?.length ?? 0)
        );
        setTimeout(() => {
          isLoadingMoreRef.current = false;
        }, 100);
      }
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [showMobileCardModal, visibleCount, allFilteredCards?.length]);

  // Drag and Drop handlers
  const handleDragStart = (
    e: React.DragEvent,
    card: CardWithCollectionData,
    sourceType: "sidebar" | "grid",
    sourcePosition?: { page: number; row: number; column: number }
  ) => {
    const dragData: DraggedCard = {
      card,
      sourceType,
      sourcePosition,
    };
    setDraggedCard(dragData);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleGridCardDragStart = (
    e: React.DragEvent,
    card: CardWithCollectionData,
    position: { page: number; row: number; column: number }
  ) => {
    handleDragStart(e, card, "grid", position);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDragEnter = (
    e: React.DragEvent,
    page: number,
    row: number,
    column: number
  ) => {
    e.preventDefault();
    setDragOverPosition({ page, row, column });
  };

  const handleDragLeave = (e: React.DragEvent) => {
    // Only clear if we're leaving the drop zone completely
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setDragOverPosition(null);
    }
  };

  const handleDrop = async (
    e: React.DragEvent,
    page: number,
    row: number,
    column: number
  ) => {
    e.preventDefault();
    setDragOverPosition(null);

    if (!draggedCard) return;

    // Arrastre de una carta YA colocada: mover/swap, no agregar de nuevo.
    if (draggedCard.sourceType === "grid" && draggedCard.sourcePosition) {
      const from = draggedCard.sourcePosition;
      const card = draggedCard.card;
      setDraggedCard(null);
      await handleMoveCardWithinFolder(card, from, { page, row, column });
      return;
    }

    if (list?.isOrdered) {
      // Handle ordered list (folder) drop
      const existingCardKey = `${page}-${row}-${column}`;
      const existingCard = existingCards[existingCardKey];

      const changeId = `${Date.now()}-${Math.random()}`;
      let newChange;

      if (existingCard) {
        // Replace existing card
        newChange = {
          id: changeId,
          type: "change" as const,
          position: { page, row, column },
          card: draggedCard.card,
          previousCard: existingCard,
        };
      } else {
        // Add to empty position
        newChange = {
          id: changeId,
          type: "add" as const,
          position: { page, row, column },
          card: draggedCard.card,
        };
      }

      // Update pending changes
      const newPendingChanges = [
        ...pendingChanges.filter(
          (c) =>
            !(
              c.position.page === page &&
              c.position.row === row &&
              c.position.column === column
            )
        ),
        newChange,
      ];

      setPendingChanges(newPendingChanges);

      // Auto-save immediately
      try {
        // Process the change immediately
        const cardToAdd = {
          cardId: newChange.card.id,
          page: newChange.position.page,
          row: newChange.position.row,
          column: newChange.position.column,
        };

        // If it's a change, first remove the previous card. Identificamos
        // la fila por su propio id (listCardId) cuando lo tenemos — si la
        // misma carta está repetida en otra posición de la carpeta, borrar
        // solo por cardId podría eliminar la copia equivocada.
        if (newChange.type === "change" && existingCard?.cardId) {
          const deleteUrl = existingCard.id
            ? `/api/lists/${listId}/cards/${existingCard.cardId}?listCardId=${existingCard.id}`
            : `/api/lists/${listId}/cards/${existingCard.cardId}`;
          await fetch(deleteUrl, { method: "DELETE" });
        }

        // Add the new card
        const response = await fetch(`/api/lists/${listId}/cards`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify([cardToAdd]),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(tx(`Error agregando carta: ${errorData.error}`, `Couldn't add card: ${errorData.error}`));
        }

        const responseData = await response.json();
        const createdCard = Array.isArray(responseData.cards)
          ? responseData.cards[0]
          : responseData.card;

        // Update local state to reflect the save. Guardamos el id real de la
        // fila (createdCard.id) — sin él, cualquier intento posterior de
        // mover esta carta (antes de refrescar la página) no podría
        // identificar la fila correcta si hay copias duplicadas.
        const newExistingCards = { ...existingCards };
        const key = `${newChange.position.page}-${newChange.position.row}-${newChange.position.column}`;
        newExistingCards[key] = {
          id: createdCard?.id,
          card: newChange.card,
          cardId: newChange.card.id,
          page: newChange.position.page,
          row: newChange.position.row,
          column: newChange.position.column,
        };
        setExistingCards(newExistingCards);
        existingCardsRef.current = newExistingCards;

        // Remove the processed change from pending changes
        setPendingChanges((prev) => prev.filter((p) => p.id !== newChange.id));
      } catch (error) {
        console.error("Error en auto-guardado:", error);
        toast.error(tx("Error al guardar automáticamente", "Couldn't auto-save"));
      }
    } else {
      // Handle simple list drop
      await handleSimpleCardAdd(draggedCard.card);
    }

    setDraggedCard(null);
  };

  const handleSimpleCardAdd = async (card: CardWithCollectionData) => {
    // First check if card already exists
    const existing = simpleListCards.find((item) => item.card.id === card.id);

    if (existing) {
      // If card exists, increment quantity using the existing function
      await handleSimpleQuantityChange(card.id, existing.quantity + 1);
    } else {
      if (isMobile) {
        openPriceDrawer(card, { quantity: 1 });
        return;
      }
      // If card doesn't exist, add it with quantity 1
      const newCards = [...simpleListCards, { card, quantity: 1 }];
      setSimpleListCards(newCards);

      // Auto-save new card using POST (only for new cards)
      try {
        const response = await fetch(`/api/lists/${listId}/cards`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cardId: card.id,
            quantity: 1,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          console.error("Error agregando carta:", errorData);
          toast.error(tx("Error al agregar carta automáticamente", "Couldn't auto-add the card"));
        } else {
          console.log("Carta agregada automáticamente");
        }
      } catch (error) {
        console.error("Error en auto-guardado:", error);
        toast.error(tx("Error al guardar automáticamente", "Couldn't auto-save"));
      }
    }
  };

  const handleSimpleQuantityChange = async (
    cardId: string,
    quantity: number,
    customPrice?: number | null,
    customCurrency?: string | null
  ) => {
    // First update the local state
    const newCards =
      quantity <= 0
        ? simpleListCards.filter((item) => item.card.id !== cardId)
        : simpleListCards.map((item) =>
            item.card.id === cardId
              ? {
                  ...item,
                  quantity,
                  customPrice:
                    customPrice !== undefined ? customPrice : item.customPrice,
                  customCurrency:
                    customCurrency !== undefined
                      ? customCurrency
                      : item.customCurrency,
                }
              : item
          );

    setSimpleListCards(newCards);

    // Then auto-save immediately using correct endpoints
    try {
      if (quantity <= 0) {
        // For deletion, use DELETE endpoint
        const response = await fetch(`/api/lists/${listId}/cards/${cardId}`, {
          method: "DELETE",
        });

        if (!response.ok) {
          const errorData = await response.json();
          console.error("Error eliminando carta:", errorData);
          toast.error(tx("Error al eliminar carta automáticamente", "Couldn't auto-remove the card"));
        } else {
          console.log("Carta eliminada automáticamente");
        }
      } else {
        // For quantity update, use PUT endpoint
        const response = await fetch(`/api/lists/${listId}/cards/${cardId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quantity,
            customPrice,
            customCurrency,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          console.error("Error actualizando cantidad:", errorData);
          toast.error(tx("Error al actualizar cantidad automáticamente", "Couldn't auto-update the quantity"));
        } else {
          console.log("Cantidad actualizada automáticamente");
        }
      }
    } catch (error) {
      console.error("Error en auto-guardado:", error);
      toast.error(tx("Error al guardar automáticamente", "Couldn't auto-save"));
    }
  };

  const getCardAtPosition = (row: number, col: number, page?: number) => {
    // Use the specific page provided, fallback to currentPage if not provided
    const targetPage = page ?? currentPage;
    const key = `${targetPage}-${row}-${col}`;
    const existingCard = existingCardsRef.current[key];
    const pendingChange = pendingChanges.find(
      (change) =>
        change.position.page === targetPage &&
        change.position.row === row &&
        change.position.column === col
    );

    if (pendingChange) {
      return {
        card: pendingChange.card!,
        isPending: true,
        change: pendingChange,
      };
    }

    if (existingCard) {
      return {
        card: existingCard.card,
        isPending: false,
        existing: existingCard,
      };
    }

    return null;
  };

  const updateExistingCards = (
    updater: (prev: typeof existingCards) => typeof existingCards
  ) => {
    const next = updater(existingCardsRef.current);
    existingCardsRef.current = next;
    setExistingCards(next);
  };

  // Mueve una carta YA colocada de `from` a `to` dentro de la misma carpeta.
  // Si `to` está ocupada por otra carta, el backend hace swap; reflejamos ese
  // mismo intercambio en el estado local para no tener que re-fetch.
  const handleMoveCardWithinFolder = async (
    card: CardWithCollectionData,
    from: { page: number; row: number; column: number },
    to: { page: number; row: number; column: number }
  ) => {
    if (!list?.isOrdered || !isOwner) return;
    if (
      from.page === to.page &&
      from.row === to.row &&
      from.column === to.column
    ) {
      return;
    }

    const fromKey = `${from.page}-${from.row}-${from.column}`;
    const toKey = `${to.page}-${to.row}-${to.column}`;
    const sourceEntry = existingCardsRef.current[fromKey];
    const destinationEntry = existingCardsRef.current[toKey];

    if (!sourceEntry?.id) {
      toast.error(
        tx(
            "No se pudo identificar la carta de origen, refresca la página e intenta de nuevo",
            "Couldn't identify the source card, refresh the page and try again"
          )
      );
      return;
    }

    try {
      const response = await fetch(
        `/api/lists/${listId}/cards/${card.id}/reposition`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            listCardId: sourceEntry.id,
            toPage: to.page,
            toRow: to.row,
            toColumn: to.column,
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || tx("Error al mover la carta", "Couldn't move the card"));
      }

      updateExistingCards((prev) => {
        const next = { ...prev };
        const sourceEntry = next[fromKey];
        if (!sourceEntry) return prev;

        if (destinationEntry) {
          next[fromKey] = {
            ...destinationEntry,
            page: from.page,
            row: from.row,
            column: from.column,
          };
        } else {
          delete next[fromKey];
        }

        next[toKey] = {
          ...sourceEntry,
          page: to.page,
          row: to.row,
          column: to.column,
        };
        return next;
      });

      if (list && to.page > (list.totalPages || 1)) {
        setList((prev: any) => (prev ? { ...prev, totalPages: to.page } : prev));
      }
    } catch (error: any) {
      console.error("Error moviendo carta:", error);
      toast.error(error.message || tx("Error al mover la carta", "Couldn't move the card"));
    }
  };

  // Botón "Mover": agrega/quita una carta de la selección múltiple (toggle).
  // Funciona con toques en cualquier dispositivo — el siguiente toque en una
  // casilla (vacía u ocupada) completa el movimiento vía handlePositionClick.
  const toggleMovingCard = (entry: { card: CardWithCollectionData; listCard: any }) => {
    if (!entry.listCard || entry.listCard.page == null) return;
    // Importante: togglear/comparar por el id de la FILA (listCard.id), no
    // por el id de catálogo (card.id) — la misma carta puede repetirse en
    // varias posiciones de la carpeta, y comparar por card.id seleccionaría
    // (y luego movería) una copia distinta a la que el usuario tocó.
    const listCardId = entry.listCard.id;
    if (listCardId == null) return;
    setMovingCards((prev) => {
      if (prev.some((m) => m.listCardId === listCardId)) {
        return prev.filter((m) => m.listCardId !== listCardId);
      }
      return [
        ...prev,
        {
          card: entry.card,
          listCardId,
          from: {
            page: entry.listCard.page,
            row: entry.listCard.row,
            column: entry.listCard.column,
          },
        },
      ];
    });
  };

  const cancelMovingCards = () => {
    setMovingCards([]);
    setInsertMode(false);
    setSelectMode(null);
    setIsChoosingDestination(false);
  };

  // Activa el "Modo mover": arma la cola tocando cartas, luego "Elegir
  // destino" para completar el movimiento. Si ya estaba activo, lo cancela.
  const toggleMoveMode = () => {
    if (selectMode === "move") {
      cancelMovingCards();
    } else {
      setMovingCards([]);
      setInsertMode(false);
      setIsChoosingDestination(false);
      setSelectMode("move");
    }
  };

  // Activa el "Modo asignar consignatario": arma la cola tocando cartas,
  // luego "Asignar a…" resuelve todo de una vez (sin necesitar destino).
  const toggleAssignMode = () => {
    if (selectMode === "assign") {
      cancelMovingCards();
    } else {
      setMovingCards([]);
      setSelectMode("assign");
    }
  };

  // Mueve varias cartas ya colocadas a la vez.
  //
  // Modo normal (insert=false): se acomodan en `to` y en adelante (orden de
  // lectura), en el orden en que se seleccionaron, saltando cualquier
  // casilla ocupada por OTRA carta sin eliminarla. Para una sola carta
  // reusamos el flujo existente (mueve o intercambia).
  //
  // Modo insertar (insert=true): las cartas seleccionadas ocupan `to` en
  // adelante sin importar si ya había algo ahí, y TODO lo que estaba
  // ocupando esas casillas (y lo que viene después en toda la carpeta) se
  // recorre N posiciones. Como puede afectar celdas en páginas muy
  // distintas a las visibles, reconciliamos con un refetch completo en vez
  // de parchear el estado local celda por celda.
  const handleMoveCardsBatch = async (
    cards: Array<{
      card: CardWithCollectionData;
      listCardId: number;
      from: { page: number; row: number; column: number };
    }>,
    to: { page: number; row: number; column: number },
    insert: boolean = false
  ) => {
    if (!list?.isOrdered || !isOwner || cards.length === 0) return;

    if (cards.length === 1 && !insert) {
      await handleMoveCardWithinFolder(cards[0].card, cards[0].from, to);
      return;
    }

    try {
      const response = await fetch(`/api/lists/${listId}/cards/move-batch`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Identificar cada fila por su propio id evita que dos copias de
          // la misma carta (mismo cardId) se pisen entre sí en el backend.
          listCardIds: cards.map((c) => c.listCardId),
          toPage: to.page,
          toRow: to.row,
          toColumn: to.column,
          ...(insert && { mode: "insert" }),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || tx("Error al mover las cartas", "Couldn't move the cards"));
      }

      if (insert) {
        // Potencialmente se recorrieron cartas en páginas lejos de la
        // vista actual: releer todo en vez de intentar adivinar qué celdas
        // cambiaron.
        await Promise.all([fetchExistingCards(), fetchBackcards()]);
      } else {
        // Reubicar cada carta directo en el estado local (sin refetch: evita
        // el parpadeo/skeleton de toda la página). Conservamos todos los
        // campos de cada carta (precio custom, vendida, etc.), solo cambia
        // su posición. Reconciliamos por id de FILA, no de catálogo, por la
        // misma razón que arriba.
        const entryByListCardId = new Map<string, any>();
        updateExistingCards((prev) => {
          const next = { ...prev };
          cards.forEach((c) => {
            const fromKey = `${c.from.page}-${c.from.row}-${c.from.column}`;
            const entry = next[fromKey];
            if (entry) entryByListCardId.set(String(c.listCardId), entry);
            delete next[fromKey];
          });

          (data.assignments || []).forEach(
            (a: {
              cardId: number;
              rowId: number;
              page: number;
              row: number;
              column: number;
            }) => {
              const entry = entryByListCardId.get(String(a.rowId));
              if (!entry) return;
              const toKey = `${a.page}-${a.row}-${a.column}`;
              next[toKey] = { ...entry, page: a.page, row: a.row, column: a.column };
            }
          );

          return next;
        });
      }

      if (list && data.totalPages > (list.totalPages || 1)) {
        setList((prev: any) =>
          prev ? { ...prev, totalPages: data.totalPages } : prev
        );
      }

      toast.success(
        insert && data.shiftedCount
          ? tx(
              `${cards.length} carta(s) insertada(s), ${data.shiftedCount} existente(s) recorrida(s)`,
              `${cards.length} card(s) inserted, ${data.shiftedCount} existing card(s) shifted`
            )
          : tx(`${cards.length} cartas movidas`, `${cards.length} cards moved`)
      );
    } catch (error: any) {
      console.error("Error moviendo cartas:", error);
      toast.error(error.message || tx("Error al mover las cartas", "Couldn't move the cards"));
    }
  };

  // Salto directo a una página (ej. para ir a mover una carta lejos sin dar
  // "siguiente" decenas de veces). Usa el mismo patrón que el atajo de
  // teclado "End" (setCurrentPage con el número de página real).
  const handleJumpToPage = () => {
    const target = parseInt(jumpToPageInput, 10);
    const maxNavigablePage = getMaxNavigablePage();
    if (!Number.isInteger(target) || target < 0 || target > maxNavigablePage) {
      toast.error(tx(`Ingresa una página entre 0 y ${maxNavigablePage}`, `Enter a page between 0 and ${maxNavigablePage}`));
      return;
    }
    hasUserNavigated.current = true;
    setCurrentPage(target);
    currentPageRef.current = target;
    setJumpToPageInput("");
  };

  const openInsertPageDialog = () => {
    setInsertAfterPageInput(String(getMaxUsedPage()));
    setInsertPageOpen(true);
  };

  const handleConfirmInsertPage = async () => {
    if (!list?.isOrdered || !isOwner) return;

    const afterPage = parseInt(insertAfterPageInput, 10);
    if (!Number.isInteger(afterPage) || afterPage < 0) {
      toast.error(tx("Ingresa un número de página válido", "Enter a valid page number"));
      return;
    }

    setIsInsertingPage(true);
    try {
      const response = await fetch(`/api/lists/${listId}/pages/insert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ afterPage }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || tx("Error al insertar la página", "Couldn't insert the page"));
      }

      toast.success(tx(`Página en blanco insertada como página ${data.insertedPage}`, `Blank page inserted as page ${data.insertedPage}`));
      setInsertPageOpen(false);

      // Muchas cartas pueden haber cambiado de página, así que sí hace falta
      // releer las cartas — pero sin pasar por fetchList (que prende
      // `loading` y muestra el skeleton de toda la página).
      if (list) {
        setList((prev: any) =>
          prev ? { ...prev, totalPages: data.totalPages } : prev
        );
      }
      await fetchExistingCards();
    } catch (error: any) {
      console.error("Error insertando página:", error);
      toast.error(error.message || tx("Error al insertar la página en blanco", "Couldn't insert the blank page"));
    } finally {
      setIsInsertingPage(false);
    }
  };

  const scheduleAddFlush = () => {
    if (addFlushTimerRef.current) {
      clearTimeout(addFlushTimerRef.current);
    }
    addFlushTimerRef.current = setTimeout(() => {
      flushAddQueue();
    }, 600);
  };

  const flushAddQueue = async () => {
    if (addSaveInFlightRef.current) {
      addFlushRequestedRef.current = true;
      return;
    }

    const entries = Array.from(addQueueRef.current.values());
    if (entries.length === 0) return;

    addSaveInFlightRef.current = true;
    addQueueRef.current.clear();

    try {
      const response = await fetch(`/api/lists/${listId}/cards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entries),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(tx(`Error agregando carta: ${errorData.error}`, `Couldn't add card: ${errorData.error}`));
      }

      const data = await response.json();
      const createdCards: any[] = Array.isArray(data.cards)
        ? data.cards
        : data.card
        ? [data.card]
        : [];

      updateExistingCards((prev) => {
        const next = { ...prev };
        entries.forEach((entry) => {
          const key = `${entry.page}-${entry.row}-${entry.column}`;
          if (next[key]) {
            // Guardamos el id real de la fila (createdCard.id): sin él, la
            // carta queda sin identidad propia hasta refrescar la página, y
            // cualquier intento de moverla mientras tanto usaría el id de
            // catálogo como fallback — ambiguo si hay copias duplicadas.
            const createdCard = createdCards.find(
              (c) =>
                c.page === entry.page &&
                c.row === entry.row &&
                c.column === entry.column
            );
            next[key] = {
              ...next[key],
              id: createdCard?.id ?? next[key].id,
              isOptimistic: false,
            };
          }
        });
        return next;
      });
    } catch (error) {
      console.error("Error en auto-guardado:", error);
      toast.error(tx("Error al guardar automáticamente", "Couldn't auto-save"));
      entries.forEach((entry) => {
        const key = `${entry.page}-${entry.row}-${entry.column}`;
        addQueueRef.current.set(key, entry);
      });
    } finally {
      addSaveInFlightRef.current = false;
      if (addFlushRequestedRef.current) {
        addFlushRequestedRef.current = false;
        if (addQueueRef.current.size) {
          flushAddQueue();
        }
      }

      if (!addQueueRef.current.size && pendingDeleteRef.current.size) {
        const pendingDeletes = Array.from(pendingDeleteRef.current.values());
        pendingDeleteRef.current.clear();
        await Promise.all(
          pendingDeletes.map((cardId) =>
            fetch(`/api/lists/${listId}/cards/${cardId}`, {
              method: "DELETE",
            }).catch((deleteError) => {
              console.error("Error eliminando carta en diferido:", deleteError);
            })
          )
        );
      }
    }
  };

  const enqueueAdd = (
    card: CardWithCollectionData,
    position: { page: number; row: number; column: number }
  ) => {
    const key = `${position.page}-${position.row}-${position.column}`;
    addQueueRef.current.set(key, {
      cardId: card.id,
      page: position.page,
      row: position.row,
      column: position.column,
    });
    scheduleAddFlush();
  };

  const getVisiblePageNumbers = () => {
    const pageIndex = currentPageRef.current;
    const totalPages = Math.max(getMaxNavigablePage(), pageIndex + 1);

    if (folderDimensions.showSinglePage) {
      console.log("[add-cards] visible pages (single)", {
        pageIndex,
        pages: pageIndex === 0 ? [1] : [pageIndex],
      });
      return pageIndex === 0 ? [1] : [pageIndex];
    }

    if (pageIndex === 0) return [1];

    const pages = [pageIndex, pageIndex + 1].filter(
      (page) => page >= 1 && page <= totalPages
    );
    console.log("[add-cards] visible pages (spread)", {
      pageIndex,
      pages,
    });
    return pages;
  };

  const findFirstAvailablePosition = (pages: number[]) => {
    const maxRows = list?.maxRows || 3;
    const maxColumns = list?.maxColumns || 3;

    for (const page of pages) {
      for (let row = 1; row <= maxRows; row++) {
        for (let col = 1; col <= maxColumns; col++) {
          const key = `${page}-${row}-${col}`;
          if (backcardPositions.has(key)) continue;
          if (getCardAtPosition(row, col, page)) continue;
          return { page, row, column: col };
        }
      }
    }

    return null;
  };

  const addOrderedCardAtPosition = async (
    card: CardWithCollectionData,
    position: { page: number; row: number; column: number }
  ) => {
    if (!list?.isOrdered) return;

    if (isMobile) {
      openPriceDrawer(card, { position });
      return;
    }
    const key = `${position.page}-${position.row}-${position.column}`;

    updateExistingCards((prev) => ({
      ...prev,
      [key]: {
        card,
        cardId: card.id,
        page: position.page,
        row: position.row,
        column: position.column,
        isOptimistic: true,
      },
    }));

    enqueueAdd(card, position);
  };

  const addCardToFirstAvailablePosition = async (
    card: CardWithCollectionData
  ) => {
    if (!list) return;

    if (!list.isOrdered) {
      await handleSimpleCardAdd(card);
      return;
    }

    const visiblePages = getVisiblePageNumbers();
    const pagesToCheck = visiblePages.length ? visiblePages : [1];
    const position = findFirstAvailablePosition(pagesToCheck);

    if (!position) {
      toast.info(tx("No hay espacios disponibles en esta hoja", "No free slots on this page"));
      return;
    }

    await addOrderedCardAtPosition(card, position);
  };

  const handleSidebarCardClick = async (card: CardWithCollectionData) => {
    await addCardToFirstAvailablePosition(card);
  };

  const handlePositionClick = async (
    row: number,
    col: number,
    page?: number
  ) => {
    // Use the specific page provided, fallback to currentPage if not provided
    const targetPage = page ?? currentPage;
    const cardAtPosition = getCardAtPosition(row, col, targetPage);

    // Hay una o varias cartas "levantadas" para mover (botón Mover o
    // arrastre desde el grid): esta casilla es el destino de la primera.
    // Una sola carta se mueve o intercambia (si está ocupada); varias se
    // acomodan en orden a partir de aquí, saltando cualquier casilla ya
    // ocupada por OTRA carta sin eliminarla. Funciona en cualquier
    // dispositivo porque solo depende de toques/clics, no de drag nativo.
    if (movingCards.length > 0) {
      const to = { page: targetPage, row, column: col };
      const cardsToMove = movingCards;
      const shouldInsert = insertMode;
      cancelMovingCards();

      if (
        cardsToMove.length === 1 &&
        cardsToMove[0].from.page === to.page &&
        cardsToMove[0].from.row === to.row &&
        cardsToMove[0].from.column === to.column
      ) {
        return; // Tocó la misma casilla de origen: cancelar sin hacer nada
      }

      await handleMoveCardsBatch(cardsToMove, to, shouldInsert);
      return;
    }

    // Casilla vacía y sin cartas seleccionadas: abrir el modal de agregar
    // cartas apuntando a esta posición (en cualquier dispositivo). Alternar
    // el reverso decorativo se movió a un botón dentro de ese mismo modal.
    if (!cardAtPosition) {
      setTargetPosition({ page: targetPage, row, column: col });
      setShowMobileCardModal(true);
      return;
    }

    // If no selected card, handle removal as before
    if (cardAtPosition) {
      const positionKey = `${targetPage}-${row}-${col}`;

      if (addQueueRef.current.has(positionKey)) {
        addQueueRef.current.delete(positionKey);
        updateExistingCards((prev) => {
          const next = { ...prev };
          delete next[positionKey];
          return next;
        });
        return;
      }

      if (cardAtPosition.existing?.isOptimistic) {
        if (addSaveInFlightRef.current) {
          pendingDeleteRef.current.set(
            positionKey,
            cardAtPosition.existing.cardId
          );
        }
        updateExistingCards((prev) => {
          const next = { ...prev };
          delete next[positionKey];
          return next;
        });
        return;
      }

      // Remove card from position
      if (cardAtPosition.isPending) {
        setPendingChanges((prev) =>
          prev.filter(
            (change) =>
              !(
                change.position.page === targetPage &&
                change.position.row === row &&
                change.position.column === col
              )
          )
        );
      } else {
        // Mark existing card for removal and auto-save
        try {
          // Remove from server. Identificamos la fila por su propio id
          // (listCardId) cuando está disponible — si hay copias duplicadas
          // de la misma carta en otras posiciones, borrar solo por cardId
          // podría eliminar la copia equivocada.
          if (cardAtPosition.existing?.cardId) {
            const deleteUrl = cardAtPosition.existing.id
              ? `/api/lists/${listId}/cards/${cardAtPosition.existing.cardId}?listCardId=${cardAtPosition.existing.id}`
              : `/api/lists/${listId}/cards/${cardAtPosition.existing.cardId}`;
            const response = await fetch(deleteUrl, {
              method: "DELETE",
            });

            if (!response.ok) {
              const errorData = await response.json();
              throw new Error(tx(`Error eliminando carta: ${errorData.error}`, `Couldn't remove card: ${errorData.error}`));
            }

            // Update local state
            updateExistingCards((prev) => {
              const next = { ...prev };
              delete next[positionKey];
              return next;
            });
          }
        } catch (error) {
          console.error("Error eliminando carta:", error);
          toast.error(tx("Error al eliminar carta automáticamente", "Couldn't auto-remove the card"));
        }
      }
    }
  };

  const handleCardClick = (card: CardWithCollectionData) => {
    setSelectedCard(card);
    setShowLargeImage(true);
  };

  if (loading) {
    return (
      <div className="flex h-full w-full bg-oh-bg" aria-busy>
        {/* Escritorio: catálogo a la izquierda */}
        <div className="hidden w-[300px] shrink-0 flex-col gap-4 border-r border-oh-border bg-oh-surface p-4 md:flex lg:w-[400px] xl:w-[450px]">
          <Skeleton className="h-3 w-20 rounded-full" />
          <Skeleton className="h-12 w-full rounded-full" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-28 rounded-full" />
            <Skeleton className="h-10 w-24 rounded-full" />
          </div>
          <div className="grid grid-cols-3 gap-x-2.5 gap-y-4">
            {Array.from({ length: 12 }).map((_, index) => (
              <Skeleton key={index} className="aspect-[5/7] w-full rounded-[10px]" />
            ))}
          </div>
        </div>
        {/* Carpeta (celular y escritorio) */}
        <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 md:p-6">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3 w-24 rounded-full" />
              <Skeleton className="h-7 w-48 max-w-full" />
            </div>
            <Skeleton className="h-11 w-11 shrink-0 rounded-full md:w-32" />
          </div>
          <Skeleton className="min-h-[320px] w-full flex-1 rounded-oh-card" />
        </div>
      </div>
    );
  }

  if (!list) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-oh-bg p-4">
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" aria-hidden />}
          title={tx("Lista no encontrada", "List not found")}
          description={tx(
            "La lista que buscas no existe o no tienes permisos para verla.",
            "The list you're looking for doesn't exist or you don't have permission to view it."
          )}
          action={
            <Link href="/lists" className={OH_LINK_BUTTON}>
              {tx("Volver a las listas", "Back to lists")}
            </Link>
          }
        />
      </div>
    );
  }

  if (list && isOwner === false) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-oh-bg p-4">
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6" aria-hidden />}
          title={tx("No tienes permisos", "You don't have permission")}
          description={tx("Tu permiso en esta carpeta no deja editar sus cartas.", "Your access to this folder doesn't allow editing its cards.")}
          action={
            <Link href="/lists" className={OH_LINK_BUTTON}>
              {tx("Volver a las listas", "Back to lists")}
            </Link>
          }
        />
      </div>
    );
  }

  /* ─────────── Piezas compartidas (Noir & Oro) ─────────── */

  // Modo asignar sin cartas tocadas: acceso directo a los consignatarios.
  const assignHint = (
    <div className="oh-rise mb-3 flex items-center justify-between gap-3 rounded-oh-card border border-oh-border bg-oh-gold-soft/60 p-3">
      <p className="text-[13px] leading-snug text-oh-ink">
        {tx("Toca cartas para agregarlas a la cola de asignación.", "Tap cards to add them to the assignment queue.")}
      </p>
      <OhButton
        size="sm"
        variant="secondary"
        onClick={() => setShowConsignorManager(true)}
        className="shrink-0"
      >
        <Palette className="h-3.5 w-3.5" aria-hidden />
        {tx("Ver consignatarios", "View consignors")}
      </OhButton>
    </div>
  );

  // Cartas seleccionadas (modo mover / asignar).
  const selectionIndicator = (
    <div className="oh-rise mb-3 flex flex-col gap-2 rounded-oh-card border border-oh-gold/50 bg-oh-gold-soft p-3">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-8 shrink-0 items-center justify-center rounded-md bg-oh-primary font-oh-mono text-sm font-semibold tabular-nums text-oh-on-primary">
          {movingCards.length}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-oh-gold-ink">
            {selectMode === "assign" ? tx("Asignar consignatario", "Assign consignor") : tx("Modo mover", "Move mode")}
          </p>
          <p className="text-xs leading-snug text-oh-ink/80">
            {selectMode === "move" && isChoosingDestination
              ? insertMode
                ? tx("Modo insertar: lo que haya en la casilla se recorrerá", "Insert mode: whatever is in the slot will shift over")
                : tx("Toca la casilla destino", "Tap the destination slot")
              : tx(
                  `${movingCards.length} carta(s) seleccionada(s) — toca más cartas para agregarlas`,
                  `${movingCards.length} card(s) selected — tap more cards to add them`
                )}
          </p>
        </div>
        <IconButton
          aria-label={tx("Cancelar", "Cancel")}
          title={tx("Cancelar", "Cancel")}
          tone="ghost"
          onClick={cancelMovingCards}
          className="-mr-1"
        >
          <X className="h-4 w-4" aria-hidden />
        </IconButton>
      </div>

      {selectMode === "move" && !isChoosingDestination && (
        <OhButton
          size="sm"
          block
          onClick={() => setIsChoosingDestination(true)}
          disabled={movingCards.length === 0}
        >
          {tx("Elegir destino", "Choose destination")}
          <ChevronRight className="h-4 w-4" aria-hidden />
        </OhButton>
      )}

      {selectMode === "move" && isChoosingDestination && (
        <>
          <OhButton
            size="sm"
            block
            variant={insertMode ? "primary" : "secondary"}
            aria-pressed={insertMode}
            onClick={() => setInsertMode((prev) => !prev)}
            title={tx(
              "En vez de acomodar en huecos vacíos, inserta aquí y recorre lo que ya había",
              "Instead of filling empty slots, insert here and shift what was already there"
            )}
          >
            {insertMode ? <Check className="h-4 w-4" aria-hidden /> : null}
            {tx("Insertar (recorre lo existente)", "Insert (shifts existing cards)")}
          </OhButton>
          <OhButton
            size="sm"
            block
            variant="ghost"
            onClick={() => setIsChoosingDestination(false)}
            className="text-oh-subtle"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {tx("Volver a editar selección", "Back to editing selection")}
          </OhButton>
        </>
      )}

      {selectMode === "assign" && isAdmin && list && (
        <ConsignorPicker
          listId={list.id}
          selectedListCardIds={movingCards.map((m) => m.listCardId)}
          onAssigned={(consignor) =>
            handleConsignorAssigned(
              movingCards.map((m) => m.listCardId),
              consignor
            )
          }
          disabled={movingCards.length === 0}
          trigger={
            <button
              type="button"
              disabled={movingCards.length === 0}
              className="oh-press inline-flex h-9 w-full items-center justify-center rounded-oh-control bg-oh-primary px-3.5 text-[13px] font-semibold text-oh-on-primary outline-none focus-visible:ring-2 focus-visible:ring-oh-gold disabled:cursor-not-allowed disabled:opacity-45"
            >
              {tx("Asignar a…", "Assign to…")}
            </button>
          }
        />
      )}
    </div>
  );

  // Orden del catálogo (solo lo que de verdad cambia el orden).
  const sortChoices = [
    { value: "", label: tx("Orden de colección", "Collection order") },
    { value: "Most variants", label: tx("Más variantes", "Most variants") },
    { value: "Less variants", label: tx("Menos variantes", "Fewest variants") },
  ];
  const currentSortLabel = sortChoices.find((o) => o.value === selectedSort)?.label;
  const sortChip = (
    <ActionMenu
      title={tx("Ordenar", "Sort")}
      items={sortChoices.map((option) => ({
        label: option.label,
        icon:
          option.value === selectedSort ? (
            <Check className="h-4 w-4" aria-hidden />
          ) : (
            <span className="h-4 w-4" />
          ),
        onSelect: () => setSelectedSort(option.value),
      }))}
      trigger={
        <button
          type="button"
          className={cn(
            OH_CHIP,
            selectedSort
              ? "border-transparent bg-oh-primary text-oh-on-primary"
              : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30"
          )}
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden />
          <span className="max-w-[140px] truncate">
            {selectedSort ? currentSortLabel : tx("Ordenar", "Sort")}
          </span>
        </button>
      }
    />
  );

  const filtersAreTouchable =
    selectedColors.length > 0 ||
    selectedRarities.length > 0 ||
    selectedCategories.length > 0 ||
    selectedCounter !== "" ||
    selectedTrigger !== "" ||
    selectedEffects.length > 0 ||
    selectedTypes.length > 0 ||
    selectedSets.length > 0 ||
    selectedCosts.length > 0 ||
    selectedPower.length > 0 ||
    selectedAttributes.length > 0 ||
    selectedCodes.length > 0 ||
    selectedAltArts.length > 0;

  const priceLabelOf = (card: CardWithCollectionData) => {
    const priceValue = getCardPriceValue(card);
    return priceValue !== null ? formatCurrency(priceValue) : null;
  };

  // Carrito del modal «Agregar cartas»: totales y texto del botón principal.
  const cartCardQty = cartCardItems.reduce((sum, s) => sum + s.quantity, 0);
  const cartSleeveQty = cartSleeveItems.reduce((sum, s) => sum + s.quantity, 0);
  const pendingCount = cartCardQty + cartSleeveQty;
  const confirmLabel = (() => {
    const parts = [];
    if (cartCardQty > 0)
      parts.push(
        tx(`${cartCardQty} carta${cartCardQty !== 1 ? "s" : ""}`, `${cartCardQty} card${cartCardQty !== 1 ? "s" : ""}`)
      );
    if (cartSleeveQty > 0)
      parts.push(`${cartSleeveQty} sleeve${cartSleeveQty !== 1 ? "s" : ""}`);
    return tx(`Agregar ${parts.join(" y ")}`, `Add ${parts.join(" and ")}`);
  })();
  const confirmButton = (
    <ConfirmAddButton
      label={confirmLabel}
      busy={isAddingBatch || isApplyingSleeve}
      disabled={isAddingBatch || isApplyingSleeve}
      onConfirm={handleConfirmCart}
    />
  );
  const pendingRows = cartItems.map((item, index) =>
    item.kind === "sleeve" ? (
      <PendingRow
        key={`sleeve-${item.id}`}
        index={index}
        src={item.imageUrl}
        name={item.name}
        detail="Sleeve"
        quantity={item.quantity}
        onDecrement={() => updateStagedSleeveQuantity(item.id, -1)}
        onIncrement={() => updateStagedSleeveQuantity(item.id, 1)}
        onRemove={() => removeStagedSleeve(item.id)}
      />
    ) : (
      <PendingRow
        key={item.card.id}
        index={index}
        src={item.card.src}
        name={item.card.name}
        detail={item.card.code}
        quantity={item.quantity}
        onDecrement={() => updateAddSelectionQuantity(item.card.id, -1)}
        onIncrement={() => updateAddSelectionQuantity(item.card.id, 1)}
        onRemove={() => removeFromAddSelection(item.card.id)}
      />
    )
  );

  const optionsMenuProps = {
    listId,
    router,
    onExportCsv: exportListToCsv,
    onExportZip: isAdmin ? downloadImagesZip : undefined,
    zipLoading,
    onDeleteClick: handleDeleteClick,
    onRefresh: handleRefreshCards,
    isRefreshing,
    onOpenSnapshots:
      isOwner && !list?.isCollection
        ? () => setShowSnapshotsDrawer(true)
        : undefined,
    onOpenReport: isAdmin ? () => setShowReportDrawer(true) : undefined,
    onOpenConsignmentReport: isAdmin
      ? () => setShowConsignmentReport(true)
      : undefined,
    onOpenConsignorManager: isAdmin
      ? () => setShowConsignorManager(true)
      : undefined,
    onToggleAssignMode: isAdmin ? toggleAssignMode : undefined,
    isAssignModeActive: selectMode === "assign",
  };
  const folderOptionsExtra = {
    pageTools: {
      jumpToPageInput,
      onJumpToPageInputChange: setJumpToPageInput,
      onJumpToPage: handleJumpToPage,
      onInsertPage: openInsertPageDialog,
      canInsertPage: Boolean(isOwner),
    },
    onToggleMoveMode: isOwner ? toggleMoveMode : undefined,
    isMoveModeActive: selectMode === "move",
  };

  const salePriceMenu = isAdmin ? (
    <SalePriceMenu
      label={pricingLabel}
      active={activeSource}
      isOwner={Boolean(isOwner)}
      onPick={(source) => {
        setPricingDraftSource(source);
        setShowPricing(true);
      }}
      onOpenSettings={() => {
        setPricingDraftSource(null);
        setShowPricing(true);
      }}
    />
  ) : null;

  const totalValueLabel =
    folderTotalValue.totalValue > 0
      ? formatCurrency(folderTotalValue.totalValue, folderTotalValue.currency)
      : null;

  return (
    <div className="flex h-full w-full flex-col bg-oh-bg text-oh-ink">
      <div className="flex flex-1 overflow-hidden">
        {!isMobile && (
          <aside
            aria-label={tx("Catálogo de cartas", "Card catalog")}
            className="flex min-h-0 w-[300px] shrink-0 flex-col border-r border-oh-border bg-oh-surface lg:w-[400px] xl:w-[450px]"
          >
            <div className="hidden justify-center gap-5 border-b border-oh-border px-5 py-3">
              <SearchFilters
                search={search}
                setSearch={setSearch}
                selectedColors={selectedColors}
                setSelectedColors={setSelectedColors}
                selectedRarities={selectedRarities}
                setSelectedRarities={setSelectedRarities}
                selectedCategories={selectedCategories}
                setSelectedCategories={setSelectedCategories}
                selectedCounter={selectedCounter}
                setSelectedCounter={setSelectedCounter}
                selectedTrigger={selectedTrigger}
                setSelectedTrigger={setSelectedTrigger}
                selectedEffects={selectedEffects}
                setSelectedEffects={setSelectedEffects}
                selectedTypes={selectedTypes}
                setSelectedTypes={setSelectedTypes}
                setViewSelected={setViewSelected}
                selectedSets={selectedSets}
                setSelectedSets={setSelectedSets}
                selectedCosts={selectedCosts}
                setSelectedCosts={setSelectedCosts}
                selectedPower={selectedPower}
                setSelectedPower={setSelectedPower}
                selectedAttributes={selectedAttributes}
                setSelectedAttributes={setSelectedAttributes}
                selectedCodes={selectedCodes}
                setSelectedCodes={setSelectedCodes}
                setSelectedAltArts={setSelectedAltArts}
                selectedAltArts={selectedAltArts}
                suggestionsEndpoint="/api/cards/search-suggestions"
              />
            </div>

            <div className="flex shrink-0 flex-col gap-3 border-b border-oh-border px-4 pb-3 pt-4">
              <div className="flex items-baseline justify-between gap-2">
                <Eyebrow>{tx("Catálogo", "Catalog")}</Eyebrow>
                <span className="font-oh-mono text-xs tabular-nums text-oh-subtle">
                  {allFilteredCards.length.toLocaleString(locale)} {tx("cartas", "cards")}
                </span>
              </div>
              <DropdownSearch
                search={search}
                setSearch={setSearch}
                placeholder="Search..."
                suggestionsEndpoint="/api/cards/search-suggestions"
              />
              <div className="oh-scroll-x -mx-4 flex items-center gap-2 px-4">
                <FiltersButton
                  totalFilters={totalFilters}
                  onOpenFilters={() => setIsModalOpen(true)}
                  isTouchable={filtersAreTouchable}
                  onClearFilters={clearAllFilters}
                />
                {sortChip}
              </div>
              <p className="text-xs leading-snug text-oh-subtle">
                {tx(
                  "Haz clic para ponerla en el primer hueco libre o arrástrala a la carpeta.",
                  "Click to place it in the first free slot or drag it into the folder."
                )}
              </p>
            </div>
            <Transition
              show={isModalOpen}
              enter="transition transform duration-300"
              enterFrom="-translate-x-full"
              enterTo="translate-x-0"
              leave="transition transform duration-200"
              leaveFrom="translate-x-0"
              leaveTo="-translate-x-full"
            >
              <FiltersSidebar
                isOpen={isModalOpen}
                setIsOpen={setIsModalOpen}
                search={search}
                setSearch={setSearch}
                selectedColors={selectedColors}
                setSelectedColors={setSelectedColors}
                selectedRarities={selectedRarities}
                setSelectedRarities={setSelectedRarities}
                selectedCategories={selectedCategories}
                setSelectedCategories={setSelectedCategories}
                selectedCounter={selectedCounter}
                setSelectedCounter={setSelectedCounter}
                selectedTrigger={selectedTrigger}
                setSelectedTrigger={setSelectedTrigger}
                selectedEffects={selectedEffects}
                setSelectedEffects={setSelectedEffects}
                selectedTypes={selectedTypes}
                setSelectedTypes={setSelectedTypes}
                selectedSets={selectedSets}
                setSelectedSets={setSelectedSets}
                selectedCosts={selectedCosts}
                setSelectedCosts={setSelectedCosts}
                selectedPower={selectedPower}
                setSelectedPower={setSelectedPower}
                selectedAttributes={selectedAttributes}
                setSelectedAttributes={setSelectedAttributes}
                selectedAltArts={selectedAltArts}
                setSelectedAltArts={setSelectedAltArts}
                selectedCodes={selectedCodes}
                setSelectedCodes={setSelectedCodes}
              />
            </Transition>

            <div
              className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
              ref={scrollContainerRef}
              onScroll={(e) => {
                const scrollTop = (e.target as HTMLDivElement).scrollTop;

                if (scrollTop > 100) {
                  setShowFab(true);
                } else {
                  setShowFab(false);
                }
              }}
            >
              {showFab && <FAB onClick={handleScrollToTop} />}

              {/* Mientras estás en modo asignar pero aún no tocas ninguna
                  carta, mostramos un acceso directo a ver/gestionar
                  consignatarios (colores, totales, desligar) — antes solo
                  aparecía tras seleccionar al menos una carta. */}
              {selectMode === "assign" && movingCards.length === 0 && !isMobile && isAdmin && assignHint}

              {/* Selected Card(s) Indicator */}
              {movingCards.length > 0 && !isMobile && selectionIndicator}

              {viewSelected === "alternate" && (
                <div className="flex flex-col gap-4">
                  {cardListFilteredCards?.map((card, cardIndex) => {
                    const baseMatches = baseCardMatches(
                      card,
                      selectedSets,
                      selectedAltArts
                    );
                    const filteredAlts = getFilteredAlternates(
                      card,
                      selectedSets,
                      selectedAltArts
                    );

                    if (!baseMatches && filteredAlts.length === 0)
                      return null;

                    const variants = (card?.alternates?.length ?? 0) + 1;

                    return (
                      <section
                        key={card._id}
                        className={cn(
                          "flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-bg p-3",
                          cardIndex < 12 && "oh-rise"
                        )}
                        style={{ "--i": cardIndex % 12 } as React.CSSProperties}
                      >
                        <header className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <h2 className="line-clamp-2 text-[15px] font-semibold leading-tight text-oh-ink">
                              {highlightText(card?.name, search)}
                            </h2>
                            <span className="font-oh-mono text-xs tabular-nums text-oh-subtle">
                              {highlightText(card?.code, search)}
                            </span>
                            <span className="flex flex-wrap gap-x-2 text-xs text-oh-subtle">
                              {card?.types.map((type) => (
                                <span key={type.type}>
                                  {highlightText(type.type, search)}
                                </span>
                              ))}
                            </span>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            {card?.rarity ? (
                              <OhBadge>{rarityFormatter(card.rarity)}</OhBadge>
                            ) : null}
                            <span className="flex items-center gap-1 font-oh-mono text-xs tabular-nums text-oh-subtle">
                              <Layers className="h-3.5 w-3.5" aria-hidden />
                              {variants}{" "}
                              <span className="font-oh-sans">
                                {card?.alternates?.length === 0 ? "variant" : "variants"}
                              </span>
                            </span>
                          </div>
                        </header>

                        <div className="grid grid-cols-2 gap-x-2.5 gap-y-4">
                          {baseMatches && (
                            <PickTile
                              src={card?.src}
                              name="Base"
                              detail={card.sets?.map((set) => set.set.title).join(" · ")}
                              highlighted={movingCatalogCardIds.has(card.id)}
                              onAdd={() => handleSidebarCardClick(card)}
                              onPreview={() => handleCardClick(card)}
                              draggable
                              onDragStart={(e) => handleDragStart(e, card, "sidebar")}
                            />
                          )}

                          {filteredAlts.map((alt) => {
                            const setsArray: string[] | undefined =
                              alt?.sets?.map((item: any) =>
                                typeof item === "object" ? item.set.title : item
                              );
                            return (
                              <PickTile
                                key={alt._id}
                                src={alt?.src}
                                name={alt?.alternateArt || alt?.name}
                                detail={setsArray?.join(" · ")}
                                highlighted={movingCatalogCardIds.has(alt.id)}
                                onAdd={() => handleSidebarCardClick(alt)}
                                onPreview={() => handleCardClick(alt)}
                                draggable
                                onDragStart={(e) => handleDragStart(e, alt, "sidebar")}
                              />
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}

              {viewSelected === "list" && (
                <div className="grid grid-cols-3 gap-x-2.5 gap-y-4">
                  {cardListFilteredCards?.map((card, cardIndex) => {
                    const baseMatches = baseCardMatches(
                      card,
                      selectedSets,
                      selectedAltArts
                    );
                    const filteredAlts = getFilteredAlternates(
                      card,
                      selectedSets,
                      selectedAltArts
                    );

                    // Si ni la carta base ni alguna alterna coinciden, no renderizamos nada
                    if (!baseMatches && filteredAlts.length === 0)
                      return null;

                    return (
                      <Fragment key={card._id}>
                        {baseMatches && (
                          <PickTile
                            src={card.src}
                            name={card.name}
                            code={card?.code}
                            price={priceLabelOf(card)}
                            tag={versionTag(card.alternateArt, lang)}
                            title={card?.sets?.[0]?.set?.title || tx("Sin set", "No set")}
                            index={cardIndex}
                            highlighted={movingCatalogCardIds.has(card.id)}
                            onAdd={() => handleSidebarCardClick(card)}
                            onPreview={() => handleCardClick(card)}
                            draggable
                            onDragStart={(e) => handleDragStart(e, card, "sidebar")}
                          />
                        )}

                        {filteredAlts.length > 0 &&
                          filteredAlts.map((alt) => (
                            <PickTile
                              key={alt._id}
                              src={alt.src}
                              name={alt.name || card.name}
                              code={card?.code}
                              price={priceLabelOf(alt)}
                              tag={versionTag(alt.alternateArt, lang)}
                              title={alt?.sets?.[0]?.set?.title || tx("Sin set", "No set")}
                              index={cardIndex}
                              highlighted={movingCatalogCardIds.has(alt.id)}
                              onAdd={() => handleSidebarCardClick(alt)}
                              onPreview={() => handleCardClick(alt)}
                              draggable
                              onDragStart={(e) => handleDragStart(e, alt, "sidebar")}
                            />
                          ))}
                      </Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}

        <div className="flex-1 overflow-auto">
          {list.isOrdered ? (
            <div className="h-full md:pb-4">
              <div className="flex h-full flex-col">
                {/* Escritorio: encabezado en una fila (título · páginas · valor y acciones) */}
                {!isMobile && (
                  <div className="oh-rise flex shrink-0 items-center justify-between gap-4 px-6 pb-3 pt-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <IconButton
                        aria-label={tx("Volver a mis carpetas", "Back to my folders")}
                        title={tx("Volver", "Back")}
                        onClick={() => router.push("/lists")}
                      >
                        <ArrowLeft className="h-5 w-5" aria-hidden />
                      </IconButton>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <Eyebrow>{tx("Agregar cartas", "Add cards")}</Eyebrow>
                        <DisplayTitle className="truncate text-[26px] lg:text-[32px]">
                          {list.name}
                        </DisplayTitle>
                      </div>
                    </div>

                    {/* Navegación de páginas (centro) */}
                    <div className="flex shrink-0 items-center gap-1 rounded-full border border-oh-border bg-oh-surface p-1 shadow-oh-xs">
                      <IconButton
                        aria-label={tx("Página anterior", "Previous page")}
                        tone="ghost"
                        size="sm"
                        onClick={navigatePrev}
                        disabled={currentPage <= 0}
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden />
                      </IconButton>

                      <div className="min-w-[104px] px-1 text-center">
                        <div className="font-oh-mono text-sm font-semibold tabular-nums text-oh-ink">
                          {currentPage === 0
                            ? tx("Portada", "Cover")
                            : tx(`Página ${currentPage}`, `Page ${currentPage}`)}
                        </div>
                        <div className="text-[11px] text-oh-subtle">
                          {currentPage === 0
                            ? "Cover"
                            : currentPage > getMaxUsedPage()
                            ? tx("Nueva", "New")
                            : tx("Existente", "Existing")}
                        </div>
                      </div>

                      <IconButton
                        aria-label={tx("Página siguiente", "Next page")}
                        tone="ghost"
                        size="sm"
                        onClick={navigateNext}
                        disabled={currentPage >= getMaxNavigablePage()}
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden />
                      </IconButton>
                    </div>

                    {/* Valor total + precio de venta + menú de opciones */}
                    <div className="flex min-w-0 items-center justify-end gap-3">
                      {totalValueLabel && (
                        <div className="flex flex-col items-end">
                          <span className="text-xs text-oh-subtle">{tx("Valor Total", "Total Value")}</span>
                          <span className="font-oh-mono text-lg font-semibold tabular-nums text-oh-gold-ink">
                            {totalValueLabel}
                          </span>
                        </div>
                      )}
                      {salePriceMenu}
                      <FolderOptionsMenu
                        {...optionsMenuProps}
                        {...folderOptionsExtra}
                        variant="labeled"
                      />
                    </div>
                  </div>
                )}

                {/* Celular: fila compacta (volver · título y valor · acciones) */}
                {isMobile && (
                  <div className="oh-rise flex shrink-0 items-center gap-1.5 border-b border-oh-border/70 px-2 pb-2.5 pt-1.5">
                    <IconButton
                      aria-label={tx("Volver a mis carpetas", "Back to my folders")}
                      tone="ghost"
                      onClick={() => router.push("/lists")}
                    >
                      <ArrowLeft className="h-5 w-5" aria-hidden />
                    </IconButton>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <Eyebrow className="text-[11px]">{tx("Agregar cartas", "Add cards")}</Eyebrow>
                      <h1 className="truncate font-oh-display text-[22px] leading-tight text-oh-ink">
                        {list?.name || tx("Cargando...", "Loading...")}
                      </h1>
                      {totalValueLabel && (
                        <p className="font-oh-mono text-[13px] font-semibold tabular-nums text-oh-gold-ink">
                          {totalValueLabel}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {salePriceMenu}
                      <FolderOptionsMenu
                        {...optionsMenuProps}
                        {...folderOptionsExtra}
                        variant="icon"
                      />
                    </div>
                  </div>
                )}

                {/* Folder Container with navigation logic from page.tsx */}
                {list.isOrdered && (
                  <div
                    className="relative flex h-full w-full flex-col overflow-hidden bg-oh-bg"
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                  >
                    {/* Celular: página actual arriba */}
                    {folderDimensions.showSinglePage && (
                      <div className="pointer-events-none absolute left-4 right-4 top-3 z-10 flex justify-center">
                        <div className="rounded-oh-control border border-oh-border bg-oh-raised/90 px-4 py-1.5 font-oh-mono text-[13px] font-semibold tabular-nums text-oh-ink shadow-oh-card backdrop-blur">
                          {currentPage === 0
                            ? tx("Cubierta Interior", "Inside Cover")
                            : tx(
                                `Página ${currentPage} de ${Math.max(getMaxNavigablePage(), getMaxUsedPage() || 1)}`,
                                `Page ${currentPage} of ${Math.max(getMaxNavigablePage(), getMaxUsedPage() || 1)}`
                              )}
                        </div>
                      </div>
                    )}

                    {/* Folder Container (same structure as page.tsx) */}
                    <div className="relative flex min-h-0 flex-1 items-center justify-center p-2 md:p-4">
                      <SalePriceContext.Provider value={saleValueOf}>
                      <BookFlipContainer
                        name={list.name}
                        color={list.color || "white"}
                        dimensions={folderDimensions}
                        currentPage={currentPage}
                        totalPages={Math.max(
                          getMaxNavigablePage(),
                          getMaxUsedPage() || 1
                        )}
                        maxRows={list.maxRows || 3}
                        maxColumns={list.maxColumns || 3}
                        cardCount={
                          existingCards ? Object.keys(existingCards).length : 0
                        }
                        totalValueLabel={folderTotalLabel || undefined}
                        shareUrl={shareUrl || undefined}
                        createGrid={createGrid}
                        getCardsForPage={getCardsForPage}
                        isEditing={true}
                        onCardClick={handleCardClick}
                        onPositionClick={handlePositionClick}
                        onDragHandlers={{
                          onDragOver: handleDragOver,
                          onDragEnter: handleDragEnter,
                          onDragLeave: handleDragLeave,
                          onDrop: handleDrop,
                        }}
                        onCardDragStart={handleGridCardDragStart}
                        dragOverPosition={dragOverPosition}
                        movingCardIds={movingCardIds}
                        cardTapMode={cardTapMode}
                        canEditPrice={Boolean(isOwner)}
                        onEditPrice={openPriceEdit}
                        onToggleSold={openSoldEdit}
                        onToggleMissing={
                          list.purpose === "GENERAL"
                            ? handleToggleMissingStatus
                            : undefined
                        }
                        onToggleMove={toggleMovingCard}
                        onUnassignConsignor={handleUnassignConsignor}
                        onRemoveBackcard={toggleBackcardAt}
                        priceField={activeSource === "market" ? "marketPrice" : "midPrice"}
                        displayCurrency={list.displayCurrency}
                        exchangeRate={list.exchangeRate}
                        showInteriorPage={true} // add-cards shows interior page for proper synchronization
                        onPageChange={(pageIndex) => {
                          hasUserNavigated.current = true; // Mark that user has manually navigated
                          setCurrentPage(pageIndex);
                          currentPageRef.current = pageIndex;
                        }}
                        onNavigationReady={setNavigationFunctions}
                        // 🔄 Navigation inside folder
                        showNavigationButtons={true}
                        onNavigatePrev={navigatePrev}
                        onNavigateNext={navigateNext}
                        maxNavigablePage={getMaxNavigablePage()}
                      />
                      </SalePriceContext.Provider>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Lista simple */
            <div className="min-h-full bg-oh-bg px-4 py-4 md:p-6">
              <div className="mx-auto max-w-4xl">
                {/* Encabezado: escritorio en una fila, celular en dos */}
                <div className="mb-5 flex flex-col gap-3 md:mb-6">
                  {/* Versión Desktop */}
                  {!isMobile && (
                    <div className="oh-rise flex items-end justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <OhButton
                          variant="secondary"
                          size="sm"
                          onClick={() => router.push("/lists")}
                        >
                          <ArrowLeft className="h-4 w-4" aria-hidden />
                          {tx("Mis Listas", "My Lists")}
                        </OhButton>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <Eyebrow className="flex items-center gap-1.5">
                            <List className="h-3.5 w-3.5" aria-hidden />
                            {tx("Lista", "List")}
                          </Eyebrow>
                          <DisplayTitle className="truncate text-[30px]">
                            {list.name}
                          </DisplayTitle>
                        </div>
                      </div>

                      {/* Información de la lista */}
                      <div className="flex flex-col items-end">
                        <p className="text-sm text-oh-subtle">
                          <span className="font-oh-mono tabular-nums text-oh-ink">
                            {simpleListCards.length}
                          </span>{" "}
                          {tx("cartas en tu lista", "cards in your list")}
                        </p>
                        {totalValueLabel && (
                          <p className="font-oh-mono text-lg font-semibold tabular-nums text-oh-gold-ink">
                            {totalValueLabel}
                          </p>
                        )}
                      </div>

                      <FolderOptionsMenu {...optionsMenuProps} variant="labeled" />
                    </div>
                  )}

                  {/* Versión Móvil */}
                  {isMobile && (
                    <div className="oh-rise flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <IconButton
                          aria-label={tx("Volver a mis listas", "Back to my lists")}
                          tone="ghost"
                          onClick={() => router.push("/lists")}
                          className="-ml-2"
                        >
                          <ArrowLeft className="h-5 w-5" aria-hidden />
                        </IconButton>

                        <div className="flex min-w-0 flex-1 flex-col">
                          <Eyebrow className="text-[11px]">{tx("Lista", "List")}</Eyebrow>
                          <h1 className="truncate font-oh-display text-[22px] leading-tight text-oh-ink">
                            {list.name}
                          </h1>
                        </div>

                        <FolderOptionsMenu {...optionsMenuProps} variant="icon" />
                      </div>

                      <div className="flex items-center gap-2 pl-1 text-[13px] text-oh-subtle">
                        <span>
                          <span className="font-oh-mono tabular-nums text-oh-ink">
                            {simpleListCards.length}
                          </span>{" "}
                          {tx("cartas en tu lista", "cards in your list")}
                        </span>
                        {totalValueLabel && (
                          <>
                            <span aria-hidden className="text-oh-faint">·</span>
                            <span className="font-oh-mono font-semibold tabular-nums text-oh-gold-ink">
                              {totalValueLabel}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Drop Zone / List Container */}
                <div
                  className="min-h-96 rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-xs"
                  onDragOver={handleDragOver}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggedCard) {
                      handleSimpleCardAdd(draggedCard.card);
                      setDraggedCard(null);
                    }
                  }}
                >
                  {simpleListCards.length === 0 ? (
                    <div className="flex min-h-96 items-center justify-center">
                      <EmptyState
                        icon={<Plus className="h-6 w-6" aria-hidden />}
                        title={tx("Lista vacía", "Empty list")}
                        description={tx(
                          "Agrega cartas arrastrándolas desde la barra lateral o haciendo click en ellas",
                          "Add cards by dragging them from the sidebar or clicking them"
                        )}
                        action={
                          <ul className="flex flex-col gap-1.5 text-sm text-oh-subtle">
                            <li className="flex items-center gap-2">
                              <Move className="h-4 w-4 text-oh-gold-ink" aria-hidden />
                              <span>
                                <strong className="text-oh-ink">{tx("Arrastra", "Drag")}</strong> {tx("una carta aquí", "a card here")}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <MousePointerClick className="h-4 w-4 text-oh-gold-ink" aria-hidden />
                              <span>
                                <strong className="text-oh-ink">{tx("Click", "Click")}</strong> {tx("en cartas del sidebar", "cards in the sidebar")}
                              </span>
                            </li>
                          </ul>
                        }
                      />
                    </div>
                  ) : (
                    <div className="p-3 md:p-6">
                      {/* List Header */}
                      <div className="mb-4 flex items-center justify-between gap-3 border-b border-oh-border px-1 pb-3 md:mb-5 md:pb-4">
                        <h3 className="flex items-center gap-2 font-oh-display text-xl text-oh-ink">
                          <Layers className="h-5 w-5 text-oh-gold-ink" aria-hidden />
                          {tx("Cartas en la lista", "Cards in the list")}
                        </h3>
                        <div className="text-sm text-oh-subtle">
                          Total:{" "}
                          <span className="font-oh-mono font-semibold tabular-nums text-oh-ink">
                            {simpleListCards.reduce(
                              (sum, item) => sum + item.quantity,
                              0
                            )}
                          </span>{" "}
                          {tx("cartas", "cards")}
                        </div>
                      </div>

                      {/* Cards */}
                      <ul className="flex flex-col gap-2.5">
                        {simpleListCards.map((item, index) => (
                          <li
                            key={item.card.id}
                            className={cn(
                              "group relative flex items-center gap-3 rounded-oh-card border border-oh-border bg-oh-bg p-2.5 pr-3 transition-colors hover:border-oh-ink/30 md:gap-4 md:p-3",
                              index < 12 && "oh-rise"
                            )}
                            style={{ "--i": index % 12 } as React.CSSProperties}
                          >
                            {/* Card Image */}
                            <div
                              className="oh-press w-16 shrink-0 cursor-pointer overflow-hidden rounded-[10px] ring-1 ring-oh-border/70 md:w-20"
                              onClick={() => handleCardClick(item.card)}
                            >
                              <LazyImage
                                src={item.card.src}
                                fallbackSrc="/assets/images/backcard.webp"
                                alt={item.card.name}
                                className="w-full"
                                size="small"
                              />
                            </div>

                            {/* Card Info */}
                            <div
                              className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5"
                              onClick={() => handleCardClick(item.card)}
                            >
                              <h4 className="truncate font-semibold text-oh-ink">
                                {item.card.name}
                              </h4>
                              <p className="font-oh-mono text-[13px] tabular-nums text-oh-subtle">
                                {item.card.code}
                              </p>
                              <p className="truncate text-xs text-oh-subtle">
                                {item.card.set}
                              </p>
                              {item.card.types &&
                                item.card.types.length > 0 && (
                                  <p className="hidden truncate text-xs text-oh-subtle md:block">
                                    {item.card.types
                                      .map((t) => t.type)
                                      .join(", ")}
                                  </p>
                                )}

                              {/* Price Display */}
                              {(() => {
                                const priceValue = getListCardPriceValue(item);
                                if (priceValue !== null) {
                                  return (
                                    <p className="mt-1 font-oh-mono text-sm font-semibold tabular-nums text-oh-gold-ink">
                                      {formatCurrency(
                                        priceValue,
                                        item.customCurrency ||
                                          item.card.priceCurrency
                                      )}
                                    </p>
                                  );
                                }
                                return null;
                              })()}
                            </div>

                            {/* Quantity Controls */}
                            <div className="flex shrink-0 items-center rounded-full border border-oh-border bg-oh-surface">
                              <button
                                type="button"
                                aria-label={tx(`Una menos de ${item.card.name}`, `One less ${item.card.name}`)}
                                onClick={() =>
                                  handleSimpleQuantityChange(
                                    item.card.id,
                                    item.quantity - 1
                                  )
                                }
                                className={OH_STEP}
                              >
                                <Minus className="h-4 w-4" aria-hidden />
                              </button>

                              <span className="min-w-[1.75rem] text-center font-oh-mono font-semibold tabular-nums text-oh-ink">
                                {item.quantity}
                              </span>

                              <button
                                type="button"
                                aria-label={tx(`Una más de ${item.card.name}`, `One more ${item.card.name}`)}
                                onClick={() =>
                                  handleSimpleQuantityChange(
                                    item.card.id,
                                    item.quantity + 1
                                  )
                                }
                                className={OH_STEP}
                              >
                                <Plus className="h-4 w-4" aria-hidden />
                              </button>
                            </div>

                            {/* Quitar (escritorio: aparece al pasar el mouse) */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSimpleQuantityChange(item.card.id, 0);
                              }}
                              className="oh-press absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full border border-oh-border bg-oh-raised text-oh-live shadow-oh-card transition-opacity duration-200 hover:bg-oh-live-soft md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
                              title={tx("Eliminar carta", "Remove card")}
                              aria-label={tx(`Eliminar ${item.card.name}`, `Remove ${item.card.name}`)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Card Modal */}
      {showCardModal && selectedCard && (
        isSimpleModalDon ? (
          <DonModal
            selectedCard={selectedCard}
            setIsOpen={setShowCardModal}
            alternatesCards={alternatesCards}
            setSelectedCard={handleSelectedCardChange}
            baseCard={selectedCard}
          />
        ) : (
          <CardModal
            selectedCard={selectedCard}
            setIsOpen={setShowCardModal}
            alternatesCards={alternatesCards}
            setSelectedCard={handleSelectedCardChange}
            baseCard={selectedCard}
          />
        )
      )}

      {/* «Agregar cartas»: celular = pantalla completa (catálogo + barra «N por agregar»);
          escritorio = filtros · catálogo · «Por agregar» a la derecha. */}
      {showMobileCardModal && (
        <Dialog
          open={showMobileCardModal}
          onOpenChange={(open) => {
            setShowMobileCardModal(open);
            if (!open) {
              setTargetPosition(null); // Clear target position on modal close
              clearAddSelection();
              setAddModalTab("cards");
              setSetsTabQuery("");
              setShowAddCardsFiltersDrawer(false);
            }
          }}
        >
          <DialogContent className="flex h-full w-full max-w-none flex-col gap-0 overflow-hidden rounded-none border-oh-border bg-oh-bg p-0 font-oh-sans text-oh-ink sm:rounded-none md:h-[90vh] md:max-h-[900px] md:w-[1400px] md:max-w-[95vw] md:rounded-oh-modal [&>button:last-child]:hidden">
            <DialogHeader className="flex shrink-0 flex-row items-center justify-between gap-3 space-y-0 border-b border-oh-border px-4 py-2.5 text-left md:px-6 md:py-4">
              <div className="flex min-w-0 flex-col">
                <Eyebrow className="truncate text-[11px] md:text-xs">{list.name}</Eyebrow>
                <DialogTitle className="font-oh-display text-[24px] font-normal leading-tight tracking-[-0.015em] text-oh-ink md:text-[28px]">
                  {tx("Agregar cartas", "Add cards")}
                </DialogTitle>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {targetPosition && typeof targetBackcardImageUrl === "string" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleBackcardAt(targetPosition);
                      setShowMobileCardModal(false);
                    }}
                    className="oh-press inline-flex h-10 items-center gap-1.5 rounded-oh-control bg-oh-live-soft px-3.5 text-[13px] font-semibold text-oh-live"
                    title={tx("Quitar el sleeve colocado en esta casilla", "Remove the sleeve placed in this slot")}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                    {tx("Quitar sleeve", "Remove sleeve")}
                  </button>
                )}
                <DialogClose asChild>
                  <IconButton aria-label={tx("Cerrar", "Close")} tone="ghost">
                    <X className="h-5 w-5" aria-hidden />
                  </IconButton>
                </DialogClose>
              </div>
            </DialogHeader>

            {/* Filtros en mobile: bottom sheet con pastillas (mismo componente que Card List/Collection/Deck Builder), en desktop viven en la columna izquierda persistente */}
            <MobileFiltersDrawer
              isOpen={showAddCardsFiltersDrawer}
              onClose={() => setShowAddCardsFiltersDrawer(false)}
              selectedColors={selectedColors}
              setSelectedColors={setSelectedColors}
              selectedRarities={selectedRarities}
              setSelectedRarities={setSelectedRarities}
              selectedCategories={selectedCategories}
              setSelectedCategories={setSelectedCategories}
              selectedCounter={selectedCounter}
              setSelectedCounter={setSelectedCounter}
              selectedTrigger={selectedTrigger}
              setSelectedTrigger={setSelectedTrigger}
              selectedEffects={selectedEffects}
              setSelectedEffects={setSelectedEffects}
              selectedTypes={selectedTypes}
              setSelectedTypes={setSelectedTypes}
              selectedSets={selectedSets}
              setSelectedSets={setSelectedSets}
              selectedCosts={selectedCosts}
              setSelectedCosts={setSelectedCosts}
              selectedPower={selectedPower}
              setSelectedPower={setSelectedPower}
              selectedAttributes={selectedAttributes}
              setSelectedAttributes={setSelectedAttributes}
              selectedAltArts={selectedAltArts}
              setSelectedAltArts={setSelectedAltArts}
              selectedCodes={selectedCodes}
              setSelectedCodes={setSelectedCodes}
            />

            {/* Body: filtros (columna izquierda, solo desktop) + grid (centro) + «Por agregar» (columna derecha, solo desktop) */}
            <div className="flex min-h-0 flex-1">
              <div className="hidden min-h-0 w-60 shrink-0 flex-col border-r border-oh-border bg-oh-surface md:flex lg:w-64">
                <div className="shrink-0 border-b border-oh-border p-2">
                  <Segmented<"cards" | "sets" | "sleeves">
                    ariaLabel={tx("Qué agregar", "What to add")}
                    value={addModalTab}
                    onChange={setAddModalTab}
                    full
                    size="sm"
                    className="[&>button]:px-2"
                    options={[
                      { value: "cards", label: tx("Cartas", "Cards") },
                      { value: "sets", label: "Sets" },
                      { value: "sleeves", label: "Sleeves" },
                    ]}
                  />
                </div>
                <div className="flex min-h-0 flex-1">
                  {addModalTab === "cards" && (
                    <FiltersSidebar
                      variant="inline"
                      isOpen={isModalOpen}
                      setIsOpen={setIsModalOpen}
                      search={search}
                      setSearch={setSearch}
                      selectedColors={selectedColors}
                      setSelectedColors={setSelectedColors}
                      selectedRarities={selectedRarities}
                      setSelectedRarities={setSelectedRarities}
                      selectedCategories={selectedCategories}
                      setSelectedCategories={setSelectedCategories}
                      selectedCounter={selectedCounter}
                      setSelectedCounter={setSelectedCounter}
                      selectedTrigger={selectedTrigger}
                      setSelectedTrigger={setSelectedTrigger}
                      selectedEffects={selectedEffects}
                      setSelectedEffects={setSelectedEffects}
                      selectedTypes={selectedTypes}
                      setSelectedTypes={setSelectedTypes}
                      selectedSets={selectedSets}
                      setSelectedSets={setSelectedSets}
                      selectedCosts={selectedCosts}
                      setSelectedCosts={setSelectedCosts}
                      selectedPower={selectedPower}
                      setSelectedPower={setSelectedPower}
                      selectedAttributes={selectedAttributes}
                      setSelectedAttributes={setSelectedAttributes}
                      selectedAltArts={selectedAltArts}
                      setSelectedAltArts={setSelectedAltArts}
                      selectedCodes={selectedCodes}
                      setSelectedCodes={setSelectedCodes}
                    />
                  )}
                  {addModalTab === "sets" && (
                    <div className="flex h-full w-full flex-col">
                      <div className="shrink-0 p-3">
                        <input
                          type="text"
                          value={setsTabQuery}
                          onChange={(e) => setSetsTabQuery(e.target.value)}
                          placeholder={tx("Buscar set...", "Search set...")}
                          className={cn(OH_INPUT, "h-10 text-sm")}
                        />
                      </div>
                      <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3">
                        {setOptions
                          .filter((opt) =>
                            opt.label
                              .toLowerCase()
                              .includes(setsTabQuery.toLowerCase())
                          )
                          .map((opt) => {
                            const isActive =
                              selectedSets.length === 1 &&
                              selectedSets[0] === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() =>
                                  setSelectedSets(isActive ? [] : [opt.value])
                                }
                                className={cn(
                                  "oh-press rounded-xl px-3 py-2 text-left text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oh-gold",
                                  isActive
                                    ? "bg-oh-gold-soft text-oh-gold-ink"
                                    : "text-oh-ink hover:bg-oh-muted"
                                )}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                  {addModalTab === "sleeves" && (
                    <div className="flex h-full w-full flex-col">
                      <div className="shrink-0 p-3">
                        <input
                          type="text"
                          value={sleevesTabQuery}
                          onChange={(e) => setSleevesTabQuery(e.target.value)}
                          placeholder={tx("Buscar sleeve...", "Search sleeve...")}
                          className={cn(OH_INPUT, "h-10 text-sm")}
                        />
                      </div>
                      <p className="px-4 text-xs leading-relaxed text-oh-subtle">
                        {tx(
                          "Elige un reverso temático para colocarlo en la casilla seleccionada.",
                          "Pick a themed sleeve to place in the selected slot."
                        )}
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {addModalTab === "sleeves" ? (
                  <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
                    {typeof targetBackcardImageUrl === "string" && (
                      <div className="oh-rise mb-4 flex items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-3">
                        <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md ring-1 ring-oh-border/70">
                          <LazyImage
                            src={targetBackcardImageUrl}
                            fallbackSrc="/assets/images/backcard.webp"
                            alt={tx("Sleeve actual", "Current sleeve")}
                            className="h-full w-full object-cover"
                            size="small"
                          />
                        </div>
                        <p className="flex-1 text-sm text-oh-ink">
                          {tx("Esta casilla ya tiene un sleeve colocado.", "This slot already has a sleeve.")}
                        </p>
                        <OhButton
                          size="sm"
                          variant="danger"
                          className="shrink-0"
                          disabled={isApplyingSleeve || !targetPosition}
                          onClick={async () => {
                            if (!targetPosition) return;
                            await toggleBackcardAt(targetPosition);
                          }}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden />
                          {tx("Quitar", "Remove")}
                        </OhButton>
                      </div>
                    )}
                    {isLoadingSleeves ? (
                      <div className={PICK_GRID} aria-busy>
                        <span className="sr-only">{tx("Cargando sleeves...", "Loading sleeves...")}</span>
                        {Array.from({ length: 10 }).map((_, index) => (
                          <Skeleton key={index} className="aspect-[5/7] w-full rounded-[10px]" />
                        ))}
                      </div>
                    ) : sleeveProducts.length === 0 ? (
                      <EmptyState
                        icon={<Package className="h-6 w-6" aria-hidden />}
                        title={tx("No hay sleeves disponibles", "No sleeves available")}
                      />
                    ) : (
                      <div className={PICK_GRID}>
                        {sleeveProducts
                          .filter((p) =>
                            p.name
                              .toLowerCase()
                              .includes(sleevesTabQuery.toLowerCase())
                          )
                          .map((p, index) => {
                            const qty = cartSleeveItems.find((s) => s.id === p.id)
                              ?.quantity;
                            const canAdd = Boolean(targetPosition && p.imageUrl);
                            return (
                              <PickTile
                                key={p.id}
                                src={p.imageUrl ?? "/assets/images/backcard.webp"}
                                name={p.name}
                                quantity={qty ?? 0}
                                index={index}
                                disabled={!canAdd}
                                onAdd={() =>
                                  canAdd &&
                                  handleSleevePick({
                                    id: p.id,
                                    name: p.name,
                                    imageUrl: p.imageUrl!,
                                  })
                                }
                                onDecrement={() =>
                                  updateStagedSleeveQuantity(p.id, -1)
                                }
                              />
                            );
                          })}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                <div className="flex shrink-0 flex-col gap-2.5 border-b border-oh-border bg-oh-bg px-4 pb-3 pt-3 md:flex-row md:items-center md:px-6">
                  <div className="min-w-0 flex-1">
                    <DropdownSearch
                      search={search}
                      setSearch={setSearch}
                      placeholder="Search..."
                      suggestionsEndpoint="/api/cards/search-suggestions"
                    />
                  </div>
                  <div className="oh-scroll-x -mx-4 flex items-center gap-2 px-4 md:mx-0 md:shrink-0 md:px-0">
                    <span className="contents md:hidden">
                      <FiltersButton
                        totalFilters={totalFilters}
                        onOpenFilters={() => setShowAddCardsFiltersDrawer(true)}
                        isTouchable={filtersAreTouchable}
                        onClearFilters={clearAllFilters}
                      />
                    </span>
                    {sortChip}
                    <ViewSwitch
                      viewSelected={viewSelected}
                      setViewSelected={setViewSelected}
                      isImages={false}
                    />
                  </div>
                </div>

                {addModalTab === "sets" && selectedSets.length > 0 && (
                  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-oh-border bg-oh-gold-soft/60 px-4 py-2.5 md:px-6">
                    <p className="min-w-0 truncate text-sm text-oh-ink">
                      <span className="font-semibold">
                        {setOptions.find((o) => o.value === selectedSets[0])
                          ?.label ?? selectedSets[0]}
                      </span>
                      {" — "}
                      <span className="font-oh-mono tabular-nums">
                        {allFilteredCards.length}
                      </span>{" "}
                      {tx("carta", "card")}
                      {allFilteredCards.length !== 1 ? "s" : ""}
                    </p>
                    <OhButton
                      size="sm"
                      className="shrink-0"
                      disabled={allFilteredCards.length === 0}
                      onClick={() => handleAddAllFromSet(allFilteredCards)}
                    >
                      {tx("Agregar todas", "Add all")}
                    </OhButton>
                  </div>
                )}

                {/* Content area */}
                <div
                  className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3 md:px-6 md:pt-5"
                  ref={mobileModalScrollRef}
                >
                  <p className="mb-3 text-[13px] text-oh-subtle md:hidden">
                    {tx("Toca una carta para sumarla. Usa − para quitar una.", "Tap a card to add it. Use − to remove one.")}
                  </p>

                  {selectMode === "assign" && movingCards.length === 0 && isAdmin && assignHint}

                  {/* Selected Card(s) Indicator */}
                  {movingCards.length > 0 && selectionIndicator}

                  {addModalTab === "sets" && selectedSets.length === 0 ? (
                    <EmptyState
                      icon={<Package className="h-6 w-6" aria-hidden />}
                      title={tx("Elige un set", "Pick a set")}
                      description={tx("Elige un set a la izquierda para ver sus cartas", "Pick a set on the left to see its cards")}
                    />
                  ) : (
                    <>
                  {viewSelected === "text" && (
                    <div className="grid grid-cols-1 justify-items-center gap-3">
                      {cardListFilteredCards?.map((card) => (
                        <Fragment key={card._id}>
                          <div
                            className={cn(
                              "w-full max-w-[450px] cursor-pointer rounded-oh-card transition-shadow duration-200",
                              cartCardItems.some((s) => s.card.id === card.id) &&
                                "shadow-[0_0_0_3px_rgb(var(--oh-gold-ink))]"
                            )}
                            onClick={() => {
                              handleMobileCardPick(card);
                            }}
                          >
                            <div onClick={(e) => e.stopPropagation()}>
                              <StoreCard
                                card={card}
                                searchTerm={search}
                                viewSelected={viewSelected}
                                selectedRarities={selectedRarities}
                                selectedSets={selectedSets}
                                setSelectedCard={setSelectedCard}
                                setBaseCard={setBaseCard}
                                setAlternatesCards={setAlternatesCards}
                                setIsOpen={setIsOpen}
                                onClick={() => {
                                  handleMobileCardPick(card);
                                }}
                              />
                            </div>
                          </div>
                        </Fragment>
                      ))}
                    </div>
                  )}

                  {viewSelected === "list" && (
                    <div className={PICK_GRID}>
                      {cardListFilteredCards?.map((card, cardIndex) => {
                        const baseMatches = baseCardMatches(
                          card,
                          selectedSets,
                          selectedAltArts
                        );
                        const filteredAlts = getFilteredAlternates(
                          card,
                          selectedSets,
                          selectedAltArts
                        );

                        if (!baseMatches && filteredAlts.length === 0)
                          return null;

                        return (
                          <Fragment key={card._id}>
                            {baseMatches && (
                              <PickTile
                                src={card.src}
                                name={card.name}
                                code={card?.code}
                                price={priceLabelOf(card)}
                                tag={versionTag(card.alternateArt, lang)}
                                title={card?.sets?.[0]?.set?.title || tx("Sin set", "No set")}
                                index={cardIndex}
                                priority={cardIndex < 12}
                                quantity={
                                  cartCardItems.find((s) => s.card.id === card.id)
                                    ?.quantity ?? 0
                                }
                                onAdd={() => handleMobileCardPick(card)}
                                onDecrement={() =>
                                  updateAddSelectionQuantity(card.id, -1)
                                }
                              />
                            )}

                            {filteredAlts.length > 0 &&
                              filteredAlts.map((alt) => (
                                <PickTile
                                  key={alt._id}
                                  src={alt.src}
                                  name={alt.name || card.name}
                                  code={card?.code}
                                  price={priceLabelOf(alt)}
                                  tag={versionTag(alt.alternateArt, lang)}
                                  title={alt?.sets?.[0]?.set?.title || tx("Sin set", "No set")}
                                  index={cardIndex}
                                  quantity={
                                    cartCardItems.find((s) => s.card.id === alt.id)
                                      ?.quantity ?? 0
                                  }
                                  onAdd={() => handleMobileCardPick(alt)}
                                  onDecrement={() =>
                                    updateAddSelectionQuantity(alt.id, -1)
                                  }
                                />
                              ))}
                          </Fragment>
                        );
                      })}
                    </div>
                  )}
                    </>
                  )}
                </div>
                  </>
                )}
              </div>

              {/* Escritorio: «Por agregar» a la derecha (cartas y sleeves juntos, persiste al cambiar de pestaña) */}
              <PendingPanel
                className="hidden md:flex"
                count={pendingCount}
                rows={pendingRows}
                onClear={clearAddSelection}
                confirm={confirmButton}
              />
            </div>

            {/* Celular: barra «N por agregar · Agregar» abajo (en el flujo, no flota) */}
            {(cartCardItems.length > 0 || cartSleeveItems.length > 0) && (
              <PendingBar
                className="md:hidden"
                count={pendingCount}
                busy={isAddingBatch || isApplyingSleeve}
                disabled={isAddingBatch || isApplyingSleeve}
                onOpen={() => setShowPendingSheet(true)}
                onConfirm={handleConfirmCart}
              />
            )}

            {/* Celular: la lista completa de lo que se va a agregar */}
            <PendingSheet
              open={showPendingSheet}
              onOpenChange={setShowPendingSheet}
              count={pendingCount}
              rows={pendingRows}
              onClear={clearAddSelection}
              confirm={confirmButton}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Precio al agregar una carta: hoja en celular, diálogo en escritorio */}
      <ResponsiveModal
        open={priceDrawerOpen}
        onOpenChange={(open) => {
          if (!open && !isPriceSaving) {
            setPriceDrawerOpen(false);
            setPriceDraft(null);
            setTargetPosition(null);
          }
        }}
        title={tx("Agregar carta", "Add card")}
        size="sm"
        footer={
          priceDraft ? (
            <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
              <OhButton
                variant="secondary"
                onClick={() => {
                  setPriceDrawerOpen(false);
                  setPriceDraft(null);
                  setTargetPosition(null);
                }}
              >
                {tx("Cancelar", "Cancel")}
              </OhButton>
              <OhButton onClick={handleConfirmPrice} disabled={isPriceSaving}>
                {isPriceSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    {tx("Guardando...", "Saving...")}
                  </>
                ) : (
                  tx("Agregar carta", "Add card")
                )}
              </OhButton>
            </div>
          ) : undefined
        }
      >
        {priceDraft && (
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-3">
              <div className="w-12 shrink-0 overflow-hidden rounded-[8px] ring-1 ring-oh-border/70">
                <LazyImage
                  src={priceDraft.card.src}
                  fallbackSrc="/assets/images/backcard.webp"
                  alt={priceDraft.card.name}
                  className="w-full"
                  size="small"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-oh-ink">
                  {priceDraft.card.name}
                </p>
                <p className="font-oh-mono text-xs tabular-nums text-oh-subtle">
                  {priceDraft.card.code}
                </p>
                <p className="mt-1 text-xs text-oh-subtle">
                  TCG:{" "}
                  <span className="font-oh-mono font-semibold tabular-nums text-oh-gold-ink">
                    {(() => {
                      const marketPrice = getCardPriceValue(priceDraft.card);
                      return marketPrice !== null
                        ? formatCurrency(
                            marketPrice,
                            priceDraft.card.priceCurrency
                          )
                        : tx("Sin precio", "No price");
                    })()}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-oh-ink">{tx("Tu precio", "Your price")}</p>
                  <p className="text-xs text-oh-subtle">
                    {tx("Se mostrara en tu carpeta y venta.", "It will show in your folder and sale.")}
                  </p>
                </div>
                <OhBadge className="font-oh-mono">{priceCurrency}</OhBadge>
              </div>

              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-oh-mono text-base text-oh-subtle">
                  $
                </span>
                <input
                  value={priceInput}
                  onChange={(event) => setPriceInput(event.target.value)}
                  inputMode="decimal"
                  placeholder="0.00"
                  className={cn(OH_INPUT, "pl-8 font-oh-mono font-semibold tabular-nums")}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Chip
                  onClick={() => {
                    const marketPrice = getCardPriceValue(priceDraft.card);
                    if (marketPrice !== null) {
                      setPriceInput(marketPrice.toFixed(2));
                    }
                  }}
                >
                  {tx("Usar precio TCG", "Use TCG price")}
                </Chip>
                <Chip onClick={() => setPriceInput("")} className="text-oh-subtle">
                  {tx("Sin precio", "No price")}
                </Chip>
              </div>
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* Insertar página en blanco */}
      <ResponsiveModal
        open={insertPageOpen}
        onOpenChange={setInsertPageOpen}
        title={tx("Insertar página en blanco", "Insert blank page")}
        description={tx(
          "Las páginas siguientes se recorren una posición — ninguna carta se pierde ni cambia de página relativa.",
          "The following pages shift by one — no card is lost or changes its relative page."
        )}
        size="sm"
        footer={
          <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
            <OhButton
              variant="secondary"
              onClick={() => setInsertPageOpen(false)}
              disabled={isInsertingPage}
            >
              {tx("Cancelar", "Cancel")}
            </OhButton>
            <OhButton
              onClick={handleConfirmInsertPage}
              disabled={isInsertingPage}
            >
              {isInsertingPage ? tx("Insertando...", "Inserting...") : tx("Insertar", "Insert")}
            </OhButton>
          </div>
        }
      >
        <label className="flex flex-col gap-2 text-sm font-semibold text-oh-ink">
          {tx("Insertar después de la página #", "Insert after page #")}
          <input
            value={insertAfterPageInput}
            onChange={(e) => setInsertAfterPageInput(e.target.value)}
            placeholder={tx("Ej. 3", "e.g. 3")}
            inputMode="numeric"
            className={cn(OH_INPUT, "font-normal")}
          />
        </label>
        <p className="mt-2 text-xs text-oh-subtle">
          {tx("Usa 0 para insertarla antes de la página 1.", "Use 0 to insert it before page 1.")}
        </p>
      </ResponsiveModal>

      {/* Edit Custom Price — hoja en celular, diálogo en escritorio */}
      <ResponsiveModal
        open={priceEditOpen}
        onOpenChange={
          isMobile
            ? (open) => {
                if (!open && !isPriceEditSaving) {
                  setPriceEditOpen(false);
                }
              }
            : setPriceEditOpen
        }
        title={tx("Editar precio", "Edit price")}
        description={priceEditCard?.name ?? tx("Carta seleccionada", "Selected card")}
        size="sm"
        footer={
          <div className="flex gap-2 md:justify-end">
            <OhButton
              variant="secondary"
              className="flex-1 md:flex-none"
              onClick={() => setPriceEditOpen(false)}
              disabled={isPriceEditSaving}
            >
              {tx("Cancelar", "Cancel")}
            </OhButton>
            <OhButton
              className="flex-1 md:flex-none"
              onClick={handleSaveCustomPrice}
              disabled={isPriceEditSaving}
            >
              {isPriceEditSaving ? tx("Guardando...", "Saving...") : tx("Guardar", "Save")}
            </OhButton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-sm font-semibold text-oh-ink">
            {tx("Precio personalizado", "Custom price")}
            <input
              value={priceEditInput}
              onChange={(e) => setPriceEditInput(e.target.value)}
              placeholder={tx("Ej. 12.50", "e.g. 12.50")}
              inputMode="decimal"
              className={cn(OH_INPUT, "font-oh-mono font-normal tabular-nums")}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold text-oh-ink">
            {tx("Moneda", "Currency")}
            <input
              value={priceEditCurrency}
              onChange={(e) => setPriceEditCurrency(e.target.value)}
              placeholder="USD"
              className={cn(OH_INPUT, "font-oh-mono font-normal")}
            />
          </label>
        </div>
      </ResponsiveModal>

      {/* Mark as Sold / Available — hoja en celular, diálogo en escritorio */}
      <ResponsiveModal
        open={soldEditOpen}
        onOpenChange={
          isMobile
            ? (open) => {
                if (!open && !isSoldEditSaving) {
                  setSoldEditOpen(false);
                }
              }
            : setSoldEditOpen
        }
        title={
          soldEditListCard?.isSold
            ? tx("Marcar como disponible", "Mark as available")
            : tx("Marcar como vendida", "Mark as sold")
        }
        description={soldEditCard?.name ?? tx("Carta seleccionada", "Selected card")}
        size="sm"
        footer={
          <div className="flex gap-2 md:justify-end">
            <OhButton
              variant="secondary"
              className="flex-1 md:flex-none"
              onClick={() => setSoldEditOpen(false)}
              disabled={isSoldEditSaving}
            >
              {tx("Cancelar", "Cancel")}
            </OhButton>
            <OhButton
              className="flex-1 md:flex-none"
              onClick={() =>
                handleToggleSoldStatus(!soldEditListCard?.isSold)
              }
              disabled={isSoldEditSaving}
            >
              {isSoldEditSaving
                ? tx("Guardando...", "Saving...")
                : soldEditListCard?.isSold
                  ? tx("Marcar disponible", "Mark available")
                  : tx("Marcar vendida", "Mark sold")}
            </OhButton>
          </div>
        }
      >
        {soldEditListCard?.isSold ? (
          <p className="text-[15px] leading-relaxed text-oh-subtle">
            {tx(
              "Esta carta se mostrará de nuevo con su color normal y disponible para la venta.",
              "This card will show in full color again and be available for sale."
            )}
          </p>
        ) : (
          <label className="flex flex-col gap-2 text-sm font-semibold text-oh-ink">
            {tx("Precio de venta", "Sale price")}
            <input
              value={soldEditPriceInput}
              onChange={(e) => setSoldEditPriceInput(e.target.value)}
              placeholder={tx("Ej. 12.50", "e.g. 12.50")}
              inputMode="decimal"
              className={cn(OH_INPUT, "font-oh-mono font-normal tabular-nums")}
            />
          </label>
        )}
      </ResponsiveModal>

      {/* Card Details Modal */}
      <Transition appear show={isOpen} as={Fragment}>
        <HeadlessDialog
          as="div"
          className="relative z-50"
          onClose={() => {
            if (showLargeImage) {
            } else {
              setIsOpen(false);
            }
          }}
        >
          <div
            className={`fixed inset-0 flex w-screen items-center justify-center p-4 transition-all duration-500 ease-in-out ${
              isCardFetching ? "" : " bg-black/45 backdrop-blur-[4px]"
            }`}
          >
            <TransitionChild
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave=""
              leaveFrom=""
              leaveTo=""
            >
              <DialogPanel
                className="w-full max-w-4xl transform space-y-4 rounded-oh-modal border border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop transition-all"
              >
                {primaryModalBaseCard ? (
                  isPrimaryModalDon ? (
                    <DonModal
                      key={primaryModalKey}
                      selectedCard={selectedCard ?? undefined}
                      setIsOpen={setIsOpen}
                      alternatesCards={alternatesCards}
                      setSelectedCard={handleSelectedCardChange}
                      baseCard={primaryModalBaseCard}
                    />
                  ) : (
                    <CardModal
                      key={primaryModalKey}
                      selectedCard={selectedCard ?? undefined}
                      setIsOpen={setIsOpen}
                      alternatesCards={alternatesCards}
                      setSelectedCard={handleSelectedCardChange}
                      baseCard={primaryModalBaseCard}
                      isCardFetching={isCardFetching}
                      setShowLargeImage={setShowLargeImage}
                      showLargeImage={showLargeImage}
                    />
                  )
                ) : null}
              </DialogPanel>
            </TransitionChild>
          </div>
        </HeadlessDialog>
      </Transition>

      {/* Carta en grande */}
      {showLargeImage && selectedCard && (
        <div
          className="oh-fade fixed inset-0 z-[999999] flex cursor-zoom-out items-center justify-center overflow-auto bg-black/85 px-5 font-oh-sans backdrop-blur-sm"
          onClick={() => {
            setShowLargeImage(false);
          }}
          onTouchEnd={() => {
            setShowLargeImage(false);
          }}
        >
          <div className="flex w-full max-w-3xl flex-col items-center gap-4">
            <span className="text-sm font-medium text-white/75">
              {tx("Toca para cerrar", "Tap to close")}
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedCard.src}
              className="max-h-[calc(100dvh-220px)] max-w-full rounded-oh-card object-contain shadow-oh-pop animate-in zoom-in-95 fade-in duration-200 motion-reduce:animate-none"
              alt={selectedCard.name}
            />
            <div className="flex flex-col items-center gap-1 text-center text-white">
              <span className="font-oh-mono text-lg font-semibold tabular-nums">
                {selectedCard.code}
              </span>
              <span className="text-sm text-white/70">
                {selectedCard.sets?.[0]?.set?.title || selectedCard.set}
              </span>
              {(() => {
                const priceValue = getCardPriceValue(selectedCard);
                if (priceValue !== null) {
                  return (
                    <span className="mt-3 inline-flex h-12 items-center rounded-oh-control bg-oh-gold px-6 font-oh-mono text-xl font-semibold tabular-nums text-oh-on-gold shadow-oh-pop">
                      {formatCurrency(priceValue, selectedCard.priceCurrency)}
                    </span>
                  );
                }
                return null;
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Delete List Modal */}
      <DeleteListModal
        list={list}
        isOpen={deleteModalOpen}
        setIsOpen={setDeleteModalOpen}
        onConfirm={handleDeleteConfirm}
        isDeleting={deletingId !== null}
      />

      {/* Precio de venta (solo admin) — mismo panel que /lists/[id] */}
      {list && isAdmin ? (
        <SalePricingDrawer
          isOpen={showPricing}
          onClose={() => {
            setShowPricing(false);
            setPricingDraftSource(null);
          }}
          listId={list.id}
          isOwner={Boolean(isOwner)}
          priceSource={activeSource}
          minPrice={getNumericPrice(list.minPrice)}
          displayCurrency={list.displayCurrency || "USD"}
          exchangeRate={getNumericPrice(list.exchangeRate)}
          exchangeRateAuto={Boolean(list.exchangeRateAuto)}
          blendCondition={list.blendCondition ?? null}
          blendUpdatedAt={list.blendUpdatedAt ?? null}
          initialSource={pricingDraftSource}
          stats={pricingStats}
          onApply={applyPricing}
          onBlendDone={() => void reloadAfterBlend()}
        />
      ) : null}

      {/* Report (solo admin) — mismo componente compartido que /lists/[id] */}
      {list && isAdmin && (
        <CollectionReportDrawer
          isOpen={showReportDrawer}
          onClose={() => setShowReportDrawer(false)}
          listId={list.id}
          listName={list.name}
        />
      )}

      {/* Snapshots (dueño, no-Colección) — "ver" navega a /lists/[id] en vez
          de renderizar el estado congelado aquí, para no mezclarlo con la
          edición en vivo de esta pantalla. */}
      {list && isOwner && !list.isCollection && (
        <SnapshotsDrawer
          isOpen={showSnapshotsDrawer}
          onClose={() => setShowSnapshotsDrawer(false)}
          listId={list.id}
          listName={list.name}
          currentSnapshotId={null}
          onSelectSnapshot={goToSnapshot}
        />
      )}

      {/* Reporte de consignación (solo admin) */}
      {list && isAdmin && (
        <ConsignmentReportDrawer
          isOpen={showConsignmentReport}
          onClose={() => setShowConsignmentReport(false)}
          listId={list.id}
          listName={list.name}
        />
      )}

      {/* Gestión de consignatarios: colores, totales en la carpeta, desligar
          y eliminar (solo admin). */}
      {list && isAdmin && (
        <ConsignorManagerDrawer
          isOpen={showConsignorManager}
          onClose={() => setShowConsignorManager(false)}
          listId={list.id}
          onConsignorUpdated={handleConsignorUpdatedInGrid}
          onConsignorClearedFromFolder={handleConsignorClearedFromFolder}
        />
      )}
    </div>
  );
};

const OH_LINK_BUTTON =
  "oh-press inline-flex h-11 items-center justify-center rounded-oh-control bg-oh-primary px-5 text-[15px] font-semibold text-oh-on-primary outline-none focus-visible:ring-2 focus-visible:ring-oh-gold";

const OH_STEP =
  "oh-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-oh-ink outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold md:h-9 md:w-9";

export default AddCardsPage;
