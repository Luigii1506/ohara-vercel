"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Link2, Loader2, MapPin, MessageCircle, RefreshCw, RotateCcw, Truck, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioEmpty,
  StudioPage,
  StudioSearchInput,
  StudioSegmented,
  StudioToolbar,
} from "@/components/studio/ui";
import { AddressFields, toDraft, type AddressDraft } from "@/components/shipping/AddressFields";
import { AddressDesk } from "@/components/shipping/guide/AddressDesk";
import { extensionCanMessage, sendPalmstreetMessage, useExtensionVersion } from "@/components/shipping/extensionBridge";
import {
  Avatar,
  Checkbox,
  DestinationView,
  Drawer,
  Section,
  destinationBadge,
  mxn,
  shortDate,
} from "@/components/shipping/board/ShippingBoardClient";
import { customerHref } from "@/lib/customers/links";
import type { AddressFieldErrors } from "@/lib/shipping/address";
import type { AddressBookRow, AddressBookStatus } from "@/lib/shipping/addressBook";

/**
 * Pedidos → Direcciones: la libreta (como Skydropx). Cada comprador con algo por enviar, si su
 * dirección está completa, qué le falta y su link personal. «Copiar link» da SIEMPRE el mismo
 * link vivo (no anula el que ya se mandó); «Link nuevo» sí anula el anterior.
 */

type Filter = "all" | AddressBookStatus;
type Flash = { tone: "success" | "warning" | "danger" | "info"; text: string } | null;
type LinkResult = { url: string; message: string; reused?: boolean };

async function shippingOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<{ ok: boolean; json: T }> {
  const res = await fetch("/api/admin/shipping", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, json };
}

async function linkFor(row: AddressBookRow, fresh = false): Promise<LinkResult> {
  const ps = row.palmstreet;
  if (!ps) throw new Error("Sin cuenta de Palmstreet: escribe su dirección tú.");
  const { ok, json } = await shippingOp<LinkResult & { error?: string }>({ op: "link", username: ps.username, userId: ps.userId, fresh });
  if (!ok || !json.url) throw new Error(json.error || "No se pudo crear el link");
  return json;
}

const copy = (text: string) => navigator.clipboard.writeText(text).then(
  () => true,
  () => false
);

