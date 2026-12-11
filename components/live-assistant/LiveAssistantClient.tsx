"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Bot,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  Search,
  Trash2,
  Tv,
  UserX,
  Users,
} from "lucide-react";

/**
 * Asistente del live (Muse / Muse Charm): conexión, cómo es el stream,
 * perfiles de la comunidad, lore, resúmenes y vista previa de lo que recibe
 * Muse. Ver lib/live-assistant/.
 */

type Overview = {
  config: {
    persona: string;
    defaultPersona: string;
    keyHint: string | null;
    keyAt: string | null;
    envKey: boolean;
    lastCallAt: string | null;
    lastTool: string | null;
    callCount: number;
  };
  ai: { model: string; claude: boolean; deepseek: boolean };
  stats: { viewers: number; profiled: number; optOut: number; lore: number; digests: number; pendingProfiles: number };
  mcpUrl: string;
};

type ViewerItem = {
  id: number;
  username: string;
  avatarUrl: string | null;
  livesCount: number;
  messageCount: number;
  lastSeenAt: string;
  optOut: boolean;
  hasNotes: boolean;
  summary: string | null;
};

type Profile = {
  summary: string;
  vibe: string;
  likes: string[];
  collects: string[];
  catchphrases: string[];
  jokeMaterial: string[];
  moments: { text: string }[];
  friends: string[];
  facts: { text: string }[];
  avoid: string[];
};

type ViewerDetail = {
  viewer: ViewerItem & { ownerNotes: string | null; aliases: string[]; profile: Profile | null; profiledAt: string | null };
  preview: string;
};

type Lore = {
  id: number;
  kind: "gag" | "nickname" | "moment" | "fact";
  title: string;
  text: string;
  usernames: string[];
  pinned: boolean;
  hidden: boolean;
  updatedAt: string;
};

type LiveDigest = {
  liveId: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  summary: string;
  consolidatedAt: string | null;
  backlog: number;
  data: { now: string; mood: string; moments: { text: string }[]; openQuestions: { username: string; question: string }[] };
};

const KIND_LABEL: Record<Lore["kind"], string> = { gag: "Chiste", nickname: "Apodo", moment: "Momento", fact: "Dato" };

const TABS = [
  { key: "muse", label: "Muse", icon: Bot },
  { key: "community", label: "Comunidad", icon: Users },
  { key: "lore", label: "Lore", icon: BookOpen },
  { key: "lives", label: "Lives", icon: Tv },
  { key: "preview", label: "Lo que ve Muse", icon: Eye },
] as const;
type Tab = (typeof TABS)[number]["key"];

const api = async <T,>(query: string): Promise<T> => {
  const res = await fetch(`/api/admin/live-assistant?${query}`, { cache: "no-store" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Error");
  return data as T;
};

const post = async <T,>(body: Record<string, unknown>): Promise<T> => {
  const res = await fetch("/api/admin/live-assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Error");
  return data as T;
};

const ago = (iso: string | null) => {
  if (!iso) return "nunca";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return "ahorita";
  if (min < 60) return `hace ${min} min`;
  if (min < 48 * 60) return `hace ${Math.round(min / 60)} h`;
  return new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
};

function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        });
      }}
      className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white"
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {done ? "Copiado" : label}
    </button>
  );
}

const card = "flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm";
const button = "flex h-10 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition disabled:opacity-50";

