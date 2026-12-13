"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ExternalLink,
  Gift,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";

/**
 * Mystery packs (/admin/mystery): el pool de cartas reales, lo que queda y el
 * registro de lo que le salió a cada quien. Ver lib/live-stream/mystery.ts.
 */

type Tier = "normal" | "good" | "hit";
type PoolRow = {
  id: number;
  name: string;
  productMatch: string;
  priceMxn: number;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  showBoard: boolean;
  activatedAt: string | null;
  available: number;
  drawn: number;
};
type CardGroup = {
  key: string;
  cardId: number | null;
  name: string;
  code: string;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
  valueMxn: number | null;
  manualValue: boolean;
  tier: Tier;
  available: number[];
  drawn: number;
};
type DrawRow = {
  id: number;
  orderId: number;
  orderNumber: string | null;
  voided: boolean;
  packIndex: number;
  username: string;
  avatarUrl: string | null;
  cardName: string | null;
  cardCode: string | null;
  imageUrl: string | null;
  valueMxn: number | null;
  tier: Tier;
  liveId: string | null;
  revealAt: string;
  returnedAt: string | null;
  createdAt: string;
};
type PoolDetail = { pool: PoolRow; rate: number | null; cards: CardGroup[]; draws: DrawRow[] };
type SearchCard = {
  id: number;
  name: string;
  code: string;
  imageUrl: string | null;
  rarity: string | null;
  alternateArt: string | null;
  region: string | null;
  setTitle: string | null;
  marketPriceUsd: number | null;
};

const TIER_META: Record<Tier, { label: string; className: string }> = {
  hit: { label: "HIT", className: "bg-amber-400 text-amber-950" },
  good: { label: "Buena", className: "bg-violet-100 text-violet-800" },
  normal: { label: "Normal", className: "bg-slate-100 text-slate-600" },
};
const STATUS_META: Record<PoolRow["status"], { label: string; className: string }> = {
  ACTIVE: { label: "Activo", className: "bg-emerald-100 text-emerald-800" },
  DRAFT: { label: "Pausado", className: "bg-slate-100 text-slate-600" },
  CLOSED: { label: "Cerrado", className: "bg-rose-50 text-rose-700" },
};

const money = (mxn: number | null | undefined) => (mxn == null ? "—" : `$${Math.round(mxn).toLocaleString("es-MX")}`);
const timeOf = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const inputClass = "h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400";
const btn = "flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold transition disabled:opacity-50";

