"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, ChevronDown, Clock, Link2, Loader2, RefreshCw, Search, UserRound } from "lucide-react";
import type { Submission, SubmissionStatus } from "@/lib/shipping/formLog";
import { customerHref } from "@/lib/customers/links";

/**
 * «Llenaron el formulario» (/envio): cada envío y a quién se unió. La unión es
 * automática por su usuario de Palmstreet; solo los «No encontrado» se unen a
 * mano (escribió mal su usuario). Los «Revisar» se aceptan aquí mismo.
 */

const STATUS: Record<SubmissionStatus, { label: string; cls: string }> = {
  saved: { label: "Completa", cls: "bg-emerald-50 text-emerald-800" },
  review: { label: "Revisar", cls: "bg-amber-100 text-amber-900" },
  waiting: { label: "Esperando su dirección de Palmstreet", cls: "bg-sky-50 text-sky-800" },
  notfound: { label: "No encontrado", cls: "bg-rose-50 text-rose-700" },
  code: { label: "Código sin confirmar", cls: "bg-slate-100 text-slate-600" },
};

const FILTERS: { key: "all" | SubmissionStatus; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "saved", label: "Completas" },
  { key: "review", label: "Revisar" },
  { key: "waiting", label: "Esperando" },
  { key: "notfound", label: "No encontrados" },
];

const ago = (iso: string) => {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 60) return `hace ${Math.max(1, mins)} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.round(hours / 24)} d`;
};

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/shipping", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

export default function FormSubmissionsCard({ flash }: { flash: (text: string) => void }) {
  const [rows, setRows] = useState<Submission[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(true);
  const [filter, setFilter] = useState<"all" | SubmissionStatus>("all");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/shipping?view=form", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setRows(json.rows);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const list = rows ?? [];
  const count = (key: SubmissionStatus) => list.filter((r) => r.status === key).length;
  const q = query.trim().replace(/^@+/, "").toLowerCase();
  const filtered = list.filter(
    (r) =>
      (filter === "all" || r.status === filter) &&
      (!q || r.typed.toLowerCase().includes(q) || (r.buyer?.username ?? "").toLowerCase().includes(q) || (r.buyer?.name ?? "").toLowerCase().includes(q))
  );
  const visible = showAll ? filtered : filtered.slice(0, 10);
  const attention = count("review") + count("notfound");

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 flex-col text-left">
          <span className="flex flex-wrap items-center gap-1.5 text-sm font-black text-slate-900">
            Llenaron el formulario
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-600">{rows ? list.length : "…"}</span>
            {rows && count("saved") ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800">{count("saved")} {count("saved") === 1 ? "completa" : "completas"}</span>
            ) : null}
            {attention ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">{attention} por revisar</span>
            ) : null}
            <ChevronDown className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
          </span>
          <span className="text-xs text-slate-500">oharatcg.com/envio · se une solo con su cuenta por su usuario de Palmstreet.</span>
        </button>
        <button type="button" onClick={load} title="Actualizar" className="rounded-full p-1.5 text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {open ? (
        <>
          {error ? <p className="rounded-xl bg-rose-50 p-2 text-xs text-rose-700">{error}</p> : null}
          {rows && !list.length ? <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">Nadie ha llenado el formulario todavía.</p> : null}
          {list.length ? (
            <div className="flex flex-col gap-2">
              <label className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 px-3">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar usuario o nombre"
                  className="min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
                />
              </label>
              <div className="flex flex-wrap gap-1">
                {FILTERS.map((f) => {
                  const n = f.key === "all" ? list.length : count(f.key);
                  if (f.key !== "all" && !n) return null;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setFilter(f.key)}
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                        filter === f.key ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
                      }`}
                    >
                      {f.label} <span className="tabular-nums opacity-70">{n}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          <ul className="flex flex-col divide-y divide-slate-100">
            {visible.map((row) => (
              <SubmissionItem key={row.id} row={row} flash={flash} onChanged={load} />
            ))}
          </ul>
          {filtered.length > visible.length ? (
            <button type="button" onClick={() => setShowAll(true)} className="self-center text-xs font-bold text-sky-700 hover:underline">
              Ver los {filtered.length}
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function SubmissionItem({ row, flash, onChanged }: { row: Submission; flash: (text: string) => void; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(row.status === "notfound" || row.status === "code");
  const [username, setUsername] = useState("");
  const status = STATUS[row.status];
  const href = row.buyer ? (row.buyer.customerId ? customerHref(row.buyer.customerId) : row.buyerKey ? customerHref(`ps:${row.buyerKey}`) : null) : null;

  const run = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      await post(body);
      flash(ok);
      onChanged();
    } catch (e) {
      flash((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-col gap-2 py-2.5">
      <div className="flex items-start gap-2.5">
        {row.buyer?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.buyer.avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-black text-slate-500">
            {(row.buyer?.username || row.typed || "?").slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-x-1.5 text-sm">
            {row.buyer ? (
              <>
                <b className="text-slate-900">@{row.buyer.username}</b>
                {row.buyer.name && row.buyer.name.toLowerCase() !== row.buyer.username.toLowerCase() ? (
                  <span className="text-slate-500">{row.buyer.name}</span>
                ) : null}
                {href ? (
                  <Link href={href} title="Ficha del cliente" className="text-slate-400 hover:text-slate-700">
                    <UserRound className="h-3.5 w-3.5" />
                  </Link>
                ) : null}
              </>
            ) : (
              <b className="text-slate-900">escribió «{row.typed}»</b>
            )}
          </span>
          <span className="flex flex-wrap items-center gap-1 text-[11px]">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${status.cls}`}>
              {row.status === "saved" ? <Check className="h-3 w-3" /> : row.status === "waiting" ? <Clock className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
              {status.label}
            </span>
            <span className="text-slate-400">
              {row.kind === "extras" ? "teléfono y colonia" : "otra dirección"} · {ago(row.at)}
              {row.buyer && row.typed && row.typed.toLowerCase() !== row.buyer.username.toLowerCase() ? ` · escribió «${row.typed}»` : ""}
            </span>
          </span>
          {row.summary ? (
            <span className="break-words text-xs text-slate-600">
              {row.status === "review" ? <b className="font-semibold text-slate-800">Nueva: </b> : null}
              {row.summary}
            </span>
          ) : null}
          {row.status === "review" && row.previous ? (
            <span className="break-words text-xs text-slate-400">
              <b className="font-semibold">Antes: </b>
              {row.previous}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 pl-[46px]">
        {row.status === "review" && row.buyerKey ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => run({ op: "review_ok", buyerKey: row.buyerKey }, `Dirección de @${row.buyer?.username} aceptada`)}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Aceptar
          </button>
        ) : null}
        {joining ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (username.trim()) run({ op: "link_submission", linkId: row.id, username }, `Unido con @${username.replace(/^@+/, "")}`);
            }}
            className="flex min-w-0 flex-1 items-center gap-1.5"
          >
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
              placeholder="@usuario correcto de Palmstreet"
              autoCapitalize="off"
              className="h-8 min-w-0 flex-1 rounded-full border border-slate-200 px-3 text-base outline-none focus:border-slate-900 sm:text-xs"
            />
            <button
              type="submit"
              disabled={busy || !username.trim()}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />} Unir
            </button>
          </form>
        ) : row.status !== "review" ? (
          <button type="button" onClick={() => setJoining(true)} className="text-xs font-semibold text-slate-400 hover:text-slate-700">
            ¿Es otra persona? Unir con otro usuario
          </button>
        ) : null}
      </div>
    </li>
  );
}
