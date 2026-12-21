"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, PenLine, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { StudioBadge, StudioBanner, StudioButton } from "@/components/studio/ui";
import { AddressFields, EMPTY_ADDRESS, toDraft, type AddressDraft } from "@/components/shipping/AddressFields";
import type { AddressFieldErrors, AddressInput } from "@/lib/shipping/address";
import type { AddressDoctor, AddressOption, AddressOptionKey } from "@/lib/shipping/board";

/**
 * «Sus direcciones» (dueño 2026-12-20: «poder seleccionar cualquiera de las 3 direcciones y editarlas»): Palmstreet,
 * la que llenó y la que escribiste tú. La de la guía va con borde oro; cualquiera se puede usar («Usar esta»,
 * aunque le falte algo: nada de otra dirección le rellena calle, C.P. ni colonia) o editar («Editar» = guardar y
 * usar esa). Palmstreet no se cambia desde aquí: lo que corrijas de ella queda como «La que escribiste tú».
 * Lo usan el panel de la guía («Destino») y Generar guía → «Corregir». API: `op: use_address`.
 */

const API = "/api/admin/shipping/board";

export const OPTION_LABEL: Record<AddressOptionKey, string> = {
  palmstreet: "Palmstreet",
  saved: "La que llenó",
  owner: "La que escribiste tú",
};

const oneLine = (a: AddressInput) =>
  [`${a.street}${a.interior ? ` int. ${a.interior}` : ""}`, a.colonia, `${a.postalCode} ${a.city}`.trim(), a.state]
    .filter((x) => x && x.trim())
    .join(", ");

const shortDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "");

type Editing = AddressOptionKey | "new" | null;

