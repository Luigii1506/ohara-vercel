export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from "next/server";
import { parsePricingSettings } from "@/lib/lists/pricingSettings";
import { listTotalUsd, ownerPricing } from "@/lib/lists/pricing";
import { prisma } from "@/lib/prisma";
import { isSaleFolder, ROLE_LABEL, sharedListRoles } from "@/lib/lists/access";
import { pendingInvitesFor } from "@/lib/lists/sharing";
import { ensureMissingMasterSets } from "@/lib/tienda/masterSets";
import { requireAuth, handleAuthError } from "@/lib/auth-helpers";
import {
  DEFAULT_LIST_PURPOSE,
  isListPurposeAllowedForRole,
  normalizeListPurpose,
} from "@/lib/lists/purpose";

// GET /api/lists - Obtener todas las listas del usuario
export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();

    // Las suyas + las que le compartieron (aceptadas, lib/lists/access.ts). Las Master Set solo para un ADMIN.
    const isAdmin = user.role === "ADMIN";
    // Set nuevo → su Master Set se crea solo (no tumba la página si falla).
    if (isAdmin) await ensureMissingMasterSets().catch((error) => console.error("[lists] master sets", error));
    const shared = await sharedListRoles(user.id);
    // ★ Mis favoritas (salen primero en su pestaña).
    const favorites = new Set(
      (await prisma.userListFavorite.findMany({ where: { userId: user.id }, select: { listId: true } })).map(
        (favorite) => favorite.listId,
      ),
    );
    const lists = await prisma.userList.findMany({
      where: {
        OR: [
          { userId: user.id },
          ...(shared.size ? [{ id: { in: Array.from(shared.keys()) } }] : []),
          ...(isAdmin ? [{ masterSetCode: { not: null } }] : []),
        ],
        ...(isAdmin ? {} : { masterSetCode: null }),
      },
      include: {
        user: { select: { name: true, image: true, role: true } },
        _count: {
          select: { cards: true },
        },
        cards: {
          select: {
            card: {
              select: {
                id: true,
                marketPrice: true,
                midPrice: true,
                priceCurrency: true,
              },
            },
            customPrice: true,
            customCurrency: true,
            blendPrice: true,
            quantity: true,
          },
        },
      },
      orderBy: [
        { isCollection: "desc" }, // Colección primero
        { createdAt: "asc" },
      ],
    });

    // Valor de cada carpeta = el mismo que enseña por dentro (su precio de venta, lib/lists/pricing.ts), en USD.
    const listsWithTotal = lists.map((rawList) => {
      // Carpeta de alguien que no es ADMIN: siempre Market Price, sin mínimo.
      const list = ownerPricing(rawList, rawList.user?.role === "ADMIN");
      const totalValue = listTotalUsd(list.cards, list);
      const currency = "USD";

      const mine = list.userId === user.id;
      const role = mine ? "OWNER" : shared.get(list.id) ?? "VIEW"; // Master Set de otro ADMIN = Lector
      return {
        ...list,
        purpose: normalizeListPurpose(list.purpose),
        isFavorite: favorites.has(list.id),
        totalValue,
        currency,
        cards: undefined, // No enviar las cartas completas al frontend
        user: undefined,
        // Pestaña de /lists: master = Master Set del sistema · sale = de venta · general = las demás.
        section: list.masterSetCode ? "master" : isSaleFolder(list) ? "sale" : "general",
        access: mine
          ? { role: "OWNER", roleLabel: ROLE_LABEL.OWNER, owner: null }
          : {
              role,
              roleLabel: ROLE_LABEL[role as keyof typeof ROLE_LABEL],
              owner: { name: list.user?.name ?? "Alguien", image: list.user?.image ?? null },
            },
      };
    });

    // Invitaciones sin contestar (se aceptan o rechazan arriba de /lists).
    const invites = await pendingInvitesFor(user.id);

    return NextResponse.json({ lists: listsWithTotal, invites });
  } catch (error) {
    return handleAuthError(error);
  }
}