const ago = (iso: string) => {
  const min = Math.round((Date.now() - +new Date(iso)) / 60_000);
  if (min < 60) return `hace ${Math.max(1, min)} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `hace ${h} h` : shortDate(iso);
};

function linkState(row: AddressBookRow): { tone: "neutral" | "success" | "info" | "warning"; text: string } | null {
  const link = row.link;
  if (link?.confirmedAt) return { tone: "success", text: `Confirmó por link · ${shortDate(link.confirmedAt)}` };
  if (row.formAt) return { tone: "success", text: `Llenó el formulario · ${shortDate(row.formAt)}` };
  if (!link) return null;
  if (!link.alive) return { tone: "neutral", text: "Su link venció" };
  if (link.openCount) return { tone: "info", text: `Abrió su link ${link.openCount}× · ${ago(link.lastOpenedAt ?? link.createdAt)}` };
  return { tone: "warning", text: `Link sin abrir · ${ago(link.createdAt)}` };
}

const STAGE_TEXT: Record<AddressBookRow["stage"], string> = {
  todo: "Por preparar",
  prepared: "Preparada",
  opened: "Preparada",
};

function addressLine(row: AddressBookRow) {
  const a = row.destination.address;
  if (!a && !row.palmstreet) return "Compró en la web y no tiene cuenta de Palmstreet ligada";
  if (!a && row.formAt) return "Ya dio teléfono y colonia: falta su dirección de Palmstreet (llega sola cuando la extensión la lea)";
  if (!a) return "Sin dirección: mándale su link o escríbela tú";
  const phone = /^\d{10}$/.test(a.phone ?? "") ? `tel ••${a.phone.slice(-2)}` : "sin teléfono";
  return [a.colonia, a.city, a.state].filter(Boolean).join(", ") + ` · C.P. ${a.postalCode || "—"} · ${phone}`;
}

/** `children`: lo de abajo (formulario abierto, «Llenaron el formulario», ajustes de J&T). */
export default function AddressBookClient({ children }: { children?: React.ReactNode }) {
  const [rows, setRows] = useState<AddressBookRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  // ?q= = abrir filtrado en un comprador (desde su ficha de cliente).
  const [query, setQuery] = useState(useSearchParams()?.get("q") ?? "");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [panel, setPanel] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const ext = useExtensionVersion();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/shipping/board?view=addresses", { cache: "no-store" });
      const json = (await res.json()) as { rows?: AddressBookRow[]; error?: string };
      if (!res.ok || !json.rows) throw new Error(json.error || "No se pudo cargar");
      setRows(json.rows);
    } catch (error) {
      setFlash({ tone: "danger", text: error instanceof Error ? error.message : "No se pudo cargar" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try {
      await fn();
    } catch (error) {
      setFlash({ tone: "danger", text: error instanceof Error ? error.message : "No se pudo completar" });
    } finally {
      setBusy(null);
    }
  };

  const all = useMemo(() => rows ?? [], [rows]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: all.length, complete: 0, missing: 0, none: 0, review: 0 };
    for (const row of all) c[row.status] += 1;
    return c;
  }, [all]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((row) => {
      if (filter !== "all" && row.status !== filter) return false;
      if (!q) return true;
      const a = row.destination.address;
      return [row.name, row.palmstreet?.username, a?.recipientName, a?.city, a?.state, a?.colonia, a?.postalCode, a?.phone]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [all, filter, query]);

  const chosen = visible.filter((row) => selected.has(row.customerId));
  const allChosen = visible.length > 0 && chosen.length === visible.length;
  const current = panel != null ? all.find((row) => row.customerId === panel) ?? null : null;

  const copyLink = (row: AddressBookRow) =>
    run(`copy:${row.customerId}`, async () => {
      const link = await linkFor(row);
      const ok = await copy(link.url);
      setFlash({
        tone: ok ? "success" : "warning",
        text: !ok
          ? `No pude copiar. Su link: ${link.url}`
          : link.reused
            ? `Link de @${row.palmstreet?.username} copiado (el mismo que ya tenía).`
            : row.link?.alive
              ? `Link de @${row.palmstreet?.username} copiado. Es nuevo: el que le mandaste antes (de antes de este cambio) ya no sirve, mándale este.`
              : `Link de @${row.palmstreet?.username} copiado.`,
      });
      await load();
    });

  const openChat = (row: AddressBookRow) =>
    run(`chat:${row.customerId}`, async () => {
      const ps = row.palmstreet;
      if (!ps) return;
      const link = await linkFor(row);
      const sent = ps.userId && extensionCanMessage(ext) ? await sendPalmstreetMessage({ userId: ps.userId, username: ps.username, text: link.message }) : false;
      if (sent) setFlash({ tone: "success", text: "Se abrió su chat de Palmstreet con el mensaje escrito: revísalo y presiona Enter." });
      else {
        await copy(link.message);
        setFlash({ tone: "success", text: "Mensaje con su link copiado: pégalo en su chat de Palmstreet." });
      }
      await load();
    });

  const merge = (row: AddressBookRow) =>
    run(`merge:${row.customerId}`, async () => {
      const target = row.sameAs;
      if (!target) return;
      if (!window.confirm(`¿${row.name} (web) es la misma persona que @${target.username} de Palmstreet? Se unen sus compras, dirección y link.`)) return;
      const res = await fetch(`/api/admin/customers/${row.customerId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "merge", into: String(target.customerId) }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "No se pudieron unir");
      setPanel(null);
      setFlash({ tone: "success", text: `Unidos: ${row.name} ahora es @${target.username}.` });
      await load();
    });

  const copyMany = () =>
    run("many", async () => {
      const buyers = chosen.filter((row) => row.palmstreet).map((row) => ({ username: row.palmstreet!.username, userId: row.palmstreet!.userId }));
      if (!buyers.length) throw new Error("Ninguno de los elegidos tiene cuenta de Palmstreet.");
      const { ok, json } = await shippingOp<{ links?: { username: string; url: string }[]; error?: string }>({ op: "links", buyers });
      if (!ok || !json.links) throw new Error(json.error || "No se pudieron crear los links");
      const text = json.links.map((l) => `@${l.username} ${l.url}`).join("\n");
      const copied = await copy(text);
      setFlash({
        tone: copied ? "success" : "warning",
        text: copied ? `${json.links.length} links copiados (uno por renglón: @usuario link).` : "No pude copiar al portapapeles.",
      });
      setSelected(new Set());
      await load();
    });

  const FILTERS: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "Todos", count: counts.all },
    { value: "missing", label: "Faltan datos", count: counts.missing },
    { value: "none", label: "Sin dirección", count: counts.none },
    { value: "review", label: "Por revisar", count: counts.review },
    { value: "complete", label: "Completas", count: counts.complete },
  ];

  return (
    <StudioPage size="default">
      <StudioToolbar
        left={
          <>
            <StudioSegmented value={filter} onChange={setFilter} options={FILTERS} />
            <StudioSearchInput controlSize="sm" value={query} onChange={setQuery} placeholder="Usuario, ciudad, C.P., teléfono…" containerClassName="w-full sm:w-64" />
          </>
        }
        right={
          <StudioButton size="sm" variant="ghost" onClick={() => load()} aria-label="Recargar">
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </StudioButton>
        }
      />

      {flash ? (
        <StudioBanner tone={flash.tone} onDismiss={() => setFlash(null)}>
          {flash.text}
        </StudioBanner>
      ) : null}

      <StudioCard>
        <div className="flex flex-wrap items-center gap-3 border-b border-st-border-soft px-4 py-2.5">
          {visible.length ? (
            <Checkbox label="Elegir todos" checked={allChosen} onChange={(on) => setSelected(on ? new Set(visible.map((r) => r.customerId)) : new Set())} />
          ) : null}
          <span className="min-w-0 flex-1 text-xs text-st-subtle">
            {chosen.length ? <b className="text-st-ink">{chosen.length} elegidos · </b> : null}
            Quien tiene algo por enviar. «Copiar link» da siempre el mismo link de esa persona: no anula el que ya le mandaste.
          </span>
          {chosen.length ? (
            <StudioButton size="sm" variant="primary" onClick={copyMany} disabled={busy === "many"}>
              {busy === "many" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />}
              Copiar {chosen.length} link{chosen.length === 1 ? "" : "s"}
            </StudioButton>
          ) : null}
        </div>

        {loading && !rows ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-st-subtle">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </div>
        ) : !visible.length ? (
          <StudioEmpty
            icon={MapPin}
            title={query ? "Nada con esa búsqueda" : filter === "all" ? "Nadie por enviar" : "Nadie aquí"}
            description={query ? undefined : filter === "complete" ? undefined : "Cambia el filtro para ver a los demás."}
          />
        ) : (
          <ul className="divide-y divide-st-border-soft">
            {visible.map((row) => (
              <AddressRow
                key={row.customerId}
                row={row}
                checked={selected.has(row.customerId)}
                onCheck={(on) =>
                  setSelected((prev) => {
                    const next = new Set(prev);
                    if (on) next.add(row.customerId);
                    else next.delete(row.customerId);
                    return next;
                  })
                }
                onOpen={() => setPanel(row.customerId)}
                active={panel === row.customerId}
                busy={busy}
                canChat={Boolean(row.palmstreet?.userId && extensionCanMessage(ext))}
                onCopy={() => copyLink(row)}
                onChat={() => openChat(row)}
                onMerge={() => merge(row)}
              />
            ))}
          </ul>
        )}
      </StudioCard>

      {current ? (
        <AddressPanel
          key={current.customerId}
          row={current}
          busy={busy}
          canChat={Boolean(current.palmstreet?.userId && extensionCanMessage(ext))}
          run={run}
          reload={load}
          onCopy={() => copyLink(current)}
          onChat={() => openChat(current)}
          onFlash={setFlash}
          onClose={() => setPanel(null)}
        />
      ) : null}

      {children}
    </StudioPage>
  );
}

