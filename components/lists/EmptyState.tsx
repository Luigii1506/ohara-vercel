"use client";

import React from "react";
import { FolderOpen, Plus, SearchX } from "lucide-react";
import { Button, EmptyState as OhEmptyState } from "@/components/oh";
import { useI18n } from "@/components/i18n/I18nProvider";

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
  emptyTitle: emptyTitleProp,
  emptyDescription: emptyDescriptionProp,
  filteredEmptyTitle: filteredEmptyTitleProp,
  filteredEmptyDescription: filteredEmptyDescriptionProp,
  createLabel: createLabelProp,
}) => {
  const { tx } = useI18n();
  const emptyTitle = emptyTitleProp ?? tx("No tienes listas aún", "You don't have any folders yet");
  const emptyDescription =
    emptyDescriptionProp ??
    tx(
      "Crea tu primera lista para organizar y gestionar tus cartas de One Piece",
      "Create your first folder to organize and manage your One Piece cards"
    );
  const filteredEmptyTitle = filteredEmptyTitleProp ?? tx("No se encontraron listas", "No folders found");
  const filteredEmptyDescription =
    filteredEmptyDescriptionProp ??
    tx(
      "Intenta ajustar tus filtros o crear una nueva lista para comenzar",
      "Try adjusting your filters or create a new folder to get started"
    );
  const createLabel = createLabelProp ?? tx("Crear Primera Lista", "Create your first folder");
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
              {tx("Limpiar filtros", "Clear filters")}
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