// POST /api/lists - Crear nueva lista
export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();

    const body = await request.json();
    const {
      name,
      description,
      isOrdered = false,
      maxRows,
      maxColumns,
      color,
      isPublic = false,
      isCollection = false, // Agregar este campo por seguridad
      purpose = DEFAULT_LIST_PURPOSE,
      hideTcgLink = false,
    } = body;
    const normalizedPurpose = normalizeListPurpose(purpose);

    // Moneda, tipo de cambio y precio de venta (lib/lists/pricingSettings.ts).
    const pricing = await parsePricingSettings(body, user.role, false);
    if ("error" in pricing) {
      return NextResponse.json({ error: pricing.error }, { status: 400 });
    }

    // Validación adicional: nunca permitir crear listas de colección manualmente
    if (isCollection === true) {
      return NextResponse.json(
        { error: "No se pueden crear listas de colección manualmente" },
        { status: 400 }
      );
    }

    if (normalizedPurpose === "PERSONAL_COLLECTION") {
      return NextResponse.json(
        { error: "Ese propósito solo se puede usar para la colección principal" },
        { status: 400 }
      );
    }

    if (!isListPurposeAllowedForRole(user.role, normalizedPurpose)) {
      return NextResponse.json(
        { error: "No tienes permiso para crear ese tipo de carpeta" },
        { status: 403 }
      );
    }

    // Validaciones básicas
    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json(
        { error: "El nombre es requerido" },
        { status: 400 }
      );
    }

    if (name.toLowerCase() === "colección") {
      return NextResponse.json(
        {
          error: 'No se puede crear una lista con el nombre "Colección"',
        },
        { status: 400 }
      );
    }

    // Verificar que no exista una lista con el mismo nombre
    const existingList = await prisma.userList.findFirst({
      where: {
        userId: user.id,
        name: name.trim(),
      },
    });

    if (existingList) {
      return NextResponse.json(
        {
          error: "Ya existe una lista con ese nombre",
        },
        { status: 400 }
      );
    }

    // Validaciones para listas ordenadas
    if (isOrdered) {
      if (!maxRows || !maxColumns || maxRows < 1 || maxColumns < 1) {
        return NextResponse.json(
          {
            error:
              "Para listas ordenadas se requieren maxRows y maxColumns válidos",
          },
          { status: 400 }
        );
      }

      if (maxRows > 10 || maxColumns > 10) {
        return NextResponse.json(
          {
            error: "Máximo 10 filas y 10 columnas permitidas",
          },
          { status: 400 }
        );
      }
    }

    // Crear la lista con manejo de errores mejorado
    let newList;
    try {
      newList = await prisma.userList.create({
        data: {
          userId: user.id,
          name: name.trim(),
          description: description?.trim() || null,
          isOrdered,
          maxRows: isOrdered ? maxRows : null,
          maxColumns: isOrdered ? maxColumns : null,
          totalPages: 1,
          color: color || null,
          isPublic,
          hideTcgLink: hideTcgLink === true,
          ...pricing.data,
          isDeletable: true,
          isCollection: false, // Siempre false para listas normales
          purpose: normalizedPurpose,
        },
        include: {
          _count: {
            select: { cards: true },
          },
        },
      });
    } catch (createError: any) {
      console.error("Error al crear lista:", createError);

      // Si es un error de constraint único
      if (createError.code === "P2002") {
        const target = createError.meta?.target || [];

        // Error de ID duplicado - resetear secuencia
        if (target.includes("id")) {
          console.log("🔧 Reseteando secuencia de UserList...");

          // Resetear la secuencia de autoincremento
          await prisma.$executeRaw`
            SELECT setval(
              pg_get_serial_sequence('"UserList"', 'id'),
              COALESCE(MAX(id), 1),
              true
            )
            FROM "UserList";
          `;

          console.log("✅ Secuencia reseteada, reintentando...");

          // Reintentar la creación
          newList = await prisma.userList.create({
            data: {
              userId: user.id,
              name: name.trim(),
              description: description?.trim() || null,
              isOrdered,
              maxRows: isOrdered ? maxRows : null,
              maxColumns: isOrdered ? maxColumns : null,
              totalPages: 1,
              color: color || null,
              isPublic,
              hideTcgLink: hideTcgLink === true,
              ...pricing.data,
              isDeletable: true,
              isCollection: false,
              purpose: normalizedPurpose,
            },
            include: {
              _count: {
                select: { cards: true },
              },
            },
          });
        } else if (target.includes("userId_name") || target.includes("name")) {
          return NextResponse.json(
            { error: "Ya existe una lista con ese nombre" },
            { status: 400 }
          );
        }
      } else {
        // Para otros errores
        throw createError;
      }
    }

    return NextResponse.json(
      {
        message: "Lista creada exitosamente",
        list: newList,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleAuthError(error);
  }
}
