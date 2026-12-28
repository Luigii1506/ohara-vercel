"use client";

import { useEffect, useState } from "react";
import { Check, Crown, ExternalLink, FolderOpen, Link2, Loader2, MapPin, User, X } from "lucide-react";
import { PalmstreetIcon, TikTokIcon } from "@/components/live-stream/PlatformIcon";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBadge, StudioButton, StudioIconButton } from "@/components/studio/ui";
import ClueList from "@/components/customers/ClueList";
import type { CustomerListItem } from "@/lib/customers/profile";
import { addressLine, phoneLine, type Clue } from "@/lib/customers/matching";

/**
 * «¿Son la misma persona?» → antes de unir se ve cada ficha lado a lado: sus cuentas
 * (Palmstreet, cuenta web, invitado), compras, chat y dirección. El dueño elige cuáles
 * entran y cuál queda como principal. Nada se une sin apretar «Unir».
 */

const KIND = {
  ps: { label: "Palmstreet", icon: PalmstreetIcon, tone: "" },
  tt: { label: "TikTok", icon: TikTokIcon, tone: "" },
  u: { label: "Cuenta web", icon: FolderOpen, tone: "text-st-info-ink" },
  g: { label: "Invitado de carpeta", icon: User, tone: "text-st-subtle" },
} as const;

const mxn = (value: number) => `$${Math.round(value).toLocaleString("es-MX")}`;
const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "2-digit" }) : null;

export type MergeCandidates = {
  key: string;
  /** `webOnly` = cuenta web que todavía no tiene ficha (id negativo). */
  customers: (CustomerListItem & { webOnly?: boolean })[];
  mainId: number;
  picked: number[];
  clues: Clue[];
};

