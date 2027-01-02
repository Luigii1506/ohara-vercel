import { useCallback, useRef, useState } from "react";

/**
 * El set elegido en las sugerencias del buscador (`DropdownSearch`). Mientras su nombre siga al principio, lo que se escriba
 * después busca DENTRO de ese set; si se borra o cambia, se suelta. Lo usan /card-list y Studio → En vivo.
 */
export function useSearchSet(initialId: number | null = null, initialSearch = "") {
  const [searchSetId, setSearchSetId] = useState<number | null>(initialId);
  const labelRef = useRef(initialId !== null ? initialSearch.trim() : "");

  const onSearchInputChange = useCallback((value: string) => {
    const label = labelRef.current;
    const keepsSet = Boolean(label) && (value.trim() === label || value.startsWith(`${label} `));
    if (!keepsSet) setSearchSetId(null);
  }, []);

  const onSuggestionSelect = useCallback((suggestion: { id: number | string; value: string }) => {
    labelRef.current = suggestion.value.trim();
    const id = Number.parseInt(String(suggestion.id), 10);
    setSearchSetId(Number.isInteger(id) ? id : null);
  }, []);

  return { searchSetId, onSearchInputChange, onSuggestionSelect };
}
