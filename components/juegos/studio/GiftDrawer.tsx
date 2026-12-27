"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ensurePerson, personHint, personTitle, useFindPeople, type FoundPerson } from "@/components/customers/useFindPeople";
import { chestApi, errorText, liveLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBanner, StudioButton, StudioField, StudioIconButton, StudioSearchInput, StudioSegmented } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { ChestBoard } from "@/lib/chests";
import { GAMES, type GameKey } from "@/lib/chests/rules";

/** Dar fichas a quien yo elija: extra (cuenta como cualquiera) o desempate (solo decide entre empatados). */
export function GiftDrawer({
  open,
  game,
  liveId,
  liveName,
  onClose,
  onDone,
}: {
  open: boolean;
  game: GameKey;
  liveId: string | null;
  liveName: ChestBoard["lives"][number] | null;
  onClose: () => void;
  onDone: (notice: string) => void;
}) {
  const [source, setSource] = useState<"extra" | "tiebreak">("extra");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<FoundPerson[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setChosen([]);
    setQuery("");
    setSource("extra");
    setError(null);
  }, [open]);

  const { people, ready, failed } = useFindPeople(query, open);
  const found = people.filter((p) => !chosen.some((c) => c.key === p.key)).slice(0, 8);

  const give = async () => {
    setBusy(true);
    setError(null);
    try {
      const customerIds = await Promise.all(chosen.map(ensurePerson));
      const { made } = await chestApi<{ made: { name: string }[] }>("", { op: "gift", game, source, liveId, customerIds });
      onDone(`Listo: ${made.map((m) => `@${m.name}`).join(", ")} ya ${made.length === 1 ? "tiene su ficha" : "tienen su ficha"}.${GAMES[game].table ? " Ya están en la fila." : " Mándales su código desde la tabla."}`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg">
      <div className="flex max-h-[80vh] flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <h2 className="text-lg font-semibold text-st-ink">Dar fichas de «{GAMES[game].name.es}»</h2>
            {liveName ? <span className="text-[13px] text-st-subtle">Para el live del {liveLabel(liveName)}</span> : null}
          </div>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        {GAMES[game].table ? null : (
        <div className="flex flex-col gap-1.5">
          <StudioSegmented
            fullWidth
            value={source}
            onChange={setSource}
            options={[
              { value: "extra", label: "Ficha extra" },
              { value: "tiebreak", label: "Desempate" },
            ]}
          />
          <p className="text-xs text-st-subtle">
            {source === "extra" ? "Cuenta como cualquier otra: vale su mejor partida." : "No cambia su marcador: solo decide entre los que quedaron iguales."}
          </p>
        </div>
        )}
        <StudioField label="¿A quién?">
          <StudioSearchInput value={query} onChange={setQuery} placeholder="Nombre o @usuario" autoFocus />
        </StudioField>
        {query.trim().length >= 2 ? (
          <div className="flex flex-col overflow-hidden rounded-st border border-st-border-soft">
            {found.length ? (
              found.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => {
                    setChosen((prev) => [...prev, p]);
                    setQuery("");
                  }}
                  className="flex items-center gap-2.5 border-b border-st-border-soft px-3 py-2 text-left last:border-b-0 hover:bg-st-hover"
                >
                  <Avatar url={p.avatarUrl} name={p.name} size={26} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium text-st-ink">{personTitle(p)}</span>
                    <span className="truncate text-xs text-st-subtle">{personHint(p)}</span>
                  </span>
                </button>
              ))
            ) : (
              <span className="px-3 py-2.5 text-xs text-st-subtle">{failed ? "Sin conexión. Reintentando…" : ready ? "Nadie con ese nombre ha entrado al live" : "Buscando…"}</span>
            )}
          </div>
        ) : null}
        {chosen.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {chosen.map((p) => (
              <li key={p.key} className="flex items-center gap-1.5 rounded-st-sm border border-st-border bg-st-surface py-1 pl-1.5 pr-1 text-[13px] text-st-ink">
                <Avatar url={p.avatarUrl} name={p.name} size={20} />
                {p.name}
                <button
                  type="button"
                  aria-label={`Quitar a ${p.name}`}
                  onClick={() => setChosen((prev) => prev.filter((x) => x.key !== p.key))}
                  className="grid h-6 w-6 place-items-center rounded text-st-subtle hover:bg-st-hover hover:text-st-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
        <StudioButton variant="primary" size="lg" disabled={!chosen.length || busy} onClick={() => void give()}>
          {chosen.length > 1 ? `Dar ${chosen.length} fichas` : "Dar ficha"}
        </StudioButton>
      </div>
    </BaseDrawer>
  );
}
