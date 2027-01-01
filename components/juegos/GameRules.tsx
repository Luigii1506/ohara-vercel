"use client";

import { useI18n } from "@/components/i18n/I18nProvider";
import { Chip, FilterToggle } from "@/components/oh";
import { CAMBIA, ESCONDE, MALDADES, PUBLICO, QUIETOS, SIEMPRE, TREN_MODES, cambiaOn, cambiaTo, countText, countsOf, hasCambia, hasEsconde, hasKamikaze, hasMaldad, hasPublico, hasQuietos, hasSiempre, isTableGame, kamikazeSeconds, ladoOf, ladoText, levelName, levelOf, levelsOf, optionsOfMesa, publicoOn, publicoTo, type GameKey, type GameLevel, type GameOptions, type MesaOwn } from "@/lib/chests/rules";
import type { Lang } from "@/lib/i18n/lang";

/**
 * Todas las reglas de un juego en la web pública (dueño 2026-12-29: «falta poner todas las opciones de los juegos»), solo para un ADMIN: en «Invitar a
 * jugar» y en «Jugar contra la computadora». Son las mismas de una mesa en Studio (`MesaDrawer`) y empiezan como están en Juegos → Reglas.
 */
export type Rules = { level: GameLevel | null; own: MesaOwn };
const TREN_EN = { clasico: { label: "Classic", hint: "Pick your track before each crossing; it switches there." }, libre: { label: "Free", hint: "Switch tracks anytime, and jump." } };

/** Cómo quedó, en un renglón: «Normal · a 2 rondas · con maldad». */
export const rulesText = (game: GameKey, base: GameOptions, { level, own }: Rules, lang: Lang) => {
  const options = optionsOfMesa(game, base, level, own);
  const es = lang === "es";
  return [
    game === "tren" ? modeName(options.tren.mode, es) : null,
    levelName(levelOf(game, options), lang),
    countText(game, options, lang),
    hasMaldad(game) && options.maldad[game] ? (es ? "con maldad" : "with mischief") : null,
    ladoOf(game, options) ? (es ? (game === "estampida" ? "de lado" : "acostado") : "sideways") : null,
    hasEsconde(game) && !options[game].esconde ? (es ? "el malo al azar" : "random bad dessert") : null,
    hasSiempre(game) && !options[game].siempre ? (es ? "lo amarillo, antes de que te agarre" : "jump yellow early") : null,
    hasQuietos(game) && options[game].quietos ? (es ? "quietos" : "no moving") : null,
    hasPublico(game) && options.futbol.publico !== null ? (publicoOn(options) ? (es ? "el público avienta cosas" : "crowd throws things") : es ? "el público no avienta nada" : "calm crowd") : null,
    hasCambia(game) && options.jala.cambia !== null ? (cambiaOn(options) ? (es ? "los botones cambian de lugar" : "buttons switch places") : es ? "botones fijos" : "fixed buttons") : null,
  ]
    .filter(Boolean)
    .join("\u00a0· "); // si se parte, el punto se queda arriba
};
const modeName = (mode: GameOptions["tren"]["mode"], es: boolean) => (es ? TREN_MODES.find((m) => m.value === mode)!.label : TREN_EN[mode].label);

