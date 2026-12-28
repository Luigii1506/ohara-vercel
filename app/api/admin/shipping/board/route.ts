import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-config";
import {
  acceptColonia,
  batchShipments,
  BoardError,
  confirmAddress,
  findMissingColonias,
  undoColonia,
  draftGuide,
  sendGuide,
  fillShipment,
  loadAddressDoctor,
  loadGuideDirectory,
  loadShippingBoard,
  prepareShipments,
  removeShipment,
  reopenShipment,
  chooseCustomerAddress,
  saveCustomerAddress,
  setShipmentTracking,
  shipWithoutGuide,
  updateShipment,
} from "@/lib/shipping/board";
import { getShippingSettings, saveShippingSettings } from "@/lib/shipping/shipments";
import { loadAddressBook } from "@/lib/shipping/addressBook";
import { loadCustomsLog } from "@/lib/shipping/customs";

/**
 * Pedidos → Envíos (lib/shipping/board.ts). Solo ADMIN (middleware de /api/admin).
 *
 *  GET                               el tablero: por preparar, preparadas, en J&T, enviadas y paquetes
 *  GET ?view=packages                solo Mis paquetes
 *  GET ?view=addresses               la libreta de Direcciones (lib/shipping/addressBook)
 *  GET ?view=customs                Pedidos → Aduanas: las guías ya impresas con lo declarado (lib/shipping/customs)
 *  GET ?view=directory               Studio → Generar guía: todos los clientes con su destino
 *  GET ?view=address&customerId=N    «Corregir»: qué falta y por qué, Palmstreet vs guardada, qué manda Palmstreet
 *  POST op=draft    { customerId, presetKey? }           → { shipment } lo que enseña «Generar guía», SIN guardar nada
 *  POST op=send     { customerId, parcel, keys, seen, address? } → { id, payload } la crea y la llena en J&T
 *  POST op=prepare  { customerIds, presetKey?, keys? }   → Preparadas
 *  POST op=update   { id, presetKey?, parcel?, keys?, address? }
 *  POST op=remove   { id }                               → vuelve a Por preparar
 *  POST op=fill     { id }                               → { payload } para la extensión (Pedido individual)
 *  POST op=batch    { ids }                              → { file (base64 .xls), filename, count, skipped }
 *  POST op=tracking { id, tracking }                     número de guía a mano
 *  POST op=reopen   { id }                               → Preparadas (desde En J&T o deshace la guía)
 *  POST op=ship_without_guide { keys }                   ya se mandaron por fuera
 *  POST op=packages { presets?, products? }             Mis paquetes / Mis productos (contenido)
 *  POST op=save_address { customerId, address }          el dueño corrige/completa su dirección (sin hacer guía)
 *  POST op=use_address { customerId, use, address? }      cuál dirección usan sus guías: palmstreet | saved | owner
 *  POST op=confirm_address { customerId }               «Sí, es esta»: la de la guía es la buena (deja de preguntar)
 *  POST op=find_colonias  { customerIds }              busca la colonia que falta (máx. 4; pone solo las de certeza alta)
 *  POST op=accept_colonia { customerId, colonia }      acepta la propuesta · op=undo_colonia { customerId } la quita
 */
export const dynamic = "force-dynamic";
/** Buscar colonias en Google Maps tarda. */
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("view") === "packages") {
    const { presets, products } = await getShippingSettings();
    return NextResponse.json({ presets, products }, { headers: { "Cache-Control": "no-store" } });
  }
  if (request.nextUrl.searchParams.get("view") === "addresses") {
    return NextResponse.json({ rows: await loadAddressBook() }, { headers: { "Cache-Control": "no-store" } });
  }
  if (request.nextUrl.searchParams.get("view") === "customs") {
    return NextResponse.json(await loadCustomsLog(), { headers: { "Cache-Control": "no-store" } });
  }
  if (request.nextUrl.searchParams.get("view") === "directory") {
    return NextResponse.json(await loadGuideDirectory(), { headers: { "Cache-Control": "no-store" } });
  }
  if (request.nextUrl.searchParams.get("view") === "address") {
    try {
      return NextResponse.json(await loadAddressDoctor(request.nextUrl.searchParams.get("customerId")), { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      if (error instanceof BoardError) return NextResponse.json({ error: error.message }, { status: 404 });
      throw error;
    }
  }
  return NextResponse.json(await loadShippingBoard(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    switch (body.op) {
      case "prepare": {
        const session = await getServerSession(authOptions);
        return NextResponse.json(
          await prepareShipments({
            customerIds: body.customerIds,
            presetKey: body.presetKey,
            keys: body.keys,
            createdBy: session?.user?.email ?? null,
          })
        );
      }
      case "draft":
        return NextResponse.json({ shipment: await draftGuide({ customerId: body.customerId, presetKey: body.presetKey }) });
      case "send": {
        const session = await getServerSession(authOptions);
        return NextResponse.json(
          await sendGuide({
            customerId: body.customerId,
            parcel: body.parcel,
            keys: body.keys,
            address: body.address,
            seen: body.seen,
            createdBy: session?.user?.email ?? null,
          })
        );
      }
      case "update": {
        const result = await updateShipment({
          id: body.id,
          presetKey: body.presetKey,
          parcel: body.parcel,
          keys: body.keys,
          address: body.address,
        });
        return NextResponse.json(result, { status: result.ok ? 200 : 422 });
      }
      case "save_address": {
        const result = await saveCustomerAddress({ customerId: body.customerId, address: body.address });
        return NextResponse.json(result, { status: result.ok ? 200 : 422 });
      }
      case "use_address": {
        const result = await chooseCustomerAddress({ customerId: body.customerId, use: body.use, address: body.address });
        return NextResponse.json(result, { status: result.ok ? 200 : 422 });
      }
      case "find_colonias":
        return NextResponse.json({ ok: true, ...(await findMissingColonias(body.customerIds)) });
      case "confirm_address":
        return NextResponse.json(await confirmAddress({ customerId: body.customerId, seen: body.seen }));
      case "accept_colonia":
        return NextResponse.json(await acceptColonia({ customerId: body.customerId, colonia: body.colonia }));
      case "undo_colonia":
        return NextResponse.json(await undoColonia(body.customerId));
      case "remove":
        await removeShipment(body.id);
        return NextResponse.json({ ok: true });
      case "fill":
        return NextResponse.json({ ok: true, payload: await fillShipment(body.id, body.seen) });
      case "batch":
        return NextResponse.json({ ok: true, ...(await batchShipments(body.ids)) });
      case "tracking":
        await setShipmentTracking(body.id, body.tracking);
        return NextResponse.json({ ok: true });
      case "reopen":
        await reopenShipment(body.id);
        return NextResponse.json({ ok: true });
      case "ship_without_guide":
        return NextResponse.json({ ok: true, count: await shipWithoutGuide(body.keys) });
      case "packages": {
        // Solo cambia lo que viene: { presets } (Mis paquetes) y/o { products } (Mis productos del contenido).
        const saved = await saveShippingSettings({ presets: body.presets, products: body.products });
        return NextResponse.json({ ok: true, presets: saved.presets, products: saved.products });
      }
      default:
        return NextResponse.json({ error: "op: prepare | draft | send | update | save_address | use_address | confirm_address | find_colonias | accept_colonia | undo_colonia | remove | fill | batch | tracking | reopen | ship_without_guide | packages" }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof BoardError) return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("[shipping-board]", error);
    return NextResponse.json({ error: "No se pudo completar" }, { status: 500 });
  }
}
