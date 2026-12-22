"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as RD from "@radix-ui/react-dialog";
import {
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Download,
  FileCheck2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  TriangleAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, DisplayTitle, IconButton, Segmented } from "@/components/oh";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { usePrintQueueStore, type PrintLanguage } from "@/store/printQueueStore";
import { useProxyPrintStore, type ProxyPrintCard } from "@/store/proxyPrintStore";
import {
  CARD_SIZES,
  LIMITS,
  PAPERS,
  SAFE_MARGIN_MM,
  computeSheetLayout,
  formatMm,
  sheetsFor,
  type CardSizeId,
  type CutGuides,
  type PaperId,
} from "@/lib/print/proxyLayout";
import { preparePrintImages, printImageKey } from "@/lib/print/generateProxySheetPdf";
import {
  buildCalibrationPdf,
  buildProxyPdf,
  canPrintDirectly,
  downloadBlob,
  printBlob,
} from "@/lib/print/proxyPdf";
import { SheetPreview, type PreviewCard } from "./SheetPreview";

/**
 * Diálogo de impresión de proxies (dueño 2026-12-22, inspirado en lo que pidió un cliente con una Epson ET-8500):
 * vista previa REAL de la hoja + ajustes que se guardan en el navegador (posición, espacio, escala, líneas de corte,
 * papel, tamaño) + PDF de verdad y hoja de prueba. Escritorio: hoja a la izquierda, ajustes a la derecha.
 * Celular: hoja arriba, ajustes abajo y «Descargar PDF» fijo.
 */

/** Imágenes ya preparadas (se conservan mientras la pestaña siga abierta: volver a generar es instantáneo). */
const imageCache = new Map<string, string | null>();
const MAX_CACHED = 240;

type Busy = { kind: "pdf" | "print" | "test"; done: number; total: number } | null;

