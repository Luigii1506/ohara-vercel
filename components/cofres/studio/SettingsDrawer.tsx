"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Play, X } from "lucide-react";
import { chestApi, errorText } from "@/components/cofres/studio/shared";
import { StudioBanner, StudioButton, StudioField, StudioIconButton, StudioInput, StudioSegmented } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { ChestSettings } from "@/lib/chests";
import { CHEST_MODELS, type ChestModel } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Producto de Palmstreet que da partida, qué Ohara chan atiende y prendido/apagado. Todo se guarda solo. */
export function SettingsDrawer({
  open,
  settings,
  onClose,
  onSaved,
  onTry,
}: {
  open: boolean;
  settings: ChestSettings;
  onClose: () => void;
  onSaved: () => void;
  onTry: (model: ChestModel) => void;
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
      setDraft((prev) => ({ ...next, productMatch: prev.productMatch }));
      setError(null);
      onSaved();
    } catch (e) {
      setError(errorText(e));
    }
  };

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
          <h2 className="text-lg font-semibold text-st-ink">Ajustes del juego</h2>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>

        <StudioField label="Producto en Palmstreet" hint="Escribe una parte del nombre. Cada sobre comprado da una partida («3 Sobres» = 3).">
          <StudioInput value={draft.productMatch} maxLength={80} placeholder="Los dos cofres" onChange={(e) => setDraft((prev) => ({ ...prev, productMatch: e.target.value }))} />
        </StudioField>
        {found ? (
          <div className="-mt-3 text-xs text-st-subtle">
            {found.length ? (
              <>
                En los últimos 30 días coincide con:
                <ul className="mt-1 flex flex-col gap-0.5">
                  {found.map((p) => (
                    <li key={p.name} className="text-st-text">
                      {p.name} <span className="text-st-subtle">· {p.orders === 1 ? "1 compra" : `${p.orders} compras`} · da {p.plays === 1 ? "1 partida" : `${p.plays} partidas`}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              "Nadie ha comprado algo con ese nombre todavía."
            )}
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-st-text">Las compras dan partida</span>
          <StudioSegmented
            fullWidth
            value={draft.enabled ? "on" : "off"}
            onChange={(value) => void save({ enabled: value === "on", productMatch: product })}
            options={[
              { value: "off", label: "Apagado" },
              { value: "on", label: "Prendido" },
            ]}
          />
          <span className="text-xs text-st-subtle">Si lo prendes durante un live, también cuentan las compras de ese live que ya se hicieron.</span>
        </div>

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

        {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
        <StudioButton size="lg" onClick={() => onTry(draft.model)}>
          <Play className="h-4 w-4" /> Probar el juego
        </StudioButton>
      </div>
    </BaseDrawer>
  );
}
