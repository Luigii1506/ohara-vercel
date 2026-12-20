"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { MapPin, ShieldCheck, Truck } from "lucide-react";
import {
  HelpButton,
  HelpSheet,
  ShopHero,
  ShopShell,
  StickerPanel,
} from "@/components/shop/kit";
import { HELP } from "@/components/tienda/help";

/**
 * Marco de la página /envio (formulario abierto y link personal), Noir & Oro: portada + el formulario en una
 * tarjeta. Celular: una sola columna. Escritorio: el formulario a la izquierda y, a la derecha, cómo cuidamos
 * sus datos (fijo al hacer scroll).
 */
const POINTS = [
  {
    icon: ShieldCheck,
    title: "Solo para tu envío",
    text: "Tus datos solo los usa Ohara TCG para mandarte tus compras. No se publican ni se comparten fuera de la paquetería.",
  },
  {
    icon: MapPin,
    title: "Colonia de la lista",
    text: "Usamos el catálogo de Correos de México: así la paquetería encuentra tu casa a la primera.",
  },
  {
    icon: Truck,
    title: "Enviamos por J&T Express",
    text: "Con tu correo y tu teléfono te avisan y te llaman si no encuentran tu casa.",
  },
];

export function Shell({
  children,
  title = "Tus datos",
  accent = "de envío",
  subtitle,
}: {
  children: ReactNode;
  title?: ReactNode;
  accent?: ReactNode;
  subtitle?: ReactNode;
}) {
  const [help, setHelp] = useState(false);
  return (
    <ShopShell className="pb-[calc(var(--oh-tabbar-h)+env(safe-area-inset-bottom)+32px)] md:pb-20">
      <ShopHero
        tag="OHARA TCG · ENVÍO"
        title={title}
        accent={accent}
        compact
        subtitle={subtitle ? <p>{subtitle}</p> : null}
        help={
          <HelpButton
            onClick={() => setHelp(true)}
            label="¿Cómo funciona el envío?"
          />
        }
      />
      <main className="w-full px-4 md:px-8">
        <div className="mx-auto w-full max-w-5xl md:grid md:grid-cols-[minmax(0,1fr)_280px] md:items-start md:gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12">
          <StickerPanel
            className="flex min-w-0 flex-col gap-5 p-5 md:gap-6 md:p-8"
            style={{ "--i": 3 } as CSSProperties}
          >
            {children}
          </StickerPanel>

          {/* Escritorio: cómo cuidamos sus datos, al lado del formulario. */}
          <aside
            className="sticky top-24 hidden flex-col gap-3 md:flex"
            aria-label="Cómo cuidamos tus datos"
          >
            {POINTS.map(({ icon: Icon, title: pointTitle, text }, index) => (
              <div
                key={pointTitle}
                className="oh-rise flex gap-3 rounded-2xl border border-oh-border bg-oh-surface p-4 shadow-oh-xs"
                style={{ "--i": 4 + index } as CSSProperties}
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft text-oh-gold-ink"
                  aria-hidden
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-semibold text-oh-ink">
                    {pointTitle}
                  </span>
                  <span className="text-[13px] leading-relaxed text-oh-subtle">
                    {text}
                  </span>
                </div>
              </div>
            ))}
          </aside>

          {/* Celular: una línea abajo del formulario. */}
          <p className="mt-6 flex items-center justify-center gap-2 text-center text-[13px] font-medium text-oh-subtle md:hidden">
            <Truck className="h-4 w-4" aria-hidden /> Enviamos por J&amp;T
            Express
          </p>
        </div>
      </main>
      {help ? (
        <HelpSheet
          content={HELP.envio({ priceMxn: null })}
          onClose={() => setHelp(false)}
        />
      ) : null}
    </ShopShell>
  );
}

/** Esqueleto del formulario mientras carga (nunca un spinner solo). */
export function EnvioSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Cargando">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="flex flex-col gap-2">
          <div aria-hidden className="oh-skeleton h-4 w-40 rounded-full" />
          <div aria-hidden className="oh-skeleton h-12 w-full rounded-full" />
        </div>
      ))}
      <div aria-hidden className="oh-skeleton mt-1 h-12 w-full rounded-full" />
    </div>
  );
}

/** Etiqueta + campo + pista/error, igual en /envio y en el link personal. */
export function EnvioField({
  label,
  hint,
  error,
  wide,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  /** En una cuadrícula de 2 columnas, ocupa las dos. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label
      className={`flex min-w-0 flex-col gap-2 ${wide ? "sm:col-span-2" : ""}`}
    >
      <span className="text-sm font-semibold text-oh-ink">{label}</span>
      {children}
      {hint && !error ? (
        <span className="px-1 text-[13px] leading-snug text-oh-subtle">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="shop-pop px-1 text-[13px] font-semibold leading-snug text-oh-live">
          {error}
        </span>
      ) : null}
    </label>
  );
}

/** Aviso de error arriba de los botones. */
export function EnvioError({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="shop-pop block rounded-2xl bg-oh-live-soft px-4 py-3 text-sm font-semibold text-oh-live"
    >
      {children}
    </p>
  );
}

/** Link de texto («Cambiar mis datos»). */
export const envioTextLink =
  "oh-press inline-flex h-10 items-center gap-1.5 self-start rounded-full px-1 text-sm font-semibold text-oh-gold-ink underline decoration-oh-gold/60 decoration-2 underline-offset-4 hover:decoration-oh-gold-ink";

/** Campo con error marcado (borde rojo). */
export const fieldErrorCls = "border-oh-live ring-oh-live/25";