export default function LiveAssistantClient() {
  const [tab, setTab] = useState<Tab>("muse");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(() => {
    api<Overview>("view=overview")
      .then(setOverview)
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(loadOverview, [loadOverview]);

  return (
    <div className="mx-auto flex h-fit w-full max-w-5xl flex-col gap-4 self-start p-4 pb-24">
      <header className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <Bot className="h-7 w-7" /> Asistente del live
        </h1>
        <p className="text-sm text-slate-500">
          La memoria que Ohara arma con el chat para que Muse (tu Charm) sepa todo del live y de tu comunidad.
        </p>
        {overview ? (
          <div className="mt-1 flex flex-wrap gap-2 text-xs font-semibold text-slate-600">
            <span className="rounded-full bg-slate-100 px-2.5 py-1">{overview.stats.viewers} personas</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1">{overview.stats.profiled} con perfil</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1">{overview.stats.lore} de lore</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1">{overview.stats.digests} lives resumidos</span>
            {overview.stats.pendingProfiles ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">{overview.stats.pendingProfiles} perfiles por actualizar</span>
            ) : null}
            {overview.stats.optOut ? (
              <span className="rounded-full bg-rose-100 px-2.5 py-1 text-rose-700">{overview.stats.optOut} pidieron !olvidame</span>
            ) : null}
          </div>
        ) : null}
      </header>

      <nav className="sticky top-2 z-20 grid shrink-0 grid-cols-5 gap-1 rounded-2xl border border-slate-200 bg-white/90 p-1 shadow-sm backdrop-blur">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center text-[11px] font-bold leading-tight transition sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm ${
              tab === key ? "bg-slate-900 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" /> <span>{label}</span>
          </button>
        ))}
      </nav>

      {error ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p> : null}

      {tab === "muse" && overview ? <MuseTab overview={overview} onChanged={loadOverview} /> : null}
      {tab === "community" ? <CommunityTab /> : null}
      {tab === "lore" ? <LoreTab /> : null}
      {tab === "lives" ? <LivesTab onChanged={loadOverview} /> : null}
      {tab === "preview" ? <PreviewTab /> : null}
    </div>
  );
}

// ─── Muse: conexión + instrucciones + cómo es el stream ────────────────────

function soulText(persona: string) {
  return [
    "Te llamas Ohara chan: eres mi compa y co-host en mis lives de Ohara TCG (abro y vendo sobres y cartas de One Piece TCG en Palmstreet). Te hablo por voz mientras transmito y el chat te habla como \"Ohara chan\".",
    "",
    "Tengo conectado \"Ohara Live\". Reglas:",
    "1. Cuando te pregunte cualquier cosa del live, del chat, de alguien del chat (un @usuario o un nombre que suene a usuario), de ventas, la fila, el duelo, encuestas o la comunidad, SIEMPRE consulta primero Ohara Live sin preguntarme: live_ahora para el contexto general, quien_es para una persona, buscar_chat para algo específico, chisme para el lore, precio_carta para precios.",
    "2. Contéstame corto (1–3 frases), como amigo, en español mexicano y con humor. Estoy en vivo.",
    "3. Si te pido que le eches carrilla a alguien, que sea con cariño y usando su perfil; nunca de salud, cuerpo, religión, política, sexualidad, dinero o familia.",
    "4. No inventes: si no viene en Ohara Live, dímelo.",
    "5. Si te pregunto qué te dice el chat, revisa la sección \"Te hablan a ti\" de live_ahora y contéstales tú directo, con su @.",
    "",
    "Cómo es mi stream:",
    persona,
  ].join("\n");
}

