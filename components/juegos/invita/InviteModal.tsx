"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Crown, Loader2, Plus, X } from "lucide-react";
import { ensurePerson, personHint, personTitle, useFindPeople } from "@/components/customers/useFindPeople";
import { useI18n } from "@/components/i18n/I18nProvider";
import { GameRules, Group, type Rules } from "@/components/juegos/GameRules";
import { Avatar } from "@/components/juegos/NameEntry";
import type { GuestRoomState } from "@/components/juegos/invita/useGuestRoom";
import { Button, Chip, ResponsiveModal, SearchField } from "@/components/oh";
import type { GuestRoom } from "@/lib/chests/invita";
import { COMPU, GAME_KEYS, GAMES, bossName, bossesIn, isBossGame, isTableGame, levelOf, optionsOfMesa, type GameKey, type GameOptions } from "@/lib/chests/rules";

/** Alguien elegido. `customerId: null` = solo ha entrado al live: su ficha se crea al invitarlo. */
type Pick = { key: string; customerId: number | null; name: string; label: string; avatarUrl: string | null };
/** Los de una persona van primero y aparte: son los únicos que se pueden con un solo invitado sin que él juegue. */
const GROUPS = [
  { title: { es: "Para 1 persona", en: "For 1 person" }, games: GAME_KEYS.filter((key) => !isTableGame(key)) },
  { title: { es: "Para 2 o más", en: "For 2 or more" }, games: GAME_KEYS.filter(isTableGame) },
];

/** La segunda computadora, si los dos Kizarus son computadoras. */
const OTHER = "compu2";
/** Los que caben en el juego de más gente. */
const MOST = Math.max(...GAME_KEYS.map((key) => GAMES[key].table?.max ?? 1));

