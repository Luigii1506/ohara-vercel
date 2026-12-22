import { Badge } from "@/components/oh";
import { ClaimChip } from "@/components/lists/claims/ClaimBadge";
import type { ClaimBadge } from "@/components/lists/claims/useListClaims";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

/** Lo que dice cómo está una carta de la carpeta (vendida, por empacar, faltante, carrito…). */
export type CardSaleState = {
  isSold?: boolean;
  isMissing?: boolean;
  toPack?: boolean;
  claimBadge?: ClaimBadge | null;
};

const SMALL = "h-5 px-2 text-[10.5px]";

/**
 * Insignias de estado (Noir & Oro): Vendida = live · Por empacar / Faltante = warn · venta (carrito, reservada,
 * pagada…) = su tono. Apiladas en columna para no chocar con el precio ni la cantidad.
 */
export function CardStatusBadges({ state, className }: { state: CardSaleState; className?: string }) {
  const { tx } = useI18n();
  const items: React.ReactNode[] = [];
  if (state.isSold) {
    items.push(
      <Badge key="sold" tone="live" className={SMALL}>
        {tx("Vendida", "Sold")}
      </Badge>,
    );
    if (state.toPack) {
      items.push(
        <Badge key="pack" tone="warn" className={SMALL}>
          {tx("Por empacar", "To pack")}
        </Badge>,
      );
    }
  }
  if (state.isMissing) {
    items.push(
      <Badge key="missing" tone="warn" className={SMALL}>
        {tx("Faltante", "Missing")}
      </Badge>,
    );
  }
  if (state.claimBadge && !state.isSold) items.push(<ClaimChip key="claim" badge={state.claimBadge} />);
  if (!items.length) return null;
  return <div className={cn("flex min-w-0 flex-col items-start gap-1", className)}>{items}</div>;
}

/** ¿Lleva marco de «Por empacar»? (solo el dueño lo recibe). */
export const needsPacking = (state: CardSaleState) => Boolean(state.isSold && state.toPack);
