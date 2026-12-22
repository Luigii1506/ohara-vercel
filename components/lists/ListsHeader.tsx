"use client";

import React from "react";
import { Download, Plus } from "lucide-react";
import { Button, IconButton, PageBand } from "@/components/oh";
import { useI18n } from "@/components/i18n/I18nProvider";

interface ListsHeaderProps {
  title?: string;
  createLabel?: string;
  count: number;
  totalCount?: number;
  hasFilters: boolean;
  /** Una línea bajo el título (qué hay en la pestaña). */
  description?: string;
  /** Con pestañas cada una ya dice cuántas hay: el número junto al título sobraría. */
  hideCount?: boolean;
  onCreateCollection: () => void;
  onImport: () => void;
  /** Pestañas pegadas al borde de la banda (`BandTabs`). */
  tabs?: React.ReactNode;
}

/**
 * Encabezado de /lists: la banda azul de toda la web (`PageBand`, dueño 2026-12-21) a todo el ancho, como Cartas y
 * Proxies, con las pestañas pegadas a la curva de la hoja. Celular: «Importar» (ícono) y «+ Nueva». Escritorio: los dos
 * completos a la derecha.
 */
export const ListsHeader: React.FC<ListsHeaderProps> = ({
  title,
  createLabel,
  count,
  totalCount,
  hasFilters,
  description,
  hideCount,
  onCreateCollection,
  onImport,
  tabs,
}) => {
  const { tx } = useI18n();
  const meta = hideCount
    ? undefined
    : hasFilters && totalCount !== undefined
      ? tx(`${count} de ${totalCount}`, `${count} of ${totalCount}`)
      : `${count}`;

  return (
    <PageBand
      maxWidth="max-w-none"
      title={title ?? tx("Carpetas", "Folders")}
      meta={meta}
      description={description}
      actions={
        <>
          <IconButton tone="onBar" aria-label={tx("Importar carpeta", "Import folder")} title={tx("Importar carpeta", "Import folder")} onClick={onImport} className="md:hidden">
            <Download className="h-[18px] w-[18px]" />
          </IconButton>
          <Button variant="onBarSecondary" onClick={onImport} className="hidden md:inline-flex">
            <Download className="h-4 w-4" aria-hidden />
            {tx("Importar", "Import")}
          </Button>
          <Button variant="onBar" onClick={onCreateCollection} className="px-4 md:px-5">
            <Plus className="h-[18px] w-[18px]" aria-hidden />
            <span className="md:hidden">{tx("Nueva", "New")}</span>
            <span className="hidden md:inline">{createLabel ?? tx("Nueva carpeta", "New folder")}</span>
          </Button>
        </>
      }
    >
      {tabs}
    </PageBand>
  );
};

export default ListsHeader;