export default function MergeCompareDrawer({
  group,
  onClose,
  onMerge,
}: {
  group: MergeCandidates | null;
  onClose: () => void;
  /** Une `ids` dentro de `mainId`. */
  onMerge: (mainId: number, ids: number[]) => Promise<boolean>;
}) {
  const [mainId, setMainId] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!group) return;
    setMainId(group.mainId);
    setPicked(new Set(group.picked));
    setBusy(false);
  }, [group?.key]);

  const customers = group?.customers ?? [];
  const main = customers.find((c) => c.id === mainId) ?? customers[0];
  const chosen = customers.filter((c) => picked.has(c.id));
  const others = chosen.filter((c) => c.id !== main?.id).map((c) => c.id);
  // Al unir una cuenta web con una de Palmstreet, quien entra con esa cuenta ve lo de la otra.
  const opensWeb = chosen.length > 1 && chosen.some((c) => c.identities.some((i) => i.kind === "u")) && chosen.some((c) => c.identities.some((i) => i.kind === "ps"));
  const total = {
    accounts: chosen.reduce((n, c) => n + c.identities.length, 0),
    sales: chosen.reduce((n, c) => n + c.stats.salesCount, 0),
    spent: chosen.reduce((n, c) => n + c.stats.totalMxn, 0),
  };

  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const confirm = async () => {
    if (!main || !others.length) return;
    setBusy(true);
    const ok = await onMerge(main.id, others);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <BaseDrawer isOpen={Boolean(group)} onClose={onClose} desktopModal desktopMaxWidth="max-w-2xl" maxHeight="90vh">
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col md:max-h-[calc(85vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-st-border px-5 pb-3 pt-2">
          <div className="flex min-w-0 flex-col">
            <h2 className="text-base font-semibold text-st-ink">¿Son la misma persona?</h2>
            <span className="text-xs text-st-subtle">
              Revisa cada ficha. Las marcadas se juntan en la <b className="font-semibold text-st-text">principal</b>; las demás
              no se tocan.
            </span>
          </div>
          <StudioIconButton size="sm" variant="ghost" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>

        {group?.clues.length ? (
          <div className="shrink-0 border-b border-st-border px-5 py-2.5">
            <ClueList clues={group.clues} />
          </div>
        ) : null}

        <ul className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto bg-st-hover p-4 sm:grid-cols-2">
          {customers.map((c) => {
            const isMain = c.id === main?.id;
            const on = picked.has(c.id);
            return (
              <li
                key={c.id}
                className={`flex flex-col gap-3 rounded-xl border bg-st-surface p-3.5 transition ${
                  isMain ? "border-st-primary ring-1 ring-st-primary" : on ? "border-st-subtle/40" : "border-st-border opacity-55"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    disabled={isMain}
                    onClick={() => toggle(c.id)}
                    aria-label={on ? "No unir esta ficha" : "Unir esta ficha"}
                    className={`mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                      on ? "border-st-primary bg-st-primary text-st-on-primary" : "border-st-subtle/40 bg-st-surface"
                    } ${isMain ? "cursor-default" : ""}`}
                  >
                    {on && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <Avatar name={c.name} url={c.avatarUrl} size={36} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <b className="truncate text-sm font-semibold text-st-ink">{c.name}</b>
                      {c.vip && <Crown className="h-3.5 w-3.5 shrink-0 text-st-warn-ink" aria-label="VIP" />}
                    </span>
                    <span className="text-[11px] text-st-subtle">{c.webOnly ? "Cuenta web, sin ficha" : `Ficha #${c.id}`}</span>
                  </span>
                  {isMain ? (
                    <StudioBadge tone="neutral">Principal</StudioBadge>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMainId(c.id);
                        setPicked((prev) => new Set(prev).add(c.id));
                      }}
                      className="shrink-0 text-[11px] font-medium text-st-subtle underline-offset-2 hover:text-st-ink hover:underline"
                    >
                      Hacer principal
                    </button>
                  )}
                </div>

                <ul className="flex flex-col gap-1">
                  {c.identities.map((identity) => {
                    const kind = KIND[identity.kind];
                    const Icon = kind.icon;
                    return (
                      <li key={identity.key} className="flex min-w-0 items-center gap-1.5 text-xs">
                        <Icon className={`h-3.5 w-3.5 shrink-0 ${kind.tone}`} />
                        <span className="shrink-0 text-st-subtle">{kind.label}</span>
                        <b className="truncate font-medium text-st-ink">
                          {identity.kind === "ps" || identity.kind === "tt" ? `@${identity.label.replace(/^@+/, "")}` : identity.label}
                        </b>
                      </li>
                    );
                  })}
                </ul>

                <Facts customer={c} />

                <dl className="grid grid-cols-3 gap-2 border-t border-st-border-soft pt-2.5 text-xs">
                  <Stat label="Compras" value={c.stats.salesCount ? String(c.stats.salesCount) : "—"} />
                  <Stat label="Gastado" value={c.stats.salesCount ? mxn(c.stats.totalMxn) : "—"} />
                  <Stat label="Por enviar" value={c.stats.toShip ? String(c.stats.toShip) : "—"} />
                  <Stat label="Mensajes" value={c.messages ? c.messages.toLocaleString("es-MX") : "—"} />
                  <Stat label="Última vez" value={shortDate(c.stats.lastSaleAt ?? c.lastSeenAt) ?? "—"} />
                  <Stat
                    label="Dirección"
                    value={
                      c.hasAddress ? (
                        <span className="inline-flex items-center gap-1 text-st-ok-ink">
                          <MapPin className="h-3 w-3" /> Sí
                        </span>
                      ) : (
                        "—"
                      )
                    }
                  />
                </dl>

                <a
                  href={c.webOnly ? `/studio/clientes/${encodeURIComponent(c.identities[0].key)}?name=${encodeURIComponent(c.name)}` : `/studio/clientes/${c.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 self-start text-[11px] font-medium text-st-subtle hover:text-st-ink"
                >
                  Ver ficha completa <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            );
          })}
        </ul>

        <div className="flex shrink-0 flex-col gap-2.5 border-t border-st-border bg-st-surface px-5 py-3 sm:flex-row sm:items-center">
          <span className="min-w-0 flex-1 text-xs text-st-subtle">
            {others.length ? (
              <>
                Queda <b className="font-semibold text-st-ink">una ficha: {main?.name}</b> con {total.accounts} cuenta
                {total.accounts === 1 ? "" : "s"} · {total.sales} compra{total.sales === 1 ? "" : "s"} · {mxn(total.spent)}. Las cuentas se
                pueden separar después desde la ficha.
                {opensWeb ? (
                  <b className="mt-1 block font-medium text-st-warn-ink">
                    Quien entre a oharatcg.com con esa cuenta web verá las compras, los Berries y la dirección de la otra: únelas solo si estás
                    seguro.
                  </b>
                ) : null}
              </>
            ) : (
              "Marca al menos otra ficha para unir."
            )}
          </span>
          <span className="flex shrink-0 gap-2">
            <StudioButton size="sm" variant="secondary" disabled={busy} onClick={onClose}>
              Cancelar
            </StudioButton>
            <StudioButton size="sm" variant="primary" disabled={busy || !others.length} onClick={confirm}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
              Unir {others.length + 1} fichas
            </StudioButton>
          </span>
        </div>
      </div>
    </BaseDrawer>
  );
}

/** Con qué datos la conocemos (para comparar de un vistazo). */
function Facts({ customer: { facts } }: { customer: CustomerListItem }) {
  const rows: [string, string[]][] = [
    ["Nombre", facts.people],
    ["Teléfono", facts.phones.map(phoneLine)],
    ["Dirección", facts.addresses.map(addressLine)],
    ["Correo", facts.emails],
  ];
  const known = rows.filter(([, values]) => values.length);
  if (!known.length) return <p className="text-xs text-st-subtle">Sin nombre, teléfono ni dirección.</p>;
  return (
    <dl className="flex flex-col gap-1 border-t border-st-border-soft pt-2.5 text-xs">
      {known.map(([label, values]) => (
        <div key={label} className="flex min-w-0 gap-2">
          <dt className="w-16 shrink-0 text-st-subtle">{label}</dt>
          <dd className="flex min-w-0 flex-col break-words font-medium text-st-ink">
            {values.slice(0, 3).map((value) => (
              <span key={value}>{value}</span>
            ))}
            {values.length > 3 ? <span className="font-normal text-st-subtle">y {values.length - 3} más</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-[10px] uppercase tracking-wide text-st-subtle">{label}</dt>
      <dd className="truncate font-medium tabular-nums text-st-ink">{value}</dd>
    </div>
  );
}
