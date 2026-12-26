"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { chestApi, errorText, liveLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { StudioBanner, StudioButton, StudioField, StudioIconButton, StudioSearchInput, StudioSegmented } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { ChestBoard } from "@/lib/chests";
import { GAMES, type GameKey } from "@/lib/chests/rules";

type Person = { id: number; name: string; avatarUrl: string | null; identities: { key: string; label: string }[]; messages: number };

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/^@+/, "").trim();
const nameOf = (p: Person) => p.identities.find((i) => i.key.startsWith("ps:"))?.label.replace(/^@+/, "") ?? p.name;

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
  const [people, setPeople] = useState<Person[] | null>(null);
  const [source, setSource] = useState<"extra" | "tiebreak">("extra");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setChosen([]);
    setQuery("");
    setSource("extra");
    setError(null);
    fetch("/api/admin/customers?mode=search", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("No se pudieron cargar los clientes"))))
      .then((json) => setPeople(json.customers))
      .catch((e) => setError(errorText(e)));
  }, [open]);

  const found = useMemo(() => {
    const q = fold(query);
    if (q.length < 2 || !people) return [];
    const taken = new Set(chosen.map((p) => p.id));
    return people
      .filter((p) => !taken.has(p.id) && [p.name, ...p.identities.map((i) => i.label)].some((text) => fold(text).includes(q)))
      .sort((a, b) => Number(fold(nameOf(b)).startsWith(q)) - Number(fold(nameOf(a)).startsWith(q)) || b.messages - a.messages)
      .slice(0, 8);
  }, [people, query, chosen]);

  const give = async () => {
    setBusy(true);
    setError(null);
    try {
      const { made } = await chestApi<{ made: { name: string }[] }>("", { op: "gift", game, source, liveId, customerIds: chosen.map((p) => p.id) });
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
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setChosen((prev) => [...prev, p]);
                    setQuery("");
                  }}
                  className="flex items-center gap-2.5 border-b border-st-border-soft px-3 py-2 text-left last:border-b-0 hover:bg-st-hover"
                >
                  <Avatar url={p.avatarUrl} name={nameOf(p)} size={26} />
                  <span className="truncate text-sm font-medium text-st-ink">{nameOf(p)}</span>
                </button>
              ))
            ) : (
              <span className="px-3 py-2.5 text-xs text-st-subtle">{people ? "Nadie con ese nombre en Clientes" : "Buscando…"}</span>
            )}
          </div>
        ) : null}
        {chosen.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {chosen.map((p) => (
              <li key={p.id} className="flex items-center gap-1.5 rounded-st-sm border border-st-border bg-st-surface py-1 pl-1.5 pr-1 text-[13px] text-st-ink">
                <Avatar url={p.avatarUrl} name={nameOf(p)} size={20} />
                {nameOf(p)}
                <button
                  type="button"
                  aria-label={`Quitar a ${nameOf(p)}`}
                  onClick={() => setChosen((prev) => prev.filter((x) => x.id !== p.id))}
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