export default function ProxyPrintDialog({
  open,
  onOpenChange,
  cards,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: ProxyPrintCard[];
}) {
  const settings = useProxyPrintStore((state) => state.settings);
  const update = useProxyPrintStore((state) => state.update);
  const reset = useProxyPrintStore((state) => state.reset);
  const language = usePrintQueueStore((state) => state.printLanguage);
  const setLanguage = usePrintQueueStore((state) => state.setPrintLanguage);
  const layout = useMemo(() => computeSheetLayout(settings), [settings]);

  // Cada copia en orden (4 copias = 4 lugares).
  const copies = useMemo(
    () => cards.flatMap((card) => Array.from({ length: Math.max(0, card.quantity) }, () => card)),
    [cards],
  );
  const totalSheets = Math.max(1, sheetsFor(copies.length, layout.perPage));
  const [pageIndex, setPageIndex] = useState(0);
  useEffect(() => {
    if (pageIndex > totalSheets - 1) setPageIndex(totalSheets - 1);
  }, [pageIndex, totalSheets]);

  const previewCards: PreviewCard[] = useMemo(
    () =>
      copies
        .slice(pageIndex * layout.perPage, (pageIndex + 1) * layout.perPage)
        .map((card, index) => ({
          key: `${card.cardId}-${index}`,
          src: getOptimizedImageUrl(card.src, "small"),
          name: card.name,
        })),
    [copies, pageIndex, layout.perPage],
  );

  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  // Solo en el navegador (el servidor no sabe qué navegador es).
  const [directPrint, setDirectPrint] = useState(false);
  useEffect(() => {
    setDirectPrint(canPrintDirectly());
  }, []);

  // Mover nunca saca las cartas de la hoja (llegan hasta la orilla y ahí se detienen).
  const clampTo = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  const nudge = (dx: number, dy: number) =>
    update({
      offsetX: clampTo(settings.offsetX + dx, Math.min(settings.offsetX, layout.range.minX), Math.max(settings.offsetX, layout.range.maxX)),
      offsetY: clampTo(settings.offsetY + dy, Math.min(settings.offsetY, layout.range.minY), Math.max(settings.offsetY, layout.range.maxY)),
    });

  const fileName = () => {
    const today = new Date().toISOString().slice(0, 10);
    return `proxies-ohara-${today}.pdf`;
  };

  const generate = async (kind: "pdf" | "print") => {
    if (!copies.length || busy) return;
    setError(null);
    setBusy({ kind, done: 0, total: 1 });
    try {
      if (imageCache.size > MAX_CACHED) imageCache.clear();
      await preparePrintImages(cards, language, {
        cache: imageCache,
        onProgress: (done, total) => setBusy({ kind, done, total }),
      });
      const slots = copies.map((card) => ({
        imageKey: printImageKey(card.cardId, language),
        name: card.name,
        code: card.code,
      }));
      const blob = await buildProxyPdf(slots, imageCache, settings);
      if (kind === "print") printBlob(blob, fileName());
      else downloadBlob(blob, fileName());
    } catch (err) {
      console.error("Error al generar el PDF de proxies:", err);
      setError("No se pudo generar el PDF. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setBusy(null);
    }
  };

  const testSheet = async () => {
    if (busy) return;
    setBusy({ kind: "test", done: 0, total: 1 });
    try {
      downloadBlob(await buildCalibrationPdf(settings), "hoja-de-prueba-ohara.pdf");
    } catch (err) {
      console.error(err);
      setError("No se pudo generar la hoja de prueba.");
    } finally {
      setBusy(null);
    }
  };

  const { margins } = layout;
  // Va en el renglón de abajo de la hoja (alto fijo): si fuera en el pie, al salir y quitarse movía toda la vista.
  const warn = layout.issues.offPage
    ? "Hay cartas fuera de la hoja: se cortarían. Muévelas hacia el centro."
    : layout.issues.tight.length
      ? `En rojo: a menos de ${SAFE_MARGIN_MM} mm de la orilla. Muchas impresoras no imprimen tan pegado.`
      : null;

  const progress = busy && busy.kind !== "test" ? Math.round((busy.done / Math.max(1, busy.total)) * 100) : 0;
  const busyLabel = busy
    ? busy.done < busy.total
      ? `Preparando ${busy.done}/${busy.total}…`
      : "Armando el PDF…"
    : null;

  const preview = (
    <div className="flex h-full min-h-0 flex-col items-center gap-3">
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <SheetPreview layout={layout} cards={previewCards} guides={settings.guides} onNudge={nudge} />
      </div>
      <div className="flex h-9 w-full shrink-0 items-center justify-between gap-2">
        {warn ? (
          <p
            role="status"
            className="flex min-w-0 items-center gap-1.5 text-xs font-medium leading-snug text-oh-warn animate-in fade-in duration-200 motion-reduce:animate-none"
          >
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
            <span className="line-clamp-2">{warn}</span>
          </p>
        ) : (
          <span className="line-clamp-2 text-xs text-oh-subtle">
            <span className="hidden md:inline">Arrastra las cartas o usa las flechas · </span>
            {PAPERS[settings.paper].label} · {CARD_SIZES[settings.cardSize].detail}
          </span>
        )}
        {totalSheets > 1 ? (
          <div className="flex items-center gap-1">
            <IconButton
              aria-label="Hoja anterior"
              size="sm"
              tone="ghost"
              disabled={pageIndex === 0}
              onClick={() => setPageIndex((value) => Math.max(0, value - 1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </IconButton>
            <span className="min-w-[4.5rem] text-center font-oh-mono text-xs font-semibold tabular-nums text-oh-ink">
              Hoja {pageIndex + 1} de {totalSheets}
            </span>
            <IconButton
              aria-label="Hoja siguiente"
              size="sm"
              tone="ghost"
              disabled={pageIndex >= totalSheets - 1}
              onClick={() => setPageIndex((value) => Math.min(totalSheets - 1, value + 1))}
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </IconButton>
          </div>
        ) : null}
      </div>
    </div>
  );

  const settingsPanel = (
    <div className="flex flex-col gap-6">
      <Section title="Idioma de las cartas">
        <Segmented<PrintLanguage>
          ariaLabel="Idioma de las cartas impresas"
          full
          value={language}
          onChange={setLanguage}
          options={[
            { value: "en", label: "English" },
            { value: "es", label: "Español" },
          ]}
        />
      </Section>

      <Section title="Hoja">
        <Segmented<PaperId>
          ariaLabel="Tamaño del papel"
          full
          value={settings.paper}
          onChange={(paper) => update({ paper })}
          options={(Object.keys(PAPERS) as PaperId[]).map((id) => ({
            value: id,
            label: <TwoLine title={PAPERS[id].label} detail={PAPERS[id].detail} />,
          }))}
          className="[&>button]:h-auto [&>button]:py-1.5"
        />
        <Segmented<"3" | "2">
          ariaLabel="Cartas por hoja"
          full
          value={String(settings.rows) as "3" | "2"}
          onChange={(rows) => update({ rows: rows === "2" ? 2 : 3 })}
          options={[
            { value: "3", label: <TwoLine title="9 por hoja" detail="3 × 3" /> },
            { value: "2", label: <TwoLine title="6 por hoja" detail="3 × 2 · más margen" /> },
          ]}
          className="[&>button]:h-auto [&>button]:py-1.5"
        />
      </Section>

      <Section title="Tamaño de la carta">
        <Segmented<CardSizeId>
          ariaLabel="Tamaño de la carta"
          full
          value={settings.cardSize}
          onChange={(cardSize) => update({ cardSize })}
          options={(Object.keys(CARD_SIZES) as CardSizeId[]).map((id) => ({
            value: id,
            label: <TwoLine title={CARD_SIZES[id].label} detail={CARD_SIZES[id].detail} />,
          }))}
          className="[&>button]:h-auto [&>button]:py-1.5"
        />
      </Section>

      <Section
        title="Posición en la hoja"
        hint="¿Tu impresora no imprime hasta abajo (bandeja trasera o alimentación manual)? Sube las cartas."
      >
        <div className="grid grid-cols-2 gap-2">
          <Nudger
            label="Arriba / abajo"
            value={settings.offsetY}
            describe={(v) => (v < 0 ? ["más arriba", formatMm(-v)] : v > 0 ? ["más abajo", formatMm(v)] : ["centrada", "0 mm"])}
            minusIcon={<ArrowUp className="h-4 w-4" aria-hidden />}
            plusIcon={<ArrowDown className="h-4 w-4" aria-hidden />}
            minusLabel="Subir 0.5 mm"
            plusLabel="Bajar 0.5 mm"
            onStep={(delta) => nudge(0, delta)}
          />
          <Nudger
            label="Izquierda / derecha"
            value={settings.offsetX}
            describe={(v) => (v < 0 ? ["a la izquierda", formatMm(-v)] : v > 0 ? ["a la derecha", formatMm(v)] : ["centrada", "0 mm"])}
            minusIcon={<ArrowLeft className="h-4 w-4" aria-hidden />}
            plusIcon={<ArrowRight className="h-4 w-4" aria-hidden />}
            minusLabel="A la izquierda 0.5 mm"
            plusLabel="A la derecha 0.5 mm"
            onStep={(delta) => nudge(delta, 0)}
          />
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <QuickButton
            onClick={() => update({ offsetY: layout.range.minY + SAFE_MARGIN_MM + 1 })}
            icon={<AlignVerticalJustifyStart className="h-4 w-4" aria-hidden />}
          >
            Espacio abajo
          </QuickButton>
          <QuickButton
            onClick={() => update({ offsetX: 0, offsetY: 0 })}
            icon={<Crosshair className="h-4 w-4" aria-hidden />}
          >
            Centrar
          </QuickButton>
          <QuickButton
            onClick={() => update({ offsetY: layout.range.maxY - SAFE_MARGIN_MM - 1 })}
            icon={<AlignVerticalJustifyEnd className="h-4 w-4" aria-hidden />}
          >
            Espacio arriba
          </QuickButton>
        </div>
        <MarginsReadout margins={margins} tight={layout.issues.tight} />
      </Section>

      <Section title="Espacio entre cartas" hint="0 mm = pegadas: un solo corte entre carta y carta.">
        <Stepper
          ariaLabel="Espacio entre cartas"
          value={settings.gap}
          step={0.5}
          min={LIMITS.gap.min}
          max={LIMITS.gap.max}
          format={formatMm}
          onChange={(gap) => update({ gap })}
        />
      </Section>

      <Section title="Líneas de corte" hint="Van en el margen, nunca encima del arte.">
        <Segmented<CutGuides>
          ariaLabel="Líneas de corte"
          full
          value={settings.guides}
          onChange={(guides) => update({ guides })}
          options={[
            { value: "none", label: "Ninguna" },
            { value: "corners", label: "Marcas" },
            { value: "lines", label: "Completas" },
          ]}
        />
      </Section>

      <Section
        title="Calibrar tu impresora"
        hint="Imprime la hoja de prueba en papel normal: con sus reglas ves cuánto no imprime tu impresora en cada orilla y si la carta mide lo que debe."
      >
        <Button variant="secondary" block onClick={testSheet} disabled={Boolean(busy)}>
          <FileCheck2 className="h-[18px] w-[18px]" aria-hidden />
          Descargar hoja de prueba
        </Button>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-oh-ink">Escala</span>
          <Stepper
            ariaLabel="Escala de impresión"
            value={settings.scale}
            step={0.5}
            min={LIMITS.scale.min}
            max={LIMITS.scale.max}
            format={(v) => `${v.toLocaleString("es-MX", { maximumFractionDigits: 1 })} %`}
            onChange={(scale) => update({ scale })}
          />
          <span className="text-xs leading-snug text-oh-subtle">
            Si la carta impresa mide {CARD_SIZES[settings.cardSize].width - 1} mm en vez de{" "}
            {CARD_SIZES[settings.cardSize].width}, súbela un poco.
          </span>
        </div>
      </Section>

      <Button variant="ghost" size="sm" onClick={reset} className="self-start text-oh-subtle">
        <RotateCcw className="h-4 w-4" aria-hidden />
        Volver a los ajustes de fábrica
      </Button>
    </div>
  );

  const summary = (
    <span className="font-oh-mono text-[13px] tabular-nums text-oh-subtle">
      {copies.length} {copies.length === 1 ? "carta" : "cartas"} · {totalSheets}{" "}
      {totalSheets === 1 ? "hoja" : "hojas"}
    </span>
  );

  const footer = (
    <div className="flex flex-col gap-2.5">
      {error ? (
        <p role="alert" className="rounded-oh-control bg-oh-live-soft px-3 py-2 text-[13px] text-oh-live">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <div className="hidden min-w-0 flex-1 md:block">{summary}</div>
        {directPrint ? (
          <Button
            variant="secondary"
            size="lg"
            onClick={() => generate("print")}
            disabled={!copies.length || Boolean(busy)}
            className="flex-1 md:flex-none"
          >
            <Printer className="h-[18px] w-[18px]" aria-hidden />
            {busy?.kind === "print" ? busyLabel : "Imprimir"}
          </Button>
        ) : null}
        <Button
          size="lg"
          onClick={() => generate("pdf")}
          disabled={!copies.length || Boolean(busy)}
          className="flex-[1.4] md:flex-none"
        >
          <Download className="h-[18px] w-[18px]" aria-hidden />
          {busy?.kind === "pdf" ? busyLabel : "Descargar PDF"}
        </Button>
      </div>
      <p className="text-center text-xs text-oh-subtle md:text-right">
        Al imprimir elige <strong className="font-semibold text-oh-ink">«Tamaño real»</strong> o{" "}
        <strong className="font-semibold text-oh-ink">100 %</strong>, nunca «Ajustar a la página».
      </p>
    </div>
  );

  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="oh-overlay fixed inset-0 z-[60] bg-black/45 backdrop-blur-[4px]" />
        <RD.Content
          aria-describedby={undefined}
          className={cn(
            "oh-panel fixed z-[60] flex flex-col overflow-hidden bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop outline-none",
            // Celular: pantalla completa. Escritorio: casi completa (la hoja necesita alto).
            "inset-0 md:inset-6 md:rounded-oh-modal md:border md:border-oh-border lg:inset-10",
          )}
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-oh-border px-4 py-3 md:px-6 md:py-4">
            <div className="flex min-w-0 flex-col">
              <RD.Title asChild>
                <DisplayTitle as="h2" className="text-[22px] md:text-[26px]">
                  Imprimir proxies
                </DisplayTitle>
              </RD.Title>
              <div className="md:hidden">{summary}</div>
            </div>
            <RD.Close asChild>
              <IconButton aria-label="Cerrar" tone="ghost">
                <X className="h-5 w-5" aria-hidden />
              </IconButton>
            </RD.Close>
          </header>

          {/* Celular: todo en una columna que se desliza. Escritorio: hoja | ajustes. */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
            <div className="shrink-0 bg-oh-bg px-4 py-4 md:min-h-0 md:flex-1 md:px-8 md:py-6">
              <div className="h-[46dvh] md:h-full">{preview}</div>
            </div>
            <aside
              aria-label="Ajustes de impresión"
              className="flex flex-col border-oh-border md:w-[380px] md:min-h-0 md:shrink-0 md:overflow-y-auto md:border-l lg:w-[400px]"
            >
              <div className="px-4 py-5 md:px-6">{settingsPanel}</div>
            </aside>
          </div>

          <footer className="oh-safe-b relative shrink-0 border-t border-oh-border bg-oh-raised px-4 pt-3 md:px-6">
            {/* Progreso sobre la raya del pie: no le cambia el alto (si no, la hoja brincaba). */}
            {busy && busy.kind !== "test" ? (
              <div className="absolute inset-x-0 -top-px h-1 overflow-hidden bg-oh-muted" aria-hidden>
                <div className="h-full bg-oh-gold transition-[width] duration-300" style={{ width: `${progress}%` }} />
              </div>
            ) : null}
            <div className="pb-3 md:pb-4">{footer}</div>
          </footer>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

/* ─────────────── piezas ─────────────── */

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-[15px] font-bold text-oh-heading">{title}</h3>
        {hint ? <p className="text-[13px] leading-snug text-oh-subtle">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function TwoLine({ title, detail }: { title: string; detail: string }) {
  return (
    <span className="flex flex-col items-center leading-tight">
      <span>{title}</span>
      <span className="font-oh-mono text-[11px] font-medium tabular-nums opacity-70">{detail}</span>
    </span>
  );
}

function QuickButton({ icon, children, onClick }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="oh-press inline-flex h-9 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-oh-control border border-oh-border-strong bg-oh-surface px-1.5 text-[12px] font-semibold text-oh-ink outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold"
    >
      <span className="shrink-0 text-oh-subtle">{icon}</span>
      {children}
    </button>
  );
}

/** Mover en un eje: [−] valor [+]; mantener apretado repite. */
function Nudger({
  label,
  value,
  describe,
  minusIcon,
  plusIcon,
  minusLabel,
  plusLabel,
  onStep,
}: {
  label: string;
  value: number;
  /** [qué pasa, cuánto]: «más arriba», «4 mm». */
  describe: (value: number) => [string, string];
  minusIcon: React.ReactNode;
  plusIcon: React.ReactNode;
  minusLabel: string;
  plusLabel: string;
  onStep: (delta: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-oh-card border border-oh-border bg-oh-surface p-2">
      <span className="px-1 text-xs font-semibold text-oh-subtle">{label}</span>
      <div className="flex items-center gap-1">
        <RepeatButton aria-label={minusLabel} onStep={() => onStep(-0.5)}>
          {minusIcon}
        </RepeatButton>
        <span aria-live="polite" className="flex min-w-0 flex-1 flex-col items-center leading-tight">
          <span className="font-oh-mono text-sm font-semibold tabular-nums text-oh-ink">{describe(value)[1]}</span>
          <span className="truncate text-[11px] text-oh-subtle">{describe(value)[0]}</span>
        </span>
        <RepeatButton aria-label={plusLabel} onStep={() => onStep(0.5)}>
          {plusIcon}
        </RepeatButton>
      </div>
    </div>
  );
}

function Stepper({
  ariaLabel,
  value,
  step,
  min,
  max,
  format,
  onChange,
}: {
  ariaLabel: string;
  value: number;
  step: number;
  min: number;
  max: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex items-center gap-1 rounded-oh-control border border-oh-border-strong bg-oh-surface p-1"
    >
      <RepeatButton aria-label={`Menos ${ariaLabel.toLowerCase()}`} disabled={value <= min} onStep={() => onChange(value - step)}>
        <Minus className="h-4 w-4" aria-hidden />
      </RepeatButton>
      <span aria-live="polite" className="flex-1 text-center font-oh-mono text-sm font-semibold tabular-nums text-oh-ink">
        {format(value)}
      </span>
      <RepeatButton aria-label={`Más ${ariaLabel.toLowerCase()}`} disabled={value >= max} onStep={() => onChange(value + step)}>
        <Plus className="h-4 w-4" aria-hidden />
      </RepeatButton>
    </div>
  );
}

/** Botón que repite mientras se mantiene apretado (ajustar 10 mm no son 20 clics). */
function RepeatButton({
  onStep,
  children,
  disabled,
  ...props
}: { onStep: () => void; children: React.ReactNode; disabled?: boolean; "aria-label": string }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(onStep);
  latest.current = onStep;
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const start = () => {
    stop();
    const tick = (delay: number) => {
      timer.current = setTimeout(() => {
        latest.current();
        tick(Math.max(45, delay * 0.8));
      }, delay);
    };
    tick(380);
  };
  return (
    <button
      type="button"
      disabled={disabled}
      {...props}
      onClick={() => latest.current()}
      onPointerDown={(event) => {
        if (event.button === 0) start();
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      className="oh-press flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function MarginsReadout({
  margins,
  tight,
}: {
  margins: { top: number; bottom: number; left: number; right: number };
  tight: Array<"top" | "bottom" | "left" | "right">;
}) {
  const items: Array<{ side: "top" | "bottom" | "left" | "right"; label: string }> = [
    { side: "top", label: "Arriba" },
    { side: "bottom", label: "Abajo" },
    { side: "left", label: "Izquierda" },
    { side: "right", label: "Derecha" },
  ];
  return (
    <dl className="grid grid-cols-4 gap-1 rounded-oh-card bg-oh-muted p-1">
      {items.map(({ side, label }) => {
        const bad = tight.includes(side);
        return (
          <div
            key={side}
            className={cn("flex flex-col items-center rounded-md px-1 py-1.5", bad ? "bg-oh-live-soft" : "bg-oh-surface")}
          >
            <dt className={cn("text-[11px] font-medium", bad ? "text-oh-live" : "text-oh-subtle")}>{label}</dt>
            <dd className={cn("font-oh-mono text-[13px] font-semibold tabular-nums", bad ? "text-oh-live" : "text-oh-ink")}>
              {formatMm(margins[side])}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
