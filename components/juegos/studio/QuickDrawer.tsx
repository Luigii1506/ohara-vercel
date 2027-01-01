"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Crown, Gamepad2, Megaphone, Plus, X, Zap } from "lucide-react";
import { ensurePerson } from "@/components/customers/useFindPeople";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { MesaRules, PrizeField, PrizeView, type Prize, type Rules } from "@/components/juegos/studio/MesaRules";
import { GamePick, Group, HOST_HINT, SizePick, Switch, kindLabel } from "@/components/juegos/studio/parts";
import { PersonOption, nobody, usePeople, type Pick } from "@/components/juegos/studio/people";
import { errorText } from "@/components/juegos/studio/shared";
import { rulesLine } from "@/components/juegos/studio/spots";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { ask, phoneKey } from "@/components/juegos/useSala";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioBanner, StudioButton, StudioChips, StudioIconButton, StudioSearchInput, StudioSegmented } from "@/components/studio/ui";
import { GAMES, TEAMS, bossName, bossesIn, isBossGame, isTableGame, isTeamGame, optionsOfMesa, seatColor, sizesOf, type GameKey, type Team } from "@/lib/chests/rules";
import type { Person } from "@/lib/chests/sala";
import { teamsOf } from "@/lib/chests/teams";
import { cn } from "@/lib/utils";

/**
 * Juego rápido (dueño 2026-12-27: «una persona de la mesa 4 ya se quiere ir y me pidió gastar su ficha en un juego de 1»): sale antes que las mesas y no
 * mueve a nadie. Primero el juego; luego, a un lado quién juega —él mismo también si quiere (2026-12-29)— y al otro TODAS las opciones de ese juego.
 */
type View = "game" | "setup" | "prize";
const FRESH: Rules = { level: null, own: {} };
/** En celular las reglas van debajo de la gente: con una fila larga no se verían. */
const FEW = 6;

