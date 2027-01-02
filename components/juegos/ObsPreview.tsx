"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Pick } from "@/components/juegos/GameRules";
import { ObsCamera } from "@/components/juegos/ObsCamera";
import { callaJuego } from "@/components/juegos/envivo/sonido";
import { SAFE_ZONE, gameFrame } from "@/components/live-overlay/overlayTheme";
import { Button, ResponsiveModal, Segmented } from "@/components/oh";
import { DEFAULT_GAME_BOX, GAMES, GAME_BOXES, OVERLAY_SIZE, camMessage, camerasOf, canSkipIntro, hasCameras, isTableGame, stageHref, stageNames, stageSizes, type GameBox, type GameKey, type GameOptions, type ObsCam, type StagePreview } from "@/lib/chests/rules";

/**
 * «Ver en OBS» (dueño 2027-01-01: «que me permita ver cómo se vería en el OBS una partida, para ver si necesito hacer cambio de cámaras»): solo ADMIN, en cada juego de
 * /juegos. Es el mismo juego y el mismo marco que pinta el overlay (live-overlay/scenes/Chests.tsx), con las reglas de la tarjeta y jugado por
 * computadoras; los de una persona, su última partida. Nada de aquí cambia el stream: para eso está Studio → Juegos → En el stream.
 */
const same = (a: GameBox, b: GameBox) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
/** El lugar que ocupa el marco y su sombra al ver solo el juego. */
const AIR = 16;

