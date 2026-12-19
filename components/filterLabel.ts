import type { Option } from "./MultiSelect";

/** Texto del botón de un filtro: el nombre, la opción si solo hay una, o «Nombre (N)». */
export const oneLabel = (selected: string[], options: Option[], name: string) =>
  selected.length === 1
    ? options.find((option) => option.value === selected[0])?.label ?? selected[0]
    : selected.length > 1
      ? `${name} (${selected.length})`
      : name;
