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
import { useI18n } from "@/components/i18n/I18nProvider";
import type { Lang } from "@/lib/i18n/lang";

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
  const { tx, lang } = useI18n();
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
      where === "palmstreet" ? checkExtras(extras, lang) : checkAddress(address, lang);
    setErrors(local);
    if (username.replace(/^@+/, "").trim().length < 2)
      return setError(tx("Escribe tu usuario de Palmstreet.", "Enter your Palmstreet username."));
    if (Object.keys(local).length)
      return setError(tx("Revisa los campos marcados.", "Check the highlighted fields."));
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
        setError(data.error ?? tx("No se pudo guardar.", "Couldn't save."));
        setStep("form");
        return;
      }
      localStorage.setItem(OPEN_TOKEN_KEY, data.token);
      setStep("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError(tx("Sin conexión. Inténtalo otra vez.", "No connection. Try again."));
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
      <Shell
        title={tx("Tus direcciones", "Your addresses")}
        subtitle={tx(
          "Aquí ves a dónde te mandamos tus compras. Si cambias algo, Ohara lo revisa antes de tu próximo envío.",
          "Here's where we ship your orders. If you change something, Ohara reviews it before your next shipment.",
        )}
      >
        <MyAddresses initial={me} />
      </Shell>
    );
  }

  return (
    <Shell
      subtitle={
        step === "done"
          ? tx("Ya tenemos tus datos.", "We have your details.")
          : tx(
              "Tu calle y código postal ya nos llegan de tu pedido en Palmstreet. Solo nos falta lo que Palmstreet no nos da.",
              "Your street and ZIP code come from your Palmstreet order. We only need what Palmstreet doesn't give us.",
            )
      }
    >
      {step === "form" ? (
        <section className="flex flex-col gap-4">
          {me?.state === "unlinked" ? (
            <p className="flex flex-col gap-2 rounded-oh-card bg-oh-gold-soft px-4 py-3 text-[13px] leading-relaxed text-oh-ink sm:flex-row sm:items-center sm:justify-between">
              <span>
                {tx(
                  "Vincula tu cuenta de Palmstreet en tu perfil y aquí verás tus direcciones sin escribir tu usuario.",
                  "Link your Palmstreet account in your profile and you'll see your addresses here without typing your username.",
                )}
              </span>
              <Link href="/perfil#vincular" className={envioTextLink}>
                {tx("Vincular", "Link")}
              </Link>
            </p>
          ) : me?.state === "anon" ? (
            <p className="text-[13px] leading-relaxed text-oh-subtle">
              {tx("¿Tienes cuenta en Ohara?", "Have an Ohara account?")}{" "}
              <Link href="/login?callbackUrl=%2Fenvio" className="font-semibold text-oh-gold-ink underline decoration-oh-gold/60 underline-offset-4">
                {tx("Inicia sesión", "Sign in")}
              </Link>{" "}
              {tx("para ver tus direcciones.", "to see your addresses.")}
            </p>
          ) : null}
          <Field label={tx("Tu usuario de Palmstreet", "Your Palmstreet username")}>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
              placeholder={tx("@tu_usuario", "@your_username")}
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
                {tx("¿A dónde te lo mandamos?", "Where should we ship it?")}
              </span>
              <div className="grid gap-2">
                <WhereOption
                  active={(where as Where) === "palmstreet"}
                  onClick={() => setWhere("palmstreet")}
                  title={tx("A la dirección de mi pedido en Palmstreet", "To the address on my Palmstreet order")}
                  hint={tx("Solo te pedimos teléfono, correo y colonia.", "We only ask for your phone, email and neighborhood (colonia).")}
                />
                <WhereOption
                  active={where === "other"}
                  onClick={() => setWhere("other")}
                  title={tx("A otra dirección", "To another address")}
                  hint={tx("La escribes completa.", "You type the full address.")}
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
                {tx(
                  "Te lo mandamos a la dirección de tu pedido en Palmstreet (si ya la tenemos, usamos esa). ¿Te cambiaste de casa? Cámbiala en Palmstreet.",
                  "We ship to the address on your Palmstreet order (if we already have it, we use that one). Moved? Change it in Palmstreet.",
                )}
              </span>
            </p>
          )}

          {where === "palmstreet" ? (
            <div className="grid gap-5 sm:grid-cols-2 sm:gap-x-4">
              <Field
                wide
                label={tx("Nombre completo de quien recibe", "Full name of the person receiving it")}
                hint={tx("Como en su identificación.", "As it appears on their ID.")}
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
                label={tx("Teléfono (10 dígitos)", "Phone (10 digits)")}
                hint={tx("La paquetería te llama si no encuentra tu casa.", "The carrier calls you if they can't find your home.")}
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
                label={tx("Tu correo", "Your email")}
                hint={tx("Para avisarte de tu envío.", "To send you shipping updates.")}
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
                label={tx("Tu código postal", "Your ZIP code")}
                hint={tx("El mismo de tu dirección en Palmstreet.", "The same as your Palmstreet address.")}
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
                label={tx("Tu colonia", "Your neighborhood (colonia)")}
                hint={tx("Elígela de la lista: así la paquetería la encuentra.", "Pick it from the list so the carrier can find it.")}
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
                label={tx("Número interior (opcional)", "Apt or unit (optional)")}
                hint={tx("Solo el interior: «21», «Depto 4». No repitas tu calle.", "Just the unit: “21”, “Apt 4”. Don't repeat your street.")}
              >
                <input
                  value={extras.interior}
                  onChange={(e) =>
                    setExtras({ ...extras, interior: e.target.value })
                  }
                  placeholder={tx("Depto 4, Casa B…", "Apt 4, House B…")}
                  className={inputCls}
                />
              </Field>
              <Field
                label={tx("Referencias (opcional)", "Delivery notes (optional)")}
                hint={tx("Entre qué calles, color de la casa…", "Cross streets, house color…")}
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
            {tx("Revisar", "Review")}
          </button>
        </section>
      ) : null}

      {step === "review" ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-oh-card bg-oh-muted p-4 md:p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">
              {tx("Confirma que esté bien", "Make sure it's right")}
            </span>
            <span className="text-sm text-oh-subtle">
              Palmstreet:{" "}
              <b className="font-semibold text-oh-ink">@{cleanUser}</b>
            </span>
            {where === "palmstreet" ? (
              <ExtrasSummary extras={extras} tx={tx} />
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
              {tx("Corregir", "Edit")}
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
              {tx("Guardar", "Save")}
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
                {tx("¡Listo! Ya tenemos tus datos.", "Done! We have your details.")}
              </span>
              <span className="text-sm">
                {where === "palmstreet"
                  ? tx(
                      "Te mandamos tus compras a la dirección de tu pedido en Palmstreet.",
                      "We'll ship your orders to the address on your Palmstreet order.",
                    )
                  : tx(
                      "Ohara revisa tu dirección antes de mandarte tus compras.",
                      "Ohara reviews your address before shipping your orders.",
                    )}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border p-4 md:p-5">
            {where === "palmstreet" ? (
              <>
                <span className="text-sm text-oh-subtle">
                  {tx(
                    "Enviamos a la dirección de tu pedido en Palmstreet con:",
                    "We ship to the address on your Palmstreet order with:",
                  )}
                </span>
                <ExtrasSummary extras={extras} tx={tx} />
              </>
            ) : (
              <AddressSummary address={address} look="public" />
            )}
            <button
              type="button"
              onClick={() => setStep("form")}
              className={envioTextLink}
            >
              {tx("Cambiar mis datos", "Change my details")}
            </button>
          </div>
        </section>
      ) : null}

      <p className="flex items-start gap-2 border-t border-oh-border pt-4 text-[13px] leading-relaxed text-oh-subtle md:hidden">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink"
          aria-hidden
        />
        {tx(
          "Tus datos solo los usa Ohara TCG para enviarte tus compras. No se publican ni se comparten fuera de la paquetería.",
          "Ohara TCG only uses your details to ship your orders. They're never published or shared outside the carrier.",
        )}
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

function ExtrasSummary({ extras, tx }: { extras: Extras; tx: (es: string, en: string) => string }) {
  const rows: [string, string][] = [
    [tx("Recibe", "Recipient"), extras.recipientName],
    [tx("Teléfono", "Phone"), formatPhone(extras.phone)],
    [tx("Correo", "Email"), extras.email],
    [tx("C.P.", "ZIP code"), extras.postalCode],
    [tx("Colonia", "Neighborhood (colonia)"), extras.colonia],
    [tx("Calle", "Street"), extras.street],
    [tx("Interior", "Apt or unit"), extras.interior],
    [tx("Referencias", "Delivery notes"), extras.references],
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
function checkExtras(e: Extras, lang: Lang) {
  const t = (es: string, en: string) => (lang === "en" ? en : es);
  const errors: AddressFieldErrors = {};
  if (e.recipientName.trim().length < 3)
    errors.recipientName = t("Escribe el nombre completo de quien recibe.", "Enter the full name of the person receiving it.");
  const phone = phoneProblem(e.phone, lang);
  if (phone) errors.phone = phone;
  const email = emailProblem(e.email, true, lang);
  if (email) errors.email = email;
  if (digits(e.postalCode).length !== 5)
    errors.postalCode = t("El código postal tiene 5 dígitos.", "The ZIP code has 5 digits.");
  if (!e.colonia.trim()) errors.colonia = t("Elige tu colonia.", "Pick your neighborhood (colonia).");
  const street = streetProblem(e.street, lang);
  if (street) errors.street = street.name ?? street.number;
  return errors;
}

const checkAddress = (a: AddressDraft, lang: Lang): AddressFieldErrors => checkBuyerAddress(a, lang);
