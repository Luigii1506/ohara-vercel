"use client";

import React from "react";
import { Download, Plus } from "lucide-react";
import { Button, IconButton, PageHeader } from "@/components/oh";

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
}

/**
 * Encabezado de /lists: título en la letra de títulos (Plus Jakarta 700) + acciones. Celular: «Importar» (ícono) y «+ Nueva» en píldora.
 * Escritorio: «Importar» y el botón completo a la derecha.
 */
export const ListsHeader: React.FC<ListsHeaderProps> = ({
  title = "Carpetas",
  createLabel = "Nueva carpeta",
  count,
  totalCount,
  hasFilters,
  description,
  hideCount,
  onCreateCollection,
  onImport,
}) => {
  const meta = hideCount ? undefined : hasFilters && totalCount !== undefined ? `${count} de ${totalCount}` : `${count}`;

  return (
    <PageHeader
      title={title}
      meta={meta}
      description={description}
      actions={
        <>
          <IconButton aria-label="Importar carpeta" title="Importar carpeta" onClick={onImport} className="md:hidden">
            <Download className="h-[18px] w-[18px]" />
          </IconButton>
          <Button variant="secondary" onClick={onImport} className="hidden md:inline-flex">
            <Download className="h-4 w-4" aria-hidden />
            Importar
          </Button>
          <Button onClick={onCreateCollection} className="px-4 md:px-5">
            <Plus className="h-[18px] w-[18px]" aria-hidden />
            <span className="md:hidden">Nueva</span>
            <span className="hidden md:inline">{createLabel}</span>
          </Button>
        </>
      }
    />
  );
};

export default ListsHeader;
