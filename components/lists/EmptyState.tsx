"use client";

import React from "react";
import { FolderOpen, Plus, SearchX } from "lucide-react";
import { Button, EmptyState as OhEmptyState } from "@/components/oh";

interface EmptyStateProps {
  hasFilters: boolean;
  onClearFilters: () => void;
  onCreateCollection: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  filteredEmptyTitle?: string;
  filteredEmptyDescription?: string;
  createLabel?: string;
}

/** Sin carpetas (o ninguna coincide con los filtros): texto claro y la acción que sigue. */
export const EmptyState: React.FC<EmptyStateProps> = ({
  hasFilters,
  onClearFilters,
  onCreateCollection,
  emptyTitle = "No tienes listas aún",
  emptyDescription = "Crea tu primera lista para organizar y gestionar tus cartas de One Piece",
  filteredEmptyTitle = "No se encontraron listas",
  filteredEmptyDescription = "Intenta ajustar tus filtros o crear una nueva lista para comenzar",
  createLabel = "Crear Primera Lista",
}) => {
  if (hasFilters) {
    return (
      <OhEmptyState
        icon={<SearchX className="h-6 w-6" aria-hidden />}
        title={filteredEmptyTitle}
        description={filteredEmptyDescription}
        className="rounded-oh-card border border-dashed border-oh-border"
        action={
          <div className="mt-2 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button variant="secondary" onClick={onClearFilters}>
              Limpiar filtros
            </Button>
            <Button onClick={onCreateCollection}>
              <Plus className="h-[18px] w-[18px]" aria-hidden />
              {createLabel}
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <OhEmptyState
      icon={<FolderOpen className="h-6 w-6" aria-hidden />}
      title={emptyTitle}
      description={emptyDescription}
      className="rounded-oh-card border border-dashed border-oh-border"
      action={
        <Button size="lg" onClick={onCreateCollection} className="mt-2 w-full sm:w-auto">
          <Plus className="h-5 w-5" aria-hidden />
          {createLabel}
        </Button>
      }
    />
  );
};

export default EmptyState;
