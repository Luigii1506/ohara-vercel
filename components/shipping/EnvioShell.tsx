"use client";

import { useState, type ReactNode } from "react";
import { HelpButton, HelpSheet, ShopHero, ShopShell, StickerPanel } from "@/components/shop/kit";
import { HELP } from "@/components/tienda/help";

/**
 * Marco de la página /envio (formulario abierto y link personal), con el estilo
 * de la tienda (components/shop/kit.tsx): portada + el formulario en una tarjeta
 * blanca tipo sticker.
 */
export function Shell({
  children,
  title = "TU",
  accent = "DIRECCIÓN",
  subtitle,
}: {
  children: ReactNode;
  title?: ReactNode;
  accent?: ReactNode;
  subtitle?: ReactNode;
}) {
  const [help, setHelp] = useState(false);
  return (
    <ShopShell className="pb-20">
      <ShopHero
        tag="OHARA TCG · ENVÍO"
        title={title}
        accent={accent}
        compact
        subtitle={subtitle ? <p>{subtitle}</p> : null}
        help={<HelpButton onClick={() => setHelp(true)} label="¿Cómo funciona el envío?" />}
      />
      <main className="mx-auto w-full max-w-xl px-4 pt-6 sm:pt-8">
        <StickerPanel className="flex flex-col gap-5 p-5 sm:p-7">{children}</StickerPanel>
        <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs font-bold text-oh-subtle">
          📦 Enviamos por J&amp;T Express
        </p>
      </main>
      {help ? <HelpSheet content={HELP.envio({ priceMxn: null })} onClose={() => setHelp(false)} /> : null}
    </ShopShell>
  );
}
