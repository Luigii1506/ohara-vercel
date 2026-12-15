import * as XLSX from "xlsx";
import type { JtGuidePayload } from "./address";

/**
 * Excel de «Pedido múltiple» de J&T (vip.jtjms-mx.com/batchOrder): la «Plantilla 1
 * (sin remitente)» que da J&T. El remitente es la dirección por defecto de la
 * cuenta. Mismo nombre de hoja, mismas 22 columnas en el mismo orden y .xls
 * (BIFF8), como la plantilla. J&T lo lee y enseña la tabla; la guía la crea el
 * dueño con «Realizar pedido».
 */

export const JT_BATCH_SHEET = "Importar plantilla";

export const JT_BATCH_HEADERS = [
  "Número de orden",
  "*Nombre del destinatario",
  "*Teléfono receptor",
  "Correo electrónico",
  "*Código postal",
  "Colonia",
  "*Dirección 1",
  "Dirección 2",
  "Empresa",
  "*Tipo expreso",
  "*Método de liquidación",
  "*Tipo de artículo",
  "*Peso neto",
  "*Peso del paquete",
  "Largo",
  "Ancho",
  "Alto",
  "Nombre del árticulo",
  "*Número de items",
  "*¿Está asegurada?",
  "Valor de la mercancía",
  "Observación",
] as const;

const num = (value: string) => {
  const n = Number(value);
  return value !== "" && Number.isFinite(n) ? n : "";
};

/** Una fila por guía, con los mismos valores que llena la extensión en «Pedido individual». */
export function jtBatchRow(payload: JtGuidePayload): (string | number)[] {
  const r = payload.receiver;
  const g = payload.goods;
  return [
    g.customerOrderId,
    r.receiverName,
    r.receiverMobilePhone,
    r.receiverEmail,
    r.receiverPostalCode,
    r.receiverAreaName,
    r.receiverDetailedAddress,
    r.receiverAlternateAddress,
    "",
    g.expressType,
    g.payment,
    g.goods,
    num(g.netWeight),
    num(g.packageTotalWeight),
    num(g.packageLength),
    num(g.packageWide),
    num(g.packageHigh),
    g.goodsName,
    num(g.packageNumber),
    g.insured,
    "",
    g.remarks,
  ];
}

/** El archivo .xls listo para «Importar Excel». */
export function jtBatchWorkbook(payloads: JtGuidePayload[]): Buffer {
  const rows = [Array.from(JT_BATCH_HEADERS) as (string | number)[], ...payloads.map(jtBatchRow)];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  // Teléfono y C.P. como texto (Excel le quitaría el 0 inicial a un C.P. como 01000).
  for (let i = 1; i < rows.length; i += 1) {
    for (const col of [2, 4]) {
      const ref = XLSX.utils.encode_cell({ r: i, c: col });
      if (sheet[ref]) sheet[ref] = { t: "s", v: String(sheet[ref].v) };
    }
  }
  sheet["!cols"] = JT_BATCH_HEADERS.map((h) => ({ wch: Math.max(10, h.length + 2) }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, JT_BATCH_SHEET);
  return XLSX.write(book, { type: "buffer", bookType: "biff8" }) as Buffer;
}
