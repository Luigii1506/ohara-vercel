"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, Loader2, MapPin, PenLine, Plus, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { StudioBadge, StudioBanner, StudioButton, StudioInput, StudioSelect } from "@/components/studio/ui";
import { AddressFields, EMPTY_ADDRESS, toDraft, type AddressDraft } from "@/components/shipping/AddressFields";
import { ColoniaEvidence } from "@/components/shipping/guide/ColoniaEvidence";
import type { AddressFieldErrors, AddressInput } from "@/lib/shipping/address";
import { houseNumber, streetProblem, type DoctorField } from "@/lib/shipping/addressDoctor";
import { guideLabel, guideStateOf } from "@/lib/shipping/guideStatus";
import type { AddressDoctor, AddressOptionKey, OtherAddress } from "@/lib/shipping/board";
import type { PlaceField } from "@/lib/shipping/samePlace";
import { compareAddresses, reviewTitle, type AddressChange, type ReviewInfo } from "@/lib/shipping/review";

/**
 * A dónde se manda (dueño 2026-12-28: «necesito que sea muy visual y fácil de entender, y que ahí mismo pueda hacer lo que
 * tenga que hacer… no quiero mandar ningún paquete por error»). La MISMA pieza en el panel de la guía y en «Dirección»:
 *   1. Un letrero: verde = lista · ámbar = tú decides · rojo = le falta algo, y qué.
 *   2. La dirección como va en la etiqueta; lo que falta se completa ahí mismo (colonia, número, teléfono…).
 *   3. TODAS las otras que tenemos de él, siempre a la vista y también las incompletas (dueño 2026-12-30: la buena era la de
 *      Palmstreet, le faltaba un dato y no salía): qué le falta a cada una, «Mandar aquí» y «Corregir». En verde, SOLO la que
 *      se manda. Lo corregido queda guardado como «La que escribiste tú»; las que ya habías escrito no se pierden.
 * Dos direcciones a lugares distintos = se pregunta a cuál, y no se puede mandar a J&T hasta contestar.
 */

const API = "/api/admin/shipping/board";

const NAME: Record<AddressOptionKey, string> = {
  palmstreet: "De su pedido en Palmstreet",
  saved: "La que llenó el cliente",
  owner: "La que escribiste tú",
};

const OTHER_NAME: Record<OtherAddress["kind"], string> = {
  ...NAME,
  older: "Otra que escribiste antes",
  before: "La que tenía antes de cambiarla",
  account: "De su otra cuenta",
  guide: "A donde ya le mandaste",
};

const FIELD_HELP: Record<DoctorField, string> = {
  recipientName: "Falta quién recibe.",
  phone: "Faltan los 10 dígitos.",
  postalCode: "Falta el C.P. (5 dígitos).",
  colonia: "Elige la colonia de su C.P.",
  street: "Falta la calle o el número. Sin número: S/N.",
};

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "");

/** Se está corrigiendo la que se manda. */
const USED = "used";

type Act = (key: string, body: Record<string, unknown>) => Promise<boolean>;

