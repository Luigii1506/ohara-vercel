"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Info, Loader2, PackageCheck, ShieldCheck } from "lucide-react";
import {
  emailProblem,
  formatPhone,
  phoneProblem,
  type AddressFieldErrors,
} from "@/lib/shipping/address";
import { checkBuyerAddress, EmailInput, PhoneInput, StreetInputs, streetProblem } from "./BuyerInputs";
import {
  AddressFields,
  AddressSummary,
  EMPTY_ADDRESS,
  toDraft,
  type AddressDraft,
} from "./AddressFields";
import PersonalEnvio from "./PersonalEnvio";
import { MyAddresses } from "./MyAddresses";
import type { MyAddresses as MyAddressesData } from "@/lib/shipping/myAddresses";
import Link from "next/link";
import { ColoniaPicker } from "./ColoniaPicker";
import {
  EnvioError,
  EnvioField as Field,
  EnvioSkeleton,
  Shell,
  envioTextLink,
  fieldErrorCls,
} from "./EnvioShell";
import { btnGhost, btnInk, fieldCls } from "@/components/shop/kit";
import { cn } from "@/lib/utils";

/**
 * Formulario de envío para compradores del stream.
 *  - /envio/<token>: link personal que manda Ohara (PersonalEnvio: datos tapados).
 *  - /envio: formulario abierto, sin código. Por defecto pide SOLO lo que Palmstreet
 *    no nos da (teléfono, colonia, interior/referencias) y usa la dirección de su
 *    pedido; "otra dirección" = completa (la revisa Ohara antes del envío). Nunca
 *    muestra nada de lo que tenemos de nadie.
 */

type Extras = {
  recipientName: string;
  phone: string;
  email: string;
  postalCode: string;
  colonia: string;
  street: string;
  interior: string;
  references: string;
};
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
const EMPTY_EXTRAS: Extras = {
  recipientName: "",
  phone: "",
  email: "",
  postalCode: "",
  colonia: "",
  street: "",
  interior: "",
  references: "",
};
const inputCls = fieldCls;

export default function EnvioClient({ token }: { token?: string }) {
  return token ? <PersonalEnvio token={token} /> : <OpenEnvio />;
}

type Me = { state: "anon" } | { state: "unlinked" } | Extract<MyAddressesData, { state: "linked" }>;

