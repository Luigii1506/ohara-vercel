"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Info,
  Link2Off,
  Loader2,
  Lock,
  PackageCheck,
  PencilLine,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import {
  emailProblem,
  phoneProblem,
  type AddressFieldErrors,
} from "@/lib/shipping/address";
import { checkBuyerAddress, EmailInput, PhoneInput, StreetInputs, streetProblem } from "./BuyerInputs";
import type { MaskedAddress } from "@/lib/shipping/mask";
import { houseNumber } from "@/lib/shipping/addressDoctor";
import {
  AddressFields,
  AddressSummary,
  EMPTY_ADDRESS,
  type AddressDraft,
} from "./AddressFields";
import {
  EnvioError,
  EnvioField as Field,
  EnvioSkeleton,
  Shell,
  envioTextLink,
  fieldErrorCls,
} from "./EnvioShell";
import { btnGhost, btnInk, fieldCls } from "@/components/shop/kit";
import { DisplayTitle } from "@/components/oh/primitives";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Link personal de envío (/envio/<token>). Lo que tenemos del comprador sale
 * TAPADO (quien encuentre el link no saca nada): "Sí, son mis datos" pide solo
 * lo que falta (teléfono, colonia…); "Corregir" pide la dirección completa de
 * nuevo (si ya había una, Ohara revisa el cambio antes del siguiente envío).
 */

type Missing = "recipientName" | "phone" | "colonia" | "email" | "street";
type Info = {
  kind: "personal";
  username: string | null;
  source: "saved" | "palmstreet" | null;
  /** Calle y C.P. vienen de Palmstreet (mandan): se cambian allá, no aquí. */
  fromPalmstreet?: boolean;
  masked: MaskedAddress | null;
  missing: Missing[];
  /** Su calle de Palmstreet ya está y solo falta el número: se pide SOLO el número. */
  streetNeedsNumber?: boolean;
  colonias: string[];
  suggestedColonia: string | null;
  savedAt: string | null;
  expiresAt: string;
};
type Step = "summary" | "confirm" | "form" | "review" | "done";

const MISSING_LABEL: Record<Missing, [string, string]> = {
  recipientName: ["quién recibe", "who's receiving it"],
  phone: ["tu teléfono", "your phone number"],
  colonia: ["tu colonia", "your neighborhood (colonia)"],
  email: ["tu correo", "your email"],
  street: ["el número de tu casa", "your street number"],
};

const FATAL_ES = "Este link ya venció o no existe. Pídele a Ohara uno nuevo por mensaje.";

