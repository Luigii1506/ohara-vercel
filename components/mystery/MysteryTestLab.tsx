"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Flame, Loader2, MonitorPlay, Package, RotateCcw, ShoppingBag, Trash2, Zap } from "lucide-react";
import { StudioBanner, StudioSegmented, studioButtonClass } from "@/components/studio/ui";

/**
 * Pestaña Overlay de /studio/mystery: vista previa del overlay (`<token>-sandbox`,
 * el mismo overlay de OBS pero con su propia fila) + compras falsas para ver las
 * animaciones de Ohara chan. Las pruebas no tocan el pool, ni Ventas, ni
 * Resultados, ni Palmstreet (ver createMysteryTestPurchases).
 */

type TestTier = "random" | "normal" | "good" | "hit" | "empty" | "product";
type TestDraw = {
  id: number;
  orderId: number;
  packIndex: number;
  packs: number;
  obs: boolean;
  username: string;
  cardName: string | null;
  cardCode: string | null;
  tier: string;
  valueMxn: number | null;
  revealAt: string;
  cardMs: number;
  durationMs: number;
};

const TIER_OPTIONS: { value: TestTier; label: string }[] = [
  { value: "random", label: "Al azar" },
  { value: "normal", label: "Normal" },
  { value: "good", label: "Buena" },
  { value: "hit", label: "Hit" },
  { value: "product", label: "Producto" },
  { value: "empty", label: "Agotado" },
];

const TIER_LABEL: Record<string, string> = { hit: "Hit", good: "Buena", normal: "Normal" };
const TIER_TONE: Record<string, string> = {
  hit: "bg-amber-100 text-amber-800",
  good: "bg-sky-100 text-sky-800",
  normal: "bg-zinc-100 text-zinc-600",
};

async function api<T>(body?: Record<string, unknown>, query?: string): Promise<T> {
  const res = await fetch(`/api/admin/mystery${query ? `?${query}` : ""}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
  return json as T;
}

const secsLeft = (ms: number) => `${Math.max(0, Math.ceil(ms / 1000))} s`;

/** Lienzo fijo del overlay (OverlayCanvasClient): 710×1265. */
const CANVAS_W = 710;
const CANVAS_H = 1265;

/** El overlay real encogido al ancho de su caja. */
export function OverlayPreview({ src, reloadKey }: { src: string; reloadKey: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / CANVAS_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={box}
      className="relative w-full overflow-hidden rounded-xl border border-zinc-200 bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)] [background-size:24px_24px]"
      style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
    >
      <iframe
        key={reloadKey}
        src={src}
        title="Vista previa del overlay"
        allow="autoplay"
        className="absolute left-0 top-0 origin-top-left border-0"
        style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})` }}
      />
    </div>
  );
}