export function AddressChooser({
  customerId,
  doctor: given,
  onChanged,
}: {
  customerId: number;
  /** Si ya se tiene (cajón «Corregir»), no se vuelve a pedir. */
  doctor?: AddressDoctor | null;
  /** Cambió la dirección de sus guías: el que lo usa recarga (la guía preparada la toma sola). */
  onChanged: (doctor: AddressDoctor) => void;
}) {
  const [loaded, setLoaded] = useState<AddressDoctor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [draft, setDraft] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [busy, setBusy] = useState<AddressOptionKey | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const doctor = given ?? loaded;

  useEffect(() => {
    if (given) return;
    let alive = true;
    fetch(`${API}?view=address&customerId=${customerId}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) setError((json as { error?: string }).error ?? "No pude leer sus direcciones.");
        else setLoaded(json as AddressDoctor);
      })
      .catch(() => alive && setError("No pude leer sus direcciones."));
    return () => {
      alive = false;
    };
  }, [customerId, given]);

  const startEdit = useCallback((key: Editing, address: AddressInput | null) => {
    setEditing(key);
    setDraft(address ? toDraft(address) : { ...EMPTY_ADDRESS });
    setErrors({});
    setNotice(null);
  }, []);

  const choose = async (use: AddressOptionKey, address?: AddressDraft) => {
    setBusy(use);
    setNotice(null);
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "use_address", customerId, use, address }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; errors?: AddressFieldErrors; doctor?: AddressDoctor };
      if (!res.ok || !json.ok || !json.doctor) {
        if (address) setErrors(json.errors ?? {});
        setNotice({ tone: "warning", text: json.error ?? "No se pudo cambiar." });
        return;
      }
      setLoaded(json.doctor);
      setEditing(null);
      setErrors({});
      onChanged(json.doctor);
      const used = json.doctor.use;
      setNotice({
        tone: "success",
        text: address
          ? `Guardada. Sus guías salen con «${OPTION_LABEL[used]}».`
          : used === "palmstreet"
            ? "Sus guías vuelven a usar la de Palmstreet."
            : `Sus guías salen con «${OPTION_LABEL[used]}».`,
      });
    } catch {
      setNotice({ tone: "warning", text: "No se pudo cambiar." });
    } finally {
      setBusy(null);
    }
  };

  if (error) return <StudioBanner tone="danger">{error}</StudioBanner>;
  if (!doctor) {
    return (
      <div className="flex items-center gap-2 py-2 text-[13px] text-st-subtle">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Leyendo sus direcciones…
      </div>
    );
  }
  if (!doctor.palmstreet) return null;

  const form = (key: Exclude<Editing, null>) => (
    <div className="flex flex-col gap-3 rounded-st-md border border-st-border bg-st-surface p-3">
      <p className="text-[13px] leading-snug text-st-subtle">
        {key === "palmstreet"
          ? `Palmstreet no se cambia desde aquí: lo que corrijas se guarda como «La que escribiste tú»${doctor.options.some((o) => o.key === "owner") ? " (reemplaza la que ya tenías)" : ""} y sus guías salen con esa.`
          : key === "new"
            ? `Otra dirección para sus guías (se mudó, o Palmstreet tiene la vieja)${doctor.options.some((o) => o.key === "owner") ? "; reemplaza «La que escribiste tú»" : ""}. Nombre y teléfono vacíos = los que ya tiene.`
            : `Corriges «${OPTION_LABEL[key]}» y sus guías salen con esa.`}
      </p>
      <AddressFields value={draft} onChange={setDraft} errors={errors} compact />
      <div className="flex gap-2">
        <StudioButton
          size="sm"
          variant="primary"
          disabled={Boolean(busy)}
          onClick={() => choose(key === "saved" ? "saved" : key === "palmstreet" || key === "new" ? "owner" : key, draft)}
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Guardar y usar
        </StudioButton>
        <StudioButton size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => (setEditing(null), setErrors({}))}>
          Cancelar
        </StudioButton>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-2">
      {notice ? (
        <StudioBanner tone={notice.tone} onDismiss={() => setNotice(null)}>
          {notice.text}
        </StudioBanner>
      ) : null}
      {doctor.palmstreetChanged ? (
        <StudioBanner tone="warning">
          Palmstreet tiene una dirección nueva desde que elegiste otra. Revísala y, si es la buena, úsala.
        </StudioBanner>
      ) : null}
      {doctor.options.length ? (
        <ul className="flex flex-col gap-2">
          {doctor.options.map((option) => (
            <li key={option.key} className="flex flex-col gap-2">
              <OptionCard
                option={option}
                inUse={option.key === doctor.use}
                busy={busy === option.key && editing !== option.key}
                disabled={Boolean(busy)}
                editing={editing === option.key}
                onUse={() => choose(option.key)}
                onEdit={() => startEdit(option.key, option.address)}
              />
              {editing === option.key ? form(option.key) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-st-subtle">Todavía no tiene ninguna dirección.</p>
      )}
      {editing === "new" ? (
        form("new")
      ) : (
        <div>
          <StudioButton size="xs" variant="ghost" disabled={Boolean(busy)} onClick={() => startEdit("new", null)}>
            <Plus className="h-3.5 w-3.5" /> Escribir otra dirección
          </StudioButton>
        </div>
      )}
    </div>
  );
}

function OptionCard({
  option,
  inUse,
  busy,
  disabled,
  editing,
  onUse,
  onEdit,
}: {
  option: AddressOption;
  inUse: boolean;
  busy: boolean;
  disabled: boolean;
  editing: boolean;
  onUse: () => void;
  onEdit: () => void;
}) {
  return (
    <div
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
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {inUse ? null : (
          <StudioButton size="xs" variant="secondary" disabled={disabled} onClick={onUse}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Usar esta
          </StudioButton>
        )}
        {editing ? null : (
          <StudioButton size="xs" variant="ghost" disabled={disabled} onClick={onEdit}>
            <PenLine className="h-3.5 w-3.5" /> Editar
          </StudioButton>
        )}
      </div>
    </div>
  );
}
