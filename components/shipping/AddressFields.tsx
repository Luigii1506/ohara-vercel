"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { formatPhone, type AddressFieldErrors, type AddressInput } from "@/lib/shipping/address";
import { cn } from "@/lib/utils";
import { fieldCls } from "@/components/shop/kit";
import { EmailInput, PhoneInput, StreetInputs } from "./BuyerInputs";
import { cityOf, matchState, MX_STATE_NAMES } from "@/lib/shipping/states";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Campos de una dirección de envío en México. El C.P. trae el estado y la
 * lista de colonias (si no está la suya, la escribe). Lo usan el formulario
 * público (/envio) y el panel del dueño.
 *
 * `look`: "studio" (por defecto, el panel del dueño: NO cambiar su aspecto) o "public" (Noir & Oro, solo
 * desde /envio y el link personal).
 */
export type AddressLook = "studio" | "public";

export type AddressDraft = { [K in Exclude<keyof AddressInput, "fixesPalmstreetCp" | "useAddress" | "ownerAddress" | "useChosenPs">]-?: string };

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
  // Solo los campos de la dirección (una guardada trae también useAddress/ownerAddress/fixesPalmstreetCp).
  ...Object.fromEntries(Object.entries(address ?? {}).filter(([k]) => k in EMPTY_ADDRESS).map(([k, v]) => [k, v ?? ""])),
});

const OTHER = "__otra__";

