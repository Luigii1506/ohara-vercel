import type { jsPDF as JsPdf } from "jspdf";
import {
  CARD_SIZES,
  computeSheetLayout,
  cutGuideSegments,
  formatMm,
  PAPERS,
  type ProxyPrintSettings,
} from "@/lib/print/proxyLayout";
import { localeOf, tx, type Lang } from "@/lib/i18n/lang";

/**
 * PDF de verdad, en milímetros exactos (jsPDF, se carga solo al generar). Antes se imprimía la página web y el
 * navegador podía achicarla; un PDF sale igual en cualquier impresora si se imprime a «Tamaño real».
 */

export type PdfSlotCard = {
  /** Llave de la imagen ya preparada (`printImageKey`). */
  imageKey: string;
  name: string;
  code: string;
};

async function newPdf(settings: ProxyPrintSettings): Promise<JsPdf> {
  const { jsPDF } = await import("jspdf");
  const paper = PAPERS[settings.paper];
  const pdf = new jsPDF({ unit: "mm", format: [paper.width, paper.height], orientation: "portrait", compress: true });
  // Que Acrobat y compañía abran el diálogo de imprimir SIN «ajustar a la página».
  try {
    pdf.viewerPreferences({ PrintScaling: "None" });
  } catch {
    /* versiones sin el plugin: no pasa nada */
  }
  return pdf;
}

function drawGuides(pdf: JsPdf, settings: ProxyPrintSettings) {
  const layout = computeSheetLayout(settings);
  const segments = cutGuideSegments(layout, settings.guides);
  if (!segments.length) return;
  pdf.setDrawColor(140, 140, 140);
  pdf.setLineWidth(0.2);
  for (const s of segments) pdf.line(s.x1, s.y1, s.x2, s.y2);
}

