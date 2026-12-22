"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/components/i18n/I18nProvider";
import {
  DEFAULT_LIST_PRICING,
  ListPricingFields,
  pricingError,
  pricingPayload,
  type ListPricingValue,
} from "@/components/lists/ListPricingFields";
import { normalizePriceSource } from "@/lib/lists/pricing";
import { Switch } from "@/components/ui/switch";
import {
  Badge,
  Button,
  DisplayTitle,
  EmptyState,
  Eyebrow,
  IconButton,
  Segmented,
  Skeleton,
  Surface,
} from "@/components/oh";
import {
  ArrowLeft,
  Grid3X3,
  List,
  Info,
  Home,
  ChevronRight as ChevronRightBreadcrumb,
  Plus,
  Minus,
  Palette,
  Eye,
  EyeOff,
  Layout,
  Save,
  Calendar,
  BarChart3,
  AlertCircle,
  Lock,
  Edit3,
  Tag,
  DollarSign,
  Check,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  getCreatableListPurposesForRole,
  LIST_PURPOSE_LABELS,
  type ListPurpose,
} from "@/lib/lists/purpose";

const LIST_PURPOSE_LABELS_EN: Record<ListPurpose, string> = {
  GENERAL: "General",
  PERSONAL_COLLECTION: "Collection",
  INVENTORY: "For sale",
  WISHLIST: "General",
};

interface UserList {
  id: number;
  name: string;
  description: string | null;
  isOrdered: boolean;
  isCollection: boolean;
  purpose: ListPurpose;
  isDeletable: boolean;
  isPublic: boolean;
  hideTcgLink: boolean;
  displayCurrency: string;
  exchangeRate: number | string | null;
  exchangeRateAuto?: boolean;
  priceSource?: string;
  minPrice?: number | string | null;
  mpAccount?: string | null;
  color: string | null;
  totalPages: number;
  maxRows: number | null;
  maxColumns: number | null;
  createdAt: string;
  updatedAt: string;
  _count: {
    cards: number;
  };
}

