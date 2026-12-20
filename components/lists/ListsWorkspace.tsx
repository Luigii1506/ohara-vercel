"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "react-toastify";
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  Globe,
  Loader2,
  Lock,
  Share2,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { ShareDrawer } from "@/components/lists/sharing/ShareDrawer";
import type { ListInvite } from "@/lib/lists/sharing";
import {
  Badge,
  Button,
  EmptyState as OhEmptyState,
  Eyebrow,
  IconButton,
  ResponsiveModal,
  SearchField,
  Segmented,
  Skeleton,
} from "@/components/oh";
import { UserList, UserListCard } from "@/types";
import { convertForListDisplay } from "@/lib/lists/currency";
import ListsFiltersSidebar from "@/components/ListsFiltersSidebar";
import LazyImage from "@/components/LazyImage";
import { CollectionCard } from "@/components/lists/CollectionCard";
import { EmptyState } from "@/components/lists/EmptyState";
import { ActiveFilters } from "@/components/lists/ActiveFilters";
import { ListsHeader } from "@/components/lists/ListsHeader";
import { type ListPurpose } from "@/lib/lists/purpose";

type ListsWorkspaceProps = {
  title: string;
  createLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  filteredEmptyTitle: string;
  filteredEmptyDescription: string;
  searchPlaceholder: string;
  defaultPurpose?: "all" | ListPurpose;
  lockedPurpose?: ListPurpose | null;
};

type Section = "general" | "sale" | "master";

const SECTIONS: { key: Section; label: string; hint: string }[] = [
  { key: "general", label: "Mis carpetas", hint: "Tus carpetas y las que te compartieron." },
  { key: "sale", label: "Venta", hint: "Las carpetas a la venta: tuyas y las que te compartieron." },
  { key: "master", label: "Master Set", hint: "Una por set, 4 de cada carta. Siempre existen y no se borran." },
];

const SECTION_EYEBROW: Record<Section, string> = {
  general: "Tuyas y compartidas",
  sale: "A la venta",
  master: "Una por set",
};

/** Campo de texto Noir & Oro (píldora, 16 px para que iOS no haga zoom). */
const OH_INPUT =
  "h-12 w-full min-w-0 rounded-full border border-oh-border bg-oh-surface px-4 text-base text-oh-ink outline-none transition-colors placeholder:text-oh-faint focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30";

const sectionOf = (list: UserList): Section =>
  list.section ?? (list.purpose === "INVENTORY" ? "sale" : "general");

