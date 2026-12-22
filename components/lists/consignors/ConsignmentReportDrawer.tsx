"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Loader2,
  Download,
  FileDown,
  AlertCircle,
  Info,
} from "lucide-react";
import { Button, ResponsiveModal, Skeleton } from "@/components/oh";
import { toast } from "react-toastify";
import { useI18n } from "@/components/i18n/I18nProvider";

declare global {
  interface Window {
    jspdf: { jsPDF: any };
  }
}

// Algunos dominios de imágenes bloquean el canvas (CORS) necesario para
// meterlas en el PDF — se piden a través del proxy propio en esos casos.
// Mismo tratamiento que usa CollectionReportDrawer para su PDF.
const getProxiedImageUrl = (originalUrl: string): string => {
  const problematicDomains = [
    "limitlesstcg.nyc3.digitaloceanspaces.com",
    "digitaloceanspaces.com",
    "limitlesstcg.nyc3.cdn.digitaloceanspaces.com",
    "en.onepiece-cardgame.com",
    "static.dotgg.gg",
    "i.pinimg.com",
    "assets.pokemon.com",
    "bez3ta.com",
    "spellmana.com",
    "oharatcg-21eab.kxcdn.com",
  ];
  try {
    const urlObj = new URL(originalUrl);
    const needsProxy = problematicDomains.some(
      (domain) => urlObj.hostname === domain || urlObj.hostname.endsWith("." + domain)
    );
    return needsProxy ? `/api/proxy-image?url=${encodeURIComponent(originalUrl)}` : originalUrl;
  } catch {
    return originalUrl;
  }
};

const loadCardImageDataUrl = (url: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    if (!url.startsWith("/api/proxy-image")) {
      img.crossOrigin = "anonymous";
    }
    const timeout = setTimeout(() => {
      img.src = "";
      reject(new Error("Timeout cargando imagen"));
    }, 15000);
    img.onload = () => {
      clearTimeout(timeout);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 744;
        canvas.height = 1044;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Sin contexto de canvas");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => {
      clearTimeout(timeout);
      reject(new Error("Error cargando imagen"));
    };
    img.src = url;
  });

interface SoldItem {
  listCardId: number;
  cardId: number;
  code: string;
  name: string;
  src: string;
  quantity: number;
  soldPrice: number;
  isEstimatedPrice: boolean;
  soldAt: string | null;
  marketPriceUsd: number | null;
}

interface ConsignmentGroup {
  consignorId: number | null;
  name: string;
  color: string | null;
  totalCards: number;
  totalQuantity: number;
  soldCards: number;
  soldQuantity: number;
  soldValue: number;
  availableCards: number;
  availableQuantity: number;
  availableValue: number;
  totalValue: number;
  soldItems: SoldItem[];
}

interface ConsignmentReportData {
  listName: string;
  listId: number;
  generatedAt: string;
  /** 1 USD = ? MXN, configurado en la carpeta. Null si la carpeta no tiene tipo de cambio. */
  exchangeRateMxn: number | null;
  groups: ConsignmentGroup[];
  grandTotal: {
    totalCards: number;
    totalQuantity: number;
    soldQuantity: number;
    soldValue: number;
    availableQuantity: number;
    availableValue: number;
    totalValue: number;
  };
}

interface ConsignmentReportDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  listId: number;
  listName: string;
}

