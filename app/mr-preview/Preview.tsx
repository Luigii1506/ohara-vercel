"use client";

// VISTA LOCAL TEMPORAL (no se sube): sobres de mentira, nada se guarda.
import { useEffect, useMemo, useState } from "react";
import MysteryReveal from "@/components/live-overlay/scenes/MysteryReveal";
import { MysteryVideoLayer } from "@/components/live-overlay/scenes/MysteryExtras";
import {
  mysteryTiming,
  type LiveOverlayMystery,
  type MysteryReveal as Reveal,
  type MysteryTier,
  type MysteryLayout,
  DEFAULT_MYSTERY_LAYOUT,
  normalizeMysteryLayout,
  type MysteryVideos,
} from "@/lib/live-overlay/mystery";

type Card = { name: string; code: string; imageUrl: string | null; rarity: string | null; alternateArt: string | null };

const SAMPLES: { code: string; tier: MysteryTier; value: number; user: string }[] = [
  { code: "OP13", tier: "hit", value: 500, user: "Ginoregino" },
  { code: "OP09-095", tier: "good", value: 238, user: "RoyVerduras" },
  { code: "OP12-089", tier: "normal", value: 84, user: "Ashm3d" },
];
const SCALE = 0.62;

// SIN SONIDO: esta compu está en el stream. Sin AudioContext los efectos no suenan
// (sfx.ts devuelve null) y los videos se fuerzan a muted abajo.
if (typeof window !== "undefined") {
  const w = window as unknown as Record<string, unknown>;
  w.AudioContext = undefined;
  w.webkitAudioContext = undefined;
}

function Canvas({ mystery, label }: { mystery: LiveOverlayMystery; label: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="text-sm font-semibold text-white">{label}</span>
      <div style={{ width: 710 * SCALE, height: 1265 * SCALE }} className="overflow-hidden rounded-lg ring-1 ring-white/20">
        <div
          className="relative isolate overflow-hidden"
          style={{
            width: 710,
            height: 1265,
            transform: `scale(${SCALE})`,
            transformOrigin: "top left",
            // Lo que se ve detrás del overlay en OBS: tu cámara (el magenta se vuelve transparente).
            background: "linear-gradient(180deg, #5b2a2a 0%, #3a2a24 40%, #1f2937 52%, #111827 100%)",
          }}
        >
          <div className="absolute inset-x-0 flex flex-col items-center gap-3 text-white/70" style={{ top: 850 }}>
            <span className="text-[64px] font-black tracking-tight">TU CÁMARA</span>
            <span className="text-[28px]">tapete · cartas · manos</span>
          </div>
          <div className="absolute inset-x-0 top-0 z-[80] flex items-end justify-center bg-zinc-500/60 pb-2 text-[22px] font-bold text-white" style={{ height: 237 }}>
            barra de Palmstreet (tapa esto)
          </div>
          <MysteryVideoLayer mystery={mystery} />
          <MysteryReveal mystery={mystery} />
        </div>
      </div>
    </div>
  );
}

