"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Plus, X } from "lucide-react";
import { ensurePerson, personHint, personTitle, useFindPeople } from "@/components/customers/useFindPeople";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Avatar } from "@/components/juegos/NameEntry";
import type { GuestRoomState } from "@/components/juegos/invita/useGuestRoom";
import { Button, Chip, ResponsiveModal, SearchField } from "@/components/oh";
import type { GuestRoom } from "@/lib/chests/invita";
import { GAME_KEYS, GAMES, isTableGame, levelName, levelOf, levelsOf, type GameKey, type GameLevel, type GameOptions } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Alguien elegido. `customerId: null` = solo ha entrado al live: su ficha se crea al invitarlo. */
type Pick = { key: string; customerId: number | null; name: string; label: string; avatarUrl: string | null };
/** Los de una persona van primero y aparte: son los únicos que se pueden con un solo invitado sin que él juegue. */
const GROUPS = [
  { title: { es: "Para 1 persona", en: "For 1 person" }, games: GAME_KEYS.filter((key) => !isTableGame(key)) },
  { title: { es: "Para 2 o más", en: "For 2 or more" }, games: GAME_KEYS.filter(isTableGame) },
];

/** Hacer la sala o cambiarla: qué se juega, a quién invitas y qué tan difícil. */
export function InviteModal({ open, room, state, options, onClose }: { open: boolean; /** La que ya existe (también la que acaba de terminar). */ room: GuestRoom | null; state: GuestRoomState; options: GameOptions; onClose: () => void }) {
  const { tx, lang } = useI18n();
  const { board, busy, act, error, setError } = state;
  const me = board?.me ?? null;
  const [game, setGame] = useState<GameKey>("carta");
  const [level, setLevel] = useState<GameLevel>(1);
  const [picked, setPicked] = useState<Pick[]>([]);
  const [playing, setPlaying] = useState(true);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const { people, ready, failed } = useFindPeople(query, open);

  useEffect(() => {
    if (!open) return;
    const next = room?.game ?? "carta";
    setGame(next);
    setLevel(room?.level ?? levelOf(next, options));
    setPicked((room?.seats ?? []).filter((s) => !s.me).map((s) => ({ key: `c:${s.customerId}`, customerId: s.customerId, name: s.name, label: s.name, avatarUrl: s.avatarUrl })));
    setPlaying(room && isTableGame(room.game) ? room.plays : true);
    setQuery("");
    setError(null);
    // Solo al abrirla: lo que ya eligió no se borra cuando la sala se vuelve a preguntar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { min, max } = GAMES[game].table ?? { min: 1, max: 1 };
  /** En los de una persona juega solo el invitado. */
  const joins = playing && isTableGame(game);
  const total = picked.length + (joins ? 1 : 0);
  const has = (p: { key: string; customerId: number | null }) => picked.some((x) => x.key === p.key || (p.customerId !== null && x.customerId === p.customerId));
  const problem = !picked.length
    ? tx("Elige a quién invitas", "Pick who to invite")
    : total > max
      ? max === 1
        ? tx("Este juego es para 1: deja a una persona", "This game is for 1: keep one person")
        : tx(`Este juego es para ${max}: quita a alguien`, `This game is for ${max}: remove someone`)
      : total < min
        ? tx(`Este juego es para ${min} o más`, `This game is for ${min} or more`)
        : null;

  const save = async () => {
    setSaving(true);
    try {
      const ids = await Promise.all(picked.map((p) => p.customerId ?? ensurePerson(p)));
      const editing = room && room.status === "WAITING" ? room.id : null;
      if (await act({ op: "set", id: editing, game, level, people: [...(joins && me ? [me.customerId] : []), ...ids] })) onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const found = people.filter((p) => p.customerId === null || p.customerId !== me?.customerId);
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={room?.status === "WAITING" ? tx("Cambiar la sala", "Edit the room") : tx("Invitar a jugar", "Invite to play")}
      size="lg"
      fullOnMobile
      footer={
        <div className="flex flex-col gap-2">
          {error ? (
            <p role="alert" className="text-sm font-medium text-oh-live">
              {error}
            </p>
          ) : null}
          <Button size="lg" block disabled={busy || saving || Boolean(problem) || !me} onClick={() => void save()}>
            {busy || saving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
            {problem ?? (room?.status === "WAITING" ? tx("Guardar", "Save") : tx("Crear sala", "Create room"))}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-7 pt-1">
        <Group title={tx("¿A quién invitas?", "Who are you inviting?")}>
          <SearchField ref={search} value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery("")} placeholder={tx("Buscar @usuario o nombre", "Search @username or name")} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          {query.trim().replace(/^@+/, "").length >= 2 ? (
            <ul className="flex max-h-72 flex-col overflow-y-auto rounded-oh-card border border-oh-border">
              {found.map((p) => {
                const on = has(p);
                // En los de una persona se puede elegir a otro: el botón dice que sobra alguien.
                const full = !on && max > 1 && total >= max;
                return (
                  <li key={p.key} className="border-b border-oh-border last:border-b-0">
                    <button
                      type="button"
                      disabled={full}
                      aria-pressed={on}
                      onClick={() => {
                        setPicked((now) => (on ? now.filter((x) => x.key !== p.key && (p.customerId === null || x.customerId !== p.customerId)) : [...now, { key: p.key, customerId: p.customerId, name: p.name, label: personTitle(p), avatarUrl: p.avatarUrl }]));
                        if (on) return;
                        setQuery("");
                        search.current?.focus(); // para buscar al siguiente
                      }}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none hover:bg-oh-muted focus-visible:bg-oh-muted disabled:opacity-45"
                    >
                      <Avatar name={p.name} src={p.avatarUrl} className="h-10 w-10" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[15px] font-semibold text-oh-heading">{personTitle(p)}</span>
                        <span className="truncate text-[13px] text-oh-subtle">{personHint(p)}</span>
                      </span>
                      {on ? <Check className="h-5 w-5 shrink-0 text-oh-ok" aria-hidden /> : <Plus className="h-5 w-5 shrink-0 text-oh-subtle" aria-hidden />}
                    </button>
                  </li>
                );
              })}
              {found.length ? null : (
                <li className="px-3 py-4 text-[15px] text-oh-subtle">
                  {failed ? tx("No se pudo buscar. Sigue intentando solo.", "Couldn’t search. Still trying.") : ready ? tx("No encontramos a nadie con ese nombre.", "Nobody found with that name.") : tx("Buscando…", "Searching…")}
                </li>
              )}
            </ul>
          ) : null}
          <ul className="flex flex-wrap gap-2">
            {me && isTableGame(game) ? (
              <li>
                <Chip active={playing} onClick={() => setPlaying((v) => !v)}>
                  {playing ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
                  {tx("Yo también juego", "I’m playing too")}
                </Chip>
              </li>
            ) : null}
            {picked.map((p) => (
              <li key={p.key} className="flex h-10 items-center gap-2 rounded-oh-control border border-oh-border-strong bg-oh-surface pl-1.5 text-sm font-semibold text-oh-ink">
                <Avatar name={p.name} src={p.avatarUrl} className="h-7 w-7 text-sm" />
                <span className="max-w-[180px] truncate">{p.label}</span>
                <button type="button" onClick={() => setPicked((now) => now.filter((x) => x !== p))} aria-label={tx(`Quitar a ${p.label}`, `Remove ${p.label}`)} className="grid h-10 w-9 place-items-center text-oh-subtle hover:text-oh-ink">
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </Group>
        <Group title={tx("¿Qué juegan?", "What are you playing?")}>
          <div role="radiogroup" aria-label={tx("Juego", "Game")} className="flex flex-col gap-5">
            {GROUPS.map(({ title, games }) => (
              <div key={title.es} className="flex flex-col gap-2">
                <h4 className="text-sm text-oh-subtle">{title[lang]}</h4>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {games.map((key) => (
                    <GameOption
                      key={key}
                      game={key}
                      on={key === game}
                      onPick={() => {
                        setGame(key);
                        setLevel(levelOf(key, options));
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Group>
        <Group title={tx("Dificultad", "Difficulty")}>
          <div role="radiogroup" aria-label={tx("Dificultad", "Difficulty")} className="flex flex-wrap gap-2">
            {levelsOf(game, options).map((l) => (
              <Chip key={l.value} role="radio" aria-pressed={undefined} aria-checked={l.value === level} active={l.value === level} onClick={() => setLevel(l.value)}>
                {levelName(l.value, lang)}
              </Chip>
            ))}
          </div>
        </Group>
      </div>
    </ResponsiveModal>
  );
}

function GameOption({ game, on, onPick }: { game: GameKey; on: boolean; onPick: () => void }) {
  const { tx, lang } = useI18n();
  const { name, cover, table } = GAMES[game];
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={cn("oh-press flex flex-col overflow-hidden rounded-oh-card border bg-oh-surface text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold", on ? "border-oh-primary ring-2 ring-oh-primary" : "border-oh-border hover:border-oh-heading")}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cover} alt="" width={960} height={540} loading="lazy" className="aspect-[16/9] w-full object-cover" />
      <span className="flex flex-col px-3 py-2">
        <span className="text-sm font-semibold leading-tight text-oh-heading">{name[lang]}</span>
        <span className="text-[13px] text-oh-subtle">
          {!table ? tx("Juega solo tu invitado", "Only your guest plays") : table.max === 2 ? tx("1 contra 1", "1 vs 1") : table.teams ? tx("2 contra 2", "2 vs 2") : tx(`${table.min} a ${table.max} personas`, `${table.min} to ${table.max} people`)}
        </span>
      </span>
    </button>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-[15px] font-semibold text-oh-heading">{title}</h3>
      {children}
    </section>
  );
}
