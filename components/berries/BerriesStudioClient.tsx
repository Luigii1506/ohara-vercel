"use client";

import { SHOP_TZ } from "@/lib/time/shopZone";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Coins, Gift, Link2, Package, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { berriesToMxn, formatBerries } from "@/lib/berries/rules";
import type { BerryWeek, OwnerRedemption, RewardRow } from "@/lib/berries/rewards";
import type { OwnerLinkedAccount, OwnerLinkRequest } from "@/lib/profile/link";
import type { OwnerBerryMove, OwnerRewardStatus } from "@/lib/berries";
import { customerHref } from "@/lib/customers/links";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardBody,
  StudioCardHeader,
  StudioChips,
  StudioEmpty,
  StudioField,
  StudioIconButton,
  StudioInput,
  StudioPage,
  StudioSearchInput,
  StudioStatStrip,
  StudioTable,
  StudioToolbar,
  STUDIO_TD,
  STUDIO_TH,
  STUDIO_TR,
  type StudioTone,
} from "@/components/studio/ui";

/**
 * Studio → Berries (dueño 2026-12-21): Canjes (lo que pidieron en /canje; empacar va en Pedidos → Empaque, aquí solo se
 * ve y se cancela), Premios (la tienda de /canje), Saldos (quién tiene cuántos + regalar o quitar a mano) y Vincular
 * (pedidos de /perfil para unir su cuenta web con la de Palmstreet: el dueño los acepta sin esperar el «!cuenta»).
 */

type View = "redemptions" | "rewards" | "balances" | "links";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { cache: "no-store", ...init });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error || "Algo falló");
  return json as T;
}
const send = <T,>(body: Record<string, unknown>) =>
  api<T>("/api/admin/berries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const BERRY_KIND_ES: Record<string, string> = {
  purchase: "Compra",
  purchase_void: "Compra cancelada",
  link: "Vincular",
  address: "Dirección",
  daily: "Diario",
  daily_streak: "Racha de días",
  live: "Live",
  live_streak: "Racha de lives",
  game: "Juego",
  adjust: "Ajuste tuyo",
  redeem: "Canje",
  refund: "Canje cancelado",
  expire: "Vencidos",
};
const mxn = (n: number) => `$${Math.round(n).toLocaleString("es-MX")}`;
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: SHOP_TZ })
    .format(new Date(iso))
    .replace(".", "");

export default function BerriesStudioClient({ view }: { view: View }) {
  return (
    <StudioPage>
      {view === "rewards" ? <RewardsView /> : view === "balances" ? <BalancesView /> : view === "links" ? <LinksView /> : <RedemptionsView />}
    </StudioPage>
  );
}

function Avatar({ url, name }: { url: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  return url && !broken ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="h-7 w-7 shrink-0 rounded-full bg-st-muted object-cover" />
  ) : (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-st-muted text-xs font-semibold text-st-subtle">
      {name.charAt(0).toUpperCase() || "?"}
    </span>
  );
}

function Thumb({ url, className }: { url: string | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-st-sm bg-st-muted", className ?? "h-10 w-10")}>
      {url && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" onError={() => setBroken(true)} className="h-full w-full object-contain p-1" />
      ) : (
        <Gift className="h-4 w-4 text-st-faint" />
      )}
    </span>
  );
}

// ─── Vincular ─────────────────────────────────────────────────────────────

type LinkFilter = "pending" | "linked" | "closed";
const LINK_UI: Record<OwnerLinkRequest["status"], { label: string; tone: StudioTone }> = {
  PENDING: { label: "Pendiente", tone: "warning" },
  LINKED: { label: "Vinculada", tone: "success" },
  TAKEN: { label: "Se la ganó otra", tone: "neutral" },
  CANCELLED: { label: "Cancelada", tone: "neutral" },
};
const linkStage = (r: OwnerLinkRequest): LinkFilter => (r.status === "PENDING" ? "pending" : r.status === "LINKED" ? "linked" : "closed");