export function ObsPreview({ game, options, stage, onClose }: { game: GameKey; options: GameOptions; stage: StagePreview | null; onClose: () => void }) {
  const { tx, lang } = useI18n();
  const today = stage?.box ?? DEFAULT_GAME_BOX;
  const table = isTableGame(game);
  const sizes = table ? stageSizes(game, options) : [1];
  /** Como dicen las reglas de la tarjeta. */
  const solo: ObsCam = hasCameras(game) ? (camerasOf(game, options) === 1 ? "una" : "dos") : "auto";
  const [whole, setWhole] = useState(false);
  const [box, setBox] = useState(today);
  const [people, setPeople] = useState(() => sizes.reduce((best, n) => (n <= 6 ? n : best), sizes[0]));
  const [intro, setIntro] = useState(true);
  const [cam, setCam] = useState<ObsCam>(solo);
  const [round, setRound] = useState(0);
  const href = table ? stageHref(game, options, people, intro) : (stage?.replays[game] ?? null);

  const boxes = [{ value: -1, label: tx("Como sale hoy", "As it is today") }, ...GAME_BOXES.flatMap((b, i) => (same(b.box, today) ? [] : [{ value: i, label: lang === "es" ? b.label : b.en }]))];
  const again = () => {
    callaJuego();
    setRound((n) => n + 1);
  };

  return (
    <ResponsiveModal open onOpenChange={(open) => (open ? null : onClose())} title={GAMES[game].name[lang]} description={tx("Así se ve en OBS. Aquí puedes probar lo que quieras: tu stream no cambia.", "This is how it looks in OBS. Try anything here: your stream won’t change.")} size="xl" fullOnMobile>
      {href ? (
        <div className="grid items-start gap-6 pt-1 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
          {/* Siempre a la vista mientras se cambian las opciones. */}
          <div className="sticky top-0 z-10 flex min-w-0 flex-col items-center gap-3 bg-oh-raised pb-3 [--alto:42dvh] lg:pb-0 lg:[--alto:62dvh]">
            <Segmented
              ariaLabel={tx("Qué se ve", "What you see")}
              value={whole ? "todo" : "juego"}
              onChange={(v) => setWhole(v === "todo")}
              options={[
                { value: "juego", label: tx("Solo el juego", "Just the game") },
                { value: "todo", label: tx("Toda la pantalla", "Whole screen") },
              ]}
            />
            <Stage key={`${href}:${round}`} href={href} box={box} whole={whole} cam={cam} title={GAMES[game].name[lang]} onDone={table ? null : again} />
          </div>
          <div className="flex flex-col gap-6">
            <ObsCamera live={false} game={game} seats={stageNames(people).map((name, color) => ({ name, color }))} cam={cam} onChange={async (next) => setCam(next)} />
            {sizes.length > 1 ? (
              <Pick
                title={tx("¿Cuántos juegan?", "How many play?")}
                value={people}
                options={sizes.map((n) => ({ value: n, label: String(n) }))}
                onChange={(n) => {
                  setPeople(n);
                  setCam(solo); // esa persona puede ya no estar
                }}
              />
            ) : null}
            <Pick
              title={tx("Tamaño de la ventana", "Window size")}
              value={boxes.find((b) => same(b.value < 0 ? today : GAME_BOXES[b.value].box, box))?.value ?? -1}
              options={boxes}
              onChange={(i) => setBox(i < 0 ? today : GAME_BOXES[i].box)}
            />
            {canSkipIntro(game) ? (
              <Pick
                title={tx("Empieza", "Starts")}
                value={intro ? 1 : 0}
                options={[
                  { value: 1, label: tx("Con la entrada", "With the intro") },
                  { value: 0, label: tx("Ya jugando", "Already playing") },
                ]}
                onChange={(v) => setIntro(v === 1)}
              />
            ) : null}
            <div className="flex flex-col items-start gap-3">
              <Button variant="secondary" onClick={again}>
                <RotateCcw className="h-4 w-4" aria-hidden />
                {table ? tx("Otra partida", "Another game") : tx("Verla otra vez", "Watch it again")}
              </Button>
              <a href={`/studio/juegos/todos?juego=${game}&ver=stream`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-oh-heading underline underline-offset-4">
                {tx("Cambiar tamaño y lugar en tu stream", "Change size and place on your stream")}
              </a>
            </div>
          </div>
        </div>
      ) : (
        <p className="py-10 text-center text-[15px] text-oh-subtle">{tx("Este juego se ve con una partida ya jugada, y todavía no hay ninguna.", "This one is shown with a game someone already played, and there isn’t one yet.")}</p>
      )}
    </ResponsiveModal>
  );
}

/** El lienzo de OBS a escala. Cambiar de vista o de tamaño no vuelve a empezar la partida. */
function Stage({ href, box, whole, cam, title, onDone }: { href: string; box: GameBox; whole: boolean; cam: ObsCam; title: string; /** Una partida repetida terminó (las demás ya van en bucle). */ onDone: (() => void) | null }) {
  const { tx } = useI18n();
  const area = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, setWidth] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  const edge = box.width >= OVERLAY_SIZE.width;
  const pad = edge ? 0 : AIR;
  const view = whole ? { x: 0, y: 0, ...OVERLAY_SIZE } : { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 };
  const ratio = view.width / view.height;

  useEffect(() => {
    const node = area.current;
    if (!node) return;
    const measure = new ResizeObserver(() => setWidth(node.clientWidth));
    measure.observe(node);
    return () => measure.disconnect();
  }, []);
  useEffect(() => callaJuego, []);
  useEffect(() => {
    const since = Date.now();
    const message = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      // Si no cargó también avisa, enseguida: no se reintenta sin parar.
      if ((event.data?.juego === "done" || event.data?.cofres === "done") && Date.now() - since > 8000) done.current?.();
    };
    window.addEventListener("message", message);
    return () => window.removeEventListener("message", message);
  }, []);
  // Igual que en el overlay. Se repite porque la prueba no avisa cuándo ya cargó.
  useEffect(() => {
    const tell = () => frame.current?.contentWindow?.postMessage(camMessage(cam, 2, null), window.location.origin);
    tell();
    const timer = window.setInterval(tell, 1000);
    return () => window.clearInterval(timer);
  }, [cam]);

  return (
    <div ref={area} className="relative select-none overflow-hidden rounded-oh-card bg-[#20242c]" style={{ width: `min(100%, calc(var(--alto) * ${ratio}))`, aspectRatio: ratio }}>
      <div className="absolute left-0 top-0 origin-top-left" style={{ ...OVERLAY_SIZE, transform: `scale(${width / view.width}) translate(${-view.x}px, ${-view.y}px)`, visibility: width ? undefined : "hidden" }}>
        {whole ? (
          <>
            <span className="absolute inset-x-0 top-[90px] text-center text-[22px] text-white/50">{tx("Palmstreet tapa esta parte", "Palmstreet covers this part")}</span>
            <span className="absolute inset-x-0 bottom-[90px] text-center text-[22px] text-white/50">{tx("Aquí van el chat y los botones", "Chat and buttons go here")}</span>
            <span className="absolute rounded-lg border-2 border-dashed border-white/60" style={SAFE_ZONE} />
          </>
        ) : null}
        <div className="absolute" style={{ ...gameFrame(edge), left: box.x, top: box.y, width: box.width, height: box.height }}>
          <iframe ref={frame} src={href} title={title} allow="autoplay" tabIndex={-1} className="pointer-events-none block h-full w-full border-0" />
        </div>
      </div>
    </div>
  );
}