/** La dirección como en la etiqueta. `diff` = lo que lleva a otro lugar, marcado; `missing` = lo que falta, en rojo. */
function Label({ address, diff = [], missing = [], big = false, tag }: { address: AddressInput; diff?: PlaceField[]; missing?: string[]; big?: boolean; tag?: React.ReactNode }) {
  const mark = (on: boolean, text: string) => (on ? <mark className="rounded bg-st-warn-soft px-1 font-semibold text-st-warn-ink">{text}</mark> : text);
  const hole = (text: string) => <span className="rounded bg-st-live-soft px-1.5 font-semibold text-st-live-ink">{text}</span>;
  const street = streetProblem(address.street);
  return (
    <div className={cn("flex flex-col gap-0.5 break-words leading-snug text-st-text", big ? "text-[15px]" : "text-[13px]")}>
      {big ? (
        <span className="flex flex-wrap items-baseline gap-x-3">
          {missing.includes("recipientName") ? hole("Falta quién recibe") : <span className="font-semibold text-st-ink">{address.recipientName}</span>}
          {missing.includes("phone") ? hole("Falta teléfono") : <span className="text-[13px] tabular-nums text-st-subtle">Tel. {address.phone}</span>}
        </span>
      ) : null}
      <span className={cn(big && "text-base font-semibold text-st-ink")}>
        {address.street ? mark(diff.includes("street"), address.street) : null}
        {address.interior ? <> {mark(diff.includes("interior"), `int. ${address.interior}`)}</> : null}{" "}
        {missing.includes("street") ? hole(street === "no_number" ? "Falta número" : "Falta la calle") : null}
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        {missing.includes("colonia") ? (address.colonia ? <>{hole(`Col. ${address.colonia}`)} <span className="text-[12px] text-st-live-ink">no es de su C.P.</span></> : hole("Falta colonia")) : address.colonia ? <span>{mark(diff.includes("colonia"), `Col. ${address.colonia}`)}</span> : <span className="text-st-faint">sin colonia</span>}
        {tag}
      </span>
      <span>
        {missing.includes("postalCode") ? hole("Falta C.P.") : mark(diff.includes("postalCode"), `C.P. ${address.postalCode}`)} · {[address.city, address.state].filter(Boolean).join(", ")}
      </span>
      {big && address.references ? <span className="text-[13px] text-st-subtle">Ref.: {address.references}</span> : null}
    </div>
  );
}

