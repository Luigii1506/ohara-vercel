"use client";

import { useState } from "react";
import { BadgeCheck, Check, ChevronDown, Clock, Loader2, Plus, TriangleAlert } from "lucide-react";
import type { AddressFieldErrors } from "@/lib/shipping/address";
import { houseNumber } from "@/lib/shipping/addressDoctor";
import type { MyAddressCard, MyAddressKey, MyAddresses as MyAddressesData } from "@/lib/shipping/myAddresses";
import { Badge } from "@/components/oh/primitives";
import { btnGhost, btnInk, fieldCls } from "@/components/shop/kit";
import { cn } from "@/lib/utils";
import { AddressFields, AddressSummary, EMPTY_ADDRESS, toDraft, type AddressDraft } from "./AddressFields";
import { checkBuyerAddress, EmailInput, PhoneInput, StreetInputs, streetProblem } from "./BuyerInputs";
import { EnvioError, EnvioField as Field, envioTextLink, fieldErrorCls } from "./EnvioShell";
import { emailProblem, phoneProblem } from "@/lib/shipping/address";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * «Mis direcciones» (/envio con sesión y Palmstreet vinculado; dueño 2026-12-21). Ve sus direcciones COMPLETAS y cuál
 * usamos («Con esta te enviamos»). Llenar lo que falta entra directo; agregar otra o usar otra lo aprueba Ohara
 * (lib/shipping/myAddresses.ts). Nunca pide su usuario de Palmstreet: ya lo sabemos por su cuenta.
 */

type Linked = Extract<MyAddressesData, { state: "linked" }>;
type View = { kind: "list" } | { kind: "complete" } | { kind: "form"; from: MyAddressKey | null } | { kind: "review"; from: MyAddressKey | null };

const TITLE: Record<MyAddressKey, [string, string]> = {
  palmstreet: ["De tu pedido en Palmstreet", "From your Palmstreet order"],
  saved: ["La que nos diste", "The one you gave us"],
  owner: ["La que anotó Ohara", "The one Ohara wrote down"],
};
const NOTE: Record<MyAddressKey, [string, string]> = {
  palmstreet: ["Se actualiza sola cuando la cambias en Palmstreet.", "Updates on its own when you change it in Palmstreet."],
  saved: ["La escribiste tú en Ohara.", "You typed it in Ohara."],
  owner: ["Ohara la escribió con lo que le dijiste.", "Ohara wrote it down from what you told us."],
};
const MISSING_LABEL: Record<string, [string, string]> = {
  recipientName: ["quién recibe", "who's receiving it"],
  street: ["el número de tu casa", "your street number"],
  phone: ["tu teléfono", "your phone number"],
  colonia: ["tu colonia", "your neighborhood (colonia)"],
  email: ["tu correo", "your email"],
};

async function post(body: Record<string, unknown>, fallbackError: string) {
  const res = await fetch("/api/envio/mias", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? fallbackError), { errors: (data.errors ?? {}) as AddressFieldErrors });
  return data as Linked;
}

