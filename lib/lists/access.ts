import { prisma } from "@/lib/prisma";
import { AuthError } from "@/lib/auth-helpers";

/**
 * Quién puede hacer qué en una carpeta (dueño 2026-12-20: carpetas compartidas, como Google Drive).
 * TODA ruta de /api/lists/[id] pregunta aquí; nadie compara `list.userId` a mano.
 *
 *   OWNER  el dueño: todo.
 *   ADMIN  + ajustes de la carpeta + ventas + cartas.
 *   EDIT   + cartas (agregar, mover, quitar), precios, páginas.
 *   SALES  + ver y manejar ventas (quién compró, por empacar, «Vendida a…»). Solo en carpetas de venta.
 *   VIEW   ver todo, aunque la carpeta sea privada. No cambia nada.
 *
 * Solo el dueño borra la carpeta, la comparte y elige la cuenta de Mercado Pago (el dinero es suyo).
 * Una invitación PENDING no da nada hasta que se acepta.
 */

export {
  LIST_MEMBER_ROLES,
  ROLE_HINT,
  ROLE_LABEL,
  canFor,
  isListMemberRole,
  isSaleFolder,
  type ListCan,
  type ListMemberRole,
  type ListRole,
} from "@/lib/lists/roles";
import { NO_ACCESS, canFor, isListMemberRole, type ListCan, type ListMemberRole, type ListRole } from "@/lib/lists/roles";

const ACCESS_SELECT = {
  id: true,
  userId: true,
  isPublic: true,
  purpose: true,
  claimsEnabled: true,
  isDeletable: true,
  masterSetCode: true,
} as const;

export type ListAccess = {
  list: { id: number; userId: number; isPublic: boolean; purpose: string; claimsEnabled: boolean; isDeletable: boolean; masterSetCode: string | null } | null;
  role: ListRole | null;
  can: ListCan;
  /** El dueño de la carpeta (para lo que es del dueño: consignatarios, Mercado Pago). */
  ownerId: number | null;
};

/** Acceso de `userId` (null = sin sesión) a la carpeta. Sin carpeta → `list: null` y nada permitido. */
export async function getListAccess(listId: number, userId: number | null): Promise<ListAccess> {
  if (!Number.isInteger(listId) || listId <= 0) return { list: null, role: null, can: NO_ACCESS, ownerId: null };
  const list = await prisma.userList.findUnique({
    where: { id: listId },
    select: {
      ...ACCESS_SELECT,
      ...(userId !== null
        ? { members: { where: { userId, status: "ACCEPTED" }, select: { role: true }, take: 1 } }
        : {}),
    },
  });
  if (!list) return { list: null, role: null, can: NO_ACCESS, ownerId: null };
  const memberRole = (list as { members?: { role: string }[] }).members?.[0]?.role;
  let role: ListRole | null =
    userId !== null && list.userId === userId ? "OWNER" : isListMemberRole(memberRole) ? memberRole : null;
  // Las Master Set del sistema: cualquier ADMIN las ve (solo lectura si no son suyas).
  if (!role && list.masterSetCode && userId !== null) {
    const viewer = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (viewer?.role === "ADMIN") role = "VIEW";
  }
  const { members: _members, ...plain } = list as typeof list & { members?: unknown };
  void _members;
  return { list: plain, role, can: canFor(role, list), ownerId: list.userId };
}

/** Error con código HTTP para las rutas: 404 si no la puede ver (no revela que existe), 403 si la ve pero no puede. */
export class ListAccessError extends AuthError {}

/** Lanza ListAccessError si no tiene ese permiso. Devuelve el acceso. */
export async function requireListCan(listId: number, userId: number | null, perm: keyof ListCan): Promise<ListAccess> {
  const access = await getListAccess(listId, userId);
  if (!access.list || !access.can.view) throw new ListAccessError("Lista no encontrada o sin permisos", 404);
  if (!access.can[perm]) throw new ListAccessError(PERM_DENIED[perm], 403);
  return access;
}

const PERM_DENIED: Record<keyof ListCan, string> = {
  view: "No tienes acceso a esta carpeta",
  editCards: "Tu permiso en esta carpeta no deja cambiar cartas",
  editSettings: "Tu permiso en esta carpeta no deja cambiar sus ajustes",
  viewSales: "Tu permiso en esta carpeta no deja ver las ventas",
  manageSales: "Tu permiso en esta carpeta no deja manejar las ventas",
  share: "Solo el dueño comparte la carpeta",
  deleteList: "Solo el dueño puede borrar la carpeta",
  payments: "Solo el dueño maneja el cobro de la carpeta",
};

/** ¿Tiene ese permiso? (para las rutas que ya responden su propio 404). */
export async function listCan(listId: number, userId: number | null, perm: keyof ListCan): Promise<boolean> {
  const access = await getListAccess(listId, userId);
  return Boolean(access.list && access.can[perm]);
}

/** Dueño de la carpeta (lo que es suyo aunque edite otro: consignatarios, cobro). */
export async function listOwnerId(listId: number): Promise<number | null> {
  const row = await prisma.userList.findUnique({ where: { id: listId }, select: { userId: true } });
  return row?.userId ?? null;
}

/** Carpetas que le compartieron a `userId` (aceptadas) con su permiso. */
export async function sharedListRoles(userId: number): Promise<Map<number, ListMemberRole>> {
  const rows = await prisma.userListMember.findMany({
    where: { userId, status: "ACCEPTED" },
    select: { listId: true, role: true },
  });
  return new Map(rows.filter((r) => isListMemberRole(r.role)).map((r) => [r.listId, r.role as ListMemberRole]));
}
