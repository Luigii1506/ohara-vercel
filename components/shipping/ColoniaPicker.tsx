"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { matchColonia } from "@/lib/shipping/colonia";

/**
 * C.P. → colonias oficiales de Correos de México (/api/envio/cp). Se elige de la lista (casi imposible
 * equivocarse); «No aparece mi colonia» deja escribirla y el dueño la revisa antes de la guía.
 */

const OTHER = "__otra__";
const inputCls = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm";

type CpInfo = { state: string; city?: string; municipality?: string; colonias: string[]; found: boolean };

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
  const cp = postalCode.replace(/\D/g, "");
  const [info, setInfo] = useState<CpInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [manual, setManual] = useState(false);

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
        else if (!official && data.colonias?.length === 1 && !value) onChange(data.colonias[0]);
        setManual(Boolean(value) && !official && (data.colonias?.length ?? 0) > 0 ? true : !data.colonias?.length);
      })
      .catch(() => alive && (setInfo(null), setManual(true)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cp]);

  if (cp.length !== 5) {
    return <span className="text-xs text-slate-400">Escribe tu código postal para ver tus colonias.</span>;
  }
  if (loading && !info) {
    return (
      <span className="flex items-center gap-2 text-xs text-slate-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando colonias…
      </span>
    );
  }
  const colonias = info?.colonias ?? [];
  return (
    <div className="flex flex-col gap-2">
      {colonias.length && !manual ? (
        <select
          value={colonias.includes(value) ? value : ""}
          onChange={(e) => {
            if (e.target.value === OTHER) {
              setManual(true);
              onChange("");
            } else onChange(e.target.value);
          }}
          className={`${inputCls} ${error ? "border-rose-400" : ""}`}
        >
          <option value="">Elige tu colonia ({colonias.length})…</option>
          {colonias.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value={OTHER}>No aparece mi colonia</option>
        </select>
      ) : (
        <>
          <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Escribe tu colonia" className={`${inputCls} ${error ? "border-rose-400" : ""}`} />
          {colonias.length ? (
            <button type="button" onClick={() => (setManual(false), onChange(""))} className="self-start text-xs font-bold text-sky-700 hover:underline">
              Mejor elegirla de la lista
            </button>
          ) : (
            <span className="text-xs text-amber-700">No encontramos ese C.P. en el catálogo de Correos: revísalo.</span>
          )}
        </>
      )}
      {info?.found && (info.city || info.state) ? (
        <span className="flex items-center gap-1 text-xs text-slate-500">
          <Check className="h-3.5 w-3.5 text-emerald-600" />
          {[info.city || info.municipality, info.state].filter(Boolean).join(", ")}
        </span>
      ) : null}
    </div>
  );
}
