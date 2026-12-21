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
  normalizePhone,
  streetIncomplete,
  type AddressFieldErrors,
} from "@/lib/shipping/address";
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

const MISSING_LABEL: Record<Missing, string> = {
  recipientName: "quién recibe",
  phone: "tu teléfono",
  colonia: "tu colonia",
  email: "tu correo",
  street: "el número de tu casa",
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function PersonalEnvio({ token }: { token: string }) {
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
      setFatal(
        "Este link ya venció o no existe. Pídele a Ohara uno nuevo por mensaje.",
      );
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
        setError(data.error ?? "No se pudo guardar.");
        return false;
      }
      await load();
      setStep("done");
      setErrors({});
      window.scrollTo({ top: 0, behavior: "smooth" });
      return true;
    } catch {
      setError("Sin conexión. Inténtalo otra vez.");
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
      local.recipientName = "Escribe el nombre completo de quien recibe.";
    if (
      info?.missing.includes("phone") &&
      normalizePhone(extra.phone).length !== 10
    )
      local.phone = "El teléfono debe tener 10 dígitos.";
    if (info?.missing.includes("colonia") && !colonia)
      local.colonia = info?.colonias.length
        ? "Elige tu colonia de la lista."
        : "Escribe tu colonia.";
    if (info?.missing.includes("street")) {
      if (info.streetNeedsNumber) {
        if (!houseNumber(extra.streetNumber))
          local.street = "Escribe solo el número de tu casa (ej. 25 o 88A), o toca «Mi casa no tiene número».";
      } else if (streetIncomplete(extra.street))
        local.street =
          "Escribe la calle y el número exterior (o «S/N» si tu casa no tiene).";
    }
    if (info?.missing.includes("email")) {
      if (!extra.email.trim()) local.email = "Escribe tu correo.";
      else if (!EMAIL_RE.test(extra.email.trim()))
        local.email = "Revisa el correo.";
    }
    setErrors(local);
    if (Object.keys(local).length)
      return setError("Revisa los campos marcados.");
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
    const local: AddressFieldErrors = {};
    const a = address;
    if (a.recipientName.trim().length < 3)
      local.recipientName = "Escribe el nombre completo de quien recibe.";
    if (normalizePhone(a.phone).length !== 10)
      local.phone = "El teléfono debe tener 10 dígitos.";
    if (!a.email.trim()) local.email = "Escribe tu correo.";
    else if (!EMAIL_RE.test(a.email.trim())) local.email = "Revisa el correo.";
    if (a.postalCode.length !== 5)
      local.postalCode = "El código postal tiene 5 dígitos.";
    if (!a.state.trim()) local.state = "Falta el estado.";
    if (!a.city.trim()) local.city = "Falta la ciudad o municipio.";
    if (!a.colonia.trim()) local.colonia = "Falta la colonia.";
    if (streetIncomplete(a.street))
      local.street =
        "Escribe la calle y el número exterior (o «S/N» si tu casa no tiene).";
    setErrors(local);
    if (Object.keys(local).length)
      return setError("Revisa los campos marcados.");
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
            Link vencido o no válido
          </DisplayTitle>
          <p className="max-w-sm text-[15px] leading-relaxed text-oh-subtle">
            {fatal ?? "Link no válido."}
          </p>
          <div className="mt-2 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Link href="/envio" className={`${btnInk} h-12`}>
              Llenar el formulario{" "}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href="/tienda"
              className={`${btnGhost} h-12 px-5 text-[15px]`}
            >
              Ir a la tienda
            </Link>
          </div>
        </div>
      </Shell>
    );
  }

  const m = info.masked;

  return (
    <Shell
      title={info.username ? "Hola," : "Tus datos"}
      accent={info.username ? `@${info.username}` : "de envío"}
      subtitle={
        step === "done"
          ? "Ya tenemos tus datos para mandarte tus compras."
          : step === "form" || step === "review"
            ? "Escribe dónde te mandamos tus compras del live de Ohara TCG."
            : "Revisa que estos sean tus datos de envío."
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
              ¡Listo! Tus datos quedaron guardados.
            </span>
            <span className="text-sm">
              Ohara los usará para tu guía. Si te cambias de casa, vuelve a este
              link mientras siga activo.
            </span>
          </div>
        </div>
      ) : null}

      {(step === "summary" || step === "done") && m ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 rounded-oh-card bg-oh-muted p-4 md:p-5">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">
              <Lock className="h-3.5 w-3.5 text-oh-gold-ink" aria-hidden />{" "}
              Tapados para cuidar tus datos
            </span>
            <MaskedRows
              masked={m}
              missing={step === "done" ? [] : info.missing}
            />
            {info.source === "palmstreet" && step === "summary" ? (
              <span className="text-[13px] text-oh-subtle">
                Los tomamos de tu pedido en Palmstreet.
              </span>
            ) : null}
          </div>
          {step === "summary" && info.missing.length ? (
            <p className="block text-[15px] text-oh-subtle">
              Solo nos falta{" "}
              <b className="font-semibold text-oh-ink">
                {info.missing.map((k) => MISSING_LABEL[k]).join(" y ")}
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
                Sí, son mis datos
              </button>
              {info.fromPalmstreet ? (
                <p className="flex gap-2 rounded-oh-card px-1 py-2 text-[13px] leading-relaxed text-oh-subtle md:flex-1">
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink"
                    aria-hidden
                  />
                  ¿Te cambiaste de casa? Cambia tu dirección en Palmstreet y
                  aquí se actualiza sola.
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
                  <PencilLine className="h-4 w-4" /> No, quiero corregirlos
                </button>
              )}
            </div>
          ) : info.fromPalmstreet ? (
            <p className="flex gap-2 text-[13px] leading-relaxed text-oh-subtle">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink"
                aria-hidden
              />
              ¿Te cambiaste de casa? Cambia tu dirección en Palmstreet y aquí se
              actualiza sola.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setStep("form")}
              className={envioTextLink}
            >
              Cambiar mis datos
            </button>
          )}
        </section>
      ) : null}

      {step === "confirm" ? (
        <section className="grid gap-5 sm:grid-cols-2 sm:gap-x-4">
          {info.missing.includes("recipientName") ? (
            <Field
              wide
              label="Nombre completo de quien recibe"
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
              label="Número de tu casa"
              hint="Tu calle ya la tenemos de tu pedido en Palmstreet, pero sin el número. Escribe solo el número exterior (el de la fachada)."
              error={errors.street}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  value={extra.streetNumber === "S/N" ? "" : extra.streetNumber}
                  onChange={(e) => setExtra({ ...extra, streetNumber: e.target.value.slice(0, 12) })}
                  inputMode="text"
                  placeholder={extra.streetNumber === "S/N" ? "Sin número" : "Ej. 25 o 88A"}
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
                  Mi casa no tiene número
                </button>
              </div>
            </Field>
          ) : info.missing.includes("street") ? (
            <Field
              wide
              label="Calle y número exterior"
              hint="En tu pedido de Palmstreet tu calle no trae el número de tu casa. Escríbela completa; si no tiene número, pon «S/N»."
              error={errors.street}
            >
              <input
                value={extra.street}
                onChange={(e) => setExtra({ ...extra, street: e.target.value })}
                autoComplete="address-line1"
                placeholder="Av. Revolución 1234"
                className={cn(fieldCls, errors.street && fieldErrorCls)}
              />
            </Field>
          ) : null}
          {info.missing.includes("phone") ? (
            <Field
              label="Teléfono (10 dígitos)"
              hint="La paquetería te llama si no encuentra tu casa."
              error={errors.phone}
            >
              <input
                value={extra.phone}
                onChange={(e) => setExtra({ ...extra, phone: e.target.value })}
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="55 1234 5678"
                className={cn(fieldCls, errors.phone && fieldErrorCls)}
              />
            </Field>
          ) : null}
          {info.missing.includes("email") ? (
            <Field
              label="Tu correo"
              hint="Para avisarte de tu envío."
              error={errors.email}
            >
              <input
                value={extra.email}
                onChange={(e) => setExtra({ ...extra, email: e.target.value })}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="tucorreo@gmail.com"
                className={cn(fieldCls, errors.email && fieldErrorCls)}
              />
            </Field>
          ) : null}
          {info.missing.includes("colonia") ? (
            <Field wide label="Tu colonia" error={errors.colonia}>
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
                    <option value="">Elige tu colonia…</option>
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
                  ¿No aparece tu colonia? Escríbenos: puede que tu código postal
                  esté mal.
                </span>
              ) : (
                <input
                  value={extra.coloniaOther}
                  onChange={(e) =>
                    setExtra({ ...extra, coloniaOther: e.target.value })
                  }
                  placeholder="Escribe tu colonia"
                  className={cn(fieldCls, errors.colonia && fieldErrorCls)}
                />
              )}
            </Field>
          ) : null}
          {m && !m.interior ? (
            <Field
              label="Número interior (opcional)"
              hint="Solo el interior: «21», «Depto 4». No repitas tu calle."
            >
              <input
                value={extra.interior}
                onChange={(e) =>
                  setExtra({ ...extra, interior: e.target.value })
                }
                placeholder="Depto 4, Casa B…"
                className={fieldCls}
              />
            </Field>
          ) : null}
          {m && !m.references ? (
            <Field
              label="Referencias (opcional)"
              hint="Entre qué calles, color de la casa…"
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
              Atrás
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
              Guardar
            </button>
          </div>
        </section>
      ) : null}

      {step === "form" ? (
        <section className="flex flex-col gap-4">
          {info.source === "saved" ? (
            <p className="block rounded-oh-card bg-oh-warn-soft px-4 py-3 text-[13px] font-medium leading-relaxed text-oh-warn">
              Escribe tu dirección completa. Por seguridad, Ohara revisa los
              cambios antes de tu siguiente envío.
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
                Atrás
              </button>
            ) : (
              <span />
            )}
            <button type="button" onClick={review} className={`${btnInk} h-12`}>
              Revisar
            </button>
          </div>
        </section>
      ) : null}

      {step === "review" ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-oh-card bg-oh-muted p-4 md:p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">
              Confirma que esté bien
            </span>
            <AddressSummary address={address} look="public" />
          </div>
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
              onClick={() => submit({ ...address, mode: "replace" })}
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

      <p className="flex items-start gap-2 border-t border-oh-border pt-4 text-[13px] leading-relaxed text-oh-subtle">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink"
          aria-hidden
        />
        Este link es solo tuyo: no lo compartas. Tus datos solo los usa Ohara
        TCG para enviarte tus compras y nunca se muestran completos aquí.
      </p>
    </Shell>
  );
}

function MaskedRows({
  masked: m,
  missing,
}: {
  masked: MaskedAddress;
  missing: Missing[];
}) {
  const rows: [string, string | null][] = [
    ["Recibe", missing.includes("recipientName") ? null : m.recipientName],
    [
      "Calle",
      missing.includes("street")
        ? null
        : m.street
          ? `${m.street}${m.interior ? " · con interior" : ""}`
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
            <dt className="text-oh-subtle">{label}</dt>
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
                  Falta
                </span>
              )}
            </dd>
          </div>
        ))}
    </dl>
  );
}
