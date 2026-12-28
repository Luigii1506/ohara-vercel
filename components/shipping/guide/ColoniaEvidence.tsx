"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import { EVIDENCE_LABEL, type ColoniaCheckView } from "@/lib/shipping/coloniaEvidence";

/**
 * De dónde salió la colonia que buscó Ohara (dueño 2026-12-28: «dejar evidencia»): qué dijo cada fuente, con sus links.
 * Cerrado hasta que se toca; los botones (usarla, deshacer, buscar) los pone AddressDesk.
 */
export function ColoniaEvidence({ check, label }: { check: ColoniaCheckView; label: string }) {
  return (
    <details className="group text-[13px]">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-st-subtle hover:text-st-ink [&::-webkit-details-marker]:hidden">
        <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" /> {label}
      </summary>
      <div className="mt-2 flex flex-col gap-2 rounded-st-md border border-st-border bg-st-surface p-3">
        <p className="leading-snug text-st-text">{check.reason}</p>
        {check.sources.map((source, i) => (
          <div key={`${source.kind}-${i}`} className="flex flex-col gap-1 border-t border-st-border-soft pt-2">
            <span className="font-semibold text-st-ink">
              {EVIDENCE_LABEL[source.kind]}: <span className="font-normal">{source.colonia ? `Col. ${source.colonia}` : "no se supo"}</span>
            </span>
            <span className="leading-snug text-st-subtle">{source.text}</span>
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {source.links.map((link) => (
                <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 text-[12px] text-st-info-ink underline-offset-2 hover:underline">
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  <span className="truncate">{link.title}</span>
                </a>
              ))}
            </span>
          </div>
        ))}
      </div>
    </details>
  );
}
