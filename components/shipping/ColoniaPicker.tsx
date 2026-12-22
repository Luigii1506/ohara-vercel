"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { matchColonia } from "@/lib/shipping/colonia";
import { cityOf } from "@/lib/shipping/states";
import { fieldCls } from "@/components/shop/kit";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * C.P. → colonias oficiales de Correos de México (/api/envio/cp). SOLO se elige de la lista (dueño
 * 2026-12-19: nada de «No aparece mi colonia»; J&T solo acepta las de su C.P.). Escribirla a mano solo
 * si el C.P. no está en el catálogo (no hay lista).
 */
const inputCls = fieldCls;
const errorCls = "border-oh-live ring-oh-live/25";

type CpInfo = {
  state: string;
  city?: string;
  municipality?: string;
  colonias: string[];
  found: boolean;
};

export function ColoniaPicker({
  postalCode,
  value,
  onChange,
  error,
  onInfo,
}: {
  postalCode: string;
  value: string;
  onChange: (colonia: string) => void;
  error?: string;
  /** Lo que se sabe del C.P. (para mostrar ciudad/estado o validar). */
  onInfo?: (info: CpInfo | null) => void;
}) {
  const { tx } = useI18n();
  const cp = postalCode.replace(/\D/g, "");
  const [info, setInfo] = useState<CpInfo | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cp.length !== 5) {
      setInfo(null);
      onInfo?.(null);
      return;
    }
    let alive = true;
    setLoading(true);
    fetch(`/api/envio/cp/${cp}`)
      .then((res) => res.json())
      .then((data: CpInfo) => {
        if (!alive) return;
        setInfo(data);
        onInfo?.(data);
        const official = matchColonia(data.colonias ?? [], value);
        if (official && official !== value) onChange(official);
        else if (!official && data.colonias?.length === 1 && !value)
          onChange(data.colonias[0]);
        // Escrita antes y fuera de la lista: se borra para que elija una oficial.
        if (!official && value && data.colonias?.length) onChange("");
      })
      .catch(() => alive && setInfo(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cp]);

  if (cp.length !== 5) {
    return (
      <span className="flex h-12 items-center rounded-oh-control border border-dashed border-oh-border px-4 text-[15px] text-oh-subtle">
        {tx("Primero escribe tu código postal", "Enter your ZIP code first")}
      </span>
    );
  }
  if (loading && !info) {
    return (
      <span
        className="flex h-12 items-center gap-2 rounded-oh-control border border-oh-border bg-oh-muted px-4 text-[15px] text-oh-subtle"
        aria-live="polite"
      >
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />{" "}
        {tx("Buscando colonias…", "Looking up neighborhoods…")}
      </span>
    );
  }
  const colonias = info?.colonias ?? [];
  return (
    <div className="flex flex-col gap-2">
      {colonias.length ? (
        <div className="relative">
          <select
            value={colonias.includes(value) ? value : ""}
            onChange={(e) => onChange(e.target.value)}
            className={cn(inputCls, "appearance-none pr-11", error && errorCls)}
          >
            <option value="">
              {tx(`Elige tu colonia (${colonias.length})…`, `Pick your neighborhood (colonia) (${colonias.length})…`)}
            </option>
            {colonias.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-oh-subtle"
            aria-hidden
          />
        </div>
      ) : (
        <>
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={tx("Escribe tu colonia", "Enter your neighborhood (colonia)")}
            className={cn(inputCls, error && errorCls)}
          />
          <span className="block rounded-oh-card bg-oh-warn-soft px-4 py-2.5 text-[13px] font-medium text-oh-warn">
            {tx(
              "No encontramos ese C.P. en el catálogo de Correos: revísalo.",
              "We couldn't find that ZIP code in the Correos catalog: please check it.",
            )}
          </span>
        </>
      )}
      {colonias.length ? (
        <span className="px-1 text-[13px] text-oh-subtle">
          {tx("¿No aparece tu colonia? Revisa tu código postal.", "Don't see your neighborhood? Check your ZIP code.")}
        </span>
      ) : null}
      {info?.found && (info.city || info.state) ? (
        <span className="flex items-center gap-1.5 px-1 text-[13px] text-oh-subtle">
          <Check className="h-4 w-4 shrink-0 text-oh-ok" aria-hidden />
          {[cityOf(info), info.state].filter(Boolean).join(", ")}
        </span>
      ) : null}
    </div>
  );
}
