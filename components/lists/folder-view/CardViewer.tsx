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
  children?: React.ReactNode;
}) {
  const desktop = useIsDesktop();
  const { tx } = useI18n();

  const details = (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {code ? <span className="font-oh-mono text-sm tabular-nums text-oh-subtle">{code}</span> : null}
        {state ? <CardStatusBadges state={state} className="flex-row flex-wrap" /> : null}
      </div>

      {priceLabel ? (
        <div className="flex flex-col gap-1">
          <Eyebrow>{tx("Precio", "Price")}</Eyebrow>
          <Price className="text-[28px] leading-none md:text-[32px]">{priceLabel}</Price>
        </div>
      ) : null}

      {tcgUrl ? (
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
      ) : null}

      {children}
    </div>
  );

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={name} size="lg" fullOnMobile>
      {desktop ? (
        <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] items-start gap-7">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={name}
            className={cn(
              "oh-rise mx-auto max-h-[64vh] w-full rounded-[14px] object-contain shadow-oh-card",
              state?.isSold && "grayscale-[0.6]",
            )}
          />
          {details}
        </div>
      ) : (
        <div className="flex flex-col gap-5 pt-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={name}
            className={cn(
              "oh-rise mx-auto max-h-[48dvh] w-auto max-w-full rounded-[14px] object-contain shadow-oh-card",
              state?.isSold && "grayscale-[0.6]",
            )}
          />
          {details}
        </div>
      )}
    </ResponsiveModal>
  );
}
