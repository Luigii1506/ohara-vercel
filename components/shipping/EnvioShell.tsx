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
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Marco de la página /envio (formulario abierto y link personal), Noir & Oro: portada + el formulario en una
 * tarjeta. Celular: una sola columna. Escritorio: el formulario a la izquierda y, a la derecha, cómo cuidamos
 * sus datos (fijo al hacer scroll).
 */
const POINTS = [
  {
    icon: ShieldCheck,
    title: "Solo para tu envío",
    titleEn: "Only for your shipment",
    text: "Tus datos solo los usa Ohara TCG para mandarte tus compras. No se publican ni se comparten fuera de la paquetería.",
    textEn: "Ohara TCG only uses your details to ship your orders. They're never published or shared outside the carrier.",
  },
  {
    icon: MapPin,
    title: "Colonia de la lista",
    titleEn: "Neighborhood from the list",
    text: "Usamos el catálogo de Correos de México: así la paquetería encuentra tu casa a la primera.",
    textEn: "We use the Correos de México catalog, so the carrier finds your home on the first try.",
  },
  {
    icon: Truck,
    title: "Enviamos por J&T Express",
    titleEn: "We ship with J&T Express",
    text: "Con tu correo y tu teléfono te avisan y te llaman si no encuentran tu casa.",
    textEn: "With your email and phone they send you updates and call you if they can't find your home.",
  },
];

export function Shell({
  children,
  title: titleProp,
  accent: accentProp,
  subtitle,
}: {
  children: ReactNode;
  title?: ReactNode;
  accent?: ReactNode;
  subtitle?: ReactNode;
}) {
  const [help, setHelp] = useState(false);
  const { tx, lang } = useI18n();
  const title = titleProp ?? tx("Tus datos", "Your shipping");
  const accent = accentProp ?? tx("de envío", "details");
  return (
    <ShopShell className="pb-[calc(var(--oh-tabbar-h)+env(safe-area-inset-bottom)+32px)] md:pb-20">
      <ShopHero
        band
        title={title}
        accent={accent}
        subtitle={subtitle ? <p>{subtitle}</p> : null}
        help={
          <HelpButton
            onClick={() => setHelp(true)}
            label={tx("¿Cómo funciona el envío?", "How does shipping work?")}
          />
        }
      />
      <main className="w-full px-4 pt-3 md:px-8 md:pt-4">
        <div className="mx-auto w-full max-w-7xl md:grid md:grid-cols-[minmax(0,760px)_280px] md:items-start md:gap-8 lg:grid-cols-[minmax(0,760px)_320px] lg:gap-12">
          <StickerPanel
            className="flex min-w-0 flex-col gap-5 p-5 md:gap-6 md:p-8"
            style={{ "--i": 3 } as CSSProperties}
          >
            {children}
          </StickerPanel>

          {/* Escritorio: cómo cuidamos sus datos, al lado del formulario. */}
          <aside
            className="sticky top-24 hidden flex-col gap-3 md:flex"
            aria-label={tx("Cómo cuidamos tus datos", "How we protect your data")}
          >
            {POINTS.map(({ icon: Icon, title: pointTitle, titleEn, text, textEn }, index) => (
              <div
                key={pointTitle}
                className="oh-rise flex gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-xs"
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
                    {tx(pointTitle, titleEn)}
                  </span>
                  <span className="text-[13px] leading-relaxed text-oh-subtle">
                    {tx(text, textEn)}
                  </span>
                </div>
              </div>
            ))}
          </aside>

          {/* Celular: una línea abajo del formulario. */}
          <p className="mt-6 flex items-center justify-center gap-2 text-center text-[13px] font-medium text-oh-subtle md:hidden">
            <Truck className="h-4 w-4" aria-hidden />{" "}
            {tx("Enviamos por J&T Express", "We ship with J&T Express")}
          </p>
        </div>
      </main>
      {help ? (
        <HelpSheet
          content={HELP.envio({ priceMxn: null, lang })}
          onClose={() => setHelp(false)}
        />
      ) : null}
    </ShopShell>
  );
}

/** Esqueleto del formulario mientras carga (nunca un spinner solo). */
export function EnvioSkeleton() {
  const { tx } = useI18n();
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label={tx("Cargando", "Loading")}>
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
      className="shop-pop block rounded-oh-card bg-oh-live-soft px-4 py-3 text-sm font-semibold text-oh-live"
    >
      {children}
    </p>
  );
}

/** Link de texto («Cambiar mis datos»). */
export const envioTextLink =
  "oh-press inline-flex h-10 items-center gap-1.5 self-start rounded-oh-control px-1 text-sm font-semibold text-oh-gold-ink underline decoration-oh-gold/60 decoration-2 underline-offset-4 hover:decoration-oh-gold-ink";

/** Campo con error marcado (borde rojo). */
export const fieldErrorCls = "border-oh-live ring-oh-live/25";