export function QuickDrawer({ open, who, sala, onClose }: { open: boolean; /** Ya elegida al abrir (se tocó su nombre). */ who: number | null; sala: SalaState; onClose: () => void }) {
  const { board, busy, act, error, setError } = sala;
  const [view, setView] = useState<View>("game");
  const [game, setGame] = useState<GameKey>("cofres");
  const [rules, setRules] = useState<Rules>(FRESH);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [how, setHow] = useState<"pick" | "fast">("pick");
  const [size, setSize] = useState(1);
  const [spend, setSpend] = useState(true);
  const [picked, setPicked] = useState<Pick[]>([]);
  const [play, setPlay] = useState(false);
  /** Uno contra todos: de qué lado juega el dueño, y a quién escogió de jefe si no es él. */
  const [side, setSide] = useState<"jefe" | "contra">("jefe");
  const [chiefs, setChiefs] = useState<string[]>([]);
  const [myself, setMyself] = useState<Person | null>(null);
  const [query, setQuery] = useState("");
  const [everyone, setEveryone] = useState(false);
  const [saving, setSaving] = useState(false);
  const { line, found } = usePeople(board, query, open && view === "setup" && how === "pick");
  const start = useMemo(() => line.find((p) => p.customerId === who) ?? null, [line, who]);
  useEffect(() => {
    if (!open) return;
    setError(null);
    setView("game");
    setRules(FRESH);
    setPrizes([]);
    setQuery("");
    setEveryone(false);
    setSpend(true);
    setPlay(false);
    setSide("jefe");
    setChiefs([]);
    setPicked(start ? [start] : []);
    setHow("pick");
    // Su nombre y su foto, para verse en su lugar. Sin esto igual puede jugar.
    ask<{ me: Person }>({ op: "me" }, "/api/admin/juegos")
      .then((res) => setMyself(res.me))
      .catch(() => null);
    // Solo al abrirlo: mientras está abierto, la fila se mueve y no debe borrar lo elegido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, who]);

  const sizes = sizesOf(game);
  const [min, max] = [sizes[0], sizes.at(-1)!];
  const table = isTableGame(game);
  const me = play;
  const mine = me ? 1 : 0;
  const isMe = (p: Pick) => me && p.customerId !== null && p.customerId === myself?.customerId;
  const chosen = picked.filter((p) => !isMe(p));
  const total = chosen.length + mine;
  /** Un juego de una persona, y lo juega el dueño. */
  const alone = me && max === 1;
  const pick = alone || how === "pick";
  const bossy = isBossGame(game);
  /** El dueño juega con los demás, contra el jefe (dueño 2026-12-29: «ser el jugador y no Imu»). */
  const against = bossy && me && side === "contra";
  const options = board && optionsOfMesa(game, board.rules.options, rules.level, rules.own);
  /** Cuántos van contra los demás: uno o, si así lo escogió y son 4 o más, dos Kizarus. */
  const count = options ? bossesIn(game, options, pick ? total : size) : 0;
  /** Quiénes van contra todos: el dueño si él lo es, a quien escogió y, si falta, los primeros. Vacío = todavía nadie. */
  const bosses = [...(bossy && me && !against ? ["yo"] : []), ...(bossy && pick ? [...chiefs.filter((key) => chosen.some((p) => p.key === key)), ...chosen.map((p) => p.key).filter((key) => !chiefs.includes(key))] : [])].slice(0, count);
  /** Los que le faltan por escoger si uno es él. */
  const others = bosses.filter((key) => key !== "yo");

  const choose = (next: GameKey) => {
    const top = sizesOf(next).at(-1)!;
    if (next !== game) setRules(FRESH);
    setGame(next);
    setSize(top);
    setPicked((now) => now.slice(0, top - (play ? 1 : 0)));
    setView("setup");
  };
  const join = (on: boolean) => {
    setPlay(on);
    if (on) setPicked((now) => now.filter((p) => p.customerId === null || p.customerId !== myself?.customerId).slice(0, max - 1));
  };
  const toggle = (p: Pick) => {
    if (max === 1) setPlay(false);
    setPicked(chosen.some((x) => x.key === p.key) ? chosen.filter((x) => x.key !== p.key) : max === 1 ? [p] : total < max ? [...chosen, p] : chosen);
  };

  const listed = (found ?? [...chosen.filter((p) => !line.some((l) => l.key === p.key)), ...line]).filter((p) => !isMe(p));
  const missing = min - total;
  const wait = !pick || alone ? null : !chosen.length ? (me ? "Elige con quién juegas" : max === 1 ? "Elige a alguien" : max === 2 ? "Elige a 2 personas" : `Elige de ${min} a ${max}`) : missing > 0 ? (missing === 1 ? "Falta 1 persona" : `Faltan ${missing} personas`) : null;

  const go = async () => {
    setSaving(true);
    try {
      const ids = pick ? await Promise.all(chosen.map((p) => p.customerId ?? ensurePerson({ key: p.key, customerId: null, name: p.name }))) : [];
      const done = await act({ op: "quick", game, ...rules, free: !spend, prizes: alone ? [] : prizes.map((p) => p.id), ...(me ? { me, corro: against, key: phoneKey() } : {}), ...(pick ? { people: ids } : { size }), ...(others.length ? { boss: others.map((key) => ids[chosen.findIndex((p) => p.key === key)]) } : {}) });
      if (done) onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  if (view === "game")
    return (
      <DrawerFrame open={open} title="Juego rápido" onClose={onClose} step={view} width="max-w-4xl" tall>
        <GamePick value={null} onChange={choose} />
      </DrawerFrame>
    );
  if (view === "prize")
    return (
      <DrawerFrame open={open} title="Elige el premio" onClose={onClose} step={view} width="max-w-4xl" tall lead={<Back onClick={() => setView("setup")} />}>
        <PrizeView
          busy={busy}
          taken={prizes.map((p) => p.id)}
          onPick={(prize) => {
            setPrizes((now) => [...now, prize]);
            setView("setup");
          }}
        />
      </DrawerFrame>
    );

  const taken: Seat[] = [...(me ? [{ key: "yo", name: "Tú", avatarUrl: myself?.avatarUrl ?? null, onRemove: () => join(false) }] : []), ...(pick ? chosen.map((p) => ({ key: p.key, name: p.name, avatarUrl: p.avatarUrl, onRemove: () => toggle(p) })) : [])].sort((a, b) => (bosses.indexOf(a.key) + 1 || 9) - (bosses.indexOf(b.key) + 1 || 9));
  // Los primeros lugares son los de los jefes: si todavía no hay, se quedan vacíos.
  const seats = [...taken.slice(0, bosses.length), ...Array.from({ length: Math.max(0, count - bosses.length) }, () => null), ...taken.slice(bosses.length)];
  const names = [me ? "Tú" : "", ...(pick ? chosen.map((p) => `@${p.name}`) : [size - mine === 1 ? "el primero que toque" : `los primeros ${size - mine} que toquen`])].filter(Boolean);
  return (
    <DrawerFrame
      open={open}
      onClose={onClose}
      step={view}
      width="max-w-4xl"
      tall
      body="gap-0 px-0 pb-0 pt-0 md:overflow-hidden"
      lead={<Back onClick={() => setView("game")} />}
      title={
        <span className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={GAMES[game].cover} alt="" className="h-12 w-12 shrink-0 rounded-st bg-st-muted object-cover sm:w-20" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate leading-tight">{GAMES[game].name.es}</span>
            <span className="truncate text-[13px] font-normal text-st-subtle">Juego rápido · {kindLabel(game)}</span>
          </span>
        </span>
      }
      footer={
        <>
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
            <span className="flex min-w-0 flex-1 flex-col text-[13px]">
              <span className="truncate font-medium text-st-ink">{names.length ? sentence(names) : "Todavía nadie"}</span>
              <span className="truncate text-st-subtle">{board ? [rulesLine({ game, ...rules }, board.rules), alone ? "sin gastar ficha" : spend ? "gasta ficha" : "regalo", prizes.length && !alone ? (prizes.length === 1 ? "con premio" : `${prizes.length} premios`) : ""].filter(Boolean).join(" · ") : ""}</span>
            </span>
            <StudioButton variant="primary" size="lg" className="h-12 w-full text-base md:w-64" disabled={busy || saving || wait !== null} onClick={() => void go()}>
              {wait ? null : pick ? <Zap className="h-5 w-5" /> : <Megaphone className="h-5 w-5" />}
              {wait ?? (pick ? "Preparar juego" : "Ofrecerlo en el stream")}
            </StudioButton>
          </div>
        </>
      }
    >
      <div className="grid border-t border-st-border-soft md:h-full md:min-h-0 md:grid-cols-2">
        <Side title="¿Quién juega?" note={pick ? (max > 1 ? `${total} de ${max}` : "") : ""}>
          <Seats game={game} bosses={count} seats={seats} size={pick ? max : size} fast={!pick} />
          <div className="flex flex-col gap-3 rounded-st-md border border-st-border bg-st-surface px-3.5 py-3">
            <Switch label={table ? "Yo también juego" : "Lo juego yo"} hint={play ? `Tu juego se abre aquí al tocar «Empezar». ${HOST_HINT}` : "Solo lo ves y lo comentas."} checked={play} onChange={join} />
            {bossy && me ? (
              <StudioSegmented
                fullWidth
                value={side}
                onChange={setSide}
                options={[
                  { value: "jefe", label: `Yo soy ${bossName(game)}` },
                  { value: "contra", label: `Contra ${bossName(game)}` },
                ]}
              />
            ) : null}
          </div>
          {bossy && (against || !me || count > 1) ? (
            <Group label={count < 2 ? `¿Quién es ${bossName(game)}?` : me && !against ? "¿Quién es el otro Kizaru?" : "¿Quiénes son los dos Kizarus?"}>
              {pick && chosen.length ? (
                <div role="group" aria-label={`Quién es ${bossName(game)}`} className="flex flex-wrap gap-2">
                  {chosen.map((p) => (
                    // Con dos, el que tocas entra y sale el segundo.
                    <BossChip key={p.key} name={p.name} on={others.includes(p.key)} onClick={() => setChiefs([p.key, ...others.filter((key) => key !== p.key)])} />
                  ))}
                </div>
              ) : null}
              <p className="text-xs text-st-subtle">{!pick ? (count < 2 || (me && !against) ? "El primero que toque. Lo puedes cambiar antes de empezar." : "Los dos primeros que toquen. Los puedes cambiar antes de empezar.") : !chosen.length ? "Elige abajo a quién le toca." : count > 1 ? "Van contra los demás, en todas las rondas." : "Va contra todos los demás, en todas las rondas."}</p>
            </Group>
          ) : null}
          {alone ? null : (
            <StudioSegmented
              fullWidth
              value={how}
              onChange={setHow}
              options={[
                { value: "pick", label: "Tú eliges" },
                { value: "fast", label: max - mine === 1 ? "El primero que toque" : "Los primeros que toquen" },
              ]}
            />
          )}
          {alone ? null : pick ? (
            <div className="flex flex-col gap-2">
              <StudioSearchInput value={query} onChange={setQuery} placeholder="Buscar @usuario" />
              <ul className="flex flex-col gap-1">
                {listed.map((p, i) => {
                  const on = chosen.some((x) => x.key === p.key);
                  return <PersonOption key={p.key} person={p} on={on} hint={spend && !p.fichas ? `${p.hint}: le das 1` : p.hint} disabled={!on && max > 1 && total >= max} className={!everyone && !on && i >= FEW ? "max-md:hidden" : undefined} onClick={() => toggle(p)} />;
                })}
                {listed.length ? null : nobody(found !== null)}
              </ul>
              {!everyone && listed.length > FEW ? (
                <StudioButton className="md:hidden" onClick={() => setEveryone(true)}>
                  Ver a todos · {listed.length}
                </StudioButton>
              ) : null}
            </div>
          ) : (
            <>
              <p className="text-[13px] text-st-subtle">Sale «¿Quién juega?» en el stream y en los teléfonos de quienes están en la sala. {size - mine === 1 ? "Juega la primera persona que lo toque." : "Entran en el orden en que lo toquen."}</p>
              {options ? <SizePick game={game} options={options} value={size} onChange={setSize} /> : null}
            </>
          )}
        </Side>
        <Side title="Cómo se juega" className="border-t border-st-border-soft md:border-l md:border-t-0">
          {board ? (
            <MesaRules
              key={game}
              game={game}
              size={pick ? Math.max(total, min) : size}
              {...rules}
              rules={board.rules}
              free={!spend || alone}
              extra
              instant
              onChange={(patch) => setRules((now) => ({ ...now, ...patch }))}
              lead={alone ? null : <Switch label="Gasta su ficha" hint={!spend ? "Es un regalo: no gastan ficha y no da Berries." : pick ? "Ganan Berries. A quien no tenga ficha, le das 1." : "Ganan Berries. Solo entra quien tenga ficha."} checked={spend} onChange={setSpend} />}
            >
              {alone ? null : <PrizeField game={game} prizes={prizes} busy={busy} onAdd={() => setView("prize")} onDrop={(id) => setPrizes((now) => now.filter((p) => p.id !== id))} />}
            </MesaRules>
          ) : null}
        </Side>
      </div>
    </DrawerFrame>
  );
}

const sentence = (names: string[]) => {
  const text = new Intl.ListFormat("es").format(names);
  return text[0].toUpperCase() + text.slice(1);
};

const Back = ({ onClick }: { onClick: () => void }) => (
  <StudioIconButton label="Regresar" onClick={onClick}>
    <ArrowLeft className="h-4 w-4" />
  </StudioIconButton>
);

function Side({ title, note, className, children }: { title: string; note?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4 p-5 md:min-h-0 md:overflow-y-auto md:overscroll-contain", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-st-ink">{title}</h3>
        {note ? <span className="text-[13px] tabular-nums text-st-subtle">{note}</span> : null}
      </div>
      {children}
    </section>
  );
}

const BossChip = ({ name, on, onClick }: { name: string; on: boolean; onClick: () => void }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={cn("inline-flex h-9 min-w-0 max-w-full items-center gap-1.5 rounded-st border px-3 text-[13px] font-medium transition-colors", STUDIO_FOCUS, on ? "border-st-gold bg-st-gold-soft text-st-gold-ink" : "border-st-border bg-st-surface text-st-text hover:bg-st-hover")}>
    {on ? <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}
    <span className="truncate">@{name}</span>
  </button>
);

type Seat = { key: string; name: string; avatarUrl: string | null; onRemove: () => void };
/** La mesa como va a quedar: cada lugar con su color, los dos bandos frente a frente. Tocar a alguien lo quita. */
function Seats({ game, bosses, seats, size, fast }: { game: GameKey; /** Los primeros lugares, que van contra los demás. */ bosses: number; seats: (Seat | null)[]; size: number; /** Los libres son de quien toque primero. */ fast: boolean }) {
  const slots = Array.from({ length: size }, (_, i) => i);
  const slot = (i: number, team: Team | null = null) => <Slot key={i} seat={seats[i] ?? null} fast={fast} color={size > 1 ? seatColor({ color: i, team, boss: isBossGame(game) ? i < bosses : null }) : null} crown={i < bosses} />;
  if (isBossGame(game))
    return (
      <div className={cn(BOX, "grid grid-cols-[5rem_auto_1fr] items-start gap-2")}>
        <ul className="grid gap-y-3">{slots.slice(0, bosses).map((i) => slot(i))}</ul>
        <Versus />
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-x-1 gap-y-3">{slots.slice(bosses).map((i) => slot(i))}</ul>
      </div>
    );
  if (isTeamGame(game)) {
    // Quién va con quién depende de cuántos son: es la misma cuenta del juego.
    const taken = fast ? size : seats.length;
    const teams = teamsOf(game, slots.slice(0, taken).map((color) => ({ color })));
    const free = slots.slice(taken);
    const each = Math.max(2, Math.ceil(size / 2));
    const side = (team: Team) => {
      const mates = slots.filter((i) => teams[i] === team);
      // Los libres llenan a los rojos y luego a los azules.
      const open = team === 0 ? free.slice(0, each - mates.length) : free.slice(each - slots.filter((i) => teams[i] === 0).length);
      return (
        <div className="flex min-w-0 flex-col items-center gap-2.5">
          <span className="text-xs font-semibold" style={{ color: TEAMS[team].color }}>
            {TEAMS[team].name.es}
          </span>
          <ul className="grid w-full grid-cols-2 gap-1">{[...mates, ...(mates.length < each ? open : [])].map((i) => slot(i, team))}</ul>
        </div>
      );
    };
    return (
      <div className={cn(BOX, "grid grid-cols-[1fr_auto_1fr] items-start gap-2")}>
        {side(0)}
        <Versus className="mt-[26px]" />
        {side(1)}
      </div>
    );
  }
  if (size === 2 && sizesOf(game).at(-1) === 2)
    return (
      <ul className={cn(BOX, "grid grid-cols-[6rem_auto_6rem] items-start justify-center gap-2")}>
        {slot(0)}
        <Versus as="li" />
        {slot(1)}
      </ul>
    );
  return <ul className={cn(BOX, "grid gap-y-3", size === 1 ? "justify-center" : size === 3 ? "grid-cols-3" : size === 2 ? "grid-cols-2" : "grid-cols-4")}>{slots.map((i) => slot(i))}</ul>;
}
const BOX = "rounded-st-md border border-st-border-soft bg-st-muted/60 px-3 py-4";
const Versus = ({ as: Tag = "span", className }: { as?: "span" | "li"; className?: string }) => <Tag className={cn("flex h-12 items-center font-st-mono text-sm font-semibold text-st-gold-ink", className)}>VS</Tag>;

function Slot({ seat, color, fast, crown }: { seat: Seat | null; color: string | null; fast: boolean; /** El lugar del jefe. */ crown?: boolean }) {
  if (!seat)
    return (
      <li className="flex min-w-0 flex-col items-center gap-1.5">
        <span className="grid h-12 w-12 place-items-center rounded-full border-2 border-dashed border-st-border text-st-faint">{crown ? <Crown className="h-4 w-4 text-st-gold-ink" aria-hidden /> : fast ? <Zap className="h-4 w-4 text-st-gold-ink" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}</span>
        <span className="text-xs text-st-subtle">{fast ? "El que toque" : "Libre"}</span>
      </li>
    );
  return (
    <li className="flex min-w-0 flex-col items-center gap-1.5">
      <button type="button" onClick={seat.onRemove} aria-label={seat.key === "yo" ? "Ya no jugar" : `Quitar a @${seat.name}`} title="Quitar" className={cn("group relative rounded-full", STUDIO_FOCUS)}>
        <span className="block rounded-full border-[3px]" style={{ borderColor: color ?? "transparent" }}>
          <Avatar url={seat.avatarUrl} name={seat.name} size={42} />
        </span>
        <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full border border-st-border bg-st-surface text-st-subtle group-hover:text-st-ink">
          <X className="h-3 w-3" aria-hidden />
        </span>
      </button>
      <span className="flex max-w-full items-center gap-1 text-xs font-semibold text-st-ink">
        {crown ? <Crown className="h-3 w-3 shrink-0 text-st-gold-ink" aria-hidden /> : null}
        {seat.key === "yo" && !crown ? <Gamepad2 className="h-3 w-3 shrink-0 text-st-gold-ink" aria-hidden /> : null}
        <span className="truncate">{seat.name}</span>
      </span>
    </li>
  );
}
