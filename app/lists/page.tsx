import { Suspense } from "react";
import { ListsWorkspace } from "@/components/lists/ListsWorkspace";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export default function ListsPage() {
  const lang = getRequestLang();
  // Suspense: ListsWorkspace lee ?tab= (useSearchParams).
  return (
    <Suspense fallback={null}>
      <ListsWorkspace
        title={tx(lang, "Carpetas", "Folders")}
        createLabel={tx(lang, "Nueva carpeta", "New folder")}
        emptyTitle={tx(lang, "No tienes carpetas aún", "You don't have any folders yet")}
        emptyDescription={tx(
          lang,
          "Crea tu primera carpeta para organizar binders, master sets, faltantes o proyectos de colección.",
          "Create your first folder to organize binders, master sets, missing cards or collection projects."
        )}
        filteredEmptyTitle={tx(lang, "No se encontraron carpetas", "No folders found")}
        filteredEmptyDescription={tx(
          lang,
          "Ajusta tus filtros o crea una nueva carpeta para comenzar.",
          "Adjust your filters or create a new folder to get started."
        )}
        searchPlaceholder={tx(lang, "Buscar carpetas...", "Search folders...")}
        defaultPurpose="all"
      />
    </Suspense>
  );
}
