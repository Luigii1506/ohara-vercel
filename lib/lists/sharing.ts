import { prisma } from "@/lib/prisma";
import { ListAccessError, ROLE_LABEL, isListMemberRole, isSaleFolder, type ListMemberRole } from "@/lib/lists/access";

/**
 * Compartir carpetas (dueño 2026-12-20, como Google Drive):
 *   1. El dueño escribe el CORREO EXACTO de la persona (nadie puede ver la lista de usuarios) y elige su permiso.
 *   2. A la persona le sale la invitación arriba de /lists: «Aceptar» o «Rechazar».
 *   3. Aceptada, la carpeta le sale como suya (con «de <dueño> · <permiso>») en su pestaña.
 * El dueño cambia el permiso o quita el acceso cuando quiera; la persona puede «Salir». Rechazar/quitar/salir borra la fila.
 */

export const MAX_MEMBERS = 30;

export type ListMemberView = {
  userId: number;
  name: string;
  email: string;
  image: string | null;
  role: ListMemberRole;
  roleLabel: string;
  status: "PENDING" | "ACCEPTED";
  invitedAt: string;
  acceptedAt: string | null;
};

export type ListInvite = {
  listId: number;
  listName: string;
  color: string | null;
  sale: boolean;
  role: ListMemberRole;
  roleLabel: string;
  owner: { name: string; image: string | null };
  invitedAt: string;
};

const normEmail = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Quién tiene acceso a la carpeta (solo lo ve quien puede compartir: el dueño). */
export async function listMembers(listId: number): Promise<ListMemberView[]> {
  const rows = await prisma.userListMember.findMany({
    where: { listId },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    select: {
      role: true,
      status: true,
      createdAt: true,
      acceptedAt: true,
      user: { select: { id: true, name: true, email: true, image: true } },
    },
  });
  return rows
    .filter((row) => isListMemberRole(row.role))
    .map((row) => ({
      userId: row.user.id,
      name: row.user.name,
      email: row.user.email,
      image: row.user.image,
      role: row.role as ListMemberRole,
      roleLabel: ROLE_LABEL[row.role as ListMemberRole],
      status: row.status === "ACCEPTED" ? "ACCEPTED" : "PENDING",
      invitedAt: row.createdAt.toISOString(),
      acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
    }));
}

/** Buscar a alguien por su correo EXACTO (sin sugerencias: nadie ve la lista de usuarios). */
export async function lookupUserByEmail(email: unknown) {
  const value = normEmail(email);
  if (!EMAIL_RE.test(value)) throw new ListAccessError("Escribe su correo completo", 400);
  const user = await prisma.user.findFirst({
    where: { email: { equals: value, mode: "insensitive" } },
    select: { id: true, name: true, image: true },
  });
  if (!user) throw new ListAccessError("No hay una cuenta de Ohara con ese correo. Pídele que entre una vez a oharatcg.com.", 404);
  return user;
}

/** Invitar (o cambiar el permiso de una invitación existente). */
export async function inviteToList(listId: number, ownerId: number, email: unknown, role: unknown) {
  if (!isListMemberRole(role)) throw new ListAccessError("Elige un permiso", 400);
  const list = await prisma.userList.findUnique({
    where: { id: listId },
    select: { userId: true, isCollection: true, purpose: true, claimsEnabled: true, _count: { select: { members: true } } },
  });
  if (!list) throw new ListAccessError("Lista no encontrada", 404);
  if (list.isCollection) throw new ListAccessError("Tu colección no se comparte", 400);
  if (role === "SALES" && !isSaleFolder(list)) throw new ListAccessError("«Ventas» es solo para carpetas de venta", 400);
  const user = await lookupUserByEmail(email);
  if (user.id === list.userId) throw new ListAccessError("Es el dueño de la carpeta", 400);
  const existing = await prisma.userListMember.findUnique({ where: { listId_userId: { listId, userId: user.id } } });
  if (!existing && list._count.members >= MAX_MEMBERS) {
    throw new ListAccessError(`Máximo ${MAX_MEMBERS} personas por carpeta`, 400);
  }
  if (existing) {
    await prisma.userListMember.update({ where: { id: existing.id }, data: { role } });
  } else {
    await prisma.userListMember.create({ data: { listId, userId: user.id, role, status: "PENDING", invitedById: ownerId } });
  }
  return { userId: user.id, name: user.name, already: Boolean(existing) };
}

export async function setMemberRole(listId: number, userId: number, role: unknown) {
  if (!isListMemberRole(role)) throw new ListAccessError("Elige un permiso", 400);
  const list = await prisma.userList.findUnique({ where: { id: listId }, select: { purpose: true, claimsEnabled: true } });
  if (role === "SALES" && list && !isSaleFolder(list)) throw new ListAccessError("«Ventas» es solo para carpetas de venta", 400);
  const { count } = await prisma.userListMember.updateMany({ where: { listId, userId }, data: { role } });
  if (!count) throw new ListAccessError("Esa persona ya no tiene acceso", 404);
}

/** Quitar acceso (dueño), rechazar la invitación o salir (la persona misma). */
export async function removeMember(listId: number, userId: number) {
  await prisma.userListMember.deleteMany({ where: { listId, userId } });
}

export async function acceptInvite(listId: number, userId: number) {
  const { count } = await prisma.userListMember.updateMany({
    where: { listId, userId, status: "PENDING" },
    data: { status: "ACCEPTED", acceptedAt: new Date() },
  });
  if (!count) throw new ListAccessError("Esa invitación ya no existe", 404);
}

/** Invitaciones sin contestar de `userId`. */
export async function pendingInvitesFor(userId: number): Promise<ListInvite[]> {
  const rows = await prisma.userListMember.findMany({
    where: { userId, status: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: {
      role: true,
      createdAt: true,
      list: {
        select: {
          id: true,
          name: true,
          color: true,
          purpose: true,
          claimsEnabled: true,
          user: { select: { name: true, image: true } },
        },
      },
    },
  });
  return rows
    .filter((row) => isListMemberRole(row.role))
    .map((row) => ({
      listId: row.list.id,
      listName: row.list.name,
      color: row.list.color,
      sale: isSaleFolder(row.list),
      role: row.role as ListMemberRole,
      roleLabel: ROLE_LABEL[row.role as ListMemberRole],
      owner: { name: row.list.user.name, image: row.list.user.image },
      invitedAt: row.createdAt.toISOString(),
    }));
}
