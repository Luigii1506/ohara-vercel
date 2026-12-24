"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Printer, PrinterCheck } from "lucide-react";
import { SHOP_TZ } from "@/lib/time/shopZone";
import { SAMPLE_LABEL, labelContent, labelsHtml, type LabelAuto, type LabelPrintMode } from "@/lib/live-stream/orderLabel";
import { useLabelPrinter, type LabelPrinter } from "@/components/live-stream/labels/useLabelPrinter";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StudioBanner, StudioButton, StudioSegmented } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

/**
 * Botones de etiquetas de la fila: «Etiquetas» (imprimir las que faltan / toda la fila, ajustes y vista previa),
 * el botón de cada orden y el aviso de lo que se imprimió.
 */

/** Vista previa a escala con el MISMO documento que se imprime (2 × 1 in = 192 × 96 px CSS). */
function LabelPreview({ showPrice }: { showPrice: boolean }) {
  const html = useMemo(
    () => labelsHtml([labelContent({ ...SAMPLE_LABEL, createdAt: "2026-12-23T03:42:00.000Z" }, { showPrice }, SHOP_TZ)], { preview: true }),
    [showPrice]
  );
  const scale = 1.5;
  return (
    <div className="flex justify-center rounded-st bg-st-muted px-3 py-3">
      <div
        className="overflow-hidden rounded-[3px] bg-white shadow-st-xs ring-1 ring-black/10"
        style={{ width: 192 * scale, height: 96 * scale }}
      >
        <iframe
          title="Vista previa de la etiqueta"
          srcDoc={html}
          sandbox="allow-scripts"
          tabIndex={-1}
          className="pointer-events-none origin-top-left border-0"
          style={{ width: 192, height: 96, transform: `scale(${scale})` }}
        />
      </div>
    </div>
  );
}

const AUTO_HINT: Record<LabelAuto, string> = {
  off: "Solo cuando toques imprimir.",
  new: "Cada compra nueva sale en cuanto entra a la fila (con este panel abierto).",
  dispatch: "Sale al despachar (botón, pedal o teclado), con este panel abierto.",
};

function SettingRow({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-st-text">{label}</span>
        {children}
      </div>
      {hint ? <p className="text-[11px] leading-snug text-st-subtle">{hint}</p> : null}
    </div>
  );
}

