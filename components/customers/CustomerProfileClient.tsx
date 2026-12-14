"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  FolderOpen,
  Link2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Package,
  Pencil,
  Radio,
  Search,
  Sparkles,
  Truck,
  Unlink,
  UserRound,
  X,
} from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Avatar } from "@/components/live-stream/ui";
import { CustomerSales } from "@/components/sales/SalesClient";
import type { CustomerListItem, CustomerProfile } from "@/lib/customers/profile";

/**
 * Ficha del cliente (/admin/clientes/<ref>): todo de una persona en un lugar.
 * Unir, separar, VIP y notas afectan a toda la app (Ventas, fila, Envíos).
 */

type Profile = NonNullable<CustomerProfile>;
type Tab = "sales" | "chat" | "muse" | "shipping";

const TZ = "America/Mexico_City";
const mxn = (value: number) => `$${Math.round(value).toLocaleString("es-MX")}`;
const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
const timeLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

const IDENTITY = {
  ps: { label: "Palmstreet", Icon: Radio, tone: "bg-rose-50 text-rose-700 ring-rose-100" },
  u: { label: "Cuenta web", Icon: UserRound, tone: "bg-sky-50 text-sky-700 ring-sky-100" },
  g: { label: "Invitado carpeta", Icon: FolderOpen, tone: "bg-slate-100 text-slate-600 ring-slate-200" },
} as const;

