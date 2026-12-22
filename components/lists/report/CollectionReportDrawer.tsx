"use client";

import { useState, useCallback, useEffect } from "react";
import { Check, FileDown, DollarSign, AlertCircle, Loader2 } from "lucide-react";
import { showSuccessToast, showErrorToast } from "@/lib/toastify";
import { Badge, Button, Dialog, Segmented, Sheet } from "@/components/oh";
import type { CollectionReportData, ReportConditionFilter } from "@/types";
import { useI18n } from "@/components/i18n/I18nProvider";

const CONDITION_OPTIONS: { value: ReportConditionFilter; label: string }[] = [
  { value: "Near Mint", label: "Near Mint" },
  { value: "Lightly Played", label: "Lightly Played" },
  { value: "Combined", label: "Combinado" },
];

const CONDITION_LABELS_EN: Record<ReportConditionFilter, string> = {
  "Near Mint": "Near Mint",
  "Lightly Played": "Lightly Played",
  Combined: "Combined",
};

// Declare jsPDF type for window
declare global {
  interface Window {
    jspdf: {
      jsPDF: any;
    };
  }
}

// Helper function to get proxied image URL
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
      (domain) =>
        urlObj.hostname === domain || urlObj.hostname.endsWith("." + domain)
    );

    if (needsProxy) {
      return `/api/proxy-image?url=${encodeURIComponent(originalUrl)}`;
    }

    return originalUrl;
  } catch {
    return originalUrl;
  }
};

interface CollectionReportDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  listId: number;
  listName: string;
}

type ReportStatus = "idle" | "fetching" | "generating" | "ready" | "error";

interface ReportProgress {
  current: number;
  total: number;
  message: string;
  phase: "fetching" | "images" | "pdf";
}

