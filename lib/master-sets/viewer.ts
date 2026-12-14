import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-config";
import { prisma } from "@/lib/prisma";

/**
 * Cameos es público. Con sesión se calcula qué cartas tiene en su colección;
 * sin sesión, null (la página no muestra «Tengo / Me falta»).
 */
export async function getMasterSetViewerId(): Promise<number | null> {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) return null;
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  return user?.id ?? null;
}