function drawMissing(
  pdf: JsPdf,
  x: number,
  y: number,
  width: number,
  height: number,
  card: PdfSlotCard,
  lang: Lang,
) {
  pdf.setFillColor(244, 246, 249);
  pdf.setDrawColor(190, 196, 206);
  pdf.setLineWidth(0.3);
  pdf.rect(x, y, width, height, "FD");
  pdf.setTextColor(32, 37, 45);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  const lines = pdf.splitTextToSize(card.name || card.code, width - 10) as string[];
  pdf.text(lines, x + width / 2, y + height / 2 - lines.length * 2, { align: "center" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(110, 116, 128);
  pdf.text(card.code, x + width / 2, y + height / 2 + 6, { align: "center" });
  pdf.text(tx(lang, "No se pudo cargar la imagen", "Couldn't load the image"), x + width / 2, y + height - 6, { align: "center" });
}

/** Todas las copias en orden, 9 (o 6) por hoja, con la posición, espacio y escala de la persona. */
export async function buildProxyPdf(
  slots: PdfSlotCard[],
  images: Map<string, string | null>,
  settings: ProxyPrintSettings,
  lang: Lang = "es",
): Promise<Blob> {
  const pdf = await newPdf(settings);
  const layout = computeSheetLayout(settings);
  const pages = Math.max(1, Math.ceil(slots.length / layout.perPage));
  pdf.setProperties({ title: "Proxies · Ohara TCG", creator: "oharatcg.com" });

  for (let page = 0; page < pages; page += 1) {
    if (page > 0) pdf.addPage();
    const pageSlots = slots.slice(page * layout.perPage, (page + 1) * layout.perPage);
    pageSlots.forEach((card, index) => {
      const rect = layout.slots[index];
      const data = images.get(card.imageKey);
      if (data) {
        // El alias hace que el PDF guarde cada imagen UNA vez aunque haya 4 copias.
        pdf.addImage(data, "JPEG", rect.x, rect.y, rect.width, rect.height, card.imageKey, "FAST");
      } else {
        drawMissing(pdf, rect.x, rect.y, rect.width, rect.height, card, lang);
      }
    });
    drawGuides(pdf, settings);
  }

  return pdf.output("blob");
}

/**
 * Hoja de prueba: los recuadros de las cartas donde van a caer, reglas desde cada orilla (para ver cuánto NO
 * imprime tu impresora) y una regla de 50 mm para revisar la escala. Se imprime en papel normal.
 */
export async function buildCalibrationPdf(settings: ProxyPrintSettings, lang: Lang = "es"): Promise<Blob> {
  const pdf = await newPdf(settings);
  const layout = computeSheetLayout(settings);
  const { page } = layout;
  const cardSize = CARD_SIZES[settings.cardSize];
  const t = (es: string, en: string) => tx(lang, es, en);
  const mm = (value: number) => formatMm(value, localeOf(lang));
  pdf.setProperties({ title: t("Hoja de prueba · Proxies Ohara TCG", "Test sheet · Ohara TCG Proxies"), creator: "oharatcg.com" });

  // Recuadros de las cartas.
  pdf.setDrawColor(16, 38, 66);
  pdf.setLineWidth(0.35);
  const centerIndex = Math.min(4, layout.slots.length - 1);
  layout.slots.forEach((rect, index) => {
    pdf.setFillColor(index % 2 ? 236 : 244, index % 2 ? 241 : 246, index % 2 ? 248 : 249);
    pdf.rect(rect.x, rect.y, rect.width, rect.height, "FD");
    if (index === centerIndex) return; // ahí van las instrucciones
    pdf.setTextColor(150, 158, 170);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(28);
    pdf.text(String(index + 1), rect.x + rect.width / 2, rect.y + rect.height / 2 + 4, { align: "center" });
  });
  drawGuides(pdf, settings);

  // Reglas desde cada orilla: la marca que SÍ se ve más cerca del borde dice cuánto no imprime.
  pdf.setDrawColor(200, 40, 40);
  pdf.setTextColor(200, 40, 40);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(5.5);
  pdf.setLineWidth(0.2);
  const cx = page.width / 2;
  const cy = page.height / 2;
  for (let mm = 0; mm <= 25; mm += 1) {
    const long = mm % 5 === 0;
    const tick = long ? 4 : 2;
    // abajo y arriba (horizontal, centradas)
    pdf.line(cx - tick, page.height - mm, cx + tick, page.height - mm);
    pdf.line(cx - tick, mm, cx + tick, mm);
    // izquierda y derecha (vertical, centradas)
    pdf.line(mm, cy - tick, mm, cy + tick);
    pdf.line(page.width - mm, cy - tick, page.width - mm, cy + tick);
    if (long && mm > 0) {
      pdf.text(String(mm), cx + 5, page.height - mm + 0.8);
      pdf.text(String(mm), cx + 5, mm + 0.8);
      pdf.text(String(mm), mm - 0.8, cy - 5);
      pdf.text(String(mm), page.width - mm - 0.8, cy - 5);
    }
  }

  // Instrucciones + regla de escala, dentro de la carta del centro (zona que todas las impresoras imprimen).
  const center = layout.slots[centerIndex];
  const left = center.x + 4;
  let y = center.y + 9;
  pdf.setTextColor(16, 38, 66);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.text(t("Hoja de prueba", "Test sheet"), left, y);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.5);
  pdf.setTextColor(32, 37, 45);
  const lines =
    lang === "en"
      ? [
          `Each box should measure ${cardSize.width} x ${cardSize.height} mm.`,
          "If it measures differently, fix the scale.",
          "",
          "Red rulers on the edges: the first",
          "number you CAN see is how much your",
          "printer leaves unprinted.",
          "Move the cards so nothing",
          "lands in that area.",
          "",
          `Margin: top ${mm(layout.margins.top)}, bottom ${mm(layout.margins.bottom)}`,
          `left ${mm(layout.margins.left)}, right ${mm(layout.margins.right)}`,
          "",
          "Print at \u201cActual size\u201d / 100%.",
        ]
      : [
          `Cada recuadro debe medir ${cardSize.width} x ${cardSize.height} mm.`,
          "Si mide distinto, corrige la escala.",
          "",
          "Reglas rojas de las orillas: el primer",
          "número que SÍ se ve es lo que tu",
          "impresora deja sin imprimir.",
          "Mueve las cartas para que nada",
          "quede en esa zona.",
          "",
          `Margen: arriba ${mm(layout.margins.top)}, abajo ${mm(layout.margins.bottom)}`,
          `izq. ${mm(layout.margins.left)}, der. ${mm(layout.margins.right)}`,
          "",
          "Imprime a «Tamaño real» / 100 %.",
        ];
  lines.forEach((line) => {
    y += 4.2;
    if (line) pdf.text(line, left, y);
  });

  // Regla de 50 mm.
  const rulerY = center.y + center.height - 10;
  const rulerX = center.x + (center.width - 50) / 2;
  pdf.setDrawColor(16, 38, 66);
  pdf.setLineWidth(0.25);
  pdf.line(rulerX, rulerY, rulerX + 50, rulerY);
  for (let mm = 0; mm <= 50; mm += 1) {
    const tick = mm % 10 === 0 ? 3 : mm % 5 === 0 ? 2 : 1;
    pdf.line(rulerX + mm, rulerY, rulerX + mm, rulerY - tick);
    if (mm % 10 === 0) {
      pdf.setFontSize(5.5);
      pdf.text(String(mm), rulerX + mm, rulerY + 3, { align: "center" });
    }
  }
  pdf.setFontSize(5.5);
  pdf.text("50 mm", rulerX + 25, rulerY + 6.5, { align: "center" });

  return pdf.output("blob");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Chrome/Edge/Firefox de escritorio imprimen un PDF desde un iframe; Safari y los celulares no. */
export function canPrintDirectly(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const mobile = /iPhone|iPad|iPod|Android/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  const safari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|CriOS|FxiOS|Firefox/i.test(ua);
  return !mobile && !safari;
}

/** Imprimir directo: el PDF en un iframe oculto y el diálogo de imprimir del navegador. */
export function printBlob(blob: Blob, fallbackName: string) {
  if (!canPrintDirectly()) {
    downloadBlob(blob, fallbackName);
    return;
  }
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      downloadBlob(blob, fallbackName);
    }
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 120_000);
  };
  document.body.appendChild(frame);
}