const CollectionReportDrawer: React.FC<CollectionReportDrawerProps> = ({
  isOpen,
  onClose,
  listId,
  listName,
}) => {
  const { tx, lang } = useI18n();
  const [status, setStatus] = useState<ReportStatus>("idle");
  const [progress, setProgress] = useState<ReportProgress>({
    current: 0,
    total: 0,
    message: "",
    phase: "fetching",
  });
  const [reportData, setReportData] = useState<CollectionReportData | null>(null);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [selectedCondition, setSelectedCondition] =
    useState<ReportConditionFilter>("Near Mint");

  // Detect mobile on mount and resize
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }
    };
  }, [pdfUrl]);

  const handleClose = useCallback(() => {
    if (status === "fetching" || status === "generating") return;
    setStatus("idle");
    setProgress({ current: 0, total: 0, message: "", phase: "fetching" });
    setReportData(null);
    setError(null);
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
    }
    setPdfBlob(null);
    setPdfUrl(null);
    onClose();
  }, [pdfUrl, onClose, status]);

  // Load image with proxy support
  const loadImageWithProxy = useCallback(
    async (url: string): Promise<string> => {
      return new Promise((resolve, reject) => {
        const img = new Image();

        if (!url.startsWith("/api/proxy-image")) {
          img.crossOrigin = "anonymous";
        }

        const timeout = setTimeout(() => {
          img.src = "";
          reject(new Error("Timeout loading image"));
        }, 15000);

        img.onload = function () {
          clearTimeout(timeout);
          try {
            const canvas = document.createElement("canvas");
            canvas.width = 744;
            canvas.height = 1044;

            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.fillStyle = "white";
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              resolve(canvas.toDataURL("image/jpeg", 0.85));
            } else {
              reject(new Error("Could not get canvas context"));
            }
          } catch (error) {
            clearTimeout(timeout);
            reject(error);
          }
        };

        img.onerror = function () {
          clearTimeout(timeout);
          reject(new Error("Error loading image"));
        };

        img.src = url;
      });
    },
    []
  );

  // Format date for display
  const formatDate = (dateString: string): string => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return dateString;
    }
  };

  // Format currency with thousands separators
  const formatCurrency = (value: number | null): string => {
    if (value === null) return "N/A";
    return value.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  // Format number with thousands separators for PDF (returns string like "$1,234.56")
  const formatPdfCurrency = (value: number): string => {
    return "$" + value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  // Generate the PDF report
  const generateReport = useCallback(async () => {
    setStatus("fetching");
    setError(null);
    setProgress({
      current: 0,
      total: 1,
      message: "Fetching sales data from TCGPlayer...",
      phase: "fetching",
    });

    try {
      // 1. Fetch report data from API
      const response = await fetch(
        `/api/lists/${listId}/sales-report?condition=${encodeURIComponent(selectedCondition)}`
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Error ${response.status}`);
      }

      const data: CollectionReportData = await response.json();
      setReportData(data);

      if (data.cards.length === 0) {
        throw new Error("No cards with TCGPlayer data found in this list");
      }

      // 2. Load jsPDF
      setStatus("generating");
      setProgress({
        current: 0,
        total: data.cards.length,
        message: "Loading PDF library...",
        phase: "images",
      });

      if (!window.jspdf) {
        const script = document.createElement("script");
        script.src =
          "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
        document.head.appendChild(script);
        await new Promise<void>((resolve, reject) => {
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Error loading jsPDF"));
        });
      }

      const { jsPDF } = window.jspdf;

      // 3. Load card images
      setProgress({
        current: 0,
        total: data.cards.length,
        message: "Loading card images...",
        phase: "images",
      });

      // Use cardSrc (image URL) as cache key since cardCode can be duplicated for variants
      const imageCache = new Map<string, string>();
      const cardsWithImages = data.cards.filter((c) => c.cardSrc);

      // Get unique image URLs to avoid loading the same image twice
      const uniqueImageUrls = Array.from(new Set(cardsWithImages.map((c) => c.cardSrc)));

      for (let i = 0; i < uniqueImageUrls.length; i++) {
        const imageUrl = uniqueImageUrls[i];
        const proxiedUrl = getProxiedImageUrl(imageUrl);

        try {
          const imgData = await loadImageWithProxy(proxiedUrl);
          imageCache.set(imageUrl, imgData);
        } catch (error) {
          console.warn(`Error loading image:`, error);
          imageCache.set(imageUrl, "error");
        }

        setProgress({
          current: i + 1,
          total: uniqueImageUrls.length,
          message: `Loading images... ${i + 1}/${uniqueImageUrls.length}`,
          phase: "images",
        });
      }

      // 4. Generate PDF
      setProgress({
        current: 0,
        total: 1,
        message: "Generating PDF...",
        phase: "pdf",
      });

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: [210, 297], // A4
        compress: true,
      });

      const pageWidth = 210;
      const pageHeight = 297;
      const margin = 15;
      const contentWidth = pageWidth - margin * 2;

      // ========== COVER PAGE ==========
      // Header
      pdf.setFillColor(30, 41, 59); // slate-800
      pdf.rect(0, 0, pageWidth, 60, "F");

      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(28);
      pdf.setFont("helvetica", "bold");
      pdf.text("Collection Report", margin, 30);

      pdf.setFontSize(14);
      pdf.setFont("helvetica", "normal");
      pdf.text(data.listName, margin, 45);

      // Condition badge (top-right of header band)
      const conditionLabel =
        data.condition === "Combined" ? "Combined (all conditions)" : data.condition;
      pdf.setFillColor(245, 158, 11); // amber-500
      const badgeWidth = pdf.getTextWidth(conditionLabel) + 12;
      pdf.roundedRect(pageWidth - margin - badgeWidth, 20, badgeWidth, 10, 2, 2, "F");
      pdf.setTextColor(30, 41, 59);
      pdf.setFontSize(10);
      pdf.setFont("helvetica", "bold");
      pdf.text(conditionLabel, pageWidth - margin - badgeWidth + 6, 26.5);

      // Date
      pdf.setFontSize(10);
      pdf.setTextColor(148, 163, 184); // slate-400
      const reportDate = new Date(data.generatedAt).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      pdf.text(`Generated: ${reportDate}`, margin, 55);

      // Summary Box
      let y = 75;

      pdf.setFillColor(241, 245, 249); // slate-100
      pdf.roundedRect(margin, y, contentWidth, 70, 3, 3, "F");

      pdf.setTextColor(30, 41, 59);
      pdf.setFontSize(16);
      pdf.setFont("helvetica", "bold");
      pdf.text("Summary", margin + 10, y + 15);

      // Stats
      pdf.setFontSize(11);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(71, 85, 105); // slate-600

      const statsY = y + 30;
      pdf.text(`Total Unique Cards: ${data.totalCards}`, margin + 10, statsY);
      pdf.text(`Total Quantity: ${data.totalQuantity}`, margin + 10, statsY + 8);
      pdf.text(
        `Successful Lookups: ${data.successfulLookups}`,
        margin + 10,
        statsY + 16
      );
      pdf.text(`Failed Lookups: ${data.failedLookups}`, margin + 10, statsY + 24);

      // ===== Reference Price Table (120% -> 50%, 3 base metrics) =====
      y = 152;
      pdf.setTextColor(30, 41, 59);
      pdf.setFontSize(13);
      pdf.setFont("helvetica", "bold");
      pdf.text("Reference Price Table", margin, y);
      pdf.setFontSize(8);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(100, 116, 139);
      pdf.text("(collection totals at each %, 120% down to 50%)", margin + 62, y);

      y += 7;
      const pctColX = margin + 3;
      const blendColX = margin + 30;
      const medianColX = margin + 90;
      const marketColX = margin + 145;

      pdf.setFillColor(30, 41, 59);
      pdf.rect(margin, y, contentWidth, 8, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(9);
      pdf.setFont("helvetica", "bold");
      pdf.text("%", pctColX, y + 5.5);
      pdf.text("Avg + Low Blend", blendColX, y + 5.5);
      pdf.text("Listed Median", medianColX, y + 5.5);
      pdf.text("Market Price", marketColX, y + 5.5);
      y += 8;

      data.percentiles.forEach((row, idx) => {
        const isBase = row.percent === 100;
        if (isBase) {
          pdf.setFillColor(220, 252, 231); // green-100 — resalta el 100% (valor sin ajustar)
        } else if (idx % 2 === 0) {
          pdf.setFillColor(248, 250, 252); // slate-50, fila par
        } else {
          pdf.setFillColor(255, 255, 255);
        }
        pdf.rect(margin, y, contentWidth, 7, "F");

        pdf.setFont("helvetica", isBase ? "bold" : "normal");
        pdf.setFontSize(9);
        pdf.setTextColor(30, 41, 59);
        pdf.text(`${row.percent}%`, pctColX, y + 5);
        pdf.text(formatPdfCurrency(row.blended), blendColX, y + 5);
        pdf.text(formatPdfCurrency(row.midPrice), medianColX, y + 5);
        pdf.text(formatPdfCurrency(row.marketPrice), marketColX, y + 5);
        y += 7;
      });

      // Methodology note
      y += 6;
      pdf.setTextColor(100, 116, 139); // slate-500
      pdf.setFontSize(7.5);
      pdf.setFont("helvetica", "normal");
      const conditionNote =
        data.condition === "Combined"
          ? "the last 3 real TCGPlayer sales (any condition)"
          : `the last 3 real TCGPlayer sales in ${data.condition} condition`;
      const lowListedNote =
        data.condition === "Combined"
          ? "the current lowest TCGPlayer listing from a Gold Star seller (English, ungraded), falling back to TCGPlayer's aggregate low price if no Gold Star listing is found"
          : `the current lowest TCGPlayer listing from a Gold Star seller in ${data.condition} condition (English, ungraded) — left blank for a card if no Gold Star seller lists it in that exact condition, rather than mixing in a different condition's price`;
      const methodologyText = [
        `Avg + Low Blend = average of (a) ${conditionNote} and (b) ${lowListedNote}.`,
        "Listed Median and Market Price are TCGPlayer's own reference prices, aggregated across all conditions and sellers (TCGPlayer does not publish these two split by condition or seller rating).",
        "Percentages scale each of the 3 totals from 120% down to 50%.",
      ];
      methodologyText.forEach((line, i) => {
        pdf.text(line, margin, y + i * 4);
      });

      // ========== CARD DETAILS PAGES ==========
      // Primero las cartas excluidas del reporte (sin venta real reciente:
      // el servidor ya las marcó con excludedFromReport porque contarían un
      // blendedValue contaminado) — necesitan revisión manual, así que
      // interesa verlas de entrada. Del resto, de más cara a más barata por
      // el Avg + Low Blend (la métrica principal del reporte).
      const cardDetailsCards = [...data.cards].sort((a, b) => {
        if (a.excludedFromReport !== b.excludedFromReport) {
          return a.excludedFromReport ? -1 : 1;
        }
        return (b.blendedValue ?? -Infinity) - (a.blendedValue ?? -Infinity);
      });
      // Las tablas de Breakdown solo listan cartas que SÍ cuentan para el
      // total (ver excludedFromReport) — así la suma de filas siempre
      // cuadra con el TOTAL impreso al final de cada tabla.
      const summaryCards = data.cards.filter((c) => !c.excludedFromReport);
      const cardsPerPage = 4;
      const cardImageWidth = 35;
      const cardImageHeight = 49;
      const maxRowsPerPage = 30;
      // Estimado de páginas totales: carátula + detalle por carta + 3 tablas
      // resumen (una por métrica), cada una paginada a maxRowsPerPage filas.
      const cardDetailPageCount = Math.ceil(data.cards.length / cardsPerPage);
      const summaryPagesPerMetric = Math.max(
        1,
        Math.ceil(summaryCards.length / maxRowsPerPage)
      );
      const totalPages =
        1 + cardDetailPageCount + summaryPagesPerMetric * 3;

      for (let i = 0; i < cardDetailsCards.length; i += cardsPerPage) {
        pdf.addPage();

        // Page header
        pdf.setFillColor(30, 41, 59);
        pdf.rect(0, 0, pageWidth, 25, "F");

        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(14);
        pdf.setFont("helvetica", "bold");
        pdf.text("Card Details", margin, 16);

        pdf.setFontSize(10);
        pdf.setFont("helvetica", "normal");
        const pageNum = Math.floor(i / cardsPerPage) + 2;
        pdf.text(
          `Page ${pageNum} of ${totalPages}`,
          pageWidth - margin - 30,
          16
        );

        y = 35;

        const pageCards = cardDetailsCards.slice(i, i + cardsPerPage);

        for (const card of pageCards) {
          // Card container
          pdf.setDrawColor(226, 232, 240); // slate-200
          pdf.setLineWidth(0.5);
          pdf.roundedRect(margin, y, contentWidth, 60, 2, 2, "S");

          // Card image - use cardSrc as cache key since cardCode can be duplicated
          const imgData = imageCache.get(card.cardSrc);
          if (imgData && imgData !== "error") {
            try {
              pdf.addImage(
                imgData,
                "JPEG",
                margin + 5,
                y + 5,
                cardImageWidth,
                cardImageHeight,
                undefined, // Let jsPDF auto-generate alias
                "NONE"
              );
            } catch {
              // Draw placeholder
              pdf.setFillColor(241, 245, 249);
              pdf.rect(margin + 5, y + 5, cardImageWidth, cardImageHeight, "F");
              pdf.setTextColor(148, 163, 184);
              pdf.setFontSize(8);
              pdf.text("No Image", margin + 10, y + 30);
            }
          } else {
            // Draw placeholder
            pdf.setFillColor(241, 245, 249);
            pdf.rect(margin + 5, y + 5, cardImageWidth, cardImageHeight, "F");
            pdf.setTextColor(148, 163, 184);
            pdf.setFontSize(8);
            pdf.text("No Image", margin + 10, y + 30);
          }

          // Card info
          const infoX = margin + cardImageWidth + 15;

          pdf.setTextColor(30, 41, 59);
          pdf.setFontSize(11);
          pdf.setFont("helvetica", "bold");
          const cardName =
            card.cardName.length > 35
              ? card.cardName.substring(0, 35) + "..."
              : card.cardName;
          pdf.text(cardName, infoX, y + 10);

          pdf.setFontSize(9);
          pdf.setFont("helvetica", "normal");
          pdf.setTextColor(71, 85, 105);
          pdf.text(`Code: ${card.cardCode}`, infoX, y + 17);

          // Precios de referencia crudos (los insumos de las 3 métricas + High Sale)
          const highSalePrice =
            card.lastSales && card.lastSales.length > 0
              ? Math.max(...card.lastSales.map((s) => s.purchasePrice))
              : null;

          const lowListedLabel =
            card.lowPrice === null
              ? "Low Listed"
              : card.lowPriceIsGoldSeller
                ? "Low Listed (Gold Seller)"
                : "Low Listed (aggregate)";
          pdf.setFontSize(7);
          pdf.setFont("helvetica", "normal");
          pdf.setTextColor(100, 116, 139);
          pdf.text(
            `${lowListedLabel}: ${formatCurrency(card.lowPrice)}   High Sale: ${formatCurrency(highSalePrice)}`,
            infoX,
            y + 23
          );
          pdf.text(
            `Listed Median: ${formatCurrency(card.midPrice)}   Market Price: ${formatCurrency(card.marketPrice)}`,
            infoX,
            y + 28
          );
          pdf.text(
            `Last Sale: ${
              card.lastSales?.[0]
                ? `${formatCurrency(card.lastSales[0].purchasePrice)} (${formatDate(
                    card.lastSales[0].orderDate
                  )})`
                : "N/A"
            }`,
            infoX,
            y + 33
          );

          // Sales history
          if (card.lastSales && card.lastSales.length > 0) {
            pdf.setFontSize(8);
            pdf.setTextColor(100, 116, 139);
            pdf.text("Recent Sales:", infoX, y + 40);

            let salesY = y + 45;
            card.lastSales.slice(0, 3).forEach((sale, idx) => {
              const saleDate = formatDate(sale.orderDate);
              const condition = sale.condition || "NM";
              const price = formatCurrency(sale.purchasePrice);
              pdf.setFontSize(7);
              pdf.text(
                `${idx + 1}. ${saleDate} - ${condition} - ${price}`,
                infoX,
                salesY
              );
              salesY += 5;
            });
          } else if (card.error) {
            pdf.setTextColor(239, 68, 68); // red-500
            pdf.setFontSize(8);
            pdf.text(`Error: ${card.error}`, infoX, y + 40);
          } else {
            pdf.setTextColor(148, 163, 184);
            pdf.setFontSize(8);
            pdf.text("No sales data available", infoX, y + 40);
          }

          // Cantidad × valor = subtotal, para cada una de las 3 métricas —
          // en una sola línea por métrica para que la cuenta se entienda de
          // un vistazo, en vez de columnas sueltas de "Value"/"Subtotal".
          const boxX = pageWidth - margin - 58;
          pdf.setFillColor(241, 245, 249);
          pdf.roundedRect(boxX - 3, y + 3, 61, 54, 2, 2, "F");

          pdf.setTextColor(30, 41, 59);
          pdf.setFontSize(9);
          pdf.setFont("helvetica", "bold");
          pdf.text(`Qty: ${card.quantity}`, boxX, y + 11);

          pdf.setDrawColor(203, 213, 225); // slate-300
          pdf.setLineWidth(0.3);
          pdf.line(boxX - 1, y + 14, boxX + 55, y + 14);

          if (card.excludedFromReport) {
            // Sin venta real reciente: no se muestra ningún subtotal para no
            // insinuar un valor calculado con datos parciales/contaminados.
            pdf.setTextColor(239, 68, 68); // red-500
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(8);
            pdf.text(tx("SIN PRECIO", "NO PRICE"), boxX, y + 24);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(7);
            pdf.text(tx("Fuera del reporte —", "Left out of report —"), boxX, y + 31);
            pdf.text(tx("sin venta real", "no actual"), boxX, y + 37);
            pdf.text(tx("reciente", "recent sale"), boxX, y + 43);
          } else {
            const metricRows: Array<{
              label: string;
              value: number | null;
              subtotal: number;
            }> = [
              { label: "Blend", value: card.blendedValue, subtotal: card.subtotalBlended },
              { label: "Median", value: card.midPrice, subtotal: card.subtotalMidPrice },
              { label: "Market", value: card.marketPrice, subtotal: card.subtotalMarketPrice },
            ];

            metricRows.forEach((row, idx) => {
              const rowY = y + 22 + idx * 11;
              pdf.setFont("helvetica", "normal");
              pdf.setFontSize(7);
              pdf.setTextColor(71, 85, 105);
              const prefix = `${row.label}: ${formatCurrency(row.value)} × ${card.quantity} = `;
              pdf.text(prefix, boxX, rowY);
              const prefixWidth = pdf.getTextWidth(prefix);

              pdf.setFont("helvetica", "bold");
              pdf.setFontSize(8);
              pdf.setTextColor(22, 163, 74); // green-600
              pdf.text(formatCurrency(row.subtotal), boxX + prefixWidth, rowY);
            });
          }

          y += 65;
        }
      }

      // ========== SUMMARY PAGES (una tabla completa por cada métrica) ==========
      const summaryTables: Array<{
        title: string;
        valueLabel: string;
        getValue: (c: (typeof data.cards)[number]) => number | null;
        getSubtotal: (c: (typeof data.cards)[number]) => number;
        total: number;
      }> = [
        {
          title: "Breakdown — Avg + Low Blend",
          valueLabel: "Blend",
          getValue: (c) => c.blendedValue,
          getSubtotal: (c) => c.subtotalBlended,
          total: data.totalBlended,
        },
        {
          title: "Breakdown — Listed Median",
          valueLabel: "Median",
          getValue: (c) => c.midPrice,
          getSubtotal: (c) => c.subtotalMidPrice,
          total: data.totalMidPrice,
        },
        {
          title: "Breakdown — Market Price",
          valueLabel: "Market",
          getValue: (c) => c.marketPrice,
          getSubtotal: (c) => c.subtotalMarketPrice,
          total: data.totalMarketPrice,
        },
      ];

      const drawSummaryHeader = (headerY: number, valueLabel: string) => {
        pdf.setFillColor(241, 245, 249);
        pdf.rect(margin, headerY, contentWidth, 10, "F");

        pdf.setTextColor(71, 85, 105);
        pdf.setFontSize(9);
        pdf.setFont("helvetica", "bold");
        pdf.text("Code", margin + 3, headerY + 7);
        pdf.text("Name", margin + 35, headerY + 7);
        pdf.text("Qty", margin + 110, headerY + 7);
        pdf.text(valueLabel, margin + 125, headerY + 7);
        pdf.text("Subtotal", margin + 150, headerY + 7);
      };

      for (const table of summaryTables) {
        pdf.addPage();

        pdf.setFillColor(30, 41, 59);
        pdf.rect(0, 0, pageWidth, 25, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(14);
        pdf.setFont("helvetica", "bold");
        pdf.text(table.title, margin, 16);

        y = 35;
        drawSummaryHeader(y, table.valueLabel);
        y += 12;

        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);

        let rowCount = 0;

        for (const card of summaryCards) {
          if (rowCount >= maxRowsPerPage && rowCount > 0) {
            pdf.addPage();
            y = 15;
            rowCount = 0;

            drawSummaryHeader(y, table.valueLabel);
            y += 12;
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(8);
          }

          // Alternate row background
          if (rowCount % 2 === 0) {
            pdf.setFillColor(248, 250, 252); // slate-50
            pdf.rect(margin, y - 3, contentWidth, 7, "F");
          }

          pdf.setTextColor(30, 41, 59);
          pdf.text(card.cardCode, margin + 3, y);

          const shortName =
            card.cardName.length > 40
              ? card.cardName.substring(0, 40) + "..."
              : card.cardName;
          pdf.text(shortName, margin + 35, y);

          pdf.text(String(card.quantity), margin + 113, y);
          pdf.text(formatCurrency(table.getValue(card)), margin + 125, y);

          pdf.setTextColor(22, 163, 74);
          pdf.text(formatCurrency(table.getSubtotal(card)), margin + 150, y);
          pdf.setTextColor(30, 41, 59);

          y += 7;
          rowCount++;
        }

        // Final total for this metric
        y += 10;
        pdf.setDrawColor(30, 41, 59);
        pdf.setLineWidth(1);
        pdf.line(margin, y, margin + contentWidth, y);

        y += 10;
        pdf.setTextColor(30, 41, 59);
        pdf.setFontSize(12);
        pdf.setFont("helvetica", "bold");
        pdf.text(`TOTAL (${table.valueLabel}):`, margin + 90, y);
        pdf.setTextColor(22, 163, 74);
        pdf.setFontSize(14);
        pdf.text(formatPdfCurrency(table.total), margin + 150, y);
      }

      // 5. Generate blob
      const blob = pdf.output("blob");
      const url = URL.createObjectURL(blob);

      setPdfBlob(blob);
      setPdfUrl(url);
      setStatus("ready");
      setProgress({
        current: 1,
        total: 1,
        message: "Report ready!",
        phase: "pdf",
      });
    } catch (err: any) {
      console.error("Error generating report:", err);
      setStatus("error");
      setError(err.message || "Unknown error occurred");
      showErrorToast(err.message || "Error generating report");
    }
  }, [listId, loadImageWithProxy, selectedCondition, tx]);

  // Download PDF
  const downloadPDF = useCallback(() => {
    if (!pdfBlob) return;

    const link = document.createElement("a");
    link.href = URL.createObjectURL(pdfBlob);
    const safeName = listName.replace(/[^a-z0-9]/gi, "-").toLowerCase();
    const safeCondition = selectedCondition.replace(/[^a-z0-9]/gi, "-").toLowerCase();
    link.download = `collection-report-${safeName}-${safeCondition}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showSuccessToast("Report downloaded!");
  }, [pdfBlob, listName, selectedCondition]);

  // Reset state
  const resetState = useCallback(() => {
    setStatus("idle");
    setReportData(null);
    setError(null);
    setPdfBlob(null);
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(null);
  }, [pdfUrl]);

  const isLoading = status === "fetching" || status === "generating";

  const conditionLabel = (value: ReportConditionFilter) =>
    value === "Combined" ? "Combined (all conditions)" : value;

  // Content shared between mobile and desktop
  const content = (
    <div className="flex flex-col gap-5">
      {/* Lista */}
      <div className="flex min-w-0 items-center gap-2 self-start rounded-oh-badge bg-oh-muted px-3 py-1.5">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-oh-subtle">List</span>
        <span className="min-w-0 truncate text-sm font-semibold text-oh-ink">{listName}</span>
      </div>

      {/* Idle state */}
      {status === "idle" && (
        <div className="oh-rise flex flex-col gap-5 md:grid md:grid-cols-[1fr_1.1fr] md:items-start md:gap-8">
          <div className="flex flex-col gap-3">
            <span className="flex h-14 w-14 items-center justify-center rounded-oh-card bg-oh-gold-soft text-oh-gold-ink">
              <DollarSign className="h-7 w-7" aria-hidden />
            </span>
            <h3 className="font-oh-display text-2xl leading-tight text-oh-ink">
              {tx("Reporte de valor", "Value report")}
            </h3>
            <p className="text-[15px] leading-relaxed text-oh-subtle">
              {tx(
                "Un PDF con 3 precios de referencia por carta (mezcla de ventas recientes, Listed Median y Market Price) y una tabla del 120%\u00a0→\u00a050% para toda la carpeta.",
                "A PDF with 3 reference prices per card (a blend of recent sales, Listed Median and Market Price) and a 120%\u00a0→\u00a050% table for the whole folder."
              )}
            </p>
          </div>

          {/* Condition selector */}
          <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4">
            <span className="text-xs font-semibold text-oh-subtle">
              {tx("Condición de las ventas (promedio de ventas recientes)", "Sales condition (average of recent sales)")}
            </span>
            <Segmented<ReportConditionFilter>
              ariaLabel={tx("Condición de las ventas", "Sales condition")}
              value={selectedCondition}
              onChange={setSelectedCondition}
              full
              size="sm"
              options={CONDITION_OPTIONS.map((opt) => ({
                value: opt.value,
                label: lang === "en" ? CONDITION_LABELS_EN[opt.value] : opt.label,
              }))}
            />
            <p className="text-xs leading-relaxed text-oh-subtle">
              {tx(
                "Filtra el promedio de ventas recientes y el precio «Low Listed» (solo vendedores Gold Star, calificación ≥ 99.5 %) que usa «Avg + Low Blend». Con Near Mint o Lightly Played, una carta sin vendedor Gold Star en esa condición sale «N/A» en vez de mezclar el precio de otra condición. Listed Median y Market Price siempre son el total de TCGPlayer (todas las condiciones y vendedores).",
                "Filters the average of recent sales and the “Low Listed” price (Gold Star sellers only, rating ≥ 99.5%) used by “Avg + Low Blend”. With Near Mint or Lightly Played, a card with no Gold Star seller in that condition shows “N/A” instead of mixing in another condition's price. Listed Median and Market Price are always TCGPlayer's total (all conditions and sellers)."
              )}
            </p>
          </div>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="oh-fade flex flex-col items-center gap-4 py-8 text-center" aria-live="polite">
          <span className="flex h-14 w-14 items-center justify-center rounded-oh-card bg-oh-gold-soft text-oh-gold-ink">
            <Loader2 className="h-7 w-7 animate-spin" aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <h3 className="font-oh-display text-2xl leading-tight text-oh-ink">
              {status === "fetching"
                ? tx("Leyendo ventas…", "Reading sales…")
                : tx("Armando el PDF…", "Building the PDF…")}
            </h3>
            <p className="text-sm text-oh-subtle">{progress.message}</p>
          </div>
          {progress.total > 0 && progress.phase !== "fetching" && (
            <div className="flex w-full max-w-sm flex-col gap-2">
              <div
                className="h-2 overflow-hidden rounded-full bg-oh-muted"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={progress.total}
                aria-valuenow={progress.current}
              >
                <div
                  className="h-full rounded-full bg-oh-gold transition-all duration-300"
                  style={{
                    width: `${(progress.current / progress.total) * 100}%`,
                  }}
                />
              </div>
              <p className="font-oh-mono text-xs tabular-nums text-oh-subtle">
                {progress.current} / {progress.total}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Ready state */}
      {status === "ready" && reportData && (
        <div className="oh-rise flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-oh-card bg-oh-ok-soft text-oh-ok">
              <Check className="h-6 w-6" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="font-oh-display text-2xl leading-tight text-oh-ink">
                {tx("¡Reporte listo!", "Report ready!")}
              </h3>
              <Badge tone="gold" className="self-start">
                {conditionLabel(reportData.condition)}
              </Badge>
            </div>
          </div>

          {/* Quick stats */}
          <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {[
              { label: tx("Cartas", "Cards"), value: String(reportData.totalQuantity), gold: false },
              { label: "Avg + Low Blend", value: formatCurrency(reportData.totalBlended), gold: true },
              { label: "Listed Median", value: formatCurrency(reportData.totalMidPrice), gold: true },
              { label: "Market Price", value: formatCurrency(reportData.totalMarketPrice), gold: true },
            ].map((stat, index) => (
              <div
                key={stat.label}
                className="oh-rise flex flex-col gap-1 rounded-oh-card border border-oh-border bg-oh-surface p-3.5"
                style={{ "--i": index } as React.CSSProperties}
              >
                <dt className="text-xs text-oh-subtle">{stat.label}</dt>
                <dd
                  className={`font-oh-mono text-lg font-semibold tabular-nums ${
                    stat.gold ? "text-oh-gold-ink" : "text-oh-ink"
                  }`}
                >
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-oh-subtle">
            {tx(
              "La tabla completa del 120%\u00a0→\u00a050% va en la portada del PDF.",
              "The full 120%\u00a0→\u00a050% table is on the PDF's cover page."
            )}
          </p>
        </div>
      )}

      {/* Error state */}
      {status === "error" && (
        <div className="oh-rise flex flex-col items-center gap-3 py-8 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-oh-card bg-oh-live-soft text-oh-live">
            <AlertCircle className="h-7 w-7" aria-hidden />
          </span>
          <h3 className="font-oh-display text-2xl leading-tight text-oh-ink">Error</h3>
          <p className="max-w-sm text-sm text-oh-live">
            {error || tx("No se pudo armar el reporte.", "Couldn't build the report.")}
          </p>
        </div>
      )}
    </div>
  );

  // Botón principal abajo (fijo en la hoja / pie del diálogo), según el estado.
  const footer =
    status === "idle" ? (
      <div className="flex flex-col gap-2">
        <Button size="lg" block onClick={generateReport}>
          <FileDown className="h-5 w-5" aria-hidden />
          {tx("Generar reporte", "Generate report")}
        </Button>
        <p className="text-center text-xs text-oh-subtle">
          {tx("Puede tardar un poco según cuántas cartas tenga la carpeta.", "It may take a while depending on how many cards the folder has.")}
        </p>
      </div>
    ) : status === "ready" && reportData ? (
      <div className="flex flex-col gap-1 md:flex-row-reverse md:items-center md:gap-3">
        <Button size="lg" block onClick={downloadPDF} className="md:w-auto md:flex-1">
          <FileDown className="h-5 w-5" aria-hidden />
          {tx("Descargar PDF", "Download PDF")}
        </Button>
        <Button variant="ghost" onClick={resetState} className="text-oh-subtle">
          {tx("Generar otra vez", "Generate again")}
        </Button>
      </div>
    ) : status === "error" ? (
      <Button size="lg" block onClick={generateReport}>
        {tx("Intentar de nuevo", "Try again")}
      </Button>
    ) : undefined;

  const onOpenChange = (open: boolean) => {
    if (!open) handleClose();
  };

  // Celular: hoja de pantalla completa. Escritorio: diálogo grande.
  if (isMobile) {
    return (
      <Sheet
        open={isOpen}
        onOpenChange={onOpenChange}
        title={tx("Reporte de la carpeta", "Folder report")}
        footer={footer}
        full
      >
        {content}
      </Sheet>
    );
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={onOpenChange}
      title={tx("Reporte de la carpeta", "Folder report")}
      footer={footer}
      size="lg"
    >
      {content}
    </Dialog>
  );
};

export default CollectionReportDrawer;
