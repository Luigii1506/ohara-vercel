"use client";

import { SalaPanel } from "@/components/juegos/studio/SalaPanel";
import { useSalaBoard } from "@/components/juegos/studio/useSalaBoard";
import { StudioPage } from "@/components/studio/ui";

/** Studio → Juegos → Sala: lo mismo que la columna «Sala» de En vivo, en grande. */
export default function SalaClient() {
  const sala = useSalaBoard();
  return (
    <StudioPage>
      <SalaPanel sala={sala} wide />
    </StudioPage>
  );
}
