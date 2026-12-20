"use client";

import { AlertTriangle, ShoppingBag, ShoppingCart } from "lucide-react";
import { Button } from "@/components/oh";
import { cn } from "@/lib/utils";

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

export function SaleActions({ variant, ...props }: SaleActionsProps & { variant: "header" | "bar" }) {
  const bar = variant === "bar";
  const size = bar ? "lg" : "md";

  if (props.owner) {
    return (
      <Button size={size} block={bar} onClick={props.onOwner} title="Qué se está pagando y qué se vendió">
        <ShoppingCart className="h-[18px] w-[18px]" aria-hidden />
        <span>Ventas</span>
        {props.pending ? <CountPill value={props.pending} /> : null}
        {props.alerts ? (
          <span
            className="inline-flex items-center gap-1 rounded-full bg-oh-live px-1.5 font-oh-mono text-xs font-semibold tabular-nums text-oh-bg"
            title="Pagos por revisar"
          >
            <AlertTriangle className="h-3 w-3" aria-hidden />
            {props.alerts}
          </span>
        ) : null}
        {props.disabled ? <span className="text-[11px] font-semibold uppercase tracking-wide opacity-70">apagado</span> : null}
      </Button>
    );
  }

  const cartCount = props.cartCount ?? 0;
  return (
    <div className={cn("flex items-center gap-2", bar && "w-full")}>
      {props.showCart ? (
        <Button
          size={size}
          onClick={props.onCart}
          title="Tu carrito: paga al momento"
          className={cn(bar && "min-w-0 flex-[2]", bar && !cartCount && "bg-oh-gold text-oh-on-gold")}
        >
          <ShoppingCart className="h-[18px] w-[18px] shrink-0" aria-hidden />
          {cartCount ? (
            <>
              <span>Carrito</span>
              <CountPill value={cartCount} />
            </>
          ) : (
            <span className="truncate">{bar ? "Toca una carta para comprarla" : "Carrito"}</span>
          )}
        </Button>
      ) : null}
      {props.showMine ? (
        <Button
          variant="secondary"
          size={size}
          onClick={props.onMine}
          title="Lo que pagaste en esta carpeta"
          className={cn(bar && "min-w-0 flex-1 px-4")}
        >
          <ShoppingBag className="h-[18px] w-[18px] shrink-0" aria-hidden />
          <span className="truncate">Mis compras</span>
          <span className="rounded-full bg-oh-muted px-1.5 font-oh-mono text-xs tabular-nums">{props.mineCount ?? 0}</span>
        </Button>
      ) : null}
    </div>
  );
}

/** Barra fija abajo en celular (dentro del flujo de la página, sobre las pestañas de la app). */
export function FolderSaleBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="shrink-0 border-t border-oh-border bg-oh-surface/95 px-4 py-3 backdrop-blur-xl md:hidden">{children}</div>
  );
}
