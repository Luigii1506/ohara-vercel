import { createContext } from "react";

/**
 * Precio de venta de una carta ya colocada (lib/lists/pricing.ts), para que
 * CardGrid pinte el mismo precio que la carpeta cobra sin pasar props por
 * BookFlipContainer → FolderPage → CardGrid. Recibe la fila de la carpeta
 * (`cell.existing`). Sin proveedor (null) CardGrid usa su lógica de siempre.
 */
export const SalePriceContext = createContext<((listCard: any) => number | null) | null>(null);
