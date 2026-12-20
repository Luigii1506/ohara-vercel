export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requireAuth,
  handleAuthError,
} from "@/lib/auth-helpers";
import { getListAccess, listCan } from "@/lib/lists/access";
import { supportsMissingStateForListPurpose } from "@/lib/lists/purpose";

const parseCustomPrice = (value: any) => {
  if (value === null || value === undefined || value === "") return null;
  const numberValue = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
};

// PUT /api/lists/[id]/cards/[cardId] - Actualizar carta en lista
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string; cardId: string } }
) {
  try {
    const user = await requireAuth();

    const listId = parseInt(params.id);
    const cardId = parseInt(params.cardId);

    if (isNaN(listId) || isNaN(cardId)) {
      return NextResponse.json({ error: "IDs inválidos" }, { status: 400 });
    }

    // Verificar que el usuario es propietario de la lista
    // Ver = existe para él; qué puede cambiar se decide abajo con lo que manda.
    const access = await getListAccess(listId, user.id);
    const isOwner = Boolean(access.list && access.can.view);
    if (!isOwner) {
      return NextResponse.json(
        {
          error: "Lista no encontrada o sin permisos",
        },
        { status: 404 }
      );
    }

    const body = await request.json();
    const {
      quantity,
      notes,
      condition,
      position,
      customPrice,
      customCurrency,
      isMissing,
      isSold,
      soldPrice,
      listCardId,
    } = body;

    // Cartas, precios y faltantes = Editor. Marcar vendida / no vendida también lo puede quien maneja ventas.
    const SOLD_KEYS = ["isSold", "soldPrice", "listCardId"];
    const soldOnly = Object.keys(body ?? {}).every((key) => SOLD_KEYS.includes(key));
    if (!access.can.editCards && !(soldOnly && access.can.manageSales)) {
      return NextResponse.json({ error: "Tu permiso en esta carpeta no deja cambiar cartas" }, { status: 403 });
    }

    // Buscar la carta en la lista
    const listCard = listCardId
      ? await prisma.userListCard.findFirst({
          where: {
            id: Number(listCardId),
            listId,
          },
        })
      : await prisma.userListCard.findFirst({
          where: {
            listId,
            cardId,
          },
        });

    if (!listCard) {
      return NextResponse.json(
        { error: "Carta no encontrada en la lista" },
        { status: 404 }
      );
    }

    // Obtener información de la lista para validaciones de posición
    const list = await prisma.userList.findUnique({
      where: { id: listId },
    });

    if (!list) {
      return NextResponse.json(
        { error: "Lista no encontrada" },
        { status: 404 }
      );
    }

    // Alguien la está pagando ahorita (carrito): marcarla vendida o faltante a
    // mano la vendería dos veces cuando llegue su pago.
    if ((isSold === true && !listCard.isSold) || (isMissing === true && !listCard.isMissing)) {
      const paying = await prisma.userListClaim.findFirst({
        where: { listCardId: listCard.id, status: "ACTIVE", kind: "cart" },
        select: { name: true },
      });
      if (paying) {
        return NextResponse.json(
          { error: `${paying.name} la está pagando ahorita: espera a que termine o se libere` },
          { status: 409 }
        );
      }
    }

    // Preparar datos de actualización
    const updateData: any = {};

    if (quantity !== undefined) {
      if (quantity < 1) {
        return NextResponse.json(
          { error: "La cantidad debe ser mayor a 0" },
          { status: 400 }
        );
      }
      updateData.quantity = quantity;
    }

    if (notes !== undefined) {
      updateData.notes = notes || null;
    }

    if (condition !== undefined) {
      updateData.condition = condition || "Near Mint";
    }

    if (customPrice !== undefined) {
      updateData.customPrice = parseCustomPrice(customPrice);
    }

    if (customCurrency !== undefined) {
      updateData.customCurrency = customCurrency || null;
    }

    if (isMissing !== undefined) {
      if (typeof isMissing !== "boolean") {
        return NextResponse.json(
          { error: "isMissing debe ser verdadero o falso" },
          { status: 400 }
        );
      }
      if (!supportsMissingStateForListPurpose(list.purpose) && isMissing) {
        return NextResponse.json(
          { error: "Solo las carpetas generales pueden marcar faltantes" },
          { status: 400 }
        );
      }
      updateData.isMissing = isMissing;
      if (isMissing) {
        updateData.isSold = false;
        updateData.soldAt = null;
        updateData.soldPrice = null;
      }
    }

    if (isSold !== undefined) {
      if (typeof isSold !== "boolean") {
        return NextResponse.json(
          { error: "isSold debe ser verdadero o falso" },
          { status: 400 }
        );
      }
      if ((updateData.isMissing ?? listCard.isMissing) && isSold) {
        return NextResponse.json(
          { error: "No puedes vender una carta marcada como faltante" },
          { status: 400 }
        );
      }
      updateData.isSold = isSold;
      updateData.soldAt = isSold ? new Date() : null;
      updateData.soldPrice = isSold
        ? soldPrice !== undefined
          ? parseCustomPrice(soldPrice)
          : listCard.soldPrice
        : null;
    } else if (soldPrice !== undefined) {
      // Actualizar solo el precio de venta de una carta ya marcada como vendida
      updateData.soldPrice = parseCustomPrice(soldPrice);
    }

    // Manejar cambio de posición para listas ordenadas
    if (list.isOrdered && position) {
      const { page, row, column } = position;

      // Validar nueva posición
      if (
        page < 1 ||
        row < 1 ||
        row > list.maxRows! ||
        column < 1 ||
        column > list.maxColumns!
      ) {
        return NextResponse.json(
          { error: "Posición inválida" },
          { status: 400 }
        );
      }

      // Verificar que la nueva posición no esté ocupada (excepto por la misma carta)
      const occupiedPosition = await prisma.userListCard.findFirst({
        where: {
          listId,
          page,
          row,
          column,
          id: { not: listCard.id },
        },
      });

      if (occupiedPosition) {
        return NextResponse.json(
          {
            error: `Posición ocupada: página ${page}, fila ${row}, columna ${column}`,
          },
          { status: 400 }
        );
      }

      updateData.page = page;
      updateData.row = row;
      updateData.column = column;

      // Actualizar totalPages si es necesario
      if (page > list.totalPages) {
        await prisma.userList.update({
          where: { id: listId },
          data: { totalPages: page },
        });
      }
    }

    // Actualizar la carta
    const updatedCard = await prisma.userListCard.update({
      where: { id: listCard.id },
      data: updateData,
      include: {
        card: {
          include: {
            colors: true,
            types: true,
            sets: {
              include: { set: true },
            },
          },
        },
      },
    });

    return NextResponse.json({
      message: "Carta actualizada exitosamente",
      card: updatedCard,
    });
  } catch (error) {
    return handleAuthError(error);
  }
}