export default function PersonalEnvio({ token }: { token: string }) {
  const { tx, lang } = useI18n();
  const [info, setInfo] = useState<Info | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatal, setFatal] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("summary");
  const [extra, setExtra] = useState({
    recipientName: "",
    phone: "",
    email: "",
    colonia: "",
    coloniaOther: "",
    interior: "",
    references: "",
    street: "",
    streetNumber: "",
  });
  const [address, setAddress] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/envio/${token}`, { cache: "no-store" });
    const data = res.ok
      ? ((await res.json()) as Info | { kind: string })
      : null;
    if (!data || data.kind !== "personal") {
      setFatal(FATAL_ES);
      return null;
    }
    const personal = data as Info;
    setInfo(personal);
    // Solo se elige de la lista oficial (dueño 2026-12-19): la sugerida sirve si es una de ellas.
    const suggested =
      personal.suggestedColonia &&
      (!personal.colonias.length ||
        personal.colonias.includes(personal.suggestedColonia))
        ? personal.suggestedColonia
        : "";
    setExtra((prev) => ({ ...prev, colonia: prev.colonia || suggested }));
    return personal;
  }, [token]);

  useEffect(() => {
    load()
      .then((data) => {
        if (data && !data.masked) setStep("form");
      })
      .finally(() => setLoading(false));
  }, [load]);

  const submit = async (body: Record<string, unknown>) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/envio/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors(data.errors ?? {});
        setError(data.error ?? tx("No se pudo guardar.", "Couldn't save."));
        return false;
      }
      await load();
      setStep("done");
      setErrors({});
      window.scrollTo({ top: 0, behavior: "smooth" });
      return true;
    } catch {
      setError(tx("Sin conexión. Inténtalo otra vez.", "No connection. Try again."));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const confirm = () => {
    if (!info) return;
    if (!info.missing.length) return submit({ mode: "confirm" });
    setError(null);
    setStep("confirm");
  };

  const sendConfirm = () => {
    const local: AddressFieldErrors = {};
    const colonia = info?.colonias.length
      ? extra.colonia.trim()
      : extra.coloniaOther.trim() || extra.colonia.trim();
    if (
      info?.missing.includes("recipientName") &&
      extra.recipientName.trim().length < 3
    )
      local.recipientName = tx("Escribe el nombre completo de quien recibe.", "Enter the full name of the person receiving it.");
    if (
      info?.missing.includes("phone") &&
      phoneProblem(extra.phone, lang)
    )
      local.phone = phoneProblem(extra.phone, lang) ?? undefined;
    if (info?.missing.includes("colonia") && !colonia)
      local.colonia = info?.colonias.length
        ? tx("Elige tu colonia de la lista.", "Pick your neighborhood (colonia) from the list.")
        : tx("Escribe tu colonia.", "Enter your neighborhood (colonia).");
    if (info?.missing.includes("street")) {
      if (info.streetNeedsNumber) {
        if (!houseNumber(extra.streetNumber))
          local.street = tx(
            "Escribe solo el número de tu casa (ej. 25 o 88A), o toca «Mi casa no tiene número».",
            "Enter just your street number (e.g. 25 or 88A), or tap “My home has no number”.",
          );
      } else {
        const street = streetProblem(extra.street, lang);
        if (street) local.street = street.name ?? street.number;
      }
    }
    if (info?.missing.includes("email")) {
      const email = emailProblem(extra.email, true, lang);
      if (email) local.email = email;
    }
    setErrors(local);
    if (Object.keys(local).length)
      return setError(tx("Revisa los campos marcados.", "Check the highlighted fields."));
    submit({
      mode: "confirm",
      recipientName: extra.recipientName,
      phone: extra.phone,
      email: extra.email,
      colonia,
      street: info?.missing.includes("street") && !info.streetNeedsNumber ? extra.street : undefined,
      streetNumber: info?.missing.includes("street") && info.streetNeedsNumber ? extra.streetNumber : undefined,
      interior: extra.interior,
      references: extra.references,
    });
  };

  const review = () => {
    const local: AddressFieldErrors = checkBuyerAddress(address, lang);
    setErrors(local);
    if (Object.keys(local).length)
      return setError(tx("Revisa los campos marcados.", "Check the highlighted fields."));
    setError(null);
    setStep("review");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (loading) {
    return (
      <Shell>
        <EnvioSkeleton />
      </Shell>
    );
  }
  if (fatal || !info) {
    return (
      <Shell>
        <div className="oh-rise flex flex-col items-center gap-4 py-4 text-center md:py-8">
          <span
            className="flex h-14 w-14 items-center justify-center rounded-oh-card bg-oh-live-soft text-oh-live"
            aria-hidden
          >
            <Link2Off className="h-6 w-6" />
          </span>
          <DisplayTitle as="h2" className="text-2xl md:text-[28px]">
            {tx("Link vencido o no válido", "Expired or invalid link")}
          </DisplayTitle>
          <p className="max-w-sm text-[15px] leading-relaxed text-oh-subtle">
            {fatal === FATAL_ES
              ? tx(FATAL_ES, "This link has expired or doesn't exist. Ask Ohara for a new one by message.")
              : (fatal ?? tx("Link no válido.", "Invalid link."))}
          </p>
          <div className="mt-2 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Link href="/envio" className={`${btnInk} h-12`}>
              {tx("Llenar el formulario", "Fill out the form")}{" "}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href="/tienda"
              className={`${btnGhost} h-12 px-5 text-[15px]`}
            >
              {tx("Ir a la tienda", "Go to the shop")}
            </Link>
          </div>
        </div>
      </Shell>
    );
  }

  const m = info.masked;

  return (
    <Shell
      title={info.username ? tx("Hola,", "Hi,") : tx("Tus datos", "Your shipping")}
      accent={info.username ? `@${info.username}` : tx("de envío", "details")}
      subtitle={
        step === "done"
          ? tx("Ya tenemos tus datos para mandarte tus compras.", "We have your details to ship your orders.")
          : step === "form" || step === "review"
            ? tx(
                "Escribe dónde te mandamos tus compras del live de Ohara TCG.",
                "Tell us where to ship your Ohara TCG live orders.",
              )
            : tx("Revisa que estos sean tus datos de envío.", "Check that these are your shipping details.")
      }
    >
      {error ? <EnvioError>{error}</EnvioError> : null}

      {step === "done" ? (
        <div className="shop-pop flex items-start gap-3 rounded-oh-card bg-oh-ok-soft p-4 text-oh-ink">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oh-surface text-oh-ok"
            aria-hidden
          >
            <PackageCheck className="h-5 w-5" />
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="font-oh-display text-xl leading-tight">
              {tx("¡Listo! Tus datos quedaron guardados.", "Done! Your details are saved.")}
            </span>
            <span className="text-sm">
              {tx(
                "Ohara los usará para tu guía. Si te cambias de casa, vuelve a este link mientras siga activo.",
                "Ohara will use them for your shipping label. If you move, come back to this link while it's still active.",
              )}
            </span>
          </div>
        </div>
      ) : null}

      {(step === "summary" || step === "done") && m ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 rounded-oh-card bg-oh-muted p-4 md:p-5">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">
              <Lock className="h-3.5 w-3.5 text-oh-gold-ink" aria-hidden />{" "}
              {tx("Tapados para cuidar tus datos", "Hidden to protect your data")}
            </span>
            <MaskedRows
              masked={m}
              missing={step === "done" ? [] : info.missing}
              tx={tx}
            />
            {info.source === "palmstreet" && step === "summary" ? (
              <span className="text-[13px] text-oh-subtle">
                {tx("Los tomamos de tu pedido en Palmstreet.", "We took them from your Palmstreet order.")}
              </span>
            ) : null}
          </div>
          {step === "summary" && info.missing.length ? (
            <p className="block text-[15px] text-oh-subtle">
              {tx("Solo nos falta", "We just need")}{" "}
              <b className="font-semibold text-oh-ink">
                {info.missing.map((k) => tx(...MISSING_LABEL[k])).join(tx(" y ", " and "))}
              </b>
              .
            </p>
          ) : null}
          {step === "summary" ? (
            <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
              <button
                type="button"
                onClick={confirm}
                disabled={saving}
                className={`${btnInk} h-12`}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {tx("Sí, son mis datos", "Yes, these are my details")}
              </button>
              {info.fromPalmstreet ? (
                <p className="flex gap-2 rounded-oh-card px-1 py-2 text-[13px] leading-relaxed text-oh-subtle md:flex-1">
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink"
                    aria-hidden
                  />
                  {tx(
                    "¿Te cambiaste de casa? Cambia tu dirección en Palmstreet y aquí se actualiza sola.",
                    "Moved? Change your address in Palmstreet and it updates here on its own.",
                  )}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAddress(EMPTY_ADDRESS);
                    setErrors({});
                    setError(null);
                    setStep("form");
                  }}
                  className={`${btnGhost} h-12`}
                >
                  <PencilLine className="h-4 w-4" /> {tx("No, quiero corregirlos", "No, I want to fix them")}
                </button>
              )}
            </div>
          ) : info.fromPalmstreet ? (
            <p className="flex gap-2 text-[13px] leading-relaxed text-oh-subtle">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink"
                aria-hidden
              />
              {tx(
                "¿Te cambiaste de casa? Cambia tu dirección en Palmstreet y aquí se actualiza sola.",
                "Moved? Change your address in Palmstreet and it updates here on its own.",
              )}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setStep("form")}
              className={envioTextLink}
            >
              {tx("Cambiar mis datos", "Change my details")}
            </button>
          )}
        </section>
      ) : null}

      {step === "confirm" ? (
        <section className="grid gap-5 sm:grid-cols-2 sm:gap-x-4">
          {info.missing.includes("recipientName") ? (
            <Field
              wide
              label={tx("Nombre completo de quien recibe", "Full name of the person receiving it")}
              error={errors.recipientName}
            >
              <input
                value={extra.recipientName}
                onChange={(e) =>
                  setExtra({ ...extra, recipientName: e.target.value })
                }
                autoComplete="name"
                className={cn(fieldCls, errors.recipientName && fieldErrorCls)}
              />
            </Field>
          ) : null}
          {info.missing.includes("street") && info.streetNeedsNumber ? (
            <Field
              wide
              label={tx("Número de tu casa", "Your street number")}
              hint={tx(
                "Tu calle ya la tenemos de tu pedido en Palmstreet, pero sin el número. Escribe solo el número exterior (el de la fachada).",
                "We have your street from your Palmstreet order, but without the number. Enter just the street number (the one on the front of your home).",
              )}
              error={errors.street}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  value={extra.streetNumber === "S/N" ? "" : extra.streetNumber}
                  onChange={(e) => setExtra({ ...extra, streetNumber: e.target.value.slice(0, 12) })}
                  inputMode="text"
                  placeholder={extra.streetNumber === "S/N" ? tx("Sin número", "No number") : tx("Ej. 25 o 88A", "E.g. 25 or 88A")}
                  disabled={extra.streetNumber === "S/N"}
                  className={cn(fieldCls, "sm:max-w-[12rem]", errors.street && fieldErrorCls)}
                />
                <button
                  type="button"
                  onClick={() => setExtra({ ...extra, streetNumber: extra.streetNumber === "S/N" ? "" : "S/N" })}
                  className={cn(btnGhost, "justify-center")}
                  aria-pressed={extra.streetNumber === "S/N"}
                >
                  {extra.streetNumber === "S/N" ? <Check className="h-4 w-4" /> : null}
                  {tx("Mi casa no tiene número", "My home has no number")}
                </button>
              </div>
            </Field>
          ) : info.missing.includes("street") ? (
            <StreetInputs
              value={extra.street}
              onChange={(street) => setExtra((prev) => ({ ...prev, street }))}
              error={errors.street}
              onError={(street) => setErrors((prev) => ({ ...prev, street }))}
              hint={tx(
                "Tu calle de Palmstreet no trae el número: escríbela aquí con su número.",
                "Your Palmstreet street has no number: type it here with its number.",
              )}
            />
          ) : null}
          {info.missing.includes("phone") ? (
            <Field
              label={tx("Teléfono (10 dígitos)", "Phone (10 digits)")}
              hint={tx("La paquetería te llama si no encuentra tu casa.", "The carrier calls you if they can't find your home.")}
              error={errors.phone}
            >
              <PhoneInput
                value={extra.phone}
                onChange={(phone) => setExtra((prev) => ({ ...prev, phone }))}
                error={errors.phone}
                onError={(phone) => setErrors((prev) => ({ ...prev, phone }))}
              />
            </Field>
          ) : null}
          {info.missing.includes("email") ? (
            <Field
              label={tx("Tu correo", "Your email")}
              hint={tx("Para avisarte de tu envío.", "To send you shipping updates.")}
              error={errors.email}
            >
              <EmailInput
                value={extra.email}
                onChange={(email) => setExtra((prev) => ({ ...prev, email }))}
                error={errors.email}
                onError={(email) => setErrors((prev) => ({ ...prev, email }))}
              />
            </Field>
          ) : null}
          {info.missing.includes("colonia") ? (
            <Field wide label={tx("Tu colonia", "Your neighborhood (colonia)")} error={errors.colonia}>
              {info.colonias.length ? (
                <div className="relative">
                  <select
                    value={extra.colonia}
                    onChange={(e) =>
                      setExtra({ ...extra, colonia: e.target.value })
                    }
                    className={cn(
                      fieldCls,
                      "appearance-none pr-11",
                      errors.colonia && fieldErrorCls,
                    )}
                  >
                    <option value="">{tx("Elige tu colonia…", "Pick your neighborhood (colonia)…")}</option>
                    {info.colonias.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-oh-subtle"
                    aria-hidden
                  />
                </div>
              ) : null}
              {info.colonias.length ? (
                <span className="block px-1 text-[13px] text-oh-subtle">
                  {tx(
                    "¿No aparece tu colonia? Escríbenos: puede que tu código postal esté mal.",
                    "Don't see your neighborhood? Message us: your ZIP code might be wrong.",
                  )}
                </span>
              ) : (
                <input
                  value={extra.coloniaOther}
                  onChange={(e) =>
                    setExtra({ ...extra, coloniaOther: e.target.value })
                  }
                  placeholder={tx("Escribe tu colonia", "Enter your neighborhood (colonia)")}
                  className={cn(fieldCls, errors.colonia && fieldErrorCls)}
                />
              )}
            </Field>
          ) : null}
          {m && !m.interior ? (
            <Field
              label={tx("Número interior (opcional)", "Apt or unit (optional)")}
              hint={tx("Solo el interior: «21», «Depto 4». No repitas tu calle.", "Just the unit: “21”, “Apt 4”. Don't repeat your street.")}
            >
              <input
                value={extra.interior}
                onChange={(e) =>
                  setExtra({ ...extra, interior: e.target.value })
                }
                placeholder={tx("Depto 4, Casa B…", "Apt 4, House B…")}
                className={fieldCls}
              />
            </Field>
          ) : null}
          {m && !m.references ? (
            <Field
              label={tx("Referencias (opcional)", "Delivery notes (optional)")}
              hint={tx("Entre qué calles, color de la casa…", "Cross streets, house color…")}
            >
              <input
                value={extra.references}
                onChange={(e) =>
                  setExtra({ ...extra, references: e.target.value })
                }
                className={fieldCls}
              />
            </Field>
          ) : null}
          <div className="grid grid-cols-2 gap-2 sm:col-span-2 md:ml-auto md:w-[420px]">
            <button
              type="button"
              onClick={() => setStep("summary")}
              className={`${btnGhost} h-12`}
            >
              {tx("Atrás", "Back")}
            </button>
            <button
              type="button"
              onClick={sendConfirm}
              disabled={saving}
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

      {step === "form" ? (
        <section className="flex flex-col gap-4">
          {info.source === "saved" ? (
            <p className="block rounded-oh-card bg-oh-warn-soft px-4 py-3 text-[13px] font-medium leading-relaxed text-oh-warn">
              {tx(
                "Escribe tu dirección completa. Por seguridad, Ohara revisa los cambios antes de tu siguiente envío.",
                "Enter your full address. For your security, Ohara reviews changes before your next shipment.",
              )}
            </p>
          ) : null}
          <AddressFields
            value={address}
            onChange={setAddress}
            errors={errors}
            emailRequired
            officialOnly
            look="public"
          />
          <div className="grid grid-cols-2 gap-2 md:ml-auto md:w-[420px]">
            {m ? (
              <button
                type="button"
                onClick={() => setStep("summary")}
                className={`${btnGhost} h-12`}
              >
                {tx("Atrás", "Back")}
              </button>
            ) : (
              <span />
            )}
            <button type="button" onClick={review} className={`${btnInk} h-12`}>
              {tx("Revisar", "Review")}
            </button>
          </div>
        </section>
      ) : null}

      {step === "review" ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-oh-card bg-oh-muted p-4 md:p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">
              {tx("Confirma que esté bien", "Make sure it's right")}
            </span>
            <AddressSummary address={address} look="public" />
          </div>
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
              onClick={() => submit({ ...address, mode: "replace" })}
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

      <p className="flex items-start gap-2 border-t border-oh-border pt-4 text-[13px] leading-relaxed text-oh-subtle">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink"
          aria-hidden
        />
        {tx(
          "Este link es solo tuyo: no lo compartas. Tus datos solo los usa Ohara TCG para enviarte tus compras y nunca se muestran completos aquí.",
          "This link is just for you: don't share it. Ohara TCG only uses your details to ship your orders, and they're never shown in full here.",
        )}
      </p>
    </Shell>
  );
}

function MaskedRows({
  masked: m,
  missing,
  tx,
}: {
  masked: MaskedAddress;
  missing: Missing[];
  tx: (es: string, en: string) => string;
}) {
  const EN: Record<string, string> = {
    Recibe: "Recipient",
    Calle: "Street",
    Colonia: "Neighborhood (colonia)",
    Ciudad: "City",
    "C.P.": "ZIP code",
    Teléfono: "Phone",
    Correo: "Email",
  };
  const rows: [string, string | null][] = [
    ["Recibe", missing.includes("recipientName") ? null : m.recipientName],
    [
      "Calle",
      missing.includes("street")
        ? null
        : m.street
          ? `${m.street}${m.interior ? tx(" · con interior", " · with unit") : ""}`
          : null,
    ],
    ["Colonia", missing.includes("colonia") ? null : m.colonia],
    [
      "Ciudad",
      m.city && m.state ? `${m.city}, ${m.state}` : (m.city ?? m.state),
    ],
    ["C.P.", m.postalCode],
    ["Teléfono", missing.includes("phone") ? null : m.phone],
    ["Correo", missing.includes("email") ? null : m.email],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-[15px]">
      {rows
        .filter(
          ([label, value]) =>
            value ||
            label === "Teléfono" ||
            label === "Colonia" ||
            label === "Recibe" ||
            label === "Correo" ||
            label === "Calle",
        )
        .map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-oh-subtle">{tx(label, EN[label] ?? label)}</dt>
            <dd
              className={
                value
                  ? "min-w-0 break-words font-semibold text-oh-ink"
                  : "font-semibold text-oh-warn"
              }
            >
              {value ? (
                value
              ) : (
                <span className="inline-flex h-6 items-center rounded-oh-badge bg-oh-warn-soft px-2.5 text-xs font-semibold text-oh-warn">
                  {tx("Falta", "Missing")}
                </span>
              )}
            </dd>
          </div>
        ))}
    </dl>
  );
}
