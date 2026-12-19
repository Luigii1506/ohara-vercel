export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, handleAuthError } from "@/lib/auth-helpers";
import type {
  TCGSaleRecord,
  CardSalesReportItem,
  CollectionReportData,
  ReportConditionFilter,
} from "@/types";

import {
  blendValues,
  calculateTop3Average,
  fetchGoldSellerLowPrice,
  fetchLatestSales,
  filterSales,
} from "@/lib/tcgplayer/salesBlend";

const PERCENTILES = Array.from({ length: 15 }, (_, i) => 120 - i * 5); // 120..50

// ============================================================================
// API Route Handler
// ============================================================================

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // 1. Verify admin authentication
    const user = await requireAuth();
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // 2. Parse and validate list ID
    const listId = parseInt(params.id);
    if (isNaN(listId) || listId <= 0) {
      return NextResponse.json(
        { error: "ID de lista inválido" },
        { status: 400 }
      );
    }

    // 3. Get query parameters
    const { searchParams } = new URL(request.url);
    const language = searchParams.get("language") || "English";
    const salesToAverage = Math.min(
      10,
      Math.max(1, parseInt(searchParams.get("salesToAverage") || "3"))
    );
    const conditionParam = searchParams.get("condition");
    const condition: ReportConditionFilter =
      conditionParam === "Near Mint" || conditionParam === "Lightly Played"
        ? conditionParam
        : "Combined";

    // 4. Fetch the list with all cards
    const list = await prisma.userList.findUnique({
      where: { id: listId },
      include: {
        cards: {
          include: {
            card: {
              include: {
                colors: true,
                types: true,
              },
            },
          },
        },
      },
    });

    if (!list) {
      return NextResponse.json(
        { error: "Lista no encontrada" },
        { status: 404 }
      );
    }

    // 5. Group cards by cardId - if same card appears multiple times, sum quantities
    // Also track unique productIds for API calls
    const uniqueCards = new Map<
      number,
      {
        cardId: number;
        code: string;
        name: string;
        src: string;
        quantity: number;
        productId: string | null;
        customPrice: number | null;
        marketPrice: number | null;
        lowPrice: number | null;
        midPrice: number | null;
      }
    >();

    const productIdsToFetch = new Set<string>();

    for (const listCard of list.cards) {
      const card = listCard.card;
      if (!card) continue;

      const existingCard = uniqueCards.get(card.id);
      const listCardQty = listCard.quantity || 1;

      if (existingCard) {
        // Same card already exists, sum the quantities
        existingCard.quantity += listCardQty;
        // Keep customPrice from first occurrence if exists
        if (listCard.customPrice && !existingCard.customPrice) {
          existingCard.customPrice = Number(listCard.customPrice);
        }
      } else {
        // New card, add it to the map
        uniqueCards.set(card.id, {
          cardId: card.id,
          code: card.code,
          name: card.name,
          src: card.src,
          quantity: listCardQty,
          productId: card.tcgplayerProductId || null,
          customPrice: listCard.customPrice
            ? Number(listCard.customPrice)
            : null,
          marketPrice: card.marketPrice ? Number(card.marketPrice) : null,
          lowPrice: card.lowPrice ? Number(card.lowPrice) : null,
          midPrice: card.midPrice ? Number(card.midPrice) : null,
        });
      }

      if (card.tcgplayerProductId) {
        productIdsToFetch.add(card.tcgplayerProductId);
      }
    }

    // 6. Fetch sales data + gold-seller low listing for each unique productId
    const salesCache = new Map<
      string,
      { sales: TCGSaleRecord[]; average: number | null; fetchFailed: boolean }
    >();
    const goldLowCache = new Map<string, number | null>();

    for (const productId of Array.from(productIdsToFetch)) {
      // Fetch sales from TCGPlayer
      const salesResponse = await fetchLatestSales(parseInt(productId));
      // salesResponse null tras los reintentos = TCGPlayer nunca respondió
      // (rate limiting bajo la ráfaga de un reporte grande) — distinto de
      // "sí respondió y de verdad no hay ventas que califiquen".
      const fetchFailed = salesResponse === null;

      let filteredSales: TCGSaleRecord[] = [];
      let top3Average: number | null = null;

      if (salesResponse && salesResponse.data) {
        const filtered = filterSales(salesResponse.data, language, condition);
        filteredSales = filtered.slice(0, salesToAverage).map((sale) => ({
          condition: sale.condition,
          variant: sale.variant,
          language: sale.language,
          purchasePrice: sale.purchasePrice,
          orderDate: sale.orderDate,
          title: sale.title,
        }));
        top3Average = calculateTop3Average(filtered);
      }

      // Cache the results
      salesCache.set(productId, { sales: filteredSales, average: top3Average, fetchFailed });

      // "Low Listed" real: precio más bajo de un vendedor Gold Star (feedback
      // TCGplayer >= 99.5%) en la condición elegida — no el low agregado de
      // Card.lowPrice, que mezcla cualquier vendedor sin importar reputación.
      const goldLow = await fetchGoldSellerLowPrice(parseInt(productId), condition);
      goldLowCache.set(productId, goldLow);

      // Small delay to be nice to the API (100ms)
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    // 7. Build report items for each unique list card
    const reportCards: CardSalesReportItem[] = [];
    let successfulLookups = 0;
    let failedLookups = 0;
    let totalBlended = 0;
    let totalMidPrice = 0;
    let totalMarketPrice = 0;
    let totalQuantity = 0;

    for (const [, cardData] of Array.from(uniqueCards)) {
      const { productId, code, name, src, quantity, customPrice, marketPrice, lowPrice, midPrice } = cardData;

      let filteredSales: TCGSaleRecord[] = [];
      let top3Average: number | null = null;
      let salesFetchFailed = false;

      if (productId) {
        const cached = salesCache.get(productId);
        if (cached) {
          filteredSales = cached.sales;
          top3Average = cached.average;
          salesFetchFailed = cached.fetchFailed;
        }
      }

      if (top3Average !== null) {
        successfulLookups++;
      } else {
        failedLookups++;
      }

      // "Low Listed" preferido: el más barato de un vendedor Gold Star en la
      // condición elegida. Si TCGplayer no devolvió ninguno (ej. producto sin
      // listados activos de un Gold Seller en esa condición específica), NO
      // se cae al agregado de Card.lowPrice cuando hay una condición
      // específica seleccionada — ese agregado mezcla todas las condiciones,
      // y meterlo al blend contaminaría un reporte que se pidió "solo Near
      // Mint" o "solo Lightly Played" con un número que no es de esa
      // condición. El fallback al agregado solo tiene sentido en "Combined",
      // donde "cualquier condición" es exactamente lo que se pidió.
      const goldSellerLow = productId ? (goldLowCache.get(productId) ?? null) : null;
      const effectiveLowPrice =
        goldSellerLow ?? (condition === "Combined" ? lowPrice : null);
      const lowPriceIsGoldSeller = goldSellerLow !== null;

      // "Average last sales" + "Low listed" — si falta uno de los dos se usa
      // el otro solo, en vez de castigar el promedio contra null.
      const blendedValue = blendValues(top3Average, effectiveLowPrice);

      const subtotalBlended = (blendedValue ?? 0) * quantity;
      const subtotalMidPrice = (midPrice ?? 0) * quantity;
      const subtotalMarketPrice = (marketPrice ?? 0) * quantity;

      // Sin ventas reales (top3Average null), blendedValue termina siendo
      // solo el precio listado — no un promedio de ventas reales — así que
      // esta carta queda fuera de los totales/tablas de Breakdown en vez de
      // contaminar la fórmula con ese dato parcial. Sigue apareciendo en
      // Card Details (primero) para que se revise manualmente.
      const excludedFromReport = top3Average === null;

      if (!excludedFromReport) {
        totalBlended += subtotalBlended;
        totalMidPrice += subtotalMidPrice;
        totalMarketPrice += subtotalMarketPrice;
      }
      // Total Quantity es un conteo de inventario (cartas que sí tienes),
      // no un dato de precio — cuenta todas, tengan o no venta reciente.
      totalQuantity += quantity;

      reportCards.push({
        cardCode: code,
        cardName: name,
        cardSrc: src,
        productId: productId ? parseInt(productId) : null,
        quantity,
        lastSales: filteredSales,
        top3Average,
        lowPrice: effectiveLowPrice,
        lowPriceIsGoldSeller,
        midPrice,
        marketPrice,
        blendedValue,
        subtotalBlended,
        subtotalMidPrice,
        subtotalMarketPrice,
        customPrice,
        error: !productId
          ? "No TCGPlayer product ID"
          : salesFetchFailed
            ? "TCGPlayer no respondió (rate limit) — vuelve a generar el reporte"
            : undefined,
        excludedFromReport,
      });
    }

    // 8. Sort cards by code for consistent output
    reportCards.sort((a, b) => a.cardCode.localeCompare(b.cardCode));

    // 9. Tabla de referencia: los 3 totales a cada nivel de 120% a 50%.
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const percentiles = PERCENTILES.map((percent) => ({
      percent,
      blended: round2((totalBlended * percent) / 100),
      midPrice: round2((totalMidPrice * percent) / 100),
      marketPrice: round2((totalMarketPrice * percent) / 100),
    }));

    // 10. Build the response
    const reportData: CollectionReportData = {
      listName: list.name,
      listId: list.id,
      generatedAt: new Date().toISOString(),
      condition,
      totalCards: reportCards.length,
      totalQuantity,
      successfulLookups,
      failedLookups,
      cards: reportCards,
      totalBlended: round2(totalBlended),
      totalMidPrice: round2(totalMidPrice),
      totalMarketPrice: round2(totalMarketPrice),
      percentiles,
    };

    return NextResponse.json(reportData);
  } catch (error) {
    console.error("Error generating sales report:", error);
    return handleAuthError(error);
  }
}
