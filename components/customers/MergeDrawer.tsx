"use client";

import { useEffect, useState } from "react";
import { Check, Link2, Loader2, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBadge, StudioButton, StudioIconButton, StudioSearchInput } from "@/components/studio/ui";
import type { CustomerListItem } from "@/lib/customers/profile";

/**
 * «Es la misma persona que…»: el ÚNICO selector para unir clientes (ficha del
 * cliente y Pedidos). Busca entre todos los clientes (compradores y gente del
 * chat); los que se llaman igual salen primero. Quien lo usa hace la unión.
 */

export type MergeFrom = { id: number; name: string; names: string[] };

const KIND_LABEL = { ps: "Palmstreet", u: "Cuenta web", g: "Invitado carpeta", tt: "TikTok" } as const;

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
  onPick: (into: CustomerListItem) => void | Promise<void>;
}) {
  const [all, setAll] = useState<CustomerListItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const open = Boolean(from);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setConfirmId(null);
    setBusy(false);
    // Siempre fresco: entre una unión y otra la lista cambia. mode=search evita cargar todo el historial de ventas.
    fetch("/api/admin/customers?mode=search", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => setAll(json.customers ?? []))
      .catch(() => setAll([]));
  }, [open, from?.id]);

  const confirmMerge = async (target: CustomerListItem) => {
    setBusy(true);
    try {
      await onPick(target);
    } finally {
      setBusy(false);
    }
  };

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
            <h2 className="text-base font-semibold text-st-ink">¿Quién más es {from?.name}?</h2>
            <span className="text-xs text-st-subtle">
              Compras, chat, Muse, VIP y dirección se juntan en toda la app. Se puede separar después.
            </span>
          </div>
          <StudioIconButton size="sm" variant="ghost" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <div className="shrink-0 px-5 pb-2.5">
          <StudioSearchInput
            autoFocus
            value={query}
            onChange={setQuery}
            onClear={() => setQuery("")}
            placeholder="Buscar cliente…"
          />
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-st-border-soft overflow-y-auto px-3 pb-3">
          {!all && <li className="px-2 py-6 text-center text-sm text-st-subtle">Cargando…</li>}
          {all && !options.length && <li className="px-2 py-6 text-center text-sm text-st-subtle">Nadie con “{query}”.</li>}
          {options.map((c) => {
            const confirming = confirmId === c.id;
            return (
              <li key={c.id} className="flex items-center gap-3 rounded-lg px-2.5 py-2.5 hover:bg-st-hover">
                <Avatar name={c.name} url={c.avatarUrl} size={32} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <b className="truncate text-sm font-medium text-st-ink">{c.name}</b>
                    {same(c) && <StudioBadge tone="info">mismo nombre</StudioBadge>}
                  </span>
                  <span className="truncate text-xs text-st-subtle">
                    {c.identities.map((i) => `${KIND_LABEL[i.kind]}${i.kind === "ps" || i.kind === "tt" ? ` @${i.label}` : ""}`).join(" · ")}
                    {c.stats.salesCount ? ` · ${c.stats.salesCount} compras` : ""}
                    {c.messages ? ` · ${c.messages.toLocaleString("es-MX")} msgs` : ""}
                  </span>
                </span>
                {confirming ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <StudioButton size="xs" variant="ghost" disabled={busy} onClick={() => setConfirmId(null)}>
                      Cancelar
                    </StudioButton>
                    <StudioButton size="xs" variant="primary" disabled={busy} onClick={() => confirmMerge(c)}>
                      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                      Confirmar
                    </StudioButton>
                  </div>
                ) : (
                  <StudioButton size="xs" variant="secondary" disabled={busy} onClick={() => setConfirmId(c.id)}>
                    <Link2 className="h-3 w-3" /> Unir
                  </StudioButton>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </BaseDrawer>
  );
}
