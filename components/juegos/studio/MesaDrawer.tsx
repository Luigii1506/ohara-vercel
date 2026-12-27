"use client";

import { useEffect, useState } from "react";
import { DrawerFrame, useLast } from "@/components/juegos/studio/DrawerFrame";
import { GamePick, LevelPick, SizePick } from "@/components/juegos/studio/parts";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { StudioBanner, StudioButton } from "@/components/studio/ui";
import { sizesOf, type GameKey, type GameLevel } from "@/lib/chests/rules";
import type { NextMesa } from "@/lib/chests/sala";

/** Agregar una mesa a la lista, o cambiarle el juego, las personas o la dificultad a una que sigue. */
export function MesaDrawer({ target, sala, onClose }: { target: NextMesa | "new" | null; sala: SalaState; onClose: () => void }) {
  const open = target !== null;
  const shown = useLast(target);
  const [game, setGame] = useState<GameKey | null>(null);
  const [size, setSize] = useState(1);
  const [level, setLevel] = useState<GameLevel | null>(null);
  const { setError } = sala;
  useEffect(() => {
    if (target === null) return;
    setError(null);
    setGame(target === "new" ? null : target.game);
    setSize(target === "new" ? 1 : target.size);
    setLevel(target === "new" ? null : target.level);
    // Solo al abrirlo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const adding = shown === "new" || shown === null;
  const add = async () => {
    if (await sala.act({ op: "mesa_add", game, size, level })) onClose();
  };
  /** Una que ya está en la lista se guarda sola con cada cambio. */
  const put = (next: { game: GameKey; size: number; level: GameLevel | null }) => {
    setGame(next.game);
    setSize(next.size);
    setLevel(next.level);
    if (!adding) void sala.act({ op: "mesa_set", id: shown.id, ...next });
  };
  return (
    <DrawerFrame
      open={open}
      title={adding ? "Agregar mesa" : `Mesa ${shown.number}`}
      onClose={onClose}
      width="max-w-xl"
      footer={
        <>
          {sala.error ? <StudioBanner tone="danger">{sala.error}</StudioBanner> : null}
          {adding ? (
            <StudioButton variant="primary" size="lg" className="h-12 w-full text-base" disabled={!game || sala.busy} onClick={() => void add()}>
              {game ? "Agregar" : "Elige el juego"}
            </StudioButton>
          ) : (
            <div className="flex gap-2">
              <StudioButton size="lg" variant="danger-ghost" className="h-12" disabled={sala.busy} onClick={() => void sala.act({ op: "mesa_drop", id: shown.id }).then((ok) => ok && onClose())}>
                Quitar de la lista
              </StudioButton>
              <StudioButton size="lg" className="h-12 flex-1 text-base" onClick={onClose}>
                Listo
              </StudioButton>
            </div>
          )}
        </>
      }
    >
      <GamePick value={game} onChange={(next) => next !== game && put({ game: next, size: sizesOf(next).at(-1)!, level: null })} />
      {game ? (
        <>
          <SizePick game={game} value={size} onChange={(next) => put({ game, size: next, level })} />
          <LevelPick key={game} game={game} value={level} onChange={(next) => put({ game, size, level: next })} />
        </>
      ) : null}
    </DrawerFrame>
  );
}
