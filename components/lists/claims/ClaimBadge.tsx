import { Badge } from "@/components/oh";
import { cn } from "@/lib/utils";
import { claimLabelText, type ClaimBadge } from "./useListClaims";
import { useI18n } from "@/components/i18n/I18nProvider";

type Tone = "gold" | "ok" | "warn" | "neutral";

/**
 * Noir & Oro: el estado de venta va como insignia (no franja de color).
 * En tu carrito / Pagando = oro · Tuya (pagada) = ok · Reservada / En revisión / Vendiéndose = warn.
 */
export function claimToneOf(badge: ClaimBadge): Tone {
  if (badge.tone === "cart") return "gold";
  if (badge.tone === "mine") {
    if (badge.label === "En revisión") return "warn";
    if (badge.label === "Pagando") return "gold";
    return "ok";
  }
  if (badge.label === "No disponible") return "neutral";
  return "warn";
}

/** Insignia de estado sobre la carta (carpeta / cuadrícula). Antes: franja a media carta. */
export function ClaimRibbon({ badge, className }: { badge: ClaimBadge; className?: string }) {
  return (
    <span className={cn("pointer-events-none absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center px-1", className)}>
      <ClaimChip badge={badge} className="max-w-full shadow-oh-card" />
    </span>
  );
}

/** Chip (tabla / filas / esquinas de la carta). */
export function ClaimChip({ badge, className }: { badge: ClaimBadge; className?: string }) {
  const { lang } = useI18n();
  return (
    <Badge tone={claimToneOf(badge)} className={cn("h-5 min-w-0 overflow-hidden px-2 text-[10.5px]", className)}>
      <span className="truncate">{claimLabelText(badge.label, lang)}</span>
    </Badge>
  );
}