export function ListsWorkspace({
  title,
  createLabel,
  emptyTitle,
  emptyDescription,
  filteredEmptyTitle,
  filteredEmptyDescription,
  searchPlaceholder,
  defaultPurpose = "all",
  lockedPurpose = null,
}: ListsWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status } = useSession();
  const [lists, setLists] = useState<UserList[]>([]);
  // Pestañas (dueño 2026-12-20): Mis carpetas · Venta · Master Set (solo ADMIN). ?tab= en la URL.
  const [tab, setTabState] = useState<Section>(() => {
    const t = searchParams?.get("tab");
    return t === "venta" ? "sale" : t === "master" ? "master" : "general";
  });
  const setTab = (next: Section) => {
    setTabState(next);
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    if (next === "general") params.delete("tab");
    else params.set("tab", next === "sale" ? "venta" : "master");
    const qs = params.toString();
    router.replace(qs ? `?${qs}` : "?", { scroll: false });
  };
  const [invites, setInvites] = useState<ListInvite[]>([]);
  const [inviteBusy, setInviteBusy] = useState<number | null>(null);
  const [shareAccess, setShareAccess] = useState<UserList | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedPurpose, setSelectedPurpose] = useState<string>(
    lockedPurpose ?? defaultPurpose
  );
  const [selectedVisibility, setSelectedVisibility] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedCardsRange, setSelectedCardsRange] = useState("all");
  const [sortBy, setSortBy] = useState("date-desc");
  const [showFiltersSidebar, setShowFiltersSidebar] = useState(false);
  const [shareModal, setShareModal] = useState<{
    open: boolean;
    list: UserList | null;
  }>({ open: false, list: null });

  // El enlace público de una lista es su propia página (/lists/:id); la vista
  // se adapta sola si quien la abre no es el dueño.
  const shareUrl =
    shareModal.list && typeof window !== "undefined"
      ? `${window.location.origin}/lists/${shareModal.list.id}`
      : "";
  const canNativeShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Enlace copiado al portapapeles");
    } catch {
      toast.error("No se pudo copiar el enlace");
    }
  };

  const nativeShare = async () => {
    if (!shareUrl || !shareModal.list) return;
    try {
      await navigator.share({ title: shareModal.list.name, url: shareUrl });
    } catch (error) {
      // El usuario canceló el share sheet: no es un error.
      if ((error as DOMException)?.name !== "AbortError") await copyShareUrl();
    }
  };
  const [deleteModal, setDeleteModal] = useState<{
    open: boolean;
    list: UserList | null;
  }>({ open: false, list: null });
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [previewDrawer, setPreviewDrawer] = useState<{
    open: boolean;
    list: UserList | null;
    cards: UserListCard[];
    loading: boolean;
  }>({ open: false, list: null, cards: [], loading: false });

  useEffect(() => {
    setSelectedPurpose(lockedPurpose ?? defaultPurpose);
  }, [defaultPurpose, lockedPurpose]);

  const purposeBaseline = lockedPurpose ?? defaultPurpose;

  const hasActiveFilters = useMemo(
    () =>
      searchTerm.trim() !== "" ||
      selectedType !== "all" ||
      selectedPurpose !== purposeBaseline ||
      selectedVisibility !== "all" ||
      selectedStatus !== "all" ||
      selectedColors.length > 0 ||
      selectedCardsRange !== "all" ||
      sortBy !== "date-desc",
    [
      purposeBaseline,
      searchTerm,
      selectedType,
      selectedPurpose,
      selectedVisibility,
      selectedStatus,
      selectedColors,
      selectedCardsRange,
      sortBy,
    ]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchTerm.trim() !== "") count += 1;
    if (selectedType !== "all") count += 1;
    if (selectedPurpose !== purposeBaseline) count += 1;
    if (selectedVisibility !== "all") count += 1;
    if (selectedStatus !== "all") count += 1;
    count += selectedColors.length;
    if (selectedCardsRange !== "all") count += 1;
    if (sortBy !== "date-desc") count += 1;
    return count;
  }, [
    purposeBaseline,
    searchTerm,
    selectedType,
    selectedPurpose,
    selectedVisibility,
    selectedStatus,
    selectedColors.length,
    selectedCardsRange,
    sortBy,
  ]);

  const tabCounts = useMemo(() => {
    const counts: Record<Section, number> = { general: 0, sale: 0, master: 0 };
    for (const list of lists) counts[sectionOf(list)] += 1;
    return counts;
  }, [lists]);
  // Una pestaña vacía (que no sea «Mis carpetas») no se enseña: regresa a la primera.
  const activeTab: Section = tab !== "general" && tabCounts[tab] === 0 ? "general" : tab;

  const filteredAndSortedLists = useMemo(() => {
    const filtered = lists.filter((list) => {
      if (sectionOf(list) !== activeTab) return false;
      const matchesSearch =
        list.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (list.description || "")
          .toLowerCase()
          .includes(searchTerm.toLowerCase());
      const matchesType =
        selectedType === "all" ||
        (selectedType === "folder" && list.isOrdered) ||
        (selectedType === "list" && !list.isOrdered);
      const matchesPurpose =
        selectedPurpose === "all" || list.purpose === selectedPurpose;
      const matchesVisibility =
        selectedVisibility === "all" ||
        (selectedVisibility === "public" && list.isPublic) ||
        (selectedVisibility === "private" && !list.isPublic);
      const cardCount = list._count?.cards || 0;
      const matchesStatus =
        selectedStatus === "all" ||
        (selectedStatus === "with-cards" && cardCount > 0) ||
        (selectedStatus === "empty" && cardCount === 0);
      const matchesColor =
        selectedColors.length === 0 ||
        selectedColors.includes(list.color || "gray");
      const matchesCardsRange =
        selectedCardsRange === "all" ||
        (selectedCardsRange === "empty" && cardCount === 0) ||
        (selectedCardsRange === "1-10" && cardCount >= 1 && cardCount <= 10) ||
        (selectedCardsRange === "11-50" &&
          cardCount >= 11 &&
          cardCount <= 50) ||
        (selectedCardsRange === "51-100" &&
          cardCount >= 51 &&
          cardCount <= 100) ||
        (selectedCardsRange === "100+" && cardCount > 100);

      return (
        matchesSearch &&
        matchesType &&
        matchesPurpose &&
        matchesVisibility &&
        matchesStatus &&
        matchesColor &&
        matchesCardsRange
      );
    });

    filtered.sort((a, b) => {
      const aCards = a._count?.cards || 0;
      const bCards = b._count?.cards || 0;
      const aDate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bDate = b.createdAt ? new Date(b.createdAt).getTime() : 0;

      switch (sortBy) {
        case "name-asc":
          return a.name.localeCompare(b.name);
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "date-asc":
          return aDate - bDate;
        case "date-desc":
          return bDate - aDate;
        case "cards-asc":
          return aCards - bCards;
        case "cards-desc":
          return bCards - aCards;
        case "pages-asc":
          return (a.totalPages || 0) - (b.totalPages || 0);
        case "pages-desc":
          return (b.totalPages || 0) - (a.totalPages || 0);
        default:
          return bDate - aDate;
      }
    });

    return filtered;
  }, [
    lists,
    activeTab,
    searchTerm,
    selectedType,
    selectedPurpose,
    selectedVisibility,
    selectedStatus,
    selectedColors,
    selectedCardsRange,
    sortBy,
  ]);

  const fetchLists = async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/lists");
      if (response.ok) {
        const data = await response.json();
        setLists(data.lists || []);
        setInvites(data.invites || []);
      } else if (response.status === 401 || response.status === 403) {
        router.replace("/login");
      } else {
        toast.error("Error al cargar las listas");
      }
    } catch (error) {
      console.error("Error fetching lists:", error);
      toast.error("Error al cargar las listas");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (status === "authenticated") {
      fetchLists();
    }
  }, [router, status]);

  const clearAllFilters = () => {
    setSearchTerm("");
    setSelectedType("all");
    setSelectedPurpose(purposeBaseline);
    setSelectedVisibility("all");
    setSelectedStatus("all");
    setSelectedColors([]);
    setSelectedCardsRange("all");
    setSortBy("date-desc");
  };

  const formatCurrency = (
    value: number,
    currency?: string | null,
    listForCurrency?: UserList | null
  ) => {
    const sourceCurrency = currency || "USD";
    const { value: displayValue, currency: displayCurrencyCode } =
      sourceCurrency === "USD"
        ? convertForListDisplay(value, listForCurrency)
        : { value, currency: sourceCurrency };

    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: displayCurrencyCode,
      minimumFractionDigits: 2,
    }).format(displayValue);
  };

  const extractListId = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) return Number.parseInt(trimmed, 10);
    try {
      const url = new URL(trimmed);
      const match = url.pathname.match(/\/lists\/(\d+)/);
      return match?.[1] ? Number.parseInt(match[1], 10) : null;
    } catch {
      const match = trimmed.match(/\/lists\/(\d+)/);
      return match?.[1] ? Number.parseInt(match[1], 10) : null;
    }
  };

  // Invitación a una carpeta compartida: aceptar (me sale con mis carpetas) o rechazar.
  const answerInvite = async (invite: ListInvite, accept: boolean) => {
    setInviteBusy(invite.listId);
    try {
      const res = await fetch("/api/lists/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId: invite.listId, accept }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "No se pudo");
      toast.success(accept ? `Ya tienes «${invite.listName}»` : "Invitación rechazada");
      if (accept) setTab(invite.sale ? "sale" : "general");
      await fetchLists();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo");
    } finally {
      setInviteBusy(null);
    }
  };

  const leaveList = async (list: UserList) => {
    if (!window.confirm(`¿Salir de «${list.name}»? Ya no la vas a ver hasta que te vuelvan a invitar.`)) return;
    try {
      const res = await fetch(`/api/lists/${list.id}/members?userId=self`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "No se pudo");
      toast.success(`Saliste de «${list.name}»`);
      await fetchLists();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo");
    }
  };

  const confirmDelete = async () => {
    if (!deleteModal.list) return;

    try {
      const response = await fetch(`/api/lists/${deleteModal.list.id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        toast.success("Lista eliminada exitosamente");
        setDeleteModal({ open: false, list: null });
        await fetchLists();
      } else {
        toast.error("Error al eliminar la lista");
      }
    } catch (error) {
      console.error("Error deleting list:", error);
      toast.error("Error al eliminar la lista");
    }
  };

  const createHref = (purpose?: string | null) => {
    const params = new URLSearchParams();
    if (purpose) params.set("purpose", purpose);
    return `/lists/create${params.toString() ? `?${params.toString()}` : ""}`;
  };

  if (loading) {
    return (
      <div className="min-h-dvh w-full bg-oh-bg font-oh-sans text-oh-ink">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pb-10 pt-6 md:px-8 md:pt-10">
          <div className="flex items-end justify-between gap-3">
            <Skeleton className="h-10 w-44 md:h-12 md:w-64" />
            <Skeleton className="h-11 w-28 rounded-full" />
          </div>
          <Skeleton className="h-12 w-full rounded-full md:w-96" />
          <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-5 lg:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="flex items-center gap-3.5 rounded-2xl border border-oh-border bg-oh-surface p-3.5 md:flex-col md:items-start md:gap-4 md:p-5"
              >
                <Skeleton className="h-12 w-12 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col gap-2 md:w-full">
                  <Skeleton className="h-4 w-2/3 md:h-6" />
                  <Skeleton className="h-3.5 w-1/2" />
                  <Skeleton className="hidden h-5 w-24 md:block" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const visibleSections = SECTIONS.filter((section) => section.key === "general" || tabCounts[section.key] > 0);
  const showTabs = tabCounts.sale > 0 || tabCounts.master > 0;
  const tabOptions = visibleSections.map((section) => ({
    value: section.key,
    label: section.label,
    count: tabCounts[section.key],
  }));
  const activeSection = SECTIONS.find((section) => section.key === activeTab);

  // Invitaciones a carpetas compartidas: tarjeta dorada arriba. Celular: botones abajo a lo ancho;
  // escritorio: a la derecha.
  const invitesBlock = invites.length ? (
    <div className="flex flex-col gap-2.5">
      {invites.map((invite, index) => (
        <div
          key={invite.listId}
          className="oh-rise flex flex-col gap-3.5 rounded-2xl border border-oh-gold/40 bg-oh-gold-soft p-4 md:flex-row md:items-center md:gap-5 md:px-5"
          style={{ "--i": index } as React.CSSProperties}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              aria-hidden
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                invite.color ? "text-white" : "bg-oh-gold text-oh-on-gold"
              }`}
              style={invite.color ? { backgroundColor: invite.color } : undefined}
            >
              <Users className="h-5 w-5" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-[15px] leading-snug text-oh-ink">
                <b className="font-semibold">{invite.owner.name}</b> te invitó a{" "}
                <b className="font-semibold">«{invite.listName}»</b>
              </p>
              <p className="text-[13px] text-oh-gold-ink">
                {invite.sale ? "Carpeta de venta" : "Carpeta"} · Permiso:{" "}
                <b className="font-semibold">{invite.roleLabel}</b>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="secondary"
              disabled={inviteBusy !== null}
              onClick={() => answerInvite(invite, false)}
              className="flex-1 md:flex-none"
            >
              <X className="h-4 w-4" aria-hidden />
              Rechazar
            </Button>
            <Button
              disabled={inviteBusy !== null}
              onClick={() => answerInvite(invite, true)}
              className="flex-1 md:flex-none"
            >
              {inviteBusy === invite.listId ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Check className="h-4 w-4" aria-hidden />
              )}
              Aceptar
            </Button>
          </div>
        </div>
      ))}
    </div>
  ) : null;

  return (
    <div className="min-h-dvh w-full bg-oh-bg font-oh-sans text-oh-ink">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 pb-12 pt-6 md:gap-6 md:px-8 md:pt-10">
        <ListsHeader
          title={title}
          createLabel={createLabel}
          count={filteredAndSortedLists.length}
          totalCount={lists.length}
          hasFilters={hasActiveFilters}
          onCreateCollection={() =>
            router.push(
              createHref(activeTab === "sale" ? "INVENTORY" : purposeBaseline !== "all" ? purposeBaseline : null)
            )
          }
          onImport={() => setImportModalOpen(true)}
          onOpenFilters={() => setShowFiltersSidebar(true)}
          activeFilterCount={activeFilterCount}
        />

        {/* Pestañas + buscador. Celular: apilados (pestañas a lo ancho). Escritorio: una fila. */}
        <div className="oh-rise flex flex-col gap-3" style={{ "--i": 1 } as React.CSSProperties}>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-6">
            {showTabs ? (
              <>
                <Segmented
                  ariaLabel="Secciones de carpetas"
                  options={tabOptions}
                  value={activeTab}
                  onChange={setTab}
                  full
                  className="md:hidden"
                />
                <Segmented
                  ariaLabel="Secciones de carpetas"
                  options={tabOptions}
                  value={activeTab}
                  onChange={setTab}
                  className="hidden md:inline-flex"
                />
              </>
            ) : null}

            {showTabs ? (
              <p className="text-[13px] text-oh-subtle md:hidden">{activeSection?.hint}</p>
            ) : null}

            {invitesBlock ? <div className="md:hidden">{invitesBlock}</div> : null}

            <div className="flex items-center gap-2 md:ml-auto md:w-[26rem]">
              <SearchField
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                onClear={() => setSearchTerm("")}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                wrapperClassName="min-w-0 flex-1"
              />
              <IconButton
                aria-label={activeFilterCount > 0 ? `Filtros (${activeFilterCount})` : "Filtros"}
                onClick={() => setShowFiltersSidebar(true)}
                className={`relative h-12 w-12 md:hidden ${
                  activeFilterCount > 0 ? "border-transparent bg-oh-gold-soft text-oh-gold-ink" : ""
                }`}
              >
                <SlidersHorizontal className="h-[18px] w-[18px]" />
                {activeFilterCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-oh-primary px-1 font-oh-mono text-[11px] font-semibold tabular-nums text-oh-on-primary">
                    {activeFilterCount}
                  </span>
                ) : null}
              </IconButton>
              <Button
                variant={activeFilterCount > 0 ? "primary" : "secondary"}
                onClick={() => setShowFiltersSidebar(true)}
                className="hidden h-12 md:inline-flex"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden />
                Filtros
                {activeFilterCount > 0 ? (
                  <span className="font-oh-mono text-xs tabular-nums opacity-80">{activeFilterCount}</span>
                ) : null}
              </Button>
            </div>
          </div>
          {showTabs ? <p className="hidden text-sm text-oh-subtle md:block">{activeSection?.hint}</p> : null}
        </div>

        {invitesBlock ? <div className="hidden md:block">{invitesBlock}</div> : null}

        <ActiveFilters
          searchTerm={searchTerm}
          selectedType={selectedType}
          selectedPurpose={selectedPurpose}
          selectedVisibility={selectedVisibility}
          selectedStatus={selectedStatus}
          selectedColors={selectedColors}
          selectedCardsRange={selectedCardsRange}
          sortBy={sortBy}
          onClearSearch={() => setSearchTerm("")}
          onClearType={() => setSelectedType("all")}
          onClearPurpose={() => setSelectedPurpose(purposeBaseline)}
          onClearVisibility={() => setSelectedVisibility("all")}
          onClearStatus={() => setSelectedStatus("all")}
          onClearColor={(color) => setSelectedColors((prev) => prev.filter((c) => c !== color))}
          onClearCardsRange={() => setSelectedCardsRange("all")}
          onClearSort={() => setSortBy("date-desc")}
          onClearAll={clearAllFilters}
        />

        {filteredAndSortedLists.length === 0 ? (
          <EmptyState
            hasFilters={hasActiveFilters}
            onClearFilters={clearAllFilters}
            onCreateCollection={() => router.push(createHref(purposeBaseline !== "all" ? purposeBaseline : null))}
            emptyTitle={emptyTitle}
            emptyDescription={emptyDescription}
            filteredEmptyTitle={filteredEmptyTitle}
            filteredEmptyDescription={filteredEmptyDescription}
            createLabel={createLabel}
          />
        ) : (
          <section className="flex flex-col gap-3 md:gap-4" aria-label={activeSection?.label}>
            <Eyebrow>{SECTION_EYEBROW[activeTab]}</Eyebrow>
            {/* Celular: lista de una columna. Escritorio: cuadrícula de 2–4. */}
            <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-5 lg:grid-cols-3 2xl:grid-cols-4">
              {filteredAndSortedLists.map((list, index) => (
                <CollectionCard
                  key={list.id}
                  index={index}
                  list={list}
                  onView={(value) => router.push(`/lists/${value.id}`)}
                  onAddCards={(value) => router.push(`/lists/${value.id}/add-cards`)}
                  onEdit={(value) => router.push(`/lists/${value.id}/edit`)}
                  onShare={(value) => setShareModal({ open: true, list: value })}
                  onDelete={(value) => setDeleteModal({ open: true, list: value })}
                  onShareAccess={(value) => setShareAccess(value)}
                  onLeave={leaveList}
                  onPreview={async (value) => {
                    setPreviewDrawer({
                      open: true,
                      list: value,
                      cards: [],
                      loading: true,
                    });
                    try {
                      const response = await fetch(`/api/lists/${value.id}`);
                      if (!response.ok) {
                        throw new Error("Error al cargar las cartas");
                      }
                      const data = await response.json();
                      setPreviewDrawer({
                        open: true,
                        list: value,
                        cards: data.cards || [],
                        loading: false,
                      });
                    } catch (error) {
                      console.error("Error fetching list cards:", error);
                      toast.error("Error al cargar las cartas");
                      setPreviewDrawer((prev) => ({ ...prev, loading: false }));
                    }
                  }}
                  formatCurrency={formatCurrency}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {shareAccess ? (
        <ShareDrawer
          isOpen
          onClose={() => setShareAccess(null)}
          listId={shareAccess.id}
          listName={shareAccess.name}
          isSale={sectionOf(shareAccess) === "sale"}
        />
      ) : null}

      <ListsFiltersSidebar
        isOpen={showFiltersSidebar}
        setIsOpen={setShowFiltersSidebar}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        selectedType={selectedType}
        setSelectedType={setSelectedType}
        selectedPurpose={selectedPurpose}
        setSelectedPurpose={setSelectedPurpose}
        selectedVisibility={selectedVisibility}
        setSelectedVisibility={setSelectedVisibility}
        selectedStatus={selectedStatus}
        setSelectedStatus={setSelectedStatus}
        selectedColors={selectedColors}
        setSelectedColors={setSelectedColors}
        selectedCardsRange={selectedCardsRange}
        setSelectedCardsRange={setSelectedCardsRange}
        sortBy={sortBy}
        setSortBy={setSortBy}
        lockedPurpose={lockedPurpose}
        resultCount={filteredAndSortedLists.length}
      />

      {/* Importar carpeta: hoja en celular, diálogo en escritorio. */}
      <ResponsiveModal
        open={importModalOpen}
        onOpenChange={setImportModalOpen}
        size="sm"
        title="Importar carpeta"
        description="Pega el URL de una carpeta de Ohara para crear una copia en tu cuenta."
        footer={
          <div className="flex gap-3 md:justify-end">
            <Button
              variant="secondary"
              onClick={() => setImportModalOpen(false)}
              disabled={isImporting}
              className="flex-1 md:flex-none"
            >
              Cancelar
            </Button>
            <Button
              onClick={async () => {
                const listId = extractListId(importUrl);
                if (!listId) {
                  toast.error("URL o ID de lista inválido");
                  return;
                }
                setIsImporting(true);
                try {
                  const response = await fetch("/api/lists/import", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ listId }),
                  });
                  if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error || "Error al importar la carpeta");
                  }
                  const data = await response.json();
                  toast.success("Carpeta importada");
                  setImportModalOpen(false);
                  setImportUrl("");
                  await fetchLists();
                  if (data.list?.id) {
                    router.push(`/lists/${data.list.id}/add-cards`);
                  }
                } catch (error: any) {
                  console.error("Error importing list:", error);
                  toast.error(error?.message || "Error al importar la carpeta");
                } finally {
                  setIsImporting(false);
                }
              }}
              disabled={isImporting || !importUrl.trim()}
              className="flex-1 md:flex-none"
            >
              {isImporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Importando...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden />
                  Importar
                </>
              )}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          <input
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            placeholder="https://www.oharatcg.com/lists/34"
            aria-label="URL o ID de la carpeta"
            inputMode="url"
            className={OH_INPUT}
          />
          <p className="px-1 text-[13px] text-oh-subtle">También puedes ingresar solo el número ID de la carpeta.</p>
        </div>
      </ResponsiveModal>

      {/* Enlace público de la carpeta. */}
      <ResponsiveModal
        open={shareModal.open}
        onOpenChange={(open) => setShareModal({ open, list: null })}
        size="sm"
        title={shareModal.list?.isPublic ? "Compartir lista" : "Lista privada"}
        description={
          shareModal.list?.isPublic
            ? `Comparte "${shareModal.list?.name}" con otros usuarios`
            : "Esta lista es privada. Cámbiala a pública para compartirla."
        }
        footer={
          <div className="flex gap-3 md:justify-end">
            <Button
              variant="secondary"
              onClick={() => setShareModal({ open: false, list: null })}
              className="flex-1 md:flex-none"
            >
              Cerrar
            </Button>
            {shareModal.list?.isPublic ? (
              canNativeShare ? (
                <Button onClick={nativeShare} className="flex-1 md:flex-none">
                  <Share2 className="h-4 w-4" aria-hidden />
                  Compartir
                </Button>
              ) : (
                <Button onClick={copyShareUrl} className="flex-1 md:flex-none">
                  <Copy className="h-4 w-4" aria-hidden />
                  Copiar enlace
                </Button>
              )
            ) : (
              shareModal.list && (
                <Button
                  onClick={() => {
                    const id = shareModal.list?.id;
                    setShareModal({ open: false, list: null });
                    if (id) router.push(`/lists/${id}/edit`);
                  }}
                  className="flex-1 md:flex-none"
                >
                  Editar lista
                </Button>
              )
            )}
          </div>
        }
      >
        {shareModal.list?.isPublic ? (
          <div className="flex flex-col gap-3">
            <p className="flex items-center gap-2 text-sm text-oh-subtle">
              <Globe className="h-4 w-4 text-oh-ok" aria-hidden />
              Cualquiera con este enlace puede ver la lista.
            </p>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className={`${OH_INPUT} font-oh-mono text-sm`}
                aria-label="Enlace de la lista"
              />
              <IconButton aria-label="Copiar enlace" onClick={copyShareUrl} className="h-12 w-12">
                <Copy className="h-[18px] w-[18px]" />
              </IconButton>
            </div>
          </div>
        ) : (
          <div className="flex gap-3 rounded-2xl bg-oh-warn-soft p-4 text-oh-warn">
            <Lock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold">Esta lista es privada</p>
              <p className="text-[13px] leading-relaxed">Edita la lista y márcala como pública para poder compartirla.</p>
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* Confirmar borrado. */}
      <ResponsiveModal
        open={deleteModal.open}
        onOpenChange={(open) => setDeleteModal({ open, list: null })}
        size="sm"
        title="Eliminar lista"
        description={
          deleteModal.list
            ? `Esta acción eliminará "${deleteModal.list.name}" permanentemente.`
            : "Esta acción eliminará la lista permanentemente."
        }
        footer={
          <div className="flex gap-3 md:justify-end">
            <Button
              variant="secondary"
              onClick={() => setDeleteModal({ open: false, list: null })}
              className="flex-1 md:flex-none"
            >
              Cancelar
            </Button>
            <Button variant="danger" onClick={confirmDelete} className="flex-1 md:flex-none">
              <Trash2 className="h-4 w-4" aria-hidden />
              Eliminar
            </Button>
          </div>
        }
      />

      {/* Vista rápida: hoja completa en celular, diálogo grande en escritorio. */}
      <ResponsiveModal
        open={previewDrawer.open}
        onOpenChange={(open) => {
          if (!open) setPreviewDrawer({ open: false, list: null, cards: [], loading: false });
        }}
        size="lg"
        fullOnMobile
        title={
          <span className="flex min-w-0 items-center gap-3">
            {previewDrawer.list?.color ? (
              <span
                aria-hidden
                className="h-3.5 w-3.5 shrink-0 rounded-full"
                style={{ backgroundColor: previewDrawer.list.color }}
              />
            ) : null}
            <span className="truncate">{previewDrawer.list?.name || "Vista rápida"}</span>
          </span>
        }
        description={
          previewDrawer.loading ? "Cargando cartas…" : `${previewDrawer.cards.length} cartas en la lista`
        }
        footer={
          previewDrawer.cards.length > 12 && !previewDrawer.loading ? (
            <div className="flex items-center justify-center">
              <p className="text-[13px] text-oh-subtle">
                Mostrando <span className="font-oh-mono tabular-nums">12</span> de{" "}
                <span className="font-oh-mono tabular-nums">{previewDrawer.cards.length}</span> cartas
              </p>
            </div>
          ) : undefined
        }
      >
        {previewDrawer.loading ? (
          <div className="grid grid-cols-3 gap-3 md:grid-cols-4 md:gap-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="flex flex-col gap-2">
                <Skeleton className="aspect-[0.716] w-full rounded-[10px]" />
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        ) : previewDrawer.cards.length === 0 ? (
          <OhEmptyState
            icon={<FolderOpen className="h-6 w-6" aria-hidden />}
            title="Lista vacía"
            description="Esta lista no tiene cartas para previsualizar"
          />
        ) : (
          <div className="grid grid-cols-3 gap-3 md:grid-cols-4 md:gap-4">
            {previewDrawer.cards.slice(0, 12).map((item, index) => (
              <div
                key={item.id}
                className="oh-rise group flex min-w-0 flex-col gap-1.5"
                style={{ "--i": index } as React.CSSProperties}
              >
                <div className="oh-sheen relative aspect-[0.716] overflow-hidden rounded-[10px] bg-oh-muted">
                  <LazyImage
                    src={item.card?.src || ""}
                    fallbackSrc={item.card?.src || ""}
                    alt={item.card?.name || "Carta"}
                    className="h-full"
                    objectFit="contain"
                  />
                  {item.quantity > 1 ? (
                    <Badge tone="solid" className="absolute right-1.5 top-1.5 h-5 px-1.5 font-oh-mono text-[11px] tabular-nums">
                      ×{item.quantity}
                    </Badge>
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-col px-0.5">
                  <h4 className="truncate text-[13px] font-semibold text-oh-ink">{item.card?.name}</h4>
                  <p className="truncate font-oh-mono text-xs text-oh-subtle">{item.card?.code}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </ResponsiveModal>
    </div>
  );
}
