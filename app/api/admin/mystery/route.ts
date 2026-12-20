import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-config";
import {
  MysteryError,
  addMysteryCards,
  addMysteryCardsFromList,
  addMysteryProduct,
  clearMysteryTests,
  createMysteryTestPurchases,
  listMysteryTests,
  compactRevealQueue,
  deleteMysteryPool,
  dismissMysteryOrder,
  getMysteryDashboard,
  getMysteryPool,
  listFolderCardsForMystery,
  listFoldersForMystery,
  packMysteryDraw,
  packMysteryDraws,
  releaseMysteryLeftovers,
  removeMysteryCards,
  returnMysteryDraw,
  saveMysteryPool,
  searchCardsForMystery,
  setMysteryCardValue,
  setMysteryPoolStatus,
  setMysteryIdle,
  setMysteryVideo,
  setMysteryVideosEnabled,
  setMysteryLayout,
  verifyMysteryCards,
} from "@/lib/live-stream/mystery";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";
import { isLiveSandbox } from "@/lib/live-stream/sandbox";
import { getLiveOverlayPreviewToken, getLiveOverlayToken } from "@/lib/live-overlay/token";

/**
 * Mystery packs (/studio/mystery). Solo ADMIN (middleware de /api/admin).
 *
 *   GET                         → pools, ajustes y salud (compras sin sorteo, revelados sin ver, extensión/OBS)
 *   GET ?poolId=1               → pool con cartas y registro
 *   GET ?search=OP05-119&region=US → cartas de la base para cargar
 *   GET ?folder=282&q=OP01 → cartas de una carpeta (con su lugar) para cargar (sin q: toda la carpeta)
 *   GET ?folders=1          → carpetas del dueño (su inventario físico)
 *   POST { op: "save_pool", id?, name, productMatch, priceMxn, showBoard, showShowcase }
 *   POST { op: "status", poolId, status: ACTIVE|DRAFT|CLOSED }
 *   POST { op: "delete_pool", poolId }
 *   POST { op: "add_cards", poolId, cardId, quantity, valueMxn? }   (sin carpeta)
 *   POST { op: "add_product", poolId, name, code, imageUrl, valueMxn, quantity }   sobre sellado u otro premio (sin carta)
 *   POST { op: "add_from_list", poolId, listCardIds }   desde su lugar en la carpeta (la aparta ahí)
 *   POST { op: "verify", poolId, ids, verified }   revisión física (sin revisar no sale en sorteos)
 *   POST { op: "pack", drawId | drawIds, packed }   lista de empaque (drawIds = «Empacar todo»)
 *   POST { op: "remove_cards", poolId, ids, count }
 *   POST { op: "release_left", poolId }   pool pausado/cerrado: lo que no salió vuelve libre a la carpeta
 *   POST { op: "set_value", poolId, ids, valueMxn }
 *   POST { op: "return_draw", drawId }   (sin carta = marcar reembolsado)
 *   POST { op: "dismiss_order", orderId } compra sin sorteo ya resuelta a mano
 *   POST { op: "video", slot, url | null }   video de Ohara chan de un momento
 *   POST { op: "videos_enabled", enabled }
 *   POST { op: "layout", layout: { mode: "full"|"band", top, height, fit: "wide"|"window", focus, onlyOnSale } }
 *   GET ?tests=1               → fila de compras de prueba (pestaña Overlay)
 *   POST { op: "test_buy", poolId, buyers, packs, tier: random|normal|good|hit|empty, obs, card?: { code, name, alternateArt } }
 *        compras falsas: vista previa (y OBS con obs: true); no tocan pool, ventas ni Palmstreet
 *   POST { op: "test_clear" }  borra las pruebas
 */

export const dynamic = "force-dynamic";

const fail = (error: unknown) => {
  if (error instanceof MysteryError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("[mystery]", error);
  return NextResponse.json({ error: "No se pudo" }, { status: 500 });
};

const idOf = (value: unknown) => {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n) || n <= 0) throw new MysteryError("Falta el id");
  return n;
};
const idsOf = (value: unknown) =>
  Array.isArray(value) ? value.map((v) => Math.trunc(Number(v))).filter((n) => Number.isFinite(n) && n > 0).slice(0, 500) : [];