export function MysteryTestLab({
  poolId,
  previewToken,
  videosEnabled,
  hasVideos,
}: {
  poolId: number;
  previewToken: string | null;
  videosEnabled: boolean;
  hasVideos: boolean;
}) {
  const [tier, setTier] = useState<TestTier>("random");
  const [obs, setObs] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tests, setTests] = useState<TestDraw[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    const data = await api<{ tests: TestDraw[] }>(undefined, "tests=1");
    setTests(data.tests);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  // Con pruebas en fila: reloj cada segundo y recarga cada 4 s (para quitar las que ya salieron).
  const pending = tests.length > 0;
  useEffect(() => {
    if (!pending) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const refresh = window.setInterval(() => load().catch(() => {}), 4000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(refresh);
    };
  }, [pending, load]);

  const buy = async (key: string, buyers: number, packs: number) => {
    if (obs && !window.confirm("¿Mandarlo también al overlay de OBS? Si estás en vivo, la gente lo va a ver.")) return;
    setBusy(key);
    setError(null);
    try {
      await api({ op: "test_buy", poolId, buyers, packs, tier, obs });
      await load();
      setNow(Date.now());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const clear = async () => {
    setBusy("clear");
    setError(null);
    try {
      await api({ op: "test_clear" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const last = tests[tests.length - 1];
  const endsIn = last ? new Date(last.revealAt).getTime() + last.durationMs - now : 0;
  const previewSrc = previewToken ? `/overlay/${previewToken}` : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
      {/* Vista previa: el overlay tal cual, con su propia fila de pruebas. */}
      <div className="flex flex-col gap-2 lg:sticky lg:top-16 lg:self-start">
        {previewSrc ? (
          <>
            <div className="mx-auto w-full max-w-[260px] lg:max-w-none">
              <OverlayPreview src={previewSrc} reloadKey={reloadKey} />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setReloadKey((k) => k + 1)} className={`${studioButtonClass("secondary", "sm")} flex-1`}>
                <RotateCcw className="h-3.5 w-3.5" /> Recargar
              </button>
              <a href={previewSrc} target="_blank" rel="noreferrer" className={`${studioButtonClass("secondary", "sm")} flex-1`}>
                <ExternalLink className="h-3.5 w-3.5" /> Grande
              </a>
            </div>
          </>
        ) : (
          <StudioBanner tone="warning">Falta LIVE_OVERLAY_TOKEN: sin él no hay overlay que enseñar.</StudioBanner>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-sm font-semibold text-zinc-950">Compras de prueba</h3>
            <p className="text-xs text-zinc-500">
              Hace todo como una compra real (venta → abre el sobre → carta y su valor), pero no saca cartas del pool ni sale en
              Ventas, Resultados o Palmstreet. Se ven en la vista previa; se borran solas a los 10 min.
              {hasVideos && !videosEnabled ? " La vista previa enseña los videos aunque en OBS estén apagados." : ""}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Qué sale</span>
            <StudioSegmented value={tier} options={TIER_OPTIONS} onChange={setTier} fullWidth className="grid-cols-3 sm:grid-cols-6" />
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => buy("one", 1, 1)}
              className={`${studioButtonClass("primary", "md")} h-auto flex-col gap-0.5 py-2.5`}
            >
              <span className="flex items-center gap-1.5">
                {busy === "one" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingBag className="h-4 w-4" />} 1 sobre
              </span>
              <span className="text-[11px] font-normal opacity-70">Una compra</span>
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => buy("three", 1, 3)}
              className={`${studioButtonClass("secondary", "md")} h-auto flex-col gap-0.5 py-2.5`}
            >
              <span className="flex items-center gap-1.5">
                {busy === "three" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />} 3 sobres
              </span>
              <span className="text-[11px] font-normal text-zinc-500">Una compra de 3</span>
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => buy("rush", 5, 1)}
              className={`${studioButtonClass("secondary", "md")} h-auto flex-col gap-0.5 py-2.5`}
            >
              <span className="flex items-center gap-1.5">
                {busy === "rush" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />} Ráfaga
              </span>
              <span className="text-[11px] font-normal text-zinc-500">5 personas a la vez</span>
            </button>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5">
            <input type="checkbox" checked={obs} onChange={(e) => setObs(e.target.checked)} className="mt-0.5 h-4 w-4 accent-zinc-900" />
            <span className="flex flex-col">
              <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-900">
                <MonitorPlay className="h-3.5 w-3.5" /> También en OBS
              </span>
              <span className="text-[11px] text-zinc-500">
                Para revisar el audio y cómo se ve en el stream. Si estás en vivo, la gente lo verá.
              </span>
            </span>
          </label>

          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
        </section>

        <section className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-4">
          <div className="flex items-center gap-2">
            <h3 className="mr-auto text-sm font-semibold text-zinc-950">
              Fila de prueba{tests.length ? ` · ${tests.length}` : ""}
            </h3>
            {tests.length ? <span className="text-xs tabular-nums text-zinc-500">termina en {secsLeft(endsIn)}</span> : null}
            <button
              type="button"
              disabled={busy !== null || !tests.length}
              onClick={clear}
              className={studioButtonClass("ghost", "sm")}
              title="Borrar las pruebas (también las de OBS)"
            >
              {busy === "clear" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} Borrar
            </button>
          </div>
          {tests.length ? (
            <ul className="flex flex-col divide-y divide-zinc-100">
              {tests.map((t) => {
                const start = new Date(t.revealAt).getTime();
                const playing = now >= start;
                const cardOut = now >= start + t.cardMs;
                return (
                  <li key={t.id} className="flex items-center gap-3 py-2 text-xs">
                    <span
                      className={`w-20 shrink-0 tabular-nums ${playing ? "font-semibold text-emerald-700" : "text-zinc-500"}`}
                    >
                      {playing ? (cardOut ? "● en pantalla" : "● abriendo") : `en ${secsLeft(start - now)}`}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium text-zinc-900">
                        @{t.username} · sobre {t.packIndex + 1} de {t.packs}
                        {t.obs ? <span className="ml-1.5 rounded bg-rose-100 px-1 py-0.5 text-[10px] font-semibold text-rose-700">OBS</span> : null}
                      </span>
                      <span className="truncate text-zinc-500">
                        {t.cardName ? `${t.cardCode ?? ""} ${t.cardName}` : "Sin carta (agotado)"}
                      </span>
                    </span>
                    {t.cardName ? (
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${TIER_TONE[t.tier] ?? TIER_TONE.normal}`}>
                        {t.tier === "hit" ? <Flame className="mr-0.5 inline h-3 w-3" /> : null}
                        {TIER_LABEL[t.tier] ?? "Normal"}
                      </span>
                    ) : null}
                    <span className="w-16 shrink-0 text-right tabular-nums text-zinc-700">
                      {t.valueMxn != null ? `$${t.valueMxn.toLocaleString("es-MX")}` : "—"}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-3 text-center text-xs text-zinc-500">Sin pruebas. Toca «1 sobre» y mira la vista previa.</p>
          )}
        </section>
      </div>
    </div>
  );
}
