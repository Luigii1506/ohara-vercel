"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  SAFE_MARGIN_MM,
  cutGuideSegments,
  type CutGuides,
  type SheetLayout,
} from "@/lib/print/proxyLayout";
import { useI18n } from "@/components/i18n/I18nProvider";

export type PreviewCard = { key: string; src: string; name: string } | null;

/**
 * La hoja tal cual sale impresa: un SVG en milímetros (viewBox = tamaño del papel), así lo que se ve es lo que se
 * imprime. Arrastrar la cuadrícula (mouse o dedo) la mueve en pasos de 0.5 mm; con el foco, las flechas también
 * (Shift = 5 mm). En rojo, las orillas donde una carta queda a menos de 3 mm del borde.
 */
export function SheetPreview({
  layout,
  cards,
  guides,
  onNudge,
  className,
}: {
  layout: SheetLayout;
  cards: PreviewCard[];
  guides: CutGuides;
  /** Mover la cuadrícula: delta en mm. */
  onNudge: (dx: number, dy: number) => void;
  className?: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const { tx } = useI18n();
  const { page, grid } = layout;
  const segments = cutGuideSegments(layout, guides);

  // Pixeles de pantalla → milímetros del papel.
  const toMm = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: 0, y: 0 };
    const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: point.x, y: point.y };
  };

  const onPointerDown = (event: React.PointerEvent<SVGRectElement>) => {
    if (event.button !== 0) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    drag.current = { ...toMm(event.clientX, event.clientY), moved: false };
    setDragging(true);
  };
  const onPointerMove = (event: React.PointerEvent<SVGRectElement>) => {
    const start = drag.current;
    if (!start) return;
    const now = toMm(event.clientX, event.clientY);
    const dx = Math.round((now.x - start.x) * 2) / 2;
    const dy = Math.round((now.y - start.y) * 2) / 2;
    if (dx || dy) {
      onNudge(dx, dy);
      drag.current = { x: start.x + dx, y: start.y + dy, moved: true };
    }
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };

  const onKeyDown = (event: React.KeyboardEvent<SVGSVGElement>) => {
    const step = event.shiftKey ? 5 : 0.5;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    onNudge(move[0], move[1]);
  };

  const tight = new Set(layout.issues.tight);
  const band = SAFE_MARGIN_MM;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${page.width} ${page.height}`}
      role="img"
      aria-label={tx(
        "Vista previa de la hoja. Arrastra las cartas o usa las flechas del teclado para moverlas.",
        "Sheet preview. Drag the cards or use the arrow keys to move them.",
      )}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className={cn(
        "block h-auto max-h-full w-auto max-w-full touch-none select-none rounded-[3px] bg-white shadow-oh-pop outline-none ring-oh-gold focus-visible:ring-2",
        className,
      )}
      style={{ aspectRatio: `${page.width} / ${page.height}` }}
    >
      <defs>
        <pattern id="oh-tight" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="1" height="2" fill="rgb(220 38 38 / 0.28)" />
        </pattern>
      </defs>

      {/* Zonas donde la carta queda demasiado pegada a la orilla. */}
      {tight.has("top") ? <rect x={0} y={0} width={page.width} height={band} fill="url(#oh-tight)" /> : null}
      {tight.has("bottom") ? <rect x={0} y={page.height - band} width={page.width} height={band} fill="url(#oh-tight)" /> : null}
      {tight.has("left") ? <rect x={0} y={0} width={band} height={page.height} fill="url(#oh-tight)" /> : null}
      {tight.has("right") ? <rect x={page.width - band} y={0} width={band} height={page.height} fill="url(#oh-tight)" /> : null}

      {/* Cartas */}
      {layout.slots.map((slot, index) => {
        const card = cards[index] ?? null;
        return card ? (
          <image
            key={`${index}-${card.key}`}
            href={card.src}
            x={slot.x}
            y={slot.y}
            width={slot.width}
            height={slot.height}
            preserveAspectRatio="none"
          />
        ) : (
          <rect
            key={`empty-${index}`}
            x={slot.x + 0.4}
            y={slot.y + 0.4}
            width={slot.width - 0.8}
            height={slot.height - 0.8}
            rx={2.5}
            fill="rgb(16 38 66 / 0.03)"
            stroke="rgb(16 38 66 / 0.18)"
            strokeWidth={0.5}
            strokeDasharray="2 1.5"
          />
        );
      })}

      {/* Líneas de corte (fuera de las cartas) */}
      {segments.map((s, index) => (
        <line key={index} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="rgb(120 120 120)" strokeWidth={0.35} />
      ))}

      {/* Asa para arrastrar: toda la cuadrícula */}
      <rect
        x={grid.x}
        y={grid.y}
        width={grid.width}
        height={grid.height}
        fill="transparent"
        stroke={dragging ? "rgb(233 184 63)" : "transparent"}
        strokeWidth={0.8}
        className={dragging ? "cursor-grabbing" : "cursor-grab"}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
    </svg>
  );
}
