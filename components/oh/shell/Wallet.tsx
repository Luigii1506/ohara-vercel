"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Ticket } from "lucide-react";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/components/i18n/I18nProvider";
import { live } from "@/components/juegos/envivo/vivo";
import { useFichas } from "@/components/oh/shell/GameButton";
import { WHATSAPP_GROUP } from "@/components/oh/shell/nav";
import { usePendingRewards } from "@/components/oh/shell/PendingRewards";
import { cn } from "@/lib/utils";

/**
 * Lo que tiene la persona, SIEMPRE arriba con su sesión (dueño 2026-12-31): sus Berries disponibles (el mismo saldo de /perfil) y sus fichas de
 * los juegos, también en cero. En computadora, uno junto al otro (Berries → /perfil, fichas → /juegos); en celular y tablet, uno sobre otro en
 * un solo botón → /perfil, donde están los dos. Nunca dice cuánto valen en pesos.
 */
const BOX = "h-9 rounded-oh-control border border-white/15 bg-oh-bar-field font-bold tabular-nums text-oh-on-bar transition-colors hover:bg-white/10";

function Amount({ icon, value, label }: { icon: ReactNode; value: string | null; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className="flex w-3.5 shrink-0 items-center justify-center text-oh-gold xl:w-4">{icon}</span>
      {value === null ? <span aria-hidden className="h-2.5 w-6 rounded-full bg-white/15" /> : <span>{value}</span>}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

export function Wallet() {
  const { userId } = useUser();
  const pending = usePendingRewards();
  const fichas = useFichas();
  const { tx, locale } = useI18n();
  if (!userId) return null;
  const full = pending ? pending.balance.toLocaleString(locale) : null;
  // En celular no cabe un número larguísimo: 12,345 → 12.3k · 123,456 → 123k.
  const short = pending && pending.balance >= 10_000 ? `${pending.balance >= 100_000 ? Math.floor(pending.balance / 1000) : Math.floor(pending.balance / 100) / 10}k` : full;
  const count = fichas === null ? null : String(fichas);
  const berries = tx("Berries", "Berries");
  const tickets = fichas === 1 ? tx("ficha para los juegos", "game ticket") : tx("fichas para los juegos", "game tickets");
  const coin = <span className="text-[13px] leading-none inline-block xl:-translate-y-px xl:text-[15px]">฿</span>;
  const ticket = <Ticket className="h-3.5 w-3.5 xl:h-4 xl:w-4" />;
  return (
    <>
      <Link href="/perfil" className={cn(BOX, "oh-press flex min-w-[54px] shrink-0 flex-col justify-center gap-[3px] px-1.5 text-[12px] leading-none md:h-10 xl:hidden")}>
        <Amount icon={coin} value={short} label={berries} />
        <Amount icon={ticket} value={count} label={tickets} />
      </Link>
      <span className="hidden items-center gap-2 xl:flex">
        <Link href="/perfil" title={tx("Tus Berries", "Your Berries")} className={cn(BOX, "oh-press flex h-10 min-w-[72px] items-center justify-center px-3 text-sm")}>
          <Amount icon={coin} value={full} label={berries} />
        </Link>
        <Link href="/juegos" onClick={live.prepara} title={tx("Tus fichas para los juegos", "Your game tickets")} className={cn(BOX, "oh-press flex h-10 min-w-[56px] items-center justify-center px-3 text-sm")}>
          <Amount icon={ticket} value={count} label={tickets} />
        </Link>
      </span>
    </>
  );
}

/** Soporte: el grupo de WhatsApp de Ohara (dueño 2026-12-31), con o sin cuenta, junto a «Juegos» y con el verde de WhatsApp para que se entienda solo. */
export function WhatsAppButton({ className }: { className?: string }) {
  const { tx } = useI18n();
  const label = tx("Soporte por WhatsApp: entra al grupo de Ohara", "WhatsApp support: join the Ohara group");
  return (
    <a
      href={WHATSAPP_GROUP.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={cn("oh-press flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-oh-control bg-[#25D366] text-[15px] font-bold text-white hover:brightness-105 md:h-10 md:w-10 xl:w-auto xl:px-4", className)}
    >
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] shrink-0 fill-current" aria-hidden>
        <path d={WHATSAPP_GROUP.path} />
      </svg>
      <span className="hidden text-[#06301a] xl:inline">{tx("Soporte", "Support")}</span>
    </a>
  );
}
