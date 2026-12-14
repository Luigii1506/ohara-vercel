"use client";

import type { LucideIcon } from "lucide-react";

/** Piezas de UI compartidas del panel del stream (/studio/en-vivo/stream y Live Desk). */

export const money = (cents: number, currency?: string | null) =>
  `$${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ""}`;

export const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function Avatar({ name, url, size = 32 }: { name: string | null; url: string | null; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-black uppercase text-white"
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
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="grid h-9 w-9 place-items-center rounded-xl text-slate-600 ring-1 ring-slate-200 active:bg-slate-100 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export function EmptyState({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-1 py-10 text-center">
      <Icon className="h-8 w-8 text-slate-300" />
      <b className="text-slate-700">{title}</b>
      <span className="max-w-sm text-sm text-slate-500">{text}</span>
    </div>
  );
}
