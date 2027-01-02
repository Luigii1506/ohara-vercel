"use client";

import { SHOP_TZ } from "@/lib/time/shopZone";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Coins,
  HandCoins,
  Crown,
  History,
  FolderOpen,
  Gift,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Package,
  Pencil,
  Sparkles,
  RefreshCw,
  Truck,
  Unlink,
  UserRound,
  UserX,
  X,
} from "lucide-react";
import MergeDrawer from "@/components/customers/MergeDrawer";
import ClueList from "@/components/customers/ClueList";
import type { Clue } from "@/lib/customers/matching";
import { CustomerLabelButton, LabelNoticeLine } from "@/components/live-stream/labels/LabelControls";
import { LabelPrinterProvider, useLabelPrinterState, type LabelPrinter } from "@/components/live-stream/labels/useLabelPrinter";
import { PalmstreetIcon, PlatformIcon, TikTokIcon } from "@/components/live-stream/PlatformIcon";
import { formatPesos } from "@/lib/debts/money";
import { LORE_KIND } from "@/components/live-assistant/shared";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Avatar } from "@/components/live-stream/ui";
import { CustomerSales } from "@/components/sales/SalesClient";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioEmpty,
  StudioIconButton,
  StudioInput,
  StudioPage,
  StudioSearchInput,
  StudioSelect,
  StudioTabs,
  StudioTextarea,
  studioButtonClass,
} from "@/components/studio/ui";
import type { CustomerProfile } from "@/lib/customers/profile";
import { coinsLabel, tipLabel } from "@/lib/customers/supportLabel";
import { birthdaySoon, MONTH_NAMES, validBirthday } from "@/lib/customers/birthday";
import { streetIncomplete } from "@/lib/shipping/address";

/**
 * Ficha del cliente (/studio/clientes/<ref>): todo de una persona en un lugar.
 * Unir, separar, VIP y notas afectan a toda la app (Ventas, fila, Envíos).
 */

type Profile = NonNullable<CustomerProfile>;
type Tab = "sales" | "support" | "history" | "chat" | "muse" | "shipping";

const TZ = SHOP_TZ;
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
  ps: { label: "Palmstreet", Icon: PalmstreetIcon, tone: "neutral" as const },
  tt: { label: "TikTok", Icon: TikTokIcon, tone: "neutral" as const },
  u: { label: "Cuenta web", Icon: UserRound, tone: "info" as const },
  g: { label: "Invitado carpeta", Icon: FolderOpen, tone: "neutral" as const },
} as const;

/** Con la impresora de etiquetas de la Zebra (mismos ajustes que la fila del live): «Etiqueta» en el encabezado. */
export default function CustomerProfileClient({ refParam }: { refParam: string }) {
  const printer = useLabelPrinterState();
  return (
    <LabelPrinterProvider value={printer}>
      <CustomerProfile refParam={refParam} printer={printer} />
    </LabelPrinterProvider>
  );
}

