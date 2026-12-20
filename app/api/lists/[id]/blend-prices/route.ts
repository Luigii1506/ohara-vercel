export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { listCan } from "@/lib/lists/access";
import { requireAuth, handleAuthError } from "@/lib/auth-helpers";
import { blendForProduct } from "@/lib/tcgplayer/salesBlend";
import type { ReportConditionFilter } from "@/types";

/**
 * «Calcular Blend» de la carpeta (solo ADMIN dueño): el Avg + Low Blend del
 * reporte para cada carta, guardado en UserListCard.blendPrice (USD). No toca
 * Market ni Median. Va por tandas (TCGplayer se satura con ráfagas y Vercel
 * corta a los 60 s): el navegador llama con `offset` hasta `done`.
 *
 * POST { condition?: "Near Mint" | "Lightly Played" | "Combined", offset?: number }
 */
const BATCH = 12;
const CONCURRENCY = 3;

const parseCondition = (value: unknown): ReportConditionFilter =>
  value === "Lightly Played" || value === "Combined" ? value : "Near Mint";

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth();
    if (user.role !== "ADMIN") return NextResponse.json({ error: "Solo administradores" }, { status: 403 });
    const listId = Number(params.id);
    if (!Number.isInteger(listId) || listId <= 0) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
    const list = (await listCan(listId, user.id, "editSettings")) ? { id: listId } : null;
    if (!list) return NextResponse.json({ error: "Carpeta no encontrada" }, { status: 404 });

    const body = await request.json().catch(() => ({}));
    const condition = parseCondition(body?.condition);
    const offset = Math.max(0, Number(body?.offset) || 0);

    // Productos de TCGplayer de la carpeta, en orden fijo (para que el offset sirva entre llamadas).
    const rows = await prisma.userListCard.findMany({
      where: { listId, card: { tcgplayerProductId: { not: null } } },
      select: { card: { select: { tcgplayerProductId: true, lowPrice: true } } },
    });
    const lowByProduct = new Map<string, number | null>();
    for (const row of rows) {
      const pid = row.card.tcgplayerProductId!;
      if (!lowByProduct.has(pid)) lowByProduct.set(pid, row.card.lowPrice === null ? null : Number(row.card.lowPrice));
    }
    const products = Array.from(lowByProduct.keys()).sort((a, b) => Number(a) - Number(b));
    const batch = products.slice(offset, offset + BATCH);

    if (offset === 0) {
      await prisma.userList.update({ where: { id: listId }, data: { blendCondition: condition } });
    }

    let updated = 0;
    let noSales = 0;
    let failed = 0;
    for (let i = 0; i < batch.length; i += CONCURRENCY) {
      const chunk = batch.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        chunk.map(async (pid) => ({
          pid,
          result: await blendForProduct(Number(pid), condition, { fallbackLow: lowByProduct.get(pid) ?? null }),
        }))
      );
      for (const { pid, result } of results) {
        // TCGplayer no respondió: se queda el Blend anterior (se puede volver a calcular).
        if (result.fetchFailed) {
          failed += 1;
          continue;
        }
        const value = result.blended === null ? null : new Prisma.Decimal(Math.round(result.blended * 100) / 100);
        await prisma.userListCard.updateMany({
          where: { listId, card: { tcgplayerProductId: pid } },
          data: { blendPrice: value },
        });
        if (value === null) noSales += 1;
        else updated += 1;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    const next = offset + batch.length;
    const done = next >= products.length;
    if (done) await prisma.userList.update({ where: { id: listId }, data: { blendUpdatedAt: new Date() } });

    return NextResponse.json({ total: products.length, next, done, updated, noSales, failed, condition });
  } catch (error) {
    console.error("[blend-prices]", error);
    return handleAuthError(error);
  }
}
