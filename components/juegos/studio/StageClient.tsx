"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, MonitorPlay, Plus, X } from "lucide-react";
import { useSetup } from "@/components/juegos/studio/useSetup";
import { SAFE_ZONE } from "@/components/live-overlay/overlayTheme";
import { StudioBanner, StudioButton, StudioCard, StudioCardHeader, StudioIconButton, StudioPage, StudioSegmented } from "@/components/studio/ui";
import { GAMES, GAME_BOXES, GAME_BOX_MIN, OVERLAY_SIZE, fitGameBox, isTableGame, tableDemoHref, type GameBox } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * Studio → Juegos → En el stream (dueño 2026-12-25: «elegir de qué tamaño se verá… y un drag para mover esa zona»): el lienzo de OBS en
 * chico; la ventana del juego se arrastra y se estira de las esquinas. Al soltar se guarda, y si hay una partida en OBS se mueve ahí mismo
 * sin volver a empezar.
 */

type Corner = "nw" | "ne" | "sw" | "se";
const CORNERS: { key: Corner; cls: string }[] = [
  { key: "nw", cls: "-left-2.5 -top-2.5 cursor-nwse-resize" },
  { key: "ne", cls: "-right-2.5 -top-2.5 cursor-nesw-resize" },
  { key: "sw", cls: "-bottom-2.5 -left-2.5 cursor-nesw-resize" },
  { key: "se", cls: "-bottom-2.5 -right-2.5 cursor-nwse-resize" },
];
const same = (a: GameBox, b: GameBox) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** Estirar de una esquina: la contraria no se mueve. */
function stretch(box: GameBox, corner: Corner, dx: number, dy: number): GameBox {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const x = corner.endsWith("w") ? Math.min(right - GAME_BOX_MIN.width, Math.max(0, box.x + dx)) : box.x;
  const y = corner.startsWith("n") ? Math.min(bottom - GAME_BOX_MIN.height, Math.max(0, box.y + dy)) : box.y;
  const width = corner.endsWith("w") ? right - x : Math.min(OVERLAY_SIZE.width - x, box.width + dx);
  const height = corner.startsWith("n") ? bottom - y : Math.min(OVERLAY_SIZE.height - y, box.height + dy);
  return fitGameBox({ x, y, width, height });
}
/** Más grande o más chica desde el centro. */
const zoom = (box: GameBox, by: number) => {
  const width = box.width * by;
  const height = box.height * by;
  return fitGameBox({ width, height, x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2 });
};