function CustomerProfile({ refParam, printer }: { refParam: string; printer: LabelPrinter }) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("sales");
  const [merging, setMerging] = useState(false);
  const loadedIdRef = useRef<number | null>(null);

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
      loadedIdRef.current = next.id;
      setProfile(next);
      setError(null);
      // Llegó por una cuenta ("ps:…") o un cliente ya unido: la URL queda con el id vigente.
      if (String(next.id) !== refParam) router.replace(`/studio/clientes/${next.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar");
    }
  }, [refParam, router]);

  useEffect(() => {
    // Evita doble carga cuando router.replace cambia /ps:… → /<id> del perfil recién cargado.
    if (loadedIdRef.current !== null && String(loadedIdRef.current) === refParam) return;
    load();
  }, [load, refParam]);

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
      if (json?.id && json.id !== profile.id) router.replace(`/studio/clientes/${json.id}`);
      else await load();
      return true;
    } finally {
      setBusy(false);
    }
  };

  if (notFound) {
    return (
      <StudioPage size="default">
        <StudioEmpty
          icon={UserRound}
          title="Cliente no encontrado"
          description="No encontramos una ficha con ese identificador."
          action={
            <Link href="/studio/clientes" className="text-xs font-medium text-st-ink underline underline-offset-2">
              Ver todos los clientes
            </Link>
          }
        />
      </StudioPage>
    );
  }

  return (
    <StudioPage size="default">
      <Link href="/studio/clientes" className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-st-subtle hover:text-st-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Clientes
      </Link>

      {error && (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      )}

      <LabelNoticeLine printer={printer} />

      {!profile ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="h-64 animate-pulse rounded-xl border border-st-border bg-st-surface" />
          <div className="h-80 animate-pulse rounded-xl border border-st-border bg-st-surface" />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* Columna izquierda: ficha + notas privadas */}
          <div className="flex flex-col gap-4 lg:sticky lg:top-4">
            <Hero profile={profile} busy={busy} act={act} onMerge={() => setMerging(true)} />
            <TwinsCard key={`t-${profile.id}-${profile.identities.length}`} customerId={profile.id} />
            <BirthdayCard key={`b-${profile.id}`} birthday={profile.birthday} busy={busy} act={act} />
            {profile.berries && (profile.berries.earned || profile.berries.moves.length) ? <BerriesCard berries={profile.berries} /> : null}
            {profile.debts.count ? <DebtsCard debts={profile.debts} /> : null}
            <Notes key={profile.id} initial={profile.ownerNotes ?? ""} onSave={(notes) => act({ op: "notes", notes })} />
          </div>

          {/* Columna derecha: pestañas */}
          <div className="flex min-w-0 flex-col gap-4">
            <StudioTabs
              value={tab}
              onChange={setTab}
              items={[
                { key: "sales", label: "Compras", badge: profile.stats.salesCount || undefined },
                ...(profile.support ? [{ key: "support" as const, label: "Donaciones", badge: profile.support.tips + profile.support.gifts }] : []),
                ...(profile.platformHistory ? [{ key: "history" as const, label: "Historial Palmstreet", badge: profile.platformHistory.orders }] : []),
                { key: "chat", label: "Chat", badge: profile.stats.messages ? (profile.stats.messages > 999 ? "999+" : profile.stats.messages) : undefined },
                { key: "muse", label: "Muse" },
                { key: "shipping", label: "Envío" },
              ]}
            />

            {tab === "sales" && <CustomerSales customerId={profile.id} />}
            {tab === "support" && <SupportTab profile={profile} />}
            {tab === "history" && <HistoryTab profile={profile} />}
            {tab === "chat" && <ChatTab profile={profile} />}
            {tab === "muse" && <MuseTab profile={profile} busy={busy} act={act} />}
            {tab === "shipping" && <ShippingTab profile={profile} />}
          </div>

          <MergeDrawer
            from={merging ? { id: profile.id, name: profile.name, names: profile.identities.map((i) => i.label) } : null}
            onClose={() => setMerging(false)}
            onPick={async (into) => {
              if (await act({ op: "merge", into: String(into.id) })) setMerging(false);
            }}
          />
        </div>
      )}
    </StudioPage>
  );
}

/** «Puede tener otra cuenta»: solo avisa; se compara y se une en Clientes. */
function TwinsCard({ customerId }: { customerId: number }) {
  const [twins, setTwins] = useState<{ id: number; name: string; clues: Clue[] }[]>([]);
  useEffect(() => {
    let live = true;
    fetch(`/api/admin/customers/${customerId}?twins=1`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => live && setTwins(json?.twins ?? []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [customerId]);
  if (!twins.length) return null;
  return (
    <StudioCard className="flex flex-col gap-3 p-4">
      <h3 className="text-sm font-semibold text-st-ink">Puede tener otra cuenta</h3>
      <ul className="flex flex-col gap-3">
        {twins.map((twin) => (
          <li key={twin.id} className="flex min-w-0 flex-col gap-1">
            <Link href={`/studio/clientes/${twin.id}`} className="truncate text-sm font-medium text-st-ink hover:underline">
              {twin.name}
            </Link>
            <ClueList clues={twin.clues} />
          </li>
        ))}
      </ul>
      <Link href={`/studio/clientes?misma=${customerId}`} className={studioButtonClass("secondary", "sm", "self-start")}>
        Comparar
      </Link>
    </StudioCard>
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
    <StudioCard className="overflow-hidden">
      <div className="flex items-start gap-3.5 p-4">
        <span className="relative shrink-0">
          <Avatar name={profile.name} url={profile.avatarUrl} size={52} />
          {vipActive && (
            <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-st-warn-dot ring-2 ring-st-surface">
              <Crown className="h-3.5 w-3.5 text-st-warn-ink" />
            </span>
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {editing ? (
            <form
              className="flex items-center gap-1.5"
              onSubmit={async (event) => {
                event.preventDefault();
                if (await act({ op: "rename", name })) setEditing(false);
              }}
            >
              <StudioInput
                autoFocus
                controlSize="sm"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="min-w-0 flex-1 font-semibold"
              />
              <StudioIconButton type="submit" size="sm" variant="primary" disabled={busy} aria-label="Guardar nombre">
                <Check className="h-3.5 w-3.5" />
              </StudioIconButton>
              <StudioIconButton size="sm" variant="ghost" onClick={() => setEditing(false)} aria-label="Cancelar">
                <X className="h-3.5 w-3.5" />
              </StudioIconButton>
            </form>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className="group flex min-w-0 items-center gap-1.5 text-left">
              <h2 className="truncate text-lg font-semibold tracking-tight text-st-ink">{profile.name}</h2>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-st-faint group-hover:text-st-subtle" />
            </button>
          )}
          <div className="flex flex-wrap gap-1.5">
            {profile.identities.map((identity) => {
              const meta = IDENTITY[identity.kind];
              return (
                <StudioBadge key={identity.key} tone={meta.tone}>
                  <meta.Icon className="h-3 w-3 shrink-0" />
                  <span className="max-w-[140px] truncate">
                    {identity.kind === "ps" || identity.kind === "tt" ? `@${identity.label}` : identity.webName ?? identity.label}
                  </span>
                </StudioBadge>
              );
            })}
          </div>
          <CustomerLabelButton customerId={profile.id} name={profile.name} variant="full" className="mt-0.5" />
        </div>
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <StudioIconButton size="sm" variant="ghost" aria-label="Más opciones" className="-mr-1">
              <MoreHorizontal className="h-4 w-4" />
            </StudioIconButton>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 rounded-xl border-st-border p-1.5 shadow-lg">
            <MenuButton
              onClick={() => {
                setMenuOpen(false);
                onMerge();
              }}
            >
              <Link2 className="h-4 w-4 text-st-subtle" /> Es la misma persona que…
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
                  <Unlink className="h-4 w-4 shrink-0 text-st-subtle" />
                  <span className="truncate">
                    Separar {identity.label} <span className="text-st-subtle">· {IDENTITY[identity.kind].label}</span>
                  </span>
                </MenuButton>
              ))}
          </PopoverContent>
        </Popover>
      </div>

      {/* Números */}
      <div className="grid grid-cols-2 gap-px border-t border-st-border-soft bg-st-muted">
        <Stat label="Gastado" value={mxn(profile.stats.totalMxn)} />
        <Stat label="Compras" value={String(profile.stats.salesCount)} />
        <Stat label="Por enviar" value={String(profile.stats.toShip)} tone={profile.stats.toShip ? "text-st-warn-ink" : undefined} />
        <Stat label="Mensajes" value={profile.stats.messages.toLocaleString("es-MX")} />
      </div>

      {/* VIP */}
      {profile.palmstreet && (
        <div className="flex items-center gap-3 border-t border-st-border-soft px-4 py-3">
          <Crown className={`h-4 w-4 shrink-0 ${vipActive ? "text-st-warn-ink" : "text-st-faint"}`} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-semibold text-st-ink">{vipActive ? "VIP activo" : profile.vip ? "VIP vencido" : "No es VIP"}</span>
            <span className="truncate text-[11px] text-st-subtle">
              {vipActive
                ? profile.vip?.until
                  ? `Hasta ${dateLabel(profile.vip.until)} · pasa primero en la fila`
                  : "Pasa primero en la fila de sobres"
                : "Los VIP pasan primero en la fila"}
            </span>
          </span>
          <StudioButton
            size="sm"
            variant={vipActive ? "secondary" : "primary"}
            disabled={busy}
            onClick={() => act({ op: "vip", on: !vipActive })}
          >
            {vipActive ? "Quitar VIP" : "Hacer VIP"}
          </StudioButton>
        </div>
      )}
    </StudioCard>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex flex-col bg-st-surface px-4 py-2.5">
      <span className="text-[11px] font-medium text-st-subtle">{label}</span>
      <b className={`text-base font-semibold tabular-nums ${tone ?? "text-st-ink"}`}>{value}</b>
    </div>
  );
}

function MenuButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-st-text hover:bg-st-muted"
    >
      {children}
    </button>
  );
}

// ─── Notas privadas ───────────────────────────────────────────────────────

/**
 * Cumpleaños (solo día y mes). Llega solo cuando lo dice en el chat («mi cumpleaños es el …»); aquí se corrige o se
 * pone a mano y eso manda sobre el chat. Se guarda al elegir (sin botón). Muse lo usa para felicitar.
 */
function BirthdayCard({
  birthday,
  busy,
  act,
}: {
  birthday: NonNullable<CustomerProfile>["birthday"];
  busy: boolean;
  act: (payload: Record<string, unknown>) => Promise<boolean>;
}) {
  const [day, setDay] = useState(birthday ? String(birthday.day) : "");
  const [month, setMonth] = useState(birthday ? String(birthday.month) : "");
  useEffect(() => {
    setDay(birthday ? String(birthday.day) : "");
    setMonth(birthday ? String(birthday.month) : "");
  }, [birthday]);
  const save = (d: string, m: string) => {
    if (!d || !m) return;
    if (birthday && Number(d) === birthday.day && Number(m) === birthday.month) return;
    if (!validBirthday(Number(m), Number(d))) return;
    void act({ op: "birthday", birthday: { day: Number(d), month: Number(m) } });
  };
  const soon = birthday ? birthdaySoon(birthday, new Date(), 30) : null;
  const invalid = Boolean(day && month && !validBirthday(Number(month), Number(day)));
  const said = birthday?.at
    ? new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: SHOP_TZ }).format(new Date(birthday.at)).replace(".", "")
    : null;

  return (
    <StudioCard className="flex flex-col gap-2.5 p-4">
      <span className="flex items-center justify-between gap-2 text-xs font-semibold text-st-ink">
        <span>🎂 Cumpleaños</span>
        {soon ? <StudioBadge tone={soon === "hoy" ? "success" : "info"}>{soon === "hoy" ? "¡Hoy!" : soon}</StudioBadge> : null}
      </span>
      <div className="flex items-center gap-2">
        <StudioSelect
          controlSize="sm"
          value={day}
          disabled={busy}
          aria-label="Día"
          className="w-20"
          onChange={(e) => {
            setDay(e.target.value);
            save(e.target.value, month);
          }}
        >
          <option value="">Día</option>
          {Array.from({ length: 31 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </StudioSelect>
        <StudioSelect
          controlSize="sm"
          value={month}
          disabled={busy}
          aria-label="Mes"
          className="min-w-0 flex-1"
          onChange={(e) => {
            setMonth(e.target.value);
            save(day, e.target.value);
          }}
        >
          <option value="">Mes</option>
          {MONTH_NAMES.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </StudioSelect>
        {birthday ? (
          <StudioButton size="sm" variant="ghost" disabled={busy} onClick={() => void act({ op: "birthday", birthday: null })}>
            Quitar
          </StudioButton>
        ) : null}
      </div>
      <span className="text-[11px] leading-snug text-st-subtle">
        {invalid
          ? "Esa fecha no existe."
          : birthday?.source === "chat" && birthday.text
            ? `Lo dijo en el chat${said ? ` el ${said}` : ""}: «${birthday.text}»`
            : birthday
              ? "Lo pusiste tú: el chat ya no lo cambia."
              : "Sin fecha. Se llena solo cuando escribe en el chat «mi cumpleaños es el …»."}
      </span>
    </StudioCard>
  );
}

function Notes({ initial, onSave }: { initial: string; onSave: (notes: string) => Promise<boolean> }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  useEffect(() => setValue(initial), [initial]);
  const dirty = value.trim() !== initial.trim();
  const commit = async () => {
    if (!dirty) return;
    setSaved("saving");
    setSaved((await onSave(value)) ? "saved" : "idle");
  };
  return (
    <StudioCard className="flex flex-col gap-2.5 border-st-warn-line/80 bg-st-warn-soft/40 p-4">
      <span className="flex items-center justify-between text-xs font-semibold text-st-warn-ink">
        Notas privadas
        <span className="font-normal text-st-warn-ink/70">Solo tú · Muse nunca las ve</span>
      </span>
      <StudioTextarea
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setSaved("idle");
        }}
        rows={value.split("\n").length > 2 ? 4 : 3}
        placeholder="Le gustan los Luffy alternos, paga rápido, prefiere envío a la oficina…"
        className="border-st-warn-line/80 bg-st-surface/90 focus-visible:border-st-warn-dot"
      />
      <div className="flex items-center gap-2">
        <StudioButton size="sm" variant="primary" disabled={!dirty || saved === "saving"} onClick={commit}>
          {saved === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Guardar
        </StudioButton>
        {dirty ? (
          <span className="text-xs font-medium text-st-warn-ink">Sin guardar</span>
        ) : saved === "saved" ? (
          <span className="text-xs font-medium text-st-ok-ink">Guardado</span>
        ) : null}
      </div>
    </StudioCard>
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
      const key = `${message.platform}:${message.liveId ?? dateLabel(message.at)}`;
      map.set(key, [...(map.get(key) ?? []), message]);
    }
    return Array.from(map.entries());
  }, [profile.chat, needle]);

  if (!profile.palmstreet && !profile.tiktok) {
    return (
      <StudioCard>
        <StudioEmpty icon={MessageCircle} title="Sin chat del live" description="Esta persona aún no tiene cuenta de Palmstreet ni de TikTok vinculada." />
      </StudioCard>
    );
  }
  if (!profile.chat.length) {
    return (
      <StudioCard>
        <StudioEmpty icon={MessageCircle} title="Todavía no escribe" description="Sus mensajes del chat aparecerán aquí agrupados por live." />
      </StudioCard>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <StudioSearchInput
        value={query}
        onChange={setQuery}
        onClear={() => setQuery("")}
        placeholder="Buscar en lo que ha escrito…"
      />
      {profile.stats.messages > profile.chat.length && (
        <span className="px-1 text-xs text-st-subtle">
          Últimos {profile.chat.length} de {profile.stats.messages.toLocaleString("es-MX")} mensajes
        </span>
      )}
      {groups.map(([key, messages]) => (
        <StudioCard key={key} className="overflow-hidden">
          <header className="flex items-center gap-2 border-b border-st-border-soft bg-st-hover/70 px-4 py-2 text-xs font-medium text-st-subtle">
            <PlatformIcon platform={messages[0].platform} className="h-3.5 w-3.5" />
            Live {messages[0].platform === "tiktok" ? "de TikTok " : ""}
            {dateLabel(messages[0].liveStartedAt ?? messages[0].at)}
            <span className="tabular-nums text-st-subtle">· {messages.length}</span>
          </header>
          <ul className="flex flex-col gap-1.5 px-4 py-3">
            {messages.map((message) => (
              <li key={message.id} className="flex gap-3 text-sm">
                <span className="w-10 shrink-0 pt-px text-xs tabular-nums text-st-subtle">{timeLabel(message.at)}</span>
                <span className="min-w-0 flex-1 break-words text-st-text">{message.text}</span>
              </li>
            ))}
          </ul>
        </StudioCard>
      ))}
    </div>
  );
}

// ─── Muse ─────────────────────────────────────────────────────────────────

type MuseExtra = { lore: { id: number; kind: string; title: string }[]; preview: string };

function MuseTab({
  profile,
  busy,
  act,
}: {
  profile: Profile;
  busy: boolean;
  act: (payload: Record<string, unknown>) => Promise<boolean>;
}) {
  const muse = profile.muse;
  const [notes, setNotes] = useState(muse?.ownerNotes ?? "");
  const [extra, setExtra] = useState<MuseExtra | null>(null);
  useEffect(() => setNotes(muse?.ownerNotes ?? ""), [muse?.ownerNotes]);
  // Lore donde sale y lo que recibe Muse si pregunta por esta persona.
  useEffect(() => {
    if (!muse || muse.optOut) return;
    let alive = true;
    fetch(`/api/admin/live-assistant?view=viewer&id=${muse.id}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => alive && json && setExtra({ lore: json.lore ?? [], preview: json.preview ?? "" }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [muse?.id, muse?.optOut, muse?.profiledAt]);

  if (!muse) {
    return (
      <StudioCard>
        <StudioEmpty icon={Sparkles} title="Muse aún no la conoce" description="El perfil se crea cuando esta persona escribe en el chat del live." />
      </StudioCard>
    );
  }
  if (muse.optOut) {
    return (
      <StudioCard>
        <StudioEmpty
          icon={UserX}
          title="Pidió !olvidame"
          description="Muse no guarda nada de esta persona ni ve sus mensajes. Sus compras y envíos siguen aquí."
          action={
            <StudioButton variant="secondary" size="sm" disabled={busy} onClick={() => act({ op: "muse", optOut: false })}>
              Volver a recordar
            </StudioButton>
          }
        />
      </StudioCard>
    );
  }
  const p = muse.profile;
  const notesDirty = notes.trim() !== (muse.ownerNotes ?? "").trim();
  const aliases = muse.aliases.filter((a) => a !== muse.username);
  return (
    <div className="flex flex-col gap-3">
      <StudioCard className="flex flex-col gap-3 p-4">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-st-subtle">
          <Sparkles className="h-3.5 w-3.5 text-st-subtle" /> Lo que Ohara chan sabe
        </span>
        {p?.summary ? (
          <p className="block text-sm leading-relaxed text-st-text">{p.summary}</p>
        ) : (
          <p className="block text-sm text-st-subtle">Todavía sin perfil: se arma cuando escribe lo suficiente (o al terminar el live).</p>
        )}
        {p?.vibe && <p className="block text-xs italic text-st-subtle">{p.vibe}</p>}
        <div className="grid grid-cols-3 gap-2">
          <MiniStat label="Mensajes" value={muse.messageCount.toLocaleString("es-MX")} />
          <MiniStat label="Lives" value={String(muse.livesCount)} />
          <MiniStat label="Desde" value={dateLabel(muse.firstSeenAt)} />
        </div>
        {aliases.length > 0 && <span className="text-xs text-st-subtle">Antes: {aliases.map((a) => `@${a}`).join(", ")}</span>}
      </StudioCard>

      {/* Tus notas para Muse: mandan sobre lo que arma la IA. Las notas privadas de arriba NUNCA le llegan. */}
      <StudioCard className="flex flex-col gap-2.5 p-4">
        <span className="flex items-center justify-between text-xs font-semibold text-st-text">
          Tus notas para Muse
          <span className="font-normal text-st-subtle">Muse las lee y mandan sobre la IA</span>
        </span>
        <StudioTextarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
          placeholder="Ej. es mi primo, le dicen «el Brujo», es moderador…"
        />
        <div className="flex items-center gap-2">
          <StudioButton size="sm" variant="primary" disabled={!notesDirty || busy} onClick={() => act({ op: "muse", ownerNotes: notes })}>
            <Check className="h-3.5 w-3.5" /> Guardar
          </StudioButton>
          {notesDirty && <span className="text-xs font-medium text-st-warn-ink">Sin guardar</span>}
        </div>
      </StudioCard>

      {p && (
        <StudioCard className="flex flex-col gap-4 p-4">
          <Chips label="Le gusta" items={p.likes} />
          <Chips label="Colecciona / busca" items={p.collects} tone="info" />
          <Chips label="Sus frases" items={p.catchphrases} quote tone="warning" />
          <Chips label="Para echarle carrilla" items={p.jokeMaterial} tone="warning" />
          <Chips label="Se lleva con" items={p.friends.map((f) => `@${f.replace(/^@+/, "")}`)} />
          <Chips label="No tocar" items={p.avoid} tone="danger" />
          {p.facts.length > 0 && <List label="Datos" items={p.facts.map((f) => f.text)} />}
          {p.moments.length > 0 && <List label="Momentos" items={p.moments.map((m) => m.text)} />}
          {muse.profiledAt && (
            <span className="text-[11px] text-st-subtle">Perfil armado por la IA el {dateLabel(muse.profiledAt)} con lo que escribió en el chat.</span>
          )}
        </StudioCard>
      )}

      {extra && extra.lore.length > 0 && (
        <StudioCard className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-st-subtle">Sale en el lore</span>
            <Link href="/studio/muse?tab=lore" className="text-[11px] font-medium text-st-subtle hover:text-st-ink">
              Ver lore →
            </Link>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {extra.lore.map((l) => (
              <Link
                key={l.id}
                href="/studio/muse?tab=lore"
                className={`rounded-md border px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-80 ${LORE_KIND[l.kind as keyof typeof LORE_KIND]?.tone ?? "border-st-border bg-st-hover text-st-text"}`}
              >
                {LORE_KIND[l.kind as keyof typeof LORE_KIND]?.emoji ?? "📌"} {l.title}
              </Link>
            ))}
          </div>
        </StudioCard>
      )}

      {extra?.preview && (
        <details className="rounded-xl border border-st-border bg-st-surface px-4 py-3">
          <summary className="cursor-pointer text-xs font-semibold text-st-text">Lo que recibe Muse si pregunta por @{muse.username}</summary>
          <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-st-hover p-3 font-mono text-xs text-st-text">{extra.preview}</pre>
        </details>
      )}

      <div className="flex flex-wrap gap-2">
        {p && (
          <StudioButton
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              window.confirm("¿Borrar su perfil? Se vuelve a armar desde cero en la próxima pasada.") && act({ op: "muse", resetProfile: true })
            }
          >
            <RefreshCw className="h-3.5 w-3.5" /> Rehacer perfil
          </StudioButton>
        )}
        <StudioButton
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={() =>
            window.confirm("¿Olvidar a esta persona? Se borra lo que Muse sabe y deja de ver sus mensajes. Sus compras y envíos se quedan.") &&
            act({ op: "muse", optOut: true })
          }
        >
          <UserX className="h-3.5 w-3.5" /> Olvidar (como !olvidame)
        </StudioButton>
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col rounded-lg border border-st-border/80 bg-st-hover px-3 py-2 text-center">
      <span className="text-[11px] text-st-subtle">{label}</span>
      <b className="truncate text-sm font-semibold tabular-nums text-st-ink">{value}</b>
    </div>
  );
}

