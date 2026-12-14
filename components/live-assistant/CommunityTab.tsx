"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Ban, Check, MessageSquare, NotebookPen, RefreshCw, Search, ShoppingBag, UserCheck, UserX, Users } from "lucide-react";
import Link from "next/link";
import { customerHref } from "@/lib/customers/links";
import {
  ago,
  Avatar,
  Button,
  Card,
  Chip,
  Empty,
  ErrorNote,
  formatShortDay,
  inputClass,
  LORE_KIND,
  number,
  post,
  Segmented,
  Spinner,
  Stat,
  textareaClass,
  useApi,
  useBusy,
  type ViewerDetail,
  type ViewerItem,
} from "./shared";

type Sort = "active" | "recent" | "loyal" | "new";
type Filter = "all" | "notes" | "noprofile" | "optout";

const SORTS: { value: Sort; label: string }[] = [
  { value: "active", label: "Más mensajes" },
  { value: "recent", label: "Vistos hace poco" },
  { value: "loyal", label: "Más lives" },
  { value: "new", label: "Nuevos" },
];

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "notes", label: "Con tus notas" },
  { value: "noprofile", label: "Sin perfil" },
  { value: "optout", label: "!olvidame" },
];

export default function CommunityTab() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState<Sort>("active");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(q.trim()), 250);
    return () => window.clearTimeout(t);
  }, [q]);

  const list = useApi<{ viewers: ViewerItem[]; total: number }>(
    `view=viewers&q=${encodeURIComponent(debounced)}&sort=${sort}&filter=${filter}`
  );
  const viewers = list.data?.viewers ?? [];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      {/* Lista (en celular se oculta al abrir a alguien) */}
      <section className={`${selected ? "hidden lg:flex" : "flex"} min-w-0 flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4`}>
        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar @usuario" className={`${inputClass} pl-9`} />
        </label>
        <div className="flex flex-col gap-2">
          <Segmented value={filter} onChange={setFilter} options={FILTERS} />
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">
              {list.data ? `${number(list.data.total)} ${list.data.total === 1 ? "persona" : "personas"}` : "…"}
            </span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="ml-auto h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-700"
              aria-label="Ordenar"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {list.error ? <ErrorNote onRetry={list.reload}>{list.error}</ErrorNote> : null}
        {list.loading && !list.data ? <Spinner /> : null}
        {list.data && !viewers.length ? <Empty icon={Users} title="Nadie con ese filtro" /> : null}

        <ul className={`-mx-1 flex flex-col gap-0.5 lg:max-h-[calc(100vh-260px)] lg:overflow-y-auto ${list.loading ? "opacity-60" : ""}`}>
          {viewers.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => setSelected(v.id)}
                className={`flex w-full items-start gap-3 rounded-2xl p-2.5 text-left transition ${
                  selected === v.id ? "bg-slate-900 text-white" : "hover:bg-slate-50"
                }`}
              >
                <Avatar url={v.avatarUrl} name={v.username} size={40} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold">@{v.username}</span>
                    {v.hasNotes ? <NotebookPen className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label="Tiene tus notas" /> : null}
                    {v.optOut ? <Ban className="h-3.5 w-3.5 shrink-0 text-rose-500" aria-label="Pidió !olvidame" /> : null}
                  </span>
                  <span className={`line-clamp-2 text-xs ${selected === v.id ? "text-slate-200" : "text-slate-600"}`}>
                    {v.optOut ? "Pidió !olvidame" : v.summary ?? "Sin perfil todavía"}
                  </span>
                  <span className={`text-[11px] ${selected === v.id ? "text-slate-400" : "text-slate-400"}`}>
                    {number(v.messageCount)} msgs · {v.livesCount} {v.livesCount === 1 ? "live" : "lives"} · {ago(v.lastSeenAt)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {selected ? (
        <ViewerPanel key={selected} id={selected} onBack={() => setSelected(null)} onChanged={list.reload} />
      ) : (
        <Card className="hidden lg:flex">
          <Empty icon={Users} title="Elige a alguien">
            Ve su perfil, lo que escribe, lo que ha comprado y lo que Muse sabe de esa persona.
          </Empty>
        </Card>
      )}
    </div>
  );
}

function Section({ label, children, tone }: { label: string; children: ReactNode; tone?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className={`text-[11px] font-bold uppercase tracking-wide ${tone ?? "text-slate-400"}`}>{label}</span>
      {children}
    </div>
  );
}

