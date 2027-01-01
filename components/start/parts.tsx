"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";
import { PALMSTREET_INVITE_CODE } from "@/lib/start/palmstreet";
import { useCopy } from "@/components/start/useCopy";

/** Link con forma de botón (las mismas medidas que `Button`). */
export function LinkButton({
  href,
  external,
  gold,
  className,
  onClick,
  children,
}: {
  href: string;
  external?: boolean;
  gold?: boolean;
  className?: string;
  onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
}) {
  const look = cn(
    "oh-press inline-flex h-11 select-none items-center justify-center gap-2 whitespace-nowrap rounded-oh-control px-3.5 text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-surface",
    gold ? "bg-oh-gold text-oh-on-gold hover:brightness-105" : "border border-oh-border-strong bg-oh-surface text-oh-heading hover:bg-oh-muted",
    className,
  );
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={look} onClick={onClick}>
      {children}
    </a>
  ) : (
    <Link href={href} className={look} onClick={onClick}>
      {children}
    </Link>
  );
}

/** El código de invitación de Ohara en Palmstreet: tocarlo lo copia. */
export function InviteCode({ className }: { className?: string }) {
  const { tx } = useI18n();
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={() => void copy(PALMSTREET_INVITE_CODE)}
      aria-label={tx(`Copiar el código de invitación ${PALMSTREET_INVITE_CODE}`, `Copy invite code ${PALMSTREET_INVITE_CODE}`)}
      className={cn(
        "oh-press flex h-11 shrink-0 items-center gap-2 rounded-oh-control border border-dashed border-oh-border-strong bg-oh-surface px-3 text-left outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold",
        className,
      )}
    >
      <span className="flex flex-col leading-none">
        <span className="text-[11px] font-medium text-oh-subtle">{copied ? tx("¡Copiado!", "Copied!") : tx("Invitación", "Invite")}</span>
        <span className="mt-1 text-[13.5px] font-bold text-oh-heading">{PALMSTREET_INVITE_CODE}</span>
      </span>
      {copied ? <Check className="h-4 w-4 text-oh-ok" aria-hidden /> : <Copy className="h-4 w-4 text-oh-subtle" aria-hidden />}
    </button>
  );
}
