"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, MapPin, PackageCheck, ShieldCheck } from "lucide-react";
import { normalizePhone, streetIncomplete, type AddressFieldErrors } from "@/lib/shipping/address";
import { AddressFields, AddressSummary, EMPTY_ADDRESS, toDraft, type AddressDraft } from "./AddressFields";
import PersonalEnvio from "./PersonalEnvio";
import { ColoniaPicker } from "./ColoniaPicker";
import { Shell } from "./EnvioShell";

/**
 * Formulario de envío para compradores del stream.
 *  - /envio/<token>: link personal que manda Ohara (PersonalEnvio: datos tapados).
 *  - /envio: formulario abierto, sin código. Por defecto pide SOLO lo que Palmstreet
 *    no nos da (teléfono, colonia, interior/referencias) y usa la dirección de su
 *    pedido; "otra dirección" = completa (la revisa Ohara antes del envío). Nunca
 *    muestra nada de lo que tenemos de nadie.
 */

type Extras = { recipientName: string; phone: string; email: string; postalCode: string; colonia: string; street: string; interior: string; references: string };
type OpenInfo = {
  kind: "open";
  username: string | null;
  mode: "extras" | "full";
  address: Partial<AddressDraft> | null;
  extras: Partial<Extras> | null;
  code: string | null;
  confirmed: boolean;
  savedAt: string | null;
};
type Where = "palmstreet" | "other";