function Chips({ label, items, quote, tone = "neutral" }: { label: string; items: string[]; quote?: boolean; tone?: "neutral" | "info" | "warning" | "danger" }) {
  if (!items?.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-st-subtle">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <StudioBadge key={item} tone={tone}>
            {quote ? `“${item}”` : item}
          </StudioBadge>
        ))}
      </div>
    </div>
  );
}

function List({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-st-subtle">{label}</span>
      <ul className="flex flex-col gap-1">
        {items.slice(0, 12).map((item) => (
          <li key={item} className="flex gap-2 text-sm text-st-text">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-st-faint/50" />
            <span className="min-w-0 flex-1">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Historial de Palmstreet (export de órdenes) ──────────────────────────

const ORDER_STATUS: Record<string, { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info" }> = {
  "Ready to Ship": { label: "Sin guía en Palmstreet", tone: "neutral" },
  "Label Created": { label: "Guía creada", tone: "info" },
  Delivered: { label: "Entregada", tone: "success" },
  "Ready to pickup": { label: "Para recoger", tone: "info" },
  Canceled: { label: "Cancelada", tone: "danger" },
};

/** Propinas de Palmstreet y regalos de TikTok, de todas sus cuentas. Solo informa: no cuentan como compras. */
function SupportTab({ profile }: { profile: Profile }) {
  const s = profile.support;
  const [all, setAll] = useState(false);
  if (!s) return null;
  const rows = all ? s.rows : s.rows.slice(0, 25);
  return (
    <StudioCard className="overflow-hidden">
      <div className="grid grid-cols-2 gap-px border-b border-st-border-soft bg-st-muted">
        <Stat label={`Propinas en Palmstreet · ${s.tips}`} value={tipLabel(s.tipsMxn)} />
        <Stat label={`Regalos en TikTok · ${s.gifts.toLocaleString("es-MX")}`} value={coinsLabel(s.coins)} />
      </div>
      <ul className="divide-y divide-st-border-soft">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center gap-3 px-4 py-2.5">
            <PlatformIcon platform={row.platform} className="h-4 w-4 shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex min-w-0 items-center gap-1.5 text-sm text-st-ink">
                {row.kind === "gift" ? <Gift className="h-3.5 w-3.5 shrink-0 text-st-gold-ink" /> : null}
                <span className="truncate">{row.kind === "tip" ? "Propina" : `${row.gift}${row.count > 1 ? ` ×${row.count.toLocaleString("es-MX")}` : ""}`}</span>
              </span>
              <span className="truncate text-[11px] tabular-nums text-st-subtle">
                {dateLabel(row.at)} {timeLabel(row.at)}
              </span>
            </span>
            <span className="shrink-0 text-sm font-medium tabular-nums text-st-ink">
              {row.kind === "tip" ? tipLabel(row.amountMxn) : row.coins ? coinsLabel(row.coins) : "—"}
            </span>
            {row.liveId ? (
              <Link
                href={`/studio/historial/${encodeURIComponent(row.liveId)}${row.platform === "tiktok" ? "?platform=tiktok" : ""}`}
                className="shrink-0 text-xs font-medium text-st-subtle hover:text-st-ink"
              >
                Ver live
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
      {s.rows.length > rows.length ? (
        <div className="flex items-center justify-between border-t border-st-border-soft px-4 py-2 text-[11px] text-st-subtle">
          <span>
            {rows.length} de {s.rows.length}
          </span>
          <button type="button" onClick={() => setAll(true)} className="font-medium text-st-text hover:text-st-ink">
            Ver todas
          </button>
        </div>
      ) : null}
    </StudioCard>
  );
}

function HistoryTab({ profile }: { profile: Profile }) {
  // Solo informativo: lo que dice el export de Palmstreet. Empacar/enviar sigue en Pedidos.
  const h = profile.platformHistory;
  const [all, setAll] = useState(false);
  if (!h) return null;
  const rows = all ? h.rows : h.rows.slice(0, 25);
  return (
    <StudioCard className="overflow-hidden">
      <header className="flex flex-col gap-0.5 border-b border-st-border-soft bg-st-hover/70 px-4 py-2.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-st-subtle">
          <History className="h-3.5 w-3.5 text-st-subtle" /> {h.orders} orden{h.orders === 1 ? "" : "es"} en Palmstreet
        </span>
        <span className="text-[11px] text-st-subtle tabular-nums">
          {mxn(h.listMxn)} a precio de lista · {dateLabel(h.firstAt)} – {dateLabel(h.lastAt)}
        </span>
      </header>
      <ul className="divide-y divide-st-border-soft">
        {rows.map((row) => {
          const status = row.status ? ORDER_STATUS[row.status] : null;
          return (
            <li key={`${row.orderNumber}-${row.itemTitle}`} className="flex items-center gap-3 px-4 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm text-st-ink">
                  {row.quantity > 1 ? `${row.quantity}× ` : ""}
                  {row.itemTitle || "—"}
                </span>
                <span className="truncate text-[11px] text-st-subtle tabular-nums">
                  {dateLabel(row.orderedAt)} {timeLabel(row.orderedAt)} · {row.orderNumber}
                  {row.pickup ? " · recoge" : ""}
                  {row.seenLive ? "" : " · antes de Ohara"}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-medium tabular-nums text-st-ink">{mxn(row.priceMxn * row.quantity)}</span>
                {status ? <StudioBadge tone={status.tone}>{status.label}</StudioBadge> : row.status ? <StudioBadge>{row.status}</StudioBadge> : null}
              </span>
            </li>
          );
        })}
      </ul>
      {h.rows.length > rows.length || h.orders > h.rows.length ? (
        <div className="flex items-center justify-between border-t border-st-border-soft px-4 py-2 text-[11px] text-st-subtle">
          <span>
            {rows.length} de {h.orders}
          </span>
          {h.rows.length > rows.length && (
            <button type="button" onClick={() => setAll(true)} className="font-medium text-st-text hover:text-st-ink">
              Ver todas
            </button>
          )}
        </div>
      ) : null}
    </StudioCard>
  );
}

// ─── Envío ────────────────────────────────────────────────────────────────

const SHIPMENT_STATUS: Record<string, string> = { prepared: "Preparada", opened: "Preparada (ya en J&T, sin imprimir)", created: "Guía creada", cancelled: "Cancelada" };

function ShippingTab({ profile }: { profile: Profile }) {
  // Solo informativo (decisión del dueño 2026-12-15): links, direcciones y guías se manejan en Pedidos.
  const a = profile.guideAddress;
  const ps = profile.palmstreet;
  const q = encodeURIComponent(ps?.username ?? profile.name);
  const live = profile.shipments.filter((s) => s.status !== "cancelled");
  const cancelled = profile.shipments.length - live.length;
  const missing = a
    ? [
        !/^\d{10}$/.test(a.phone ?? "") && "teléfono",
        (!a.colonia || a.coloniaOfficial === false) && "colonia",
        streetIncomplete(a.street) && "calle",
      ].filter(Boolean)
    : [];

  return (
    <div className="flex flex-col gap-3">
      <StudioCard className="flex flex-col gap-3 p-4">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-st-subtle">
          <MapPin className="h-3.5 w-3.5 text-st-subtle" /> Dirección con la que sale su guía
        </span>
        {a ? (
          <div className="flex flex-col gap-0.5 text-sm text-st-text">
            <b className="font-semibold text-st-ink">{a.recipientName}</b>
            <span>
              {a.street}
              {a.interior ? `, int. ${a.interior}` : ""}
            </span>
            <span>
              {a.colonia || "—"}, {a.city}, {a.state} · CP {a.postalCode}
            </span>
            {a.references && <span className="text-st-subtle">{a.references}</span>}
            <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-st-subtle">
              <span>Tel. {a.phone || "—"}</span>
              {a.email && <span>{a.email}</span>}
              <span>
                {a.source === "saved" ? "La que dejó por su link" : a.source === "palmstreet" ? "De su pedido en Palmstreet" : "Palmstreet + su teléfono y correo"}
              </span>
            </span>
          </div>
        ) : (
          <p className="block text-sm text-st-subtle">Todavía no tenemos su dirección.</p>
        )}
        {missing.length ? (
          <StudioBanner tone="warning">Le falta {missing.join(", ")} para la guía.</StudioBanner>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/studio/pedidos/envios?q=${q}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-st-border bg-st-surface px-3 text-xs font-medium text-st-text hover:bg-st-hover"
          >
            <MapPin className="h-3.5 w-3.5" /> Ver en Direcciones
          </Link>
          <Link
            href={`/studio/pedidos/guias?q=${q}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-st-border bg-st-surface px-3 text-xs font-medium text-st-text hover:bg-st-hover"
          >
            <Truck className="h-3.5 w-3.5" /> Ver en Envíos J&amp;T
          </Link>
        </div>
      </StudioCard>

      <StudioCard className="overflow-hidden">
        <header className="flex items-center gap-1.5 border-b border-st-border-soft bg-st-hover/70 px-4 py-2.5 text-xs font-semibold text-st-subtle">
          <Truck className="h-3.5 w-3.5 text-st-subtle" /> Guías
        </header>
        {live.length === 0 ? (
          <StudioEmpty icon={Truck} title="Sin guías todavía" description="Se arman en Pedidos → Envíos J&T." />
        ) : (
          <ul className="divide-y divide-st-border-soft">
            {live.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                <Package className="h-4 w-4 shrink-0 text-st-subtle" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-medium text-st-ink">{SHIPMENT_STATUS[s.status] ?? s.status}</span>
                  <span className="truncate text-xs text-st-subtle">
                    {dateLabel(s.createdAt)} · {s.saleKeys.length ? `${s.saleKeys.length} venta${s.saleKeys.length === 1 ? "" : "s"}` : `${s.orderIds.length} orden${s.orderIds.length === 1 ? "" : "es"}`}
                    {s.trackingNumber ? ` · guía ${s.trackingNumber}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {cancelled ? (
          <p className="border-t border-st-border-soft px-4 py-2 text-[11px] text-st-subtle">
            {cancelled} cancelada{cancelled === 1 ? "" : "s"} sin mostrar.
          </p>
        ) : null}
      </StudioCard>
    </div>
  );
}

/** Lo que debe (escribió «!debo …» en el chat). Solo informa: precio y pagada van en Studio → Pedidos → Deudas. */
function DebtsCard({ debts }: { debts: NonNullable<CustomerProfile>["debts"] }) {
  return (
    <StudioCard>
      <div className="flex items-center justify-between gap-2 border-b border-st-border-soft px-4 py-3">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-st-ink">
          <HandCoins className="h-4 w-4 text-st-gold-ink" /> Debe
        </span>
        <Link href={`/studio/pedidos/deudas?q=${encodeURIComponent(debts.name)}`} className="text-xs font-medium text-st-subtle hover:text-st-ink">
          Poner precio o cobrar
        </Link>
      </div>
      <div className="flex flex-col gap-3 px-4 py-3">
        <div className="flex items-center gap-2">
          {debts.unpriced < debts.count ? (
            <span className="mr-auto text-[26px] font-semibold leading-none tabular-nums text-st-ink">{formatPesos(debts.totalCents)}</span>
          ) : null}
          {debts.unpriced ? <StudioBadge tone="warning">{debts.unpriced} sin precio</StudioBadge> : null}
        </div>
        <ul className="flex flex-col gap-1.5">
          {debts.latest.map((debt) => (
            <li key={debt.id} className="flex items-center gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate text-st-text">{debt.text}</span>
              <span className="font-st-mono tabular-nums text-st-subtle">{debt.amountCents === null ? "Sin precio" : formatPesos(debt.amountCents)}</span>
            </li>
          ))}
        </ul>
        {debts.count > debts.latest.length ? (
          <span className="text-[11px] text-st-subtle">Y {debts.count - debts.latest.length} más</span>
        ) : null}
      </div>
    </StudioCard>
  );
}

/** Sus Berries (/perfil). Solo informa (la ficha no cambia nada): dar o quitar en Studio → Berries → Saldos. */
function BerriesCard({ berries }: { berries: NonNullable<NonNullable<CustomerProfile>["berries"]> }) {
  const fmt = (n: number) => n.toLocaleString("es-MX");
  return (
    <StudioCard>
      <div className="flex items-center justify-between gap-2 border-b border-st-border-soft px-4 py-3">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-st-ink">
          <Coins className="h-4 w-4 text-st-gold-ink" /> Berries
        </span>
        <Link href="/studio/berries/saldos" className="text-xs font-medium text-st-subtle hover:text-st-ink">
          Dar o quitar
        </Link>
      </div>
      <div className="flex flex-col gap-3 px-4 py-3">
        <div className="flex items-baseline gap-2">
          <span className="text-[26px] font-semibold leading-none tabular-nums text-st-ink">{fmt(berries.balance)}</span>
          <span className="text-xs text-st-subtle">≈ ${fmt(Math.round(berries.balance * 0.1))} MXN</span>
          {berries.pending > 0 ? (
            <StudioBadge tone="warning" className="ml-auto">
              +{fmt(berries.pending)} en camino
            </StudioBadge>
          ) : null}
        </div>
        {berries.moves.length ? (
          <ul className="flex flex-col gap-1.5">
            {berries.moves.map((move) => (
              <li key={move.id} className="flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate text-st-text">{move.label}</span>
                <span className={move.amount >= 0 ? "font-st-mono tabular-nums text-st-ok-ink" : "font-st-mono tabular-nums text-st-live-ink"}>
                  {move.amount >= 0 ? "+" : "−"}
                  {fmt(Math.abs(move.amount))}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <span className="text-[11px] text-st-subtle">Ganados en total: {fmt(berries.earned)}</span>
      </div>
    </StudioCard>
  );
}
