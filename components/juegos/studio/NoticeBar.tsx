"use client";

import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { StudioBanner, StudioButton } from "@/components/studio/ui";

/** Lo que acaba de pasar, con «Deshacer». El mismo en la sala y dentro de sus cajones. */
export function NoticeBar({ sala }: { sala: SalaState }) {
  const { notice, busy, act, setNotice } = sala;
  if (!notice) return null;
  const { text, undo, more } = notice;
  return (
    <StudioBanner
      tone="success"
      onDismiss={() => setNotice(null)}
      action={
        undo || more ? (
          <span className="flex gap-1.5">
            {more ? (
              <StudioButton size="sm" disabled={busy} onClick={() => void act(more.body, { text: more.text, undo: more.undo })}>
                {more.label}
              </StudioButton>
            ) : null}
            {undo ? (
              <StudioButton size="sm" disabled={busy} onClick={() => void act(undo)}>
                Deshacer
              </StudioButton>
            ) : null}
          </span>
        ) : undefined
      }
    >
      {text}
    </StudioBanner>
  );
}