function MuseTab({ overview, onChanged }: { overview: Overview; onChanged: () => void }) {
  const [persona, setPersona] = useState(overview.config.persona);
  const [saving, setSaving] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const effectivePersona = persona.trim() || overview.config.defaultPersona;
  const hasKey = Boolean(overview.config.keyHint || overview.config.envKey);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className={card}>
        <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
          <KeyRound className="h-5 w-5" /> 1. Conector &quot;Ohara Live&quot;
        </h2>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold uppercase text-slate-400">URL del servidor MCP</span>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-slate-100 px-2.5 py-2 text-sm">{overview.mcpUrl}</code>
            <CopyButton text={overview.mcpUrl} />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold uppercase text-slate-400">Llave (encabezado Authorization: Bearer …)</span>
          {newKey ? (
            <div className="flex flex-col gap-2 rounded-xl border-2 border-amber-300 bg-amber-50 p-3">
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all text-sm font-bold">{newKey}</code>
                <CopyButton text={newKey} />
              </div>
              <p className="text-xs font-semibold text-amber-800">
                Cópiala ahora y pégala en Muse: no se vuelve a mostrar. No la mandes por chat ni la pegues en otro lado.
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              {overview.config.keyHint
                ? `Activa (termina en …${overview.config.keyHint}, creada ${ago(overview.config.keyAt)}).`
                : overview.config.envKey
                  ? "Usando LIVE_ASSISTANT_KEY de las variables de entorno."
                  : "Todavía no hay llave."}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                run("rotate", async () => {
                  if (hasKey && !window.confirm("¿Crear una llave nueva? La anterior deja de funcionar y tendrás que actualizarla en Muse.")) return;
                  const { key } = await post<{ key: string }>({ op: "rotate_key" });
                  setNewKey(key);
                  onChanged();
                })
              }
              className={`${button} bg-slate-900 text-white`}
            >
              {busy === "rotate" ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              {hasKey ? "Crear llave nueva" : "Crear llave"}
            </button>
            {overview.config.keyHint ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  run("revoke", async () => {
                    if (!window.confirm("¿Revocar la llave? Muse ya no podrá leer Ohara Live.")) return;
                    await post({ op: "revoke_key" });
                    setNewKey(null);
                    onChanged();
                  })
                }
                className={`${button} bg-rose-50 text-rose-700`}
              >
                Revocar
              </button>
            ) : null}
          </div>
        </div>
        <p className="text-sm text-slate-600">
          Último uso de Muse: <b>{ago(overview.config.lastCallAt)}</b>
          {overview.config.lastTool ? ` (${overview.config.lastTool})` : ""} · {overview.config.callCount} llamadas en total.
        </p>
        <p className="text-xs text-slate-500">
          IA de la memoria: {overview.ai.model} {overview.ai.claude ? "✅" : "❌ falta la llave de Claude"} · respaldo DeepSeek{" "}
          {overview.ai.deepseek ? "✅" : "—"}
        </p>
      </section>

      <section className={card}>
        <h2 className="text-base font-black text-slate-900">2. Agrégalo en Muse</h2>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-slate-700">
          <li>
            En la app de Muse escríbele:{" "}
            <i>
              &quot;Crea un conector personalizado llamado Ohara Live con el servidor MCP {overview.mcpUrl}. Usa autenticación con
              llave en el encabezado Authorization: Bearer.&quot;
            </i>
          </li>
          <li>Cuando te pida la llave, pégala en la ventana segura que abre (no en el chat).</li>
          <li>Cuando pregunte por permisos, elige &quot;Permitir siempre&quot; (solo lee, no cambia nada).</li>
          <li>
            En Muse → Identidad → personalidad / memoria, pega el texto de abajo (paso 3).
          </li>
          <li>
            En Muse → Ajustes → Controles de datos, apaga &quot;mejorar la IA&quot; (son nombres de tu comunidad).
          </li>
          <li>
            Prueba con el Charm (mantén presionado el botón, no el modo continuo): <i>&quot;¿qué onda con el chat?&quot;</i>,{" "}
            <i>&quot;¿quién es nosoyyo? échale carrilla&quot;</i>, <i>&quot;¿alguien me preguntó algo?&quot;</i>. Arriba verás &quot;Último uso de
            Muse&quot; cambiar.
          </li>
        </ol>
      </section>

      <section className={card}>
        <div className="flex items-center gap-2">
          <h2 className="mr-auto text-base font-black text-slate-900">3. Personalidad para Muse</h2>
          <CopyButton text={soulText(effectivePersona)} label="Copiar texto" />
        </div>
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
          {soulText(effectivePersona)}
        </pre>
      </section>

      <section className={card}>
        <h2 className="text-base font-black text-slate-900">Cómo es tu stream</h2>
        <p className="text-sm text-slate-500">
          Tu humor, tus reglas, apodos, quiénes son tus moderadores, cómo vendes… Esto va en cada respuesta de Ohara Live y en el texto de
          arriba.
        </p>
        <textarea
          value={persona}
          onChange={(e) => setPersona(e.target.value)}
          placeholder={overview.config.defaultPersona}
          rows={8}
          className="w-full rounded-xl border border-slate-200 p-3 text-sm"
        />
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await post({ op: "save_persona", persona });
              onChanged();
            } finally {
              setSaving(false);
            }
          }}
          className={`${button} self-start bg-slate-900 text-white`}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar
        </button>
      </section>
    </div>
  );
}

// ─── Comunidad ─────────────────────────────────────────────────────────────

