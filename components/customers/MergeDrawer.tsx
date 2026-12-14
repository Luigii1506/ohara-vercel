"use client";

import { useEffect, useState } from "react";
import { Link2, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Avatar } from "@/components/live-stream/ui";
import type { CustomerListItem } from "@/lib/customers/profile";

/**
 * «Es la misma persona que…»: el ÚNICO selector para unir clientes (ficha del
 * cliente y Pedidos). Busca entre todos los clientes (compradores y gente del
 * chat); los que se llaman igual salen primero. Quien lo usa hace la unión.
 */

export type MergeFrom = { id: number; name: string; names: string[] };

const KIND_LABEL = { ps: "Palmstreet", u: "Cuenta web", g: "Invitado carpeta" } as const;

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^@+/, "")
    .trim();

export default function MergeDrawer({
  from,
  onClose,
  onPick,
}: {
  from: MergeFrom | null;
  onClose: () => void;
  onPick: (into: CustomerListItem) => void;
}) {
  const [all, setAll] = useState<CustomerListItem[] | null>(null);
  const [query, setQuery] = useState("");
  const open = Boolean(from);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    // Siempre fresco: entre una unión y otra la lista cambia.
    fetch("/api/admin/customers", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => setAll(json.customers ?? []))
      .catch(() => setAll([]));
  }, [open, from?.id]);

  const needle = norm(query);
  const mine = new Set([from?.name ?? "", ...(from?.names ?? [])].map(norm).filter(Boolean));
  const same = (c: CustomerListItem) => [c.name, ...c.identities.map((i) => i.label)].some((n) => mine.has(norm(n)));
  const options = (all ?? [])
    .filter((c) => c.id !== from?.id)
    .filter((c) => !needle || norm([c.name, ...c.identities.map((i) => i.label)].join(" ")).includes(needle))
    .sort((a, b) => Number(same(b)) - Number(same(a)) || b.stats.salesCount - a.stats.salesCount || b.messages - a.messages)
    .slice(0, 60);

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg" maxHeight="85vh">
      <div className="flex max-h-[calc(85dvh-2.25rem)] flex-col md:max-h-[calc(80vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2">
          <div className="flex min-w-0 flex-col">
            <h2 className="text-lg font-black text-slate-900">¿Quién más es {from?.name}?</h2>
            <span className="text-xs text-slate-500">
              Compras, chat, Muse, VIP y dirección se juntan en toda la app. Se puede separar después.
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="shrink-0 px-5 pb-2">
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar cliente…"
            className="h-11 w-full rounded-xl bg-slate-100 px-4 text-sm outline-none placeholder:text-slate-400"
          />
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto px-3 pb-3">
          {!all && <li className="px-2 py-6 text-center text-sm text-slate-400">Cargando…</li>}
          {all && !options.length && <li className="px-2 py-6 text-center text-sm text-slate-400">Nadie con “{query}”.</li>}
          {options.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onPick(c)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-slate-50">
                <Avatar name={c.name} url={c.avatarUrl} size={32} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <b className="truncate text-sm text-slate-900">{c.name}</b>
                    {same(c) && <span className="shrink-0 rounded-full bg-sky-50 px-1.5 text-[10px] font-semibold text-sky-700">mismo nombre</span>}
                  </span>
                  <span className="truncate text-xs text-slate-400">
                    {c.identities.map((i) => `${KIND_LABEL[i.kind]}${i.kind === "ps" ? ` @${i.label}` : ""}`).join(" · ")}
                    {c.stats.salesCount ? ` · ${c.stats.salesCount} compras` : ""}
                    {c.messages ? ` · ${c.messages.toLocaleString("es-MX")} msgs` : ""}
                  </span>
                </span>
                <Link2 className="h-4 w-4 shrink-0 text-slate-300" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </BaseDrawer>
  );
}
