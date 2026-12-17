"use client";

import { useCallback, useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Check, Copy, Loader2, type LucideIcon } from "lucide-react";
import { STUDIO_FOCUS, studioControlClass } from "@/components/studio/ui";

/** Piezas compartidas del panel del asistente del live (/studio/muse y /studio/historial). */

// ─── Tipos de la API ───────────────────────────────────────────────────────

export type Overview = {
  config: {
    persona: string;
    defaultPersona: string;
    keyHint: string | null;
    keyAt: string | null;
    envKey: boolean;
    lastCallAt: string | null;
    lastTool: string | null;
    callCount: number;
    lastRejectAt: string | null;
    lastReject: {
      method?: string;
      ua?: string | null;
      keyHeaders?: string[];
      authScheme?: string | null;
      keyLength?: number;
      keyStart?: string | null;
      keyEnd?: string | null;
    } | null;
  };
  ai: { model: string; claude: boolean; deepseek: boolean };
  stats: { viewers: number; profiled: number; optOut: number; lore: number; digests: number; pendingProfiles: number };
  live: { liveId: string; online: boolean; startedAt: string; lastSeenAt: string; viewerCount: number | null } | null;
  memoryUpdatedAt: string | null;
  mcpUrl: string;
};

export type LoreKind = "gag" | "nickname" | "moment" | "fact";

export type Lore = {
  id: number;
  kind: LoreKind;
  title: string;
  text: string;
  usernames: string[];
  liveId: string | null;
  pinned: boolean;
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
};

export type LiveItem = {
  liveId: string;
  /** Título del live en Palmstreet (de la repetición). */
  title: string | null;
  /** Repetición: duración y respaldo en R2 (null = sin video). */
  recording: {
    durationSec: number | null;
    archived: boolean;
    archiveGb: number | null;
    archivePct: number | null;
    archiveError: string | null;
    gone: boolean;
    expiresAt: string | null;
  } | null;
  /** Ventas: resumen de Palmstreet o, para los primeros lives, el export de órdenes en su horario. */
  sales: { orders: number; mxn: number | null } | null;
  buyers: number | null;
  tipsMxn: number | null;
  /** Órdenes del live sin enviar (null = live sin órdenes nuestras, antes de conectar la extensión). */
  unshipped: number | null;
  startedAt: string;
  endedAt: string;
  online: boolean;
  chats: number;
  chatters: number;
  orders: number;
  units: number;
  topChatters: { username: string; n: number }[];
  digest: {
    summary: string;
    updatedAt: string;
    consolidatedAt: string | null;
    data: {
      now: string;
      mood: string;
      topics: string[];
      moments: { text: string; usernames: string[] }[];
      openQuestions: { username: string; question: string }[];
    };
  } | null;
  backlog: number;
};

export const LORE_KIND: Record<LoreKind, { label: string; emoji: string; tone: string }> = {
  gag: { label: "Chiste", emoji: "😂", tone: "border-amber-200 bg-amber-50 text-amber-800" },
  nickname: { label: "Apodo", emoji: "🏷️", tone: "border-sky-200 bg-sky-50 text-sky-800" },
  moment: { label: "Momento", emoji: "⭐", tone: "border-zinc-200 bg-zinc-100 text-zinc-800" },
  fact: { label: "Dato", emoji: "📌", tone: "border-emerald-200 bg-emerald-50 text-emerald-800" },
};

// ─── API ───────────────────────────────────────────────────────────────────

export async function api<T>(query: string): Promise<T> {
  const res = await fetch(`/api/admin/live-assistant?${query}`, { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);
  return data as T;
}

export async function post<T = { ok: true }>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/admin/live-assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);
  return data as T;
}

