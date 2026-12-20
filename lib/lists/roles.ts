/**
 * Permisos de carpetas compartidas, sin base de datos (lo usan el servidor, lib/lists/access.ts, y la pantalla).
 * Ver la explicación completa en lib/lists/access.ts.
 */

export const LIST_MEMBER_ROLES = ["VIEW", "SALES", "EDIT", "ADMIN"] as const;
export type ListMemberRole = (typeof LIST_MEMBER_ROLES)[number];
export type ListRole = "OWNER" | ListMemberRole;

export const isListMemberRole = (value: unknown): value is ListMemberRole =>
  typeof value === "string" && (LIST_MEMBER_ROLES as readonly string[]).includes(value);

export type ListCan = {
  /** Ver la carpeta (las privadas solo con acceso). */
  view: boolean;
  /** Agregar, mover y quitar cartas; precios propios, páginas, reversos. */
  editCards: boolean;
  /** Nombre, descripción, forma, precio de venta, moneda, pública/privada. */
  editSettings: boolean;
  /** Panel de ventas, quién compró, reportes de venta. */
  viewSales: boolean;
  /** «Vendida a…», quitar venta, marcar pagada, soltar. */
  manageSales: boolean;
  /** Invitar, cambiar permisos, quitar acceso. */
  share: boolean;
  /** Borrar la carpeta. */
  deleteList: boolean;
  /** Cuenta de Mercado Pago, cobro y comisión: el dinero llega al dueño. */
  payments: boolean;
};

export const NO_ACCESS: ListCan = {
  view: false,
  editCards: false,
  editSettings: false,
  viewSales: false,
  manageSales: false,
  share: false,
  deleteList: false,
  payments: false,
};

/** Carpeta de venta: la de tipo Venta o la que tiene la venta prendida. */
export const isSaleFolder = (list: { purpose?: string | null; claimsEnabled?: boolean | null }) =>
  list.purpose === "INVENTORY" || Boolean(list.claimsEnabled);

/** Qué puede hacer cada permiso. `isPublic` da `view` a cualquiera. */
export function canFor(role: ListRole | null, list: { isPublic?: boolean | null; purpose?: string | null; claimsEnabled?: boolean | null }): ListCan {
  const sale = isSaleFolder(list);
  switch (role) {
    case "OWNER":
      return { view: true, editCards: true, editSettings: true, viewSales: true, manageSales: true, share: true, deleteList: true, payments: true };
    case "ADMIN":
      return { ...NO_ACCESS, view: true, editCards: true, editSettings: true, viewSales: true, manageSales: true };
    case "EDIT":
      return { ...NO_ACCESS, view: true, editCards: true };
    case "SALES":
      return { ...NO_ACCESS, view: true, viewSales: sale, manageSales: sale };
    case "VIEW":
      return { ...NO_ACCESS, view: true };
    default:
      return { ...NO_ACCESS, view: Boolean(list.isPublic) };
  }
}

export const ROLE_LABEL: Record<ListRole, string> = {
  OWNER: "Dueño",
  ADMIN: "Administrador",
  EDIT: "Editor",
  SALES: "Ventas",
  VIEW: "Lector",
};

export const ROLE_HINT: Record<ListMemberRole, string> = {
  VIEW: "Ve todo, no cambia nada",
  SALES: "Ve y maneja las ventas, no toca cartas",
  EDIT: "Agrega, mueve y quita cartas; precios y páginas",
  ADMIN: "Todo lo anterior + ajustes de la carpeta",
};