export default function StageClient() {
  const { setup, error, obs } = useSetup();
  const canvas = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  /** Mientras se arrastra (o se mueve con flechas): todavía no se guarda. */
  const [draft, setDraft] = useState<GameBox | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; from: GameBox; corner: Corner | null } | null>(null);
  const ready = Boolean(setup?.onAir);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const measure = new ResizeObserver(() => setScale(node.clientWidth / OVERLAY_SIZE.width));
    measure.observe(node);
    return () => measure.disconnect();
  }, [ready]);

  // Con las flechas se guarda al dejar de mover.
  useEffect(() => {
    if (!draft || drag.current) return;
    const timer = window.setTimeout(() => {
      void obs({ box: draft });
      setDraft(null);
    }, 500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  if (!setup) return <StudioPage>{error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />}</StudioPage>;
  const { onAir, settings } = setup;
  if (!onAir)
    return (
      <StudioPage>
        <StudioBanner tone="warning">Falta configurar el overlay (LIVE_OVERLAY_TOKEN).</StudioBanner>
      </StudioPage>
    );

  const box = draft ?? onAir.box;
  const showing = Boolean(onAir.playId || onAir.tableId);
  const safe = box.x >= SAFE_ZONE.left && box.y >= SAFE_ZONE.top && box.x + box.width <= SAFE_ZONE.left + SAFE_ZONE.width && box.y + box.height <= SAFE_ZONE.top + SAFE_ZONE.height;
  const put = (next: GameBox) => {
    setDraft(null);
    void obs({ box: next });
  };
  const start = (corner: Corner | null) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: box, corner };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !scale) return;
    const dx = (e.clientX - d.x) / scale;
    const dy = (e.clientY - d.y) / scale;
    setDraft(d.corner ? stretch(d.from, d.corner, dx, dy) : fitGameBox({ ...d.from, x: d.from.x + dx, y: d.from.y + dy }));
  };
  const end = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    if (draft) put(draft);
  };
  const hands = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };
  const px = (n: number) => n * scale;

  return (
    <StudioPage>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <StudioCard>
          <StudioCardHeader title="Tamaño y lugar" description="Arrástrala o jala una esquina. Se guarda sola." />
          <div className="flex flex-col items-center gap-4 p-4">
            <div
              ref={canvas}
              className="relative w-full max-w-[400px] select-none overflow-hidden rounded-st-lg bg-[#20242c]"
              style={{ aspectRatio: `${OVERLAY_SIZE.width} / ${OVERLAY_SIZE.height}` }}
            >
              <span className="absolute inset-x-0 top-[8%] text-center text-xs text-white/50">Palmstreet tapa esta parte</span>
              <span className="absolute inset-x-0 bottom-[8%] text-center text-xs text-white/50">Aquí van el chat y los botones</span>
              <div
                className="absolute rounded-st-sm border border-dashed border-white/60"
                style={{ left: px(SAFE_ZONE.left), top: px(SAFE_ZONE.top), width: px(SAFE_ZONE.width), height: px(SAFE_ZONE.height) }}
              >
                <span className="absolute -top-5 left-0 text-[11px] text-white/70">Siempre se ve</span>
              </div>
              {scale ? (
                <div
                  role="group"
                  tabIndex={0}
                  aria-label="Ventana del juego. Muévela con las flechas."
                  onPointerDown={start(null)}
                  {...hands}
                  onKeyDown={(e) => {
                    const step = e.shiftKey ? 20 : 4;
                    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
                    if (!by) return;
                    e.preventDefault();
                    setDraft(fitGameBox({ ...box, x: box.x + by[0], y: box.y + by[1] }));
                  }}
                  className="absolute cursor-move touch-none outline-none ring-2 ring-st-gold focus-visible:ring-4"
                  style={{ left: px(box.x), top: px(box.y), width: px(box.width), height: px(box.height) }}
                >
                  <div className="pointer-events-none absolute inset-0 overflow-hidden bg-black">
                    {isTableGame(settings.game) ? (
                      <iframe
                        src={tableDemoHref(settings.game, settings.options, true)}
                        title="Así se ve el juego"
                        tabIndex={-1}
                        style={{ width: box.width, height: box.height, border: 0, transform: `scale(${scale})`, transformOrigin: "0 0" }}
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={GAMES[settings.game].cover} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                  {CORNERS.map((corner) => (
                    <span key={corner.key} onPointerDown={start(corner.key)} {...hands} className={cn("absolute grid h-6 w-6 touch-none place-items-center", corner.cls)}>
                      <i className="h-3.5 w-3.5 rounded-full border-2 border-white bg-st-gold" />
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <StudioIconButton label="Más chica" onClick={() => put(zoom(box, 1 / 1.1))}>
                <Minus className="h-4 w-4" />
              </StudioIconButton>
              <span className="min-w-[92px] text-center text-xs tabular-nums text-st-subtle">
                {box.width} × {box.height}
              </span>
              <StudioIconButton label="Más grande" onClick={() => put(zoom(box, 1.1))}>
                <Plus className="h-4 w-4" />
              </StudioIconButton>
            </div>
          </div>
        </StudioCard>

        <div className="flex min-w-0 flex-col gap-[18px]">
          <StudioCard className="flex items-center gap-3 px-4 py-3">
            <MonitorPlay className={cn("h-5 w-5 shrink-0", showing ? "text-st-live-ink" : "text-st-subtle")} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-st-ink">{onAir.playId ? `En OBS: @${onAir.name}` : onAir.tableId ? "En OBS: una tanda" : "En OBS: nada"}</span>
            {showing ? (
              <StudioButton size="sm" onClick={() => void obs({ playId: null })}>
                <X className="h-3.5 w-3.5" /> Quitar
              </StudioButton>
            ) : null}
          </StudioCard>
          <StudioCard>
            <StudioCardHeader title="Medidas listas" />
            <div className="grid grid-cols-2 gap-2 p-4">
              {GAME_BOXES.map((preset) => (
                <StudioButton key={preset.label} variant={same(box, preset.box) ? "gold" : "secondary"} onClick={() => put(preset.box)}>
                  {preset.label}
                </StudioButton>
              ))}
            </div>
            {safe ? null : <div className="px-4 pb-4 text-xs text-st-warn-ink">Se sale del cuadro punteado: en el teléfono de la gente, Palmstreet puede tapar una parte.</div>}
          </StudioCard>
          <StudioCard>
            <StudioCardHeader title="Cuándo sale" />
            <div className="flex flex-col gap-4 p-4">
              <div className="flex flex-col gap-1.5">
                <StudioSegmented
                  fullWidth
                  value={onAir.auto ? "auto" : "manual"}
                  onChange={(v) => void obs({ auto: v === "auto" })}
                  options={[
                    { value: "auto", label: "Sale sola" },
                    { value: "manual", label: "La pongo yo" },
                  ]}
                />
                <p className="text-xs text-st-subtle">{onAir.auto ? "Aparece al darles acceso (o al empezar una partida de uno) y se quita sola al terminar." : "Con el botón «Poner en OBS» de cada tanda o partida, en «Jugar»."}</p>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-st-text">Sonido del juego en OBS</span>
                <StudioSegmented
                  fullWidth
                  value={onAir.sound ? "on" : "off"}
                  onChange={(v) => void obs({ sound: v === "on" })}
                  options={[
                    { value: "on", label: "Con sonido" },
                    { value: "off", label: "Sin sonido" },
                  ]}
                />
                <p className="text-xs text-st-subtle">Vale desde la siguiente partida.</p>
              </div>
            </div>
          </StudioCard>
        </div>
      </div>
    </StudioPage>
  );
}