function LinksView() {
  const [rows, setRows] = useState<OwnerLinkRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<LinkFilter>("pending");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [historyOf, setHistoryOf] = useState<number | null>(null);
  // «Vinculadas» = TODAS las personas con cuenta de Ohara y de Palmstreet (por /perfil o unidas a mano en Clientes).
  const [accounts, setAccounts] = useState<OwnerLinkedAccount[] | null>(null);

  const load = useCallback(async () => {
    try {
      const [links, linked] = await Promise.all([
        api<{ requests: OwnerLinkRequest[] }>("/api/admin/berries?view=links"),
        api<{ accounts: OwnerLinkedAccount[] }>("/api/admin/berries?view=linked"),
      ]);
      setRows(links.requests);
      setAccounts(linked.accounts);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (row: OwnerLinkRequest, op: "link_approve" | "link_reject") => {
    setBusy(row.id);
    setNotice(null);
    try {
      await send({ op, id: row.id });
      setNotice(op === "link_approve" ? `Listo: @${row.palmstreet.username} quedó vinculada con ${row.web.name ?? "su cuenta web"}.` : null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo falló");
    } finally {
      setBusy(null);
    }
  };

  const q = query.trim().replace(/^@+/, "").toLowerCase();
  const hit = (...texts: (string | null | undefined)[]) => !q || texts.some((t) => (t ?? "").toLowerCase().includes(q));
  const count = (f: LinkFilter) => (f === "linked" ? accounts?.length ?? 0 : (rows ?? []).filter((r) => linkStage(r) === f).length);
  const shown = (rows ?? []).filter((r) => linkStage(r) === filter && hit(r.web.name, r.web.email, r.palmstreet.username));
  const shownAccounts = (accounts ?? []).filter((a) =>
    hit(a.name, ...a.web.flatMap((w) => [w.name, w.email]), ...a.palmstreet.map((p) => p.username)),
  );

  return (
    <>
      <StudioToolbar
        left={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-64">
              <StudioSearchInput value={query} onChange={setQuery} placeholder="Buscar nombre, correo o @usuario" />
            </div>
            <StudioChips
              label="Filtrar vincular"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "pending", label: "Pendientes", count: count("pending") },
                { value: "linked", label: "Vinculadas", count: count("linked") },
                { value: "closed", label: "Canceladas", count: count("closed") },
              ]}
            />
          </div>
        }
        right={
          <StudioIconButton aria-label="Refrescar" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
          </StudioIconButton>
        }
      />
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {notice ? (
        <StudioBanner tone="success" onDismiss={() => setNotice(null)}>
          {notice}
        </StudioBanner>
      ) : null}
      {filter === "pending" && rows?.length ? (
        <p className="text-[13px] text-st-subtle">
          «Aceptar» los vincula al momento (como si hubiera escrito su «!cuenta» en el live) y le da sus Berries de bono. Si otras
          cuentas pedían la misma de Palmstreet, se les quita el código. Acepta solo si sabes que es esa persona.
        </p>
      ) : null}
      {filter === "linked" ? (
        <LinkedAccountsTable accounts={accounts ? shownAccounts : null} searching={Boolean(q)} onHistory={setHistoryOf} />
      ) : rows && !shown.length ? (
        <StudioCard>
          <StudioEmpty
            icon={Link2}
            title={filter === "pending" ? "Nadie está esperando" : "Nada en este filtro"}
            description={filter === "pending" ? "Cuando alguien pida su código en /perfil, sale aquí para que lo aceptes sin esperar al live." : undefined}
          />
        </StudioCard>
      ) : rows ? (
        <StudioTable minWidth={860}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>Cuenta de Ohara</th>
              <th className={STUDIO_TH} />
              <th className={STUDIO_TH}>Palmstreet</th>
              <th className={STUDIO_TH}>Pidió</th>
              <th className={STUDIO_TH}>Estado</th>
              <th className={STUDIO_TH} />
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id} className={STUDIO_TR}>
                <td className={STUDIO_TD}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar url={row.web.image} name={row.web.name ?? "?"} />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-medium text-st-ink">{row.web.name ?? "Sin nombre"}</span>
                      {row.web.email ? <span className="truncate text-xs text-st-subtle">{row.web.email}</span> : null}
                    </div>
                  </div>
                </td>
                <td className={cn(STUDIO_TD, "w-8 text-st-faint")}>
                  <ArrowRight className="h-4 w-4" />
                </td>
                <td className={STUDIO_TD}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar url={row.palmstreet.avatarUrl} name={row.palmstreet.username} />
                    <div className="flex min-w-0 flex-col">
                      {row.customerId ? (
                        <Link href={customerHref(row.customerId)} className="truncate font-medium text-st-ink hover:underline">
                          @{row.palmstreet.username}
                        </Link>
                      ) : (
                        <span className="truncate font-medium text-st-ink">@{row.palmstreet.username}</span>
                      )}
                      {row.rivals ? (
                        <span className="text-xs font-medium text-st-warn-ink">
                          {row.rivals === 1 ? "Otra cuenta también la pide" : `Otras ${row.rivals} cuentas también la piden`}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </td>
                <td className={cn(STUDIO_TD, "whitespace-nowrap text-st-subtle")}>{shortDate(row.createdAt)}</td>
                <td className={STUDIO_TD}>
                  <div className="flex flex-col items-start gap-0.5">
                    <StudioBadge tone={LINK_UI[row.status].tone} dot>
                      {LINK_UI[row.status].label}
                    </StudioBadge>
                    {row.expired ? <span className="text-[11px] text-st-subtle">Su código ya venció</span> : null}
                    {row.linkedAt ? <span className="text-[11px] text-st-subtle">{shortDate(row.linkedAt)}</span> : null}
                  </div>
                </td>
                <td className={cn(STUDIO_TD, "text-right")}>
                  {row.status === "PENDING" ? (
                    <div className="flex justify-end gap-1.5">
                      <StudioButton size="sm" variant="ghost" disabled={busy !== null} onClick={() => void act(row, "link_reject")}>
                        Rechazar
                      </StudioButton>
                      <StudioButton size="sm" variant="secondary" disabled={busy !== null} onClick={() => void act(row, "link_approve")}>
                        {busy === row.id ? "Vinculando…" : "Aceptar"}
                      </StudioButton>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      ) : (
        <StudioCard>
          <div className="h-40 animate-pulse bg-st-muted/50" />
        </StudioCard>
      )}
      {historyOf ? <BerryHistoryDrawer customerId={historyOf} onClose={() => setHistoryOf(null)} /> : null}
    </>
  );
}

function LinkedAccountsTable({
  accounts,
  searching,
  onHistory,
}: {
  accounts: OwnerLinkedAccount[] | null;
  searching: boolean;
  onHistory: (customerId: number) => void;
}) {
  if (!accounts) {
    return (
      <StudioCard>
        <div className="h-40 animate-pulse bg-st-muted/50" />
      </StudioCard>
    );
  }
  if (!accounts.length) {
    return (
      <StudioCard>
        <StudioEmpty icon={Link2} title={searching ? "Nadie con esa búsqueda" : "Nadie vinculado todavía"} />
      </StudioCard>
    );
  }
  return (
    <StudioTable minWidth={1120}>
      <thead>
        <tr>
          <th className={STUDIO_TH}>Persona</th>
          <th className={STUDIO_TH}>Cuentas de Ohara</th>
          <th className={STUDIO_TH}>Cuentas de Palmstreet</th>
          <th className={STUDIO_TH}>Cómo se vinculó</th>
          <th className={STUDIO_TH}>Recompensas</th>
          <th className={cn(STUDIO_TH, "text-right")}>Berries</th>
        </tr>
      </thead>
      <tbody>
        {accounts.map((a) => {
          const total = a.web.length + a.palmstreet.length;
          return (
            <tr key={a.customerId} className={cn(STUDIO_TR, "align-top")}>
              <td className={STUDIO_TD}>
                <div className="flex flex-col items-start gap-1">
                  <Link href={customerHref(a.customerId)} className="font-medium text-st-ink hover:underline">
                    {a.name}
                  </Link>
                  {total > 2 ? <StudioBadge tone="info">{total} cuentas unidas</StudioBadge> : null}
                  {a.guests ? (
                    <span className="text-[11px] text-st-subtle">
                      + {a.guests === 1 ? "1 navegador" : `${a.guests} navegadores`} de carpeta
                    </span>
                  ) : null}
                </div>
              </td>
              <td className={STUDIO_TD}>
                <ul className="flex flex-col gap-2">
                  {a.web.map((w) => (
                    <li key={w.userId} className="flex min-w-0 items-center gap-2.5">
                      <Avatar url={w.image} name={w.name ?? "?"} />
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-st-ink">{w.name ?? "Sin nombre"}</span>
                        {w.email ? <span className="truncate text-xs text-st-subtle">{w.email}</span> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </td>
              <td className={STUDIO_TD}>
                <ul className="flex flex-col gap-2">
                  {a.palmstreet.map((p) => (
                    <li key={p.viewerKey} className="flex min-w-0 items-center gap-2.5">
                      <Avatar url={p.avatarUrl} name={p.username} />
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-medium text-st-ink">@{p.username}</span>
                        {p.byName ? <span className="text-[11px] text-st-subtle">Solo por nombre (compras viejas)</span> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </td>
              <td className={cn(STUDIO_TD, "whitespace-nowrap text-st-subtle")}>
                {a.via.kind === "perfil" ? (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-st-text">Pidió en /perfil</span>
                    {a.via.at ? <span className="text-[11px]">{shortDate(a.via.at)}</span> : null}
                  </div>
                ) : (
                  <span>Unida a mano (Clientes)</span>
                )}
              </td>
              <td className={STUDIO_TD}>
                {a.rewards ? (
                  <RewardRows r={a.rewards} />
                ) : (
                  <StudioBadge tone={a.bonusClaimed ? "success" : "warning"} dot>
                    {a.bonusClaimed ? "Vincular reclamado" : "Vincular por reclamar"}
                  </StudioBadge>
                )}
              </td>
              <td className={cn(STUDIO_TD, "text-right")}>
                <div className="flex flex-col items-end gap-1">
                  <span className="font-st-mono tabular-nums text-st-ink">{formatBerries(a.rewards?.balance ?? 0)}</span>
                  {a.rewards?.pending ? <span className="text-[11px] text-st-subtle">+{formatBerries(a.rewards.pending)} en camino</span> : null}
                  <StudioButton size="sm" variant="ghost" onClick={() => onHistory(a.customerId)}>
                    Historial
                  </StudioButton>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </StudioTable>
  );
}

// ─── Recompensas y estado de cuenta de una persona ─────────────────────────

const MISSING_ES: Record<string, string> = {
  recipientName: "quién recibe",
  street: "número de casa",
  phone: "teléfono",
  colonia: "colonia",
  email: "correo",
};
const dayLabel = (day: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).replace(".", "");

/** Vincular · Dirección · Diario · Lives de una persona, en renglones cortos. */
function RewardRows({ r, linked = true }: { r: OwnerRewardStatus; linked?: boolean }) {
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-st-subtle">{label}</span>
      <span className="text-right text-xs">{value}</span>
    </div>
  );
  return (
    <div className="flex min-w-[220px] flex-col gap-1.5">
      {linked
        ? row(
            "Vincular",
            <StudioBadge tone={r.link === "claimed" ? "success" : "warning"} dot>
              {r.link === "claimed" ? "Reclamado" : "Por reclamar"}
            </StudioBadge>,
          )
        : null}
      {row(
        "Dirección",
        r.address.state === "claimed" ? (
          <StudioBadge tone="success" dot>
            Reclamada
          </StudioBadge>
        ) : r.address.state === "ready" ? (
          <StudioBadge tone="warning" dot>
            Completa · por reclamar
          </StudioBadge>
        ) : r.address.state === "missing" ? (
          <span className="font-medium text-st-live-ink">Falta {r.address.missing.map((m) => MISSING_ES[m] ?? m).join(", ")}</span>
        ) : (
          <span className="text-st-subtle">Sin dirección</span>
        ),
      )}
      {row(
        "Diario",
        r.daily.claimedToday ? (
          <span className="font-medium text-st-ok-ink">Hoy ✓ · racha {r.daily.streak}</span>
        ) : r.daily.last ? (
          <span className="text-st-text">
            Último {dayLabel(r.daily.last)}
            {r.daily.streak ? ` · racha ${r.daily.streak}` : ""}
          </span>
        ) : (
          <span className="text-st-subtle">Nunca</span>
        ),
      )}
      {row(
        "Lives",
        <span className="text-st-text">
          {r.lives.attended ? `${r.lives.attended} · racha ${r.lives.streak}` : "Ninguno"}
          {r.lives.claimable ? <span className="ml-1 font-medium text-st-warn-ink">· +{r.lives.claimable} por reclamar</span> : null}
        </span>,
      )}
    </div>
  );
}

type BerryHistory = {
  customer: { id: number; name: string; avatarUrl: string | null };
  status: OwnerRewardStatus;
  earned: number;
  redeemed: number;
  byKind: { kind: string; label: string; amount: number; count: number }[];
  moves: OwnerBerryMove[];
};

function BerryHistoryDrawer({ customerId, onClose }: { customerId: number; onClose: () => void }) {
  const [data, setData] = useState<BerryHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    api<BerryHistory>(`/api/admin/berries?view=history&customerId=${customerId}`)
      .then((res) => alive && setData(res))
      .catch((e) => alive && setError(e instanceof Error ? e.message : "No se pudo cargar"));
    return () => {
      alive = false;
    };
  }, [customerId]);

  return (
    <BaseDrawer isOpen onClose={onClose} desktopModal desktopMaxWidth="max-w-2xl" maxHeight="90vh">
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col md:max-h-[calc(85vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {data ? <Avatar url={data.customer.avatarUrl} name={data.customer.name} /> : null}
            <div className="flex min-w-0 flex-col">
              <h2 className="truncate text-base font-semibold text-st-ink">{data?.customer.name ?? "Berries"}</h2>
              <span className="text-xs text-st-subtle">Estado de cuenta de Berries</span>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Link href={customerHref(customerId)} className="inline-flex h-8 items-center rounded-st px-2.5 text-sm font-medium text-st-subtle hover:bg-st-hover hover:text-st-ink">
              Ver ficha
            </Link>
            <StudioIconButton size="icon-sm" variant="ghost" onClick={onClose} aria-label="Cerrar">
              <X className="h-4 w-4" />
            </StudioIconButton>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pb-6">
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
          {!data && !error ? <div className="h-40 animate-pulse rounded-st-lg bg-st-muted/50" /> : null}
          {data ? (
            <>
              <StudioStatStrip
                items={[
                  { label: "Disponibles", value: formatBerries(data.status.balance), tone: "gold" },
                  { label: "En camino", value: formatBerries(data.status.pending), sub: "compras recientes" },
                  { label: "Ganados", value: formatBerries(data.earned) },
                  { label: "Canjeados", value: formatBerries(data.redeemed) },
                ]}
              />
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-st-ink">Recompensas</h3>
                <div className="rounded-st-lg border border-st-border bg-st-surface p-3">
                  <RewardRows r={data.status} />
                </div>
              </section>
              {data.byKind.length ? (
                <section className="flex flex-col gap-2">
                  <h3 className="text-sm font-semibold text-st-ink">De dónde salen</h3>
                  <ul className="divide-y divide-st-border rounded-st-lg border border-st-border bg-st-surface">
                    {data.byKind.map((k) => (
                      <li key={k.kind} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <span className="text-st-text">
                          {k.label} <span className="text-xs text-st-subtle">· {k.count}</span>
                        </span>
                        <span className={cn("font-st-mono tabular-nums", k.amount < 0 ? "text-st-live-ink" : "text-st-ink")}>
                          {k.amount > 0 ? "+" : ""}
                          {formatBerries(k.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-st-ink">Movimientos</h3>
                {data.moves.length ? (
                  <StudioTable minWidth={480}>
                    <thead>
                      <tr>
                        <th className={STUDIO_TH}>Cuándo</th>
                        <th className={STUDIO_TH}>Por qué</th>
                        <th className={cn(STUDIO_TH, "text-right")}>Berries</th>
                        <th className={cn(STUDIO_TH, "text-right")}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.moves.map((m) => (
                        <tr key={m.id} className={STUDIO_TR}>
                          <td className={cn(STUDIO_TD, "whitespace-nowrap text-st-subtle")}>{shortDate(m.at)}</td>
                          <td className={STUDIO_TD}>
                            <div className="flex flex-col">
                              <span className="text-st-text">{m.label}</span>
                              <span className="text-[11px] text-st-subtle">
                                {BERRY_KIND_ES[m.kind] ?? m.kind}
                                {m.pending ? ` · en camino hasta ${shortDate(m.availableAt)}` : ""}
                              </span>
                            </div>
                          </td>
                          <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums", m.amount < 0 ? "text-st-live-ink" : "text-st-ok-ink")}>
                            {m.amount > 0 ? "+" : ""}
                            {formatBerries(m.amount)}
                          </td>
                          <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums text-st-subtle")}>{formatBerries(m.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </StudioTable>
                ) : (
                  <p className="text-sm text-st-subtle">Todavía no tiene movimientos.</p>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </BaseDrawer>
  );
}

// ─── Canjes ───────────────────────────────────────────────────────────────

type StageFilter = "open" | "packed" | "shipped" | "cancelled" | "all";
const STAGE_UI: Record<OwnerRedemption["stage"], { label: string; tone: StudioTone }> = {
  packing: { label: "Por empacar", tone: "warning" },
  packed: { label: "Empacado", tone: "info" },
  shipped: { label: "Enviado", tone: "success" },
  cancelled: { label: "Cancelado", tone: "neutral" },
};

function RedemptionsView() {
  const [rows, setRows] = useState<OwnerRedemption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<StageFilter>("open");
  const [cancelling, setCancelling] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api<{ redemptions: OwnerRedemption[] }>("/api/admin/berries?view=redemptions")).redemptions);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const count = (f: StageFilter) =>
    (rows ?? []).filter((r) =>
      f === "all" ? true : f === "open" ? r.stage === "packing" : f === "packed" ? r.stage === "packed" : r.stage === f,
    ).length;
  const shown = (rows ?? []).filter((r) =>
    filter === "all" ? true : filter === "open" ? r.stage === "packing" : filter === "packed" ? r.stage === "packed" : r.stage === filter,
  );

  return (
    <>
      <StudioToolbar
        left={
          <StudioChips
            label="Filtrar canjes"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "open", label: "Por empacar", count: count("open") },
              { value: "packed", label: "Empacados", count: count("packed") },
              { value: "shipped", label: "Enviados", count: count("shipped") },
              { value: "cancelled", label: "Cancelados", count: count("cancelled") },
              { value: "all", label: "Todos", count: count("all") },
            ]}
          />
        }
        right={
          <>
            <Link href="/studio/pedidos" className="inline-flex h-9 items-center gap-1.5 rounded-st border border-st-border bg-st-surface px-3.5 text-sm font-medium text-st-text shadow-st-xs hover:bg-st-hover">
              <Package className="h-4 w-4" />
              Empacar en Pedidos
            </Link>
            <StudioIconButton aria-label="Refrescar" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
            </StudioIconButton>
          </>
        }
      />
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {rows && !shown.length ? (
        <StudioCard>
          <StudioEmpty
            icon={Gift}
            title={rows.length ? "Nada en este filtro" : "Aún nadie canjea"}
            description={rows.length ? undefined : "Cuando alguien canjee un premio en /canje, sale aquí y en Pedidos → Empaque."}
          />
        </StudioCard>
      ) : rows ? (
        <StudioTable minWidth={760}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>Premio</th>
              <th className={STUDIO_TH}>Cliente</th>
              <th className={cn(STUDIO_TH, "text-right")}>Berries</th>
              <th className={STUDIO_TH}>Cuándo</th>
              <th className={STUDIO_TH}>Estado</th>
              <th className={STUDIO_TH} />
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id} className={STUDIO_TR}>
                <td className={STUDIO_TD}>
                  <div className="flex items-center gap-2.5">
                    <Thumb url={row.imageUrl} />
                    <span className="font-medium text-st-ink">{row.name}</span>
                  </div>
                </td>
                <td className={STUDIO_TD}>
                  <Link href={customerHref(row.customerId)} className="flex items-center gap-2 hover:underline">
                    <Avatar url={row.avatarUrl} name={row.customerName} />
                    <span className="truncate text-st-text">{row.customerName}</span>
                  </Link>
                </td>
                <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums")}>{formatBerries(row.cost)}</td>
                <td className={cn(STUDIO_TD, "whitespace-nowrap text-st-subtle")}>{shortDate(row.at)}</td>
                <td className={STUDIO_TD}>
                  <div className="flex flex-col items-start gap-0.5">
                    <StudioBadge tone={STAGE_UI[row.stage].tone} dot>
                      {STAGE_UI[row.stage].label}
                    </StudioBadge>
                    {row.trackingNumber ? <span className="font-st-mono text-[11px] text-st-subtle">Guía {row.trackingNumber}</span> : null}
                    {row.cancelReason ? <span className="text-[11px] text-st-subtle">{row.cancelReason}</span> : null}
                  </div>
                </td>
                <td className={cn(STUDIO_TD, "text-right")}>
                  {row.stage === "packing" || row.stage === "packed" ? (
                    cancelling === row.id ? (
                      <CancelForm
                        onClose={() => setCancelling(null)}
                        onConfirm={async (reason) => {
                          await send({ op: "cancel_redemption", id: row.id, reason });
                          setCancelling(null);
                          await load();
                        }}
                      />
                    ) : (
                      <StudioButton size="sm" variant="ghost" onClick={() => setCancelling(row.id)}>
                        Cancelar
                      </StudioButton>
                    )
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      ) : (
        <StudioCard>
          <div className="h-40 animate-pulse bg-st-muted/50" />
        </StudioCard>
      )}
    </>
  );
}

function CancelForm({ onClose, onConfirm }: { onClose: () => void; onConfirm: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="ml-auto flex max-w-[320px] flex-col items-end gap-1.5">
      <div className="flex items-center gap-1.5">
        <StudioInput controlSize="sm" autoFocus placeholder="¿Por qué? (lo ve el cliente)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <StudioButton
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await onConfirm(reason);
            } catch (e) {
              setError(e instanceof Error ? e.message : "No se pudo");
              setBusy(false);
            }
          }}
        >
          {busy ? "…" : "Cancelar y regresar"}
        </StudioButton>
        <StudioIconButton size="icon-sm" variant="ghost" aria-label="No cancelar" onClick={onClose}>
          <X className="h-4 w-4" />
        </StudioIconButton>
      </div>
      {error ? <span className="text-[11px] text-st-live-ink">{error}</span> : null}
    </div>
  );
}

// ─── Premios ──────────────────────────────────────────────────────────────

type Draft = { id?: number; name: string; description: string; imageUrl: string; cost: string; stock: string; sortOrder: string; active: boolean };
const EMPTY: Draft = { name: "", description: "", imageUrl: "", cost: "", stock: "", sortOrder: "0", active: true };
const draftOf = (r: RewardRow): Draft => ({
  id: r.id,
  name: r.name,
  description: r.description ?? "",
  imageUrl: r.imageUrl ?? "",
  cost: String(r.cost),
  stock: r.stock === null ? "" : String(r.stock),
  sortOrder: String(r.sortOrder),
  active: r.active,
});

function RewardsView() {
  const [rows, setRows] = useState<RewardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api<{ rewards: RewardRow[] }>("/api/admin/berries?view=rewards")).rewards);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <StudioToolbar
        left={<span className="text-[13px] text-st-subtle">Lo que la gente puede pedir en /canje. Apagado = no sale en la tienda.</span>}
        right={
          <>
            <Link href="/canje" target="_blank" className="inline-flex h-9 items-center rounded-st px-3 text-sm font-medium text-st-subtle hover:bg-st-hover hover:text-st-ink">
              Ver /canje
            </Link>
            <StudioButton variant="primary" onClick={() => setEditing({ ...EMPTY })}>
              <Plus className="h-4 w-4" />
              Nuevo premio
            </StudioButton>
          </>
        }
      />
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {rows && !rows.length ? (
        <StudioCard>
          <StudioEmpty
            icon={Gift}
            title="Sin premios todavía"
            description="Da de alta el primero: un sobre, una carta, un playmat… con su precio en Berries."
          />
        </StudioCard>
      ) : rows ? (
        <StudioTable minWidth={760}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>Premio</th>
              <th className={cn(STUDIO_TH, "text-right")}>Berries</th>
              <th className={cn(STUDIO_TH, "text-right")}>≈ MXN</th>
              <th className={cn(STUDIO_TH, "text-right")}>Quedan</th>
              <th className={cn(STUDIO_TH, "text-right")}>Canjeados</th>
              <th className={STUDIO_TH}>En la tienda</th>
              <th className={STUDIO_TH} />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={cn(STUDIO_TR, "cursor-pointer")} onClick={() => setEditing(draftOf(row))}>
                <td className={STUDIO_TD}>
                  <div className="flex items-center gap-2.5">
                    <Thumb url={row.imageUrl} />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-medium text-st-ink">{row.name}</span>
                      {row.description ? <span className="truncate text-xs text-st-subtle">{row.description}</span> : null}
                    </div>
                  </div>
                </td>
                <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums")}>{formatBerries(row.cost)}</td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums text-st-subtle")}>{mxn(berriesToMxn(row.cost))}</td>
                <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums")}>{row.stock === null ? "∞" : row.stock}</td>
                <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums")}>{row.redeemed}</td>
                <td className={STUDIO_TD} onClick={(e) => e.stopPropagation()}>
                  <ActiveSwitch
                    active={row.active}
                    onChange={async (active) => {
                      setRows((prev) => prev?.map((r) => (r.id === row.id ? { ...r, active } : r)) ?? prev);
                      try {
                        await send({ op: "toggle_reward", id: row.id, active });
                      } catch (e) {
                        setError(e instanceof Error ? e.message : "No se pudo");
                        await load();
                      }
                    }}
                  />
                </td>
                <td className={cn(STUDIO_TD, "text-right")}>
                  <StudioButton size="sm" variant="ghost" onClick={() => setEditing(draftOf(row))}>
                    Editar
                  </StudioButton>
                </td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      ) : (
        <StudioCard>
          <div className="h-40 animate-pulse bg-st-muted/50" />
        </StudioCard>
      )}
      {editing ? (
        <RewardDrawer
          draft={editing}
          onClose={() => {
            setEditing(null);
            void load();
          }}
        />
      ) : null}
    </>
  );
}

function ActiveSwitch({ active, onChange }: { active: boolean; onChange: (active: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      onClick={() => onChange(!active)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
        active ? "bg-st-ok-dot" : "bg-st-border",
      )}
    >
      <span className={cn("absolute h-4 w-4 rounded-full bg-st-surface shadow-st-xs transition-transform", active ? "translate-x-[18px]" : "translate-x-0.5")} />
      <span className="sr-only">{active ? "En la tienda" : "Apagado"}</span>
    </button>
  );
}

/** Crear = botón «Crear premio». Editar = se guarda solo (0.8 s después de escribir). */
function RewardDrawer({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const [form, setForm] = useState<Draft>(draft);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const first = useRef(true);
  const isNew = !form.id;
  const set = (patch: Partial<Draft>) => setForm((f) => ({ ...f, ...patch }));
  const valid = form.name.trim().length > 0 && Number(form.cost) >= 1;

  const save = useCallback(async (value: Draft) => {
    setState("saving");
    setError(null);
    try {
      const res = await send<{ reward: { id: number } }>({
        op: "save_reward",
        id: value.id,
        name: value.name,
        description: value.description,
        imageUrl: value.imageUrl,
        cost: value.cost,
        stock: value.stock,
        sortOrder: value.sortOrder,
        active: value.active,
      });
      setState("saved");
      return res.reward.id;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar");
      setState("idle");
      return null;
    }
  }, []);

  useEffect(() => {
    if (isNew) return;
    if (first.current) {
      first.current = false;
      return;
    }
    if (!valid) return;
    const timer = window.setTimeout(() => void save(form), 800);
    return () => window.clearTimeout(timer);
  }, [form, isNew, valid, save]);

  return (
    <BaseDrawer isOpen onClose={onClose} desktopModal desktopMaxWidth="max-w-lg" maxHeight="90vh">
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col md:max-h-[calc(85vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2">
          <div className="flex flex-col">
            <h2 className="text-base font-semibold text-st-ink">{isNew ? "Nuevo premio" : form.name || "Premio"}</h2>
            <span className="text-xs text-st-subtle">
              {isNew ? "Sale en /canje en cuanto lo crees." : state === "saving" ? "Guardando…" : state === "saved" ? "Guardado" : "Los cambios se guardan solos."}
            </span>
          </div>
          <StudioIconButton size="icon-sm" variant="ghost" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-5">
          <div className="flex items-start gap-3">
            <Thumb url={form.imageUrl.startsWith("https://") ? form.imageUrl : null} className="h-20 w-20" />
            <StudioField label="Imagen (link https://)" hint="Copia el link en Studio → Archivos" className="flex-1">
              <StudioInput value={form.imageUrl} onChange={(e) => set({ imageUrl: e.target.value })} placeholder="https://images.oharatcg.com/…" />
            </StudioField>
          </div>
          <StudioField label="Nombre">
            <StudioInput value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Sobre OP13" maxLength={120} />
          </StudioField>
          <StudioField label="Descripción (opcional)">
            <StudioInput value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={400} />
          </StudioField>
          <div className="grid grid-cols-2 gap-3">
            <StudioField label="Cuesta (Berries)" hint={Number(form.cost) > 0 ? `≈ ${mxn(berriesToMxn(Number(form.cost)))} MXN` : undefined}>
              <StudioInput inputMode="numeric" value={form.cost} onChange={(e) => set({ cost: e.target.value.replace(/[^\d]/g, "") })} />
            </StudioField>
            <StudioField label="Existencia" hint="Vacío = sin límite">
              <StudioInput inputMode="numeric" value={form.stock} onChange={(e) => set({ stock: e.target.value.replace(/[^\d]/g, "") })} />
            </StudioField>
          </div>
          <StudioField label="Orden en la tienda" hint="Menor = sale primero">
            <StudioInput inputMode="numeric" value={form.sortOrder} onChange={(e) => set({ sortOrder: e.target.value.replace(/[^\d-]/g, "") })} />
          </StudioField>
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
          <div className="flex items-center justify-between gap-2 pt-1">
            {isNew ? (
              <span />
            ) : confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <StudioButton
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    try {
                      await send({ op: "delete_reward", id: form.id });
                      onClose();
                    } catch (e) {
                      setError(e instanceof Error ? e.message : "No se pudo borrar");
                      setConfirmDelete(false);
                    }
                  }}
                >
                  Sí, borrar
                </StudioButton>
                <StudioButton size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                  No
                </StudioButton>
              </div>
            ) : (
              <StudioButton size="sm" variant="danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                Borrar
              </StudioButton>
            )}
            {isNew ? (
              <StudioButton
                variant="primary"
                disabled={!valid || state === "saving"}
                onClick={async () => {
                  const id = await save(form);
                  if (id) onClose();
                }}
              >
                {state === "saving" ? "Creando…" : "Crear premio"}
              </StudioButton>
            ) : null}
          </div>
        </div>
      </div>
    </BaseDrawer>
  );
}

// ─── Saldos ───────────────────────────────────────────────────────────────

type Balances = {
  week: BerryWeek;
  /** Lunes 00:00 de México: fin de la semana. */
  weekEnd: string;
  totals: { given: number; redeemed: number; pending: number; outstanding: number; releasing: number };
  /** balance = puede usar hoy · pending = en camino (nextRelease = cuándo se libera lo primero) · weekEnd = con cuánto
   * cierra la semana · total = hoy + todo lo en camino. */
  rows: {
    customerId: number;
    name: string;
    avatarUrl: string | null;
    balance: number;
    pending: number;
    nextRelease: string | null;
    weekEnd: number;
    total: number;
  }[];
};
type Person = { id: number; name: string; avatarUrl: string | null; handles: string[] };

function BalancesView() {
  const [data, setData] = useState<Balances | null>(null);
  const [historyOf, setHistoryOf] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<Person | null>(null);
  const adjustRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Balances>("/api/admin/berries?view=balances"));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {data ? (
        <StudioStatStrip
          items={[
            { label: "Por usar", value: formatBerries(data.totals.outstanding), sub: `≈ ${mxn(berriesToMxn(data.totals.outstanding))} MXN que debes en premios`, tone: "gold" },
            {
              label: "En camino",
              value: formatBerries(data.totals.pending),
              sub: `${formatBerries(data.totals.releasing)} se liberan antes del ${sundayLabel(data.weekEnd)}`,
            },
            { label: "Dados en total", value: formatBerries(data.totals.given) },
            { label: "Canjeados", value: formatBerries(data.totals.redeemed), sub: `≈ ${mxn(berriesToMxn(data.totals.redeemed))} MXN` },
          ]}
        />
      ) : null}

      {data ? <WeekCard week={data.week} /> : null}

      <div ref={adjustRef}>
        <AdjustCard
          target={target}
          onTarget={setTarget}
          onDone={async () => {
            await load();
          }}
        />
      </div>

      {data && !data.rows.length ? (
        <StudioCard>
          <StudioEmpty icon={Coins} title="Nadie tiene Berries todavía" />
        </StudioCard>
      ) : data ? (
        <StudioTable minWidth={880}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>#</th>
              <th className={STUDIO_TH}>Cliente</th>
              <th className={cn(STUDIO_TH, "text-right")}>Hoy</th>
              <th className={cn(STUDIO_TH, "text-right")}>≈ MXN</th>
              <th className={cn(STUDIO_TH, "text-right")}>En camino</th>
              <th className={cn(STUDIO_TH, "text-right")} title="Lo que tiene hoy + lo en camino que se libera antes de que termine la semana">
                Al cerrar el {sundayLabel(data.weekEnd)}
              </th>
              <th className={cn(STUDIO_TH, "text-right")} title="Lo que tiene hoy + todo lo en camino">
                Total
              </th>
              <th className={STUDIO_TH} />
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, i) => (
              <tr key={row.customerId} className={STUDIO_TR}>
                <td className={cn(STUDIO_TD, "w-10 font-st-mono text-st-subtle")}>{i + 1}</td>
                <td className={STUDIO_TD}>
                  <Link href={customerHref(row.customerId)} className="flex items-center gap-2 hover:underline">
                    <Avatar url={row.avatarUrl} name={row.name} />
                    <span className="truncate text-st-text">{row.name}</span>
                  </Link>
                </td>
                <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums", row.balance < 0 && "text-st-live-ink")}>{formatBerries(row.balance)}</td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums text-st-subtle")}>{mxn(berriesToMxn(row.balance))}</td>
                <td className={cn(STUDIO_TD, "text-right")}>
                  {row.pending ? (
                    <span className="flex flex-col items-end">
                      <span className="font-st-mono tabular-nums text-st-text">{formatBerries(row.pending)}</span>
                      {row.nextRelease ? <span className="text-[11px] text-st-subtle">desde el {releaseLabel(row.nextRelease)}</span> : null}
                    </span>
                  ) : (
                    <span className="text-st-faint">—</span>
                  )}
                </td>
                <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums")}>
                  <span className="text-st-ink">{formatBerries(row.weekEnd)}</span>
                  {row.weekEnd !== row.balance ? (
                    <span className="ml-1.5 text-xs text-st-ok-ink">+{formatBerries(row.weekEnd - row.balance)}</span>
                  ) : null}
                </td>
                <td className={cn(STUDIO_TD, "text-right font-st-mono font-semibold tabular-nums text-st-gold-ink")}>{formatBerries(row.total)}</td>
                <td className={cn(STUDIO_TD, "text-right")}>
                  <StudioButton size="sm" variant="ghost" onClick={() => setHistoryOf(row.customerId)}>
                    Historial
                  </StudioButton>
                  <StudioButton
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setTarget({ id: row.customerId, name: row.name, avatarUrl: row.avatarUrl, handles: [] });
                      adjustRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                  >
                    Ajustar
                  </StudioButton>
                </td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      ) : (
        <StudioCard>
          <div className="h-40 animate-pulse bg-st-muted/50" />
        </StudioCard>
      )}
      {historyOf ? <BerryHistoryDrawer customerId={historyOf} onClose={() => setHistoryOf(null)} /> : null}
    </>
  );
}

const releaseLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: SHOP_TZ })
    .format(new Date(iso))
    .replace(/\./g, "");

/** El domingo en que termina la semana (`weekEnd` es el lunes 00:00 de México). */
const sundayLabel = (weekEndIso: string) =>
  new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: SHOP_TZ })
    .format(new Date(new Date(weekEndIso).getTime() - 60_000))
    .replace(/\./g, "");

const weekLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: SHOP_TZ })
    .format(new Date(iso))
    .replace(/\./g, "");

/** Lo que se generó esta semana (lunes a hoy) contra la semana pasada, por tipo. */
function WeekCard({ week }: { week: BerryWeek }) {
  const rows = week.rows.filter((row) => row.thisWeek || row.lastWeek);
  const signed = (n: number) => (n < 0 ? `−${formatBerries(-n)}` : formatBerries(n));
  return (
    <StudioTable minWidth={420}>
      <thead>
        <tr>
          <th className={STUDIO_TH}>Berries de la semana · desde {weekLabel(week.start)}</th>
          <th className={cn(STUDIO_TH, "text-right")}>Esta semana</th>
          <th className={cn(STUDIO_TH, "text-right")}>Semana pasada</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className={STUDIO_TR}>
            <td className={cn(STUDIO_TD, "text-st-text")}>{row.label}</td>
            <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums text-st-ink", row.thisWeek < 0 && "text-st-live-ink")}>{signed(row.thisWeek)}</td>
            <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums text-st-subtle")}>{signed(row.lastWeek)}</td>
          </tr>
        ))}
        <tr className={STUDIO_TR}>
          <td className={cn(STUDIO_TD, "font-semibold text-st-ink")}>
            Generados
            <span className="ml-2 text-xs font-normal text-st-subtle">
              {week.people.thisWeek} {week.people.thisWeek === 1 ? "persona" : "personas"} · ≈ {mxn(berriesToMxn(week.total.thisWeek))} MXN
            </span>
          </td>
          <td className={cn(STUDIO_TD, "text-right font-st-mono font-semibold tabular-nums text-st-gold-ink")}>{signed(week.total.thisWeek)}</td>
          <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums text-st-subtle")}>{signed(week.total.lastWeek)}</td>
        </tr>
        {week.redeemed.thisWeek || week.redeemed.lastWeek ? (
          <tr className={STUDIO_TR}>
            <td className={cn(STUDIO_TD, "text-st-text")}>Canjeados en premios</td>
            <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums text-st-ink")}>{formatBerries(week.redeemed.thisWeek)}</td>
            <td className={cn(STUDIO_TD, "text-right font-st-mono tabular-nums text-st-subtle")}>{formatBerries(week.redeemed.lastWeek)}</td>
          </tr>
        ) : null}
      </tbody>
    </StudioTable>
  );
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/^@+/, "").toLowerCase();
let peopleCache: Promise<Person[]> | null = null;
const loadPeople = () =>
  (peopleCache ??= api<{ customers: { id: number; name: string; avatarUrl: string | null; identities: { label: string; kind: string }[] }[] }>(
    "/api/admin/customers?mode=search",
  )
    .then((res) =>
      res.customers.map((c) => ({
        id: c.id,
        name: c.name,
        avatarUrl: c.avatarUrl,
        handles: c.identities.filter((i) => i.kind === "ps").map((i) => i.label),
      })),
    )
    .catch((e) => {
      peopleCache = null;
      throw e;
    }));

function AdjustCard({ target, onTarget, onDone }: { target: Person | null; onTarget: (p: Person | null) => void; onDone: () => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null);
  const [amount, setAmount] = useState("");
  const [sign, setSign] = useState<1 | -1>(1);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  useEffect(() => {
    if (query && !people) void loadPeople().then(setPeople).catch(() => setPeople([]));
  }, [query, people]);

  const matches = useMemo(() => {
    const q = norm(query.trim());
    if (!q || !people) return [];
    return people.filter((p) => norm(p.name).includes(q) || p.handles.some((h) => norm(h).includes(q))).slice(0, 8);
  }, [query, people]);

  const n = Math.floor(Number(amount));
  const ready = Boolean(target) && n > 0;

  return (
    <StudioCard>
      <StudioCardHeader title="Dar o quitar Berries" description="Regalos, premios del live o correcciones. La razón la ve el cliente en sus movimientos." icon={Coins} />
      <StudioCardBody className="flex flex-col gap-3">
        {target ? (
          <div className="flex items-center gap-2.5 rounded-st-md border border-st-gold bg-st-raised px-3 py-2">
            <Avatar url={target.avatarUrl} name={target.name} />
            <span className="flex-1 truncate text-sm font-medium text-st-ink">{target.name}</span>
            <StudioIconButton size="icon-sm" variant="ghost" aria-label="Elegir a otra persona" onClick={() => onTarget(null)}>
              <X className="h-4 w-4" />
            </StudioIconButton>
          </div>
        ) : (
          <div className="relative">
            <StudioSearchInput value={query} onChange={setQuery} placeholder="Buscar cliente (nombre o @usuario)" />
            {matches.length ? (
              <ul className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-st-md border border-st-border bg-st-surface shadow-st-pop">
                {matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onTarget(p);
                        setQuery("");
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-st-hover"
                    >
                      <Avatar url={p.avatarUrl} name={p.name} />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-sm text-st-ink">{p.name}</span>
                        {p.handles.length ? <span className="truncate text-xs text-st-subtle">@{p.handles.join(" · @")}</span> : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex overflow-hidden rounded-st border border-st-border">
            {([1, -1] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={sign === s}
                onClick={() => setSign(s)}
                className={cn("h-9 px-3 text-sm font-medium", sign === s ? "bg-st-raised text-st-ink shadow-st-xs" : "text-st-subtle hover:text-st-ink")}
              >
                {s > 0 ? "Dar" : "Quitar"}
              </button>
            ))}
          </div>
          <StudioInput
            className="w-28"
            inputMode="numeric"
            placeholder="Berries"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
            aria-label="Cuántos Berries"
          />
          <StudioInput className="min-w-[200px] flex-1" placeholder={sign > 0 ? "Regalo de Ohara" : "Ajuste de Ohara"} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} aria-label="Razón" />
          <StudioButton
            variant="primary"
            disabled={!ready || busy}
            onClick={async () => {
              if (!target) return;
              setBusy(true);
              setMsg(null);
              try {
                await send({ op: "adjust", customerId: target.id, amount: sign * n, reason });
                setMsg({ tone: "success", text: `${sign > 0 ? "Le diste" : "Le quitaste"} ${formatBerries(n)} Berries a ${target.name}` });
                setAmount("");
                setReason("");
                await onDone();
              } catch (e) {
                setMsg({ tone: "danger", text: e instanceof Error ? e.message : "No se pudo" });
              } finally {
                setBusy(false);
              }
            }}
          >
            {sign > 0 ? `Dar ${n > 0 ? formatBerries(n) : ""}` : `Quitar ${n > 0 ? formatBerries(n) : ""}`}
          </StudioButton>
        </div>
        {msg ? <StudioBanner tone={msg.tone}>{msg.text}</StudioBanner> : null}
      </StudioCardBody>
    </StudioCard>
  );
}
