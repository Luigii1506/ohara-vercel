"use client";

import React, { Suspense, useState, useEffect } from "react";
import { useUser } from "@/app/context/UserContext";
import { Button, DisplayTitle, IconButton } from "@/components/oh";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  ArrowLeft,
  FolderOpen,
  LayoutGrid,
  Palette,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Minus,
  Lock,
  Globe,
  Check,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useI18n } from "@/components/i18n/I18nProvider";
import { showSuccessToast, showErrorToast } from "@/lib/toastify";
import { FolderContainer } from "@/components/folder";
import { GridCard } from "@/components/folder/types";
import { useFolderDimensions } from "@/hooks/useFolderDimensions";
import {
  DEFAULT_LIST_PRICING,
  ListPricingFields,
  pricingError,
  pricingPayload,
  type ListPricingValue,
} from "@/components/lists/ListPricingFields";
import {
  getCreatableListPurposesForRole,
  LIST_PURPOSE_LABELS,
  normalizeListPurpose,
  type ListPurpose,
} from "@/lib/lists/purpose";

const LIST_PURPOSE_LABELS_EN: Record<ListPurpose, string> = {
  GENERAL: "General",
  PERSONAL_COLLECTION: "Collection",
  INVENTORY: "For sale",
  WISHLIST: "General",
};

function CreateFolderPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { role } = useUser();
  const { tx, lang } = useI18n();
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    purpose: "GENERAL" as ListPurpose,
    isPublic: false,
    hideTcgLink: false,
    color: "#10B981", // Verde por defecto para carpetas
    maxRows: 3,
    maxColumns: 3,
  });

  // Moneda y precio de venta (solo admin): components/lists/ListPricingFields.tsx
  const [pricing, setPricing] = useState<ListPricingValue>(DEFAULT_LIST_PRICING);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [windowSize, setWindowSize] = useState({ width: 1920, height: 1080 });
  const [currentPage, setCurrentPage] = useState(1);
  const creatablePurposes = getCreatableListPurposesForRole(role);
  const isAdmin = role === "ADMIN";

  useEffect(() => {
    const requestedPurpose = searchParams?.get("purpose");
    if (!requestedPurpose) return;
    const normalizedPurpose = normalizeListPurpose(requestedPurpose);
    if (
      normalizedPurpose === "PERSONAL_COLLECTION" ||
      !creatablePurposes.includes(normalizedPurpose)
    ) {
      return;
    }
    setFormData((prev) =>
      prev.purpose === normalizedPurpose
        ? prev
        : { ...prev, purpose: normalizedPurpose }
    );
  }, [creatablePurposes, searchParams]);

  useEffect(() => {
    if (creatablePurposes.includes(formData.purpose)) return;
    setFormData((prev) => ({ ...prev, purpose: creatablePurposes[0] ?? "GENERAL" }));
  }, [creatablePurposes, formData.purpose]);

  useEffect(() => {
    if (isAdmin) return;
    setFormData((prev) => ({
      ...prev,
      purpose: "GENERAL",
      hideTcgLink: false,
    }));
    setPricing(DEFAULT_LIST_PRICING);
  }, [isAdmin]);

  // Use the shared hook for folder dimensions
  const folderDimensions = useFolderDimensions(
    formData.maxRows || 3,
    formData.maxColumns || 3,
    windowSize,
    true // editing mode
  );

  // Window resize handler for responsive calculations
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

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSwitchChange = (name: string, checked: boolean) => {
    setFormData((prev) => ({ ...prev, [name]: checked }));
  };

  const handleNumberChange = (name: string, value: number) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name.trim()) {
      showErrorToast(tx("El nombre de la carpeta es requerido", "The folder name is required"));
      return;
    }

    const pricingProblem = isAdmin ? pricingError(pricing, lang) : null;
    if (pricingProblem) {
      showErrorToast(pricingProblem);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/lists", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...formData,
          ...(isAdmin ? pricingPayload(pricing) : {}),
          isOrdered: true, // Las carpetas siempre son ordenadas
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || tx("Error al crear la carpeta", "Couldn't create the folder"));
      }

      const result = await response.json();
      showSuccessToast(tx("Carpeta creada exitosamente", "Folder created"));

      // Redirigir directamente a la vista de agregar cartas de la nueva carpeta
      router.push(`/lists/${result.list.id}/add-cards`);
    } catch (error) {
      console.error("Error creating folder:", error);
      showErrorToast(
        error instanceof Error ? error.message : tx("Error al crear la carpeta", "Couldn't create the folder")
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const colorOptions = [
    { value: "#10B981", name: tx("Verde", "Green") },
    { value: "#3B82F6", name: tx("Azul", "Blue") },
    { value: "#8B5CF6", name: tx("Púrpura", "Purple") },
    { value: "#F59E0B", name: tx("Naranja", "Orange") },
    { value: "#EF4444", name: tx("Rojo", "Red") },
    { value: "#6B7280", name: tx("Gris", "Gray") },
  ];

  const purposeMeta: Record<
    ListPurpose,
    {
      pageTitle: string;
      pageSubtitle: string;
      nameLabel: string;
      namePlaceholder: string;
      descriptionPlaceholder: string;
      colorLabel: string;
      previewName: string;
    }
  > = {
    GENERAL: {
      pageTitle: tx("Nueva Carpeta", "New Folder"),
      pageSubtitle: tx("Configura tu carpeta y ve el preview en tiempo real", "Set up your folder and see a live preview"),
      nameLabel: tx("Nombre de la carpeta *", "Folder name *"),
      namePlaceholder: tx("Ej: Binder de torneo, Alt arts favoritas", "E.g.: Tournament binder, Favorite alt arts"),
      descriptionPlaceholder: tx("Describe el propósito de esta carpeta...", "Describe what this folder is for..."),
      colorLabel: tx("Color de la carpeta", "Folder color"),
      previewName: tx("Nueva Carpeta", "New Folder"),
    },
    INVENTORY: {
      pageTitle: tx("Nuevo Inventario", "New Inventory"),
      pageSubtitle: tx("Configura tu inventario para separar stock y precios", "Set up your inventory to keep stock and prices separate"),
      nameLabel: tx("Nombre del inventario *", "Inventory name *"),
      namePlaceholder: tx("Ej: Stock OP09, Binder de venta premium", "E.g.: OP09 stock, Premium sale binder"),
      descriptionPlaceholder: tx("Describe qué cartas o stock manejarás aquí...", "Describe the cards or stock you'll keep here..."),
      colorLabel: tx("Color de la carpeta de venta", "Sale folder color"),
      previewName: tx("Nueva Carpeta de Venta", "New Sale Folder"),
    },
    WISHLIST: {
      pageTitle: tx("Nueva Carpeta", "New Folder"),
      pageSubtitle: tx("Configura tu carpeta y ve el preview en tiempo real", "Set up your folder and see a live preview"),
      nameLabel: tx("Nombre de la carpeta *", "Folder name *"),
      namePlaceholder: tx("Ej: Binder de torneo, Alt arts favoritas", "E.g.: Tournament binder, Favorite alt arts"),
      descriptionPlaceholder: tx("Describe el propósito de esta carpeta...", "Describe what this folder is for..."),
      colorLabel: tx("Color de la carpeta", "Folder color"),
      previewName: tx("Nueva Carpeta", "New Folder"),
    },
    PERSONAL_COLLECTION: {
      pageTitle: tx("Nueva Carpeta", "New Folder"),
      pageSubtitle: tx("Configura tu carpeta y ve el preview en tiempo real", "Set up your folder and see a live preview"),
      nameLabel: tx("Nombre de la carpeta *", "Folder name *"),
      namePlaceholder: tx("Ej: Binder de torneo, Alt arts favoritas", "E.g.: Tournament binder, Favorite alt arts"),
      descriptionPlaceholder: tx("Describe el propósito de esta carpeta...", "Describe what this folder is for..."),
      colorLabel: tx("Color de la carpeta", "Folder color"),
      previewName: tx("Nueva Carpeta", "New Folder"),
    },
  };

  const currentPurposeMeta = purposeMeta[formData.purpose];

  // Helper functions for FolderContainer
  const createGrid = (): GridCard[][] => {
    const maxRows = formData.maxRows || 3;
    const maxColumns = formData.maxColumns || 3;
    const grid = Array(maxRows)
      .fill(null)
      .map(() => Array(maxColumns).fill(null));
    return grid;
  };

  const getCardsForPage = () => {
    return []; // No hay cartas en el preview
  };

  const slotsPerPage = (formData.maxRows || 1) * (formData.maxColumns || 1);

  const stepper = (
    label: string,
    name: "maxRows" | "maxColumns",
    unit: [string, string],
  ) => {
    const value = formData[name];
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-oh-ink">{label}</span>
        <div className="flex items-center gap-1.5 rounded-full border border-oh-border bg-oh-surface p-1">
          <IconButton
            aria-label={tx(`Menos ${unit[1]}`, `Fewer ${unit[1]}`)}
            tone="ghost"
            onClick={() => handleNumberChange(name, Math.max(1, value - 1))}
            disabled={value <= 1}
          >
            <Minus className="h-4 w-4" />
          </IconButton>
          <span className="min-w-[5.5rem] text-center text-sm text-oh-subtle" aria-live="polite">
            <span className="font-oh-mono text-base font-semibold tabular-nums text-oh-ink">{value}</span>{" "}
            {value === 1 ? unit[0] : unit[1]}
          </span>
          <IconButton
            aria-label={tx(`Más ${unit[1]}`, `More ${unit[1]}`)}
            tone="ghost"
            onClick={() => handleNumberChange(name, Math.min(4, value + 1))}
            disabled={value >= 4}
          >
            <Plus className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
    );
  };

  const actions = (
    <div className="flex gap-3">
      <Button
        variant="secondary"
        className="flex-1"
        onClick={() => router.push("/lists")}
        disabled={isSubmitting}
      >
        {tx("Cancelar", "Cancel")}
      </Button>
      <Button
        onClick={handleSubmit}
        disabled={isSubmitting || !formData.name.trim()}
        className="flex-[1.4]"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {tx("Creando...", "Creating...")}
          </>
        ) : (
          <>
            <FolderOpen className="h-4 w-4" aria-hidden />
            {tx("Crear carpeta", "Create folder")}
          </>
        )}
      </Button>
    </div>
  );

  return (
    <div className="flex min-h-full w-full flex-col bg-oh-bg font-oh-sans text-oh-ink md:h-full md:flex-row md:overflow-hidden">
      {/* Formulario. Celular: página completa con la barra de acciones fija abajo. Escritorio: panel a la izquierda. */}
      <div className="flex min-h-0 w-full flex-col md:w-[400px] md:shrink-0 md:border-r md:border-oh-border md:bg-oh-surface lg:w-[440px]">
        <div className="oh-rise flex items-center gap-3 px-4 pb-2 pt-5 md:border-b md:border-oh-border md:px-6 md:py-5">
          <IconButton aria-label={tx("Volver a carpetas", "Back to folders")} onClick={() => router.push("/lists")}>
            <ArrowLeft className="h-5 w-5" />
          </IconButton>
          <div className="flex min-w-0 flex-col gap-0.5">
            <DisplayTitle className="truncate text-[28px] md:text-[26px]">{currentPurposeMeta.pageTitle}</DisplayTitle>
            <p className="text-[13px] text-oh-subtle">{currentPurposeMeta.pageSubtitle}</p>
          </div>
        </div>

        <div className="flex-1 space-y-7 px-4 py-5 md:overflow-y-auto md:px-6">
          {/* Vista previa chica (solo celular): color, nombre y tamaño de página. */}
          <MiniPreview
            name={formData.name || currentPurposeMeta.previewName}
            color={formData.color || "#10B981"}
            rows={formData.maxRows || 3}
            columns={formData.maxColumns || 3}
          />

          {/* Información básica */}
          <FormSection icon={<FolderOpen className="h-4 w-4" />} title={tx("Información básica", "Basic info")} index={1}>
            <label className="flex flex-col gap-2" htmlFor="name">
              <span className="text-sm font-medium text-oh-ink">{currentPurposeMeta.nameLabel}</span>
              <input
                id="name"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                placeholder={currentPurposeMeta.namePlaceholder}
                required
                className={OH_FIELD}
              />
            </label>

            <label className="flex flex-col gap-2" htmlFor="description">
              <span className="text-sm font-medium text-oh-ink">{tx("Descripción (opcional)", "Description (optional)")}</span>
              <textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                placeholder={currentPurposeMeta.descriptionPlaceholder}
                rows={3}
                className="min-h-[96px] w-full resize-none rounded-oh-card border border-oh-border bg-oh-surface px-4 py-3 text-base text-oh-ink outline-none transition-colors placeholder:text-oh-faint focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30"
              />
            </label>

            {isAdmin ? (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium text-oh-ink">{tx("Propósito", "Purpose")}</span>
                <div role="radiogroup" aria-label={tx("Propósito", "Purpose")} className="grid gap-2">
                  {creatablePurposes.map((purpose) => (
                    <OptionTile
                      key={purpose}
                      active={formData.purpose === purpose}
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          purpose,
                        }))
                      }
                    >
                      {lang === "en" ? LIST_PURPOSE_LABELS_EN[purpose] : LIST_PURPOSE_LABELS[purpose]}
                    </OptionTile>
                  ))}
                </div>
                <p className="text-[13px] leading-relaxed text-oh-subtle">
                  {tx(
                    "General para binders, master sets y faltantes. Venta para stock comercial y seguimiento de cartas vendidas.",
                    "General for binders, master sets and missing cards. For sale for store stock and tracking sold cards."
                  )}
                </p>
              </div>
            ) : null}
          </FormSection>

          {/* Tamaño de página */}
          <FormSection icon={<LayoutGrid className="h-4 w-4" />} title={tx("Tamaño de páginas", "Page size")} index={2}>
            {stepper(tx("Filas por página", "Rows per page"), "maxRows", [tx("fila", "row"), tx("filas", "rows")])}
            {stepper(tx("Columnas por página", "Columns per page"), "maxColumns", [tx("columna", "column"), tx("columnas", "columns")])}
            <div className="flex items-center gap-3 rounded-oh-card bg-oh-gold-soft p-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oh-gold text-oh-on-gold">
                <LayoutGrid className="h-5 w-5" aria-hidden />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-oh-gold-ink">
                  Grid <span className="font-oh-mono tabular-nums">{formData.maxRows}×{formData.maxColumns}</span>
                </span>
                <span className="text-[13px] text-oh-subtle">
                  <span className="font-oh-mono tabular-nums">{slotsPerPage}</span> {tx("cartas por página", "cards per page")}
                </span>
              </div>
            </div>
          </FormSection>

          {/* Visibilidad */}
          <FormSection icon={<Globe className="h-4 w-4" />} title={tx("Visibilidad", "Visibility")} index={3}>
            <div role="radiogroup" aria-label={tx("Visibilidad", "Visibility")} className="grid grid-cols-2 gap-2">
              <OptionTile active={formData.isPublic} onClick={() => handleSwitchChange("isPublic", true)}>
                <Globe className="h-4 w-4" aria-hidden />
                {tx("Pública", "Public")}
              </OptionTile>
              <OptionTile active={!formData.isPublic} onClick={() => handleSwitchChange("isPublic", false)}>
                <Lock className="h-4 w-4" aria-hidden />
                {tx("Privada", "Private")}
              </OptionTile>
            </div>
            <p className="flex items-center gap-2 text-[13px] text-oh-subtle">
              {formData.isPublic ? (
                <>
                  <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden /> {tx("Visible para toda la comunidad", "Visible to the whole community")}
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden /> {tx("Solo visible para ti", "Only visible to you")}
                </>
              )}
            </p>
          </FormSection>

          {/* Carpeta de venta: ocultar link de TCGplayer */}
          {isAdmin ? (
            <div className="flex items-center justify-between gap-4 rounded-oh-card border border-oh-border bg-oh-surface p-4">
              <div className="flex flex-col gap-1">
                <Label className="text-sm font-semibold text-oh-ink">{tx("Ocultar link de TCGplayer", "Hide TCGplayer link")}</Label>
                <p className="text-[13px] leading-relaxed text-oh-subtle">
                  {tx("Muestra solo tu precio, sin redirigir a TCGplayer. Ideal para carpetas de venta.", "Shows only your price, without linking to TCGplayer. Great for sale folders.")}
                </p>
              </div>
              <Switch
                checked={formData.hideTcgLink}
                onCheckedChange={(checked) => handleSwitchChange("hideTcgLink", checked)}
                className="touch-manipulation data-[state=checked]:bg-oh-primary data-[state=unchecked]:bg-oh-muted"
              />
            </div>
          ) : null}

          {/* Moneda y precio de venta (solo admin) */}
          {isAdmin ? <ListPricingFields value={pricing} onChange={setPricing} /> : null}

          {/* Color */}
          <FormSection icon={<Palette className="h-4 w-4" />} title={currentPurposeMeta.colorLabel} index={4}>
            <div role="radiogroup" aria-label={currentPurposeMeta.colorLabel} className="flex flex-wrap gap-3">
              {colorOptions.map((color) => {
                const active = formData.color === color.value;
                return (
                  <button
                    key={color.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={color.name}
                    title={color.name}
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        color: color.value,
                      }))
                    }
                    className={`oh-press flex h-12 w-12 items-center justify-center rounded-full outline-none ring-offset-2 ring-offset-oh-bg focus-visible:ring-2 focus-visible:ring-oh-gold md:ring-offset-oh-surface ${
                      active ? "scale-105 ring-2 ring-oh-ink" : "ring-1 ring-oh-border"
                    }`}
                    style={{ backgroundColor: color.value }}
                  >
                    {active ? <Check className="h-5 w-5 text-white drop-shadow-sm" strokeWidth={3} aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
            <p className="text-[13px] text-oh-subtle">{tx("Selecciona el color que represente tu carpeta", "Pick the color that represents your folder")}</p>
          </FormSection>
        </div>

        {/* Acciones: fijas abajo en celular, al pie del panel en escritorio. */}
        <div className="oh-safe-b sticky bottom-0 z-10 border-t border-oh-border bg-oh-bg/90 backdrop-blur-xl md:static md:bg-oh-surface md:backdrop-blur-0">
          <div className="px-4 py-3 md:px-6 md:py-4">{actions}</div>
        </div>
      </div>

      {/* Vista previa en tiempo real (escritorio). */}
      <div className="hidden min-h-0 flex-1 flex-col md:flex">
        <div className="flex min-h-0 flex-1 items-center justify-center p-4 pl-0 pr-0 pt-0">
          <div className="flex h-full w-full items-center justify-center">
            <FolderContainer
              name={formData.name || currentPurposeMeta.previewName}
              color={formData.color || "#10B981"}
              dimensions={folderDimensions}
              currentPage={currentPage}
              totalPages={0} // No hay páginas existentes en preview
              maxRows={formData.maxRows || 3}
              maxColumns={formData.maxColumns || 3}
              cardCount={0} // No hay cartas en preview
              createGrid={createGrid}
              getCardsForPage={getCardsForPage}
              isEditing={false} // Es solo preview
              onCardClick={() => {}} // No hay acciones en preview
              onPositionClick={() => {}} // No hay acciones en preview
              onDragHandlers={{
                onDragOver: () => {},
                onDragEnter: () => {},
                onDragLeave: () => {},
                onDrop: () => {},
              }}
              dragOverPosition={null}
              showInteriorPage={false}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Campo de texto Noir & Oro (píldora, 16 px para que iOS no haga zoom). */
const OH_FIELD =
  "h-12 w-full rounded-oh-control border border-oh-border bg-oh-surface px-4 text-base text-oh-ink outline-none transition-colors placeholder:text-oh-faint focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30";

function FormSection({
  icon,
  title,
  index,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  index: number;
  children: React.ReactNode;
}) {
  return (
    <section className="oh-rise flex flex-col gap-3.5" style={{ "--i": index } as React.CSSProperties}>
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">
        <span aria-hidden>{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function OptionTile({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`oh-press flex h-12 items-center gap-2 rounded-oh-card border px-4 text-left text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold ${
        active
          ? "border-oh-gold bg-oh-gold-soft text-oh-gold-ink"
          : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30"
      }`}
    >
      {children}
      {active ? <Check className="ml-auto h-4 w-4" aria-hidden /> : null}
    </button>
  );
}

/** Celular: en vez de la carpeta grande, una muestra chica con el color y la cuadrícula de la página. */
function MiniPreview({ name, color, rows, columns }: { name: string; color: string; rows: number; columns: number }) {
  const { tx } = useI18n();
  return (
    <div className="oh-rise flex items-center gap-4 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-xs md:hidden">
      <div
        aria-hidden
        className="grid h-[104px] w-[78px] shrink-0 gap-1 rounded-xl p-1.5 shadow-oh-card"
        style={{
          backgroundColor: color,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: rows * columns }).map((_, index) => (
          <span key={index} className="rounded-[3px] bg-white/30" />
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">{tx("Vista previa", "Preview")}</span>
        <span className="truncate font-oh-display text-xl leading-tight text-oh-ink">{name}</span>
        <span className="text-[13px] text-oh-subtle">
          <span className="font-oh-mono tabular-nums">
            {rows}×{columns}
          </span>{" "}
          · <span className="font-oh-mono tabular-nums">{rows * columns}</span> {tx("cartas por página", "cards per page")}
        </span>
      </div>
    </div>
  );
}

export default function CreateFolderPage() {
  const { tx } = useI18n();
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center bg-oh-bg font-oh-sans">
          <div className="flex items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface px-5 py-4 text-sm text-oh-subtle shadow-oh-xs">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {tx("Cargando creador de carpeta...", "Loading folder creator...")}
          </div>
        </div>
      }
    >
      <CreateFolderPageContent />
    </Suspense>
  );
}
