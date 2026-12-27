"use client";

import { useState } from "react";
import QRCode from "react-qr-code";
import { Copy, FlaskConical, Pause, Pencil, Play, RefreshCw } from "lucide-react";
import { NameDrawer, type NameTarget } from "@/components/juegos/studio/NameDrawer";
import { chestApi, errorText } from "@/components/juegos/studio/shared";
import { useSalaBoard } from "@/components/juegos/studio/useSalaBoard";
import { StudioBadge, StudioBanner, StudioButton, StudioCard, StudioCardHeader, StudioIconButton } from "@/components/studio/ui";
import { GAMES, SEAT_COLORS, testName, type GameKey } from "@/lib/chests/rules";

const linkOf = (href: string) => `${window.location.origin}${href}`;

/** Mesa de prueba: un QR por lugar para probar un juego con teléfonos, sin live, sin fichas ni premios. Cada quien puede salir con el nombre que quieras. */
export function TestMesa({ game }: { game: GameKey }) {
  const { board, error, setError, busy, act, load } = useSalaBoard();
  const [naming, setNaming] = useState<NameTarget | null>(null);
  const table = board?.test ?? null;
  const mine = table?.game === game ? table : null;
  const playing = mine?.status === "PLAYING";
  const ready = mine?.seats.filter((s) => s.ready).length ?? 0;
  const newLink = async (color: number) => {
    try {
      const { href } = await chestApi<{ href: string }>("", { op: "test_link", id: mine!.id, place: color });
      await navigator.clipboard.writeText(linkOf(href)).catch(() => null);
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      <StudioCard>
        <StudioCardHeader title={mine ? `Mesa de prueba · ${GAMES[game].name.es}` : "Mesa de prueba"} description="Un teléfono por lugar. No gasta fichas ni da Berries." />
        {mine ? (
          <div className="flex flex-col gap-4 p-4">
            {mine.error ? <StudioBanner tone="danger">{mine.error}</StudioBanner> : null}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {mine.seats.map((seat) => (
                <li key={seat.color} className="flex flex-col items-center gap-2 rounded-st-md border border-st-border p-3">
                  {playing || !seat.href ? null : (
                    <div className="rounded-st-sm bg-[#fff] p-1.5">
                      <QRCode value={linkOf(seat.href)} size={96} />
                    </div>
                  )}
                  <span className="flex max-w-full items-center gap-1.5 text-[13px] font-medium text-st-ink">
                    <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SEAT_COLORS[seat.color] }} />
                    <span className="truncate">{seat.name}</span>
                  </span>
                  <StudioBadge tone={seat.ready ? "success" : seat.away ? "warning" : "neutral"}>{seat.ready ? "Adentro" : seat.away ? "Se salió" : "No ha entrado"}</StudioBadge>
                  {playing || !seat.href ? null : (
                    <>
                      <div className="flex gap-1">
                        <a href={seat.href} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-st-sm border border-st-border bg-st-surface px-2.5 text-xs font-medium text-st-ink hover:bg-st-hover">
                          Abrir
                        </a>
                        <StudioIconButton label={`Copiar link de ${seat.name}`} onClick={() => void navigator.clipboard.writeText(linkOf(seat.href!))}>
                          <Copy className="h-4 w-4" />
                        </StudioIconButton>
                        <StudioIconButton label={`Link nuevo para ${seat.name}: el de antes deja de servir`} disabled={busy} onClick={() => void newLink(seat.color)}>
                          <RefreshCw className="h-4 w-4" />
                        </StudioIconButton>
                      </div>
                      <StudioButton size="sm" variant="ghost" disabled={busy} onClick={() => setNaming({ tableId: mine.id, color: seat.color, name: seat.name })}>
                        <Pencil className="h-3.5 w-3.5" /> {seat.name === testName(seat.color) ? "Elegir quién" : "Cambiar"}
                      </StudioButton>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              {playing ? (
                <StudioButton size="lg" variant="primary" disabled={busy} onClick={() => void act({ op: "table_pause", id: mine.id, stop: !mine.paused })}>
                  {mine.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />} {mine.paused ? "Seguir" : "Pausar"}
                </StudioButton>
              ) : (
                <StudioButton size="lg" variant="primary" disabled={busy || ready < (GAMES[game].table?.min ?? 1)} onClick={() => void act({ op: "table_start", id: mine.id })}>
                  <Play className="h-4 w-4" /> Empezar
                </StudioButton>
              )}
              {mine.watch ? (
                <a href={mine.watch} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-st border border-st-border bg-st-surface px-4 text-sm font-medium text-st-ink hover:bg-st-hover">
                  Ver
                </a>
              ) : null}
              <StudioButton size="lg" variant="danger-ghost" disabled={busy} onClick={() => void act({ op: "test_end", id: mine.id })}>
                Cerrar
              </StudioButton>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 p-4">
            <StudioButton size="lg" disabled={busy || !board} onClick={() => void act({ op: "test", game })}>
              <FlaskConical className="h-4 w-4" /> Abrir mesa de prueba
            </StudioButton>
            {table ? <span className="text-[13px] text-st-subtle">Se cierra la que tienes abierta de «{GAMES[table.game].name.es}».</span> : null}
          </div>
        )}
      </StudioCard>
      <NameDrawer target={naming} busy={busy} onClose={() => setNaming(null)} onPick={(who) => void act({ op: "test_name", id: naming!.tableId, place: naming!.color, ...(who ?? {}) })} />
    </>
  );
}