const OPEN_TOKEN_KEY = "ohara-envio-token";
const EMPTY_EXTRAS: Extras = { recipientName: "", phone: "", email: "", postalCode: "", colonia: "", street: "", interior: "", references: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const inputCls = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm";

export default function EnvioClient({ token }: { token?: string }) {
  return token ? <PersonalEnvio token={token} /> : <OpenEnvio />;
}

function OpenEnvio() {
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [where, setWhere] = useState<Where>("palmstreet");
  const [extras, setExtras] = useState<Extras>(EMPTY_EXTRAS);
  const [address, setAddress] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [step, setStep] = useState<"form" | "review" | "done">("form");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (t: string) => {
    const res = await fetch(`/api/envio/${t}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as OpenInfo | { kind: string };
    return data.kind === "open" ? (data as OpenInfo) : null;
  }, []);

  // Lo que este navegador ya mandó antes (para ver su código o cambiarlo).
  useEffect(() => {
    const t = localStorage.getItem(OPEN_TOKEN_KEY);
    if (!t) return setLoading(false);
    load(t)
      .then((data) => {
        if (!data) return localStorage.removeItem(OPEN_TOKEN_KEY);
        setUsername(data.username ?? "");
        if (data.mode === "extras") {
          setWhere("palmstreet");
          setExtras({ ...EMPTY_EXTRAS, ...Object.fromEntries(Object.entries(data.extras ?? {}).map(([k, v]) => [k, v ?? ""])) });
        } else {
          setWhere("other");
          if (data.address) setAddress(toDraft(data.address));
        }
        if (data.savedAt) setStep("done");
      })
      .finally(() => setLoading(false));
  }, [load]);

  // Revisar solo valida aquí; se guarda hasta "Guardar" (el servidor vuelve a validar).
  const review = () => {
    setError(null);
    const local = where === "palmstreet" ? checkExtras(extras) : checkAddress(address);
    setErrors(local);
    if (username.replace(/^@+/, "").trim().length < 2) return setError("Escribe tu usuario de Palmstreet.");
    if (Object.keys(local).length) return setError("Revisa los campos marcados.");
    setStep("review");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const body = where === "palmstreet" ? { mode: "extras", ...extras } : { mode: "full", ...address };
      const res = await fetch("/api/envio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, username }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors ?? {});
        setError(data.error ?? "No se pudo guardar.");
        setStep("form");
        return;
      }
      localStorage.setItem(OPEN_TOKEN_KEY, data.token);
      setStep("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Sin conexión. Inténtalo otra vez.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Shell>
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      </Shell>
    );
  }

  const cleanUser = username.replace(/^@+/, "");

  return (
    <Shell>
      <header className="flex flex-col gap-1">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white">
          <MapPin className="h-6 w-6" />
        </span>
        <h1 className="mt-2 text-2xl font-black text-slate-900">Datos de envío</h1>
        <p className="text-sm text-slate-500">
          {step === "done"
            ? "Ya tenemos tus datos."
            : "Tu calle y código postal ya nos llegan de tu pedido en Palmstreet. Solo nos falta lo que Palmstreet no nos da."}
        </p>
      </header>

      {step === "form" ? (
        <section className="flex flex-col gap-4">
          <Field label="Tu usuario de Palmstreet">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
              placeholder="@tu_usuario"
              autoCapitalize="off"
              autoCorrect="off"
              className={inputCls}
            />
          </Field>

          {/* Palmstreet manda (decisión del dueño 2026-12-15): ya no se ofrece «A otra dirección»; solo sale
              para un registro viejo que la traía. Si se cambió de casa, la cambia en Palmstreet. */}
          {where === "other" ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-slate-600">¿A dónde te lo mandamos?</span>
            <div className="grid gap-2">
              <WhereOption
                active={(where as Where) === "palmstreet"}
                onClick={() => setWhere("palmstreet")}
                title="A la dirección de mi pedido en Palmstreet"
                hint="Solo te pedimos teléfono, correo y colonia."
              />
              <WhereOption
                active={where === "other"}
                onClick={() => setWhere("other")}
                title="A otra dirección"
                hint="La escribes completa."
              />
            </div>
          </div>
          ) : (
            <p className="rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
              Te lo mandamos a la dirección de tu pedido en Palmstreet (si ya la tenemos, usamos esa). ¿Te cambiaste de casa? Cámbiala en
              Palmstreet.
            </p>
          )}

          {where === "palmstreet" ? (
            <div className="flex flex-col gap-4">
              <Field label="Nombre completo de quien recibe" hint="Como en su identificación." error={errors.recipientName}>
                <input
                  value={extras.recipientName}
                  onChange={(e) => setExtras({ ...extras, recipientName: e.target.value })}
                  maxLength={60}
                  autoComplete="name"
                  className={inputCls}
                />
              </Field>
              <Field label="Teléfono (10 dígitos)" hint="La paquetería te llama si no encuentra tu casa." error={errors.phone}>
                <input
                  value={extras.phone}
                  onChange={(e) => setExtras({ ...extras, phone: e.target.value })}
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="55 1234 5678"
                  className={inputCls}
                />
              </Field>
              <Field label="Tu correo" hint="Para avisarte de tu envío." error={errors.email}>
                <input
                  value={extras.email}
                  onChange={(e) => setExtras({ ...extras, email: e.target.value })}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="tucorreo@gmail.com"
                  className={inputCls}
                />
              </Field>
              <Field label="Tu código postal" hint="El mismo de tu dirección en Palmstreet." error={errors.postalCode}>
                <input
                  value={extras.postalCode}
                  onChange={(e) => setExtras({ ...extras, postalCode: e.target.value.replace(/\D/g, "").slice(0, 5) })}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  placeholder="03100"
                  className={inputCls}
                />
              </Field>
              <Field label="Tu colonia" hint="Elígela de la lista: así la paquetería la encuentra." error={errors.colonia}>
                <ColoniaPicker
                  postalCode={extras.postalCode}
                  value={extras.colonia}
                  onChange={(colonia) => setExtras((prev) => ({ ...prev, colonia }))}
                  error={errors.colonia}
                />
              </Field>
              <Field label="Calle y número exterior" hint="Si tu casa no tiene número, pon «S/N»." error={errors.street}>
                <input
                  value={extras.street}
                  onChange={(e) => setExtras({ ...extras, street: e.target.value })}
                  autoComplete="address-line1"
                  placeholder="Av. Revolución 1234"
                  className={inputCls}
                />
              </Field>
              <Field label="Número interior (opcional)" hint="Solo el interior: «21», «Depto 4». No repitas tu calle.">
                <input
                  value={extras.interior}
                  onChange={(e) => setExtras({ ...extras, interior: e.target.value })}
                  placeholder="Depto 4, Casa B…"
                  className={inputCls}
                />
              </Field>
              <Field label="Referencias (opcional)" hint="Entre qué calles, color de la casa…">
                <input value={extras.references} onChange={(e) => setExtras({ ...extras, references: e.target.value })} className={inputCls} />
              </Field>
            </div>
          ) : (
            <AddressFields value={address} onChange={setAddress} errors={errors} emailRequired officialOnly />
          )}

          {error ? <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}
          <button type="button" onClick={review} className="h-12 rounded-2xl bg-slate-900 text-base font-black text-white hover:bg-slate-700">
            Revisar
          </button>
        </section>
      ) : null}

      {step === "review" ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Confirma que esté bien</span>
            <span className="text-sm text-slate-600">
              Palmstreet: <b>@{cleanUser}</b>
            </span>
            {where === "palmstreet" ? <ExtrasSummary extras={extras} /> : <AddressSummary address={address} />}
          </div>
          {error ? <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setStep("form")} className="h-12 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700">
              Corregir
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-black text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar
            </button>
          </div>
        </section>
      ) : null}

      {step === "done" ? (
        <section className="flex flex-col gap-4">
          <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900">
            <PackageCheck className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="flex flex-col gap-0.5">
              <span className="font-black">¡Listo! Ya tenemos tus datos.</span>
              <span className="text-sm">
                {where === "palmstreet"
                  ? "Te mandamos tus compras a la dirección de tu pedido en Palmstreet."
                  : "Ohara revisa tu dirección antes de mandarte tus compras."}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 p-4">
            {where === "palmstreet" ? (
              <>
                <span className="text-sm text-slate-600">Enviamos a la dirección de tu pedido en Palmstreet con:</span>
                <ExtrasSummary extras={extras} />
              </>
            ) : (
              <AddressSummary address={address} />
            )}
            <button type="button" onClick={() => setStep("form")} className="self-start text-sm font-bold text-sky-700 hover:underline">
              Cambiar mis datos
            </button>
          </div>
        </section>
      ) : null}

      <p className="flex items-start gap-2 text-xs text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        Tus datos solo los usa Ohara TCG para enviarte tus compras. No se publican ni se comparten fuera de la paquetería.
      </p>
    </Shell>
  );
}

function WhereOption({ active, onClick, title, hint }: { active: boolean; onClick: () => void; title: string; hint: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-start gap-3 rounded-2xl border p-3 text-left transition ${
        active ? "border-slate-900 bg-slate-900/[0.03] ring-1 ring-slate-900" : "border-slate-200 bg-white hover:border-slate-300"
      }`}
    >
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
          active ? "border-slate-900 bg-slate-900" : "border-slate-300"
        }`}
      >
        {active ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
      </span>
      <span className="flex flex-col">
        <span className="text-sm font-bold text-slate-900">{title}</span>
        <span className="text-xs text-slate-500">{hint}</span>
      </span>
    </button>
  );
}

function ExtrasSummary({ extras }: { extras: Extras }) {
  const rows: [string, string][] = [
    ["Recibe", extras.recipientName],
    ["Teléfono", extras.phone],
    ["Correo", extras.email],
    ["C.P.", extras.postalCode],
    ["Colonia", extras.colonia],
    ["Calle", extras.street],
    ["Interior", extras.interior],
    ["Referencias", extras.references],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {rows
        .filter(([, value]) => value.trim())
        .map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-500">{label}</dt>
            <dd className="font-semibold text-slate-900">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-bold text-slate-600">{label}</span>
      {children}
      {hint && !error ? <span className="text-xs text-slate-400">{hint}</span> : null}
      {error ? <span className="text-xs font-semibold text-rose-600">{error}</span> : null}
    </label>
  );
}

const digits = (value: string) => value.replace(/\D/g, "");

/** Revisión rápida en el navegador (el servidor vuelve a validar al guardar). */
function checkExtras(e: Extras) {
  const errors: AddressFieldErrors = {};
  if (e.recipientName.trim().length < 3) errors.recipientName = "Escribe el nombre completo de quien recibe.";
  if (normalizePhone(e.phone).length !== 10) errors.phone = "El teléfono debe tener 10 dígitos.";
  if (!e.email.trim()) errors.email = "Escribe tu correo.";
  else if (!EMAIL_RE.test(e.email.trim())) errors.email = "Revisa el correo.";
  if (digits(e.postalCode).length !== 5) errors.postalCode = "El código postal tiene 5 dígitos.";
  if (!e.colonia.trim()) errors.colonia = "Elige tu colonia.";
  if (streetIncomplete(e.street)) errors.street = "Escribe la calle y el número exterior (o «S/N» si tu casa no tiene).";
  return errors;
}

function checkAddress(a: AddressDraft) {
  const errors: AddressFieldErrors = {};
  if (a.recipientName.trim().length < 3) errors.recipientName = "Escribe el nombre completo de quien recibe.";
  if (normalizePhone(a.phone).length !== 10) errors.phone = "El teléfono debe tener 10 dígitos.";
  if (!a.email.trim()) errors.email = "Escribe tu correo.";
  else if (!EMAIL_RE.test(a.email.trim())) errors.email = "Revisa el correo.";
  if (a.postalCode.length !== 5) errors.postalCode = "El código postal tiene 5 dígitos.";
  if (!a.state.trim()) errors.state = "Falta el estado.";
  if (!a.city.trim()) errors.city = "Falta la ciudad o municipio.";
  if (!a.colonia.trim()) errors.colonia = "Falta la colonia.";
  if (streetIncomplete(a.street)) errors.street = "Escribe la calle y el número exterior (o «S/N» si tu casa no tiene).";
  return errors;
}
