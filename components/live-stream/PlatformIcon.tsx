import { Palmtree } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * De qué plataforma es algo (dueño 2026-12-24: «distinguir con un ícono qué es de TikTok y qué de Palmstreet»).
 * La MISMA pieza en lives, comentarios, órdenes y clientes. En la base es la columna `platform` ("palmstreet" | "tiktok").
 */
import { PLATFORM_LABEL, type LivePlatform } from "@/lib/live-stream/platform";

export { PLATFORM_LABEL, isLivePlatform, type LivePlatform } from "@/lib/live-stream/platform";

/** La nota de TikTok (glifo de Simple Icons, CC0). */
export function TikTokGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
    </svg>
  );
}

/** Solo el ícono (con su nombre de tooltip). */
export function PlatformIcon({ platform, className }: { platform: LivePlatform; className?: string }) {
  const label = PLATFORM_LABEL[platform];
  return (
    <span title={label} aria-label={label} role="img" className={cn("inline-flex shrink-0 items-center", platform === "tiktok" ? "text-st-ink" : "text-st-ok-ink", className)}>
      {platform === "tiktok" ? <TikTokGlyph className="h-full w-full" /> : <Palmtree className="h-full w-full" strokeWidth={2.2} />}
    </span>
  );
}

/** Para donde se espera un ícono como los de lucide (`Icon className`). */
export const PalmstreetIcon = ({ className }: { className?: string }) => <PlatformIcon platform="palmstreet" className={className} />;
export const TikTokIcon = ({ className }: { className?: string }) => <PlatformIcon platform="tiktok" className={className} />;

/** Ícono + nombre en una pastilla («TikTok», «Palmstreet»). */
export function PlatformBadge({ platform, className }: { platform: LivePlatform; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border border-st-border bg-st-surface px-1.5 py-0.5 text-[11px] font-semibold leading-4 text-st-text",
        className
      )}
    >
      <PlatformIcon platform={platform} className="h-3 w-3" />
      {PLATFORM_LABEL[platform]}
    </span>
  );
}
