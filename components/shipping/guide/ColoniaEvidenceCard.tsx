"use client";

import { useState } from "react";
import { Check, ExternalLink, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { StudioBadge, StudioBanner, StudioButton } from "@/components/studio/ui";
import { shortDate } from "@/components/shipping/board/ShippingBoardClient";
import { EVIDENCE_LABEL, type ColoniaCheckView, type ColoniaStatus } from "@/lib/shipping/coloniaEvidence";
import type { AddressDoctor } from "@/lib/shipping/board";

/**
 * La evidencia de la colonia que buscó Ohara (dueño 2026-12-28: «dejar evidencia para saber cuáles se autorellenaron con
 * la IA y cuáles no tienen tanta certeza»): qué dijo cada fuente, con sus links, y aceptar, cambiar o deshacer.
 */

const API = "/api/admin/shipping/board";

const STATUS: Record<ColoniaStatus, { tone: "info" | "success" | "warning" | "neutral"; text: string }> = {
  auto: { tone: "info", text: "Puesta sola · certeza alta" },
  accepted: { tone: "success", text: "La aceptaste tú" },
  review: { tone: "warning", text: "Por confirmar · certeza media" },
  unknown: { tone: "neutral", text: "Sin certeza · no se tocó" },
  undone: { tone: "neutral", text: "La quitaste" },
};

export function ColoniaEvidenceCard({
  customerId,
  check,
  onChanged,
}: {
  customerId: number;
  check: ColoniaCheckView | null;
  onChanged: (doctor: AddressDoctor) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const post = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId, ...body }) });
      const json = (await res.json().catch(() => ({}))) as { error?: string; doctor?: AddressDoctor };
      if (!res.ok) throw new Error(json.error || "No se pudo completar");
      const doctor = json.doctor ?? ((await (await fetch(`${API}?view=address&customerId=${customerId}`, { cache: "no-store" })).json()) as AddressDoctor);
      onChanged(doctor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar");
    } finally {
      setBusy(null);
    }
  };

  const applied = check?.status === "auto" || check?.status === "accepted";
  // Las que se pueden elegir de un toque: la propuesta y las otras que también podrían ser.
  const options = check && !applied ? Array.from(new Set([check.colonia, ...check.alternatives].filter((n): n is string => Boolean(n)))) : [];

  return (
    <div className="flex flex-col gap-3">
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {check ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {check.colonia ? <span className="text-sm font-semibold text-st-ink">Col. {check.colonia}</span> : null}
            <StudioBadge tone={STATUS[check.status].tone} dot>
              {STATUS[check.status].text}
            </StudioBadge>
            <span className="text-[11px] text-st-subtle">{shortDate(check.at)}</span>
          </div>
          <p className="text-[13px] leading-snug text-st-text">{check.reason}</p>
          {check.sources.length ? (
            <ul className="flex flex-col divide-y divide-st-border-soft rounded-st-md border border-st-border">
              {check.sources.map((source, i) => (
                <li key={`${source.kind}-${i}`} className="flex flex-col gap-1 px-3 py-2.5">
                  <span className="text-[13px] font-semibold text-st-ink">
                    {EVIDENCE_LABEL[source.kind]}: <span className="font-normal">{source.colonia ? `Col. ${source.colonia}` : "no se supo"}</span>
                  </span>
                  <span className="text-[13px] leading-snug text-st-subtle">{source.text}</span>
                  {source.links.length ? (
                    <span className="flex flex-wrap gap-x-3 gap-y-1">
                      {source.links.map((link) => (
                        <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 text-[12px] text-st-info-ink underline-offset-2 hover:underline">
                          <ExternalLink className="h-3 w-3 shrink-0" />
                          <span className="truncate">{link.title}</span>
                        </a>
                      ))}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="text-[13px] leading-snug text-st-subtle">Todavía no se la busco. Reviso envíos anteriores, Google Maps y Google.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {options.map((name) => (
          <StudioButton key={name} size="sm" disabled={busy !== null} onClick={() => post(name, { op: "accept_colonia", colonia: name })}>
            {busy === name ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Usar Col. {name}
          </StudioButton>
        ))}
        {applied ? (
          <StudioButton size="sm" disabled={busy !== null} onClick={() => post("undo", { op: "undo_colonia" })} title="Regresa la dirección que tenía y no la vuelve a poner sola">
            {busy === "undo" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
            Deshacer
          </StudioButton>
        ) : check?.status === "undone" ? null : (
          <StudioButton size="sm" variant={check ? "ghost" : "secondary"} disabled={busy !== null} onClick={() => post("find", { op: "find_colonias", customerIds: [customerId] })}>
            {busy === "find" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {busy === "find" ? "Buscando (medio minuto)…" : check ? "Buscar otra vez" : "Buscar su colonia"}
          </StudioButton>
        )}
      </div>
    </div>
  );
}
