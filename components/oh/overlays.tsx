"use client";

import { useRef, useState } from "react";
import * as RD from "@radix-ui/react-dialog";
import * as RP from "@radix-ui/react-popover";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useIsDesktop } from "@/components/oh/useMedia";
import { DisplayTitle } from "@/components/oh/primitives";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Lo que se ABRE (docs/DESIGN_NOIR_ORO.md §1): en celular una HOJA que sube desde abajo, en escritorio un
 * DIÁLOGO centrado (o un menú desplegable). `ResponsiveModal` / `ActionMenu` eligen solos al abrir.
 */

type ModalBaseProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Barra fija abajo (botón principal). */
  footer?: React.ReactNode;
  children?: React.ReactNode;
  /** El título solo para lectores de pantalla (la hoja ya muestra algo propio). */
  hideTitle?: boolean;
  className?: string;
};

/* ─────────────── Hoja (celular) ─────────────── */

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  footer,
  children,
  hideTitle,
  className,
  full,
}: ModalBaseProps & { full?: boolean }) {
  const { tx } = useI18n();
  // Deslizar hacia abajo desde el jalador o el encabezado para cerrar.
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const onPointerDown = (event: React.PointerEvent) => {
    // Sobre un botón (la ✕) no se arrastra: capturar el puntero le robaba el clic y la ✕ no cerraba.
    if ((event.target as HTMLElement).closest("button, a, input, select, textarea, [role='button']")) return;
    start.current = event.clientY;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (start.current === null) return;
    setDrag(Math.max(0, event.clientY - start.current));
  };
  const onPointerUp = () => {
    if (start.current === null) return;
    start.current = null;
    if (drag > 110) onOpenChange(false);
    setDrag(0);
  };

  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="oh-overlay fixed inset-0 z-50 bg-black/45 backdrop-blur-[3px]" />
        <RD.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn(
            "oh-sheet fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-oh-modal border border-b-0 border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop outline-none",
            full ? "h-[94dvh]" : "max-h-[90dvh]",
            className,
          )}
          style={drag ? { transform: `translateY(${drag}px)`, animation: "none", transition: "none" } : undefined}
        >
          <div
            className="flex shrink-0 cursor-grab touch-none flex-col gap-3 px-5 pb-3 pt-2.5"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <span aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-oh-border" />
            <div className={cn("flex items-start justify-between gap-3", hideTitle && "sr-only")}>
              <div className="flex min-w-0 flex-col gap-1">
                <RD.Title asChild>
                  <DisplayTitle as="h2" className="text-[26px]">
                    {title}
                  </DisplayTitle>
                </RD.Title>
                {description ? (
                  <RD.Description className="text-sm leading-relaxed text-oh-subtle">{description}</RD.Description>
                ) : null}
              </div>
              <RD.Close
                aria-label={tx("Cerrar", "Close")}
                className="oh-press -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control bg-oh-muted text-oh-ink"
              >
                <X className="h-[18px] w-[18px]" aria-hidden />
              </RD.Close>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
          {footer ? (
            <div className="oh-safe-b shrink-0 border-t border-oh-border bg-oh-raised px-5 pt-3">
              <div className="pb-3">{footer}</div>
            </div>
          ) : (
            <div className="oh-safe-b shrink-0" />
          )}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

/* ─────────────── Diálogo (escritorio) ─────────────── */

const DIALOG_SIZE = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" } as const;

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  footer,
  children,
  hideTitle,
  className,
  size = "md",
}: ModalBaseProps & { size?: keyof typeof DIALOG_SIZE }) {
  const { tx } = useI18n();
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="oh-overlay fixed inset-0 z-50 bg-black/40 backdrop-blur-[4px]" />
        <RD.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn(
            "oh-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[88vh] w-[calc(100%-3rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-oh-modal border border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop outline-none",
            DIALOG_SIZE[size],
            className,
          )}
        >
          <div className={cn("flex shrink-0 items-start justify-between gap-4 px-7 pb-4 pt-6", hideTitle && "sr-only")}>
            <div className="flex min-w-0 flex-col gap-1.5">
              <RD.Title asChild>
                <DisplayTitle as="h2" className="text-[28px]">
                  {title}
                </DisplayTitle>
              </RD.Title>
              {description ? (
                <RD.Description className="text-[15px] leading-relaxed text-oh-subtle">{description}</RD.Description>
              ) : null}
            </div>
            <RD.Close
              aria-label={tx("Cerrar", "Close")}
              className="oh-press -mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
            >
              <X className="h-5 w-5" aria-hidden />
            </RD.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-6">{children}</div>
          {footer ? <div className="shrink-0 border-t border-oh-border px-7 py-4">{footer}</div> : null}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

