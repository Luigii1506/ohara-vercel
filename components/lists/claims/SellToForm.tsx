"use client";

import { useState } from "react";
import { Check, Loader2, Search, UserPlus, X } from "lucide-react";
import { ensurePerson, useFindPeople } from "@/components/customers/useFindPeople";
import { Button } from "@/components/oh";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Solo el dueño, en el visor de la carta: «Vendida a…» (dueño 2026-12-20: la pagó por fuera de Mercado Pago).
 * Busca entre los clientes de Studio (nombre o @usuario de cualquiera de sus cuentas); si no está, se usa
 * su usuario de Palmstreet tal cual (se crea el cliente). Precio vacío = el precio de venta de la carpeta.
 */

type Pick = { ref: string | number | null; key?: string; was?: string | null; name: string; handle: string | null; avatarUrl: string | null; isNew?: boolean };

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^@+/, "")
    .trim();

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
  const { tx } = useI18n();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Pick | null>(null);
  const [price, setPrice] = useState("");

  const needle = norm(query);
  // Directo en la base: también quien acaba de escribir en el live o cambió su usuario.
  const { people, ready } = useFindPeople(query, !picked);
  const options: Pick[] = people.slice(0, 6).map((p) => {
    const handle = p.key.startsWith("ps:") ? `@${p.name}` : null;
    return { ref: p.customerId, key: p.key, name: handle && p.aka ? p.aka : p.name, handle, avatarUrl: p.avatarUrl, was: p.was };
  });
  // Solo había entrado al live: se le crea su ficha al elegirlo.
  const pick = async (o: Pick) => {
    if (o.ref !== null) return setPicked(o);
    const ref = await ensurePerson({ key: o.key!, customerId: null, name: o.name }).catch(() => null);
    setPicked(ref ? { ...o, ref } : { ...o, ref: norm(o.name) });
  };

  const exactMatch = options.some((o) => norm(o.handle ?? "") === needle || norm(o.name) === needle || norm(o.was ?? "") === needle);
  const canBeNew = /^[\w.\-\u00C0-\u00FF]{2,40}$/.test(needle) && !exactMatch;
  const priceValue = price.trim() === "" ? null : Number(price.replace(",", "."));
  const priceOk = priceValue === null || (Number.isFinite(priceValue) && priceValue >= 0);

  return (
    <div className="flex w-full flex-col gap-2.5 text-left">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-oh-subtle">{title}</p>
        <button
          type="button"
          onClick={onCancel}
          className="oh-press -mr-1 flex h-9 w-9 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
          aria-label={tx("Cerrar", "Close")}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {picked ? (
        <div className="flex items-center gap-2.5 rounded-oh-card border border-oh-border bg-oh-muted px-3 py-2">
          <Avatar url={picked.avatarUrl} name={picked.name} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold text-oh-ink">{picked.handle ?? picked.name}</span>
            <span className="truncate text-xs text-oh-subtle">
              {picked.isNew
                ? tx("Cliente nuevo (usuario de Palmstreet)", "New customer (Palmstreet username)")
                : picked.handle
                  ? picked.name
                  : tx("Cliente", "Customer")}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="oh-press h-9 rounded-oh-control px-3 text-sm font-semibold text-oh-subtle hover:bg-oh-surface hover:text-oh-ink"
          >
            {tx("Cambiar", "Change")}
          </button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-oh-subtle" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tx("@usuario o nombre", "@username or name")}
              className="h-11 w-full rounded-oh-control border border-oh-border bg-oh-surface pl-10 pr-4 text-base text-oh-ink outline-none placeholder:text-oh-subtle focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30"
            />
          </div>
          {needle ? (
            <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
              {!ready && needle.length >= 2 ? (
                <p className="flex items-center gap-2 px-1 py-2 text-sm text-oh-subtle">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> {tx("Buscando clientes…", "Searching customers…")}
                </p>
              ) : null}
              {options.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => void pick(o)}
                  className="oh-press flex min-h-11 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-oh-muted"
                >
                  <Avatar url={o.avatarUrl} name={o.name} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold text-oh-ink">{o.handle ?? o.name}</span>
                    {o.was || (o.handle && norm(o.handle) !== norm(o.name)) ? (
                      <span className="truncate text-xs text-oh-subtle">{o.was ? tx(`Antes @${o.was}`, `Formerly @${o.was}`) : o.name}</span>
                    ) : null}
                  </span>
                </button>
              ))}
              {(ready || needle.length < 2) && canBeNew ? (
                <button
                  type="button"
                  onClick={() =>
                    setPicked({ ref: needle, name: needle, handle: `@${needle}`, avatarUrl: null, isNew: true })
                  }
                  className="oh-press flex min-h-11 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-oh-ink hover:bg-oh-muted"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-oh-gold-soft text-oh-gold-ink">
                    <UserPlus className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="text-sm">
                    {tx("Usar", "Use")} <b className="font-semibold">@{needle}</b>{" "}
                    <span className="text-oh-subtle">{tx("(nuevo)", "(new)")}</span>
                  </span>
                </button>
              ) : null}
              {ready && !options.length && !canBeNew ? (
                <p className="px-1 py-2 text-sm text-oh-subtle">{tx("Nadie con ese nombre.", "No one with that name.")}</p>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <label className="flex items-center gap-3 text-sm text-oh-subtle">
        <span className="shrink-0">
          {tx("Precio", "Price")} (<span className="font-oh-mono">{currency}</span>)
        </span>
        <input
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={tx("El de la carpeta", "The folder's price")}
          className="h-11 min-w-0 flex-1 rounded-oh-control border border-oh-border bg-oh-surface px-4 font-oh-mono text-base tabular-nums text-oh-ink outline-none placeholder:font-oh-sans placeholder:text-oh-subtle focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30"
        />
      </label>

      <Button block disabled={!picked || !priceOk || busy} onClick={() => picked && picked.ref !== null && onSubmit(picked.ref, priceValue)} className="mt-1">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
        {submitLabel}
      </Button>
    </div>
  );
}

function Avatar({ url, name }: { url: string | null; name: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-oh-primary text-xs font-semibold uppercase text-oh-on-primary">
      {norm(name).slice(0, 1) || "?"}
    </span>
  );
}