function AddressRow({
  row,
  checked,
  onCheck,
  onOpen,
  active,
  busy,
  canChat,
  onCopy,
  onChat,
  onMerge,
}: {
  row: AddressBookRow;
  checked: boolean;
  onCheck: (on: boolean) => void;
  onOpen: () => void;
  active: boolean;
  busy: string | null;
  canChat: boolean;
  onCopy: () => void;
  onChat: () => void;
  onMerge: () => void;
}) {
  const badge = destinationBadge(row.destination);
  const link = linkState(row);
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };
  return (
    <li onClick={onOpen} className={cn("flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-st-hover", active && "bg-st-hover")}>
      <Checkbox label={`Elegir a ${row.name}`} checked={checked} onChange={onCheck} />
      <Avatar name={row.name} url={row.avatarUrl} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-semibold text-st-ink">{row.name}</span>
          {row.palmstreet && row.palmstreet.username !== row.name ? <span className="truncate text-xs text-st-subtle">@{row.palmstreet.username}</span> : null}
          <StudioBadge tone={badge.tone} dot title={badge.title}>
            {badge.text}
          </StudioBadge>
          {link ? <StudioBadge tone={link.tone}>{link.text}</StudioBadge> : null}
        </div>
        <span className="truncate text-xs text-st-subtle">{addressLine(row)}</span>
        <span className="text-[11px] text-st-subtle tabular-nums">
          {row.toShip} venta{row.toShip === 1 ? "" : "s"} · {mxn(row.totalMxn)} · {STAGE_TEXT[row.stage]}
        </span>
      </div>
      {!row.palmstreet && row.sameAs ? (
        <StudioButton size="sm" onClick={stop(onMerge)} disabled={busy === `merge:${row.customerId}`} title="Une esta cuenta web con su cuenta de Palmstreet">
          {busy === `merge:${row.customerId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Users className="h-3.5 w-3.5" />}
          ¿Es @{row.sameAs.username}? Unir
        </StudioButton>
      ) : null}
      {row.palmstreet ? (
        <div className="flex shrink-0 items-center gap-1">
          {canChat ? (
            <StudioButton size="icon-sm" variant="ghost" onClick={stop(onChat)} disabled={busy === `chat:${row.customerId}`} aria-label="Abrir su chat con el mensaje" title="Abrir su chat de Palmstreet con el mensaje escrito">
              {busy === `chat:${row.customerId}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
            </StudioButton>
          ) : null}
          <StudioButton size="sm" onClick={stop(onCopy)} disabled={busy === `copy:${row.customerId}`} title="Copia su link personal (el mismo si ya tenía uno)">
            {busy === `copy:${row.customerId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Copiar link</span>
          </StudioButton>
        </div>
      ) : null}
    </li>
  );
}

function AddressPanel({
  row,
  busy,
  canChat,
  run,
  reload,
  onCopy,
  onChat,
  onFlash,
  onClose,
}: {
  row: AddressBookRow;
  busy: string | null;
  canChat: boolean;
  run: (name: string, fn: () => Promise<void>) => Promise<void>;
  reload: () => Promise<void>;
  onCopy: () => void;
  onChat: () => void;
  onFlash: (f: Flash) => void;
  onClose: () => void;
}) {
  const ps = row.palmstreet;
  const { destination } = row;
  // La misma pieza que el panel de la guía; escrita a mano para un envío (`manual`) = como antes.
  const desk = Boolean(ps) && destination.source !== "manual";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AddressDraft>(() => toDraft(destination.address));
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const link = linkState(row);

  const save = () =>
    run("address", async () => {
      if (!ps) return;
      const { ok, json } = await shippingOp<{ error?: string; errors?: AddressFieldErrors }>({ op: "save_address", username: ps.username, userId: ps.userId, address: draft });
      if (!ok) {
        setErrors(json.errors ?? {});
        onFlash({ tone: "warning", text: json.error ?? "Revisa los campos marcados." });
        return;
      }
      setErrors({});
      setEditing(false);
      await reload();
      onFlash({ tone: "success", text: "Dirección guardada para sus envíos." });
    });

  const accept = () =>
    run("review", async () => {
      if (!ps) return;
      const { ok } = await shippingOp({ op: "review_ok", buyerKey: ps.buyerKey });
      if (!ok) throw new Error("No se pudo aceptar");
      await reload();
      onFlash({ tone: "success", text: "Dirección aceptada: ya puede ir en la guía." });
    });

  const copyMessage = () =>
    run("message", async () => {
      const result = await linkFor(row);
      const ok = await copy(result.message);
      onFlash({ tone: ok ? "success" : "warning", text: ok ? "Mensaje con su link copiado." : "No pude copiar al portapapeles." });
      await reload();
    });

  const freshLink = () =>
    run("fresh", async () => {
      if (!window.confirm("¿Link nuevo? El que ya le mandaste deja de servir.")) return;
      const result = await linkFor(row, true);
      const ok = await copy(result.url);
      onFlash({ tone: "success", text: ok ? "Link nuevo copiado: el anterior ya no sirve." : `Link nuevo: ${result.url}` });
      await reload();
    });

  return (
    <Drawer
      title={row.name}
      subtitle={`${ps ? `@${ps.username} · ` : ""}${row.toShip} venta${row.toShip === 1 ? "" : "s"} por enviar · ${STAGE_TEXT[row.stage]}`}
      onClose={onClose}
    >
      <Section
        title="Dirección"
        action={
          <div className="flex items-center gap-2">
            <Link href={customerHref(row.customerId)} className="text-xs font-medium text-st-subtle hover:text-st-ink">
              Ver ficha
            </Link>
            {ps && !desk && !editing ? (
              <StudioButton size="xs" variant="ghost" onClick={() => setEditing(true)}>
                <MapPin className="h-3.5 w-3.5" />
                {destination.address ? "Corregir" : "Escribir"}
              </StudioButton>
            ) : null}
          </div>
        }
      >
        {editing ? (
          <div className="flex flex-col gap-3">
            <AddressFields value={draft} onChange={setDraft} errors={errors} compact />
            <div className="flex gap-2">
              <StudioButton size="sm" variant="primary" disabled={busy === "address"} onClick={save}>
                {busy === "address" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Guardar dirección
              </StudioButton>
              <StudioButton size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancelar
              </StudioButton>
            </div>
          </div>
        ) : (
          <>
            {desk ? (
              <AddressDesk customerId={row.customerId} onChanged={() => void reload()} onAsk={canChat ? onChat : copyMessage} asking={busy === `chat:${row.customerId}` || busy === "message"} />
            ) : (
              <DestinationView destination={destination} />
            )}
            {!desk && destination.review && ps ? (
              <StudioBanner
                tone="warning"
                action={
                  <StudioButton size="xs" onClick={accept} disabled={busy === "review"}>
                    Está bien, usarla
                  </StudioButton>
                }
              >
                La cambió por su link. Revísala antes de la guía.
              </StudioBanner>
            ) : null}
          </>
        )}
      </Section>

      {ps ? (
        <Section title="Su link para completar datos">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {link ? <StudioBadge tone={link.tone}>{link.text}</StudioBadge> : <StudioBadge>Todavía no tiene link</StudioBadge>}
              {row.link?.alive && !row.link.confirmedAt ? <StudioBadge>Vence {shortDate(row.link.expiresAt)}</StudioBadge> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <StudioButton size="sm" variant="secondary" onClick={onCopy} disabled={busy === `copy:${row.customerId}`}>
                {busy === `copy:${row.customerId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                Copiar link
              </StudioButton>
              <StudioButton size="sm" onClick={copyMessage} disabled={busy === "message"}>
                <Copy className="h-3.5 w-3.5" />
                Copiar mensaje
              </StudioButton>
              {canChat ? (
                <StudioButton size="sm" onClick={onChat} disabled={busy === `chat:${row.customerId}`}>
                  <MessageCircle className="h-3.5 w-3.5" />
                  Abrir su chat
                </StudioButton>
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-st-subtle">
                Ve sus datos tapados, los confirma y agrega lo que falta. Copiarlo otra vez da el mismo link (vuelve a contar 7 días).
              </span>
              {row.link?.alive ? (
                <StudioButton size="xs" variant="ghost" onClick={freshLink} disabled={busy === "fresh"} title="Anula el link anterior">
                  <RotateCcw className="h-3.5 w-3.5" />
                  Link nuevo
                </StudioButton>
              ) : null}
            </div>
          </div>
        </Section>
      ) : (
        <div className="px-4 pt-4">
          <StudioBanner tone="info">
            {row.sameAs
              ? `Compró en la web. Si es @${row.sameAs.username} de Palmstreet, únelos («¿Es @${row.sameAs.username}? Unir» en la lista o «Ver ficha»): así usa su dirección y su link.`
              : "Compró en la web y no tiene cuenta de Palmstreet ligada: únela en «Ver ficha» o escribe su dirección al preparar el envío en Envíos J&T."}
          </StudioBanner>
        </div>
      )}

      <Section title="Envío">
        <Link href="/studio/pedidos/guias" className="inline-flex items-center gap-1.5 text-sm font-medium text-st-text hover:text-st-ink">
          <Truck className="h-4 w-4" />
          {STAGE_TEXT[row.stage]} en Envíos J&T →
        </Link>
      </Section>
    </Drawer>
  );
}