function OpenEnvio() {
  const [loading, setLoading] = useState(true);
  // Con sesión y Palmstreet vinculado: sus direcciones («Mis direcciones»), sin pedirle su usuario.
  const [me, setMe] = useState<Me | null>(null);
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
    const mine = fetch("/api/envio/mias", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<Me>) : ({ state: "anon" } as Me)))
      .catch(() => ({ state: "anon" }) as Me)
      .then(setMe);
    const t = localStorage.getItem(OPEN_TOKEN_KEY);
    if (!t) {
      mine.finally(() => setLoading(false));
      return;
    }
    load(t)
      .then((data) => {
        if (!data) return localStorage.removeItem(OPEN_TOKEN_KEY);
        setUsername(data.username ?? "");
        if (data.mode === "extras") {
          setWhere("palmstreet");
          setExtras({
            ...EMPTY_EXTRAS,
            ...Object.fromEntries(
              Object.entries(data.extras ?? {}).map(([k, v]) => [k, v ?? ""]),
            ),
          });
        } else {
          setWhere("other");
          if (data.address) setAddress(toDraft(data.address));
        }
        if (data.savedAt) setStep("done");
      })
      .finally(() => mine.finally(() => setLoading(false)));
  }, [load]);

  // Revisar solo valida aquí; se guarda hasta "Guardar" (el servidor vuelve a validar).
  const review = () => {
    setError(null);
    const local =
      where === "palmstreet" ? checkExtras(extras) : checkAddress(address);
    setErrors(local);
    if (username.replace(/^@+/, "").trim().length < 2)
      return setError("Escribe tu usuario de Palmstreet.");
    if (Object.keys(local).length)
      return setError("Revisa los campos marcados.");
    setStep("review");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const body =
        where === "palmstreet"
          ? { mode: "extras", ...extras }
          : { mode: "full", ...address };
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
        <EnvioSkeleton />
      </Shell>
    );
  }

  const cleanUser = username.replace(/^@+/, "");

  if (me?.state === "linked") {
    return (
      <Shell title="Tus direcciones" subtitle="Aquí ves a dónde te mandamos tus compras. Si cambias algo, Ohara lo revisa antes de tu próximo envío.">
        <MyAddresses initial={me} />
      </Shell>
    );
  }

  return (
    <Shell
      subtitle={
        step === "done"
          ? "Ya tenemos tus datos."
          : "Tu calle y código postal ya nos llegan de tu pedido en Palmstreet. Solo nos falta lo que Palmstreet no nos da."
      }
    >
      {step === "form" ? (
        <section className="flex flex-col gap-4">
          {me?.state === "unlinked" ? (
            <p className="flex flex-col gap-2 rounded-oh-card bg-oh-gold-soft px-4 py-3 text-[13px] leading-relaxed text-oh-ink sm:flex-row sm:items-center sm:justify-between">
              <span>Vincula tu cuenta de Palmstreet en tu perfil y aquí verás tus direcciones sin escribir tu usuario.</span>
              <Link href="/perfil#vincular" className={envioTextLink}>
                Vincular
              </Link>
            </p>
          ) : me?.state === "anon" ? (
            <p className="text-[13px] leading-relaxed text-oh-subtle">
              ¿Tienes cuenta en Ohara?{" "}
              <Link href="/login?callbackUrl=%2Fenvio" className="font-semibold text-oh-gold-ink underline decoration-oh-gold/60 underline-offset-4">
                Inicia sesión
              </Link>{" "}
              para ver tus direcciones.
            </p>
          ) : null}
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
              <span className="text-sm font-semibold text-oh-ink">
                ¿A dónde te lo mandamos?
              </span>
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
            <p className="flex gap-2.5 rounded-oh-card bg-oh-muted px-4 py-3 text-[13px] leading-relaxed text-oh-subtle">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink"
                aria-hidden
              />
              <span>
                Te lo mandamos a la dirección de tu pedido en Palmstreet (si ya
                la tenemos, usamos esa). ¿Te cambiaste de casa? Cámbiala en
                Palmstreet.
              </span>
            </p>
          )}

          {where === "palmstreet" ? (
            <div className="grid gap-5 sm:grid-cols-2 sm:gap-x-4">
              <Field
                wide
                label="Nombre completo de quien recibe"
                hint="Como en su identificación."
                error={errors.recipientName}
              >
                <input
                  value={extras.recipientName}
                  onChange={(e) =>
                    setExtras({ ...extras, recipientName: e.target.value })
                  }
                  maxLength={60}
                  autoComplete="name"
                  className={cn(
                    inputCls,
                    errors.recipientName && fieldErrorCls,
                  )}
                />
              </Field>
              <Field
                label="Teléfono (10 dígitos)"
                hint="La paquetería te llama si no encuentra tu casa."
                error={errors.phone}
              >
                <PhoneInput
                  value={extras.phone}
                  onChange={(phone) => setExtras((prev) => ({ ...prev, phone }))}
                  error={errors.phone}
                  onError={(phone) => setErrors((prev) => ({ ...prev, phone }))}
                />
              </Field>
              <Field
                label="Tu correo"
                hint="Para avisarte de tu envío."
                error={errors.email}
              >
                <EmailInput
                  value={extras.email}
                  onChange={(email) => setExtras((prev) => ({ ...prev, email }))}
                  error={errors.email}
                  onError={(email) => setErrors((prev) => ({ ...prev, email }))}
                />
              </Field>
              <Field
                label="Tu código postal"
                hint="El mismo de tu dirección en Palmstreet."
                error={errors.postalCode}
              >
                <input
                  value={extras.postalCode}
                  onChange={(e) =>
                    setExtras({
                      ...extras,
                      postalCode: e.target.value.replace(/\D/g, "").slice(0, 5),
                    })
                  }
                  inputMode="numeric"
                  autoComplete="postal-code"
                  placeholder="03100"
                  className={cn(inputCls, errors.postalCode && fieldErrorCls)}
                />
              </Field>
              <Field
                label="Tu colonia"
                hint="Elígela de la lista: así la paquetería la encuentra."
                error={errors.colonia}
              >
                <ColoniaPicker
                  postalCode={extras.postalCode}
                  value={extras.colonia}
                  onChange={(colonia) =>
                    setExtras((prev) => ({ ...prev, colonia }))
                  }
                  error={errors.colonia}
                />
              </Field>
              <StreetInputs
                value={extras.street}
                onChange={(street) => setExtras((prev) => ({ ...prev, street }))}
                error={errors.street}
                onError={(street) => setErrors((prev) => ({ ...prev, street }))}
              />
              <Field
                label="Número interior (opcional)"
                hint="Solo el interior: «21», «Depto 4». No repitas tu calle."
              >
                <input
                  value={extras.interior}
                  onChange={(e) =>
                    setExtras({ ...extras, interior: e.target.value })
                  }
                  placeholder="Depto 4, Casa B…"
                  className={inputCls}
                />
              </Field>
              <Field
                label="Referencias (opcional)"
                hint="Entre qué calles, color de la casa…"
              >
                <input
                  value={extras.references}
                  onChange={(e) =>
                    setExtras({ ...extras, references: e.target.value })
                  }
                  className={inputCls}
                />
              </Field>
            </div>
          ) : (
            <AddressFields
              value={address}
              onChange={setAddress}
              errors={errors}
              emailRequired
              officialOnly
              look="public"
            />
          )}

          {error ? <EnvioError>{error}</EnvioError> : null}
          <button
            type="button"
            onClick={review}
            className={`${btnInk} h-12 w-full md:ml-auto md:w-auto md:min-w-[200px]`}
          >
            Revisar
          </button>
        </section>
      ) : null}

      {step === "review" ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-oh-card bg-oh-muted p-4 md:p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">
              Confirma que esté bien
            </span>
            <span className="text-sm text-oh-subtle">
              Palmstreet:{" "}
              <b className="font-semibold text-oh-ink">@{cleanUser}</b>
            </span>
            {where === "palmstreet" ? (
              <ExtrasSummary extras={extras} />
            ) : (
              <AddressSummary address={address} look="public" />
            )}
          </div>
          {error ? <EnvioError>{error}</EnvioError> : null}
          <div className="grid grid-cols-2 gap-2 md:ml-auto md:w-[420px]">
            <button
              type="button"
              onClick={() => setStep("form")}
              className={`${btnGhost} h-12`}
            >
              Corregir
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className={`${btnInk} h-12`}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}{" "}
              Guardar
            </button>
          </div>
        </section>
      ) : null}

      {step === "done" ? (
        <section className="flex flex-col gap-4">
          <div className="shop-pop flex items-start gap-3 rounded-oh-card bg-oh-ok-soft p-4 text-oh-ink">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oh-surface text-oh-ok"
              aria-hidden
            >
              <PackageCheck className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="font-oh-display text-xl leading-tight">
                ¡Listo! Ya tenemos tus datos.
              </span>
              <span className="text-sm">
                {where === "palmstreet"
                  ? "Te mandamos tus compras a la dirección de tu pedido en Palmstreet."
                  : "Ohara revisa tu dirección antes de mandarte tus compras."}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border p-4 md:p-5">
            {where === "palmstreet" ? (
              <>
                <span className="text-sm text-oh-subtle">
                  Enviamos a la dirección de tu pedido en Palmstreet con:
                </span>
                <ExtrasSummary extras={extras} />
              </>
            ) : (
              <AddressSummary address={address} look="public" />
            )}
            <button
              type="button"
              onClick={() => setStep("form")}
              className={envioTextLink}
            >
              Cambiar mis datos
            </button>
          </div>
        </section>
      ) : null}

      <p className="flex items-start gap-2 border-t border-oh-border pt-4 text-[13px] leading-relaxed text-oh-subtle md:hidden">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink"
          aria-hidden
        />
        Tus datos solo los usa Ohara TCG para enviarte tus compras. No se
        publican ni se comparten fuera de la paquetería.
      </p>
    </Shell>
  );
}