export default function Preview({ videos, cards }: { videos: MysteryVideos | null; cards: Card[] }) {
  const [i, setI] = useState(0);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [withVideos, setWithVideos] = useState(true);

  useEffect(() => {
    const mute = () =>
      document.querySelectorAll("video").forEach((v) => {
        v.muted = true;
        v.volume = 0;
      });
    const onMedia = (e: Event) => {
      const v = e.target as HTMLVideoElement;
      if (v instanceof HTMLMediaElement && !v.muted) v.muted = true;
    };
    const events = ["play", "playing", "volumechange", "loadeddata"];
    events.forEach((ev) => document.addEventListener(ev, onMedia, true));
    const t = window.setInterval(mute, 50);
    return () => {
      window.clearInterval(t);
      events.forEach((ev) => document.removeEventListener(ev, onMedia, true));
    };
  }, []);

  useEffect(() => {
    const sample = SAMPLES[i % SAMPLES.length];
    const card = cards.find((c) => c.code === sample.code) ?? null;
    const timing = mysteryTiming(withVideos ? videos : null, { tier: sample.tier, hasCard: Boolean(card) });
    const next: Reveal = {
      id: 1000 + i,
      revealAt: new Date(Date.now() + 1200).toISOString(),
      username: sample.user,
      avatarUrl: null,
      card,
      valueMxn: sample.value,
      tier: sample.tier,
      pack: 1,
      packs: 1,
      ...timing,
    };
    setReveal(next);
    const t = window.setTimeout(() => setI((n) => n + 1), 1200 + timing.durationMs + 3000);
    return () => window.clearTimeout(t);
  }, [i, cards, videos, withVideos]);

  const [layout, setLayout] = useState<MysteryLayout>({ ...DEFAULT_MYSTERY_LAYOUT, mode: "band" });
  const set = (patch: Partial<MysteryLayout>) => setLayout((d) => normalizeMysteryLayout({ ...d, ...patch }));
  const mystery = useMemo(
    () => ({ board: null, showcase: null, reveals: reveal ? [reveal] : [], videos: withVideos ? videos : null, layout }) as LiveOverlayMystery,
    [reveal, videos, withVideos, layout]
  );
  const btn = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-semibold ${on ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"}`;

  return (
    <div className="min-h-screen bg-neutral-900 p-6 text-white">
      <div className="flex flex-wrap items-start gap-8">
        <Canvas mystery={mystery} label="Así se vería en tu stream" />
        <div className="flex w-[380px] flex-col gap-5">
          <div>
            <b className="text-lg">Vista local de Mystery</b>
            <p className="text-sm text-white/60">
              Sobres de mentira, sin sonido, nada se guarda. Sobre #{i + 1}: {SAMPLES[i % SAMPLES.length].code} ({SAMPLES[i % SAMPLES.length].tier})
            </p>
          </div>
          <div className="flex gap-2">
            <button className={btn(true)} onClick={() => setI((n) => n + 1)}>Siguiente sobre</button>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={withVideos} onChange={(e) => setWithVideos(e.target.checked)} /> Con Ohara chan
            </label>
          </div>
          <div className="flex gap-2">
            <button className={btn(layout.mode === "full")} onClick={() => set({ mode: "full" })}>Todo el lienzo</button>
            <button className={btn(layout.mode === "band")} onClick={() => set({ mode: "band" })}>Franja arriba</button>
          </div>
          {layout.mode === "band" ? (
            <>
              <div className="flex flex-col gap-2">
                <span className="text-sm">Alto de la franja: {layout.height} %</span>
                <div className="flex gap-2">
                  {[25, 33, 40, 50].map((h, k) => (
                    <button key={h} className={btn(layout.height === h)} onClick={() => set({ height: h })}>{["1/4", "1/3", "2/5", "1/2"][k]}</button>
                  ))}
                </div>
                <input type="range" min={15} max={60} value={layout.height} onChange={(e) => set({ height: Number(e.target.value) })} />
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-sm">Empieza en: {layout.top} %</span>
                <div className="flex gap-2">
                  <button className={btn(layout.top === 0)} onClick={() => set({ top: 0 })}>Hasta arriba</button>
                  <button className={btn(layout.top === 19)} onClick={() => set({ top: 19 })}>Bajo la barra de Palmstreet</button>
                </div>
                <input type="range" min={0} max={50} value={layout.top} onChange={(e) => set({ top: Number(e.target.value) })} />
              </div>
              <div className="flex gap-2">
                <button className={btn(layout.fit === "wide")} onClick={() => set({ fit: "wide" })}>Video a lo ancho</button>
                <button className={btn(layout.fit === "window")} onClick={() => set({ fit: "window" })}>Video en ventana</button>
              </div>
              {layout.fit === "wide" ? (
                <div className="flex flex-col gap-2">
                  <span className="text-sm">Qué parte del video (arriba ↔ abajo)</span>
                  <input type="range" min={0} max={100} value={layout.focus} onChange={(e) => set({ focus: Number(e.target.value) })} />
                </div>
              ) : null}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={layout.onlyOnSale} onChange={(e) => set({ onlyOnSale: e.target.checked })} />
                Ohara chan solo mientras se abre un sobre
              </label>
            </>
          ) : null}
          <p className="text-xs text-white/50">La franja gris de arriba es lo que tapa la barra de Palmstreet en el celular.</p>
        </div>
      </div>
    </div>
  );
}