export function MyAddresses({ initial }: { initial: Linked }) {
  const { tx, lang } = useI18n();
  const [data, setData] = useState(initial);
  const [view, setView] = useState<View>({ kind: "list" });
  const [draft, setDraft] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const inUse = data.cards.find((card) => card.inUse) ?? null;
  const go = (next: View) => {
    setView(next);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const run = async (key: string, body: Record<string, unknown>, done: string) => {
    setBusy(key);
    setError(null);
    try {
      setData(await post(body, tx("No se pudo guardar.", "Couldn't save.")));
      setNotice(done);
      go({ kind: "list" });
    } catch (e) {
      setErrors((e as { errors?: AddressFieldErrors }).errors ?? {});
      setError(e instanceof Error ? e.message : tx("No se pudo guardar.", "Couldn't save."));
    } finally {
      setBusy(null);
    }
  };

  const openForm = (card: MyAddressCard | null) => {
    // Nueva: nombre, teléfono y correo de la que ya usamos (casi siempre son los mismos).
    setDraft(
      card
        ? toDraft(card.address)
        : { ...EMPTY_ADDRESS, recipientName: inUse?.address.recipientName ?? "", phone: inUse?.address.phone ?? "", email: inUse?.address.email ?? "" },
    );
    setErrors({});
    setNotice(null);
    go({ kind: "form", from: card?.key ?? null });
  };

  if (view.kind === "complete") {
    return <CompleteForm data={data} busy={busy === "complete"} error={error} onBack={() => go({ kind: "list" })} onSave={(body) => run("complete", { op: "complete", ...body }, tx("Listo: ya tenemos todo para tu envío.", "Done: we have everything for your shipment."))} />;
  }

  if (view.kind === "form" || view.kind === "review") {
    const reviewing = view.kind === "review";
    return (
      <section className="flex flex-col gap-5">
        <p className="flex gap-2.5 rounded-oh-card bg-oh-muted px-4 py-3 text-[13px] leading-relaxed text-oh-subtle">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden />
          <span>
            {tx(
              "Por seguridad, Ohara revisa tu dirección nueva antes de tu próximo envío. Mientras, no sale ninguna guía.",
              "For your security, Ohara reviews your new address before your next shipment. Until then, no tracking label is created.",
            )}
          </span>
        </p>
        {reviewing ? (
          <div className="flex flex-col gap-3 rounded-oh-card bg-oh-muted p-4 md:p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">
              {tx("Confirma que esté bien", "Make sure it's right")}
            </span>
            <AddressSummary address={draft} look="public" />
          </div>
        ) : (
          <AddressFields
            value={draft}
            onChange={setDraft}
            errors={errors}
            emailRequired
            officialOnly
            look="public"
            onFieldError={(key, message) => setErrors((prev) => ({ ...prev, [key]: message }))}
          />
        )}
        {error ? <EnvioError>{error}</EnvioError> : null}
        <div className="grid grid-cols-2 gap-2 md:ml-auto md:w-[420px]">
          <button type="button" onClick={() => go(reviewing ? { kind: "form", from: view.from } : { kind: "list" })} className={`${btnGhost} h-12`}>
            {reviewing ? tx("Corregir", "Edit") : tx("Cancelar", "Cancel")}
          </button>
          {reviewing ? (
            <button
              type="button"
              disabled={busy === "add"}
              onClick={() =>
                run(
                  "add",
                  { op: "add", address: draft },
                  tx(
                    "Listo: Ohara revisa tu dirección nueva antes de tu próximo envío.",
                    "Done: Ohara will review your new address before your next shipment.",
                  ),
                )
              }
              className={`${btnInk} h-12`}
            >
              {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {tx("Guardar", "Save")}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                const local = checkBuyerAddress(draft, lang);
                setErrors(local);
                if (Object.keys(local).length) return setError(tx("Revisa los campos marcados.", "Check the highlighted fields."));
                go({ kind: "review", from: view.from });
              }}
              className={`${btnInk} h-12`}
            >
              {tx("Revisar", "Review")}
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      <p className="flex items-center gap-2 text-sm text-oh-subtle">
        <BadgeCheck className="h-4 w-4 shrink-0 text-oh-ok" aria-hidden />
        <span>
          {tx("Tu cuenta de Palmstreet:", "Your Palmstreet account:")} <b className="font-semibold text-oh-ink">@{data.username}</b>
        </span>
      </p>

      {notice ? (
        <p role="status" className="shop-pop flex gap-2.5 rounded-oh-card bg-oh-ok-soft px-4 py-3 text-sm font-medium text-oh-ink">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-oh-ok" aria-hidden />
          {notice}
        </p>
      ) : null}

      {data.pending && !notice ? (
        <p className="flex gap-2.5 rounded-oh-card bg-oh-gold-soft px-4 py-3 text-[13px] leading-relaxed text-oh-ink">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden />
          <span>
            {tx(
              "Pediste un cambio de dirección. Ohara lo revisa antes de tu próximo envío.",
              "You asked for an address change. Ohara reviews it before your next shipment.",
            )}
          </span>
        </p>
      ) : null}

      {inUse && data.missing.length ? (
        <div className="flex flex-col gap-3 rounded-oh-card bg-oh-warn-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex gap-2.5 text-[13px] leading-relaxed text-oh-ink">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-oh-warn" aria-hidden />
            <span>
              {tx("Para mandarte tus compras nos falta ", "To ship your orders we still need ")}
              <b className="font-semibold">
                {listOf(
                  data.missing.map((m) => (MISSING_LABEL[m] ? tx(MISSING_LABEL[m][0], MISSING_LABEL[m][1]) : m)),
                  tx("y", "and"),
                )}
              </b>
              .
            </span>
          </p>
          <button type="button" onClick={() => go({ kind: "complete" })} className={`${btnInk} h-11 shrink-0`}>
            {tx("Completar", "Complete")}
          </button>
        </div>
      ) : null}

      {data.cards.length ? (
        <div className="flex flex-col gap-3">
          {data.cards.map((card) => (
            <article
              key={card.key}
              className={cn(
                "flex flex-col gap-3 rounded-oh-card border bg-oh-surface p-4 md:p-5",
                card.inUse ? "border-oh-primary ring-2 ring-oh-primary/15" : "border-oh-border",
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col">
                  <span className="text-[15px] font-semibold text-oh-heading">{tx(...TITLE[card.key])}</span>
                  <span className="text-[13px] text-oh-subtle">{tx(...NOTE[card.key])}</span>
                </div>
                {card.inUse ? <Badge tone="solid">{tx("Con esta te enviamos", "We ship to this one")}</Badge> : null}
              </div>
              <AddressSummary address={toDraft(card.address)} look="public" />
              <div className="flex flex-wrap items-center gap-2">
                {!card.inUse ? (
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      run(
                        `use:${card.key}`,
                        { op: "use", key: card.key },
                        tx(
                          "Listo: Ohara revisa el cambio antes de tu próximo envío.",
                          "Done: Ohara will review the change before your next shipment.",
                        ),
                      )
                    }
                    className={`${btnGhost} h-11`}
                  >
                    {busy === `use:${card.key}` ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {tx("Usar esta", "Use this one")}
                  </button>
                ) : null}
                <button type="button" onClick={() => openForm(card)} className={envioTextLink}>
                  {card.key === "palmstreet" ? tx("Escribir otra con estos datos", "Write another one with these details") : tx("Corregir", "Edit")}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-oh-card border border-dashed border-oh-border-strong p-5">
          <span className="text-[15px] font-semibold text-oh-heading">{tx("Aún no tenemos tu dirección", "We don't have your address yet")}</span>
          <span className="text-[13px] leading-relaxed text-oh-subtle">
            {tx(
              "Cuando compres en Palmstreet llega sola con tu pedido. Si quieres, déjala desde ya.",
              "When you buy on Palmstreet it comes with your order. If you like, add it now.",
            )}
          </span>
        </div>
      )}

      {error ? <EnvioError>{error}</EnvioError> : null}

      <button type="button" onClick={() => openForm(null)} className={cn(data.cards.length ? btnGhost : btnInk, "h-12 self-start")}>
        <Plus className="h-4 w-4" aria-hidden />
        {data.cards.length ? tx("Agregar otra dirección", "Add another address") : tx("Agregar mi dirección", "Add my address")}
      </button>
    </section>
  );
}

const listOf = (items: string[], and = "y") =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;

/** Solo lo que le falta a la dirección que usamos (teléfono, correo, colonia…): entra directo. */
function CompleteForm({
  data,
  busy,
  error,
  onBack,
  onSave,
}: {
  data: Linked;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onSave: (body: Record<string, string>) => void;
}) {
  const { tx, lang } = useI18n();
  const inUse = data.cards.find((card) => card.inUse);
  const needs = (key: string) => data.missing.includes(key as never);
  const [form, setForm] = useState({
    recipientName: "",
    phone: "",
    email: "",
    colonia: "",
    street: "",
    streetNumber: "",
  });
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [localError, setLocalError] = useState<string | null>(null);

  const save = () => {
    const local: AddressFieldErrors = {};
    if (needs("recipientName") && form.recipientName.trim().length < 3)
      local.recipientName = tx("Escribe el nombre completo de quien recibe.", "Enter the full name of the person receiving it.");
    if (needs("phone")) local.phone = phoneProblem(form.phone, lang) ?? undefined;
    if (needs("email")) local.email = emailProblem(form.email, true, lang) ?? undefined;
    if (needs("colonia") && !form.colonia.trim()) local.colonia = tx("Elige tu colonia.", "Pick your neighborhood (colonia).");
    if (needs("street")) {
      if (data.streetNeedsNumber) {
        if (!houseNumber(form.streetNumber))
          local.street = tx("Escribe el número de tu casa o toca «Sin número».", "Enter your street number or tap “No number”.");
      } else {
        const street = streetProblem(form.street, lang);
        if (street) local.street = street.name ?? street.number;
      }
    }
    const clean = Object.fromEntries(Object.entries(local).filter(([, v]) => v)) as AddressFieldErrors;
    setErrors(clean);
    if (Object.keys(clean).length) return setLocalError(tx("Revisa los campos marcados.", "Check the highlighted fields."));
    setLocalError(null);
    const body: Record<string, string> = {};
    for (const key of ["recipientName", "phone", "email", "colonia"] as const) if (needs(key)) body[key] = form[key];
    if (needs("street")) {
      if (data.streetNeedsNumber) body.streetNumber = form.streetNumber;
      else body.street = form.street;
    }
    onSave(body);
  };

  return (
    <section className="flex flex-col gap-5">
      {inUse ? (
        <div className="flex flex-col gap-2 rounded-oh-card bg-oh-muted p-4">
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">{tx("Te enviamos a", "We ship to")}</span>
          <AddressSummary address={toDraft(inUse.address)} look="public" />
        </div>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2 sm:gap-x-4">
        {needs("recipientName") ? (
          <Field
            wide
            label={tx("Nombre completo de quien recibe", "Full name of the person receiving it")}
            hint={tx("Como en su identificación.", "As it appears on their ID.")}
            error={errors.recipientName}
          >
            <input
              value={form.recipientName}
              onChange={(e) => setForm({ ...form, recipientName: e.target.value })}
              autoComplete="name"
              maxLength={60}
              className={cn(fieldCls, errors.recipientName && fieldErrorCls)}
            />
          </Field>
        ) : null}
        {needs("street") && data.streetNeedsNumber ? (
          <Field
            wide
            label={tx("Número de tu casa", "Your street number")}
            hint={tx("Tu calle ya está; falta el número de la fachada.", "We have your street; we just need the number on the front of your home.")}
            error={errors.street}
          >
            <div className="flex gap-2">
              <input
                value={form.streetNumber === "S/N" ? "" : form.streetNumber}
                disabled={form.streetNumber === "S/N"}
                onChange={(e) => setForm({ ...form, streetNumber: e.target.value.replace(/[^\dA-Za-z\s-]/g, "").slice(0, 10) })}
                placeholder={form.streetNumber === "S/N" ? tx("Sin número", "No number") : "1234"}
                className={cn(fieldCls, "min-w-0 flex-1 font-oh-mono tabular-nums sm:max-w-[12rem]", errors.street && fieldErrorCls)}
              />
              <button
                type="button"
                aria-pressed={form.streetNumber === "S/N"}
                onClick={(e) => {
                  e.preventDefault();
                  setForm({ ...form, streetNumber: form.streetNumber === "S/N" ? "" : "S/N" });
                }}
                className={cn(
                  "oh-press inline-flex h-12 shrink-0 items-center gap-1.5 rounded-oh-control border px-3 text-[13px] font-semibold",
                  form.streetNumber === "S/N" ? "border-oh-primary bg-oh-primary text-oh-on-primary" : "border-oh-border-strong bg-oh-surface text-oh-heading",
                )}
              >
                {form.streetNumber === "S/N" ? <Check className="h-4 w-4" aria-hidden /> : null}
                {tx("Sin número", "No number")}
              </button>
            </div>
          </Field>
        ) : needs("street") ? (
          <StreetInputs
            value={form.street}
            onChange={(street) => setForm((prev) => ({ ...prev, street }))}
            error={errors.street}
            onError={(street) => setErrors((prev) => ({ ...prev, street }))}
          />
        ) : null}
        {needs("phone") ? (
          <Field
            label={tx("Teléfono (10 dígitos)", "Phone (10 digits)")}
            hint={tx("La paquetería te llama si no encuentra tu casa.", "The carrier calls you if they can't find your home.")}
            error={errors.phone}
          >
            <PhoneInput
              value={form.phone}
              onChange={(phone) => setForm((prev) => ({ ...prev, phone }))}
              error={errors.phone}
              onError={(phone) => setErrors((prev) => ({ ...prev, phone }))}
            />
          </Field>
        ) : null}
        {needs("email") ? (
          <Field label={tx("Tu correo", "Your email")} hint={tx("Para avisarte de tu envío.", "To send you shipping updates.")} error={errors.email}>
            <EmailInput
              value={form.email}
              onChange={(email) => setForm((prev) => ({ ...prev, email }))}
              error={errors.email}
              onError={(email) => setErrors((prev) => ({ ...prev, email }))}
            />
          </Field>
        ) : null}
        {needs("colonia") ? (
          <Field
            wide
            label={tx("Tu colonia", "Your neighborhood (colonia)")}
            hint={tx("Elígela de la lista: así la paquetería la encuentra.", "Pick it from the list so the carrier can find it.")}
            error={errors.colonia}
          >
            {data.colonias.length ? (
              <div className="relative">
                <select
                  value={form.colonia}
                  onChange={(e) => setForm({ ...form, colonia: e.target.value })}
                  className={cn(fieldCls, "appearance-none pr-11", errors.colonia && fieldErrorCls)}
                >
                  <option value="">{tx("Elige tu colonia…", "Pick your neighborhood (colonia)…")}</option>
                  {data.colonias.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-oh-subtle" aria-hidden />
              </div>
            ) : (
              <input
                value={form.colonia}
                onChange={(e) => setForm({ ...form, colonia: e.target.value })}
                placeholder={tx("Escríbela completa", "Type the full name")}
                className={cn(fieldCls, errors.colonia && fieldErrorCls)}
              />
            )}
          </Field>
        ) : null}
      </div>
      {localError || error ? <EnvioError>{localError ?? error}</EnvioError> : null}
      <div className="grid grid-cols-2 gap-2 md:ml-auto md:w-[420px]">
        <button type="button" onClick={onBack} className={`${btnGhost} h-12`}>
          {tx("Atrás", "Back")}
        </button>
        <button type="button" disabled={busy} onClick={save} className={`${btnInk} h-12`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {tx("Guardar", "Save")}
        </button>
      </div>
    </section>
  );
}