async function api<T = Record<string, unknown>>(body?: Record<string, unknown>, query?: string): Promise<T> {
  const res = await fetch(`/api/admin/mystery${query ? `?${query}` : ""}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
  return json as T;
}

export default function MysteryAdminClient({ overlayToken }: { overlayToken: string | null }) {
  const [pools, setPools] = useState<PoolRow[] | null>(null);
  const [sandbox, setSandbox] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<PoolDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadPools = useCallback(async () => {
    const data = await api<{ pools: PoolRow[]; sandbox: boolean }>();
    setPools(data.pools);
    setSandbox(data.sandbox);
    setSelectedId((current) => current ?? data.pools.find((p) => p.status === "ACTIVE")?.id ?? data.pools[0]?.id ?? null);
  }, []);

  const loadDetail = useCallback(async (id: number) => {
    setDetail(await api<PoolDetail>(undefined, `poolId=${id}`));
  }, []);

  useEffect(() => {
    loadPools().catch((e) => setError((e as Error).message));
  }, [loadPools]);

  useEffect(() => {
    if (!selectedId) return setDetail(null);
    loadDetail(selectedId).catch((e) => setError((e as Error).message));
    // El registro se mueve solo con cada compra: refresco suave.
    const t = window.setInterval(() => loadDetail(selectedId).catch(() => {}), 15_000);
    return () => window.clearInterval(t);
  }, [selectedId, loadDetail]);

  const run = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setError(null);
    try {
      const out = await api<{ poolId?: number }>(body);
      await loadPools();
      if (out.poolId) setSelectedId(out.poolId);
      const id = out.poolId ?? selectedId;
      if (id && body.op !== "delete_pool") await loadDetail(id);
      return out;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3 py-5 sm:px-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-col">
          <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
            <Gift className="h-6 w-6 text-violet-600" /> Mystery packs
          </h1>
          <p className="text-sm text-slate-500">
            Cada compra del producto saca 1 carta real al azar (sin repetir) y Ohara la revela en el overlay.
          </p>
        </div>
        {overlayToken ? (
          <a
            href={`/overlay/${overlayToken}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white"
          >
            Ver overlay{sandbox ? " de prueba" : ""} <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </header>

      {sandbox ? (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
          Sandbox local: prueba con «Mystery» en Live Desk → Fila de prueba. Esas cartas salen del pool de verdad y «Borrar todas» las
          regresa.
        </p>
      ) : null}
      {error ? <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}

      {/* Pools */}
      <div className="flex flex-wrap items-center gap-2">
        {pools === null ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : null}
        {pools?.map((pool) => (
          <button
            key={pool.id}
            type="button"
            onClick={() => {
              setCreating(false);
              setSelectedId(pool.id);
            }}
            className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm ring-1 transition ${
              selectedId === pool.id && !creating ? "bg-violet-600 text-white ring-violet-600" : "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            <span className="flex flex-col">
              <span className="font-bold">{pool.name}</span>
              <span className={`text-[11px] ${selectedId === pool.id && !creating ? "text-violet-100" : "text-slate-500"}`}>
                Quedan {pool.available} de {pool.available + pool.drawn}
              </span>
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${STATUS_META[pool.status].className}`}>
              {STATUS_META[pool.status].label}
            </span>
          </button>
        ))}
        <button type="button" onClick={() => setCreating(true)} className={`${btn} bg-white text-violet-700 ring-1 ring-violet-200`}>
          <Plus className="h-4 w-4" /> Nuevo pool
        </button>
      </div>

      {creating || (pools && !pools.length) ? (
        <PoolForm
          key="new"
          busy={busy === "save"}
          onSave={async (values) => {
            const out = await run("save", { op: "save_pool", ...values });
            if (out) setCreating(false);
          }}
        />
      ) : detail && detail.pool.id === selectedId ? (
        <PoolView detail={detail} busy={busy} run={run} />
      ) : selectedId ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : null}
    </main>
  );
}

function PoolForm({
  pool,
  busy,
  onSave,
}: {
  pool?: PoolRow;
  busy: boolean;
  onSave: (values: { id?: number; name: string; productMatch: string; priceMxn: number; showBoard: boolean }) => void;
}) {
  const [name, setName] = useState(pool?.name ?? "Mystery Pack");
  const [productMatch, setProductMatch] = useState(pool?.productMatch ?? "Mystery");
  const [price, setPrice] = useState(String(pool?.priceMxn ?? 100));
  const [showBoard, setShowBoard] = useState(pool?.showBoard ?? true);
  return (
    <form
      className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ id: pool?.id, name, productMatch, priceMxn: Number(price), showBoard });
      }}
    >
      <h2 className="text-base font-black text-slate-900">{pool ? "Ajustes del pool" : "Nuevo pool"}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs font-bold text-slate-600">
          Nombre (se ve en el stream)
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-slate-600">
          El producto en Palmstreet contiene…
          <input value={productMatch} onChange={(e) => setProductMatch(e.target.value)} className={inputClass} placeholder="Mystery Pack" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-slate-600">
          Precio del sobre (MXN)
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className={inputClass} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <input type="checkbox" checked={showBoard} onChange={(e) => setShowBoard(e.target.checked)} className="h-4 w-4 accent-violet-600" />
        Mostrar «quedan N» en el overlay (para el live 24/7)
      </label>
      <p className="text-xs text-slate-500">
        Cuenta toda orden cuyo producto contenga ese texto (sin importar mayúsculas ni acentos), hecha después de activar el pool. Cada
        sobre de la orden = 1 carta.
      </p>
      <button type="submit" disabled={busy} className={`${btn} self-start bg-violet-600 text-white`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Guardar
      </button>
    </form>
  );
}

function PoolView({
  detail,
  busy,
  run,
}: {
  detail: PoolDetail;
  busy: string | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
}) {
  const { pool, cards, draws } = detail;
  const [editing, setEditing] = useState(false);
  const [hideTests, setHideTests] = useState(true);

  const stats = useMemo(() => {
    let remaining = 0;
    let value = 0;
    let priced = 0;
    let hits = 0;
    let good = 0;
    for (const c of cards) {
      const n = c.available.length;
      remaining += n;
      if (c.valueMxn != null) {
        value += c.valueMxn * n;
        priced += n;
      }
      if (c.tier === "hit") hits += n;
      if (c.tier === "good") good += n;
    }
    return { remaining, value, priced, hits, good, avg: priced ? value / priced : null };
  }, [cards]);

  const pct = (n: number) => (stats.remaining ? `${Math.round((n / stats.remaining) * 100)}%` : "0%");
  const shownDraws = hideTests ? draws.filter((d) => d.liveId !== "sandbox-local") : draws;

  return (
    <div className="flex flex-col gap-4">
      {/* Estado */}
      <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto flex flex-col">
            <span className="text-lg font-black text-slate-900">{pool.name}</span>
            <span className="text-xs text-slate-500">
              Producto contiene «{pool.productMatch}» · {money(pool.priceMxn)} MXN el sobre
              {pool.activatedAt && pool.status === "ACTIVE" ? ` · activo desde ${timeOf(pool.activatedAt)}` : ""}
            </span>
          </h2>
          {pool.status !== "ACTIVE" ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => run("status", { op: "status", poolId: pool.id, status: "ACTIVE" })}
              className={`${btn} bg-emerald-600 text-white`}
            >
              {busy === "status" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Activar
            </button>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => run("status", { op: "status", poolId: pool.id, status: "DRAFT" })}
              className={`${btn} bg-slate-900 text-white`}
            >
              {busy === "status" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pause className="h-4 w-4" />} Pausar
            </button>
          )}
          {pool.status !== "CLOSED" ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                if (window.confirm("¿Cerrar este pool? Deja de sacar cartas; el registro se queda.")) {
                  run("close", { op: "status", poolId: pool.id, status: "CLOSED" });
                }
              }}
              className={`${btn} bg-white text-slate-700 ring-1 ring-slate-200`}
            >
              <Square className="h-4 w-4" /> Cerrar
            </button>
          ) : null}
          <button type="button" onClick={() => setEditing((v) => !v)} className={`${btn} bg-white text-slate-700 ring-1 ring-slate-200`}>
            Ajustes
          </button>
          {!draws.length ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                if (window.confirm("¿Borrar el pool y sus cartas?")) run("delete", { op: "delete_pool", poolId: pool.id });
              }}
              className={`${btn} bg-white text-rose-600 ring-1 ring-rose-200`}
              aria-label="Borrar pool"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {pool.status === "ACTIVE" ? (
          <p className="rounded-2xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
            Activo: cada orden nueva de «{pool.productMatch}» saca carta sola y el overlay la revela. Mantén la cantidad del producto en
            Palmstreet igual a las cartas que quedan ({stats.remaining}).
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Quedan" value={`${stats.remaining}`} hint={`de ${stats.remaining + cards.reduce((a, c) => a + c.drawn, 0)}`} />
          <Stat label="Hits que quedan" value={`${stats.hits}`} hint={`${pct(stats.hits)} · buenas ${stats.good} (${pct(stats.good)})`} />
          <Stat
            label="Valor promedio"
            value={money(stats.avg)}
            hint={stats.avg != null ? `${Math.round((stats.avg / pool.priceMxn) * 100)}% del precio` : "sin precios"}
          />
          <Stat
            label="Valor que queda"
            value={money(stats.value)}
            hint={`vendiendo todo: ${money(stats.remaining * pool.priceMxn)}${stats.priced < stats.remaining ? ` · ${stats.remaining - stats.priced} sin precio` : ""}`}
          />
        </div>
      </section>

      {editing ? (
        <PoolForm
          key={pool.id}
          pool={pool}
          busy={busy === "save"}
          onSave={async (values) => {
            await run("save", { op: "save_pool", ...values });
            setEditing(false);
          }}
        />
      ) : null}

      {pool.status !== "CLOSED" ? <AddCards poolId={pool.id} rate={detail.rate} run={run} busy={busy} /> : null}

      {/* Cartas */}
      <section className="flex flex-col gap-2 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
        <h3 className="text-sm font-black text-slate-900">Cartas en el pool ({cards.length} distintas)</h3>
        {!cards.length ? <p className="text-sm text-slate-400">Aún no hay cartas. Búscalas arriba.</p> : null}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {cards.map((card) => (
            <CardTile key={card.key} card={card} poolId={pool.id} run={run} busy={busy} />
          ))}
        </div>
      </section>

      {/* Registro */}
      <section className="flex flex-col gap-2 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-sm font-black text-slate-900">Registro: lo que le salió a cada quien ({shownDraws.length})</h3>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <input type="checkbox" checked={hideTests} onChange={(e) => setHideTests(e.target.checked)} className="accent-violet-600" />
            Ocultar pruebas
          </label>
        </div>
        {!shownDraws.length ? <p className="text-sm text-slate-400">Todavía no sale ninguna carta.</p> : null}
        <ol className="flex flex-col gap-1">
          {shownDraws.map((draw) => (
            <li key={draw.id} className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 ${draw.returnedAt ? "bg-slate-50 opacity-60" : "bg-slate-50"}`}>
              {draw.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draw.imageUrl} alt="" className="h-12 w-[34px] shrink-0 rounded object-cover" loading="lazy" />
              ) : (
                <span className="flex h-12 w-[34px] shrink-0 items-center justify-center rounded bg-slate-200 text-xs">?</span>
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-bold text-slate-800">
                  @{draw.username}
                  {draw.liveId === "sandbox-local" ? <span className="ml-1 text-[10px] font-black text-amber-600">PRUEBA</span> : null}
                </span>
                <span className="truncate text-[11px] text-slate-500">
                  {draw.cardName ? `${draw.cardCode} · ${draw.cardName}` : "⚠️ Sin carta: el pool estaba vacío"}
                  {draw.valueMxn != null ? ` · ${money(draw.valueMxn)}` : ""}
                </span>
                <span className="truncate text-[11px] text-slate-400">
                  {timeOf(draw.createdAt)}
                  {draw.orderNumber ? ` · orden ${draw.orderNumber}` : ` · orden #${draw.orderId}`}
                  {draw.packIndex ? ` · sobre ${draw.packIndex + 1}` : ""}
                  {draw.returnedAt ? " · devuelta al pool" : ""}
                </span>
              </span>
              {draw.voided && !draw.returnedAt ? (
                <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-black text-rose-700">CANCELADA</span>
              ) : null}
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${TIER_META[draw.tier].className}`}>
                {TIER_META[draw.tier].label}
              </span>
              {!draw.returnedAt && draw.cardName ? (
                <button
                  type="button"
                  disabled={busy !== null}
                  title="Devolver la carta al pool (orden cancelada o error)"
                  onClick={() => {
                    if (window.confirm(`¿Regresar ${draw.cardName} al pool? El registro queda marcado como devuelto.`)) {
                      run(`return${draw.id}`, { op: "return_draw", drawId: draw.id });
                    }
                  }}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100"
                >
                  {busy === `return${draw.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col rounded-2xl bg-slate-50 px-3 py-2">
      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="text-xl font-black text-slate-900">{value}</span>
      {hint ? <span className="text-[11px] text-slate-500">{hint}</span> : null}
    </div>
  );
}

function CardTile({
  card,
  poolId,
  run,
  busy,
}: {
  card: CardGroup;
  poolId: number;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  busy: string | null;
}) {
  const [value, setValue] = useState(card.manualValue && card.valueMxn != null ? String(card.valueMxn) : "");
  const ids = card.available;
  const empty = !ids.length;
  return (
    <div className={`flex flex-col gap-1.5 rounded-2xl p-2 ring-1 ring-slate-200 ${empty ? "opacity-50" : ""}`}>
      <div className="relative">
        {card.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.imageUrl} alt={card.name} className="aspect-[5/7] w-full rounded-lg object-cover" loading="lazy" />
        ) : (
          <div className="aspect-[5/7] w-full rounded-lg bg-slate-100" />
        )}
        <span className={`absolute left-1 top-1 rounded-full px-2 py-0.5 text-[10px] font-black ${TIER_META[card.tier].className}`}>
          {TIER_META[card.tier].label}
        </span>
        <span className="absolute bottom-1 right-1 rounded-full bg-slate-900/85 px-2 py-0.5 text-[11px] font-black text-white">
          {ids.length}/{ids.length + card.drawn}
        </span>
      </div>
      <span className="flex flex-col">
        <span className="truncate text-xs font-bold text-slate-800">{card.name}</span>
        <span className="truncate text-[11px] text-slate-500">
          {card.code}
          {card.rarity ? ` · ${card.rarity}` : ""}
          {card.alternateArt ? " · alterna" : ""}
        </span>
        <span className="text-[11px] font-semibold text-slate-700">
          {money(card.valueMxn)} {card.manualValue ? "(a mano)" : card.valueMxn != null ? "(Market)" : ""}
        </span>
      </span>
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          const all = ids.length ? ids : [];
          if (all.length) run(`value${card.key}`, { op: "set_value", poolId, ids: all, valueMxn: value.trim() ? Number(value) : null });
        }}
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Valor MXN"
          inputMode="numeric"
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-xs"
        />
        <button type="submit" disabled={busy !== null || empty} className="h-8 rounded-lg bg-slate-100 px-2 text-[11px] font-bold text-slate-700">
          OK
        </button>
      </form>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={busy !== null || empty}
          onClick={() => run(`rm${card.key}`, { op: "remove_cards", poolId, ids, count: 1 })}
          className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-white text-[11px] font-bold text-slate-600 ring-1 ring-slate-200"
          title="Quitar una copia"
        >
          <Minus className="h-3.5 w-3.5" /> 1
        </button>
        {card.cardId ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() =>
              run(`add${card.key}`, {
                op: "add_cards",
                poolId,
                cardId: card.cardId,
                quantity: 1,
                valueMxn: card.manualValue ? card.valueMxn : null,
              })
            }
            className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-white text-[11px] font-bold text-slate-600 ring-1 ring-slate-200"
            title="Agregar una copia"
          >
            <Plus className="h-3.5 w-3.5" /> 1
          </button>
        ) : null}
      </div>
    </div>
  );
}