// DELETE /api/lists/[id]/cards/[cardId] - Eliminar carta de lista
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string; cardId: string } }
) {
  try {
    const user = await requireAuth();

    const listId = parseInt(params.id);
    const cardId = parseInt(params.cardId);

    if (isNaN(listId) || isNaN(cardId)) {
      return NextResponse.json({ error: "IDs inválidos" }, { status: 400 });
    }

    // Verificar que el usuario es propietario de la lista
    const isOwner = await listCan(listId, user.id, "editCards");
    if (!isOwner) {
      return NextResponse.json(
        {
          error: "Lista no encontrada o sin permisos",
        },
        { status: 404 }
      );
    }

    // Obtener parámetros de consulta para manejo de cantidad
    const { searchParams } = new URL(request.url);
    const decreaseBy = parseInt(searchParams.get("decreaseBy") || "0");
    const listCardIdParam = searchParams.get("listCardId");
    const listCardId = listCardIdParam ? Number(listCardIdParam) : null;

    // Preferimos identificar la fila exacta por su propio id (listCardId).
    // El id de catálogo (cardId) puede repetirse varias veces en la misma
    // carpeta (copias duplicadas de la misma carta), así que buscar solo por
    // {listId, cardId} puede borrar una fila distinta a la que el usuario
    // realmente quería eliminar. Se mantiene el fallback por cardId por
    // compatibilidad con llamadas antiguas.
    const listCard =
      listCardId != null
        ? await prisma.userListCard.findFirst({
            where: { id: listCardId, listId },
          })
        : await prisma.userListCard.findFirst({
            where: { listId, cardId },
          });

    if (!listCard) {
      return NextResponse.json(
        { error: "Carta no encontrada en la lista" },
        { status: 404 }
      );
    }

    if (decreaseBy > 0) {
      // Disminuir cantidad en lugar de eliminar completamente
      const newQuantity = listCard.quantity - decreaseBy;

      if (newQuantity <= 0) {
        // Si la nueva cantidad es 0 o menos, eliminar la carta
        await prisma.userListCard.delete({
          where: { id: listCard.id },
        });

        return NextResponse.json({
          message: "Carta eliminada de la lista",
          removed: true,
        });
      } else {
        // Actualizar la cantidad
        const updatedCard = await prisma.userListCard.update({
          where: { id: listCard.id },
          data: { quantity: newQuantity },
          include: {
            card: {
              include: {
                colors: true,
                types: true,
                sets: {
                  include: { set: true },
                },
              },
            },
          },
        });

        return NextResponse.json({
          message: "Cantidad actualizada exitosamente",
          card: updatedCard,
          removed: false,
        });
      }
    } else {
      // Eliminar completamente la carta de la lista
      await prisma.userListCard.delete({
        where: { id: listCard.id },
      });

      return NextResponse.json({
        message: "Carta eliminada de la lista",
        removed: true,
      });
    }
  } catch (error) {
    return handleAuthError(error);
  }
}
