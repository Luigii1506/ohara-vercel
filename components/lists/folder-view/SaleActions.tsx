"use client";

import { AlertTriangle, Hand, ShoppingBag, ShoppingCart } from "lucide-react";
import { Button } from "@/components/oh";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Botones de la venta de la carpeta: «Ventas» (dueño) o «Carrito» + «Mis compras» (público).
 *   · `header` (escritorio): en la barra de la carpeta, a la derecha.
 *   · `bar` (celular): barra fija abajo, botón grande al alcance del pulgar (sobre las pestañas de la app).
 * Solo pinta; qué se enseña lo decide la página (mismas reglas de siempre).
 */
export type SaleActionsProps = {
  /** Dueño o quien maneja las ventas: «Ventas». */
  owner: boolean;
  /** Dueño: cobros en proceso · pagos por revisar · venta apagada. */
  pending?: number;
  alerts?: number;
  disabled?: boolean;
  onOwner?: () => void;
  /** Público. */
  showCart?: boolean;
  cartCount?: number;
  showMine?: boolean;
  mineCount?: number;
  onCart?: () => void;
  onMine?: () => void;
};

function CountPill({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("rounded-full bg-oh-on-primary/15 px-1.5 font-oh-mono text-xs tabular-nums", className)}>{value}</span>
  );
}

export function SaleActions({
  variant,
  compact = false,
  ...props
}: SaleActionsProps & {
  variant: "header" | "bar";
  /** Barra de celular que comparte renglón con las páginas de la carpeta: textos cortos. */
  compact?: boolean;
}) {
  const bar = variant === "bar";
  const size = bar ? "lg" : "md";
  const { tx } = useI18n();

  if (props.owner) {
    return (
      <Button size={size} block={bar} onClick={props.onOwner} title={tx("Qué se está pagando y qué se vendió", "What's being paid and what sold")}>
        <ShoppingCart className="h-[18px] w-[18px]" aria-hidden />
        <span>{tx("Ventas", "Sales")}</span>
        {props.pending ? <CountPill value={props.pending} /> : null}
        {props.alerts ? (
          <span
            className="inline-flex items-center gap-1 rounded-full bg-oh-live px-1.5 font-oh-mono text-xs font-semibold tabular-nums text-oh-bg"
            title={tx("Pagos por revisar", "Payments to review")}
          >
            <AlertTriangle className="h-3 w-3" aria-hidden />
            {props.alerts}
          </span>
        ) : null}
        {props.disabled ? <span className="text-[11px] font-semibold uppercase tracking-wide opacity-70">{tx("apagado", "off")}</span> : null}
      </Button>
    );
  }

  const cartCount = props.cartCount ?? 0;
  // Celular sin nada en el carrito: una pista, no un botón dorado que abre un carrito vacío (dueño 2026-12-22: «que
  // esta sección sea súper limpia»). Con cartas: «Carrito · N» dorado, y el número brinca al agregar una.
  const cartHint = bar && props.showCart && !cartCount;
  return (
    <div className={cn("flex items-center gap-2", bar && "w-full")}>
      {cartHint ? (
        <p className="flex min-w-0 flex-1 items-center gap-2 px-1 text-[13px] font-semibold leading-tight text-oh-subtle">
          <Hand className="h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden />
          <span className="min-w-0">{tx("Toca una carta para comprarla", "Tap a card to buy it")}</span>
        </p>
      ) : props.showCart ? (
        <Button
          size={size}
          variant={bar ? "gold" : "primary"}
          onClick={props.onCart}
          title={tx("Tu carrito: paga al momento", "Your cart: pay right away")}
          className={cn(bar && "min-w-0 flex-[2]")}
        >
          <ShoppingCart className="h-[18px] w-[18px] shrink-0" aria-hidden />
          <span>{tx("Carrito", "Cart")}</span>
          {cartCount ? (
            <span
              key={cartCount}
              className={cn(
                "oh-bump rounded-full px-2 font-oh-mono text-[13px] font-bold tabular-nums",
                bar ? "bg-black/10" : "bg-oh-on-primary/15",
              )}
            >
              {cartCount}
            </span>
          ) : null}
        </Button>
      ) : null}
      {props.showMine ? (
        <Button
          variant="secondary"
          size={size}
          onClick={props.onMine}
          title={tx("Lo que pagaste en esta carpeta", "What you paid for in this folder")}
          aria-label={compact ? tx("Mis compras", "My purchases") : undefined}
          className={cn(bar && (compact ? "shrink-0 px-3" : "min-w-0 flex-1 px-4"))}
        >
          <ShoppingBag className="h-[18px] w-[18px] shrink-0" aria-hidden />
          {compact ? null : <span className="truncate">{tx("Mis compras", "My purchases")}</span>}
          <span className="rounded-full bg-oh-muted px-1.5 font-oh-mono text-xs tabular-nums">{props.mineCount ?? 0}</span>
        </Button>
      ) : null}
    </div>
  );
}

/** Barra fija abajo en celular (dentro del flujo de la página, sobre las pestañas de la app): páginas y/o venta. */
export function FolderSaleBar({ children, visibleOnDesktop = false }: { children: React.ReactNode; visibleOnDesktop?: boolean }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-2 border-t border-oh-border bg-oh-surface/95 px-3 py-2 backdrop-blur-xl",
        !visibleOnDesktop && "md:hidden",
      )}
    >
      {children}
    </div>
  );
}