export function AddressDesk({
  customerId,
  onChanged,
  onLoaded,
  onAsk,
  asking = false,
  onEditing,
}: {
  customerId: number;
  /** Cambió su dirección (vale para todas sus guías): el que lo usa recarga. */
  onChanged: () => void;
  onLoaded?: (doctor: AddressDoctor) => void;
  /** Pedirle al cliente lo que falta (su link). */
  onAsk?: () => void;
  asking?: boolean;
  /** Hay cambios abiertos sin guardar: el panel no deja mandar a J&T (saldría la anterior). */
  onEditing?: (editing: boolean) => void;
}) {
  const [doctor, setDoctor] = useState<AddressDoctor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<AddressFieldErrors>({});

  const read = useCallback(async () => {
    const res = await fetch(`${API}?view=address&customerId=${customerId}`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((json as { error?: string }).error ?? "No pude leer su dirección.");
    return json as AddressDoctor;
  }, [customerId]);

  const take = useCallback(
    (next: AddressDoctor) => {
      setDoctor(next);
      setError(null);
      onLoaded?.(next);
    },
    [onLoaded]
  );

  useEffect(() => {
    let alive = true;
    read().then(
      (next) => alive && take(next),
      (e: Error) => alive && setError(e.message)
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read]);

  const open = editing !== null;
  useEffect(() => {
    onEditing?.(open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const act: Act = async (key, body) => {
    setBusy(key);
    setNotice(null);
    try {
      const res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId, ...body }) });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        errors?: AddressFieldErrors;
        doctor?: AddressDoctor;
        ignored?: { yours: string; used: string }[];
      };
      if (!res.ok || json.ok === false) {
        setErrors(json.errors ?? {});
        setNotice(Object.values(json.errors ?? {})[0] ?? json.error ?? "No se pudo guardar.");
        return false;
      }
      take(json.doctor ?? (await read()));
      setErrors({});
      setEditing(null);
      onChanged();
      const lost = json.ignored?.[0];
      if (lost) setNotice(`Sigue saliendo «${lost.used || "vacío"}» y no «${lost.yours}»: usa «Editar» para cambiarla completa.`);
      return true;
    } catch {
      setNotice("Sin conexión: no se guardó. Inténtalo otra vez.");
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (error) return <StudioBanner tone="danger">{error}</StudioBanner>;
  if (!doctor) {
    return (
      <div className="flex items-center gap-2 py-6 text-[13px] text-st-subtle">
        <Loader2 className="h-4 w-4 animate-spin" /> Revisando sus direcciones…
      </div>
    );
  }

  const { destination: d, use, coloniaCheck: check } = doctor;
  const state = guideStateOf(d);
  const deciding = state === "review";
  const address = d.address;
  const { others } = doctor;
  const byAi = check?.status === "auto" || check?.status === "accepted";
  /** Al decidir solo cuentan las que van a OTRO lugar (a donde ya se mandó antes es solo para consultar). */
  const far = others.filter((o) => o.diff.length && o.kind !== "guide" && o.kind !== "older");
  const away = far.length > 0;
  const rest = deciding && away ? others.filter((o) => !far.includes(o)) : others;
  const change = d.review ? d.change ?? null : null;
  /** Cuál es la que acaba de pedir el cliente. */
  const asked: AddressOptionKey | null = change?.kind === "place" ? (use === "palmstreet" ? "saved" : use) : null;
  const ageOf = (key: OtherAddress["kind"]) => (!deciding ? null : key === "before" ? "La de antes" : asked && key in NAME ? (key === asked ? "La nueva" : "La de antes") : null);
  const rival = far[0]?.address;
  const clash = deciding && !change && address && rival ? compareAddresses(address, rival) : null;

  const otherName = (a: AddressInput) => (a.recipientName && a.recipientName !== address?.recipientName ? a.recipientName : null);

  /** `missing` = lo que hay que completar, marcado desde que se abre. */
  const startEdit = (id: string, from: AddressInput | null, missing: DoctorField[] = []) => {
    setEditing(id);
    setDraft(from ? toDraft(from) : EMPTY_ADDRESS);
    setErrors(Object.fromEntries(missing.map((f) => [f, FIELD_HELP[f]])));
    setNotice(null);
  };
  const sendTo = (o: OtherAddress) => act(o.id, o.use ? { op: "use_address", use: o.use } : { op: "use_address", use: "owner", address: toDraft(o.address) });
  /** Corrige un dato sin tocar los demás. */
  const patch = (key: string, change: Partial<AddressDraft>) => (address ? act(key, { op: "save_address", address: { ...toDraft(address), ...change } }) : Promise.resolve(false));

  const form = editing ? (
    <div className="flex flex-col gap-3 rounded-st-md border-2 border-st-gold bg-st-surface p-3">
      <span className="text-sm font-semibold text-st-ink">{editing === "new" ? "Escribir otra dirección" : "Corregir y mandar a esta"}</span>
      <AddressFields
        value={draft}
        onChange={(next) => {
          // El aviso de un campo se quita en cuanto se escribe en él.
          setErrors((now) => Object.fromEntries(Object.entries(now).filter(([k]) => next[k as keyof AddressDraft] === draft[k as keyof AddressDraft])));
          setDraft(next);
        }}
        errors={errors}
        compact
      />
      <p className="text-[12px] leading-snug text-st-subtle">
        Queda guardada como «La que escribiste tú» y vale para todas sus guías. Las demás no se borran. Nombre y teléfono vacíos = los que ya tiene.
      </p>
      <div className="flex gap-2">
        <StudioButton size="sm" variant="primary" disabled={busy !== null} onClick={() => act("edit", { op: "use_address", use: "owner", address: draft })}>
          {busy === "edit" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Guardar y mandar aquí
        </StudioButton>
        <StudioButton size="sm" variant="ghost" disabled={busy !== null} onClick={() => setEditing(null)}>
          Cancelar
        </StudioButton>
      </div>
    </div>
  ) : null;

  /** La de Palmstreet venía incompleta y se rellenó: abajo sale tal como viene. */
  const mixed = use === "palmstreet" && others.some((o) => o.kind === "palmstreet");
  const from = [d.source === "manual" ? "Escrita para este envío" : byAi ? "Su dirección, con la colonia que encontró la IA" : mixed ? "Su pedido en Palmstreet, completado con lo que ya teníamos" : NAME[use], doctor.usedAt ? day(doctor.usedAt) : null].filter(Boolean).join(" · ");
  const aiTag = byAi ? (
    <StudioBadge tone="info">
      <Sparkles className="h-3 w-3" /> puesta por IA
    </StudioBadge>
  ) : null;

  const cards = (list: OtherAddress[], numbered = false) =>
    list.map((o, i) =>
      editing === o.id ? (
        <div key={o.id}>{form}</div>
      ) : (
        <Other
          key={o.id}
          option={o}
          number={numbered ? i + 2 : null}
          age={o.diff.length ? ageOf(o.kind) : null}
          name={otherName(o.address)}
          busy={busy === o.id}
          disabled={busy !== null}
          onUse={() => sendTo(o)}
          onEdit={() => startEdit(o.id, o.address, o.missing)}
        />
      )
    );

  return (
    <div className="flex flex-col gap-3">
      <Verdict doctor={doctor} away={away} />
      {change ? <Compare changes={change.changes} added={change.added} from="Antes" to={change.at ? `Ahora · ${day(change.at)}` : "Ahora"} /> : null}
      {clash ? <Compare changes={clash.changes} from="Opción 1" to="Opción 2" /> : null}
      {notice ? (
        <StudioBanner tone="warning" onDismiss={() => setNotice(null)}>
          {notice}
        </StudioBanner>
      ) : null}

      {address && editing !== USED ? (
        <div className={cn("flex flex-col gap-3 rounded-st-md border-2 bg-st-raised p-3.5", deciding ? "border-st-warn-line" : state === "ready" ? "border-st-ok-line bg-st-ok-soft" : "border-st-live-line")}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col">
              <span className="flex flex-wrap items-center gap-1.5">
                {state === "ready" ? (
                  <StudioBadge tone="success">
                    <Check className="h-3 w-3" /> Se manda a esta
                  </StudioBadge>
                ) : (
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-st-subtle">{deciding && away ? "Opción 1" : "Se manda a"}</span>
                )}
                {away ? <Age text={ageOf(use)} /> : null}
              </span>
              <span className="text-[12px] text-st-subtle">{from}</span>
            </div>
            {doctor.palmstreet ? (
              <StudioButton size="xs" variant="secondary" disabled={busy !== null} onClick={() => startEdit(USED, address, d.missing)}>
                <PenLine className="h-3.5 w-3.5" /> Corregir
              </StudioButton>
            ) : null}
          </div>
          <Label address={address} missing={d.missing} big tag={aiTag} />
          {doctor.suggestions.cityDoubt && !deciding ? <p className="rounded-st-md bg-st-info-soft px-2.5 py-2 text-[13px] leading-snug text-st-info-ink">{doctor.suggestions.cityDoubt}</p> : null}
          {deciding ? (
            // Con dos opciones ningún botón pesa más que el otro: la decisión es suya.
            <div className="flex flex-wrap gap-2">
              <StudioButton size="sm" variant={away ? "secondary" : "primary"} disabled={busy !== null} onClick={() => act("confirm", { op: "confirm_address", seen: address })}>
                {busy === "confirm" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : away ? null : <Check className="h-3.5 w-3.5" />}
                {away ? "Mandar aquí" : change?.changes.length ? "Usar lo nuevo" : "Está bien, usarla"}
              </StudioButton>
              {!away && change?.kind === "data" && change.changes.length ? (
                <StudioButton size="sm" variant="secondary" disabled={busy !== null} onClick={() => patch("back", Object.fromEntries(change.changes.map((c) => [c.field, c.before])))}>
                  {busy === "back" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Dejar lo de antes
                </StudioButton>
              ) : null}
            </div>
          ) : doctor.palmstreet ? (
            <Fixes doctor={doctor} busy={busy} act={act} patch={patch} />
          ) : null}
          {d.fixes?.length && !deciding ? <p className="text-[12px] leading-snug text-st-subtle">Ohara corrigió solo: {d.fixes.join(" · ")}</p> : null}
          {byAi && check ? (
            <div className="flex flex-wrap items-start justify-between gap-2">
              <ColoniaEvidence check={check} label="¿Cómo se supo la colonia?" />
              <StudioButton size="xs" variant="ghost" disabled={busy !== null} onClick={() => act("undo", { op: "undo_colonia" })}>
                {busy === "undo" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} Quitar esa colonia
              </StudioButton>
            </div>
          ) : null}
        </div>
      ) : null}
      {editing === USED || editing === "new" ? form : null}

      {deciding && away ? <div className="flex flex-col gap-2">{cards(far, true)}</div> : null}
      {rest.length ? (
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-st-ink">
            {deciding && away ? "También tenemos" : "Otras direcciones que tenemos"} <span className="font-normal text-st-subtle">· {rest.length}</span>
          </span>
          {cards(rest)}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {doctor.palmstreet && !editing ? (
          <StudioButton size="xs" variant={address ? "ghost" : "primary"} disabled={busy !== null} onClick={() => startEdit("new", null)}>
            <Plus className="h-3.5 w-3.5" /> Escribir {address ? "otra" : "su"} dirección
          </StudioButton>
        ) : null}
        {onAsk && doctor.palmstreet && state !== "ready" && !deciding ? (
          <StudioButton size="xs" disabled={asking} onClick={onAsk}>
            {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Pedírselo al cliente
          </StudioButton>
        ) : null}
      </div>
    </div>
  );
}

/** Lo ÚNICO distinto, lado a lado: es lo que hay que mirar para decidir. */
function Compare({ changes, added = [], from, to }: { changes: AddressChange[]; added?: string[]; from: string; to: string }) {
  if (!changes.length && !added.length) return null;
  return (
    <div className="overflow-hidden rounded-st-md border border-st-warn-line">
      <span className="block bg-st-warn-soft px-3 py-2 text-[13px] font-semibold text-st-warn-ink">{changes.length ? "Esto es lo distinto" : "Esto es lo nuevo"}</span>
      {changes.length ? (
        <table className="w-full table-fixed text-left text-[13px] leading-snug">
          <thead className="text-[11px] font-semibold uppercase tracking-[0.08em] text-st-subtle">
            <tr>
              <th className="w-[24%] px-3 pb-1 pt-2">
                <span className="sr-only">Dato</span>
              </th>
              <th className="px-2 pb-1 pt-2">{from}</th>
              <th className="px-3 pb-1 pt-2">{to}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-st-border-soft">
            {changes.map((c) => (
              <tr key={c.field}>
                <td className="px-3 py-2 align-top text-st-subtle">{c.label}</td>
                <td className="break-words px-2 py-2 align-top text-st-text">{c.before}</td>
                <td className="break-words px-3 py-2 align-top font-semibold text-st-ink">{c.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <span className="block border-t border-st-border-soft px-3 py-2 text-[13px] text-st-subtle">
        {added.length ? `${changes.length ? "También agregó" : "Agregó"}: ${added.join(", ")}. ` : ""}Lo demás es igual.
      </span>
    </div>
  );
}

/** Qué pasó y qué tienes que contestar. */
function reviewText(change: ReviewInfo | null | undefined, away: boolean): [string, string] {
  const when = change?.at ? ` el ${day(change.at)}` : "";
  if (away) return ["¿A cuál se manda?", `El cliente pidió otra dirección${when}. Elige la buena.`];
  if (!change || change.kind === "new") return ["Dirección nueva: revísala", `La escribió el cliente${when} y no tenemos otra para comparar. Si se ve bien, acéptala.`];
  return [reviewTitle(change), change.changes.length ? `El cliente lo escribió${when}. ¿Cuál es el bueno?` : `El cliente lo escribió${when}. Si se ve bien, acéptalo.`];
}

/** «La nueva» (la que acaba de pedir) o «La de antes». */
const Age = ({ text }: { text: string | null }) => (text ? <StudioBadge tone={text === "La nueva" ? "info" : "neutral"}>{text}</StudioBadge> : null);

/** El letrero: lo primero que se ve. */
function Verdict({ doctor, away }: { doctor: AddressDoctor; away: boolean }) {
  const d = doctor.destination;
  const state = guideStateOf(d);
  const tone = { ready: "border-st-ok-line bg-st-ok-soft text-st-ok-ink", review: "border-st-warn-line bg-st-warn-soft text-st-warn-ink", missing: "border-st-live-line bg-st-live-soft text-st-live-ink", none: "border-st-live-line bg-st-live-soft text-st-live-ink" }[state];
  const Icon = state === "ready" ? Check : state === "review" ? AlertTriangle : X;
  const [title, text] =
    state === "ready"
      ? ["Lista para mandar", doctor.others.length ? "Se manda a la verde. Si no es la buena, elige o corrige otra de abajo." : "No le falta nada."]
      : state === "review"
        ? d.review
          ? reviewText(d.change, away)
          : d.conflict?.kind === "palmstreet_changed"
            ? ["¿A cuál se manda?", "Después de que elegiste, su dirección de Palmstreet cambió a otro lugar."]
            : ["¿A cuál se manda?", "Tenemos direcciones que llevan a lugares distintos. Elige la buena."]
        : state === "missing"
          ? [guideLabel(d).text, d.missing.length === 1 && d.missing[0] === "phone" ? "Puedes mandarla y escribir el teléfono en J&T." : "Complétala aquí mismo antes de mandarla."]
          : ["Sin dirección", "Escríbela o pídesela al cliente."];
  return (
    <div className={cn("flex items-center gap-3 rounded-st-md border px-3.5 py-3", tone)} role="status">
      <Icon className="h-6 w-6 shrink-0" strokeWidth={2.5} />
      <div className="flex min-w-0 flex-col">
        <span className="text-base font-semibold leading-tight">{title}</span>
        <span className="text-[13px] leading-snug">{text}</span>
      </div>
    </div>
  );
}

/** Lo que falta, cada cosa con su arreglo ahí mismo. */
function Fixes({ doctor, busy, act, patch }: { doctor: AddressDoctor; busy: string | null; act: Act; patch: (key: string, change: Partial<AddressDraft>) => Promise<boolean> }) {
  const { missing } = doctor.destination;
  const address = doctor.destination.address!;
  if (!missing.length) return null;
  return (
    <div className="flex flex-col gap-3 border-t border-st-border-soft pt-3">
      {missing.includes("street") && streetProblem(address.street) === "no_number" ? (
        <QuickField label="Número de la casa" placeholder="Ej. 25" busy={busy === "street"} disabled={busy !== null} onSave={(v) => patch("street", { street: `${address.street.trim()} ${houseNumber(v) ?? v}` })}>
          <StudioButton size="sm" disabled={busy !== null} onClick={() => patch("street", { street: `${address.street.trim()} S/N` })}>
            No tiene número
          </StudioButton>
        </QuickField>
      ) : missing.includes("street") ? (
        <QuickField label="Calle y número" placeholder="Av. Juárez 25" wide busy={busy === "street"} disabled={busy !== null} onSave={(v) => act("street", { op: "use_address", use: "owner", address: { ...toDraft(address), street: v } })} />
      ) : null}
      {missing.includes("colonia") ? <ColoniaFix doctor={doctor} busy={busy} act={act} patch={patch} /> : null}
      {missing.includes("recipientName") ? <QuickField label="Quién recibe" placeholder="Nombre completo" wide busy={busy === "name"} disabled={busy !== null} onSave={(v) => patch("name", { recipientName: v })} /> : null}
      {missing.includes("phone") ? <QuickField label="Teléfono (10 dígitos)" placeholder="6641234567" inputMode="tel" busy={busy === "phone"} disabled={busy !== null} onSave={(v) => patch("phone", { phone: v })} /> : null}
    </div>
  );
}

function QuickField({
  label,
  placeholder,
  busy,
  disabled,
  wide = false,
  inputMode,
  onSave,
  children,
}: {
  label: string;
  placeholder: string;
  busy: boolean;
  disabled: boolean;
  wide?: boolean;
  inputMode?: "tel";
  onSave: (value: string) => void;
  children?: React.ReactNode;
}) {
  const [value, setValue] = useState("");
  const ready = value.trim() && !disabled;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-st-ink">{label}</span>
      <div className="flex flex-wrap gap-2">
        <StudioInput
          controlSize="sm"
          value={value}
          inputMode={inputMode}
          placeholder={placeholder}
          aria-label={label}
          className={wide ? "min-w-0 flex-1" : "w-36"}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ready && onSave(value.trim())}
        />
        <StudioButton size="sm" variant="primary" disabled={!ready} onClick={() => onSave(value.trim())}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Guardar
        </StudioButton>
        {children}
      </div>
    </div>
  );
}

/** «¿Es Col. X?» con un toque; si no, la lista de su C.P. o que Ohara la busque. */
function ColoniaFix({ doctor, busy, act, patch }: { doctor: AddressDoctor; busy: string | null; act: Act; patch: (key: string, change: Partial<AddressDraft>) => Promise<boolean> }) {
  const { coloniaCheck: check, suggestions, colonias } = doctor;
  const address = doctor.destination.address!;
  const proposal = check?.status === "review" ? check.colonia : null;
  /** Pocas en su C.P. = todas como botón, sin lista que abrir. */
  const few = colonias.length > 0 && colonias.length <= 4;
  const maybe = Array.from(new Set([...(check?.alternatives ?? []), ...suggestions.colonias.map((c) => c.name), ...(few ? colonias : [])])).filter((n) => n !== proposal).slice(0, 4);
  const searchable = colonias.length > 1 && !streetProblem(address.street) && check?.status !== "undone";
  const pick = (name: string) => {
    // La que buscó Ohara se acepta con su evidencia; una de la lista se guarda como siempre (la que tenía pasa a referencias).
    if (check) return act(`c-${name}`, { op: "accept_colonia", colonia: name });
    const references = [address.colonia, address.references].filter((x) => x && x.trim() && x !== name).join(" · ").slice(0, 200);
    return patch(`c-${name}`, { colonia: name, references });
  };
  const spin = (name: string) => (busy === `c-${name}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />);
  return (
    <div className="flex flex-col gap-2">
      {proposal ? (
        <div className="flex flex-col gap-2 rounded-st-md border border-st-info-line bg-st-info-soft p-3">
          <span className="text-[15px] leading-snug text-st-ink">
            ¿Es <b>Col. {proposal}</b>?
          </span>
          <span className="text-[13px] leading-snug text-st-text">{check!.reason}</span>
          <div>
            <StudioButton size="sm" variant="primary" disabled={busy !== null} onClick={() => pick(proposal)}>
              {spin(proposal)} Sí, es esa
            </StudioButton>
          </div>
        </div>
      ) : (
        <span className="text-[13px] font-semibold text-st-ink">
          Su colonia{address.colonia ? <span className="font-normal text-st-subtle"> · escribió «{address.colonia}», que no es del C.P. {address.postalCode}</span> : null}
        </span>
      )}
      {check && !proposal ? <span className="text-[13px] leading-snug text-st-subtle">{check.status === "undone" ? "Quitaste la que se puso sola: elígela tú." : `La busqué y no hay certeza. ${check.reason}`}</span> : null}
      {maybe.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-st-subtle">{proposal ? "O puede ser:" : colonias.length === 1 ? "La única de su C.P.:" : few ? "Las de su C.P.:" : "Puede ser:"}</span>
          {maybe.map((name) => (
            <StudioButton key={name} size="xs" disabled={busy !== null} onClick={() => pick(name)}>
              {busy === `c-${name}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} {name}
            </StudioButton>
          ))}
        </div>
      ) : null}
      {suggestions.postalCodes.map((p) => (
        <div key={p.postalCode} className="flex flex-wrap items-center gap-2">
          <StudioButton size="xs" disabled={busy !== null} onClick={() => act(`cp-${p.postalCode}`, { op: "use_address", use: "owner", address: { ...toDraft(address), postalCode: p.postalCode, colonia: p.colonia, state: "", city: "" } })}>
            Cambiar a C.P. {p.postalCode} · {p.colonia}
          </StudioButton>
          <span className="text-[11px] text-st-subtle">{p.why}</span>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {few ? null : colonias.length ? (
          <StudioSelect controlSize="sm" value="" disabled={busy !== null} onChange={(e) => e.target.value && pick(e.target.value)} className="min-w-0 flex-1" aria-label="Elegir colonia">
            <option value="">{`Elegir de las ${colonias.length} de su C.P.…`}</option>
            {colonias.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </StudioSelect>
        ) : (
          <QuickField label={`No tengo la lista del C.P. ${address.postalCode}: escríbela`} placeholder="Colonia" busy={false} disabled={busy !== null} onSave={(v) => patch("c", { colonia: v })} />
        )}
        {searchable && !proposal ? (
          <StudioButton size="sm" disabled={busy !== null} onClick={() => act("find", { op: "find_colonias", customerIds: [doctor.customerId] })}>
            {busy === "find" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {busy === "find" ? "Buscando, tarda medio minuto…" : check ? "Buscar otra vez" : "Buscarla con IA"}
          </StudioButton>
        ) : null}
      </div>
      {check?.sources.length ? <ColoniaEvidence check={check} label="¿Qué encontró cada búsqueda?" /> : null}
    </div>
  );
}

/** Una de las otras: de dónde salió, qué le falta y qué se puede hacer con ella. */
function Other({
  option,
  number,
  age,
  name,
  busy,
  disabled,
  onUse,
  onEdit,
}: {
  option: OtherAddress;
  /** Al decidir: «Opción 2»… */
  number: number | null;
  age: string | null;
  /** Quién recibe, solo si es otra persona. */
  name: string | null;
  busy: boolean;
  disabled: boolean;
  onUse: () => void;
  onEdit: () => void;
}) {
  const { address, missing, diff, kind, written } = option;
  const size = number ? "sm" : "xs";
  return (
    <div className={cn("flex flex-col gap-2 rounded-st-md border p-3", number ? "border-2 border-st-warn-line bg-st-raised" : "border-st-border")}>
      {number ? (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-st-subtle">Opción {number}</span>
          <Age text={age} />
        </span>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[13px] font-semibold text-st-ink">
          {OTHER_NAME[kind]}
          {option.username ? `, @${option.username}` : ""}
        </span>
        {option.at ? <span className="text-[12px] text-st-subtle">{day(option.at)}</span> : null}
        {missing.length ? <StudioBadge tone="danger">Incompleta</StudioBadge> : null}
        {diff.length ? (
          <StudioBadge tone="warning">
            <MapPin className="h-3 w-3" /> Otro lugar
          </StudioBadge>
        ) : missing.length ? null : (
          <StudioBadge tone="neutral">Completa</StudioBadge>
        )}
      </div>
      {name ? <span className="text-[13px] font-semibold text-st-ink">Recibe: {name}</span> : null}
      <Label address={address} diff={diff} missing={missing.filter((f) => f !== "recipientName")} />
      {written ? (
        <span className="break-words text-[12px] leading-snug text-st-subtle">
          Escribió en su pedido: «{written.street}»{written.line2 ? ` · línea 2: «${written.line2}»` : " · sin línea 2"}
        </span>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {missing.length ? (
          <StudioButton size={size} variant="secondary" disabled={disabled} onClick={onEdit}>
            <PenLine className="h-3.5 w-3.5" /> Completar y mandar aquí
          </StudioButton>
        ) : (
          <>
            <StudioButton size={size} variant="secondary" disabled={disabled} onClick={onUse}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Mandar aquí
            </StudioButton>
            <StudioButton size={size} variant="ghost" disabled={disabled} onClick={onEdit}>
              <PenLine className="h-3.5 w-3.5" /> Corregir
            </StudioButton>
          </>
        )}
      </div>
    </div>
  );
}
