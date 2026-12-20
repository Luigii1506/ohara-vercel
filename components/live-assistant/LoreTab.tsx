"use client";

import { useMemo, useState } from "react";
import { BookOpen, Check, Eye, EyeOff, Pencil, Pin, PinOff, Plus, Search, Trash2, X } from "lucide-react";
import {
  Button,
  Card,
  Chip,
  Empty,
  ErrorNote,
  IconButton,
  inputClass,
  LORE_KIND,
  post,
  Segmented,
  Spinner,
  textareaClass,
  useApi,
  useBusy,
  type Lore,
  type LoreKind,
} from "./shared";

/** Mismo limpiado que lib/live-assistant/lore.ts (cleanLoreText) para lo ya guardado. */
const cleanText = (text: string) =>
  text.replace(/\s*\(\s*(?:#?\d+[\s,;y]*)*\)/g, "").replace(/\s*#\d{2,}/g, "").replace(/\s{2,}/g, " ").trim();

type Draft = { kind: LoreKind; title: string; text: string; usernames: string };
const EMPTY: Draft = { kind: "gag", title: "", text: "", usernames: "" };
type KindFilter = "all" | LoreKind;

export default function LoreTab({ onChanged }: { onChanged: () => void }) {
  const lore = useApi<{ lore: Lore[] }>("view=lore");
  const { busy, run } = useBusy();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [showHidden, setShowHidden] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);

  const all = useMemo(() => lore.data?.lore ?? [], [lore.data]);
  const visible = all.filter((l) => !l.hidden);
  const hiddenCount = all.length - visible.length;

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/^@+/, "");
    return all.filter(
      (l) =>
        (showHidden || !l.hidden) &&
        (kind === "all" || l.kind === kind) &&
        (!needle || `${l.title} ${l.text} ${l.usernames.join(" ")}`.toLowerCase().includes(needle))
    );
  }, [all, q, kind, showHidden]);

  const save = (key: string, body: Record<string, unknown>) =>
    run(key, async () => {
      await post(body);
      await lore.reload();
      onChanged();
    });

  const count = (k: LoreKind) => visible.filter((l) => l.kind === k).length;

  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Lore de la comunidad"
        icon={BookOpen}
        description="Chistes recurrentes, apodos y momentos. Se arma solo al terminar cada live; lo que tú agregas o fijas, la IA no lo cambia. Oculta lo que no quieras que Muse use."
        action={
          !adding ? (
            <Button size="sm" icon={Plus} onClick={() => setAdding(true)}>
              Agregar
            </Button>
          ) : null
        }
      >
        {adding ? (
          <LoreForm
            busy={busy === "add"}
            onCancel={() => setAdding(false)}
            onSave={(draft) =>
              save("add", { op: "lore_save", ...draft }).then(() => setAdding(false))
            }
          />
        ) : null}

        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-st-subtle" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en el lore o @usuario" className={`${inputClass} pl-9`} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: "all", label: `Todo · ${visible.length}` },
              ...(Object.keys(LORE_KIND) as LoreKind[]).map((k) => ({ value: k, label: `${LORE_KIND[k].emoji} ${LORE_KIND[k].label} · ${count(k)}` })),
            ]}
          />
          {hiddenCount ? (
            <button
              type="button"
              onClick={() => setShowHidden((v) => !v)}
              className="ml-auto flex items-center gap-1 text-xs font-medium text-st-subtle hover:text-st-ink"
            >
              {showHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showHidden ? "Esconder ocultos" : `Ver ocultos (${hiddenCount})`}
            </button>
          ) : null}
        </div>
      </Card>

      {lore.error ? <ErrorNote onRetry={lore.reload}>{lore.error}</ErrorNote> : null}
      {lore.loading && !lore.data ? <Spinner /> : null}
      {lore.data && !items.length ? (
        <Card>
          <Empty icon={BookOpen} title={all.length ? "Nada con ese filtro" : "Todavía no hay lore"}>
            {all.length ? null : "Se arma solo al terminar cada live."}
          </Empty>
        </Card>
      ) : null}

      <ul className="grid gap-3 md:grid-cols-2">
        {items.map((l) =>
          editing === l.id ? (
            <li key={l.id} className="rounded-xl border border-st-subtle/40 bg-st-surface p-4 md:col-span-2">
              <LoreForm
                initial={{ kind: l.kind, title: l.title, text: l.text, usernames: l.usernames.join(" ") }}
                busy={busy === `edit${l.id}`}
                onCancel={() => setEditing(null)}
                onSave={(draft) => save(`edit${l.id}`, { op: "lore_save", id: l.id, ...draft, pinned: true }).then(() => setEditing(null))}
              />
            </li>
          ) : (
            <li
              key={l.id}
              className={`flex flex-col gap-2 rounded-xl border bg-st-surface p-4 transition-colors ${
                l.hidden ? "border-dashed border-st-subtle/40 opacity-60" : l.pinned ? "border-st-warn-line" : "border-st-border"
              }`}
            >
              <div className="flex items-start gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Chip tone={LORE_KIND[l.kind]?.tone}>
                      {LORE_KIND[l.kind]?.emoji} {LORE_KIND[l.kind]?.label ?? l.kind}
                    </Chip>
                    {l.pinned ? (
                      <Chip tone="border-st-warn-line bg-st-warn-soft text-st-warn-ink">
                        <Pin className="h-3 w-3" /> Fijado
                      </Chip>
                    ) : null}
                    {l.hidden ? <Chip tone="border-st-border bg-st-muted text-st-subtle">Oculto</Chip> : null}
                  </div>
                  <h3 className="text-sm font-semibold text-st-ink">{l.title}</h3>
                </div>
                <div className="-mr-1 -mt-1 flex shrink-0">
                  <IconButton icon={Pencil} label="Editar" disabled={busy !== null} onClick={() => setEditing(l.id)} />
                  <IconButton
                    icon={l.pinned ? PinOff : Pin}
                    label={l.pinned ? "Desfijar" : "Fijar (la IA no lo cambia)"}
                    tone={l.pinned ? "active" : "default"}
                    disabled={busy !== null}
                    onClick={() => save(`pin${l.id}`, { op: "lore_save", id: l.id, flagsOnly: true, pinned: !l.pinned })}
                  />
                  <IconButton
                    icon={l.hidden ? Eye : EyeOff}
                    label={l.hidden ? "Mostrar a Muse" : "Ocultar a Muse"}
                    disabled={busy !== null}
                    onClick={() => save(`hide${l.id}`, { op: "lore_save", id: l.id, flagsOnly: true, hidden: !l.hidden })}
                  />
                  <IconButton
                    icon={Trash2}
                    label="Borrar"
                    tone="danger"
                    disabled={busy !== null}
                    onClick={() => window.confirm(`¿Borrar "${l.title}" del lore?`) && save(`del${l.id}`, { op: "lore_delete", id: l.id })}
                  />
                </div>
              </div>
              <p className="block text-sm leading-relaxed text-st-text">{cleanText(l.text)}</p>
              {l.usernames.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {l.usernames.map((u) => (
                    <button key={u} type="button" onClick={() => setQ(u)} className="text-xs font-medium text-st-subtle hover:text-st-ink">
                      @{u}
                    </button>
                  ))}
                </div>
              ) : null}
            </li>
          )
        )}
      </ul>
    </div>
  );
}

function LoreForm({
  initial = EMPTY,
  busy,
  onSave,
  onCancel,
}: {
  initial?: Draft;
  busy: boolean;
  onSave: (draft: Draft) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const valid = draft.title.trim() && draft.text.trim();

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-st-border bg-st-hover p-3.5">
      <Segmented
        value={draft.kind}
        onChange={(kind) => set({ kind })}
        options={(Object.keys(LORE_KIND) as LoreKind[]).map((k) => ({ value: k, label: `${LORE_KIND[k].emoji} ${LORE_KIND[k].label}` }))}
      />
      <input value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="Título (ej. El aguacate de Ozen)" className={inputClass} />
      <textarea value={draft.text} onChange={(e) => set({ text: e.target.value })} rows={3} placeholder="De qué se trata, en 1–2 frases" className={textareaClass} />
      <input value={draft.usernames} onChange={(e) => set({ usernames: e.target.value })} placeholder="@usuarios involucrados (opcional)" className={inputClass} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={Check} busy={busy} disabled={!valid} onClick={() => onSave(draft)}>
          Guardar
        </Button>
        <Button size="sm" variant="ghost" icon={X} onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
