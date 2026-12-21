"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Info, Loader2, PenLine, Send, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { StudioBadge, StudioBanner, StudioButton, StudioInput } from "@/components/studio/ui";
import { Drawer, Section, shortDate } from "@/components/shipping/board/ShippingBoardClient";
import { AddressFields, EMPTY_ADDRESS, toDraft, type AddressDraft } from "@/components/shipping/AddressFields";
import type { AddressFieldErrors, AddressInput } from "@/lib/shipping/address";
import { houseNumber, streetProblem } from "@/lib/shipping/addressDoctor";
import type { AddressDoctor, AddressOption, AddressOptionKey } from "@/lib/shipping/board";

/**
 * Studio → Generar guía → «Corregir» (dueño 2026-12-20: «me dice que falta calle y según yo tengo todo;
 * quiero corregirlo yo y entender por qué está mal»). Tres cosas en un cajón:
 *   1. Qué falta y por qué, con arreglo de un clic (número exterior / «S/N»).
 *   2. De dónde sale cada dato: su pedido de Palmstreet, lo guardado en Ohara y con qué sale la guía.
 *   3. Corregir todo: queda guardado para TODAS sus guías (también la que ya tiene preparada).
 * Lo que manda Palmstreet (lib/shipping/merge.ts) se ve bloqueado con el porqué: escribirlo aquí no cambiaría la guía.
 */

const API = "/api/admin/shipping/board";

const FIELDS: { key: keyof AddressDraft; label: string }[] = [
  { key: "recipientName", label: "Recibe" },
  { key: "phone", label: "Teléfono" },
  { key: "street", label: "Calle y número" },
  { key: "interior", label: "Interior" },
  { key: "colonia", label: "Colonia" },
  { key: "postalCode", label: "C.P." },
  { key: "city", label: "Ciudad" },
  { key: "state", label: "Estado" },
  { key: "references", label: "Referencias" },
  { key: "email", label: "Correo" },
];
const LABEL = Object.fromEntries(FIELDS.map((f) => [f.key, f.label])) as Record<string, string>;

