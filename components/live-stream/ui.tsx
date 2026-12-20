"use client";

import type { LucideIcon } from "lucide-react";
import { StudioEmpty, StudioIconButton } from "@/components/studio/ui";

/** Piezas de UI compartidas del panel del stream (/studio/en-vivo y /studio/en-vivo/stream). */

export const money = (cents: number, currency?: string | null) =>
  `$${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ""}`;

export const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function Avatar({ name, url, size = 32 }: { name: string | null; url: string | null; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full border border-st-border/80 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-st-primary text-xs font-semibold uppercase text-st-on-primary"
      style={{ width: size, height: size }}
    >
      {(name ?? "?").slice(0, 1)}
    </span>
  );
}

export function IconButton({
  children,
  title,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <StudioIconButton label={title} variant="secondary" size="icon-sm" onClick={onClick} disabled={disabled}>
      {children}
    </StudioIconButton>
  );
}

export function EmptyState({ icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return <StudioEmpty icon={icon} title={title} description={text} />;
}
