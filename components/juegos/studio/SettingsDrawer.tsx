"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Play, X } from "lucide-react";
import { chestApi, errorText } from "@/components/juegos/studio/shared";
import { StudioBanner, StudioButton, StudioField, StudioIconButton, StudioInput } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { ChestSettings } from "@/lib/chests";
import { CHEST_MODELS, GAMES, MAX_BERRIES, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Producto de Palmstreet que da partida y lo propio de cada juego. Todo se guarda solo. (Prender y apagar: en la página.) */
export function SettingsDrawer({
  open,
  game,
  settings,
  onClose,
  onSaved,
  onTry,
}: {
  open: boolean;
  game: GameKey;
  settings: ChestSettings;
  onClose: () => void;
  onSaved: () => void;
  onTry: (settings: ChestSettings) => void;
}) {
  const [draft, setDraft] = useState(settings);
  const [found, setFound] = useState<{ name: string; orders: number; plays: number }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saved = useRef(settings);
  const product = draft.productMatch.trim();

  useEffect(() => {
    if (!open) return;
    setDraft(settings);
    saved.current = settings;
    setError(null);
    // Solo al abrir: mientras escribe, lo que llega del servidor no le pisa el texto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async (patch: Partial<ChestSettings>) => {
    try {
      const { settings: next } = await chestApi<{ settings: ChestSettings }>("", { op: "settings", ...patch });
      saved.current = next;
      setDraft((prev) => ({ ...next, productMatch: prev.productMatch, berries: prev.berries }));
      setError(null);
      onSaved();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const berries = draft.berries[game].join();
  useEffect(() => {
    if (!open || berries === saved.current.berries[game].join()) return;
    const timer = window.setTimeout(() => void save({ berries: { [game]: berries.split(",").map(Number) } as ChestSettings["berries"] }), 700);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, game, berries]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (product !== saved.current.productMatch) void save({ productMatch: product });
      if (product.length < 3) return setFound(null);
      chestApi<{ products: { name: string; orders: number; plays: number }[] }>(`?product=${encodeURIComponent(product)}`)
        .then((r) => setFound(r.products))
        .catch(() => setFound(null));
    }, 700);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product]);

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg">
      <div className="flex max-h-[80vh] flex-col gap-5 overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-st-ink">Ajustes de «{GAMES[game].name.es}»</h2>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>

        <StudioField label="Producto en Palmstreet" hint="Vale para todos los juegos. Escribe una parte del nombre. Cada sobre comprado da 1 ficha («3 Sobres» = 3).">
          <StudioInput value={draft.productMatch} maxLength={80} placeholder="Ej. Sobre de One Piece TCG" onChange={(e) => setDraft((prev) => ({ ...prev, productMatch: e.target.value }))} />
        </StudioField>
        {found ? (
          <div className="-mt-3 text-xs text-st-subtle">
            {found.length ? (
              <>
                En los últimos 30 días coincide con:
                <ul className="mt-1 flex flex-col gap-0.5">
                  {found.map((p) => (
                    <li key={p.name} className="text-st-text">
                      {p.name} <span className="text-st-subtle">· {p.orders === 1 ? "1 compra" : `${p.orders} compras`} · da {p.plays === 1 ? "1 ficha" : `${p.plays} fichas`}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              "Nadie ha comprado algo con ese nombre todavía."
            )}
          </div>
        ) : null}

        {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-st-text">{GAMES[game].table ? "Berries por lugar" : "Berries por partida"}</span>
          <div className="grid grid-cols-4 gap-2">
            {draft.berries[game].map((amount, i) => (
              <label key={i} className="flex flex-col gap-1 text-xs text-st-subtle">
                {GAMES[game].table ? `${i + 1}.º lugar` : "Berries"}
                <StudioInput
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_BERRIES}
                  value={amount}
                  onChange={(e) => {
                    const value = Math.min(MAX_BERRIES, Math.max(0, Math.floor(Number(e.target.value)) || 0));
                    setDraft((prev) => ({ ...prev, berries: { ...prev.berries, [game]: prev.berries[game].map((n, k) => (k === i ? value : n)) } }));
                  }}
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-st-subtle">{GAMES[game].table ? "Se les dan solos al terminar la mesa. 0 = sin Berries." : "Se le dan solos al terminar su partida. 0 = sin Berries."}</p>
        </div>

        {game === "cofres" ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-st-text">¿Quién atiende?</span>
          <div role="radiogroup" aria-label="¿Quién atiende?" className="grid grid-cols-2 gap-2.5">
            {CHEST_MODELS.map((model) => {
              const active = draft.model === model.value;
              return (
                <button
                  key={model.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setDraft((prev) => ({ ...prev, model: model.value }));
                    void save({ model: model.value });
                  }}
                  className={cn(
                    "flex flex-col gap-2 rounded-st-md border bg-st-surface p-2 text-left transition-colors",
                    active ? "border-st-gold ring-[3px] ring-st-gold/15" : "border-st-border hover:border-st-subtle/40",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/juegos/cofres/${model.value}.webp`} alt="" className="aspect-square w-full rounded-st-sm bg-st-muted object-cover" />
                  <span className="flex items-center justify-between gap-1 px-1 text-[13px] font-medium text-st-ink">
                    {model.label}
                    {active ? <Check className="h-4 w-4 text-st-gold-ink" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        ) : null}

        <StudioButton size="lg" onClick={() => onTry(draft)}>
          <Play className="h-4 w-4" /> Probar el juego
        </StudioButton>
      </div>
    </BaseDrawer>
  );
}
