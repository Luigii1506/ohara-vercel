import { Suspense } from "react";
import { ListsWorkspace } from "@/components/lists/ListsWorkspace";

export default function ListsPage() {
  // Suspense: ListsWorkspace lee ?tab= (useSearchParams).
  return (
    <Suspense fallback={null}>
      <ListsWorkspace
        title="Carpetas"
        createLabel="Nueva carpeta"
        emptyTitle="No tienes carpetas aún"
        emptyDescription="Crea tu primera carpeta para organizar binders, master sets, faltantes o proyectos de colección."
        filteredEmptyTitle="No se encontraron carpetas"
        filteredEmptyDescription="Ajusta tus filtros o crea una nueva carpeta para comenzar."
        searchPlaceholder="Buscar carpetas..."
        defaultPurpose="all"
      />
    </Suspense>
  );
}