function CommunityTab() {
  const [q, setQ] = useState("");
  const [viewers, setViewers] = useState<ViewerItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);

  const load = useCallback(async (query: string) => {
    setLoading(true);
    try {
      const data = await api<{ viewers: ViewerItem[] }>(`view=viewers&q=${encodeURIComponent(query)}`);
      setViewers(data.viewers);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => load(q), 250);
    return () => window.clearTimeout(t);
  }, [q, load]);

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <section className={card}>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar @usuario" className="h-10 flex-1 bg-transparent text-sm outline-none" />
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : null}
        </label>
        <ul className="flex max-h-[70vh] flex-col gap-1 overflow-y-auto">
          {viewers.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => setSelected(v.id)}
                className={`flex w-full items-start gap-2 rounded-xl p-2 text-left transition ${selected === v.id ? "bg-slate-900 text-white" : "hover:bg-slate-50"}`}
              >
                {v.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-black text-slate-500">
                    {v.username.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="flex min-w-0 flex-col">
                  <span className="flex items-center gap-1.5 text-sm font-bold">
                    @{v.username}
                    {v.optOut ? <UserX className="h-3.5 w-3.5 text-rose-500" /> : null}
                  </span>
                  <span className={`text-xs ${selected === v.id ? "text-slate-300" : "text-slate-500"}`}>
                    {v.livesCount} lives · {v.messageCount} msgs · {ago(v.lastSeenAt)}
                  </span>
                  <span className={`line-clamp-2 text-xs ${selected === v.id ? "text-slate-200" : "text-slate-600"}`}>
                    {v.optOut ? "Pidió !olvidame" : v.summary ?? "Sin perfil todavía"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      {selected ? <ViewerPanel id={selected} onChanged={() => load(q)} /> : (
        <section className={`${card} items-center justify-center text-sm text-slate-400`}>Elige a alguien</section>
      )}
    </div>
  );
}

function ViewerPanel({ id, onChanged }: { id: number; onChanged: () => void }) {
  const [detail, setDetail] = useState<ViewerDetail | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await api<ViewerDetail>(`view=viewer&id=${id}`);
    setDetail(data);
    setNotes(data.viewer.ownerNotes ?? "");
  }, [id]);
  useEffect(() => {
    setDetail(null);
    load();
  }, [load]);

  const act = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    try {
      await post({ op: "viewer", id, ...body });
      await load();
      onChanged();
    } finally {
      setBusy(null);
    }
  };

  if (!detail) return <section className={`${card} items-center`}><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></section>;
  const { viewer } = detail;
  const p = viewer.profile;
  const list = (label: string, items: string[] | undefined) =>
    items?.length ? (
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-bold uppercase text-slate-400">{label}</span>
        <span className="text-sm text-slate-700">{items.join(" · ")}</span>
      </div>
    ) : null;

  return (
    <section className={card}>
      <div className="flex flex-col">
        <h2 className="text-lg font-black text-slate-900">@{viewer.username}</h2>
        <span className="text-xs text-slate-500">
          {viewer.livesCount} lives · {viewer.messageCount} mensajes · perfil {viewer.profiledAt ? ago(viewer.profiledAt) : "pendiente"}
          {viewer.aliases.length > 1 ? ` · también: ${viewer.aliases.filter((a) => a !== viewer.username).join(", ")}` : ""}
        </span>
      </div>

      {viewer.optOut ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
          Pidió que no lo recuerden: Muse no ve su perfil ni sus mensajes.
        </p>
      ) : p ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-slate-800">{p.summary}</p>
          {p.vibe ? <p className="text-sm italic text-slate-500">{p.vibe}</p> : null}
          {list("Le gusta", p.likes)}
          {list("Colecciona / busca", p.collects)}
          {list("Sus frases", p.catchphrases)}
          {list("Carrilla", p.jokeMaterial)}
          {list("Momentos", p.moments.map((m) => m.text))}
          {list("Datos", p.facts.map((f) => f.text))}
          {list("Se lleva con", p.friends.map((f) => `@${f}`))}
          {list("No tocar", p.avoid)}
        </div>
      ) : (
        <p className="text-sm text-slate-400">Sin perfil todavía (se arma en la próxima pasada).</p>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-xs font-bold uppercase text-slate-400">Tus notas (mandan sobre la IA)</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Ej. es mi primo, le dicen 'el Brujo', es moderador…"
          className="w-full rounded-xl border border-slate-200 p-2 text-sm"
        />
        <button type="button" disabled={busy !== null} onClick={() => act("notes", { ownerNotes: notes })} className={`${button} self-start bg-slate-900 text-white`}>
          {busy === "notes" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar notas
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => window.confirm("¿Borrar su perfil? Se vuelve a armar desde cero en la próxima pasada.") && act("reset", { resetProfile: true })}
          className={`${button} bg-slate-100 text-slate-700`}
        >
          <RefreshCw className="h-4 w-4" /> Rehacer perfil
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() =>
            viewer.optOut ? act("optout", { optOut: false }) : window.confirm("¿Olvidar a esta persona? Se borra su perfil y Muse deja de ver sus mensajes.") && act("optout", { optOut: true })
          }
          className={`${button} ${viewer.optOut ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
        >
          <UserX className="h-4 w-4" /> {viewer.optOut ? "Volver a recordar" : "Olvidar"}
        </button>
      </div>

      <details className="rounded-xl bg-slate-50 p-3">
        <summary className="cursor-pointer text-sm font-bold text-slate-700">Lo que recibe Muse con quien_es</summary>
        <pre className="mt-2 whitespace-pre-wrap text-xs text-slate-700">{detail.preview}</pre>
      </details>
    </section>
  );
}

// ─── Lore ──────────────────────────────────────────────────────────────────

function LoreTab() {
  const [lore, setLore] = useState<Lore[]>([]);
  const [form, setForm] = useState({ kind: "gag" as Lore["kind"], title: "", text: "", usernames: "" });
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await api<{ lore: Lore[] }>("view=lore");
    setLore(data.lore);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    try {
      await post(body);
      await load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className={card}>
        <h2 className="text-base font-black text-slate-900">Agregar al lore</h2>
        <div className="flex flex-wrap gap-2">
          <select
            value={form.kind}
            onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as Lore["kind"] }))}
            className="h-10 rounded-xl border border-slate-200 px-2 text-sm"
          >
            {Object.entries(KIND_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <input
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Título (ej. El aguacate de Ozen)"
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
          />
        </div>
        <textarea
          value={form.text}
          onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
          rows={2}
          placeholder="De qué se trata, en 1–2 frases"
          className="w-full rounded-xl border border-slate-200 p-2 text-sm"
        />
        <div className="flex flex-wrap gap-2">
          <input
            value={form.usernames}
            onChange={(e) => setForm((f) => ({ ...f, usernames: e.target.value }))}
            placeholder="@usuarios (opcional)"
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <button
            type="button"
            disabled={busy !== null || !form.title.trim() || !form.text.trim()}
            onClick={() => act("add", { op: "lore_save", ...form }).then(() => setForm((f) => ({ ...f, title: "", text: "", usernames: "" })))}
            className={`${button} bg-slate-900 text-white`}
          >
            {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Agregar
          </button>
        </div>
        <p className="text-xs text-slate-500">Lo que agregas tú queda fijado: siempre se le manda a Muse y la IA no lo cambia.</p>
      </section>

      <section className={card}>
        <h2 className="text-base font-black text-slate-900">Lore de la comunidad ({lore.filter((l) => !l.hidden).length})</h2>
        {!lore.length ? <p className="text-sm text-slate-400">Todavía nada: se arma solo al terminar cada live.</p> : null}
        <ul className="flex flex-col gap-2">
          {lore.map((l) => (
            <li key={l.id} className={`flex items-start gap-2 rounded-xl border border-slate-100 p-3 ${l.hidden ? "opacity-50" : ""}`}>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{KIND_LABEL[l.kind] ?? l.kind}</span>
                  {l.title}
                  {l.pinned ? <Pin className="h-3.5 w-3.5 text-amber-500" /> : null}
                </span>
                <span className="text-sm text-slate-700">{l.text}</span>
                {l.usernames.length ? <span className="text-xs text-slate-500">{l.usernames.map((u) => `@${u}`).join(" ")}</span> : null}
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" title={l.pinned ? "Desfijar" : "Fijar"} disabled={busy !== null} onClick={() => act(`pin${l.id}`, { op: "lore_save", id: l.id, flagsOnly: true, pinned: !l.pinned })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                  {l.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                </button>
                <button type="button" title={l.hidden ? "Mostrar" : "Ocultar"} disabled={busy !== null} onClick={() => act(`hide${l.id}`, { op: "lore_save", id: l.id, flagsOnly: true, hidden: !l.hidden })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                  {l.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
                <button type="button" title="Borrar" disabled={busy !== null} onClick={() => window.confirm("¿Borrar esto del lore?") && act(`del${l.id}`, { op: "lore_delete", id: l.id })} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

// ─── Lives ─────────────────────────────────────────────────────────────────

function LivesTab({ onChanged }: { onChanged: () => void }) {
  const [lives, setLives] = useState<LiveDigest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await api<{ lives: LiveDigest[] }>("view=lives");
    setLives(data.lives);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setReport(null);
    try {
      const data = await post<{ report: unknown }>({ op: "run", ...body });
      setReport(JSON.stringify(data.report, null, 2));
      await load();
      onChanged();
    } catch (e) {
      setReport((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className={card}>
        <p className="text-sm text-slate-600">
          Se actualiza solo cada minuto (cron): en vivo, el resumen y los perfiles de quien escribe; al terminar un live, su resumen
          completo, todos los perfiles y el lore. Estos botones lo corren ya.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy !== null} onClick={() => run("now", { what: "now" })} className={`${button} bg-slate-900 text-white`}>
            {busy === "now" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Procesar ahora
          </button>
          <button type="button" disabled={busy !== null} onClick={() => run("profiles", { what: "profiles" })} className={`${button} bg-slate-100 text-slate-700`}>
            {busy === "profiles" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />} Actualizar perfiles
          </button>
        </div>
        {report ? <pre className="max-h-60 overflow-auto rounded-xl bg-slate-50 p-3 text-xs">{report}</pre> : null}
      </section>
      {lives.map((live) => (
        <section key={live.liveId} className={card}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-auto text-base font-black text-slate-900">
              {new Date(live.createdAt).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" })}
              <span className="ml-2 text-xs font-semibold text-slate-400">{live.messageCount} mensajes</span>
            </h3>
            {live.consolidatedAt ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">Terminado</span>
            ) : (
              <button type="button" disabled={busy !== null} onClick={() => run(`finish${live.liveId}`, { what: "finish", liveId: live.liveId })} className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">
                {busy === `finish${live.liveId}` ? "…" : "Terminar ahora"}
              </button>
            )}
            {live.backlog ? <span className="text-xs font-semibold text-amber-700">{live.backlog} sin resumir</span> : null}
          </div>
          <p className="whitespace-pre-wrap text-sm text-slate-700">{live.summary || "Sin resumen todavía."}</p>
          {live.data.moments.length ? (
            <ul className="list-disc pl-5 text-sm text-slate-600">
              {live.data.moments.slice(-6).map((m, i) => (
                <li key={i}>{m.text}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </div>
  );
}

// ─── Vista previa ──────────────────────────────────────────────────────────

function PreviewTab() {
  const [tool, setTool] = useState("live_ahora");
  const [arg, setArg] = useState("");
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const needsArg = tool !== "live_ahora";

  const run = async () => {
    setLoading(true);
    try {
      const data = await api<{ text: string; chars: number }>(`view=preview&tool=${tool}&arg=${encodeURIComponent(arg)}`);
      setText(`${data.text}\n\n— ${data.chars} caracteres`);
    } catch (e) {
      setText((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className={card}>
      <p className="text-sm text-slate-600">Exactamente lo que recibe Muse cuando llama a cada herramienta.</p>
      <div className="flex flex-wrap gap-2">
        <select value={tool} onChange={(e) => setTool(e.target.value)} className="h-10 rounded-xl border border-slate-200 px-2 text-sm">
          <option value="live_ahora">live_ahora</option>
          <option value="quien_es">quien_es</option>
          <option value="chisme">chisme</option>
          <option value="precio_carta">precio_carta</option>
        </select>
        {needsArg ? (
          <input
            value={arg}
            onChange={(e) => setArg(e.target.value)}
            placeholder={tool === "quien_es" ? "usuario (como lo dirías)" : tool === "precio_carta" ? "carta o código" : "tema (opcional)"}
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
          />
        ) : null}
        <button type="button" disabled={loading} onClick={run} className={`${button} bg-slate-900 text-white`}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Ver
        </button>
      </div>
      {text ? <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs text-slate-800">{text}</pre> : null}
    </section>
  );
}