export function AddressFields({
  value,
  onChange,
  errors,
  compact = false,
  emailRequired = false,
  officialOnly = false,
  look = "studio",
  locked,
  onFieldError,
}: {
  value: AddressDraft;
  onChange: (next: AddressDraft) => void;
  errors?: AddressFieldErrors;
  compact?: boolean;
  /** Formularios del comprador: el correo es obligatorio (el panel del dueño no lo pide). */
  emailRequired?: boolean;
  /** Formularios del comprador: SOLO colonias oficiales de su C.P. (dueño 2026-12-19). El panel del dueño puede escribirla. */
  officialOnly?: boolean;
  /** Aspecto: "studio" (por defecto) o "public" (Noir & Oro). */
  look?: AddressLook;
  /** Panel del dueño: campos que no se cambian aquí (los manda Palmstreet), con el porqué como ayuda. */
  locked?: Partial<Record<keyof AddressDraft, string>>;
  /** Formularios del comprador: avisa el error de un campo al salir de él (undefined = ya está bien). */
  onFieldError?: (key: keyof AddressDraft, message: string | undefined) => void;
}) {
  const i18n = useI18n();
  // Studio va solo en español, aunque el navegador esté en inglés.
  const tx: typeof i18n.tx = look === "studio" ? (es) => es : i18n.tx;
  const [colonias, setColonias] = useState<string[]>([]);
  const [lookup, setLookup] = useState<"idle" | "loading" | "found" | "none">("idle");
  const [manualColonia, setManualColonia] = useState(false);
  /** Su C.P. está en el catálogo de Correos: estado y ciudad salen de ahí (formularios del comprador). */
  const [fromCp, setFromCp] = useState(false);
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
      .then((info: { state: string; city?: string; municipality?: string; colonias: string[]; found: boolean; source?: string }) => {
        if (lastCp.current !== cp) return;
        const official = info.found && info.source === "sepomex" && Boolean(info.state);
        setFromCp(official);
        setColonias(info.colonias ?? []);
        setLookup(info.found ? "found" : "none");
        const current = valueRef.current;
        const keepColonia = info.colonias?.some((c) => c.toLowerCase() === current.colonia.toLowerCase());
        const list = info.colonias ?? [];
        setManualColonia(officialOnly ? !list.length : !info.found || (Boolean(current.colonia) && !keepColonia));
        onChange({
          ...current,
          // Comprador: estado y ciudad SIEMPRE los del catálogo (dueño 2026-12-21: «automáticos, para evitar errores»);
          // si el C.P. no está, los elige de la lista (PlacePicker). Panel del dueño: se pueden escribir.
          ...(officialOnly
            ? official
              ? { state: info.state, city: cityOf(info) }
              : { state: matchState(info.state) ?? matchState(current.state) ?? "", city: current.city }
            : { state: info.state || current.state, city: current.city || info.city || info.municipality || "" }),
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
        setFromCp(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.postalCode]);

  const pub = look === "public";
  const lock = (key: keyof AddressDraft) => locked?.[key];
  const grid = pub ? "grid gap-5 sm:grid-cols-2 sm:gap-x-4" : compact ? "grid gap-3 sm:grid-cols-2" : "grid gap-4 sm:grid-cols-2";
  const inputCls = (error?: string) => (pub ? publicInputCls(error) : studioInputCls(error));

  return (
    <div className={grid}>
      <Field
        look={look}
        label={tx("Nombre completo de quien recibe", "Full name of the person receiving it")}
        error={errors?.recipientName}
        hint={lock("recipientName")}
        wide
      >
        <input
          disabled={Boolean(lock("recipientName"))}
          value={value.recipientName}
          onChange={(e) => set("recipientName", e.target.value)}
          maxLength={60}
          autoComplete="name"
          placeholder={tx("Como aparece en su identificación", "As it appears on their ID")}
          className={inputCls(errors?.recipientName)}
        />
      </Field>
      <Field look={look} label={tx("Teléfono (10 dígitos)", "Phone (10 digits)")} error={errors?.phone} hint={lock("phone")}>
        {pub ? (
          <PhoneInput
            value={value.phone}
            disabled={Boolean(lock("phone"))}
            onChange={(phone) => set("phone", phone)}
            error={errors?.phone}
            onError={(m) => onFieldError?.("phone", m)}
          />
        ) : (
        <input
          disabled={Boolean(lock("phone"))}
          value={value.phone}
          onChange={(e) => set("phone", e.target.value.replace(/[^\d+\s-]/g, ""))}
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="664 123 4567"
          className={inputCls(errors?.phone)}
        />
        )}
      </Field>
      <Field
        look={look}
        label={emailRequired ? tx("Correo", "Email") : tx("Correo (opcional)", "Email (optional)")}
        error={errors?.email}
      >
        {pub ? (
          <EmailInput
            value={value.email}
            required={emailRequired}
            onChange={(email) => set("email", email)}
            error={errors?.email}
            onError={(m) => onFieldError?.("email", m)}
          />
        ) : (
        <input
          value={value.email}
          onChange={(e) => set("email", e.target.value)}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder={emailRequired ? "tucorreo@gmail.com" : tx("para avisos de la paquetería", "for carrier updates")}
          className={inputCls(errors?.email)}
        />
        )}
      </Field>
      <Field
        look={look}
        label={tx("Código postal", "ZIP code")}
        error={errors?.postalCode}
        hint={
          lookup === "loading"
            ? tx("Buscando colonias…", "Looking up neighborhoods…")
            : lookup === "none"
              ? tx("No encontramos ese C.P.: escribe tu colonia.", "We couldn't find that ZIP code: enter your neighborhood (colonia).")
              : undefined
        }
      >
        <div className="relative">
          <input
            value={value.postalCode}
            onChange={(e) => set("postalCode", e.target.value.replace(/\D/g, "").slice(0, 5))}
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder={tx("5 dígitos", "5 digits")}
            className={inputCls(errors?.postalCode)}
          />
          {lookup === "loading" ? (
            <Loader2 className={pub ? "absolute right-4 top-4 h-4 w-4 animate-spin text-oh-subtle" : "absolute right-3 top-3 h-4 w-4 animate-spin text-slate-400"} />
          ) : null}
        </div>
      </Field>
      <Field look={look} label={tx("Colonia", "Neighborhood (colonia)")} error={errors?.colonia} hint={lock("colonia")}>
        {colonias.length && !manualColonia ? (
          <SelectBox pub={pub}>
          <select
            disabled={Boolean(lock("colonia"))}
            value={colonias.includes(value.colonia) ? value.colonia : ""}
            onChange={(e) => {
              if (e.target.value === OTHER) {
                setManualColonia(true);
                set("colonia", "");
              } else set("colonia", e.target.value);
            }}
            className={pub ? cn(inputCls(errors?.colonia), "appearance-none pr-11") : inputCls(errors?.colonia)}
          >
            <option value="">{tx("Elige tu colonia", "Pick your neighborhood (colonia)")}</option>
            {colonias.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            {officialOnly ? null : <option value={OTHER}>{tx("Otra colonia (escribirla)", "Other neighborhood (type it)")}</option>}
          </select>
          </SelectBox>
        ) : null}
        {colonias.length && !manualColonia && officialOnly ? (
          <span className={pub ? "block px-1 text-[13px] text-oh-subtle" : "mt-1 block text-xs text-slate-500"}>
            {tx("¿No aparece tu colonia? Revisa tu código postal.", "Don't see your neighborhood? Check your ZIP code.")}
          </span>
        ) : null}
        {colonias.length && !manualColonia ? null : (
          <div className="flex flex-col gap-1">
            <input
              disabled={Boolean(lock("colonia"))}
              value={value.colonia}
              onChange={(e) => set("colonia", e.target.value)}
              placeholder={tx("Escríbela completa", "Type the full name")}
              className={inputCls(errors?.colonia)}
            />
            {colonias.length && !officialOnly ? (
              <button
                type="button"
                onClick={() => setManualColonia(false)}
                className={
                  pub
                    ? "oh-press self-start px-1 text-[13px] font-semibold text-oh-gold-ink underline decoration-oh-gold/60 underline-offset-4"
                    : "self-start text-xs font-semibold text-sky-700 hover:underline [[data-studio]_&]:text-st-info-ink"
                }
              >
                {tx("Elegir de la lista", "Pick from the list")}
              </button>
            ) : null}
          </div>
        )}
      </Field>
      {officialOnly ? (
        fromCp || value.postalCode.replace(/\D/g, "").length !== 5 || lookup === "loading" ? (
          <PlaceFromCp pub={pub} state={value.state} city={value.city} ready={fromCp && lookup !== "loading"} />
        ) : (
          <PlacePicker
            pub={pub}
            state={value.state}
            city={value.city}
            errors={errors}
            onChange={(next) => onChange({ ...valueRef.current, ...next })}
          />
        )
      ) : (
        <>
          <Field look={look} label={tx("Estado", "State")} error={errors?.state} hint={lock("state")}>
            <input disabled={Boolean(lock("state"))} value={value.state} onChange={(e) => set("state", e.target.value)} autoComplete="address-level1" className={inputCls(errors?.state)} />
          </Field>
          <Field look={look} label={tx("Ciudad o municipio", "City")} error={errors?.city} hint={lock("city")}>
            <input disabled={Boolean(lock("city"))} value={value.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" className={inputCls(errors?.city)} />
          </Field>
        </>
      )}
      {pub && !lock("street") ? (
        <StreetInputs value={value.street} onChange={(street) => set("street", street)} error={errors?.street} onError={(m) => onFieldError?.("street", m)} />
      ) : (
      <Field look={look} label={tx("Calle y número", "Street and number")} error={errors?.street} hint={lock("street")} wide>
        <input
          disabled={Boolean(lock("street"))}
          value={value.street}
          onChange={(e) => set("street", e.target.value)}
          autoComplete="address-line1"
          placeholder="Av. Revolución 1234"
          className={inputCls(errors?.street)}
        />
      </Field>
      )}
      <Field
        look={look}
        label={tx("Número interior (opcional)", "Apt or unit (optional)")}
        error={errors?.interior}
        hint={lock("interior") ?? tx("Solo el interior: «21», «Depto 4». No repitas la calle.", "Just the unit: “21”, “Apt 4”. Don't repeat the street.")}
      >
        <input
          disabled={Boolean(lock("interior"))}
          value={value.interior}
          onChange={(e) => set("interior", e.target.value)}
          placeholder={tx("Depto, edificio…", "Apt, building…")}
          className={inputCls(errors?.interior)}
        />
      </Field>
      <Field
        look={look}
        label={tx("Entre calles y referencias (opcional)", "Cross streets and delivery notes (optional)")}
        error={errors?.references}
        hint={lock("references")}
      >
        <input
          disabled={Boolean(lock("references"))}
          value={value.references}
          onChange={(e) => set("references", e.target.value)}
          placeholder={tx("Casa azul, entre X y Y", "Blue house, between X and Y")}
          className={inputCls(errors?.references)}
        />
      </Field>
    </div>
  );
}

const studioInputCls = (error?: string) =>
  `h-10 w-full rounded-lg border bg-white px-3 text-base text-zinc-950 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/15 sm:text-sm ${STUDIO_INPUT} ${
    error ? `border-rose-400 bg-rose-50 ${STUDIO_INPUT_ERROR}` : `border-zinc-200 ${STUDIO_INPUT_OK}`
  } ${STUDIO_INPUT_LOCKED}`;

/**
 * Dentro de Ohara Studio (`[data-studio]`, Marfil o Noche) los campos usan los tokens st-*. Las páginas públicas
 * (/envio, link personal) usan `look="public"` (Noir & Oro). Ver docs/STUDIO_DESIGN_SYSTEM.md.
 */
const STUDIO_INPUT =
  "[[data-studio]_&]:rounded-st [[data-studio]_&]:text-st-ink [[data-studio]_&]:placeholder:text-st-faint [[data-studio]_&]:focus:border-st-gold [[data-studio]_&]:focus:ring-[3px] [[data-studio]_&]:focus:ring-st-focus/35";
const STUDIO_INPUT_OK = "[[data-studio]_&]:border-st-border [[data-studio]_&]:bg-st-surface";
/** Bloqueado (lo manda Palmstreet): se lee pero no se escribe. */
const STUDIO_INPUT_LOCKED =
  "disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-500 [[data-studio]_&]:disabled:bg-st-muted [[data-studio]_&]:disabled:text-st-subtle";
const STUDIO_INPUT_ERROR = "[[data-studio]_&]:border-st-live-line [[data-studio]_&]:bg-st-live-soft";

/** Noir & Oro: campo en píldora (16 px) y borde rojo con error. */
const publicInputCls = (error?: string) => cn(fieldCls, error && "border-oh-live ring-oh-live/25");

/** Flecha propia para el select en píldora (lo público). */
function SelectBox({ pub, children }: { pub: boolean; children: React.ReactNode }) {
  if (!pub) return <>{children}</>;
  return (
    <div className="relative">
      {children}
      <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-oh-subtle" aria-hidden />
    </div>
  );
}

// ─── Estado y ciudad (formularios del comprador) ───────────────────────────

/** Estado y ciudad que salen del C.P. (catálogo de Correos): se ven, no se escriben. Antes del C.P., cómo se llenan. */
function PlaceFromCp({ pub, state, city, ready, error }: { pub: boolean; state: string; city: string; ready: boolean; error?: string }) {
  const { tx } = useI18n();
  const text = ready ? [city, state].filter(Boolean).join(", ") : "";
  return (
    <Field
      look={pub ? "public" : "studio"}
      label={tx("Ciudad y estado", "City and state")}
      error={error}
      hint={ready ? tx("Salen solos de tu código postal.", "Filled in automatically from your ZIP code.") : undefined}
      wide
    >
      <div
        aria-live="polite"
        className={cn(
          pub ? cn(fieldCls, "flex items-center gap-2 bg-oh-muted") : "flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm",
          error && pub && "border-oh-live",
        )}
      >
        {text ? (
          <>
            <Check className={pub ? "h-4 w-4 shrink-0 text-oh-ok" : "h-4 w-4 shrink-0 text-emerald-600"} aria-hidden />
            <span className={pub ? "truncate font-semibold text-oh-ink" : "truncate font-medium text-zinc-800"}>{text}</span>
          </>
        ) : (
          <span className={pub ? "text-oh-faint" : "text-zinc-400"}>
            {tx("Escribe tu código postal y se llenan solos", "Enter your ZIP code and they fill in automatically")}
          </span>
        )}
      </div>
    </Field>
  );
}

/** C.P. que no está en el catálogo: elige su estado (32) y su ciudad o municipio de la lista oficial. */
function PlacePicker({
  pub,
  state,
  city,
  errors,
  onChange,
}: {
  pub: boolean;
  state: string;
  city: string;
  errors?: AddressFieldErrors;
  onChange: (next: { state: string; city: string }) => void;
}) {
  const { tx } = useI18n();
  const look: AddressLook = pub ? "public" : "studio";
  const selected = matchState(state);
  const [places, setPlaces] = useState<{ state: string; list: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!selected) return;
    let alive = true;
    setFailed(false);
    fetch(`/api/envio/municipios?estado=${encodeURIComponent(selected)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { places: string[] }) => alive && setPlaces({ state: selected, list: data.places ?? [] }))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [selected]);
  const list = places?.state === selected ? places.list : null;
  const selectCls = pub ? cn(publicInputCls(), "appearance-none pr-11") : studioInputCls();

  return (
    <>
      <Field
        look={look}
        label={tx("Estado", "State")}
        error={errors?.state}
        hint={tx("No encontramos tu C.P.: elígelo de la lista.", "We couldn't find your ZIP code: pick it from the list.")}
      >
        <SelectBox pub={pub}>
          <select
            value={selected ?? ""}
            onChange={(e) => onChange({ state: e.target.value, city: "" })}
            autoComplete="address-level1"
            className={cn(selectCls, errors?.state && pub && "border-oh-live")}
          >
            <option value="">{tx("Elige tu estado", "Pick your state")}</option>
            {MX_STATE_NAMES.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </SelectBox>
      </Field>
      <Field look={look} label={tx("Ciudad o municipio", "City")} error={errors?.city}>
        {!selected ? (
          <div className={pub ? cn(fieldCls, "flex items-center bg-oh-muted text-oh-faint") : "rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-400"}>
            {tx("Primero elige tu estado", "Pick your state first")}
          </div>
        ) : list?.length ? (
          <SelectBox pub={pub}>
            <select
              value={list.includes(city) ? city : ""}
              onChange={(e) => onChange({ state: selected, city: e.target.value })}
              autoComplete="address-level2"
              className={cn(selectCls, errors?.city && pub && "border-oh-live")}
            >
              <option value="">{tx("Elige tu ciudad o municipio", "Pick your city")}</option>
              {list.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </SelectBox>
        ) : failed || list ? (
          <input
            value={city}
            onChange={(e) => onChange({ state: selected, city: e.target.value })}
            autoComplete="address-level2"
            placeholder={tx("Escríbela completa", "Type the full name")}
            className={pub ? publicInputCls(errors?.city) : studioInputCls(errors?.city)}
          />
        ) : (
          <div className={pub ? cn(fieldCls, "flex items-center gap-2 bg-oh-muted text-oh-faint") : "flex items-center gap-2 px-3 py-2 text-sm text-zinc-400"}>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {tx("Cargando ciudades…", "Loading cities…")}
          </div>
        )}
      </Field>
    </>
  );
}

type FieldProps = { label: string; error?: string; hint?: string; wide?: boolean; children: React.ReactNode };

function Field({ label, error, hint, wide, children, look = "studio" }: FieldProps & { look?: AddressLook }) {
  if (look === "public") {
    return (
      <label className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")}>
        <span className="text-sm font-semibold text-oh-ink">{label}</span>
        {children}
        {error ? (
          <span className="px-1 text-[13px] font-semibold leading-snug text-oh-live">{error}</span>
        ) : hint ? (
          <span className="px-1 text-[13px] leading-snug text-oh-subtle">{hint}</span>
        ) : null}
      </label>
    );
  }
  return (
    <label className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-xs font-medium text-zinc-700 [[data-studio]_&]:text-st-text">{label}</span>
      {children}
      {error ? <span className="text-xs font-medium text-rose-600 [[data-studio]_&]:text-st-live-ink">{error}</span> : hint ? <span className="text-xs text-zinc-500 [[data-studio]_&]:text-st-subtle">{hint}</span> : null}
    </label>
  );
}

/** Resumen de una dirección (texto plano, en líneas). */
export function AddressSummary({
  address,
  className = "",
  look = "studio",
}: {
  address: Partial<AddressDraft>;
  className?: string;
  /** Aspecto: "studio" (por defecto) o "public" (Noir & Oro). */
  look?: AddressLook;
}) {
  const { tx } = useI18n();
  if (look === "public") {
    return (
      <div className={cn("flex flex-col gap-1 text-[15px] leading-relaxed text-oh-ink", className)}>
        <span className="font-semibold">{address.recipientName}</span>
        <span className="text-oh-subtle">
          <span className="font-oh-mono tabular-nums">{formatPhone(address.phone ?? "")}</span>
          {address.email ? ` · ${address.email}` : ""}
        </span>
        <span>
          {address.street}
          {address.interior ? tx(`, Int. ${address.interior}`, `, Unit ${address.interior}`) : ""}
        </span>
        <span>
          {address.colonia ? `Col. ${address.colonia}, ` : ""}
          {tx("C.P.", "ZIP")} <span className="font-oh-mono tabular-nums">{address.postalCode}</span>
        </span>
        <span>
          {address.city}, {address.state}
        </span>
        {address.references ? <span className="text-oh-subtle">{address.references}</span> : null}
      </div>
    );
  }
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
