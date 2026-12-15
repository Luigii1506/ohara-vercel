"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, ChevronDown, Clock, Link2, Loader2, RefreshCw, UserRound } from "lucide-react";
import type { Submission, SubmissionStatus } from "@/lib/shipping/formLog";
import { customerHref } from "@/lib/customers/links";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioIconButton,
  StudioInput,
  StudioSearchInput,
} from "@/components/studio/ui";

/**
 * «Llenaron el formulario» (/envio): cada envío y a quién se unió. La unión es
 * automática por su usuario de Palmstreet; solo los «No encontrado» se unen a
 * mano (escribió mal su usuario). Los «Revisar» se aceptan aquí mismo.
 */

const STATUS: Record<SubmissionStatus, { label: string; tone: "success" | "warning" | "info" | "danger" | "neutral" }> = {
  saved: { label: "Completa", tone: "success" },
  review: { label: "Revisar", tone: "warning" },
  waiting: { label: "Esperando su dirección de Palmstreet", tone: "info" },
  notfound: { label: "No encontrado", tone: "danger" },
  code: { label: "Código sin confirmar", tone: "neutral" },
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
    <StudioCard className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 flex-col text-left">
          <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-zinc-950">
            Llenaron el formulario
            <StudioBadge tone="neutral">{rows ? list.length : "…"}</StudioBadge>
            {rows && count("saved") ? (
              <StudioBadge tone="success">
                {count("saved")} {count("saved") === 1 ? "completa" : "completas"}
              </StudioBadge>
            ) : null}
            {attention ? <StudioBadge tone="warning">{attention} por revisar</StudioBadge> : null}
            <ChevronDown className={`h-4 w-4 text-zinc-400 transition ${open ? "rotate-180" : ""}`} />
          </span>
          <span className="mt-0.5 text-xs text-zinc-500">oharatcg.com/envio · se une solo con su cuenta por su usuario de Palmstreet.</span>
        </button>
        <StudioIconButton size="sm" variant="secondary" onClick={load} title="Actualizar" aria-label="Actualizar">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </StudioIconButton>
      </div>

      {open ? (
        <>
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
          {rows && !list.length ? (
            <StudioBanner tone="neutral">Nadie ha llenado el formulario todavía.</StudioBanner>
          ) : null}
          {list.length ? (
            <div className="flex flex-col gap-2">
              <StudioSearchInput
                controlSize="sm"
                value={query}
                onChange={setQuery}
                onClear={() => setQuery("")}
                placeholder="Buscar usuario o nombre"
              />
              <div className="flex flex-wrap gap-1">
                {FILTERS.map((f) => {
                  const n = f.key === "all" ? list.length : count(f.key);
                  if (f.key !== "all" && !n) return null;
                  const active = filter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setFilter(f.key)}
                      className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        active
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
                      }`}
                    >
                      {f.label} <span className="tabular-nums opacity-60">{n}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          <ul className="flex flex-col divide-y divide-zinc-100">
            {visible.map((row) => (
              <SubmissionItem key={row.id} row={row} flash={flash} onChanged={load} />
            ))}
          </ul>
          {filtered.length > visible.length ? (
            <StudioButton size="sm" variant="ghost" onClick={() => setShowAll(true)} className="self-center">
              Ver los {filtered.length}
            </StudioButton>
          ) : null}
        </>
      ) : null}
    </StudioCard>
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
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-start gap-2.5">
        {row.buyer?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.buyer.avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-600">
            {(row.buyer?.username || row.typed || "?").slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-x-1.5 text-sm">
            {row.buyer ? (
              <>
                <b className="font-semibold text-zinc-950">@{row.buyer.username}</b>
                {row.buyer.name && row.buyer.name.toLowerCase() !== row.buyer.username.toLowerCase() ? (
                  <span className="text-zinc-500">{row.buyer.name}</span>
                ) : null}
                {href ? (
                  <Link href={href} title="Ficha del cliente" className="text-zinc-400 hover:text-zinc-800">
                    <UserRound className="h-3.5 w-3.5" />
                  </Link>
                ) : null}
              </>
            ) : (
              <b className="font-semibold text-zinc-950">escribió «{row.typed}»</b>
            )}
          </span>
          <span className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <StudioBadge tone={status.tone}>
              {row.status === "saved" ? <Check className="h-3 w-3" /> : row.status === "waiting" ? <Clock className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
              {status.label}
            </StudioBadge>
            <span className="text-zinc-400">
              {row.kind === "extras" ? "teléfono y colonia" : "otra dirección"} · {ago(row.at)}
              {row.buyer && row.typed && row.typed.toLowerCase() !== row.buyer.username.toLowerCase() ? ` · escribió «${row.typed}»` : ""}
            </span>
          </span>
          {row.summary ? (
            <span className="break-words text-xs text-zinc-600">
              {row.status === "review" ? <b className="font-semibold text-zinc-800">Nueva: </b> : null}
              {row.summary}
            </span>
          ) : null}
          {row.status === "review" && row.previous ? (
            <span className="break-words text-xs text-zinc-400">
              <b className="font-semibold">Antes: </b>
              {row.previous}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 pl-[46px]">
        {row.status === "review" && row.buyerKey ? (
          <StudioButton
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => run({ op: "review_ok", buyerKey: row.buyerKey }, `Dirección de @${row.buyer?.username} aceptada`)}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Aceptar
          </StudioButton>
        ) : null}
        {joining ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (username.trim()) run({ op: "link_submission", linkId: row.id, username }, `Unido con @${username.replace(/^@+/, "")}`);
            }}
            className="flex min-w-0 flex-1 items-center gap-1.5"
          >
            <StudioInput
              controlSize="sm"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
              placeholder="@usuario correcto de Palmstreet"
              autoCapitalize="off"
              className="min-w-0 flex-1"
            />
            <StudioButton type="submit" size="sm" variant="primary" disabled={busy || !username.trim()}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />} Unir
            </StudioButton>
          </form>
        ) : row.status !== "review" ? (
          <button type="button" onClick={() => setJoining(true)} className="text-xs font-medium text-zinc-400 hover:text-zinc-800">
            ¿Es otra persona? Unir con otro usuario
          </button>
        ) : null}
      </div>
    </li>
  );
}