function AddCards({
  poolId,
  rate,
  run,
  busy,
}: {
  poolId: number;
  rate: number | null;
  run: (key: string, body: Record<string, unknown>) => Promise<unknown>;
  busy: string | null;
}) {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("US");
  const [results, setResults] = useState<SearchCard[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [qty, setQty] = useState<Record<number, string>>({});

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    const t = window.setTimeout(async () => {
      setSearching(true);
      try {
        const data = await api<{ cards: SearchCard[] }>(undefined, `search=${encodeURIComponent(q)}&region=${region}`);
        setResults(data.cards);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [query, region]);

  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-slate-200">
      <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
        <Sparkles className="h-4 w-4 text-violet-600" /> Cargar cartas
      </h3>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Código (OP05-119) o nombre" className={`${inputClass} pl-9`} />
        </div>
        <select value={region} onChange={(e) => setRegion(e.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-2 text-sm">
          <option value="US">Inglés</option>
          <option value="JP">Japonés</option>
          <option value="ALL">Todas</option>
        </select>
      </div>
      {searching ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : null}
      {results && !results.length && !searching ? <p className="text-sm text-slate-400">Sin resultados.</p> : null}
      {results?.length ? (
        <div className="grid max-h-[460px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4 lg:grid-cols-6">
          {results.map((card) => {
            const mxn = card.marketPriceUsd != null && rate ? Math.round(card.marketPriceUsd * rate) : null;
            const key = `pick${card.id}`;
            return (
              <div key={card.id} className="flex flex-col gap-1 rounded-2xl p-1.5 ring-1 ring-slate-200">
                {card.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={card.imageUrl} alt={card.name} className="aspect-[5/7] w-full rounded-lg object-cover" loading="lazy" />
                ) : (
                  <div className="aspect-[5/7] w-full rounded-lg bg-slate-100" />
                )}
                <span className="truncate text-[11px] font-bold text-slate-800">{card.name}</span>
                <span className="truncate text-[10px] text-slate-500">
                  {card.code}
                  {card.rarity ? ` · ${card.rarity}` : ""}
                  {card.alternateArt ? ` · ${card.alternateArt}` : ""}
                </span>
                <span className="truncate text-[10px] text-slate-500">{card.setTitle ?? card.region ?? ""}</span>
                <span className="text-[11px] font-semibold text-slate-700">{mxn != null ? `${money(mxn)} MXN` : "sin precio"}</span>
                <div className="flex items-center gap-1">
                  <input
                    value={qty[card.id] ?? "1"}
                    onChange={(e) => setQty((q) => ({ ...q, [card.id]: e.target.value }))}
                    inputMode="numeric"
                    className="h-8 w-10 rounded-lg border border-slate-200 px-1 text-center text-xs"
                    aria-label="Copias"
                  />
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => run(key, { op: "add_cards", poolId, cardId: card.id, quantity: Number(qty[card.id] ?? 1) })}
                    className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-violet-600 text-[11px] font-bold text-white"
                  >
                    {busy === key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Agregar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
