"use client";

import { ExternalLink } from "lucide-react";
import TcgplayerLogo from "@/components/Icons/TcgplayerLogo";
import { Eyebrow, Price, ResponsiveModal, useIsDesktop } from "@/components/oh";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";
import { CardStatusBadges, type CardSaleState } from "./CardStatusBadges";

/**
 * Visor de una carta de la carpeta (Noir & Oro). Celular: hoja que sube con la carta arriba y la compra abajo.
 * Escritorio: diálogo con la carta a la izquierda y precio + compra a la derecha.
 * `children` = el panel de venta (ClaimPanel), igual en los dos.
 */
export function CardViewer({
  open,
  onOpenChange,
  name,
  code,
  src,
  state,
  priceLabel,
  tcgUrl,
  stickyActions = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  code?: string | null;
  src: string;
  state?: CardSaleState;
  priceLabel: string | null;
  tcgUrl?: string | null;
  /** Celular: `children` (la compra) fijo abajo de la hoja, siempre a la vista (dueño 2026-12-22: comprar es lo más
   *  importante; antes «Agregar al carrito» quedaba abajo del doblez). Solo para el comprador: los formularios del
   *  dueño son largos y van en el cuerpo. */
  stickyActions?: boolean;
  children?: React.ReactNode;
}) {
  const desktop = useIsDesktop();
  const { tx } = useI18n();

  const tcgLink = tcgUrl ? (
    <a
      href={tcgUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="oh-press inline-flex h-11 items-center gap-2 self-start rounded-oh-control border border-oh-border bg-oh-surface px-4 text-sm font-semibold text-oh-ink hover:border-oh-ink/30"
    >
      <TcgplayerLogo className="h-4 w-auto" />
      {tx("Ver en TCGplayer", "View on TCGplayer")}
      <ExternalLink className="h-3.5 w-3.5 text-oh-subtle" aria-hidden />
    </a>
  ) : null;

  const codeRow = (
    <div className="flex flex-wrap items-center gap-2">
      {code ? <span className="font-oh-mono text-sm tabular-nums text-oh-subtle">{code}</span> : null}
      {state ? <CardStatusBadges state={state} className="flex-row flex-wrap" /> : null}
    </div>
  );

  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      decoding="async"
      className={cn(
        "oh-rise mx-auto w-auto max-w-full rounded-[14px] object-contain shadow-oh-card",
        desktop ? "max-h-[64vh] w-full" : "max-h-[52dvh]",
        state?.isSold && "grayscale-[0.6]",
      )}
    />
  );

  if (desktop) {
    return (
      <ResponsiveModal open={open} onOpenChange={onOpenChange} title={name} size="lg" fullOnMobile>
        <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] items-start gap-7">
          {image}
          <div className="flex min-w-0 flex-col gap-4">
            {codeRow}
            {priceLabel ? (
              <div className="flex flex-col gap-1">
                <Eyebrow>{tx("Precio", "Price")}</Eyebrow>
                <Price className="text-[32px] leading-none">{priceLabel}</Price>
              </div>
            ) : null}
            {tcgLink}
            {children}
          </div>
        </div>
      </ResponsiveModal>
    );
  }

  // Celular: carta → código + precio (con TCGplayer al lado) → la compra, fija abajo si es del comprador.
  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={name} size="lg" fullOnMobile>
      <div className="flex min-h-full flex-col gap-4 pt-1">
        {image}
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            {codeRow}
            {priceLabel ? <Price className="text-[28px] leading-none">{priceLabel}</Price> : null}
          </div>
          {tcgUrl ? (
            <a
              href={tcgUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={tx("Ver en TCGplayer", "View on TCGplayer")}
              className="oh-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-oh-control border border-oh-border bg-oh-surface px-3 text-[13px] font-semibold text-oh-ink"
            >
              <TcgplayerLogo className="h-3.5 w-auto" />
              <ExternalLink className="h-3.5 w-3.5 text-oh-subtle" aria-hidden />
            </a>
          ) : null}
        </div>
        {children ? (
          stickyActions ? (
            // Pegado abajo del área que se desliza: siempre se ve, aunque la carta ocupe casi toda la hoja.
            <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-auto border-t border-oh-border bg-oh-raised px-5 pb-4 pt-3 empty:hidden">
              {children}
            </div>
          ) : (
            children
          )
        ) : null}
      </div>
    </ResponsiveModal>
  );
}