const EditListPage = () => {
  const params = (useParams() ?? {}) as Record<string, string>;
  const router = useRouter();
  const { role } = useUser();
  const { tx, lang, locale } = useI18n();
  const purposeLabel = (purpose: ListPurpose) =>
    lang === "en" ? LIST_PURPOSE_LABELS_EN[purpose] : LIST_PURPOSE_LABELS[purpose];
  const listId = params.id as string;
  const isAdmin = role === "ADMIN";

  const [list, setList] = useState<UserList | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    purpose: "GENERAL" as ListPurpose,
    isPublic: false,
    hideTcgLink: false,
    color: "#3b82f6",
    maxRows: 3,
    maxColumns: 3,
  });
  // Moneda y precio de venta (solo admin): components/lists/ListPricingFields.tsx
  const [pricing, setPricing] = useState<ListPricingValue>(DEFAULT_LIST_PRICING);
  const creatablePurposes = getCreatableListPurposesForRole(role);

  useEffect(() => {
    fetchList();
  }, [listId]);

  const fetchList = async () => {
    try {
      const response = await fetch(`/api/lists/${listId}`);
      if (response.ok) {
        const data = await response.json();
        setList(data.list);
        setFormData({
          name: data.list.name,
          description: data.list.description || "",
          purpose: data.list.purpose || "GENERAL",
          isPublic: data.list.isPublic,
          hideTcgLink: data.list.hideTcgLink || false,
          color: data.list.color || "#3b82f6",
          maxRows: data.list.maxRows || 3,
          maxColumns: data.list.maxColumns || 3,
        });
        const min = data.list.minPrice != null ? Number(data.list.minPrice) : 0;
        setPricing({
          displayCurrency: data.list.displayCurrency === "MXN" ? "MXN" : "USD",
          exchangeRate: data.list.exchangeRate != null ? String(Number(data.list.exchangeRate)) : "",
          exchangeRateAuto: Boolean(data.list.exchangeRateAuto),
          priceSource: normalizePriceSource(data.list.priceSource),
          minPriceOn: min > 0,
          minPrice: min > 0 ? String(min) : "",
          mpAccount: data.list.mpAccount ?? null,
        });
      } else {
        toast.error(tx("Error al cargar la lista", "Couldn't load the folder"));
        router.push("/lists");
      }
    } catch (error) {
      console.error("Error fetching list:", error);
      toast.error(tx("Error al cargar la lista", "Couldn't load the folder"));
      router.push("/lists");
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSwitchChange = (name: string, checked: boolean) => {
    setFormData((prev) => ({
      ...prev,
      [name]: checked,
    }));
  };

  const handleNumberChange = (name: string, value: number) => {
    setFormData((prev) => ({
      ...prev,
      [name]: Math.max(1, Math.min(value, 10)),
    }));
  };

  useEffect(() => {
    if (isAdmin) return;
    setFormData((prev) => ({
      ...prev,
      purpose: "GENERAL",
      hideTcgLink: false,
    }));
  }, [isAdmin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast.error(tx("El nombre de la lista es requerido", "The folder name is required"));
      return;
    }

    const pricingProblem = isAdmin ? pricingError(pricing, lang) : null;
    if (pricingProblem) {
      toast.error(pricingProblem);
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/lists/${listId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...formData, ...(isAdmin ? pricingPayload(pricing) : {}) }),
      });

      if (response.ok) {
        toast.success(tx("Lista actualizada exitosamente", "Folder updated"));
        router.push(`/lists/${listId}`);
      } else {
        const error = await response.json();
        toast.error(error.error || tx("Error al actualizar la lista", "Couldn't update the folder"));
      }
    } catch (error) {
      console.error("Error updating list:", error);
      toast.error(tx("Error al actualizar la lista", "Couldn't update the folder"));
    } finally {
      setSaving(false);
    }
  };

  const colorOptions = [
    { value: "#3b82f6", label: tx("Azul", "Blue") },
    { value: "#10b981", label: tx("Verde", "Green") },
    { value: "#f59e0b", label: tx("Amarillo", "Yellow") },
    { value: "#ef4444", label: tx("Rojo", "Red") },
    { value: "#8b5cf6", label: tx("Morado", "Purple") },
    { value: "#06b6d4", label: tx("Cian", "Cyan") },
    { value: "#f97316", label: tx("Naranja", "Orange") },
    { value: "#ec4899", label: tx("Rosa", "Pink") },
    { value: "#64748b", label: tx("Gris", "Gray") },
    { value: "#059669", label: tx("Esmeralda", "Emerald") },
    { value: "#dc2626", label: tx("Rojo Oscuro", "Dark Red") },
    { value: "#7c3aed", label: tx("Violeta", "Violet") },
  ];

  const getListTypeConfig = () => {
    if (list?.isOrdered) {
      return {
        icon: <Layout className="h-4 w-4" aria-hidden />,
        label: tx("Carpeta", "Folder"),
        description: tx("Cartas organizadas en páginas con posiciones específicas", "Cards arranged in pages with set positions"),
      };
    }

    return {
      icon: <List className="h-4 w-4" aria-hidden />,
      label: tx("Lista", "List"),
      description: tx("Lista flexible sin orden específico", "Flexible list with no set order"),
    };
  };

  if (loading) {
    return (
      <div className="w-full bg-oh-bg px-4 py-6 md:px-8 md:py-10">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-12 w-2/3" />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Skeleton className="h-[420px] rounded-oh-card" />
            <Skeleton className="hidden h-[260px] rounded-oh-card lg:block" />
          </div>
        </div>
      </div>
    );
  }

  if (!list) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-oh-bg p-4">
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" aria-hidden />}
          title={tx("Lista no encontrada", "Folder not found")}
          description={tx("La lista que buscas no existe o no tienes permisos para editarla.", "This folder doesn't exist or you don't have permission to edit it.")}
          action={
            <Link href="/lists">
              <Button>{tx("Volver a las listas", "Back to folders")}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (list.isCollection) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-oh-bg p-4">
        <EmptyState
          icon={<Lock className="h-6 w-6" aria-hidden />}
          title={tx("No se puede editar", "Can't be edited")}
          description={tx("La colección no se puede modificar.", "The collection can't be changed.")}
          action={
            <Link href={`/lists/${listId}`}>
              <Button>{tx("Volver a la lista", "Back to folder")}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const typeConfig = getListTypeConfig();
  const canSave = !saving && Boolean(formData.name.trim());
  const saveLabel = saving ? (
    <>
      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
      {tx("Guardando...", "Saving...")}
    </>
  ) : (
    <>
      <Save className="mr-2 h-4 w-4" aria-hidden />
      {tx("Guardar Cambios", "Save Changes")}
    </>
  );

  const stats = (
    <dl className="grid grid-cols-2 gap-2">
      <Stat label={tx("Cartas totales", "Total cards")} value={list._count.cards} />
      {list.isOrdered && (
        <>
          <Stat label={tx("Páginas", "Pages")} value={list.totalPages} />
          <Stat label={tx("Configuración", "Layout")} value={`${list.maxRows}×${list.maxColumns}`} />
        </>
      )}
      <Stat label={tx("Fecha creación", "Created")} value={new Date(list.createdAt).toLocaleDateString(lang === "en" ? locale : "es-ES")} small />
      <Stat label={tx("Última actualización", "Last updated")} value={new Date(list.updatedAt).toLocaleDateString(lang === "en" ? locale : "es-ES")} small />
    </dl>
  );

  return (
    <div className="flex min-h-full w-full flex-col bg-oh-bg font-oh-sans text-oh-ink">
      <form id="edit-list-form" onSubmit={handleSubmit} className="flex min-h-full flex-1 flex-col">
        <div className="mx-auto w-full max-w-5xl flex-1 px-4 pb-6 pt-4 md:px-8 md:pb-12 md:pt-8">
          {/* Migas (escritorio) */}
          <nav aria-label={tx("Ruta", "Breadcrumb")} className="mb-5 hidden items-center gap-1.5 text-sm text-oh-subtle md:flex">
            <Link href="/lists" className="flex items-center gap-1 hover:text-oh-ink">
              <Home className="h-4 w-4" aria-hidden />
              <span>{tx("Listas", "Folders")}</span>
            </Link>
            <ChevronRightBreadcrumb className="h-4 w-4 text-oh-faint" aria-hidden />
            <Link href={`/lists/${listId}`} className="max-w-[18rem] truncate hover:text-oh-ink">
              {list.name}
            </Link>
            <ChevronRightBreadcrumb className="h-4 w-4 text-oh-faint" aria-hidden />
            <span className="font-medium text-oh-ink">{tx("Editar", "Edit")}</span>
          </nav>

          {/* Encabezado */}
          <header className="oh-rise flex items-start gap-3 md:items-end md:justify-between">
            <Link href={`/lists/${listId}`} className="md:hidden" aria-label={tx("Volver", "Back")}>
              <IconButton aria-label={tx("Volver", "Back")} tone="ghost" tabIndex={-1}>
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </IconButton>
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-oh-surface"
                  style={{ backgroundColor: formData.color || "#3b82f6" }}
                />
                <Eyebrow className="truncate">{list.name}</Eyebrow>
              </div>
              <DisplayTitle className="text-[30px] md:text-5xl">{tx("Editar Carpeta", "Edit Folder")}</DisplayTitle>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="neutral">
                  {typeConfig.icon}
                  {typeConfig.label}
                </Badge>
                <Badge tone="gold">
                  <Tag className="h-3 w-3" aria-hidden />
                  {purposeLabel(formData.purpose)}
                </Badge>
                {formData.isPublic && (
                  <Badge tone="ok">
                    <Eye className="h-3 w-3" aria-hidden />
                    {tx("Pública", "Public")}
                  </Badge>
                )}
                <span className="ml-1 font-oh-mono text-[12.5px] tabular-nums text-oh-subtle">
                  {tx(`${list._count.cards} cartas`, `${list._count.cards} cards`)}
                  {list.isOrdered
                    ? tx(
                        ` · ${formData.maxRows}×${formData.maxColumns} · ${list.totalPages} páginas`,
                        ` · ${formData.maxRows}×${formData.maxColumns} · ${list.totalPages} pages`
                      )
                    : ""}
                </span>
              </div>
              <p className="text-[15px] text-oh-subtle">{tx("Modifica la configuración y el uso de tu carpeta", "Change your folder's settings and use")}</p>
            </div>
            <div className="hidden shrink-0 items-center gap-2 md:flex">
              <Link href={`/lists/${listId}`}>
                <Button variant="secondary" tabIndex={-1}>
                  <ArrowLeft className="mr-2 h-4 w-4" aria-hidden />
                  {tx("Cancelar", "Cancel")}
                </Button>
              </Link>
              <Button type="submit" disabled={!canSave}>
                {saveLabel}
              </Button>
            </div>
          </header>

          <div className="mt-6 grid gap-4 md:mt-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
            {/* Columna principal */}
            <div className="flex min-w-0 flex-col gap-4">
              <Section i={0} icon={<Edit3 className="h-4 w-4" aria-hidden />} title={tx("Datos", "Details")}>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="name" className="text-sm font-semibold text-oh-ink">
                    {tx("Nombre de la carpeta *", "Folder name *")}
                  </label>
                  <input
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    placeholder={tx("Ej: Binder de torneo, Master set de Ace...", "E.g.: Tournament binder, Ace master set...")}
                    className={FIELD}
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="description" className="text-sm font-semibold text-oh-ink">
                    {tx("Descripción", "Description")}
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    placeholder={tx("Describe el propósito de esta lista...", "Describe what this folder is for...")}
                    className={`${FIELD} h-auto min-h-[104px] resize-none rounded-oh-card py-3`}
                    rows={4}
                  />
                </div>

                {isAdmin ? (
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-semibold text-oh-ink">{tx("Uso de la carpeta", "Folder use")}</span>
                    <Segmented
                      full
                      ariaLabel={tx("Uso de la carpeta", "Folder use")}
                      value={formData.purpose}
                      onChange={(purpose) => setFormData((prev) => ({ ...prev, purpose }))}
                      options={creatablePurposes.map((purpose) => ({
                        value: purpose,
                        label: purposeLabel(purpose),
                      }))}
                    />
                    <p className="text-xs text-oh-subtle">
                      {tx(
                        "Usa General para binders, proyectos y faltantes. El modo de venta solo está disponible para administradores.",
                        "Use General for binders, projects and missing cards. Sale mode is only available to admins."
                      )}
                    </p>
                  </div>
                ) : null}
              </Section>

              {/* Tipo (solo lectura) + grilla */}
              <Section
                i={1}
                icon={typeConfig.icon}
                title={tx("Tipo de Lista", "Folder Type")}
                aside={<Badge tone="neutral">{typeConfig.label}</Badge>}
              >
                <div className="flex items-start gap-3 rounded-xl bg-oh-muted p-3">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-oh-subtle" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-oh-ink">{tx("Configuración Fija", "Fixed Setting")}</p>
                    <p className="text-sm text-oh-subtle">
                      {tx("El tipo de lista no se puede cambiar después de la creación.", "The folder type can't be changed after it's created.")}
                      {list.isOrdered &&
                        tx(
                          ` Configuración actual: ${list.maxRows}×${list.maxColumns} por página.`,
                          ` Current layout: ${list.maxRows}×${list.maxColumns} per page.`
                        )}
                    </p>
                  </div>
                </div>
              </Section>

              {list.isOrdered && (
                <Section i={2} icon={<Grid3X3 className="h-4 w-4" aria-hidden />} title={tx("Configuración de Grilla", "Grid Layout")}>
                  <div className="flex items-start gap-3 rounded-xl bg-oh-warn-soft p-3">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-oh-warn" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-oh-warn">{tx("Cambios en la Grilla", "Grid Changes")}</p>
                      <p className="text-sm text-oh-ink/80">
                        {tx(
                          "Modificar el tamaño de la grilla puede afectar las cartas existentes. Úsalo con precaución.",
                          "Changing the grid size can affect the cards already in it. Use with care."
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Stepper
                      label={tx("Filas por página", "Rows per page")}
                      value={formData.maxRows}
                      onChange={(v) => handleNumberChange("maxRows", v)}
                    />
                    <Stepper
                      label={tx("Columnas por página", "Columns per page")}
                      value={formData.maxColumns}
                      onChange={(v) => handleNumberChange("maxColumns", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-oh-border px-4 py-3">
                    <span className="text-sm text-oh-subtle">{tx("Capacidad por página:", "Capacity per page:")}</span>
                    <span className="font-oh-mono text-sm font-semibold tabular-nums text-oh-gold-ink">
                      {tx(`${formData.maxRows * formData.maxColumns} cartas`, `${formData.maxRows * formData.maxColumns} cards`)}
                    </span>
                  </div>
                </Section>
              )}

              {/* Visibilidad y link */}
              <Section i={3} icon={formData.isPublic ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />} title={tx("Visibilidad", "Visibility")}>
                <ToggleRow
                  title={formData.isPublic ? tx("Pública", "Public") : tx("Privada", "Private")}
                  hint={
                    formData.isPublic
                      ? tx("Otros usuarios podrán ver esta lista", "Other users will be able to see this folder")
                      : tx("Solo tú podrás ver esta lista", "Only you will be able to see this folder")
                  }
                  checked={formData.isPublic}
                  onChange={(checked) => handleSwitchChange("isPublic", checked)}
                />
                {isAdmin ? (
                  <ToggleRow
                    title={tx("Ocultar link de TCGplayer", "Hide TCGplayer link")}
                    hint={
                      formData.hideTcgLink
                        ? tx("Solo se mostrará tu precio, sin redirigir a TCGplayer", "Only your price will show, without linking to TCGplayer")
                        : tx("Se mostrará el link para ver la carta en TCGplayer", "A link to view the card on TCGplayer will show")
                    }
                    checked={formData.hideTcgLink}
                    onChange={(checked) => handleSwitchChange("hideTcgLink", checked)}
                  />
                ) : null}
              </Section>

              {/* Moneda y precio de venta (solo admin) */}
              {isAdmin ? (
                <Section i={4} icon={<DollarSign className="h-4 w-4" aria-hidden />} title={tx("Venta", "Sale")}>
                  <ListPricingFields value={pricing} onChange={setPricing} />
                </Section>
              ) : null}
            </div>

            {/* Columna lateral (abajo en celular) */}
            <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
              <Section i={5} icon={<Palette className="h-4 w-4" aria-hidden />} title={tx("Color de la Lista", "Folder Color")}>
                <div className="grid grid-cols-6 gap-2.5">
                  {colorOptions.map((color) => {
                    const active = formData.color === color.value;
                    return (
                      <button
                        key={color.value}
                        type="button"
                        aria-label={color.label}
                        aria-pressed={active}
                        title={color.label}
                        onClick={() => setFormData((prev) => ({ ...prev, color: color.value }))}
                        className={`oh-press flex aspect-square min-h-11 items-center justify-center rounded-full ring-offset-2 ring-offset-oh-surface transition ${
                          active ? "ring-2 ring-oh-ink" : "hover:ring-2 hover:ring-oh-border"
                        }`}
                        style={{ backgroundColor: color.value }}
                      >
                        {active ? <Check className="h-4 w-4 text-white drop-shadow" aria-hidden /> : null}
                      </button>
                    );
                  })}
                </div>
                <p className="text-sm text-oh-subtle">
                  {tx("Color seleccionado:", "Selected color:")}{" "}
                  <span className="font-semibold text-oh-ink">
                    {colorOptions.find((c) => c.value === formData.color)?.label || tx("Personalizado", "Custom")}
                  </span>
                </p>
              </Section>

              <Section i={6} icon={<BarChart3 className="h-4 w-4" aria-hidden />} title={tx("Estadísticas", "Stats")}>
                {stats}
                <p className="flex items-center gap-1.5 text-xs text-oh-faint">
                  <Calendar className="h-3.5 w-3.5" aria-hidden />
                  {tx("Creada", "Created")} {new Date(list.createdAt).toLocaleDateString(lang === "en" ? locale : "es-ES")}
                </p>
              </Section>
            </aside>
          </div>
        </div>

        {/* Barra de guardar (celular) */}
        <div className="sticky bottom-0 z-20 flex gap-2 border-t border-oh-border bg-oh-bg/95 px-4 py-3 backdrop-blur md:hidden">
          <Link href={`/lists/${listId}`} className="flex-1" tabIndex={-1}>
            <Button variant="secondary" size="lg" block>
              {tx("Cancelar", "Cancel")}
            </Button>
          </Link>
          <Button type="submit" size="lg" className="flex-[2]" disabled={!canSave}>
            {saveLabel}
          </Button>
        </div>
      </form>
    </div>
  );
};

const FIELD =
  "h-12 w-full rounded-oh-control border border-oh-border bg-oh-surface px-4 text-base text-oh-ink placeholder:text-oh-faint focus:border-oh-gold focus:outline-none focus:ring-2 focus:ring-oh-gold/30";

function Section({
  i,
  icon,
  title,
  aside,
  children,
}: {
  i: number;
  icon: React.ReactNode;
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Surface
      as="section"
      className="oh-rise flex flex-col gap-4 p-4 md:p-6"
      style={{ "--i": i } as React.CSSProperties}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-oh-gold-soft text-oh-gold-ink">
          {icon}
        </span>
        <h2 className="flex-1 text-base font-semibold text-oh-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </Surface>
  );
}

function ToggleRow({
  title,
  hint,
  checked,
  onChange,
}: {
  title: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-xl border border-oh-border px-4 py-3">
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-oh-ink">{title}</span>
        <span className="text-xs text-oh-subtle">{hint}</span>
      </span>
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        className="touch-manipulation data-[state=checked]:bg-oh-primary data-[state=unchecked]:bg-oh-muted"
      />
    </label>
  );
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const { tx } = useI18n();
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-oh-ink">{label}</span>
      <div className="flex items-center gap-2">
        <IconButton aria-label={tx(`Menos ${label.toLowerCase()}`, `Fewer ${label.toLowerCase()}`)} onClick={() => onChange(value - 1)} disabled={value <= 1}>
          <Minus className="h-4 w-4" aria-hidden />
        </IconButton>
        <input
          type="number"
          aria-label={label}
          value={value}
          onChange={(e) => onChange(parseInt(e.target.value) || 1)}
          min={1}
          max={10}
          className="h-11 w-20 rounded-full border border-oh-border bg-oh-surface text-center font-oh-mono text-base tabular-nums text-oh-ink focus:border-oh-gold focus:outline-none focus:ring-2 focus:ring-oh-gold/30"
        />
        <IconButton aria-label={tx(`Más ${label.toLowerCase()}`, `More ${label.toLowerCase()}`)} onClick={() => onChange(value + 1)} disabled={value >= 10}>
          <Plus className="h-4 w-4" aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}

function Stat({ label, value, small }: { label: string; value: React.ReactNode; small?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl bg-oh-muted px-3 py-2.5">
      <dd className={`font-oh-mono font-semibold tabular-nums text-oh-ink ${small ? "text-sm" : "text-xl"}`}>{value}</dd>
      <dt className="order-first text-[11px] text-oh-subtle">{label}</dt>
    </div>
  );
}

export default EditListPage;
