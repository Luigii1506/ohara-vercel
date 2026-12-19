"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Lock, MapPin, PackageCheck, PencilLine, ShieldCheck } from "lucide-react";
import { normalizePhone, streetIncomplete, type AddressFieldErrors } from "@/lib/shipping/address";
import type { MaskedAddress } from "@/lib/shipping/mask";
import { AddressFields, AddressSummary, EMPTY_ADDRESS, type AddressDraft } from "./AddressFields";
import { Shell } from "./EnvioShell";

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
  const [extra, setExtra] = useState({ recipientName: "", phone: "", email: "", colonia: "", coloniaOther: "", interior: "", references: "", street: "" });
  const [address, setAddress] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/envio/${token}`, { cache: "no-store" });
    const data = res.ok ? ((await res.json()) as Info | { kind: string }) : null;
    if (!data || data.kind !== "personal") {
      setFatal("Este link ya venció o no existe. Pídele a Ohara uno nuevo por mensaje.");
      return null;
    }
    const personal = data as Info;
    setInfo(personal);
    // Solo se elige de la lista oficial (dueño 2026-12-19): la sugerida sirve si es una de ellas.
    const suggested =
      personal.suggestedColonia && (!personal.colonias.length || personal.colonias.includes(personal.suggestedColonia))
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
    const colonia = info?.colonias.length ? extra.colonia.trim() : extra.coloniaOther.trim() || extra.colonia.trim();
    if (info?.missing.includes("recipientName") && extra.recipientName.trim().length < 3) local.recipientName = "Escribe el nombre completo de quien recibe.";
    if (info?.missing.includes("phone") && normalizePhone(extra.phone).length !== 10) local.phone = "El teléfono debe tener 10 dígitos.";
    if (info?.missing.includes("colonia") && !colonia) local.colonia = info?.colonias.length ? "Elige tu colonia de la lista." : "Escribe tu colonia.";
    if (info?.missing.includes("street") && streetIncomplete(extra.street)) local.street = "Escribe la calle y el número exterior (o «S/N» si tu casa no tiene).";
    if (info?.missing.includes("email")) {
      if (!extra.email.trim()) local.email = "Escribe tu correo.";
      else if (!EMAIL_RE.test(extra.email.trim())) local.email = "Revisa el correo.";
    }
    setErrors(local);
    if (Object.keys(local).length) return setError("Revisa los campos marcados.");
    submit({
      mode: "confirm",
      recipientName: extra.recipientName,
      phone: extra.phone,
      email: extra.email,
      colonia,
      street: info?.missing.includes("street") ? extra.street : undefined,
      interior: extra.interior,
      references: extra.references,
    });
  };

  const review = () => {
    const local: AddressFieldErrors = {};
    const a = address;
    if (a.recipientName.trim().length < 3) local.recipientName = "Escribe el nombre completo de quien recibe.";
    if (normalizePhone(a.phone).length !== 10) local.phone = "El teléfono debe tener 10 dígitos.";
    if (!a.email.trim()) local.email = "Escribe tu correo.";
    else if (!EMAIL_RE.test(a.email.trim())) local.email = "Revisa el correo.";
    if (a.postalCode.length !== 5) local.postalCode = "El código postal tiene 5 dígitos.";
    if (!a.state.trim()) local.state = "Falta el estado.";
    if (!a.city.trim()) local.city = "Falta la ciudad o municipio.";
    if (!a.colonia.trim()) local.colonia = "Falta la colonia.";
    if (streetIncomplete(a.street)) local.street = "Escribe la calle y el número exterior (o «S/N» si tu casa no tiene).";
    setErrors(local);
    if (Object.keys(local).length) return setError("Revisa los campos marcados.");
    setError(null);
    setStep("review");
    window.scrollTo({ top: 0, behavior: "smooth" });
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
  if (fatal || !info) {
    return (
      <Shell>
        <p className="rounded-2xl bg-rose-50 p-4 text-sm font-semibold text-rose-700">{fatal ?? "Link no válido."}</p>
      </Shell>
    );
  }

  const m = info.masked;

  return (
    <Shell>
      <header className="flex flex-col gap-1">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white">
          <MapPin className="h-6 w-6" />
        </span>
        <h1 className="mt-2 text-2xl font-black text-slate-900">{info.username ? `Hola @${info.username} 👋` : "Datos de envío"}</h1>
        <p className="text-sm text-slate-500">
          {step === "done"
            ? "Ya tenemos tus datos para mandarte tus compras."
            : step === "form" || step === "review"
              ? "Escribe dónde te mandamos tus compras del live de Ohara TCG."
              : "Revisa que estos sean tus datos de envío."}
        </p>
      </header>

      {error ? <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}

      {step === "done" ? (
        <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900">
          <PackageCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="flex flex-col gap-0.5">
            <span className="font-black">¡Listo! Tus datos quedaron guardados.</span>
            <span className="text-sm">Ohara los usará para tu guía. Si te cambias de casa, vuelve a este link mientras siga activo.</span>
          </div>
        </div>
      ) : null}

      {(step === "summary" || step === "done") && m ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
              <Lock className="h-3.5 w-3.5" /> Tapados para cuidar tus datos
            </span>
            <MaskedRows masked={m} missing={step === "done" ? [] : info.missing} />
            {info.source === "palmstreet" && step === "summary" ? (
              <span className="text-xs text-slate-500">Los tomamos de tu pedido en Palmstreet.</span>
            ) : null}
          </div>
          {step === "summary" && info.missing.length ? (
            <p className="text-sm text-slate-600">
              Solo nos falta <b>{info.missing.map((k) => MISSING_LABEL[k]).join(" y ")}</b>.
            </p>
          ) : null}
          {step === "summary" ? (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={confirm}
                disabled={saving}
                className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-slate-900 text-base font-black text-white disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Sí, son mis datos
              </button>
              {info.fromPalmstreet ? (
                <p className="rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                  ¿Te cambiaste de casa? Cambia tu dirección en Palmstreet y aquí se actualiza sola.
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
                  className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700"
                >
                  <PencilLine className="h-4 w-4" /> No, quiero corregirlos
                </button>
              )}
            </div>
          ) : info.fromPalmstreet ? (
            <p className="text-xs text-slate-500">¿Te cambiaste de casa? Cambia tu dirección en Palmstreet y aquí se actualiza sola.</p>
          ) : (
            <button type="button" onClick={() => setStep("form")} className="self-start text-sm font-bold text-sky-700 hover:underline">
              Cambiar mis datos
            </button>
          )}
        </section>
      ) : null}

      {step === "confirm" ? (
        <section className="flex flex-col gap-4">
          {info.missing.includes("recipientName") ? (
            <Field label="Nombre completo de quien recibe" error={errors.recipientName}>
              <input
                value={extra.recipientName}
                onChange={(e) => setExtra({ ...extra, recipientName: e.target.value })}
                autoComplete="name"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm"
              />
            </Field>
          ) : null}
          {info.missing.includes("street") ? (
            <Field
              label="Calle y número exterior"
              hint="En tu pedido de Palmstreet tu calle no trae el número de tu casa. Escríbela completa; si no tiene número, pon «S/N»."
              error={errors.street}
            >
              <input
                value={extra.street}
                onChange={(e) => setExtra({ ...extra, street: e.target.value })}
                autoComplete="address-line1"
                placeholder="Av. Revolución 1234"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm"
              />
            </Field>
          ) : null}
          {info.missing.includes("phone") ? (
            <Field label="Teléfono (10 dígitos)" hint="La paquetería te llama si no encuentra tu casa." error={errors.phone}>
              <input
                value={extra.phone}
                onChange={(e) => setExtra({ ...extra, phone: e.target.value })}
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="55 1234 5678"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm"
              />
            </Field>
          ) : null}
          {info.missing.includes("email") ? (
            <Field label="Tu correo" hint="Para avisarte de tu envío." error={errors.email}>
              <input
                value={extra.email}
                onChange={(e) => setExtra({ ...extra, email: e.target.value })}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="tucorreo@gmail.com"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm"
              />
            </Field>
          ) : null}
          {info.missing.includes("colonia") ? (
            <Field label="Tu colonia" error={errors.colonia}>
              {info.colonias.length ? (
                <select
                  value={extra.colonia}
                  onChange={(e) => setExtra({ ...extra, colonia: e.target.value })}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm"
                >
                  <option value="">Elige tu colonia…</option>
                  {info.colonias.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              ) : null}
              {info.colonias.length ? (
                <span className="mt-1 block text-xs text-slate-500">¿No aparece tu colonia? Escríbenos: puede que tu código postal esté mal.</span>
              ) : (
                <input
                  value={extra.coloniaOther}
                  onChange={(e) => setExtra({ ...extra, coloniaOther: e.target.value })}
                  placeholder="Escribe tu colonia"
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm"
                />
              )}
            </Field>
          ) : null}
          {m && !m.interior ? (
            <Field label="Número interior (opcional)" hint="Solo el interior: «21», «Depto 4». No repitas tu calle.">
              <input
                value={extra.interior}
                onChange={(e) => setExtra({ ...extra, interior: e.target.value })}
                placeholder="Depto 4, Casa B…"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm"
              />
            </Field>
          ) : null}
          {m && !m.references ? (
            <Field label="Referencias (opcional)" hint="Entre qué calles, color de la casa…">
              <input
                value={extra.references}
                onChange={(e) => setExtra({ ...extra, references: e.target.value })}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm"
              />
            </Field>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setStep("summary")} className="h-12 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700">
              Atrás
            </button>
            <button
              type="button"
              onClick={sendConfirm}
              disabled={saving}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-black text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar
            </button>
          </div>
        </section>
      ) : null}

      {step === "form" ? (
        <section className="flex flex-col gap-4">
          {info.source === "saved" ? (
            <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">
              Escribe tu dirección completa. Por seguridad, Ohara revisa los cambios antes de tu siguiente envío.
            </p>
          ) : null}
          <AddressFields value={address} onChange={setAddress} errors={errors} emailRequired officialOnly />
          <div className="grid grid-cols-2 gap-2">
            {m ? (
              <button type="button" onClick={() => setStep("summary")} className="h-12 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700">
                Atrás
              </button>
            ) : (
              <span />
            )}
            <button type="button" onClick={review} className="h-12 rounded-2xl bg-slate-900 text-base font-black text-white hover:bg-slate-700">
              Revisar
            </button>
          </div>
        </section>
      ) : null}

      {step === "review" ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Confirma que esté bien</span>
            <AddressSummary address={address} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setStep("form")} className="h-12 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700">
              Corregir
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => submit({ ...address, mode: "replace" })}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-black text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar
            </button>
          </div>
        </section>
      ) : null}

      <p className="flex items-start gap-2 text-xs text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        Este link es solo tuyo: no lo compartas. Tus datos solo los usa Ohara TCG para enviarte tus compras y nunca se muestran completos aquí.
      </p>
    </Shell>
  );
}

function MaskedRows({ masked: m, missing }: { masked: MaskedAddress; missing: Missing[] }) {
  const rows: [string, string | null][] = [
    ["Recibe", missing.includes("recipientName") ? null : m.recipientName],
    ["Calle", missing.includes("street") ? null : m.street ? `${m.street}${m.interior ? " · con interior" : ""}` : null],
    ["Colonia", missing.includes("colonia") ? null : m.colonia],
    ["Ciudad", m.city && m.state ? `${m.city}, ${m.state}` : m.city ?? m.state],
    ["C.P.", m.postalCode],
    ["Teléfono", missing.includes("phone") ? null : m.phone],
    ["Correo", missing.includes("email") ? null : m.email],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      {rows
        .filter(([label, value]) => value || label === "Teléfono" || label === "Colonia" || label === "Recibe" || label === "Correo" || label === "Calle")
        .map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-500">{label}</dt>
            <dd className={value ? "font-semibold text-slate-900" : "font-semibold text-amber-700"}>{value ?? "Falta"}</dd>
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