/** Hacer la sala o cambiarla: a quién invitas, qué se juega y con qué reglas (todas las de ese juego, `GameRules`). */
export function InviteModal({ open, room, state, options, onClose }: { open: boolean; /** La que ya existe (también la que acaba de terminar). */ room: GuestRoom | null; state: GuestRoomState; options: GameOptions; onClose: () => void }) {
  const { tx, lang } = useI18n();
  const { board, busy, act, error, setError } = state;
  const me = board?.me ?? null;
  /** null = eligiendo: se ven todos. Ya elegido queda solo ese, con sus reglas abajo (son 29: quedaban fuera de la vista). */
  const [game, setGame] = useState<GameKey | null>(null);
  const [rules, setRules] = useState<Rules>({ level: null, own: {} });
  const [picked, setPicked] = useState<Pick[]>([]);
  const [playing, setPlaying] = useState(true);
  const [bots, setBots] = useState(0);
  /** Uno contra todos: a quién escogió de jefe («yo» = el admin, `COMPU` = una computadora); vacío = como estaba. */
  const [chosen, setChosen] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  /** Los que ya estaban al abrirla: quien entre con el link mientras tanto no se pierde al guardar. */
  const [seen, setSeen] = useState<number[]>([]);
  const search = useRef<HTMLInputElement>(null);
  const which = useRef<HTMLDivElement>(null);
  const { people, ready, failed } = useFindPeople(query, open);

  useEffect(() => {
    if (!open) return;
    // «Otro juego» y una sala nueva empiezan eligiendo.
    const now = room?.status === "WAITING" ? room : null;
    setGame(now?.game ?? null);
    setRules({ level: now?.level ?? null, own: now?.own ?? {} });
    setPicked((room?.seats ?? []).filter((s) => !s.me && s.customerId !== null).map((s) => ({ key: `c:${s.customerId}`, customerId: s.customerId, name: s.name, label: s.name, avatarUrl: s.avatarUrl })));
    setPlaying(room && isTableGame(room.game) ? room.plays : true);
    setBots((room?.seats ?? []).filter((s) => s.customerId === null).length);
    setSeen((room?.seats ?? []).flatMap((s) => s.customerId ?? []));
    setChosen([]);
    setQuery("");
    setError(null);
    // Solo al abrirla: lo que ya eligió no se borra cuando la sala se vuelve a preguntar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (next: GameKey | null) => {
    setGame(next);
    // El mismo de su sala conserva las reglas que le había puesto.
    if (next) setRules(room && next === room.game ? { level: room.level, own: room.own } : { level: levelOf(next, options), own: {} });
    window.requestAnimationFrame(() => which.current?.scrollIntoView({ block: "start" }));
  };
  const { max } = game ? (GAMES[game].table ?? { max: 1 }) : { max: MOST };
  /** En los de una persona juega solo el invitado. */
  const joins = playing && (!game || isTableGame(game));
  const total = picked.length + (joins ? 1 : 0);
  /** Las computadoras que caben, y las que van. */
  const spare = game && isTableGame(game) ? Math.max(0, max - total) : 0;
  const compus = Math.min(bots, spare);
  const has = (p: { key: string; customerId: number | null }) => picked.some((x) => x.key === p.key || (p.customerId !== null && x.customerId === p.customerId));
  // Los que falten entran con el link de la sala.
  const problem = !game
      ? tx("Elige el juego", "Pick the game")
      : total > max
        ? max === 1
          ? tx("Este juego es para 1: deja a una persona", "This game is for 1: keep one person")
          : tx(`Este juego es para ${max}: quita a alguien`, `This game is for ${max}: remove someone`)
        : null;

  const crew = [...(joins && me ? [{ key: "yo", label: tx("Yo", "Me") }] : []), ...picked];
  /** Cuántos van contra los demás: uno o, si así lo escogió y son 4 o más, dos Kizarus. */
  const count = game ? bossesIn(game, optionsOfMesa(game, options, rules.level, rules.own), total + compus) : 0;
  /** Todos los que pueden ser el jefe: la gente y, si cabe, una computadora (dueño 2026-12-29: «jugar contra las computadoras no siendo Kizaru»); con dos Kizarus, también las dos. */
  const chiefs = [...crew, ...[...(spare ? [{ key: COMPU, label: tx("La computadora", "The computer") }] : []), ...(count > 1 && spare > 1 ? [{ key: OTHER, label: tx("Otra computadora", "Another computer") }] : [])]];
  const can = (key: string) => (key === COMPU ? compus > 0 : key === OTHER ? compus > 1 : crew.some((p) => p.key === key));
  const were = room?.game === game ? (room?.seats ?? []).filter((s) => s.boss).map((s) => (s.me ? "yo" : s.customerId === null ? COMPU : `c:${s.customerId}`)) : [];
  /** Los de ahorita: los que escogió, los que ya lo eran, él mismo o los primeros. */
  const bosses = Array.from(new Set([...chosen, ...were.map((key, i) => (key === COMPU && were.indexOf(COMPU) < i ? OTHER : key)), ...crew.map((p) => p.key), COMPU, OTHER])).filter(can).slice(0, count);

  const save = async () => {
    setSaving(true);
    try {
      const ids = await Promise.all(picked.map((p) => p.customerId ?? ensurePerson(p)));
      const editing = room && room.status === "WAITING" ? room.id : null;
      if (await act({ op: "set", id: editing, seen, game, ...rules, bots: compus, people: [...(joins && me ? [me.customerId] : []), ...ids], ...(bosses.length ? { boss: bosses.map((key) => (key === COMPU || key === OTHER ? COMPU : key === "yo" ? me?.customerId : ids[picked.findIndex((p) => p.key === key)])) } : {}) })) onClose();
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
      title={room?.status === "WAITING" ? tx("Cambiar la sala", "Edit the room") : tx("Crear sala", "Create room")}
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
        <Group title={tx("¿Quién juega?", "Who’s playing?")}>
          <p className="text-sm text-oh-subtle">{tx("No tienes que escoger a nadie: al crear la sala sale un link para mandarlo a todos.", "You don’t have to pick anyone: once the room is ready you get one link to send to everyone.")}</p>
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
            {me && (!game || isTableGame(game)) ? (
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
        <div ref={which} className="scroll-mt-2">
          <Group title={tx("¿Qué juegan?", "What are you playing?")}>
            {game ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={GAMES[game].cover} alt="" loading="lazy" width={960} height={540} className="aspect-[16/10] w-24 shrink-0 rounded-oh-control object-cover" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold leading-tight text-oh-heading">{GAMES[game].name[lang]}</span>
                    <span className="text-[13px] text-oh-subtle">{sizeText(game, tx)}</span>
                  </span>
                  <Button variant="secondary" size="sm" className="h-10" onClick={() => pick(null)}>
                    {tx("Cambiar", "Change")}
                  </Button>
                </div>
                {/* Aquí no hay Berries ni carta física: lo que dice el tren de siempre no vale. */}
                <p className="text-sm text-oh-subtle">{game === "tren" ? tx("Cambia de vía y junta todas las monedas que puedas. En tu sala no da Berries ni sale la carta.", "Switch tracks and grab as many coins as you can. No Berries or prize card in your room.") : GAMES[game].hint[lang]}</p>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {GROUPS.map(({ title, games }) => (
                  <div key={title.es} className="flex flex-col gap-2">
                    <h4 className="text-sm text-oh-subtle">{title[lang]}</h4>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {games.map((key) => (
                        <GameOption key={key} game={key} onPick={() => pick(key)} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Group>
        </div>
        {game && isBossGame(game) && crew.length ? (
          <Group title={count > 1 ? tx("¿Quiénes son los dos Kizarus?", "Who are the two Kizarus?") : tx(`¿Quién es ${bossName(game)}?`, `Who is ${bossName(game)}?`)}>
            <div className="flex flex-wrap gap-2">
              {chiefs.map((p) => (
                <Chip
                  key={p.key}
                  active={bosses.includes(p.key)}
                  aria-pressed={bosses.includes(p.key)}
                  onClick={() => {
                    // Con dos, el que tocas entra y sale el segundo.
                    setChosen([p.key, ...bosses.filter((key) => key !== p.key)]);
                    const need = p.key === OTHER ? 2 : p.key === COMPU ? 1 : 0;
                    if (compus < need) setBots(need);
                  }}
                >
                  {bosses.includes(p.key) ? <Crown className="h-4 w-4" aria-hidden /> : null}
                  {p.label}
                </Chip>
              ))}
            </div>
            <p className="text-[13px] text-oh-subtle">{count > 1 ? tx("Van contra los demás, en todas las rondas.", "They play against everyone else, every round.") : tx("Va contra todos los demás, en todas las rondas.", "They play against everyone else, every round.")}</p>
          </Group>
        ) : null}
        {spare ? (
          <Group title={tx("Computadoras", "Computers")}>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: spare + 1 }, (_, n) => (
                <Chip key={n} active={compus === n} aria-pressed={compus === n} onClick={() => setBots(n)}>
                  {n || tx("Ninguna", "None")}
                </Chip>
              ))}
            </div>
            <p className="text-[13px] text-oh-subtle">{tx("Juegan solas en los lugares que falten. También puedes jugar tú solo contra ellas.", "They play on their own in the open spots. You can also play against them by yourself.")}</p>
          </Group>
        ) : null}
        {game ? <GameRules game={game} base={options} value={rules} onChange={setRules} auto={!joins} /> : null}
      </div>
    </ResponsiveModal>
  );
}

const sizeText = (game: GameKey, tx: (es: string, en: string) => string) => {
  const { table } = GAMES[game];
  return !table ? tx("Juega solo tu invitado", "Only your guest plays") : table.max === 2 ? tx("1 contra 1", "1 vs 1") : table.teams ? (table.max > 4 ? tx("Equipos · de 2 a 8", "Teams · 2 to 8") : tx("2 contra 2", "2 vs 2")) : table.boss ? tx(`1 contra ${table.min - 1} a ${table.max - 1}`, `1 vs ${table.min - 1} to ${table.max - 1}`) : tx(`${table.min} a ${table.max} personas`, `${table.min} to ${table.max} people`);
};

function GameOption({ game, onPick }: { game: GameKey; onPick: () => void }) {
  const { tx, lang } = useI18n();
  const { name, cover } = GAMES[game];
  return (
    <button
      type="button"
      onClick={onPick}
      className="oh-press flex flex-col overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface text-left outline-none hover:border-oh-heading focus-visible:ring-2 focus-visible:ring-oh-gold"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cover} alt="" width={960} height={540} loading="lazy" className="aspect-[16/9] w-full object-cover" />
      <span className="flex flex-col px-3 py-2">
        <span className="text-sm font-semibold leading-tight text-oh-heading">{name[lang]}</span>
        <span className="text-[13px] text-oh-subtle">{sizeText(game, tx)}</span>
      </span>
    </button>
  );
}