export function GameRules({ game, base, value, onChange, auto }: { game: GameKey; /** Las de siempre (Studio → Juegos → Reglas). */ base: GameOptions; value: Rules; onChange: (next: Rules) => void; /** Se puede dejar que empiece sola (él no juega: nadie tiene que tocar «Empezar»). */ auto?: boolean }) {
  const { tx, lang } = useI18n();
  const { level, own } = value;
  const options = optionsOfMesa(game, base, level, own);
  const set = (patch: MesaOwn) => onChange({ level, own: { ...own, ...patch } });
  const levels = levelsOf(game, options);
  const now = levelOf(game, options);
  const counts = countsOf(game, options, lang);
  const kamikaze = hasKamikaze(game) ? options.kamikaze[game] : null;
  const mal = hasMaldad(game) ? MALDADES[game] : null;
  const lado = { on: ladoOf(game, options), text: lang === "es" ? ladoText(game) : ladoText(game).en };
  const quietos = hasQuietos(game) ? { on: options[game].quietos, text: lang === "es" ? QUIETOS : QUIETOS.en } : null;
  const esconde = hasEsconde(game) ? { on: options[game].esconde, text: lang === "es" ? ESCONDE : ESCONDE.en } : null;
  const siempre = hasSiempre(game) ? { on: options[game].siempre, text: lang === "es" ? SIEMPRE : SIEMPRE.en } : null;
  const publico = hasPublico(game) ? { on: publicoOn(options), text: lang === "es" ? PUBLICO : PUBLICO.en } : null;
  const cambia = hasCambia(game) ? { on: cambiaOn(options), text: lang === "es" ? CAMBIA : CAMBIA.en } : null;
  const starts = auto && isTableGame(game);
  return (
    <>
      {game === "tren" ? (
        <Pick
          title={tx("Cómo se maneja", "How it drives")}
          value={options.tren.mode}
          options={TREN_MODES.map((m) => ({ value: m.value, label: modeName(m.value, lang === "es") }))}
          hint={lang === "es" ? TREN_MODES.find((m) => m.value === options.tren.mode)?.hint : TREN_EN[options.tren.mode].hint}
          onChange={(mode) => set({ mode })}
        />
      ) : null}
      <Pick
        title={tx("Dificultad", "Difficulty")}
        value={now}
        options={levels.map((l) => ({ value: l.value, label: levelName(l.value, lang) }))}
        hint={lang === "es" ? levels.find((l) => l.value === now)?.hint : undefined}
        onChange={(next) => onChange({ level: next, own })}
      />
      {counts.map((count) => (
        <Pick key={count.key} title={count.label} value={count.value} options={count.options} hint={count.hint} onChange={(n) => set(count.own(n))} />
      ))}
      <Group title={tx("Más reglas", "More rules")}>
        {kamikaze && hasKamikaze(game) ? (
          <>
            <FilterToggle
              checked={kamikaze.on}
              label={tx("Kamikaze", "Kamikaze")}
              hint={tx("El botón «Sacrificio»: te llevas a un rival al azar y explotan juntos. Pide 3 personas o más.", "The “Sacrifice” button: grab a random rival and blow up together. Needs 3 or more players.")}
              onChange={(on) => set({ kamikaze: { ...kamikaze, on } })}
            />
            {kamikaze.on ? (
              <Choices
                label={tx("¿A los cuántos segundos se prende?", "How many seconds until it turns on?")}
                value={kamikaze.sec}
                options={kamikazeSeconds(game, kamikaze.sec).map((n) => ({ value: n, label: `${n} s` }))}
                onChange={(sec) => set({ kamikaze: { on: true, sec } })}
                visible
              />
            ) : null}
          </>
        ) : null}
        {mal && hasMaldad(game) ? (
          <FilterToggle
            checked={options.maldad[game]}
            label={lang === "es" ? `Maldad: ${mal.name.toLowerCase()}` : `Mischief: ${mal.en.name.toLowerCase()}`}
            hint={lang === "es" ? mal.hint : mal.en.hint}
            onChange={(maldad) => set({ maldad })}
          />
        ) : null}
        <FilterToggle checked={lado.on} label={lado.text.name} hint={lado.on ? lado.text.hint : lado.text.off} onChange={(on) => set({ lado: on })} />
        {quietos ? <FilterToggle checked={quietos.on} label={quietos.text.name} hint={quietos.on ? quietos.text.hint : quietos.text.off} onChange={(on) => set({ quietos: on })} /> : null}
        {esconde ? <FilterToggle checked={esconde.on} label={esconde.text.name} hint={esconde.on ? esconde.text.hint : esconde.text.off} onChange={(on) => set({ esconde: on })} /> : null}
        {siempre ? <FilterToggle checked={siempre.on} label={siempre.text.name} hint={siempre.on ? siempre.text.hint : siempre.text.off} onChange={(on) => set({ siempre: on })} /> : null}
        {publico ? <FilterToggle checked={publico.on} label={publico.text.name} hint={publico.on ? publico.text.hint : publico.text.off} onChange={(on) => set({ publico: publicoTo(options, on) })} /> : null}
        {cambia ? <FilterToggle checked={cambia.on} label={cambia.text.name} hint={cambia.on ? cambia.text.hint : cambia.text.off} onChange={(on) => set({ cambia: cambiaTo(options, on) })} /> : null}
        {starts ? <FilterToggle checked={options.dice.auto} label={tx("Empieza sola", "Starts by itself")} hint={tx("En cuanto entren todos, sin tocar «Empezar».", "As soon as everyone’s in, without tapping “Start”.")} onChange={(on) => set({ auto: on })} /> : null}
      </Group>
    </>
  );
}

type Option<T> = { value: T; label: string };
export function Pick<T extends string | number>({ title, value, options, hint, onChange }: { title: string; value: T; options: Option<T>[]; hint?: string; onChange: (next: T) => void }) {
  return (
    <Group title={title}>
      <Choices label={title} value={value} options={options} onChange={onChange} />
      {hint ? <p className="text-sm text-oh-subtle">{hint}</p> : null}
    </Group>
  );
}

function Choices<T extends string | number>({ label, value, options, onChange, visible }: { label: string; value: T; options: Option<T>[]; onChange: (next: T) => void; /** El nombre se lee arriba de los botones. */ visible?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {visible ? <span className="w-full text-sm text-oh-subtle">{label}</span> : null}
      {options.map((o) => (
        <Chip key={o.value} role="radio" aria-pressed={undefined} aria-checked={o.value === value} active={o.value === value} onClick={() => onChange(o.value)} className="min-w-11 justify-center">
          {o.label}
        </Chip>
      ))}
    </div>
  );
}

export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-[15px] font-semibold text-oh-heading">{title}</h3>
      {children}
    </section>
  );
}