/** GET con estado de carga/error y recarga. `query` null = no cargar. */
export function useApi<T>(query: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(query));

  const reload = useCallback(async () => {
    if (!query) return;
    setLoading(true);
    try {
      setData(await api<T>(query));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}

/** Corre una acción marcando cuál está ocupada; los errores se muestran con alert. */
export function useBusy() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      window.alert((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, []);
  return { busy, run };
}

// ─── Fechas (hora de CDMX, como el stream) ─────────────────────────────────

const TZ = "America/Mexico_City";
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-MX", { timeZone: TZ, ...opts });
const dayFmt = fmt({ weekday: "short", day: "numeric", month: "short" });
const longDayFmt = fmt({ weekday: "long", day: "numeric", month: "long" });
const shortDayFmt = fmt({ day: "numeric", month: "short" });
const timeFmt = fmt({ hour: "2-digit", minute: "2-digit", hour12: false });

export const formatDay = (iso: string) => dayFmt.format(new Date(iso));
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const formatLongDay = (iso: string) => upperFirst(longDayFmt.format(new Date(iso)));
export const formatShortDay = (iso: string) => shortDayFmt.format(new Date(iso));
export const formatTime = (iso: string) => timeFmt.format(new Date(iso));

export function ago(iso: string | null | undefined) {
  if (!iso) return "nunca";
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (min < 1) return "ahorita";
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`;
  const days = Math.round(min / (24 * 60));
  if (days < 7) return `hace ${days} ${days === 1 ? "día" : "días"}`;
  return formatShortDay(iso);
}

export function duration(fromIso: string, toIso: string) {
  const min = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60000));
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} min` : `${min} min`;
}

export const number = (n: number) => n.toLocaleString("es-MX");

// ─── UI (alineado al Design System de Ohara Studio) ────────────────────────

export function Card({
  title,
  icon: Icon,
  action,
  description,
  children,
  className = "",
}: {
  title?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`flex min-w-0 flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 ${className}`}>
      {title || action ? (
        <header className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            {title ? (
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                {Icon ? <Icon className="h-4 w-4 shrink-0 text-zinc-400" /> : null}
                {title}
              </h2>
            ) : null}
            {description ? <p className="block text-xs text-zinc-500">{description}</p> : null}
          </div>
          {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

const VARIANT = {
  primary: "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800",
  soft: "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950",
  danger: "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
  success: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
  ghost: "border-transparent bg-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950",
} as const;

export function Button({
  variant = "primary",
  size = "md",
  busy = false,
  icon: Icon,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANT;
  size?: "sm" | "md";
  busy?: boolean;
  icon?: LucideIcon;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={busy || props.disabled}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${STUDIO_FOCUS} ${
        size === "sm" ? "h-8 px-2.5 text-xs" : "h-9 px-3.5 text-sm"
      } ${VARIANT[variant]} ${className}`}
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : Icon ? <Icon className="h-3.5 w-3.5" /> : null}
      {children}
    </button>
  );
}

export function IconButton({
  icon: Icon,
  label,
  tone = "default",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; tone?: "default" | "danger" | "active" }) {
  const toneClass =
    tone === "danger"
      ? "text-rose-500 hover:bg-rose-50"
      : tone === "active"
        ? "text-amber-600 hover:bg-amber-50"
        : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900";
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...props}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-40 ${STUDIO_FOCUS} ${toneClass}`}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

export function CopyButton({ text, label = "Copiar", size = "sm" }: { text: string; label?: string; size?: "sm" | "md" }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size={size}
      variant={done ? "success" : "soft"}
      icon={done ? Check : Copy}
      onClick={() =>
        navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        })
      }
    >
      {done ? "Copiado" : label}
    </Button>
  );
}

export function Chip({ children, tone = "border-zinc-200/80 bg-zinc-100 text-zinc-700", className = "" }: { children: ReactNode; tone?: string; className?: string }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 ${tone} ${className}`}>
      {children}
    </span>
  );
}

/** Etiqueta arriba, valor abajo. */
export function Stat({ label, value, hint, tone = "text-zinc-950" }: { label: string; value: ReactNode; hint?: ReactNode; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-2.5">
      <span className="text-[11px] font-medium text-zinc-500">{label}</span>
      <span className={`truncate text-base font-semibold tabular-nums leading-tight ${tone}`}>{value}</span>
      {hint ? <span className="truncate text-xs text-zinc-500">{hint}</span> : null}
    </div>
  );
}

export function Avatar({ url, name, size = 40 }: { url: string | null; name: string; size?: number }) {
  const style = { width: size, height: size };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" style={style} className="shrink-0 rounded-full bg-zinc-100 object-cover" loading="lazy" />;
  }
  return (
    <span style={{ ...style, fontSize: size * 0.4 }} className="flex shrink-0 items-center justify-center rounded-full bg-zinc-200 font-semibold text-zinc-600">
      {name.replace(/^@+/, "").slice(0, 1).toUpperCase() || "?"}
    </span>
  );
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50">
        <Icon className="h-5 w-5 text-zinc-400" />
      </span>
      <span className="mt-1 text-sm font-semibold text-zinc-900">{title}</span>
      {children ? <span className="max-w-sm text-xs text-zinc-500">{children}</span> : null}
    </div>
  );
}

export function Spinner({ label = "Cargando…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-500">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}

export function ErrorNote({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
      <span className="flex-1">{children}</span>
      {onRetry ? (
        <Button size="sm" variant="danger" onClick={onRetry}>
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}

/** Botones tipo filtro segmentado. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode }[];
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={`inline-flex h-7 items-center rounded-lg border px-2.5 text-xs font-medium transition-colors ${STUDIO_FOCUS} ${
              active
                ? "border-zinc-900 bg-zinc-900 text-white"
                : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const inputClass = studioControlClass;
export const textareaClass = `w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors hover:border-zinc-300 ${STUDIO_FOCUS}`;
