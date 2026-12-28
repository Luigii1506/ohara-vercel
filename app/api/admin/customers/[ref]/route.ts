import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import prisma from "@/lib/prisma";
import {
  CustomerError,
  mergeCustomers,
  renameCustomer,
  resolveCustomerRef,
  setCustomerNotes,
  splitIdentity,
} from "@/lib/customers";
import { customerProfile, customerTwins, updateCustomerMuse } from "@/lib/customers/profile";
import { setCustomerBirthday } from "@/lib/customers/birthdays";
import { addVip, OrderQueueError, removeVip } from "@/lib/live-stream/orderQueue";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";

/**
 * Ficha de un cliente. `ref` = id del cliente o una identidad ("ps:…", "u:…", "g:…";
 * se crea el cliente si no existía). Solo ADMIN (middleware de /api/admin).
 *
 *   GET                                         la ficha (con `id` vigente: tras unir, el de destino)
 *   GET ?twins=1                                fichas que pueden ser la misma persona y por qué
 *   POST { op: "notes", notes }                 notas privadas
 *   POST { op: "rename", name }
 *   POST { op: "birthday", birthday }           cumpleaños { month, day } o null (borrar); manda sobre el chat
 *   POST { op: "merge", into }                  «Es la misma persona» (este pasa a `into`)
 *   POST { op: "split", key }                   separar una cuenta
 *   POST { op: "vip", on, until? }              VIP en su cuenta de Palmstreet
 *   POST { op: "muse", ownerNotes?, optOut?, resetProfile? }   lo que Muse sabe (antes Muse → Comunidad)
 */

export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function idOf(ref: string, label?: string | null) {
  return resolveCustomerRef(ref, label);
}

export async function GET(request: NextRequest, { params }: { params: { ref: string } }) {
  const id = await idOf(params.ref, request.nextUrl.searchParams.get("name"));
  if (!id) return bad("Cliente no encontrado", 404);
  if (request.nextUrl.searchParams.has("twins")) return NextResponse.json({ twins: await customerTwins(id) });
  const profile = await customerProfile(id);
  if (!profile) return bad("Cliente no encontrado", 404);
  return NextResponse.json({ profile });
}

export async function POST(request: NextRequest, { params }: { params: { ref: string } }) {
  const id = await idOf(params.ref);
  if (!id) return bad("Cliente no encontrado", 404);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    switch (body.op) {
      case "notes":
        await setCustomerNotes(id, body.notes);
        return NextResponse.json({ ok: true, id });
      case "birthday": {
        // { birthday: { month, day } } o { birthday: null } (borrar). Lo del dueño manda sobre el chat.
        const b = body.birthday as { month?: unknown; day?: unknown } | null | undefined;
        try {
          await setCustomerBirthday(id, b ?? null);
        } catch (error) {
          return bad(error instanceof Error ? error.message : "Fecha inválida");
        }
        return NextResponse.json({ ok: true, id });
      }
      case "rename":
        await renameCustomer(id, body.name);
        return NextResponse.json({ ok: true, id });
      case "merge": {
        const into = await idOf(String(body.into ?? ""));
        if (!into) return bad("Cliente destino no encontrado", 404);
        return NextResponse.json({ ok: true, id: await mergeCustomers(id, into) });
      }
      case "split":
        return NextResponse.json({ ok: true, id, newId: await splitIdentity(String(body.key ?? "")) });
      case "vip": {
        const psIdentities = await prisma.customerIdentity.findMany({
          where: { customerId: id, key: { startsWith: "ps:" } },
          select: { key: true, label: true },
          orderBy: { createdAt: "asc" },
        });
        if (!psIdentities.length) return bad("No tiene cuenta de Palmstreet");
        const primary = psIdentities.find((i) => !i.key.startsWith("ps:name:")) ?? psIdentities[0];
        if (body.on === false) {
          // Quita el VIP de todas sus cuentas de Palmstreet en paralelo.
          const counts = await Promise.all(
            psIdentities.map((identity) => {
              const viewerKey = identity.key.slice(3);
              const userId = viewerKey.startsWith("name:") ? null : viewerKey;
              return removeVip({ userId, username: identity.label })
                .then((r) => r.removed)
                .catch(() => 0);
            })
          );
          const removed = counts.reduce((sum, n) => sum + n, 0);
          if (!removed) return bad("No estaba en la lista de VIPs", 404);
        } else {
          const session = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
          const viewerKey = primary.key.slice(3);
          await addVip({
            username: primary.label,
            userId: viewerKey.startsWith("name:") ? null : viewerKey,
            until: body.until,
            by: `Clientes${session?.name ? ` (${session.name})` : ""}`,
          });
        }
        await pushOverlayState().catch(() => {});
        return NextResponse.json({ ok: true, id });
      }
      case "muse":
        await updateCustomerMuse(id, body);
        return NextResponse.json({ ok: true, id });
      default:
        return bad("op: notes | rename | merge | split | vip | muse");
    }
  } catch (error) {
    if (error instanceof CustomerError) return bad(error.message);
    if (error instanceof OrderQueueError) return bad(error.message, error.status);
    throw error;
  }
}
