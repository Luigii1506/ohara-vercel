"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search, UserPlus, X } from "lucide-react";
import type { CustomerListItem } from "@/lib/customers/profile";

/**
 * Solo el dueño, en el visor de la carta: «Vendida a…» (dueño 2026-12-20: la pagó por fuera de Mercado Pago).
 * Busca entre los clientes de Studio (nombre o @usuario de cualquiera de sus cuentas); si no está, se usa
 * su usuario de Palmstreet tal cual (se crea el cliente). Precio vacío = el precio de venta de la carpeta.
 */

type Pick = { ref: string | number; name: string; handle: string | null; avatarUrl: string | null; isNew?: boolean };

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^@+/, "")
    .trim();

// Se baja una vez por visita: la lista de clientes es la misma para todas las cartas.
let cache: Promise<CustomerListItem[]> | null = null;
const loadCustomers = () => {
  cache ??= fetch("/api/admin/customers?mode=search", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : { customers: [] }))
    .then((json: { customers?: CustomerListItem[] }) => json.customers ?? [])
    .catch(() => {
      cache = null;
      return [];
    });
  return cache;
};

const handleOf = (c: CustomerListItem) => {
  const ps = c.identities.find((i) => i.kind === "ps");
  return ps ? `@${ps.label.replace(/^@+/, "")}` : null;
};

export function SellToForm({
  title,
  submitLabel,
  busy,
  currency,
  onSubmit,
  onCancel,
}: {
  title: string;
  submitLabel: string;
  busy: boolean;
  /** Moneda del precio de la carpeta (USD / MXN). */
  currency: string;
  onSubmit: (buyer: string | number, price: number | null) => void;
  onCancel: () => void;
}) {
  const [all, setAll] = useState<CustomerListItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Pick | null>(null);
  const [price, setPrice] = useState("");

  useEffect(() => {
    let alive = true;
    loadCustomers().then((rows) => alive && setAll(rows));
    return () => {
      alive = false;
    };
  }, []);

  const needle = norm(query);
  const options: Pick[] = useMemo(() => {
    if (!all || !needle) return [];
    const scored = all
      .map((c) => {
        const names = [c.name, ...c.identities.map((i) => i.label)].map(norm);
        const exact = names.some((n) => n === needle);
        const starts = names.some((n) => n.startsWith(needle));
        const has = exact || starts || names.some((n) => n.includes(needle));
        return { c, rank: exact ? 0 : starts ? 1 : 2, has };
      })
      .filter((row) => row.has)
      .sort((a, b) => a.rank - b.rank || b.c.messages - a.c.messages)
      .slice(0, 6)
      .map(({ c }) => ({ ref: c.id, name: c.name, handle: handleOf(c), avatarUrl: c.avatarUrl }));
    return scored;
  }, [all, needle]);

  const exactMatch = options.some((o) => norm(o.handle ?? "") === needle || norm(o.name) === needle);
  const canBeNew = /^[\w.\-\u00C0-\u00FF]{2,40}$/.test(needle) && !exactMatch;
  const priceValue = price.trim() === "" ? null : Number(price.replace(",", "."));
  const priceOk = priceValue === null || (Number.isFinite(priceValue) && priceValue >= 0);

  return (
    <div className="flex w-full flex-col gap-2 text-left">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-widest text-white/60">{title}</p>
        <button type="button" onClick={onCancel} className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Cerrar">
          <X className="h-4 w-4" />
        </button>
      </div>

      {picked ? (
        <div className="flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-2 ring-1 ring-white/20">
          <Avatar url={picked.avatarUrl} name={picked.name} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-bold text-white">{picked.handle ?? picked.name}</span>
            <span className="truncate text-[11px] text-white/60">
              {picked.isNew ? "Cliente nuevo (usuario de Palmstreet)" : picked.handle ? picked.name : "Cliente"}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="rounded-md px-2 py-1 text-xs font-semibold text-white/70 hover:bg-white/10 hover:text-white"
          >
            Cambiar
          </button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="@usuario o nombre"
              className="h-10 w-full rounded-lg bg-white/10 pl-9 pr-3 text-sm text-white outline-none ring-1 ring-white/20 placeholder:text-white/40 focus:ring-white/50"
            />
          </div>
          {needle ? (
            <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
              {all === null ? (
                <p className="flex items-center gap-2 px-1 py-2 text-xs text-white/60">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando clientes…
                </p>
              ) : null}
              {options.map((o) => (
                <button
                  key={String(o.ref)}
                  type="button"
                  onClick={() => setPicked(o)}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/10"
                >
                  <Avatar url={o.avatarUrl} name={o.name} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold text-white">{o.handle ?? o.name}</span>
                    {o.handle && norm(o.handle) !== norm(o.name) ? (
                      <span className="truncate text-[11px] text-white/50">{o.name}</span>
                    ) : null}
                  </span>
                </button>
              ))}
              {all !== null && canBeNew ? (
                <button
                  type="button"
                  onClick={() =>
                    setPicked({ ref: needle, name: needle, handle: `@${needle}`, avatarUrl: null, isNew: true })
                  }
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-white/80 transition hover:bg-white/10"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10">
                    <UserPlus className="h-4 w-4" />
                  </span>
                  <span className="text-sm">
                    Usar <b className="text-white">@{needle}</b> <span className="text-white/50">(nuevo)</span>
                  </span>
                </button>
              ) : null}
              {all !== null && !options.length && !canBeNew ? (
                <p className="px-1 py-2 text-xs text-white/60">Nadie con ese nombre.</p>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <label className="flex items-center gap-2 text-xs text-white/70">
        <span className="shrink-0">Precio ({currency})</span>
        <input
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="El de la carpeta"
          className="h-9 min-w-0 flex-1 rounded-lg bg-white/10 px-3 text-sm text-white outline-none ring-1 ring-white/20 placeholder:text-white/40 focus:ring-white/50"
        />
      </label>

      <button
        type="button"
        disabled={!picked || !priceOk || busy}
        onClick={() => picked && onSubmit(picked.ref, priceValue)}
        className="mt-1 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-500 text-sm font-bold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        {submitLabel}
      </button>
    </div>
  );
}

function Avatar({ url, name }: { url: string | null; name: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold uppercase text-white">
      {norm(name).slice(0, 1) || "?"}
    </span>
  );
}
