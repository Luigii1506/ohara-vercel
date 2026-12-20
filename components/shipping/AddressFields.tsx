"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { AddressFieldErrors, AddressInput } from "@/lib/shipping/address";

/**
 * Campos de una dirección de envío en México. El C.P. trae el estado y la
 * lista de colonias (si no está la suya, la escribe). Lo usan el formulario
 * público (/envio) y el panel del dueño.
 */

export type AddressDraft = { [K in Exclude<keyof AddressInput, "fixesPalmstreetCp">]-?: string };

export const EMPTY_ADDRESS: AddressDraft = {
  recipientName: "",
  phone: "",
  email: "",
  postalCode: "",
  state: "",
  city: "",
  colonia: "",
  street: "",
  interior: "",
  references: "",
};

export const toDraft = (address: Partial<AddressInput> | null | undefined): AddressDraft => ({
  ...EMPTY_ADDRESS,
  ...Object.fromEntries(Object.entries(address ?? {}).map(([k, v]) => [k, v ?? ""])),
});

const OTHER = "__otra__";

export function AddressFields({
  value,
  onChange,
  errors,
  compact = false,
  emailRequired = false,
  officialOnly = false,
}: {
  value: AddressDraft;
  onChange: (next: AddressDraft) => void;
  errors?: AddressFieldErrors;
  compact?: boolean;
  /** Formularios del comprador: el correo es obligatorio (el panel del dueño no lo pide). */
  emailRequired?: boolean;
  /** Formularios del comprador: SOLO colonias oficiales de su C.P. (dueño 2026-12-19). El panel del dueño puede escribirla. */
  officialOnly?: boolean;
}) {
  const [colonias, setColonias] = useState<string[]>([]);
  const [lookup, setLookup] = useState<"idle" | "loading" | "found" | "none">("idle");
  const [manualColonia, setManualColonia] = useState(false);
  const lastCp = useRef("");
  const valueRef = useRef(value);
  valueRef.current = value;

  const set = (key: keyof AddressDraft, v: string) => onChange({ ...valueRef.current, [key]: v });

  // C.P. completo → estado + colonias.
  useEffect(() => {
    const cp = value.postalCode.replace(/\D/g, "");
    if (cp.length !== 5 || cp === lastCp.current) return;
    lastCp.current = cp;
    setLookup("loading");
    fetch(`/api/envio/cp/${cp}`)
      .then((res) => res.json())
      .then((info: { state: string; city?: string; municipality?: string; colonias: string[]; found: boolean }) => {
        if (lastCp.current !== cp) return;
        setColonias(info.colonias ?? []);
        setLookup(info.found ? "found" : "none");
        const current = valueRef.current;
        const keepColonia = info.colonias?.some((c) => c.toLowerCase() === current.colonia.toLowerCase());
        const list = info.colonias ?? [];
        setManualColonia(officialOnly ? !list.length : !info.found || (Boolean(current.colonia) && !keepColonia));
        onChange({
          ...current,
          state: info.state || current.state,
          // Ciudad del C.P. (si no la escribió ya): un dato menos que teclear.
          city: current.city || info.city || info.municipality || "",
          colonia: keepColonia || !info.found
            ? current.colonia
            : info.colonias.length === 1
              ? info.colonias[0]
              : current.colonia && !keepColonia && !(officialOnly && list.length)
                ? current.colonia
                : "",
        });
      })
      .catch(() => {
        setLookup("none");
        setManualColonia(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.postalCode]);

  const grid = compact ? "grid gap-3 sm:grid-cols-2" : "grid gap-4 sm:grid-cols-2";

  return (
    <div className={grid}>
      <Field label="Nombre completo de quien recibe" error={errors?.recipientName} wide>
        <input
          value={value.recipientName}
          onChange={(e) => set("recipientName", e.target.value)}
          maxLength={60}
          autoComplete="name"
          placeholder="Como aparece en su identificación"
          className={inputCls(errors?.recipientName)}
        />
      </Field>
      <Field label="Teléfono (10 dígitos)" error={errors?.phone}>
        <input
          value={value.phone}
          onChange={(e) => set("phone", e.target.value.replace(/[^\d+\s-]/g, ""))}
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="664 123 4567"
          className={inputCls(errors?.phone)}
        />
      </Field>
      <Field label={emailRequired ? "Correo" : "Correo (opcional)"} error={errors?.email}>
        <input
          value={value.email}
          onChange={(e) => set("email", e.target.value)}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder={emailRequired ? "tucorreo@gmail.com" : "para avisos de la paquetería"}
          className={inputCls(errors?.email)}
        />
      </Field>
      <Field
        label="Código postal"
        error={errors?.postalCode}
        hint={lookup === "loading" ? "Buscando colonias…" : lookup === "none" ? "No encontramos ese C.P.: escribe tu colonia." : undefined}
      >
        <div className="relative">
          <input
            value={value.postalCode}
            onChange={(e) => set("postalCode", e.target.value.replace(/\D/g, "").slice(0, 5))}
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="5 dígitos"
            className={inputCls(errors?.postalCode)}
          />
          {lookup === "loading" ? <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-slate-400" /> : null}
        </div>
      </Field>
      <Field label="Colonia" error={errors?.colonia}>
        {colonias.length && !manualColonia ? (
          <select
            value={colonias.includes(value.colonia) ? value.colonia : ""}
            onChange={(e) => {
              if (e.target.value === OTHER) {
                setManualColonia(true);
                set("colonia", "");
              } else set("colonia", e.target.value);
            }}
            className={inputCls(errors?.colonia)}
          >
            <option value="">Elige tu colonia</option>
            {colonias.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            {officialOnly ? null : <option value={OTHER}>Otra colonia (escribirla)</option>}
          </select>
        ) : null}
        {colonias.length && !manualColonia && officialOnly ? (
          <span className="mt-1 block text-xs text-slate-500">¿No aparece tu colonia? Revisa tu código postal.</span>
        ) : null}
        {colonias.length && !manualColonia ? null : (
          <div className="flex flex-col gap-1">
            <input
              value={value.colonia}
              onChange={(e) => set("colonia", e.target.value)}
              placeholder="Escríbela completa"
              className={inputCls(errors?.colonia)}
            />
            {colonias.length && !officialOnly ? (
              <button type="button" onClick={() => setManualColonia(false)} className="self-start text-xs font-semibold text-sky-700 hover:underline [[data-studio]_&]:text-st-info-ink">
                Elegir de la lista
              </button>
            ) : null}
          </div>
        )}
      </Field>
      <Field label="Estado" error={errors?.state}>
        <input value={value.state} onChange={(e) => set("state", e.target.value)} autoComplete="address-level1" className={inputCls(errors?.state)} />
      </Field>
      <Field label="Ciudad o municipio" error={errors?.city}>
        <input value={value.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" className={inputCls(errors?.city)} />
      </Field>
      <Field label="Calle y número" error={errors?.street} wide>
        <input
          value={value.street}
          onChange={(e) => set("street", e.target.value)}
          autoComplete="address-line1"
          placeholder="Av. Revolución 1234"
          className={inputCls(errors?.street)}
        />
      </Field>
      <Field label="Número interior (opcional)" error={errors?.interior} hint="Solo el interior: «21», «Depto 4». No repitas la calle.">
        <input value={value.interior} onChange={(e) => set("interior", e.target.value)} placeholder="Depto, edificio…" className={inputCls(errors?.interior)} />
      </Field>
      <Field label="Entre calles y referencias (opcional)" error={errors?.references}>
        <input
          value={value.references}
          onChange={(e) => set("references", e.target.value)}
          placeholder="Casa azul, entre X y Y"
          className={inputCls(errors?.references)}
        />
      </Field>
    </div>
  );
}

const inputCls = (error?: string) =>
  `h-10 w-full rounded-lg border bg-white px-3 text-base text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/15 sm:text-sm ${STUDIO_INPUT} ${
    error ? `border-rose-400 bg-rose-50 ${STUDIO_INPUT_ERROR}` : `border-zinc-200 ${STUDIO_INPUT_OK}`
  }`;

/**
 * Dentro de Ohara Studio (`[data-studio]`, Marfil o Noche) los campos usan los tokens st-*; en las páginas públicas
 * (/envio, link personal) se quedan como estaban. Ver docs/STUDIO_DESIGN_SYSTEM.md.
 */
const STUDIO_INPUT =
  "[[data-studio]_&]:rounded-st [[data-studio]_&]:text-st-ink [[data-studio]_&]:placeholder:text-st-faint [[data-studio]_&]:focus:border-st-gold [[data-studio]_&]:focus:ring-[3px] [[data-studio]_&]:focus:ring-st-focus/35";
const STUDIO_INPUT_OK = "[[data-studio]_&]:border-st-border [[data-studio]_&]:bg-st-surface";
const STUDIO_INPUT_ERROR = "[[data-studio]_&]:border-st-live-line [[data-studio]_&]:bg-st-live-soft";

function Field({ label, error, hint, wide, children }: { label: string; error?: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-xs font-medium text-zinc-700 [[data-studio]_&]:text-st-text">{label}</span>
      {children}
      {error ? <span className="text-xs font-medium text-rose-600 [[data-studio]_&]:text-st-live-ink">{error}</span> : hint ? <span className="text-xs text-zinc-500 [[data-studio]_&]:text-st-subtle">{hint}</span> : null}
    </label>
  );
}

/** Resumen de una dirección (texto plano, en líneas). */
export function AddressSummary({ address, className = "" }: { address: Partial<AddressDraft>; className?: string }) {
  return (
    <div className={`flex flex-col gap-0.5 text-sm text-zinc-800 [[data-studio]_&]:text-st-text ${className}`}>
      <span className="font-semibold text-zinc-950 [[data-studio]_&]:text-st-ink">{address.recipientName}</span>
      <span>{address.phone}{address.email ? ` · ${address.email}` : ""}</span>
      <span>
        {address.street}
        {address.interior ? `, Int. ${address.interior}` : ""}
      </span>
      <span>
        Col. {address.colonia}, C.P. {address.postalCode}
      </span>
      <span>
        {address.city}, {address.state}
      </span>
      {address.references ? <span className="text-zinc-500 [[data-studio]_&]:text-st-subtle">{address.references}</span> : null}
    </div>
  );
}