/** «Etiquetas ▾»: imprimir varias + ajustes. */
export function LabelMenu({ queueIds }: { queueIds: number[] }) {
  const printer = useLabelPrinter();
  const [open, setOpen] = useState(false);
  if (!printer) return null;
  const { settings, setSettings, printed, busy, printOrders, printSample, testZebra } = printer;
  const missing = queueIds.filter((id) => !printed[id]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <StudioButton variant="secondary" size="sm" title="Imprimir etiquetas 2 × 1 in en la Zebra">
          <Printer className="h-3.5 w-3.5" />
          Etiquetas
          {missing.length ? (
            <span className="rounded bg-st-muted px-1 font-st-mono text-[11px] tabular-nums text-st-text">{missing.length}</span>
          ) : null}
          <ChevronDown className="h-3 w-3 text-st-subtle" />
        </StudioButton>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex max-h-[80dvh] w-[340px] flex-col gap-3 overflow-y-auto rounded-xl border-st-border p-3">
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] font-semibold text-st-ink">Etiquetas de la fila</span>
          <span className="text-[11px] text-st-subtle">Zebra · 2 × 1 in</span>
        </div>

        <LabelPreview showPrice={settings.showPrice} />

        <div className="flex flex-col gap-1.5">
          <StudioButton
            variant="primary"
            size="md"
            disabled={busy || !missing.length}
            onClick={() => {
              printOrders(missing);
              setOpen(false);
            }}
          >
            <Printer className="h-4 w-4" />
            {missing.length ? `Imprimir las que faltan (${missing.length})` : "Ya imprimiste toda la fila"}
          </StudioButton>
          <div className="grid grid-cols-2 gap-1.5">
            <StudioButton
              variant="secondary"
              size="sm"
              disabled={busy || !queueIds.length}
              onClick={() => {
                printOrders(queueIds);
                setOpen(false);
              }}
            >
              Toda la fila ({queueIds.length})
            </StudioButton>
            <StudioButton variant="secondary" size="sm" disabled={busy} onClick={() => void printSample()}>
              Imprimir prueba
            </StudioButton>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-st-border-soft pt-3">
          <SettingRow label="Imprimir sola" hint={AUTO_HINT[settings.auto]}>
            <StudioSegmented<LabelAuto>
              size="xs"
              value={settings.auto}
              onChange={(auto) => setSettings({ auto })}
              options={[
                { value: "off", label: "No" },
                { value: "new", label: "Al comprar" },
                { value: "dispatch", label: "Al despachar" },
              ]}
            />
          </SettingRow>

          <SettingRow label="Esquina de abajo">
            <StudioSegmented<"order" | "price">
              size="xs"
              value={settings.showPrice ? "price" : "order"}
              onChange={(value) => setSettings({ showPrice: value === "price" })}
              options={[
                { value: "order", label: "Nº de orden" },
                { value: "price", label: "Precio" },
              ]}
            />
          </SettingRow>

          <SettingRow
            label="Cómo imprimir"
            hint={
              settings.mode === "dialog" ? (
                <>
                  Sale la ventana de impresión. La primera vez: destino <b>ZD421</b> → Más ajustes → tamaño{" "}
                  <b>2 × 1 in</b>, márgenes <b>Ninguno</b>, escala <b>100</b>. Chrome lo recuerda.
                  {settings.auto !== "off" ? " Con «Imprimir sola» darás Enter en cada una: mejor «Zebra directo»." : ""}
                </>
              ) : (
                <>
                  Sin ventana, en un clic. Necesita <b>Zebra Browser Print</b> (gratis, de zebra.com) abierto en esta compu con
                  la ZD421 como predeterminada; la primera vez acepta el permiso.
                </>
              )
            }
          >
            <StudioSegmented<LabelPrintMode>
              size="xs"
              value={settings.mode}
              onChange={(mode) => setSettings({ mode })}
              options={[
                { value: "dialog", label: "Ventana" },
                { value: "zebra", label: "Zebra directo" },
              ]}
            />
          </SettingRow>

          {settings.mode === "zebra" ? (
            <SettingRow label="Resolución de la Zebra" hint="Viene en la etiqueta de abajo de la impresora (203 dpi es la más común).">
              <div className="flex items-center gap-1.5">
                <StudioSegmented<203 | 300>
                  size="xs"
                  value={settings.dpi}
                  onChange={(dpi) => setSettings({ dpi })}
                  options={[
                    { value: 203, label: "203 dpi" },
                    { value: 300, label: "300 dpi" },
                  ]}
                />
                <StudioButton variant="ghost" size="xs" onClick={() => void testZebra()}>
                  Probar
                </StudioButton>
              </div>
            </SettingRow>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Botón de imprimir de una orden (se pinta distinto si ya se imprimió en este navegador). */
export function OrderPrintButton({ orderId, username, className }: { orderId: number; username: string; className?: string }) {
  const printer = useLabelPrinter();
  if (!printer) return null;
  const done = Boolean(printer.printed[orderId]);
  const Icon = done ? PrinterCheck : Printer;
  return (
    <button
      type="button"
      onClick={() => printer.printOrders([orderId])}
      title={done ? "Ya la imprimiste · imprimir otra vez" : "Imprimir etiqueta"}
      aria-label={`Imprimir la etiqueta de ${username}`}
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 transition-colors",
        done
          ? "text-st-ok-ink ring-st-ok-line/70 hover:bg-st-ok-soft"
          : "text-st-subtle ring-st-border hover:bg-st-muted hover:text-st-ink",
        className
      )}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

/** Lo que pasó con la última impresión (se va solo si salió bien). */
export function LabelNoticeLine({ printer }: { printer: LabelPrinter }) {
  const { notice, setNotice } = printer;
  if (!notice) return null;
  if (notice.tone === "error") {
    return (
      <StudioBanner tone="danger" onDismiss={() => setNotice(null)}>
        {notice.text}
      </StudioBanner>
    );
  }
  return (
    <p className="flex items-center gap-1.5 px-1 text-xs font-medium text-st-ok-ink" role="status">
      <PrinterCheck className="h-3.5 w-3.5" /> {notice.text}
    </p>
  );
}