/* ─────────────── Uno u otro ─────────────── */

/** Hoja en celular, diálogo en escritorio. Los mismos datos para los dos. */
export function ResponsiveModal(
  props: ModalBaseProps & { size?: keyof typeof DIALOG_SIZE; fullOnMobile?: boolean },
) {
  const desktop = useIsDesktop();
  const { size, fullOnMobile, ...rest } = props;
  return desktop ? <Dialog {...rest} size={size} /> : <Sheet {...rest} full={fullOnMobile} />;
}

/* ─────────────── Menú de acciones (⋯) ─────────────── */

export type ActionItem = {
  label: React.ReactNode;
  icon?: React.ReactNode;
  onSelect: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
  hint?: React.ReactNode;
  /** Opción elegida (p. ej. el orden actual): palomita a la derecha. */
  selected?: boolean;
};

/**
 * Celular: hoja con filas grandes (56 px). Escritorio: menú desplegable junto al botón.
 * `trigger` debe ser un <button> (se usa con asChild).
 */
export function ActionMenu({
  trigger,
  title,
  items,
  align = "end",
}: {
  trigger: React.ReactElement;
  title: React.ReactNode;
  items: ActionItem[];
  align?: "start" | "end";
}) {
  const desktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  const run = (item: ActionItem) => {
    setOpen(false);
    item.onSelect();
  };

  if (desktop) {
    return (
      <RP.Root open={open} onOpenChange={setOpen}>
        <RP.Trigger asChild>{trigger}</RP.Trigger>
        <RP.Portal>
          <RP.Content
            align={align}
            sideOffset={8}
            className="oh-fade z-50 min-w-[220px] rounded-oh-card border border-oh-border bg-oh-raised p-1.5 font-oh-sans text-oh-ink shadow-oh-pop outline-none"
          >
            {items.map((item, index) => (
              <button
                key={index}
                type="button"
                disabled={item.disabled}
                onClick={() => run(item)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-oh-control px-3 py-2.5 text-left text-sm font-medium outline-none transition-colors hover:bg-oh-muted focus-visible:bg-oh-muted disabled:opacity-45",
                  item.tone === "danger" && "text-oh-live",
                  item.selected && "font-semibold text-oh-heading",
                )}
              >
                {item.icon ? <span className="flex h-5 w-5 items-center justify-center opacity-80">{item.icon}</span> : null}
                <span className="flex min-w-0 flex-1 flex-col">
                  {item.label}
                  {item.hint ? <span className="text-xs font-normal text-oh-subtle">{item.hint}</span> : null}
                </span>
                {item.selected ? <Check className="h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden /> : null}
              </button>
            ))}
          </RP.Content>
        </RP.Portal>
      </RP.Root>
    );
  }

  return (
    <>
      <span
        onClickCapture={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen(true);
        }}
        className="contents"
      >
        {trigger}
      </span>
      <Sheet open={open} onOpenChange={setOpen} title={title}>
        <div className="flex flex-col gap-1">
          {items.map((item, index) => (
            <button
              key={index}
              type="button"
              disabled={item.disabled}
              onClick={() => run(item)}
              className={cn(
                "oh-press flex min-h-14 w-full items-center gap-4 rounded-oh-control px-3 text-left text-base font-semibold hover:bg-oh-muted disabled:opacity-45",
                item.tone === "danger" && "text-oh-live",
                  item.selected && "font-semibold text-oh-heading",
              )}
            >
              {item.icon ? (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control bg-oh-muted">{item.icon}</span>
              ) : null}
              <span className="flex min-w-0 flex-1 flex-col">
                {item.label}
                {item.hint ? <span className="text-[13px] font-normal text-oh-subtle">{item.hint}</span> : null}
              </span>
              {item.selected ? <Check className="h-5 w-5 shrink-0 text-oh-gold-ink" aria-hidden /> : null}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