function ChipList({ items, tone, quote = false }: { items: string[]; tone?: string; quote?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item, i) => (
        <Chip key={i} tone={tone}>
          {quote ? `“${item}”` : item}
        </Chip>
      ))}
    </div>
  );
}

function BulletList({ items, tone = "bg-slate-50 text-slate-700" }: { items: string[]; tone?: string }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item, i) => (
        <li key={i} className={`rounded-xl px-3 py-2 text-sm ${tone}`}>
          {item}
        </li>
      ))}
    </ul>
  );
}

function ViewerPanel({ id, onBack, onChanged }: { id: number; onBack: () => void; onChanged: () => void }) {
  const detail = useApi<ViewerDetail>(`view=viewer&id=${id}`);
  const [notes, setNotes] = useState("");
  const { busy, run } = useBusy();

  useEffect(() => {
    if (detail.data) setNotes(detail.data.viewer.ownerNotes ?? "");
  }, [detail.data]);

  // En celular, al abrir a alguien se sube al inicio de la ficha.
  useEffect(() => {
    if (window.innerWidth < 1024) document.getElementById("viewer-panel")?.scrollIntoView({ block: "start" });
  }, [id]);

  const act = (key: string, body: Record<string, unknown>) =>
    run(key, async () => {
      await post({ op: "viewer", id, ...body });
      await detail.reload();
      onChanged();
    });

  const back = (
    <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={onBack} className="self-start lg:hidden">
      Volver a la lista
    </Button>
  );

  if (detail.error) return <div className="flex flex-col gap-2">{back}<ErrorNote onRetry={detail.reload}>{detail.error}</ErrorNote></div>;
  if (!detail.data) return <Card>{back}<Spinner /></Card>;

  const { viewer, messages, purchases, lore } = detail.data;
  const p = viewer.profile;
  const notesDirty = notes.trim() !== (viewer.ownerNotes ?? "").trim();
  const aliases = viewer.aliases.filter((a) => a !== viewer.username);

  return (
    <section id="viewer-panel" className="flex min-w-0 scroll-mt-20 flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      {back}
      <header className="flex items-center gap-3">
        <Avatar url={viewer.avatarUrl} name={viewer.username} size={56} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="flex min-w-0 items-center gap-2">
            <span className="truncate text-xl font-black text-slate-900">@{viewer.username}</span>
            {viewer.viewerKey && (
              <Link
                href={customerHref(`ps:${viewer.viewerKey}`)}
                className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200"
              >
                Ficha del cliente
              </Link>
            )}
          </h2>
          <span className="text-xs text-slate-500">
            Desde {formatShortDay(viewer.firstSeenAt)} · visto {ago(viewer.lastSeenAt)}
            {aliases.length ? ` · antes: ${aliases.map((a) => `@${a}`).join(", ")}` : ""}
          </span>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Mensajes" value={number(viewer.messageCount)} />
        <Stat label="Lives" value={viewer.livesCount} />
        <Stat label="Compras" value={purchases.orders} hint={purchases.units !== purchases.orders ? `${purchases.units} artículos` : undefined} />
      </div>

      {viewer.optOut ? (
        <div className="flex items-start gap-2 rounded-2xl bg-rose-50 p-3 text-sm text-rose-800">
          <Ban className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Pidió que no lo recuerden (!olvidame): no tiene perfil y Muse no ve sus mensajes. Si escribe !recuerdame vuelve a contar.</span>
        </div>
      ) : p ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1 rounded-2xl bg-slate-50 p-3">
            <p className="text-sm leading-relaxed text-slate-800">{p.summary}</p>
            {p.vibe ? <p className="text-sm italic text-slate-500">{p.vibe}</p> : null}
          </div>
          {p.likes.length ? (
            <Section label="Le gusta">
              <ChipList items={p.likes} />
            </Section>
          ) : null}
          {p.collects.length ? (
            <Section label="Colecciona / busca">
              <ChipList items={p.collects} tone="bg-sky-50 text-sky-800" />
            </Section>
          ) : null}
          {p.catchphrases.length ? (
            <Section label="Sus frases">
              <ChipList items={p.catchphrases} tone="bg-amber-50 text-amber-900" quote />
            </Section>
          ) : null}
          {p.jokeMaterial.length ? (
            <Section label="Para echarle carrilla">
              <BulletList items={p.jokeMaterial} tone="bg-amber-50 text-amber-900" />
            </Section>
          ) : null}
          {p.moments.length ? (
            <Section label="Momentos">
              <BulletList items={p.moments.map((m) => m.text)} tone="bg-violet-50 text-violet-900" />
            </Section>
          ) : null}
          {p.facts.length ? (
            <Section label="Datos">
              <BulletList items={p.facts.map((f) => f.text)} />
            </Section>
          ) : null}
          {p.friends.length ? (
            <Section label="Se lleva con">
              <ChipList items={p.friends.map((f) => `@${f}`)} />
            </Section>
          ) : null}
          {p.avoid.length ? (
            <Section label="No tocar" tone="text-rose-500">
              <ChipList items={p.avoid} tone="bg-rose-50 text-rose-700" />
            </Section>
          ) : null}
          <span className="text-[11px] text-slate-400">Perfil armado por la IA {ago(viewer.profiledAt)} con lo que escribió en el chat.</span>
        </div>
      ) : (
        <p className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-500">Sin perfil todavía: se arma cuando escribe lo suficiente (o al terminar el live).</p>
      )}

      <Section label="Tus notas · mandan sobre la IA">
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Ej. es mi primo, le dicen 'el Brujo', es moderador…"
          className={textareaClass}
        />
        <div className="flex items-center gap-2">
          <Button size="sm" icon={Check} busy={busy === "notes"} disabled={!notesDirty || busy !== null} onClick={() => act("notes", { ownerNotes: notes })}>
            Guardar notas
          </Button>
          {notesDirty ? <span className="text-xs font-semibold text-amber-600">Sin guardar</span> : null}
        </div>
      </Section>

      {purchases.orders ? (
        <Section label={`Compras · última ${ago(purchases.lastAt)}`}>
          <div className="flex items-start gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900">
            <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {purchases.orders} órdenes en {purchases.lives} {purchases.lives === 1 ? "live" : "lives"}. Lo último: {purchases.recent.join(" · ")}
            </span>
          </div>
        </Section>
      ) : null}

      {lore.length ? (
        <Section label="Sale en el lore">
          <div className="flex flex-wrap gap-1.5">
            {lore.map((l) => (
              <Chip key={l.id} tone={LORE_KIND[l.kind]?.tone}>
                {LORE_KIND[l.kind]?.emoji} {l.title}
              </Chip>
            ))}
          </div>
        </Section>
      ) : null}

      {messages.length ? (
        <Section label="Lo último que escribió">
          <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto rounded-2xl bg-slate-50 p-2">
            {messages.map((m) => (
              <li key={m.id} className="flex gap-2 rounded-xl px-2 py-1.5 text-sm">
                <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
                <span className="min-w-0 flex-1 break-words text-slate-700">{m.text}</span>
                <span className="shrink-0 text-[11px] text-slate-400">{ago(m.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        {!viewer.optOut ? (
          <Button
            variant="soft"
            size="sm"
            icon={RefreshCw}
            busy={busy === "reset"}
            disabled={busy !== null}
            onClick={() => window.confirm("¿Borrar su perfil? Se vuelve a armar desde cero en la próxima pasada.") && act("reset", { resetProfile: true })}
          >
            Rehacer perfil
          </Button>
        ) : null}
        <Button
          variant={viewer.optOut ? "success" : "danger"}
          size="sm"
          icon={viewer.optOut ? UserCheck : UserX}
          busy={busy === "optout"}
          disabled={busy !== null}
          onClick={() =>
            viewer.optOut
              ? act("optout", { optOut: false })
              : window.confirm("¿Olvidar a esta persona? Se borra su perfil y Muse deja de ver sus mensajes.") && act("optout", { optOut: true })
          }
        >
          {viewer.optOut ? "Volver a recordar" : "Olvidar"}
        </Button>
      </div>

      <details className="group rounded-2xl bg-slate-50 p-3">
        <summary className="cursor-pointer text-sm font-bold text-slate-700">Lo que recibe Muse si pregunta por @{viewer.username}</summary>
        <pre className="mt-2 whitespace-pre-wrap break-words text-xs text-slate-700">{detail.data.preview}</pre>
      </details>
    </section>
  );
}