const formatCurrency = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (iso: string | null, locale = "es-MX", noDate = "Sin fecha") => {
  if (!iso) return noDate;
  return new Date(iso).toLocaleDateString(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatMxn = (usdValue: number | null, rate: number | null): string | null => {
  if (usdValue === null || rate === null) return null;
  return (usdValue * rate).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const ConsignmentReportDrawer: React.FC<ConsignmentReportDrawerProps> = ({
  isOpen,
  onClose,
  listId,
  listName,
}) => {
  const { tx, locale } = useI18n();
  const fmtDate = (iso: string | null) => formatDate(iso, locale, tx("Sin fecha", "No date"));
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ConsignmentReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [unassigningId, setUnassigningId] = useState<number | null>(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/lists/${listId}/consignment-report`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || tx("Error al generar el reporte", "Couldn't generate the report"));
      }
      const json = await res.json();
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("Error al generar el reporte", "Couldn't generate the report"));
    } finally {
      setLoading(false);
    }
  }, [listId, tx]);

  useEffect(() => {
    if (isOpen) fetchReport();
  }, [isOpen, fetchReport]);

  const exportCsv = useCallback(() => {
    if (!data) return;
    const rows = [
      [
        tx("Consignatario", "Consignor"),
        tx("Cartas", "Cards"),
        tx("Cantidad", "Quantity"),
        tx("Vendidas (cant)", "Sold (qty)"),
        tx("Vendido ($)", "Sold ($)"),
        tx("Disponibles (cant)", "Available (qty)"),
        tx("Disponible ($)", "Available ($)"),
        "Total ($)",
      ],
      ...data.groups.map((g) => [
        g.name,
        String(g.totalCards),
        String(g.totalQuantity),
        String(g.soldQuantity),
        g.soldValue.toFixed(2),
        String(g.availableQuantity),
        g.availableValue.toFixed(2),
        g.totalValue.toFixed(2),
      ]),
      [
        "TOTAL",
        String(data.grandTotal.totalCards),
        String(data.grandTotal.totalQuantity),
        String(data.grandTotal.soldQuantity),
        data.grandTotal.soldValue.toFixed(2),
        String(data.grandTotal.availableQuantity),
        data.grandTotal.availableValue.toFixed(2),
        data.grandTotal.totalValue.toFixed(2),
      ],
      [],
      [tx("Detalle de ventas", "Sales detail")],
      [
        tx("Consignatario", "Consignor"),
        tx("Carta", "Card"),
        tx("Código", "Code"),
        tx("Cantidad", "Quantity"),
        tx("Vendido (USD)", "Sold (USD)"),
        tx("Vendido (MXN)", "Sold (MXN)"),
        tx("Estimado", "Estimated"),
        "Market (USD)",
        "Market (MXN)",
        tx("Fecha de venta", "Sale date"),
      ],
      ...data.groups.flatMap((g) =>
        g.soldItems.map((item) => [
          g.name,
          item.name,
          item.code,
          String(item.quantity),
          item.soldPrice.toFixed(2),
          data.exchangeRateMxn ? (item.soldPrice * data.exchangeRateMxn).toFixed(2) : "",
          item.isEstimatedPrice ? tx("Sí", "Yes") : "No",
          item.marketPriceUsd !== null ? item.marketPriceUsd.toFixed(2) : "",
          item.marketPriceUsd !== null && data.exchangeRateMxn
            ? (item.marketPriceUsd * data.exchangeRateMxn).toFixed(2)
            : "",
          fmtDate(item.soldAt),
        ])
      ),
    ];
    const csv = rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const safeName = listName.replace(/[^a-z0-9]/gi, "-").toLowerCase();
    link.download = `consignacion-${safeName}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(tx("CSV descargado", "CSV downloaded"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, listName, tx, locale]);

  const exportPdf = useCallback(async () => {
    if (!data) return;
    setGeneratingPdf(true);
    try {
      if (!window.jspdf) {
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
        document.head.appendChild(script);
        await new Promise<void>((resolve, reject) => {
          script.onload = () => resolve();
          script.onerror = () => reject(new Error(tx("Error cargando la librería de PDF", "Couldn't load the PDF library")));
        });
      }
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: [210, 297], compress: true });

      const pageWidth = 210;
      const margin = 15;
      const contentWidth = pageWidth - margin * 2;

      pdf.setFillColor(30, 41, 59);
      pdf.rect(0, 0, pageWidth, 32, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(18);
      pdf.setFont("helvetica", "bold");
      pdf.text(tx("Reporte de Consignación", "Consignment Report"), margin, 16);
      pdf.setFontSize(11);
      pdf.setFont("helvetica", "normal");
      pdf.text(data.listName, margin, 25);

      let y = 45;
      pdf.setTextColor(100, 116, 139);
      pdf.setFontSize(9);
      pdf.text(
        tx("Generado: ", "Generated: ") +
          new Date(data.generatedAt).toLocaleString(locale, { dateStyle: "long", timeStyle: "short" }),
        margin,
        y
      );

      // Resumen general: una "card" por consignatario (no una tabla) — todo
      // apilado en vertical (nombre, total, luego cada stat en su propia
      // línea), igual que en la vista previa dentro de la app.
      const pageBottom = 280;
      const ensureSpace = (needed: number) => {
        if (y + needed > pageBottom) {
          pdf.addPage();
          y = 20;
        }
      };

      const hexToRgb = (hex: string | null): [number, number, number] => {
        if (!hex) return [148, 163, 184];
        const m = hex.replace("#", "");
        const n = parseInt(m, 16);
        if (Number.isNaN(n) || m.length !== 6) return [148, 163, 184];
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      };

      // Misma rejilla vertical para TODAS las cajas (consignatarios + total
      // de la carpeta) — mismo alto, mismo espaciado entre líneas, mismos
      // márgenes arriba/abajo, para que se vean uniformes entre sí.
      const SUMMARY_BOX_HEIGHT = 54;
      const SUMMARY_LINE_NAME = 12; // nombre / "Total de la carpeta"
      const SUMMARY_LINE_VALUE = 23; // monto grande
      const SUMMARY_LINE_STAT1 = 31; // cartas/unid.
      const SUMMARY_LINE_STAT2 = 37; // vendido
      const SUMMARY_LINE_STAT3 = 43; // disponible — deja ~9mm de aire abajo,
      // igual que el aire que hay arriba antes del nombre (línea 12), para
      // que el contenido quede centrado en vertical y no pegado al borde.

      y += 10;
      data.groups.forEach((g) => {
        ensureSpace(SUMMARY_BOX_HEIGHT + 4);

        pdf.setFillColor(248, 250, 252);
        pdf.setDrawColor(226, 232, 240);
        pdf.setLineWidth(0.4);
        pdf.roundedRect(margin, y, contentWidth, SUMMARY_BOX_HEIGHT, 3, 3, "FD");

        const dotColor = g.consignorId === null ? [15, 23, 42] : hexToRgb(g.color);
        pdf.setFillColor(dotColor[0], dotColor[1], dotColor[2]);
        pdf.circle(margin + 7, y + SUMMARY_LINE_NAME - 1.3, 1.8, "F");

        pdf.setTextColor(30, 41, 59);
        pdf.setFontSize(10.5);
        pdf.setFont("helvetica", "bold");
        const name = g.name.length > 45 ? g.name.slice(0, 45) + "…" : g.name;
        pdf.text(name, margin + 12, y + SUMMARY_LINE_NAME);

        pdf.setFontSize(15);
        pdf.text(formatCurrency(g.totalValue), margin + 12, y + SUMMARY_LINE_VALUE);

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text(
          tx(`${g.totalCards} carta(s)  ·  ${g.totalQuantity} unid.`, `${g.totalCards} card(s)  ·  ${g.totalQuantity} units`),
          margin + 12,
          y + SUMMARY_LINE_STAT1
        );
        pdf.setTextColor(5, 150, 105);
        pdf.text(`${tx("Vendido", "Sold")}: ${formatCurrency(g.soldValue)}`, margin + 12, y + SUMMARY_LINE_STAT2);
        pdf.setTextColor(217, 119, 6);
        pdf.text(
          `${tx("Disponible", "Available")}: ${formatCurrency(g.availableValue)}`,
          margin + 12,
          y + SUMMARY_LINE_STAT3
        );

        y += SUMMARY_BOX_HEIGHT + 4;
      });

      ensureSpace(SUMMARY_BOX_HEIGHT + 4);
      pdf.setFillColor(15, 23, 42);
      pdf.roundedRect(margin, y, contentWidth, SUMMARY_BOX_HEIGHT, 3, 3, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(10.5);
      pdf.setFont("helvetica", "bold");
      pdf.text(tx("Total de la carpeta", "Folder total"), margin + 12, y + SUMMARY_LINE_NAME);
      pdf.setFontSize(15);
      pdf.text(
        formatCurrency(data.grandTotal.totalValue),
        margin + 12,
        y + SUMMARY_LINE_VALUE
      );

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(203, 213, 225);
      pdf.text(
        tx(
          `${data.grandTotal.totalCards} carta(s)  ·  ${data.grandTotal.totalQuantity} unid.`,
          `${data.grandTotal.totalCards} card(s)  ·  ${data.grandTotal.totalQuantity} units`
        ),
        margin + 12,
        y + SUMMARY_LINE_STAT1
      );
      pdf.setTextColor(110, 231, 183);
      pdf.text(
        `${tx("Vendido", "Sold")}: ${formatCurrency(data.grandTotal.soldValue)}`,
        margin + 12,
        y + SUMMARY_LINE_STAT2
      );
      pdf.setTextColor(252, 211, 77);
      pdf.text(
        `${tx("Disponible", "Available")}: ${formatCurrency(data.grandTotal.availableValue)}`,
        margin + 12,
        y + SUMMARY_LINE_STAT3
      );
      y += SUMMARY_BOX_HEIGHT;

      pdf.setTextColor(148, 163, 184);
      pdf.setFontSize(7.5);
      pdf.text(
        tx(
          '"Vendido" usa el precio real de venta. "Disponible" es un valor estimado (precio personalizado o market price).',
          '"Sold" uses the actual sale price. "Available" is an estimated value (custom price or market price).'
        ),
        margin,
        y + 8
      );

      const groupsWithSales = data.groups.filter((g) => g.soldItems.length > 0);
      if (groupsWithSales.length > 0) {
        // ---- Sección A: tabla compacta (sin imágenes) ----
        pdf.addPage();
        y = 20;
        pdf.setTextColor(30, 41, 59);
        pdf.setFontSize(14);
        pdf.setFont("helvetica", "bold");
        pdf.text(tx("Detalle de ventas", "Sales detail"), margin, y);
        y += 10;

        groupsWithSales.forEach((g) => {
          ensureSpace(16);
          pdf.setFillColor(15, 23, 42);
          pdf.rect(margin, y - 5, contentWidth, 8, "F");
          pdf.setTextColor(255, 255, 255);
          pdf.setFontSize(9.5);
          pdf.setFont("helvetica", "bold");
          pdf.text(
            tx(
              `${g.name}  ·  ${g.soldItems.length} venta(s)  ·  ${formatCurrency(g.soldValue)}`,
              `${g.name}  ·  ${g.soldItems.length} sale(s)  ·  ${formatCurrency(g.soldValue)}`
            ),
            margin + 3,
            y
          );
          y += 9;

          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(8);
          pdf.setTextColor(71, 85, 105);
          pdf.text(tx("Carta", "Card"), margin + 3, y);
          pdf.text(tx("Cant.", "Qty"), margin + 105, y);
          pdf.text(tx("Vendido", "Sold"), margin + 125, y);
          pdf.text(tx("Fecha", "Date"), margin + 155, y);
          y += 5;
          pdf.setDrawColor(226, 232, 240);
          pdf.setLineWidth(0.3);
          pdf.line(margin, y - 3.5, margin + contentWidth, y - 3.5);

          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(8);
          g.soldItems.forEach((item, idx) => {
            ensureSpace(13);
            if (idx % 2 === 0) {
              pdf.setFillColor(248, 250, 252);
              pdf.rect(margin, y - 4, contentWidth, 13, "F");
            }
            pdf.setTextColor(30, 41, 59);
            const label = `${item.name} (${item.code})`;
            pdf.text(label.length > 48 ? label.slice(0, 48) + "…" : label, margin + 3, y);
            pdf.text(String(item.quantity), margin + 105, y);
            pdf.setTextColor(5, 150, 105);
            pdf.text(
              formatCurrency(item.soldPrice) + (item.isEstimatedPrice ? " (est.)" : ""),
              margin + 125,
              y
            );
            pdf.setTextColor(100, 116, 139);
            pdf.text(fmtDate(item.soldAt), margin + 155, y);

            // Sub-línea: MXN (si hay tipo de cambio) y el market price de
            // referencia — siempre debajo, nunca lado a lado con lo de arriba.
            y += 5.5;
            pdf.setFontSize(7);
            pdf.setTextColor(148, 163, 184);
            const soldMxnCompact = formatMxn(item.soldPrice, data.exchangeRateMxn);
            const marketUsdCompact =
              item.marketPriceUsd !== null ? formatCurrency(item.marketPriceUsd) : "N/A";
            const marketMxnCompact = formatMxn(item.marketPriceUsd, data.exchangeRateMxn);
            const subLine = `${soldMxnCompact ? soldMxnCompact + "  ·  " : ""}Market: ${marketUsdCompact}${
              marketMxnCompact ? ` (${marketMxnCompact})` : ""
            }`;
            pdf.text(subLine, margin + 3, y);
            pdf.setFontSize(8);
            y += 7.5;
          });
          y += 6;
        });

        // ---- Sección B: galería con la imagen real de cada carta ----
        // Precargamos cada imagen única UNA vez (varias cartas pueden
        // compartir el mismo src) y la convertimos a JPEG en un canvas —
        // jsPDF no puede usar una URL directamente, necesita el data URL.
        const allSoldItems = groupsWithSales.flatMap((g) => g.soldItems);
        const imageCache = new Map<string, string>();
        const uniqueImageUrls = Array.from(
          new Set(allSoldItems.map((it) => it.src).filter(Boolean))
        );
        for (const url of uniqueImageUrls) {
          try {
            imageCache.set(url, await loadCardImageDataUrl(getProxiedImageUrl(url)));
          } catch {
            imageCache.set(url, "error");
          }
        }

        pdf.addPage();
        y = 20;
        pdf.setTextColor(30, 41, 59);
        pdf.setFontSize(14);
        pdf.setFont("helvetica", "bold");
        pdf.text(tx("Cartas vendidas (galería)", "Sold cards (gallery)"), margin, y);
        y += 10;

        const imgWidth = 20;
        const imgHeight = 28;
        const itemHeight = imgHeight + 3;

        groupsWithSales.forEach((g) => {
          ensureSpace(16);
          pdf.setFillColor(15, 23, 42);
          pdf.rect(margin, y - 5, contentWidth, 8, "F");
          pdf.setTextColor(255, 255, 255);
          pdf.setFontSize(9.5);
          pdf.setFont("helvetica", "bold");
          pdf.text(
            tx(
              `${g.name}  ·  ${g.soldItems.length} venta(s)  ·  ${formatCurrency(g.soldValue)}`,
              `${g.name}  ·  ${g.soldItems.length} sale(s)  ·  ${formatCurrency(g.soldValue)}`
            ),
            margin + 3,
            y
          );
          y += 10;

          g.soldItems.forEach((item, idx) => {
            ensureSpace(itemHeight + 2);
            if (idx % 2 === 0) {
              pdf.setFillColor(248, 250, 252);
              pdf.rect(margin, y - 3, contentWidth, itemHeight, "F");
            }

            const imgX = margin + 2;
            const imgY = y - 2;
            const imgData = imageCache.get(item.src);
            if (imgData && imgData !== "error") {
              try {
                pdf.addImage(imgData, "JPEG", imgX, imgY, imgWidth, imgHeight, undefined, "NONE");
              } catch {
                pdf.setFillColor(226, 232, 240);
                pdf.rect(imgX, imgY, imgWidth, imgHeight, "F");
              }
            } else {
              pdf.setFillColor(226, 232, 240);
              pdf.rect(imgX, imgY, imgWidth, imgHeight, "F");
            }

            const textX = imgX + imgWidth + 5;
            let ty = y + 3;

            pdf.setTextColor(30, 41, 59);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(8.5);
            const label = `${item.name} (${item.code})`;
            pdf.text(label.length > 45 ? label.slice(0, 45) + "…" : label, textX, ty);
            ty += 5.5;

            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(7.5);
            pdf.setTextColor(100, 116, 139);
            pdf.text(`${tx("Cantidad", "Quantity")}: ${item.quantity}   ·   ${fmtDate(item.soldAt)}`, textX, ty);
            ty += 5.5;

            const soldMxn = formatMxn(item.soldPrice, data.exchangeRateMxn);
            pdf.setTextColor(5, 150, 105);
            pdf.text(
              `${tx("Vendido", "Sold")}: ${formatCurrency(item.soldPrice)}${
                item.isEstimatedPrice ? " (est.)" : ""
              }${soldMxn ? "   ·   " + soldMxn : ""}`,
              textX,
              ty
            );
            ty += 5.5;

            const marketUsd =
              item.marketPriceUsd !== null ? formatCurrency(item.marketPriceUsd) : "N/A";
            const marketMxn = formatMxn(item.marketPriceUsd, data.exchangeRateMxn);
            pdf.setTextColor(217, 119, 6);
            pdf.text(`Market: ${marketUsd}${marketMxn ? "   ·   " + marketMxn : ""}`, textX, ty);

            y += itemHeight + 2;
          });
          y += 6;
        });
      }

      const safeName = listName.replace(/[^a-z0-9]/gi, "-").toLowerCase();
      pdf.save(`consignacion-${safeName}.pdf`);
      toast.success(tx("PDF descargado", "PDF downloaded"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tx("Error al generar el PDF", "Couldn't generate the PDF"));
    } finally {
      setGeneratingPdf(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, listName, tx, locale]);

  // Deslinda TODAS las cartas de un consignatario en esta lista de golpe
  // (no lo elimina — sigue disponible para reutilizarlo después).
  const handleUnassignAll = useCallback(
    async (consignorId: number, name: string) => {
      if (
        !window.confirm(
          tx(
            `¿Quitar a "${name}" de TODAS sus cartas en esta carpeta? Las cartas no se borran, solo vuelven a contar como tuyas.`,
            `Remove “${name}” from ALL their cards in this folder? The cards aren't deleted, they just count as yours again.`
          )
        )
      )
        return;
      setUnassigningId(consignorId);
      try {
        const res = await fetch(
          `/api/lists/${listId}/consignors/${consignorId}/unassign-all`,
          { method: "PUT" }
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || tx("Error al deslindar", "Couldn't unassign"));
        toast.success(tx(`${body.updated ?? 0} carta(s) desligadas de ${name}`, `${body.updated ?? 0} card(s) unassigned from ${name}`));
        fetchReport();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : tx("Error al deslindar", "Couldn't unassign"));
      } finally {
        setUnassigningId(null);
      }
    },
    [listId, fetchReport, tx]
  );

  // Celular: PDF / CSV van en la barra fija de abajo de la hoja. Escritorio: en la barra de abajo del diálogo.
  const exportBar = data ? (
    <div className="flex items-center gap-2 md:justify-end">
      <Button
        variant="primary"
        size="md"
        onClick={exportPdf}
        disabled={generatingPdf}
        className="flex-1 md:flex-none"
      >
        {generatingPdf ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <FileDown className="h-4 w-4" aria-hidden />
        )}
        PDF
      </Button>
      <Button variant="secondary" size="md" onClick={exportCsv} className="flex-1 md:flex-none">
        <Download className="h-4 w-4" aria-hidden />
        CSV
      </Button>
    </div>
  ) : undefined;

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={tx("Reporte de consignación", "Consignment report")}
      description={listName}
      size="lg"
      footer={exportBar}
    >
      <div className="flex flex-col gap-3">
        {loading && (
          <div className="flex flex-col gap-3" aria-busy>
            <Skeleton className="h-20 w-full rounded-oh-card" />
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-[132px] w-full rounded-oh-card" />
            ))}
          </div>
        )}

        {error && !loading && (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-oh-card bg-oh-live-soft text-oh-live">
              <AlertCircle className="h-6 w-6" aria-hidden />
            </span>
            <p className="block text-[15px] text-oh-live">{error}</p>
            <Button size="sm" variant="secondary" onClick={fetchReport}>
              {tx("Reintentar", "Retry")}
            </Button>
          </div>
        )}

        {data && !loading && !error && (
          <>
            <div className="flex gap-2.5 rounded-oh-card bg-oh-gold-soft p-3.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden />
              <p className="block text-[13px] leading-relaxed text-oh-ink">
                <span className="font-semibold">{tx("¿Cómo asigno cartas a alguien?", "How do I assign cards to someone?")}</span>{" "}
                {tx(
                  'En la carpeta, abre "Opciones" → "Modo asignar consignatario", toca las cartas que quieras y luego',
                  "In the folder, open “Options” → “Assign consignor mode”, tap the cards you want and then"
                )}{" "}
                <span className="font-semibold">{tx('"Asignar a…"', "“Assign to…”")}</span>.{" "}
                {tx(
                  'Para cambiar de color, renombrar o desligar a un consignatario, usa "Opciones" → "Consignatarios". Las cartas sin asignar cuentan como tuyas. Este panel es solo una vista previa — para llevártelo usa PDF o CSV.',
                  "To change a consignor's color, rename them or unassign them, use “Options” → “Consignors”. Unassigned cards count as yours. This panel is only a preview — to take it with you, use PDF or CSV."
                )}
              </p>
            </div>

            {data.groups.map((g, index) => (
              <div
                key={g.consignorId ?? "mine"}
                className="oh-rise rounded-oh-card border border-oh-border bg-oh-surface p-3.5 shadow-oh-xs"
                style={{ "--i": index } as React.CSSProperties}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    {/* Color del consignatario = dato; «Yo» sin color usa la tinta del tema. */}
                    <span
                      className={
                        "h-3 w-3 flex-shrink-0 rounded-full ring-1 ring-oh-border " +
                        (!g.color && g.consignorId === null ? "bg-oh-ink" : "")
                      }
                      style={
                        g.color
                          ? { backgroundColor: g.color }
                          : g.consignorId === null
                            ? undefined
                            : { backgroundColor: "#94a3b8" }
                      }
                    />
                    <p className="block truncate text-[15px] font-semibold text-oh-ink">{g.name}</p>
                  </div>
                  <p className="block shrink-0 font-oh-mono text-lg font-semibold tabular-nums text-oh-gold-ink">
                    {formatCurrency(g.totalValue)}
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                  <div className="flex flex-col gap-0.5 rounded-xl bg-oh-muted p-2.5">
                    <span className="font-semibold text-oh-subtle">Total</span>
                    <span className="font-oh-mono font-semibold tabular-nums text-oh-ink">
                      {tx(`${g.totalCards} cartas · ${g.totalQuantity} unid.`, `${g.totalCards} cards · ${g.totalQuantity} units`)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 rounded-xl bg-oh-ok-soft p-2.5">
                    <span className="font-semibold text-oh-ok">{tx("Vendido", "Sold")}</span>
                    <span className="font-oh-mono font-semibold tabular-nums text-oh-ink">
                      {g.soldQuantity} {tx("unid.", "units")} · {formatCurrency(g.soldValue)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 rounded-xl bg-oh-warn-soft p-2.5">
                    <span className="font-semibold text-oh-warn">{tx("Disponible", "Available")}</span>
                    <span className="font-oh-mono font-semibold tabular-nums text-oh-ink">
                      {g.availableQuantity} {tx("unid.", "units")} · {formatCurrency(g.availableValue)}
                    </span>
                  </div>
                </div>
                {g.consignorId !== null && g.totalCards > 0 && (
                  <button
                    type="button"
                    onClick={() => handleUnassignAll(g.consignorId as number, g.name)}
                    disabled={unassigningId === g.consignorId}
                    className="oh-press mt-3 flex h-10 w-full items-center justify-center rounded-oh-control border border-oh-border bg-oh-surface text-[13px] font-semibold text-oh-ink hover:border-oh-ink/30 disabled:opacity-45"
                  >
                    {unassigningId === g.consignorId
                      ? tx("Desligando…", "Unassigning…")
                      : tx(`Desligar todas sus cartas (${g.totalCards})`, `Unassign all their cards (${g.totalCards})`)}
                  </button>
                )}
              </div>
            ))}

            <div className="rounded-oh-card bg-oh-primary p-4 text-oh-on-primary">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <p className="block font-oh-display text-xl">{tx("Total de la carpeta", "Folder total")}</p>
                <p className="block font-oh-mono text-xl font-semibold tabular-nums">
                  {formatCurrency(data.grandTotal.totalValue)}
                </p>
              </div>
              <div className="flex flex-col gap-1 font-oh-mono text-xs tabular-nums opacity-80">
                <span>{tx(`${data.grandTotal.totalCards} cartas`, `${data.grandTotal.totalCards} cards`)}</span>
                <span>{tx("Vendido", "Sold")}: {formatCurrency(data.grandTotal.soldValue)}</span>
                <span>{tx("Disponible", "Available")}: {formatCurrency(data.grandTotal.availableValue)}</span>
              </div>
            </div>

            <p className="block pt-1 text-center text-xs text-oh-subtle">
              {tx(
                '"Vendido" usa el precio real de venta. "Disponible" es un valor estimado (precio personalizado o market price).',
                "“Sold” uses the actual sale price. “Available” is an estimated value (custom price or market price)."
              )}
            </p>
          </>
        )}
      </div>
    </ResponsiveModal>
  );
};

export default ConsignmentReportDrawer;
