"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { StudioBanner } from "@/components/studio/ui";
import { Drawer, Section, shortDate } from "@/components/shipping/board/ShippingBoardClient";
import type { AddressDraft } from "@/components/shipping/AddressFields";
import { AddressDesk } from "@/components/shipping/guide/AddressDesk";
import type { AddressDoctor } from "@/lib/shipping/board";

/**
 * Studio → Generar guía → «Revisar / Completar / Direcciones» (dueño 2026-12-20 y 2026-12-28): la MISMA pieza del panel de
 * la guía (AddressDesk) sin hacer la guía, más «De dónde sale cada dato» plegado.
 */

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
const same = (a: unknown, b: unknown) =>
  String(a ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "") ===
  String(b ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function AddressDoctorDrawer({
  customerId,
  title,
  asking,
  onAsk,
  onSaved,
  onClose,
}: {
  customerId: number;
  title: string;
  asking: boolean;
  onAsk: () => void;
  /** Se guardó: el directorio se recarga (la guía preparada toma la dirección nueva sola). */
  onSaved: () => void;
  onClose: () => void;
}) {
  const [doctor, setDoctor] = useState<AddressDoctor | null>(null);
  const fromPs = doctor?.fromPalmstreet ?? null;
  return (
    <Drawer onClose={onClose} title={title} subtitle="A dónde se mandan sus guías">
      <Section title="Dirección">
        <AddressDesk customerId={customerId} onChanged={onSaved} onLoaded={setDoctor} onAsk={onAsk} asking={asking} />
        {doctor && !doctor.palmstreet ? (
          <StudioBanner tone="info">No tiene cuenta de Palmstreet: su dirección se escribe en su guía («Generar guía» → Corregir).</StudioBanner>
        ) : null}
      </Section>
      {doctor?.destination.address ? (
        <Section title="Más detalles">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-[13px] text-st-subtle hover:text-st-ink [&::-webkit-details-marker]:hidden">
              <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" /> De dónde sale cada dato
            </summary>
            <div className="mt-3 flex flex-col gap-3">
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
              ) : null}
              <SourceTable doctor={doctor} />
            </div>
          </details>
        </Section>
      ) : null}
    </Drawer>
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