const same = (a: unknown, b: unknown) =>
  String(a ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "") ===
  String(b ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Sus direcciones (dueño 2026-12-20: Palmstreet, la que llenó y la tuya; una para la guía). */
const OPTION_LABEL: Record<AddressOptionKey, string> = {
  palmstreet: "Palmstreet",
  saved: "La que llenó",
  owner: "La que escribiste tú",
};
const oneLine = (a: AddressInput) =>
  [`${a.street}${a.interior ? ` int. ${a.interior}` : ""}`, a.colonia, `${a.postalCode} ${a.city}`.trim(), a.state].filter((x) => x && x.trim()).join(", ");

const LOCK_TEXT = "Lo manda Palmstreet (así viene en su pedido). Si está mal, que lo cambie en Palmstreet.";

export function AddressDoctorDrawer({
  customerId,
  title,
  canAsk,
  asking,
  onAsk,
  onSaved,
  onClose,
}: {
  customerId: number;
  title: string;
  canAsk: boolean;
  asking: boolean;
  onAsk: () => void;
  /** Se guardó: el directorio se recarga (la guía preparada toma la dirección nueva sola). */
  onSaved: () => void;
  onClose: () => void;
}) {
  const [doctor, setDoctor] = useState<AddressDoctor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<AddressDraft | null>(null);
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const [number, setNumber] = useState("");
  /** «Escribir otra dirección»: borrador aparte del de «Corregir». */
  const [other, setOther] = useState<AddressDraft | null>(null);
  const [otherErrors, setOtherErrors] = useState<AddressFieldErrors>({});
  const [choosing, setChoosing] = useState<AddressOptionKey | null>(null);

  const take = useCallback((d: AddressDoctor) => {
    setDoctor(d);
    setDraft(toDraft(d.destination.address ?? d.saved ?? d.fromPalmstreet));
    setErrors({});
  }, []);

  useEffect(() => {
    let alive = true;
    fetch(`${API}?view=address&customerId=${customerId}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) setError((json as { error?: string }).error ?? "No pude leer su dirección.");
        else take(json as AddressDoctor);
      })
      .catch(() => alive && setError("No pude leer su dirección."));
    return () => {
      alive = false;
    };
  }, [customerId, take]);

  const save = async (next: AddressDraft) => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "save_address", customerId, address: next }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        errors?: AddressFieldErrors;
        doctor?: AddressDoctor;
        ignored?: { field: string; yours: string; used: string }[];
      };
      if (!res.ok || !json.ok || !json.doctor) {
        setDraft(next);
        setErrors(json.errors ?? {});
        setNotice({ tone: "warning", text: json.error ?? "No se pudo guardar." });
        return;
      }
      take(json.doctor);
      setNumber("");
      onSaved();
      const ignored = json.ignored ?? [];
      const left = json.doctor.issues.length;
      setNotice(
        ignored.length
          ? {
              tone: "warning",
              text: `Guardada, pero esto lo sigue mandando Palmstreet: ${ignored.map((i) => `${LABEL[i.field] ?? i.field} («${i.used || "vacío"}»)`).join(", ")}.`,
            }
          : left
            ? { tone: "warning", text: `Guardada. Todavía falta: ${json.doctor.issues.map((i) => i.title.toLowerCase()).join(", ")}.` }
            : { tone: "success", text: "Guardada: ya está lista para la guía (también la que tiene preparada)." }
      );
    } catch {
      setNotice({ tone: "warning", text: "No se pudo guardar." });
    } finally {
      setSaving(false);
    }
  };

  const choose = async (use: AddressOptionKey, address?: AddressDraft) => {
    setChoosing(use);
    setNotice(null);
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "use_address", customerId, use, address }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; errors?: AddressFieldErrors; doctor?: AddressDoctor };
      if (!res.ok || !json.ok || !json.doctor) {
        if (address) setOtherErrors(json.errors ?? {});
        setNotice({ tone: "warning", text: json.error ?? "No se pudo cambiar." });
        return;
      }
      take(json.doctor);
      setOther(null);
      setOtherErrors({});
      onSaved();
      setNotice({
        tone: "success",
        text: use === "palmstreet" ? "Sus guías vuelven a usar la de Palmstreet." : `Sus guías salen con «${OPTION_LABEL[use]}» (también la que tiene preparada).`,
      });
    } catch {
      setNotice({ tone: "warning", text: "No se pudo cambiar." });
    } finally {
      setChoosing(null);
    }
  };

  const fromPs = doctor?.fromPalmstreet ?? null;
  const usePs = !doctor || doctor.use === "palmstreet";
  const locked = useMemo(() => {
    if (!doctor || !draft) return {};
    const map: Partial<Record<keyof AddressDraft, string>> = {};
    for (const field of doctor.locked) map[field] = LOCK_TEXT;
    // Estado y ciudad salen del C.P. de Palmstreet; si corriges el C.P., se pueden escribir.
    if (usePs && fromPs && draft.postalCode === fromPs.postalCode) {
      map.state = "Sale del C.P. de su pedido. Si el C.P. está mal, corrígelo y se desbloquea.";
      map.city = map.state;
    }
    return map;
  }, [doctor, draft, fromPs, usePs]);

  const address = doctor?.destination.address ?? null;
  const streetIssue = address ? streetProblem(address.street) : null;
  const quickStreet = (suffix: string) => {
    if (!draft) return;
    void save({ ...draft, street: `${draft.street.trim()} ${houseNumber(suffix) ?? suffix}`.trim() });
  };
  // Sugerencias (capa 2): un clic aplica y guarda. La colonia que tenía no se pierde: pasa a referencias.
  const applyColonia = (name: string) => {
    if (!draft) return;
    const references = [draft.colonia, draft.references].filter((x) => x && x.trim() && x !== name).join(" · ").slice(0, 200);
    void save({ ...draft, colonia: name, references });
  };
  const applyCp = (postalCode: string, colonia: string) => {
    if (!draft) return;
    void save({ ...draft, postalCode, colonia, state: "", city: "" });
  };
  const sug = doctor?.suggestions;
  const fixes = doctor?.destination.fixes ?? [];

  return (
    <Drawer onClose={onClose} title={title} subtitle="Corregir dirección">
      {error ? (
        <div className="p-4">
          <StudioBanner tone="danger">{error}</StudioBanner>
        </div>
      ) : !doctor || !draft ? (
        <div className="flex items-center justify-center gap-2 px-4 py-16 text-sm text-st-subtle">
          <Loader2 className="h-4 w-4 animate-spin" /> Revisando su dirección…
        </div>
      ) : (
        <>
          {notice ? (
            <div className="px-4 pt-4">
              <StudioBanner tone={notice.tone} onDismiss={() => setNotice(null)}>
                {notice.text}
              </StudioBanner>
            </div>
          ) : null}

          <Section title={doctor.issues.length ? "Por qué no está lista" : "Estado"}>
            {doctor.destination.review ? (
              <StudioBanner tone="warning">Cambió su dirección por su link: acéptala en el panel de su guía antes de generarla.</StudioBanner>
            ) : doctor.issues.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-st-ok-ink">
                <Check className="h-4 w-4" /> Lista para la guía: no le falta nada.
              </div>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {doctor.issues.map((issue) => (
                  <li key={issue.field + issue.title} className="flex flex-col gap-1.5 rounded-st-md border border-st-warn-line bg-st-warn-soft px-3 py-2.5">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-st-warn-ink">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {issue.title}
                    </span>
                    <span className="text-[13px] leading-snug text-st-text">{issue.why}</span>
                    <span className="text-[13px] leading-snug text-st-subtle">{issue.fix}</span>
                    {issue.field === "colonia" && doctor.palmstreet && (sug?.colonias.length || sug?.postalCodes.length) ? (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-st-subtle">
                          <Sparkles className="h-3 w-3" /> ¿Quisiste decir?
                        </span>
                        {sug?.colonias.map((c) => (
                          <div key={c.name} className="flex flex-wrap items-center gap-2">
                            <StudioButton size="sm" disabled={saving} onClick={() => applyColonia(c.name)}>
                              Colonia {c.name}
                            </StudioButton>
                            <span className="text-[11px] text-st-subtle">{c.why}</span>
                          </div>
                        ))}
                        {sug?.postalCodes.map((p) => (
                          <div key={p.postalCode} className="flex flex-wrap items-center gap-2">
                            <StudioButton size="sm" disabled={saving} onClick={() => applyCp(p.postalCode, p.colonia)}>
                              C.P. {p.postalCode} · {p.colonia}
                            </StudioButton>
                            <span className="text-[11px] text-st-subtle">{p.why}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {issue.field === "street" && streetIssue === "no_number" && doctor.palmstreet ? (
                      // El caso más común (belze_deuz): la calle está, falta el número. Un clic y queda.
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <StudioInput
                          controlSize="sm"
                          value={number}
                          onChange={(e) => setNumber(e.target.value.slice(0, 12))}
                          onKeyDown={(e) => e.key === "Enter" && number.trim() && quickStreet(number.trim())}
                          placeholder="Número, ej. 25"
                          inputMode="numeric"
                          className="w-32"
                          aria-label="Número exterior"
                        />
                        <StudioButton size="sm" variant="primary" disabled={!number.trim() || saving} onClick={() => quickStreet(number.trim())}>
                          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                          Agregar número
                        </StudioButton>
                        <StudioButton size="sm" disabled={saving} onClick={() => quickStreet("S/N")} title="La casa no tiene número">
                          No tiene número (S/N)
                        </StudioButton>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {sug?.cityDoubt ? (
              <div className="flex items-start gap-2 rounded-st-md border border-st-info-line bg-st-info-soft px-3 py-2 text-[13px] leading-snug text-st-info-ink">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{sug.cityDoubt}</span>
              </div>
            ) : null}
            {canAsk && doctor.issues.length ? (
              <div className="flex flex-wrap items-center gap-2">
                <StudioButton size="xs" onClick={onAsk} disabled={asking}>
                  {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Pedirle los datos
                </StudioButton>
                <span className="text-[11px] text-st-subtle">o corrígelo tú abajo</span>
              </div>
            ) : null}
          </Section>

          <Section
            title="Sus direcciones"
            action={
              doctor.palmstreet && !other ? (
                <StudioButton size="xs" variant="ghost" onClick={() => setOther({ ...EMPTY_ADDRESS })}>
                  <PenLine className="h-3.5 w-3.5" /> Escribir otra
                </StudioButton>
              ) : null
            }
          >
            {doctor.palmstreetChanged ? (
              <StudioBanner tone="warning">
                Palmstreet tiene una dirección nueva desde que elegiste otra. Revisa la de Palmstreet y, si es la buena, úsala.
              </StudioBanner>
            ) : null}
            {doctor.options.length ? (
              <ul className="flex flex-col gap-2">
                {doctor.options.map((option) => (
                  <AddressOptionCard
                    key={option.key}
                    option={option}
                    inUse={option.key === doctor.use}
                    busy={choosing === option.key}
                    disabled={Boolean(choosing)}
                    onUse={() => choose(option.key)}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-st-subtle">Todavía no tiene ninguna dirección.</p>
            )}
            {other ? (
              <div className="flex flex-col gap-3 rounded-st-md border border-st-border p-3">
                <p className="text-[13px] leading-snug text-st-subtle">
                  Otra dirección para sus guías (se muda, o Palmstreet tiene la vieja). Nombre y teléfono vacíos = los que ya tiene.
                </p>
                <AddressFields value={other} onChange={setOther} errors={otherErrors} compact />
                <div className="flex gap-2">
                  <StudioButton size="sm" variant="primary" disabled={Boolean(choosing)} onClick={() => choose("owner", other)}>
                    {choosing === "owner" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    Usar esta dirección
                  </StudioButton>
                  <StudioButton size="sm" variant="ghost" disabled={Boolean(choosing)} onClick={() => (setOther(null), setOtherErrors({}))}>
                    Cancelar
                  </StudioButton>
                </div>
              </div>
            ) : null}
          </Section>

          {fixes.length ? (
            <Section title="Lo que Ohara corrigió solo">
              <ul className="flex flex-col gap-1.5">
                {fixes.map((fix) => (
                  <li key={fix} className="flex items-start gap-2 text-[13px] leading-snug text-st-text">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-st-gold" />
                    {fix}
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-st-subtle">Solo se corrige lo seguro. Si algo quedó mal, corrígelo abajo.</p>
            </Section>
          ) : null}

          <Section title="De dónde sale cada dato">
            {fromPs ? (
              <p className="text-[13px] leading-snug text-st-subtle">
                Su pedido en Palmstreet dice: calle <b className="font-medium text-st-ink">«{fromPs.rawStreet}»</b>
                {fromPs.rawLine2 ? (
                  <>
                    {" "}· línea 2 <b className="font-medium text-st-ink">«{fromPs.rawLine2}»</b>
                  </>
                ) : (
                  " · sin línea 2"
                )}{" "}
                (leída {shortDate(fromPs.seenAt)}).
              </p>
            ) : (
              <p className="text-[13px] text-st-subtle">No tenemos su dirección de Palmstreet.</p>
            )}
            <SourceTable doctor={doctor} />
          </Section>

          <Section title="Corregir">
            {doctor.palmstreet ? (
              <div className="flex flex-col gap-3">
                <p className="text-[13px] leading-snug text-st-subtle">
                  {usePs
                    ? "Se guarda para todas sus guías (también la que ya tiene preparada). Lo gris lo manda Palmstreet."
                    : `Corriges «${OPTION_LABEL[doctor.use]}», la que usan sus guías (también la que ya tiene preparada).`}
                </p>
                <AddressFields value={draft} onChange={setDraft} errors={errors} locked={locked} compact />
                <div className="flex gap-2">
                  <StudioButton size="sm" variant={other ? "secondary" : "primary"} disabled={saving} onClick={() => save(draft)}>
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    Guardar dirección
                  </StudioButton>
                </div>
              </div>
            ) : (
              <StudioBanner tone="info">
                No tiene cuenta de Palmstreet: su dirección se escribe en su guía («Generar guía» → Corregir).
              </StudioBanner>
            )}
          </Section>
        </>
      )}
    </Drawer>
  );
}

/** Una de sus direcciones: la de la guía va con borde oro; las demás, «Usar esta». */
function AddressOptionCard({
  option,
  inUse,
  busy,
  disabled,
  onUse,
}: {
  option: AddressOption;
  inUse: boolean;
  busy: boolean;
  disabled: boolean;
  onUse: () => void;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-st-md border px-3 py-2.5",
        inUse ? "border-st-gold bg-st-raised ring-[3px] ring-st-gold/15" : "border-st-border"
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-semibold text-st-ink">{OPTION_LABEL[option.key]}</span>
          {inUse ? <StudioBadge tone="gold">En la guía</StudioBadge> : null}
        </span>
        <span className="break-words text-[13px] leading-snug text-st-text">{oneLine(option.address)}</span>
        <span className="text-[11px] leading-snug text-st-subtle">
          {option.note}
          {option.at ? ` · ${shortDate(option.at)}` : ""}
        </span>
      </div>
      {inUse ? null : (
        <StudioButton size="xs" variant="secondary" disabled={disabled} onClick={onUse} className="shrink-0">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          Usar esta
        </StudioButton>
      )}
    </li>
  );
}

/** Cada dato: con qué sale la guía y de dónde vino (Palmstreet, guardada o las dos). */
function SourceTable({ doctor }: { doctor: AddressDoctor }) {
  const used = doctor.destination.address;
  const ps = doctor.fromPalmstreet;
  const saved = doctor.saved;
  const missing = new Set<string>(doctor.destination.missing);
  return (
    <div className="overflow-hidden rounded-st-md border border-st-border">
      <table className="w-full text-left text-[13px]">
        <thead className="bg-st-muted text-[11px] font-semibold uppercase tracking-[0.08em] text-st-subtle">
          <tr>
            <th className="px-2.5 py-1.5">Dato</th>
            <th className="px-2.5 py-1.5">Sale en la guía</th>
            <th className="px-2.5 py-1.5">Viene de</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-st-border-soft">
          {FIELDS.map(({ key, label }) => {
            const value = used?.[key] ?? "";
            const fromPs = Boolean(ps && value && same(ps[key], value));
            const fromSaved = Boolean(saved && value && same(saved[key], value));
            const origin = fromPs && fromSaved ? "Palmstreet y guardada" : fromPs ? "Palmstreet" : fromSaved ? "Guardada" : value ? "Ohara" : "—";
            const bad = missing.has(key);
            const other = ps && saved && !same(ps[key], saved[key]) && (ps[key] || saved[key]);
            return (
              <tr key={key} className={cn(bad && "bg-st-warn-soft")}>
                <td className="whitespace-nowrap px-2.5 py-1.5 align-top text-st-subtle">{label}</td>
                <td className="px-2.5 py-1.5 align-top">
                  <span className={cn("break-words", value ? "text-st-ink" : "text-st-faint", bad && "font-semibold text-st-warn-ink")}>
                    {value || "vacío"}
                  </span>
                  {other ? (
                    <span className="mt-0.5 block text-[11px] leading-snug text-st-subtle">
                      Palmstreet: «{ps?.[key] || "vacío"}» · Guardada: «{saved?.[key] || "vacío"}»
                    </span>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-2.5 py-1.5 align-top text-[11px] text-st-subtle">{origin}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
