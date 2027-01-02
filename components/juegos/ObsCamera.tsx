"use client";

import { useState } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Chip } from "@/components/oh";
import { StudioChips } from "@/components/studio/ui";
import { CAMERAS, GAMES, cameraHint, type GameKey, type ObsCam } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * «Cámara en OBS» (dueño 2026-12-30: «que siga a quien va ganando… o que yo pueda elegir»), en los juegos en 3D y mientras la partida se ve en el
 * stream. La misma en Studio (`studio`, la mesa de ahorita) y en la sala privada de /juegos. Cambia al instante, sin recargar el juego.
 */
export function ObsCamera({ game, seats, cam, studio = false, live = true, onChange }: { game: GameKey; seats: { color: number; name: string }[]; cam: ObsCam; studio?: boolean; /** Una partida de verdad: escoger aquí no cambia las reglas. */ live?: boolean; onChange: (cam: ObsCam) => Promise<unknown> }) {
  const { tx, lang: page } = useI18n();
  // Studio va siempre en español.
  const lang = studio ? "es" : page;
  /** Lo que acaba de tocar, mientras contesta. */
  const [asked, setAsked] = useState<ObsCam | null>(null);
  const camera = GAMES[game].table?.camera;
  if (!camera) return null;
  const value = asked ?? cam;
  const options: { value: ObsCam; label: string }[] = [
    ...(camera.una ? CAMERAS.options.map((o) => ({ value: o.value === 1 ? ("una" as const) : ("dos" as const), label: o.label[lang] })) : [{ value: "auto" as const, label: camera.auto[lang] }]),
    ...(camera.top ? [{ value: "arriba" as const, label: camera.top[lang] }] : []),
    ...seats.map((s) => ({ value: s.color, label: studio ? `@${s.name.replace(/^@/, "")}` : s.name })),
  ];
  const pick = (next: ObsCam) => {
    if (next === value) return;
    setAsked(next);
    void onChange(next).finally(() => setAsked((now) => (now === next ? null : now)));
  };
  const title = studio ? "Cámara en OBS" : tx("Cámara en OBS", "OBS camera");
  const danger = Boolean(camera.secret) && typeof value === "number";
  const hint = danger
    ? studio || page === "es"
      ? "Ojo: si está escondida, tu stream enseña dónde. Quien busca se puede enterar."
      : "Careful: if they’re hiding, your stream shows where. The seeker could find out."
    : value === "una" || value === "dos"
      ? `${cameraHint(game, value === "una" ? 1 : 2)![lang]}${live ? (lang === "es" ? " Vale para esta partida." : " For this game only.") : ""}`
      : value === "auto"
        ? camera.hint[lang]
        : null;
  return (
    <div className="flex flex-col gap-2">
      <span className={cn("text-[13px] font-medium", studio ? "text-st-text" : "text-oh-ink")}>{title}</span>
      {studio ? (
        <StudioChips label={title} value={value} options={options} onChange={pick} />
      ) : (
        <div role="group" aria-label={title} className="flex flex-wrap gap-2">
          {options.map((o) => (
            <Chip key={String(o.value)} active={o.value === value} onClick={() => pick(o.value)}>
              {o.label}
            </Chip>
          ))}
        </div>
      )}
      {hint ? <p className={cn("text-xs", danger ? (studio ? "text-st-warn-ink" : "font-medium text-oh-live") : studio ? "text-st-subtle" : "text-oh-subtle")}>{hint}</p> : null}
    </div>
  );
}