export default function CustomerProfileClient({ refParam }: { refParam: string }) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("sales");
  const [merging, setMerging] = useState(false);

  const load = useCallback(async () => {
    try {
      // ?name= (desde la carpeta): nombre para un cliente que se crea al abrir su ficha.
      const name = new URLSearchParams(window.location.search).get("name");
      const res = await fetch(
        `/api/admin/customers/${encodeURIComponent(refParam)}${name ? `?name=${encodeURIComponent(name)}` : ""}`,
        { cache: "no-store" }
      );
      const json = await res.json().catch(() => null);
      if (res.status === 404) return setNotFound(true);
      if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      const next = json.profile as Profile;
      setProfile(next);
      setError(null);
      // Llegó por una cuenta ("ps:…") o un cliente ya unido: la URL queda con el id vigente.
      if (String(next.id) !== refParam) router.replace(`/admin/clientes/${next.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar");
    }
  }, [refParam, router]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (payload: Record<string, unknown>) => {
    if (!profile) return false;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/customers/${profile.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? `HTTP ${res.status}`);
        return false;
      }
      if (json?.id && json.id !== profile.id) router.replace(`/admin/clientes/${json.id}`);
      else await load();
      return true;
    } finally {
      setBusy(false);
    }
  };

  if (notFound) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 px-4 py-20 text-center">
        <p className="text-slate-500">No encontramos a este cliente.</p>
        <Link href="/admin/clientes" className="text-sm font-semibold text-slate-900 underline">
          Ver todos los clientes
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 pb-24 pt-4 sm:px-4 [&>*]:shrink-0">
      <Link href="/admin/clientes" className="flex w-fit items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Clientes
      </Link>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700 ring-1 ring-red-100">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!profile ? (
        <div className="flex flex-col gap-3">
          <div className="h-44 animate-pulse rounded-3xl bg-white/70" />
          <div className="h-24 animate-pulse rounded-3xl bg-white/70" />
        </div>
      ) : (
        <>
          <Hero profile={profile} busy={busy} act={act} onMerge={() => setMerging(true)} />
          <Notes key={profile.id} initial={profile.ownerNotes ?? ""} onSave={(notes) => act({ op: "notes", notes })} />

          <div className="sticky top-0 z-10 -mx-3 bg-slate-50/90 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4">
            <div className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-200/60 p-1">
              {(
                [
                  ["sales", "Compras", profile.stats.salesCount],
                  ["chat", "Chat", profile.stats.messages],
                  ["muse", "Muse", null],
                  ["shipping", "Envío", null],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`flex h-9 items-center justify-center gap-1 rounded-xl text-sm font-semibold transition ${
                    tab === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                  }`}
                >
                  {label}
                  {count ? <span className="text-xs font-normal text-slate-400">{count > 999 ? "999+" : count}</span> : null}
                </button>
              ))}
            </div>
          </div>

          {tab === "sales" && <CustomerSales customerId={profile.id} onChange={load} />}
          {tab === "chat" && <ChatTab profile={profile} />}
          {tab === "muse" && <MuseTab profile={profile} />}
          {tab === "shipping" && <ShippingTab profile={profile} onError={setError} />}

          <MergeDrawer
            open={merging}
            from={profile}
            onClose={() => setMerging(false)}
            onPick={async (into) => {
              if (await act({ op: "merge", into: String(into.id) })) setMerging(false);
            }}
          />
        </>
      )}
    </div>
  );
}

// ─── Encabezado ───────────────────────────────────────────────────────────

function Hero({
  profile,
  busy,
  act,
  onMerge,
}: {
  profile: Profile;
  busy: boolean;
  act: (payload: Record<string, unknown>) => Promise<boolean>;
  onMerge: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile.name);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setName(profile.name), [profile.name]);
  const vipActive = profile.vip?.active ?? false;

  return (
    <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5">
      <div className="flex items-start gap-4 px-5 pb-4 pt-5">
        <span className="relative">
          <Avatar name={profile.name} url={profile.avatarUrl} size={64} />
          {vipActive && (
            <span className="absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full bg-amber-400 ring-[3px] ring-white">
              <Crown className="h-4 w-4 text-amber-950" />
            </span>
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {editing ? (
            <form
              className="flex gap-2"
              onSubmit={async (event) => {
                event.preventDefault();
                if (await act({ op: "rename", name })) setEditing(false);
              }}
            >
              <input
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-lg font-bold"
              />
              <button type="submit" disabled={busy} aria-label="Guardar nombre" className="grid h-10 w-10 place-items-center rounded-xl bg-slate-900 text-white">
                <Check className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => setEditing(false)} aria-label="Cancelar" className="px-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className="group flex min-w-0 items-center gap-2 text-left">
              <h1 className="truncate text-2xl font-black tracking-tight text-slate-900">{profile.name}</h1>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-slate-500" />
            </button>
          )}
          <div className="flex flex-wrap gap-1.5">
            {profile.identities.map((identity) => {
              const meta = IDENTITY[identity.kind];
              return (
                <span key={identity.key} className={`flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${meta.tone}`}>
                  <meta.Icon className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {identity.kind === "ps" ? `@${identity.label}` : identity.webName ?? identity.label}
                  </span>
                  <span className="shrink-0 opacity-60">· {meta.label}</span>
                </span>
              );
            })}
          </div>
        </div>
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <button type="button" aria-label="Más opciones" className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100">
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 rounded-2xl p-1.5">
            <MenuButton
              onClick={() => {
                setMenuOpen(false);
                onMerge();
              }}
            >
              <Link2 className="h-4 w-4 text-slate-400" /> Es la misma persona que…
            </MenuButton>
            {profile.identities.length > 1 &&
              profile.identities.map((identity) => (
                <MenuButton
                  key={identity.key}
                  onClick={() => {
                    setMenuOpen(false);
                    act({ op: "split", key: identity.key });
                  }}
                >
                  <Unlink className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate">
                    Separar {identity.label} <span className="text-slate-400">· {IDENTITY[identity.kind].label}</span>
                  </span>
                </MenuButton>
              ))}
          </PopoverContent>
        </Popover>
      </div>

      {/* Números */}
      <div className="grid grid-cols-2 gap-px border-t border-slate-100 bg-slate-100 sm:grid-cols-4">
        <Stat label="Gastado" value={mxn(profile.stats.totalMxn)} />
        <Stat label="Compras" value={String(profile.stats.salesCount)} />
        <Stat label="Por enviar" value={String(profile.stats.toShip)} tone={profile.stats.toShip ? "text-amber-600" : undefined} />
        <Stat label="Mensajes" value={profile.stats.messages.toLocaleString("es-MX")} />
      </div>

      {/* VIP */}
      {profile.palmstreet && (
        <div className="flex items-center gap-3 border-t border-slate-100 px-5 py-3">
          <Crown className={`h-4 w-4 shrink-0 ${vipActive ? "text-amber-500" : "text-slate-300"}`} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-semibold text-slate-800">{vipActive ? "VIP" : profile.vip ? "VIP vencido" : "No es VIP"}</span>
            <span className="truncate text-xs text-slate-400">
              {vipActive
                ? profile.vip?.until
                  ? `Hasta ${dateLabel(profile.vip.until)} · pasa primero en la fila`
                  : "Pasa primero en la fila de sobres"
                : "Los VIP pasan primero en la fila"}
            </span>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => act({ op: "vip", on: !vipActive })}
            className={`h-9 shrink-0 rounded-full px-4 text-sm font-bold transition disabled:opacity-40 ${
              vipActive ? "bg-white text-slate-600 ring-1 ring-slate-200" : "bg-amber-400 text-amber-950"
            }`}
          >
            {vipActive ? "Quitar VIP" : "Hacer VIP"}
          </button>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex flex-col bg-white px-5 py-3">
      <span className="text-xs text-slate-400">{label}</span>
      <b className={`text-lg tabular-nums ${tone ?? "text-slate-900"}`}>{value}</b>
    </div>
  );
}

function MenuButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
    >
      {children}
    </button>
  );
}

// ─── Notas privadas ───────────────────────────────────────────────────────

function Notes({ initial, onSave }: { initial: string; onSave: (notes: string) => Promise<boolean> }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  const dirty = value.trim() !== initial.trim();
  return (
    <section className="flex flex-col gap-1.5 rounded-3xl bg-amber-50/60 px-4 py-3 ring-1 ring-amber-100">
      <span className="flex items-center justify-between text-xs font-semibold text-amber-800">
        Notas privadas
        <span className="font-normal text-amber-700/70">
          {saved === "saving" ? "Guardando…" : saved === "saved" && !dirty ? "Guardado" : "Solo tú las ves"}
        </span>
      </span>
      <textarea
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setSaved("idle");
        }}
        onBlur={async () => {
          if (!dirty) return;
          setSaved("saving");
          setSaved((await onSave(value)) ? "saved" : "idle");
        }}
        rows={value.split("\n").length > 2 ? 4 : 2}
        placeholder="Le gustan los Luffy alternos, paga rápido, prefiere envío a la oficina…"
        className="w-full resize-none bg-transparent text-sm text-slate-800 outline-none placeholder:text-amber-900/30"
      />
    </section>
  );
}

// ─── Chat ─────────────────────────────────────────────────────────────────

function ChatTab({ profile }: { profile: Profile }) {
  const [query, setQuery] = useState("");
  const needle = norm(query.trim());
  const groups = useMemo(() => {
    const list = profile.chat.filter((m) => !needle || norm(m.text ?? "").includes(needle));
    const map = new Map<string, typeof list>();
    for (const message of list) {
      const key = message.liveId ?? dateLabel(message.at);
      map.set(key, [...(map.get(key) ?? []), message]);
    }
    return Array.from(map.entries());
  }, [profile.chat, needle]);

  if (!profile.palmstreet) return <Empty>Sin cuenta de Palmstreet: no hay chat del live.</Empty>;
  if (!profile.chat.length) return <Empty>Todavía no escribe en el chat.</Empty>;

  return (
    <div className="flex flex-col gap-3">
      <label className="flex h-11 items-center gap-2 rounded-2xl bg-white px-4 shadow-sm ring-1 ring-slate-900/5">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar en lo que ha escrito…"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
        />
      </label>
      {profile.stats.messages > profile.chat.length && (
        <span className="px-1 text-xs text-slate-400">
          Últimos {profile.chat.length} de {profile.stats.messages.toLocaleString("es-MX")} mensajes
        </span>
      )}
      {groups.map(([key, messages]) => (
        <section key={key} className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5">
          <header className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-xs font-semibold text-slate-500">
            <Radio className="h-3.5 w-3.5 text-rose-400" />
            Live {dateLabel(messages[0].liveStartedAt ?? messages[0].at)}
            <span className="font-normal text-slate-400">· {messages.length}</span>
          </header>
          <ul className="flex flex-col gap-1 px-4 py-2.5">
            {messages.map((message) => (
              <li key={message.id} className="flex gap-3 text-sm">
                <span className="w-10 shrink-0 pt-px text-xs tabular-nums text-slate-400">{timeLabel(message.at)}</span>
                <span className="min-w-0 flex-1 break-words text-slate-800">{message.text}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ─── Muse ─────────────────────────────────────────────────────────────────

function MuseTab({ profile }: { profile: Profile }) {
  const muse = profile.muse;
  if (!muse) return <Empty>Muse aún no la conoce (no ha escrito en el chat).</Empty>;
  if (muse.optOut) {
    return (
      <Empty>
        Pidió <b>!olvidame</b>: Muse no guarda nada de esta persona. Sus compras y envíos siguen aquí.
      </Empty>
    );
  }
  const p = muse.profile;
  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-3 rounded-3xl bg-gradient-to-br from-violet-50 to-white px-5 py-4 ring-1 ring-violet-100">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-violet-700">
          <Sparkles className="h-3.5 w-3.5" /> Lo que Ohara chan sabe
        </span>
        {p?.summary ? (
          <p className="text-[15px] leading-relaxed text-slate-800">{p.summary}</p>
        ) : (
          <p className="text-sm text-slate-500">Todavía sin perfil: se arma cuando escribe más en el chat.</p>
        )}
        {p?.vibe && <p className="text-sm text-slate-500">{p.vibe}</p>}
        <div className="grid grid-cols-3 gap-2 text-center">
          <MiniStat label="Mensajes" value={muse.messageCount.toLocaleString("es-MX")} />
          <MiniStat label="Lives" value={String(muse.livesCount)} />
          <MiniStat label="Desde" value={dateLabel(muse.firstSeenAt)} />
        </div>
      </section>

      {p && (
        <section className="flex flex-col gap-4 rounded-3xl bg-white px-5 py-4 shadow-sm ring-1 ring-slate-900/5">
          <Chips label="Le gusta" items={p.likes} />
          <Chips label="Colecciona" items={p.collects} />
          <Chips label="Frases" items={p.catchphrases} quote />
          <Chips label="Para la carrilla" items={p.jokeMaterial} />
          <Chips label="Se lleva con" items={p.friends.map((f) => `@${f.replace(/^@+/, "")}`)} />
          <Chips label="No tocar" items={p.avoid} tone="bg-red-50 text-red-700" />
          {p.facts.length > 0 && <List label="Datos" items={p.facts.map((f) => f.text)} />}
          {p.moments.length > 0 && <List label="Momentos" items={p.moments.map((m) => m.text)} />}
        </section>
      )}

      {muse.ownerNotes && (
        <section className="flex flex-col gap-1 rounded-3xl bg-white px-5 py-4 shadow-sm ring-1 ring-slate-900/5">
          <span className="text-xs font-semibold text-slate-500">Tus notas para Muse</span>
          <p className="whitespace-pre-wrap text-sm text-slate-800">{muse.ownerNotes}</p>
        </section>
      )}
      <Link
        href="/admin/live-assistant?tab=community"
        className="w-fit px-1 text-xs font-semibold text-violet-700 hover:underline"
      >
        Editar lo que sabe Muse en Comunidad →
      </Link>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col rounded-2xl bg-white/80 px-2 py-2 ring-1 ring-violet-100">
      <span className="text-[11px] text-slate-400">{label}</span>
      <b className="truncate text-sm text-slate-800">{value}</b>
    </div>
  );
}

function Chips({ label, items, quote, tone }: { label: string; items: string[]; quote?: boolean; tone?: string }) {
  if (!items?.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span key={item} className={`rounded-full px-2.5 py-1 text-xs ${tone ?? "bg-slate-100 text-slate-700"}`}>
            {quote ? `“${item}”` : item}
          </span>
        ))}
      </div>
    </div>
  );
}

function List({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      <ul className="flex flex-col gap-1">
        {items.slice(0, 12).map((item) => (
          <li key={item} className="flex gap-2 text-sm text-slate-700">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-300" />
            <span className="min-w-0 flex-1">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Envío ────────────────────────────────────────────────────────────────

const SHIPMENT_STATUS: Record<string, string> = { opened: "En J&T (sin confirmar)", created: "Guía creada", cancelled: "Cancelada" };

function ShippingTab({ profile, onError }: { profile: Profile; onError: (message: string) => void }) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const a = profile.address;

  const copyLink = async () => {
    if (!profile.palmstreet) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/shipping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "link", userId: profile.palmstreet.userId, username: profile.palmstreet.username }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      setLink(json.url);
      await navigator.clipboard?.writeText(json.url).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo crear el link");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-3 rounded-3xl bg-white px-5 py-4 shadow-sm ring-1 ring-slate-900/5">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <MapPin className="h-3.5 w-3.5" /> Dirección para la guía
        </span>
        {a ? (
          <div className="flex flex-col gap-0.5 text-sm text-slate-800">
            <b className="text-base">{a.recipientName}</b>
            <span>
              {a.street}
              {a.interior ? `, int. ${a.interior}` : ""}
            </span>
            <span>
              {a.colonia}, {a.city}, {a.state} · CP {a.postalCode}
            </span>
            {a.references && <span className="text-slate-500">{a.references}</span>}
            <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
              <span>Tel. {a.phone}</span>
              {a.email && <span>{a.email}</span>}
              <span>
                {a.verifiedBy === "owner" ? "La escribiste tú" : a.verifiedBy === "chat" ? "Confirmada por chat" : "Por su link"} ·{" "}
                {dateLabel(a.updatedAt)}
              </span>
            </span>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Todavía no deja su dirección.</p>
        )}
        {profile.palmstreet ? (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={copyLink}
              className="flex h-10 w-fit items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Link copiado" : a ? "Copiar link para cambiarla" : "Copiar link para pedirla"}
            </button>
            {link && <span className="break-all text-xs text-slate-400">{link}</span>}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Los envíos con link son para compradores de Palmstreet.</p>
        )}
      </section>

      <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5">
        <header className="flex items-center gap-1.5 border-b border-slate-100 px-5 py-2.5 text-xs font-semibold text-slate-500">
          <Truck className="h-3.5 w-3.5" /> Guías
        </header>
        {profile.shipments.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-500">Sin guías todavía. Se arman en Live Desk → Envíos.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {profile.shipments.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                <Package className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-semibold text-slate-800">{SHIPMENT_STATUS[s.status] ?? s.status}</span>
                  <span className="truncate text-xs text-slate-400">
                    {dateLabel(s.createdAt)} · {s.orderIds.length} orden{s.orderIds.length === 1 ? "" : "es"}
                    {s.trackingNumber ? ` · guía ${s.trackingNumber}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex flex-col items-center gap-2 rounded-3xl bg-white px-6 py-10 text-center text-sm text-slate-500 ring-1 ring-slate-900/5">
      <MessageCircle className="h-5 w-5 text-slate-300" />
      <span>{children}</span>
    </p>
  );
}

// ─── Unir ─────────────────────────────────────────────────────────────────

function MergeDrawer({
  open,
  from,
  onClose,
  onPick,
}: {
  open: boolean;
  from: Profile;
  onClose: () => void;
  onPick: (into: CustomerListItem) => void;
}) {
  const [all, setAll] = useState<CustomerListItem[] | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!open || all) return;
    fetch("/api/admin/customers", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => setAll(json.customers ?? []))
      .catch(() => setAll([]));
  }, [open, all]);
  useEffect(() => setQuery(""), [open]);

  const needle = norm(query.trim().replace(/^@+/, ""));
  const myNames = new Set([from.name, ...from.identities.map((i) => i.label)].map((n) => norm(n)));
  const options = (all ?? [])
    .filter((c) => c.id !== from.id)
    .filter((c) => !needle || norm([c.name, ...c.identities.map((i) => i.label)].join(" ")).includes(needle))
    .sort((a, b) => {
      const same = (c: CustomerListItem) => [c.name, ...c.identities.map((i) => i.label)].some((n) => myNames.has(norm(n)));
      return Number(same(b)) - Number(same(a));
    })
    .slice(0, 60);

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg" maxHeight="85vh">
      <div className="flex max-h-[calc(85dvh-2.25rem)] flex-col md:max-h-[calc(80vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2">
          <div className="flex min-w-0 flex-col">
            <h2 className="text-lg font-black text-slate-900">¿Quién más es {from.name}?</h2>
            <span className="text-xs text-slate-500">Compras, chat, VIP y dirección se juntan en toda la app. Se puede separar después.</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="shrink-0 px-5 pb-2">
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar cliente…"
            className="h-11 w-full rounded-xl bg-slate-100 px-4 text-sm outline-none placeholder:text-slate-400"
          />
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto px-3 pb-3">
          {!all && <li className="px-2 py-6 text-center text-sm text-slate-400">Cargando…</li>}
          {options.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onPick(c)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-slate-50">
                <Avatar name={c.name} url={c.avatarUrl} size={32} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-sm text-slate-900">{c.name}</b>
                  <span className="truncate text-xs text-slate-400">
                    {c.identities.map((i) => `${IDENTITY[i.kind].label}${i.kind === "ps" ? ` @${i.label}` : ""}`).join(" · ")}
                    {c.stats.salesCount ? ` · ${c.stats.salesCount} compras` : ""}
                  </span>
                </span>
                <Link2 className="h-4 w-4 shrink-0 text-slate-300" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </BaseDrawer>
  );
}