const valueOf = (value: unknown) => (value === null || value === "" || value === undefined ? null : Number(value));

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const search = params.get("search");
    if (search !== null) {
      const region = params.get("region");
      return NextResponse.json({ cards: await searchCardsForMystery(search, region && region !== "ALL" ? region : null) });
    }
    if (params.get("folders") !== null) {
      const session = await getServerSession(authOptions);
      const userId = Number(session?.user?.id);
      return NextResponse.json({ folders: await listFoldersForMystery(Number.isInteger(userId) && userId > 0 ? userId : null) });
    }
    const folder = params.get("folder");
    if (folder !== null) return NextResponse.json(await listFolderCardsForMystery(idOf(folder), params.get("q") ?? ""));
    if (params.get("tests") !== null) return NextResponse.json({ tests: await listMysteryTests() });
    const poolId = params.get("poolId");
    if (poolId) return NextResponse.json(await getMysteryPool(idOf(poolId)));
    const { pools, settings, health } = await getMysteryDashboard(getLiveOverlayToken());
    return NextResponse.json({ pools, settings, health, sandbox: isLiveSandbox() });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    let overlay = false;
    // La vista previa (iframe) tiene su propio canal: sin este aviso se entera hasta 15 s
    // tarde y el video de venta arranca a la mitad para alcanzar la hora.
    let preview = false;
    let result: unknown = null;
    switch (body.op) {
      case "save_pool": {
        const pool = await saveMysteryPool({
          id: body.id ? idOf(body.id) : undefined,
          name: body.name,
          productMatch: body.productMatch,
          priceMxn: body.priceMxn,
          showBoard: body.showBoard,
          showShowcase: body.showShowcase,
        });
        result = { poolId: pool.id };
        overlay = pool.status === "ACTIVE";
        break;
      }
      case "status": {
        const status = body.status;
        if (status !== "ACTIVE" && status !== "DRAFT" && status !== "CLOSED") throw new MysteryError("status: ACTIVE | DRAFT | CLOSED");
        await setMysteryPoolStatus(idOf(body.poolId), status);
        overlay = true;
        break;
      }
      case "delete_pool":
        await deleteMysteryPool(idOf(body.poolId));
        break;
      case "add_cards":
        await addMysteryCards(idOf(body.poolId), idOf(body.cardId), Number(body.quantity ?? 1), valueOf(body.valueMxn));
        overlay = true;
        break;
      case "add_product":
        // Premio que no es carta (sobre sellado…): { poolId, name, code, imageUrl, valueMxn, quantity }
        result = { added: await addMysteryProduct(idOf(body.poolId), body) };
        overlay = true;
        break;
      case "add_from_list":
        result = { added: await addMysteryCardsFromList(idOf(body.poolId), idsOf(body.listCardIds)) };
        overlay = true;
        break;
      case "verify":
        result = { changed: await verifyMysteryCards(idOf(body.poolId), idsOf(body.ids), body.verified !== false) };
        overlay = true;
        break;
      case "pack":
        if (Array.isArray(body.drawIds)) result = { changed: await packMysteryDraws(idsOf(body.drawIds), body.packed !== false) };
        else await packMysteryDraw(idOf(body.drawId), body.packed !== false);
        break;
      case "remove_cards":
        result = { removed: await removeMysteryCards(idOf(body.poolId), idsOf(body.ids), Number(body.count ?? 1)) };
        overlay = true;
        break;
      case "release_left":
        result = { removed: await releaseMysteryLeftovers(idOf(body.poolId)) };
        overlay = true;
        break;
      case "set_value":
        await setMysteryCardValue(idOf(body.poolId), idsOf(body.ids), valueOf(body.valueMxn));
        overlay = true;
        break;
      case "return_draw":
        await returnMysteryDraw(idOf(body.drawId));
        await compactRevealQueue(isLiveSandbox());
        overlay = true;
        break;
      case "dismiss_order":
        await dismissMysteryOrder(idOf(body.orderId));
        break;
      case "video":
        // url: link nuevo · null = quitar · sin url = solo ajustar tiempos (duración, cuándo se rompe el sobre).
        await setMysteryVideo(
          String(body.slot ?? ""),
          typeof body.url === "string" && body.url ? body.url : body.url === undefined ? undefined : null,
          { durationMs: body.durationMs, tearAtMs: body.tearAtMs }
        );
        overlay = true;
        break;
      case "idle_clip":
        // Reposos al azar: { url, durationMs } agrega (o ajusta la duración) · { url, remove: true } quita · { clear: true }.
        await setMysteryIdle({ url: body.url, durationMs: body.durationMs, remove: body.remove, clear: body.clear });
        overlay = true;
        break;
      case "videos_enabled":
        await setMysteryVideosEnabled(body.enabled === true);
        overlay = true;
        break;
      case "layout":
        // Dónde va Mystery en OBS (todo el lienzo o una franja de arriba).
        await setMysteryLayout(body.layout);
        overlay = true;
        break;
      case "test_buy": {
        const out = await createMysteryTestPurchases({
          poolId: idOf(body.poolId),
          buyers: body.buyers,
          packs: body.packs,
          tier: body.tier,
          obs: body.obs === true,
          card: body.card,
        });
        result = out;
        overlay = out.obs; // OBS solo si la prueba también va allá
        preview = true;
        break;
      }
      case "test_clear": {
        const out = await clearMysteryTests();
        result = out;
        overlay = out.obs;
        preview = true;
        break;
      }
      default:
        throw new MysteryError("op desconocida");
    }
    const main = getLiveOverlayToken();
    const previewToken = getLiveOverlayPreviewToken();
    await Promise.all([
      overlay ? pushOverlayState(main) : null,
      (preview || overlay) && previewToken && previewToken !== main ? pushOverlayState(previewToken) : null,
    ]);
    return NextResponse.json({ ok: true, ...(result as object | null) });
  } catch (error) {
    return fail(error);
  }
}
