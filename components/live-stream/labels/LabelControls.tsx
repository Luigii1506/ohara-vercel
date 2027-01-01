"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Printer, PrinterCheck } from "lucide-react";
import { SHOP_TZ } from "@/lib/time/shopZone";
import { labelContent, labelsHtml, sampleLabel, type LabelAuto, type LabelKind, type LabelPrintMode } from "@/lib/live-stream/orderLabel";
import { customerPrintedKey, useLabelPrinter, type LabelPrinter } from "@/components/live-stream/labels/useLabelPrinter";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StudioBanner, StudioButton, StudioSegmented } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

/**
 * Botones de etiquetas: «Etiquetas» (en la fila: imprimir las que faltan / toda la fila; en Clientes: solo prueba y
 * ajustes), el botón de cada orden o cliente y el aviso de lo que se imprimió.
 */

/** Vista previa a escala con el MISMO documento que se imprime (2 × 1 in = 192 × 96 px CSS). */
function LabelPreview({ kind }: { kind: LabelKind }) {
  const html = useMemo(
    () => labelsHtml([labelContent(sampleLabel(new Date("2026-12-23T03:42:00.000Z"), 5), SHOP_TZ, kind)], { preview: true }),
    [kind],
  );
  const scale = 1.5;
  return (
    <div className="flex justify-center rounded-st bg-st-muted px-3 py-3">
      <div
        className="overflow-hidden rounded-[3px] bg-white shadow-st-xs ring-1 ring-black/10"
        style={{ width: 192 * scale, height: 96 * scale }}
      >
        <iframe
          key={kind}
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

/** «Etiquetas ▾»: imprimir varias + ajustes. Sin `queueIds` (Clientes) = solo prueba y ajustes, sin «Imprimir sola». */
export function LabelMenu({ queueIds }: { queueIds?: number[] }) {
  const printer = useLabelPrinter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<LabelKind>("order");
  if (!printer) return null;
  const { settings, setSettings, printed, busy, printOrders, printSample, testZebra, autoFichas } = printer;
  const queue = queueIds ?? null;
  const missing = (queue ?? []).filter((id) => !printed[id]);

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
      <PopoverContent align="start" className="flex max-h-[min(80dvh,var(--radix-popover-content-available-height))] w-[340px] flex-col gap-3 overflow-y-auto rounded-xl border-st-border p-3">
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] font-semibold text-st-ink">{queue ? "Etiquetas de la fila" : "Etiquetas"}</span>
          <span className="text-[11px] text-st-subtle">Zebra · 2 × 1 in</span>
        </div>

        {queue ? (
          <StudioSegmented<LabelKind>
            size="xs"
            value={kind}
            onChange={setKind}
            options={[
              { value: "order", label: "Despacho" },
              { value: "ficha", label: "Ticket de fichas" },
            ]}
          />
        ) : null}
        <LabelPreview kind={queue ? kind : "order"} />

        {queue ? (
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
                disabled={busy || !queue.length}
                onClick={() => {
                  printOrders(queue);
                  setOpen(false);
                }}
              >
                Toda la fila ({queue.length})
              </StudioButton>
              <StudioButton variant="secondary" size="sm" disabled={busy} onClick={() => void printSample(kind)}>
                Imprimir prueba
              </StudioButton>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] leading-snug text-st-subtle">
              Toca la impresora de cualquier cliente: sale su @usuario, su nombre corto y la fecha y hora de ahora.
            </p>
            <StudioButton variant="secondary" size="sm" disabled={busy} onClick={() => void printSample()}>
              Imprimir prueba
            </StudioButton>
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-st-border-soft pt-3">
          {queue ? (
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
          ) : null}

          {queue ? (
            <SettingRow label="Ticket de fichas solo" hint={autoFichas ? "Cada compra que da fichas saca su ticket en cuanto llega (con este panel abierto)." : "Solo desde los ⋯ de la compra."}>
              <StudioSegmented<"si" | "no">
                size="xs"
                value={autoFichas ? "si" : "no"}
                onChange={(value) => setSettings({ fichas: value === "si" })}
                options={[
                  { value: "no", label: "No" },
                  { value: "si", label: "Al comprar" },
                ]}
              />
            </SettingRow>
          ) : null}

          <SettingRow
            label="Cómo imprimir"
            hint={
              settings.mode === "dialog" ? (
                <>
                  Sale la ventana de impresión. La primera vez: destino <b>ZD421</b> → Más ajustes → tamaño <b>2 × 1 in</b>, márgenes{" "}
                  <b>Ninguno</b>, escala <b>100</b>. Chrome lo recuerda.
                  {queue && (settings.auto !== "off" || autoFichas) ? " Lo que se imprime solo también la abre y le das Enter a cada una: mejor «Zebra directo»." : ""}
                </>
              ) : (
                <>
                  Sin ventana, en un clic. Necesita <b>Zebra Browser Print</b> (gratis, de zebra.com) abierto en esta compu con la ZD421
                  como predeterminada; la primera vez acepta el permiso.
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
        className,
      )}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

/**
 * Etiqueta de un cliente (Studio → Clientes): `icon` = botón redondo de la lista; `full` = «Etiqueta» + ▾ para
 * imprimir 2, 3 o 5 de una vez (en la ficha). Verde si ya se imprimió en este navegador.
 */
export function CustomerLabelButton({
  customerId,
  name,
  variant = "icon",
  className,
}: {
  customerId: number;
  name: string;
  variant?: "icon" | "full";
  className?: string;
}) {
  const printer = useLabelPrinter();
  const [open, setOpen] = useState(false);
  if (!printer) return null;
  const done = Boolean(printer.printed[customerPrintedKey(customerId)]);
  const Icon = done ? PrinterCheck : Printer;
  const title = done ? "Ya la imprimiste · imprimir otra vez" : "Imprimir su etiqueta (fecha y hora de ahora)";
  const print = (copies: number) => printer.printCustomers([customerId], copies);

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={(event) => {
          // Va dentro de un renglón que es link a la ficha.
          event.preventDefault();
          event.stopPropagation();
          print(1);
        }}
        title={title}
        aria-label={`Imprimir la etiqueta de ${name}`}
        className={cn(
          "grid h-8 w-8 shrink-0 place-items-center rounded-full ring-1 transition-colors",
          done
            ? "text-st-ok-ink ring-st-ok-line/70 hover:bg-st-ok-soft"
            : "text-st-subtle ring-st-border hover:bg-st-muted hover:text-st-ink",
          className,
        )}
      >
        <Icon className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div className={cn("inline-flex", className)}>
      <StudioButton variant="secondary" size="sm" title={title} className="rounded-r-none" onClick={() => print(1)}>
        <Icon className={cn("h-3.5 w-3.5", done && "text-st-ok-ink")} />
        Etiqueta
      </StudioButton>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <StudioButton variant="secondary" size="sm" className="-ml-px rounded-l-none px-1.5" aria-label="Imprimir varias">
            <ChevronDown className="h-3.5 w-3.5" />
          </StudioButton>
        </PopoverTrigger>
        <PopoverContent align="end" className="flex w-44 flex-col gap-1 rounded-xl border-st-border p-1.5">
          {[2, 3, 5].map((copies) => (
            <button
              key={copies}
              type="button"
              onClick={() => {
                print(copies);
                setOpen(false);
              }}
              className="rounded-st-sm px-2.5 py-1.5 text-left text-[13px] font-medium text-st-ink hover:bg-st-hover"
            >
              Imprimir {copies}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </div>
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