function WhereOption({
  active,
  onClick,
  title,
  hint,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`oh-press flex min-h-[56px] items-start gap-3 rounded-oh-card border p-4 text-left transition-colors ${
        active
          ? "border-oh-gold bg-oh-gold-soft"
          : "border-oh-border bg-oh-surface hover:border-oh-ink/30"
      }`}
    >
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
          active ? "border-oh-primary bg-oh-primary" : "border-oh-border"
        }`}
      >
        {active ? (
          <span className="h-2 w-2 rounded-full bg-oh-on-primary" />
        ) : null}
      </span>
      <span className="flex flex-col">
        <span className="text-[15px] font-semibold text-oh-ink">{title}</span>
        <span className="text-[13px] text-oh-subtle">{hint}</span>
      </span>
    </button>
  );
}

function ExtrasSummary({ extras }: { extras: Extras }) {
  const rows: [string, string][] = [
    ["Recibe", extras.recipientName],
    ["Teléfono", formatPhone(extras.phone)],
    ["Correo", extras.email],
    ["C.P.", extras.postalCode],
    ["Colonia", extras.colonia],
    ["Calle", extras.street],
    ["Interior", extras.interior],
    ["Referencias", extras.references],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-[15px]">
      {rows
        .filter(([, value]) => value.trim())
        .map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-oh-subtle">{label}</dt>
            <dd className="min-w-0 break-words font-semibold text-oh-ink">
              {value}
            </dd>
          </div>
        ))}
    </dl>
  );
}

const digits = (value: string) => value.replace(/\D/g, "");

/** Revisión rápida en el navegador (el servidor vuelve a validar al guardar). */
function checkExtras(e: Extras) {
  const errors: AddressFieldErrors = {};
  if (e.recipientName.trim().length < 3)
    errors.recipientName = "Escribe el nombre completo de quien recibe.";
  const phone = phoneProblem(e.phone);
  if (phone) errors.phone = phone;
  const email = emailProblem(e.email);
  if (email) errors.email = email;
  if (digits(e.postalCode).length !== 5)
    errors.postalCode = "El código postal tiene 5 dígitos.";
  if (!e.colonia.trim()) errors.colonia = "Elige tu colonia.";
  const street = streetProblem(e.street);
  if (street) errors.street = street.name ?? street.number;
  return errors;
}

const checkAddress = (a: AddressDraft): AddressFieldErrors => checkBuyerAddress(a);
