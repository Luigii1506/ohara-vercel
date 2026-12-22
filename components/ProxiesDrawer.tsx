"use client";

import { useState, useCallback, useEffect } from "react";
import { X, Check, Printer, FileDown } from "lucide-react";
import { showSuccessToast, showErrorToast } from "@/lib/toastify";
import { Button, ResponsiveModal } from "@/components/oh";
import { useI18n } from "@/components/i18n/I18nProvider";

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

export interface ProxyCard {
  id: number;
  name: string;
  src: string;
  code?: string;
  quantity: number;
}

interface ProxiesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cards: ProxyCard[];
  deckName?: string;
}

type ProxiesStatus = "idle" | "loading" | "ready" | "error";

const ProxiesDrawer: React.FC<ProxiesDrawerProps> = ({
  isOpen,
  onClose,
  cards,
  deckName = "deck",
}) => {
  const [status, setStatus] = useState<ProxiesStatus>("idle");
  const { tx } = useI18n();
  const [progress, setProgress] = useState({ current: 0, total: 0, message: "" });
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);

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
    setStatus("idle");
    setProgress({ current: 0, total: 0, message: "" });
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
    }
    setPdfBlob(null);
    setPdfUrl(null);
    onClose();
  }, [pdfUrl, onClose]);

  // Load image with proxy support
  const loadImageWithProxy = useCallback(async (url: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();

      if (!url.startsWith("/api/proxy-image")) {
        img.crossOrigin = "anonymous";
      }

      const timeout = setTimeout(() => {
        img.src = "";
        reject(new Error("Timeout cargando imagen"));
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
            resolve(canvas.toDataURL("image/jpeg", 0.9));
          } else {
            reject(new Error("No se pudo obtener el contexto del canvas"));
          }
        } catch (error) {
          clearTimeout(timeout);
          reject(error);
        }
      };

      img.onerror = function () {
        clearTimeout(timeout);
        reject(new Error("Error cargando imagen"));
      };

      img.src = url;
    });
  }, []);

  // Generate PDF
  const generatePDF = useCallback(async () => {
    // Expand cards by quantity
    const expandedCards = cards.flatMap((card) =>
      Array(card.quantity).fill(card)
    );

    if (expandedCards.length === 0) {
      showErrorToast(tx("No hay cartas para imprimir", "There are no cards to print"));
      return;
    }

    setStatus("loading");
    setProgress({ current: 0, total: expandedCards.length, message: tx("Cargando jsPDF...", "Loading jsPDF...") });

    try {
      // Load jsPDF if not already loaded
      if (!window.jspdf) {
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
        document.head.appendChild(script);
        await new Promise<void>((resolve, reject) => {
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Error cargando jsPDF"));
        });
      }

      const { jsPDF } = window.jspdf;

      setProgress({ current: 0, total: expandedCards.length, message: tx("Cargando imágenes...", "Loading images...") });

      // Load all images
      const imageCache = new Map<number, string>();

      for (let i = 0; i < expandedCards.length; i++) {
        const card = expandedCards[i];
        const proxiedUrl = getProxiedImageUrl(card.src);

        try {
          const imgData = await loadImageWithProxy(proxiedUrl);
          imageCache.set(i, imgData);
        } catch (error) {
          console.warn(`Error cargando imagen ${i}:`, error);
          imageCache.set(i, "error");
        }

        setProgress({
          current: i + 1,
          total: expandedCards.length,
          message: tx(
            `Cargando imágenes... ${i + 1}/${expandedCards.length}`,
            `Loading images... ${i + 1}/${expandedCards.length}`,
          ),
        });
      }

      setProgress({ current: expandedCards.length, total: expandedCards.length, message: tx("Generando PDF...", "Creating PDF...") });

      // Create PDF
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: [210, 297],
        compress: false,
      });

      const cardWidth = 62;
      const cardHeight = 87;
      const gap = 1;
      const startX = 11;
      const startY = 10;
      const cardsPerPage = 9;

      const pages = [];
      for (let i = 0; i < expandedCards.length; i += cardsPerPage) {
        pages.push(expandedCards.slice(i, i + cardsPerPage));
      }

      const drawPlaceholder = (x: number, y: number, card: ProxyCard, globalIndex: number) => {
        pdf.setFillColor(245, 245, 245);
        pdf.rect(x, y, cardWidth, cardHeight, "F");
        pdf.setDrawColor(200, 200, 200);
        pdf.setLineWidth(0.5);
        pdf.rect(x, y, cardWidth, cardHeight, "S");

        pdf.setFontSize(10);
        pdf.setTextColor(100, 100, 100);
        const text = card.name || tx(`Carta ${globalIndex + 1}`, `Card ${globalIndex + 1}`);
        const lines = pdf.splitTextToSize(text, cardWidth - 10);
        pdf.text(lines, x + cardWidth / 2, y + cardHeight / 2 - lines.length * 2, { align: "center" });

        if (card.code) {
          pdf.setFontSize(8);
          pdf.setTextColor(150, 150, 150);
          pdf.text(card.code, x + cardWidth / 2, y + cardHeight / 2 + 10, { align: "center" });
        }

        pdf.setFontSize(7);
        pdf.setTextColor(200, 100, 100);
        pdf.text(tx("Error al cargar", "Failed to load"), x + cardWidth / 2, y + cardHeight - 5, { align: "center" });
      };

      for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
        if (pageIndex > 0) {
          pdf.addPage();
        }

        const pageCards = pages[pageIndex];

        for (let i = 0; i < pageCards.length; i++) {
          const card = pageCards[i];
          const globalIndex = pageIndex * cardsPerPage + i;
          const row = Math.floor(i / 3);
          const col = i % 3;

          const x = startX + col * (cardWidth + gap);
          const y = startY + row * (cardHeight + gap);

          const imgData = imageCache.get(globalIndex);

          if (imgData && imgData !== "error") {
            try {
              pdf.addImage(imgData, "JPEG", x, y, cardWidth, cardHeight, `card_${pageIndex}_${i}`, "NONE");
            } catch (error) {
              console.error(`Error agregando imagen al PDF:`, error);
              drawPlaceholder(x, y, card, globalIndex);
            }
          } else {
            drawPlaceholder(x, y, card, globalIndex);
          }
        }
      }

      // Generate blob
      const blob = pdf.output("blob");
      const url = URL.createObjectURL(blob);

      setPdfBlob(blob);
      setPdfUrl(url);
      setStatus("ready");
      setProgress({ current: expandedCards.length, total: expandedCards.length, message: tx("PDF listo!", "PDF ready!") });

    } catch (error) {
      console.error("Error generating PDF:", error);
      setStatus("error");
      setProgress({ current: 0, total: 0, message: tx("Error al generar el PDF", "Error creating the PDF") });
      showErrorToast(tx("Error al generar el PDF. Inténtalo de nuevo.", "Error creating the PDF. Please try again."));
    }
  }, [cards, loadImageWithProxy, tx]);

  // Download PDF
  const downloadPDF = useCallback(() => {
    if (!pdfBlob) return;

    const link = document.createElement("a");
    link.href = URL.createObjectURL(pdfBlob);
    link.download = `${deckName}-proxies.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showSuccessToast(tx("PDF descargado!", "PDF downloaded!"));
  }, [pdfBlob, deckName, tx]);

  // Print PDF
  const printPDF = useCallback(() => {
    if (!pdfUrl) return;

    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    iframe.src = pdfUrl;
    document.body.appendChild(iframe);

    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow?.print();
      }, 500);
    };
  }, [pdfUrl]);

  // Reset state
  const resetState = useCallback(() => {
    setStatus("idle");
    setPdfBlob(null);
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(null);
  }, [pdfUrl]);

  // Calculate total cards
  const totalCards = cards.reduce((sum, card) => sum + card.quantity, 0);

  const isLoading = status === "loading";

  const iconBubble = (tone: "gold" | "ok" | "live", icon: React.ReactNode) => (
    <span
      className={
        "mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-oh-card " +
        (tone === "gold"
          ? "bg-oh-gold-soft text-oh-gold-ink"
          : tone === "ok"
            ? "bg-oh-ok-soft text-oh-ok"
            : "bg-oh-live-soft text-oh-live")
      }
    >
      {icon}
    </span>
  );

  // Mismo contenido en celular (hoja que sube) y escritorio (diálogo centrado).
  const content = (
    <div className="flex flex-col gap-4">
      {/* Datos del mazo */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-8 min-w-0 items-center gap-1.5 rounded-oh-control bg-oh-muted px-3">
          <span className="text-xs font-semibold text-oh-subtle">{tx("Mazo", "Deck")}</span>
          <span className="max-w-[180px] truncate text-[13px] font-semibold text-oh-ink sm:max-w-none">
            {deckName}
          </span>
        </span>
        <span className="inline-flex h-8 items-center gap-1.5 rounded-oh-control bg-oh-muted px-3">
          <span className="text-xs font-semibold text-oh-subtle">{tx("Cartas", "Cards")}</span>
          <span className="font-oh-mono text-[13px] font-semibold tabular-nums text-oh-ink">
            {totalCards}
          </span>
        </span>
      </div>

      {/* Sin generar */}
      {status === "idle" && (
        <div className="oh-rise py-6 text-center">
          {iconBubble("gold", <Printer className="h-7 w-7" aria-hidden />)}
          <h3 className="mb-1.5 font-oh-display text-2xl text-oh-ink">{tx("PDF de proxies", "Proxy PDF")}</h3>
          <p className="block mx-auto mb-6 max-w-xs text-[15px] leading-relaxed text-oh-subtle">
            {tx(
              "Genera un PDF con todas las cartas listas para imprimir como proxies.",
              "Create a PDF with all the cards ready to print as proxies.",
            )}
          </p>
          <Button onClick={generatePDF} size="lg" block>
            <FileDown className="h-5 w-5" aria-hidden />
            {tx(`Generar PDF (${totalCards} cartas)`, `Create PDF (${totalCards} cards)`)}
          </Button>
        </div>
      )}

      {/* Generando */}
      {status === "loading" && (
        <div className="py-6 text-center">
          <div className="relative mx-auto mb-4 h-16 w-16">
            <div className="absolute inset-0 rounded-full border-4 border-oh-muted" />
            <div
              className="absolute inset-0 animate-spin rounded-full border-4 border-oh-gold"
              style={{ borderTopColor: "transparent", borderRightColor: "transparent" }}
            />
          </div>
          <h3 className="mb-1.5 font-oh-display text-2xl text-oh-ink">{tx("Generando PDF…", "Creating PDF…")}</h3>
          <p className="block mb-4 text-[15px] text-oh-subtle">{progress.message}</p>
          {progress.total > 0 && (
            <div className="mx-auto max-w-xs">
              <div className="h-2 overflow-hidden rounded-full bg-oh-muted">
                <div
                  className="h-full rounded-full bg-oh-gold transition-all duration-300"
                  style={{
                    width: `${(progress.current / progress.total) * 100}%`,
                  }}
                />
              </div>
              <p className="block mt-2 font-oh-mono text-xs tabular-nums text-oh-subtle">
                {progress.current} / {progress.total}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Listo: descargar / imprimir */}
      {status === "ready" && (
        <div className="oh-rise text-center">
          {/* Escritorio: vista previa del PDF */}
          {!isMobile && pdfUrl && (
            <div className="mb-4 overflow-hidden rounded-oh-card border border-oh-border bg-oh-muted">
              <iframe
                id="pdf-preview-iframe"
                src={pdfUrl}
                className="h-[400px] w-full"
                title={tx("Vista previa del PDF", "PDF preview")}
              />
            </div>
          )}

          {/* Celular: aviso de listo */}
          {isMobile && (
            <div className="py-4">
              {iconBubble("ok", <Check className="h-7 w-7" aria-hidden />)}
              <h3 className="mb-1.5 font-oh-display text-2xl text-oh-ink">{tx("¡PDF listo!", "PDF ready!")}</h3>
              <p className="block mb-6 text-[15px] text-oh-subtle">
                {tx(
                  "Tu PDF está listo. Descárgalo o imprímelo directamente.",
                  "Your PDF is ready. Download it or print it directly.",
                )}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2.5 md:flex-row-reverse">
            {/* Escritorio: imprimir primero (principal) */}
            {!isMobile && (
              <Button onClick={printPDF} size="lg" block className="md:flex-1">
                <Printer className="h-5 w-5" aria-hidden />
                {tx("Imprimir PDF", "Print PDF")}
              </Button>
            )}

            <Button
              onClick={downloadPDF}
              size="lg"
              block
              variant={isMobile ? "primary" : "secondary"}
              className="md:flex-1"
            >
              <FileDown className="h-5 w-5" aria-hidden />
              {tx("Descargar PDF", "Download PDF")}
            </Button>

            {/* Celular: imprimir después */}
            {isMobile && (
              <Button onClick={printPDF} size="lg" block variant="secondary">
                <Printer className="h-5 w-5" aria-hidden />
                {tx("Imprimir", "Print")}
              </Button>
            )}
          </div>

          <Button onClick={resetState} variant="ghost" block className="mt-2 text-oh-subtle">
            {tx("Generar de nuevo", "Create again")}
          </Button>
        </div>
      )}

      {/* Error */}
      {status === "error" && (
        <div className="oh-rise py-6 text-center">
          {iconBubble("live", <X className="h-7 w-7" aria-hidden />)}
          <h3 className="mb-1.5 font-oh-display text-2xl text-oh-ink">{tx("Algo salió mal", "Something went wrong")}</h3>
          <p className="block mb-6 text-[15px] text-oh-subtle">
            {tx("Hubo un error al generar el PDF. Inténtalo de nuevo.", "There was an error creating the PDF. Please try again.")}
          </p>
          <Button onClick={generatePDF} size="lg" block>
            {tx("Reintentar", "Retry")}
          </Button>
        </div>
      )}
    </div>
  );

  // Hoja en celular, diálogo en escritorio. Mientras genera no se puede cerrar.
  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isLoading) handleClose();
      }}
      title={tx("Generar proxies", "Create proxies")}
      size="lg"
    >
      {content}
    </ResponsiveModal>
  );
};

export default ProxiesDrawer;
