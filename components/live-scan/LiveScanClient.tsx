"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, Eye, Fingerprint, Flame, Layers, Loader2, ScanLine, Send, Sparkles, X } from "lucide-react";
import { SCAN_EMBED_MODEL, SCAN_SURE_MIN_SCORE, searchIndex, type ScanIndexCard, type ScanMatch } from "@/lib/cards/scanEmbedding";
import { CardEmbedder, drawRectified } from "./embedder";
import { decideVersion, resolveCode, warmFamilies, warmSets } from "./versionClient";
import type { VersionPick } from "@/lib/cards/scanVersions";
import { buildMissingEmbeddings, fetchScanIndex, type ScanIndex } from "./scanIndexClient";
import type { LiveScanCard } from "@/app/api/admin/live-card-scan/route";
import type { LiveOverlayState } from "@/lib/live-overlay/types";
import { useOverlaySocket } from "@/lib/live-overlay/useOverlaySocket";
import { OVERLAY_PRICE_LABEL, useOverlayPriceSource, withOverlayPrice, type OverlayPriceSource } from "@/lib/live-overlay/price";

/**
 * Escáner en vivo: la cámara se ve todo el tiempo y, cuando una carta nueva se
 * queda quieta dentro de la zona, se manda a reconocer (Claude) y aparece una
 * etiqueta flotando con su precio.
 *
 * "Ver" (local, gratis, ~8 veces por segundo): se compara la zona con el cuadro
 * anterior (¿se mueve?) y con lo último que se reconoció (¿es algo nuevo?).
 * "Reconocer" (servidor): solo cuando hay algo nuevo y quieto.
 *
 * Pedal (`scan_hit` en /api/live/device → escena `scan` del overlay): esta
 * pestaña la escucha, lee la carta (o usa la que ya leyó si no ha cambiado) y
 * la manda al stream en grande con su precio (escena `hit`,
 * components/live-overlay/scenes/HitCard.tsx). La búsqueda se queda en los
 * sets que se están abriendo («Sets que abres», se recuerdan en el navegador).
 */

const SAMPLE_MS = 125;
const SIG_W = 36;
const SIG_H = 50;
const CARD_ASPECT = 63 / 88;
const HIT_USD = 20;
const SETS_KEY = "ohara-scan-sets";
/** «Huella primero» (dueño 2026-12-17: «lo más rápido posible»): se recuerda en este navegador. */
const HUELLA_KEY = "ohara-scan-huella-first";
const DEFAULT_SETS = ["OP18", "EB05"];
/** Sin WebSocket, cada cuánto se revisa si pisaron el pedal. */
const PEDAL_POLL_MS = 1_000;
/** Pedal sin carta leída en este tiempo: ya no sale. */
const HIT_PENDING_MS = 20_000;
/** Qué hace el pedal (se recuerda en este navegador). */
const PEDAL_KEY = "ohara-scan-pedal-v2"; // v2: 3 s por defecto (lo guardado antes era de 8 s)
type PedalMode = "card" | "hit";
const PEDAL_SECONDS = [3, 4, 5, 8] as const;

type Zone = { cx: number; cy: number; size: number; landscape: boolean };
type Tag =
  | { state: "reading" }
  | { state: "picking"; name: string | null; versions: LiveScanCard[] }
  | { state: "done"; card: LiveScanCard; versions: LiveScanCard[]; ms: number; by?: "huella" | "claude" }
  | { state: "error"; message: string };
type HistoryItem = { card: LiveScanCard; at: number };
type HitNotice = { ok: boolean; text: string; at: number };
/** Huella de imagen: corre junto a Claude; con «Huella primero» manda cuando está segura. */
type EmbedStatus =
  | { phase: "loading"; pct: number | null }
  | { phase: "building"; done: number; total: number }
  | { phase: "ready"; cards: number; device: string | null }
  | { phase: "error"; message: string };
type ShadowResult = {
  top: ScanMatch[];
  ms: number;
  rectified: boolean;
  /** La versión elegida entre las del mismo código (sobre > zonas > huella). */
  pick: VersionPick<ScanIndexCard> | null;
};
type Shadow = ShadowResult & {
  sampleId: number | null;
  llmCardId: number;
  llmCode: string;
  versions: LiveScanCard[];
  verdict: "ok" | "wrong" | null;
  finalCardId: number | null;
  choosing: boolean;
};
type SampleStats = { total: number; withEmbed: number; embedOk: number; llmOk: number };

/** La respuesta de la huella: la versión elegida primero y luego el resto del top. */
function shadowAnswer(r: ShadowResult): ScanMatch[] {
  if (!r.pick) return r.top;
  const pickId = r.pick.card.id;
  const hit = r.top.find((m) => m.card.id === pickId);
  const first: ScanMatch = hit ?? { card: r.pick.card, score: r.top[0]?.score ?? 0, raw: r.top[0]?.raw ?? 0 };
  return [first, ...r.top.filter((m) => m.card.id !== pickId)];
}

const postSample = (body: Record<string, unknown>) =>
  fetch("/api/admin/live-card-scan/samples", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);

const normalizeSet = (value: string) => value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n < 10 ? 2 : 0 })
    .format(n)
    .replace("$", "US$");
const mxn = (n: number) =>
  `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n)} MXN`;

export default function LiveScanClient({ overlayToken }: { overlayToken: string | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sigCanvas = useRef<HTMLCanvasElement | null>(null);
  const prevSig = useRef<Float32Array | null>(null);
  const lastScanSig = useRef<Float32Array | null>(null);
  /** Cómo se ve la zona sin carta (lo aprende cuando la IA dice "no hay carta"). */
  const emptySig = useRef<Float32Array | null>(null);
  const scanSig = useRef<Float32Array | null>(null);
  const stillTicks = useRef(0);
  const busy = useRef(false);
  const forceNext = useRef(false);
  /** Quién pidió la lectura (para medir): pedal | manual | auto. */
  const scanSource = useRef<"pedal" | "manual" | "auto">("manual");

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>("");
  const [camError, setCamError] = useState<string | null>(null);
  const [videoSize, setVideoSize] = useState<{ w: number; h: number } | null>(null);
  const [zone, setZone] = useState<Zone>({ cx: 0.5, cy: 0.5, size: 0.8, landscape: false });
  // Prendido (dueño 2026-12-16, «lo más rápido posible»): lee la carta en cuanto queda quieta SIN mandarla al
  // stream (eso es «Mandar al overlay», apagado); el pedal la muestra al instante porque ya está leída.
  const [auto, setAuto] = useState(true);
  const [variants, setVariants] = useState(true);
  // Huella primero: si la huella está SEGURA la carta sale al instante; Claude solo para «por confirmar».
  const [huellaFirst, setHuellaFirst] = useState(true);
  const [toOverlay, setToOverlay] = useState(false);
  const [mirror, setMirror] = useState(false);
  const [stillT, setStillT] = useState(0.03);
  const [changeT, setChangeT] = useState(0.1);
  const [meter, setMeter] = useState({ motion: 0, change: 0 });
  const [tag, setTag] = useState<Tag | null>(null);
  const [usdMxn, setUsdMxn] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [sets, setSets] = useState<string[]>(DEFAULT_SETS);
  const [setDraft, setSetDraft] = useState("");
  const [hitNotice, setHitNotice] = useState<HitNotice | null>(null);
  // ---- Huella de imagen (prueba en modo sombra; ver docs/ESCANER_HUELLA.md) ----
  const embedderRef = useRef<CardEmbedder | null>(null);
  const indexRef = useRef<ScanIndex | null>(null);
  const [embedStatus, setEmbedStatus] = useState<EmbedStatus>({ phase: "loading", pct: null });
  const [shadow, setShadow] = useState<Shadow | null>(null);
  const [sampleStats, setSampleStats] = useState<SampleStats | null>(null);
  // Pedal = la carta como «mostrar carta» unos segundos (dueño 2026-12-16) o la escena ¡HIT!
  const [pedalMode, setPedalMode] = useState<PedalMode>("card");
  // 8 s se sentía largo (dueño 2026-12-16): por defecto 3 s.
  const [pedalSeconds, setPedalSeconds] = useState<number>(3);
  const pedalRef = useRef({ mode: pedalMode, seconds: pedalSeconds });
  pedalRef.current = { mode: pedalMode, seconds: pedalSeconds };
  const cardClearTimer = useRef<number | undefined>(undefined);
  /** Pisaron el pedal: la próxima carta que se lea sale como ¡HIT! */
  const hitPending = useRef(0); // cuándo pisaron el pedal (0 = no)
  const lastChange = useRef(1);
  const tagRef = useRef<Tag | null>(null);
  tagRef.current = tag;
  const usdMxnRef = useRef<number | null>(null);
  usdMxnRef.current = usdMxn;
  // Market o Median: lo elige el dueño en /studio/en-vivo → «En OBS» (mismo navegador, se entera al instante).
  const [priceSource] = useOverlayPriceSource();
  const priceSourceRef = useRef(priceSource);
  priceSourceRef.current = priceSource;
  const priced = useCallback((card: LiveScanCard) => withOverlayPrice(card, priceSourceRef.current), []);

  const settings = useRef({ auto, variants, toOverlay, stillT, changeT, zone, sets, huellaFirst });
  settings.current = { auto, variants, toOverlay, stillT, changeT, zone, sets, huellaFirst };
  useEffect(() => {
    try {
      if (localStorage.getItem(HUELLA_KEY) === "0") setHuellaFirst(false);
    } catch {}
  }, []);
  const saveHuellaFirst = useCallback((on: boolean) => {
    setHuellaFirst(on);
    try {
      localStorage.setItem(HUELLA_KEY, on ? "1" : "0");
    } catch {}
  }, []);

  // Sets que abres: se recuerdan en este navegador.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SETS_KEY) ?? "null");
      if (Array.isArray(saved)) setSets(saved.map(String).map(normalizeSet).filter(Boolean).slice(0, 8));
    } catch {}
  }, []);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PEDAL_KEY) ?? "null");
      if (saved?.mode === "card" || saved?.mode === "hit") setPedalMode(saved.mode);
      if (PEDAL_SECONDS.includes(saved?.seconds)) setPedalSeconds(saved.seconds);
    } catch {}
  }, []);
  const savePedal = useCallback((next: { mode: PedalMode; seconds: number }) => {
    setPedalMode(next.mode);
    setPedalSeconds(next.seconds);
    try {
      localStorage.setItem(PEDAL_KEY, JSON.stringify(next));
    } catch {}
  }, []);
  useEffect(() => () => window.clearTimeout(cardClearTimer.current), []);

  // Modelo + índice de huellas; las cartas US que falten se calculan aquí (sets nuevos) y se suben.
  const refreshSampleStats = useCallback(() => {
    fetch("/api/admin/live-card-scan/samples", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => s && setSampleStats(s))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const embedder = new CardEmbedder((pct) => setEmbedStatus((st) => (st.phase === "loading" ? { phase: "loading", pct } : st)));
    embedderRef.current = embedder;
    const abort = new AbortController();
    (async () => {
      try {
        const device = await embedder.load();
        let index = await fetchScanIndex();
        const built = await buildMissingEmbeddings(
          embedder,
          (done, total) => total > 0 && setEmbedStatus({ phase: "building", done, total }),
          abort.signal
        );
        if (abort.signal.aborted) return;
        if (built > 0 || !index) index = await fetchScanIndex();
        indexRef.current = index;
        setEmbedStatus({ phase: "ready", cards: index?.cards.length ?? 0, device });
      } catch (err: any) {
        if (!abort.signal.aborted) setEmbedStatus({ phase: "error", message: err?.message ?? "error" });
      }
    })();
    refreshSampleStats();
    return () => {
      abort.abort();
      embedder.dispose();
      embedderRef.current = null;
    };
  }, [refreshSampleStats]);
  // Con el índice listo, bajar por detrás las versiones de los sets que abres (la 1.ª lectura no espera imágenes).
  const indexReady = embedStatus.phase === "ready";
  useEffect(() => {
    const index = indexRef.current;
    if (!indexReady || !index) return;
    let cancelled = false;
    void warmSets(index, sets, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [indexReady, sets]);
  const saveSets = useCallback((next: string[]) => {
    setSets(next);
    try {
      localStorage.setItem(SETS_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  // ---- Cámara ----
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            // La imagen TAL CUAL de la cámara: sin esto Chrome recorta una cámara vertical (OBS Virtual
            // Camera con lienzo de celular) a 16:9 y se ve con mucho zoom (dueño 2026-12-16).
            resizeMode: "none",
          } as MediaTrackConstraints,
          audio: false,
        });
        if (cancelled) {
          // Se desmontó mientras pedía la cámara: soltarla para no dejarla abierta.
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setCamError(null);
        const list = await navigator.mediaDevices.enumerateDevices();
        setDevices(list.filter((d) => d.kind === "videoinput"));
      } catch (err: any) {
        setCamError(err?.message ?? "No se pudo abrir la cámara");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [deviceId]);

  /** Rectángulo de la zona en pixeles del video. */
  const zoneRect = useCallback((z: Zone, w: number, h: number, margin = 0) => {
    // Carta parada o acostada (cámara arriba de la mesa).
    const aspect = z.landscape ? 1 / CARD_ASPECT : CARD_ASPECT;
    const zh = Math.min(h, z.size * h * (z.landscape ? CARD_ASPECT : 1) * (1 + margin));
    const zw = Math.min(w, zh * aspect);
    const x = Math.max(0, Math.min(w - zw, z.cx * w - zw / 2));
    const y = Math.max(0, Math.min(h - zh, z.cy * h - zh / 2));
    return { x, y, w: zw, h: Math.min(h, zh) };
  }, []);

  // ---- Mandar al overlay ----
  const pushOverlay = useCallback(
    async (card: LiveScanCard | null) => {
      if (!settings.current.toOverlay || !overlayToken) return;
      await fetch("/api/admin/live-overlay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          card ? { token: overlayToken, action: "show_card", card: priced(card) } : { token: overlayToken, action: "clear_card" }
        ),
      }).catch(() => {});
    },
    [overlayToken, priced]
  );

  /** La carta al stream en grande, con su precio (escena `hit`). */
  const pushHit = useCallback(
    async (card: LiveScanCard) => {
      if (!overlayToken) {
        setHitNotice({ ok: false, text: "Falta LIVE_OVERLAY_TOKEN: no se puede mandar al stream", at: Date.now() });
        return;
      }
      const rate = usdMxnRef.current;
      const price = priced(card).price;
      const priceUsd = price !== null && card.priceCurrency === "USD" ? price : null;
      try {
        const res = await fetch("/api/admin/live-overlay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: overlayToken,
            action: "trigger_scene",
            type: "hit",
            props: {
              card: {
                name: card.name,
                code: card.code,
                imageUrl: card.imageUrl,
                rarity: card.rarity,
                alternateArt: card.alternateArt,
                setTitle: card.setTitle,
              },
              priceUsd,
              valueMxn: priceUsd !== null && rate ? Math.round(priceUsd * rate) : null,
            },
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setHitNotice({ ok: true, text: `¡HIT! en el stream: ${card.name} (${card.code})`, at: Date.now() });
      } catch (err: any) {
        setHitNotice({ ok: false, text: `No se pudo mandar el ¡HIT!: ${err?.message ?? "error"}`, at: Date.now() });
      }
    },
    [overlayToken, priced]
  );

  /**
   * La carta como «mostrar carta» (con su precio) solo unos segundos: el servidor le pone `hideAt` y OBS la quita
   * sola a esa hora aunque se cierre esta pestaña. Después se limpia el estado si sigue siendo esta carta.
   */
  const pushTimedCard = useCallback(
    async (card: LiveScanCard, seconds: number) => {
      if (!overlayToken) {
        setHitNotice({ ok: false, text: "Falta LIVE_OVERLAY_TOKEN: no se puede mandar al stream", at: Date.now() });
        return;
      }
      try {
        const res = await fetch("/api/admin/live-overlay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: overlayToken, action: "show_card", card: { ...priced(card), hideAfterMs: seconds * 1000 } }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setHitNotice({ ok: true, text: `En pantalla ${seconds} s: ${card.name} (${card.code})`, at: Date.now() });
      } catch (err: any) {
        setHitNotice({ ok: false, text: `No se pudo mostrar la carta: ${err?.message ?? "error"}`, at: Date.now() });
        return;
      }
      window.clearTimeout(cardClearTimer.current);
      cardClearTimer.current = window.setTimeout(async () => {
        try {
          const res = await fetch(`/api/admin/live-overlay?token=${encodeURIComponent(overlayToken)}`, { cache: "no-store" });
          const current = (await res.json())?.state?.currentCard;
          // Solo si sigue la MISMA del pedal (con hora de quitarse): otra carta puesta a mano no se toca.
          if (current?.id === card.id && current?.hideAt) {
            await fetch("/api/admin/live-overlay", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ token: overlayToken, action: "clear_card" }),
            });
          }
        } catch {}
      }, seconds * 1000 + 1500);
    },
    [overlayToken, priced]
  );

  /** Lo que hace el pedal (o el botón / tecla H) con la carta leída. */
  const pedalFire = useCallback(
    (card: LiveScanCard) => {
      const { mode, seconds } = pedalRef.current;
      if (mode === "hit") void pushHit(card);
      else void pushTimedCard(card, seconds);
    },
    [pushHit, pushTimedCard]
  );

  const showFinal = useCallback(
    (card: LiveScanCard, versions: LiveScanCard[], ms: number, by?: "huella" | "claude") => {
      setTag({ state: "done", card, versions, ms, by });
      setHistory((h) => (h[0]?.card.id === card.id ? h : [{ card, at: Date.now() }, ...h].slice(0, 50)));
      // Un pedal viejo (la lectura tardó demasiado) ya no sale.
      const pendingAt = hitPending.current;
      hitPending.current = 0;
      if (pendingAt && Date.now() - pendingAt < HIT_PENDING_MS) pedalFire(card);
      else void pushOverlay(card);
    },
    [pushOverlay, pedalFire]
  );

  /**
   * Huella de la carta: se busca y endereza dentro del recuadro con margen (si no se ve clara, el recuadro tal cual)
   * → las 5 más parecidas de todas las cartas US, con bono a lo que sale de tus sobres → versión por zonas.
   */
  const shadowEmbed = useCallback(
    async (video: HTMLVideoElement): Promise<ShadowResult | null> => {
      const embedder = embedderRef.current;
      const index = indexRef.current;
      if (!embedder || !index || !index.cards.length) return null;
      const z = settings.current.zone;
      const t0 = performance.now();
      const { canvas, box } = drawRectified(video, zoneRect(z, video.videoWidth, video.videoHeight, 0.25), {
        rect: zoneRect(z, video.videoWidth, video.videoHeight, 0),
        rotate: z.landscape ? 90 : 0,
      });
      const prepMs = performance.now() - t0;
      const { embedding, ms } = await embedder.embed(canvas);
      const t = performance.now();
      const sets = settings.current.sets;
      const found = searchIndex(embedding, index.vectors, index.cards, { sets, k: 10 });
      if (!found.length) return { top: found, ms: Math.round(prepMs + ms), rectified: Boolean(box), pick: null };
      warmFamilies(index, found.slice(0, 3).map((m) => m.card.code));
      const query = { source: canvas, w: canvas.width, h: canvas.height, rectified: Boolean(box) };
      // Código: huella, o desempate por zonas entre los dos mejores códigos si la huella no los separa.
      const { top, codeSure } = await resolveCode(found, query, sets).catch(() => ({ top: found, codeSure: false }));
      const pick = await decideVersion(index, top[0].card.code, embedding, query, sets)
        .then((p) => p && { ...p, sure: p.sure && codeSure })
        .catch(() => null);
      return { top: top.slice(0, 5), ms: Math.round(prepMs + ms + (performance.now() - t)), rectified: Boolean(box), pick };
    },
    [zoneRect]
  );

  /** Claude ya decidió: se guarda junto con la huella para comparar. */
  const recordShadow = useCallback(
    async (
      card: LiveScanCard,
      versions: LiveScanCard[],
      llmMs: number,
      pending: { id: number | null; shadowP: Promise<ShadowResult | null> } | null
    ) => {
      if (!pending) return;
      const result = await pending.shadowP.catch(() => null);
      const llmCardId = Number(card.id);
      setShadow({
        sampleId: pending.id,
        top: result?.top ?? [],
        ms: result?.ms ?? 0,
        rectified: result?.rectified ?? false,
        pick: result?.pick ?? null,
        llmCardId,
        llmCode: card.code,
        versions,
        verdict: null,
        finalCardId: null,
        choosing: false,
      });
      if (!pending.id) return;
      void postSample({
        id: pending.id,
        llmCardId,
        llmMs: Math.round(llmMs),
        // «|rect» = la carta se encontró y enderezó; «|zona» = se usó el recuadro tal cual.
        // «|rect» = la carta se encontró y enderezó; «|zona» = se usó el recuadro tal cual. Luego cómo se eligió la
        // versión y si fue segura. embedTop[0] = la respuesta final de la huella (la versión elegida).
        embedModel: result
          ? `${SCAN_EMBED_MODEL}|${result.rectified ? "rect" : "zona"}|${result.pick ? `${result.pick.method}:${result.pick.sure ? 1 : 0}` : "-"}`
          : null,
        embedMs: result ? Math.round(result.ms) : null,
        embedTop: result ? shadowAnswer(result).map((m) => ({ cardId: m.card.id, score: Number(m.score.toFixed(4)), raw: Number(m.raw.toFixed(4)) })) : null,
      });
    },
    []
  );

  /** El dueño dice cuál era: ✓ (la de Claude), otra versión o una de la huella. */
  const markSample = useCallback(
    (finalCardId: number | null, verdict: "ok" | "wrong") => {
      setShadow((s) => {
        if (!s) return s;
        if (s.sampleId) void postSample({ id: s.sampleId, finalCardId, verdict }).then(() => refreshSampleStats());
        return { ...s, verdict, finalCardId, choosing: false };
      });
    },
    [refreshSampleStats]
  );

  // ---- Reconocer ----
  // Huella y Claude arrancan juntos con el MISMO cuadro. «Huella primero»: si la huella está segura (carta enderezada,
  // código y versión claros) la carta sale en cuanto la huella termina; Claude sigue por detrás solo para comparar
  // (muestra del panel) y avisar si no coincide. Si la huella duda, se espera a Claude como antes.
  const scan = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || busy.current) return;
    busy.current = true;
    const started = performance.now();
    lastScanSig.current = prevSig.current ? new Float32Array(prevSig.current) : null;
    scanSig.current = lastScanSig.current;

    const r = zoneRect(settings.current.zone, video.videoWidth, video.videoHeight, 0.1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(r.w);
    canvas.height = Math.round(r.h);
    canvas.getContext("2d")!.drawImage(video, r.x, r.y, r.w, r.h, 0, 0, canvas.width, canvas.height);
    // Huella del MISMO cuadro (en el Worker, en paralelo con Claude).
    const shadowP = shadowEmbed(video).catch(() => null);
    const source = scanSource.current;
    scanSource.current = "manual";
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.92));
    if (!blob) {
      busy.current = false;
      return;
    }

    setTag((t) => (t?.state === "done" ? t : { state: "reading" }));
    const form = new FormData();
    form.append("file", blob, "frame.jpg");
    form.append("mode", "read");
    form.append("sets", settings.current.sets.join(","));
    form.append("source", source);
    const readP = fetch("/api/admin/live-card-scan", { method: "POST", body: form });
    readP.catch(() => null); // si la huella ya respondió, un error de Claude no debe quedar sin atender

    // Huella primero.
    let huellaCard: LiveScanCard | null = null;
    if (settings.current.huellaFirst) {
      const sh = await shadowP;
      // Segura + enderezada + parecida de verdad a la oficial (SCAN_SURE_MIN_SCORE); si no, decide Claude.
      if (sh?.pick?.sure && sh.rectified && (sh.top[0]?.raw ?? 0) >= SCAN_SURE_MIN_SCORE) {
        const ids = [sh.pick.card.id, ...sh.pick.alternatives.map((c) => c.id)].slice(0, 12);
        try {
          const res = await fetch(`/api/admin/live-card-scan?ids=${ids.join(",")}`);
          const data = await res.json();
          if (res.ok && data.cards?.[0]) {
            if (data.usdMxn) {
              setUsdMxn(data.usdMxn);
              usdMxnRef.current = data.usdMxn;
            }
            huellaCard = data.cards[0];
            showFinal(data.cards[0], data.cards, performance.now() - started, "huella");
            busy.current = false; // la siguiente lectura ya puede empezar; Claude termina por detrás
          }
        } catch {}
      }
    }
    const quiet = Boolean(huellaCard);
    // Claude por detrás: solo guarda la comparación y avisa si leyó otra carta.
    const compare = (card: LiveScanCard, versions: LiveScanCard[], pending: Parameters<typeof recordShadow>[3]) => {
      void recordShadow(card, versions, performance.now() - started, pending);
      if (quiet && huellaCard && card.id !== huellaCard.id) {
        setHitNotice({
          ok: false,
          text: `Ojo: Claude leyó ${card.name} ${card.code}${card.alternateArt ? ` (${card.alternateArt})` : ""}; salió ${huellaCard.code}${huellaCard.alternateArt ? ` (${huellaCard.alternateArt})` : ""}`,
          at: Date.now(),
        });
      }
    };

    try {
      const res = await readP;
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Error al reconocer");
      const pending = { id: typeof data.sampleId === "number" ? data.sampleId : null, shadowP };
      if (data.usdMxn) {
        setUsdMxn(data.usdMxn);
        usdMxnRef.current = data.usdMxn;
      }

      const versions: LiveScanCard[] = data.versions ?? [];
      if (data.card) {
        compare(data.card, versions, pending);
        if (!quiet) showFinal(data.card, versions, performance.now() - started, "claude");
      } else if (versions.length === 0) {
        if (quiet) return;
        setTag(null); // no hay carta
        if (hitPending.current) {
          hitPending.current = 0;
          setHitNotice({ ok: false, text: "Pedal: no vi ninguna carta en el recuadro", at: Date.now() });
        }
        if (data.recognition && !data.recognition.hasCard) emptySig.current = scanSig.current;
        void pushOverlay(null);
      } else if (!settings.current.variants) {
        compare(versions[0], versions, pending);
        if (!quiet) showFinal(versions[0], versions, performance.now() - started, "claude");
      } else {
        if (!quiet) setTag({ state: "picking", name: data.recognition?.name ?? versions[0].name, versions });
        const pickForm = new FormData();
        pickForm.append("file", blob, "frame.jpg");
        pickForm.append("mode", "pick");
        pickForm.append("ids", versions.map((v) => v.id).join(","));
        const pickRes = await fetch("/api/admin/live-card-scan", { method: "POST", body: pickForm });
        const pick = await pickRes.json();
        if (!pickRes.ok) throw new Error(pick?.error ?? "Error al comparar versiones");
        compare(pick.card ?? versions[0], versions, pending);
        if (!quiet) showFinal(pick.card ?? versions[0], versions, performance.now() - started, "claude");
      }
    } catch (err: any) {
      if (quiet) return; // ya salió la de la huella
      setTag({ state: "error", message: err?.message ?? "Error" });
      if (hitPending.current) {
        hitPending.current = 0;
        setHitNotice({ ok: false, text: `Pedal: ${err?.message ?? "no se pudo leer la carta"}`, at: Date.now() });
      }
    } finally {
      if (!quiet) busy.current = false;
    }
  }, [pushOverlay, showFinal, zoneRect, shadowEmbed, recordShadow]);

  // ---- Ver (detector local) ----
  useEffect(() => {
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || !video.videoWidth) return;
      if (!videoSize || videoSize.w !== video.videoWidth) setVideoSize({ w: video.videoWidth, h: video.videoHeight });

      sigCanvas.current ??= Object.assign(document.createElement("canvas"), { width: SIG_W, height: SIG_H });
      const ctx = sigCanvas.current.getContext("2d", { willReadFrequently: true })!;
      const r = zoneRect(settings.current.zone, video.videoWidth, video.videoHeight);
      ctx.drawImage(video, r.x, r.y, r.w, r.h, 0, 0, SIG_W, SIG_H);
      const px = ctx.getImageData(0, 0, SIG_W, SIG_H).data;
      const sig = new Float32Array(SIG_W * SIG_H);
      for (let i = 0; i < sig.length; i++) {
        sig[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
      }
      const diff = (a: Float32Array | null) => {
        if (!a) return 1;
        let s = 0;
        for (let i = 0; i < sig.length; i++) s += Math.abs(sig[i] - a[i]);
        return s / sig.length;
      };
      const motion = diff(prevSig.current);
      const change = diff(lastScanSig.current);
      const fromEmpty = diff(emptySig.current);
      prevSig.current = sig;
      lastChange.current = change;
      setMeter({ motion, change });

      const s = settings.current;
      stillTicks.current = motion < s.stillT ? stillTicks.current + 1 : 0;
      const still = stillTicks.current >= 4; // ~0.5 s quieta
      if (forceNext.current && !busy.current) {
        forceNext.current = false;
        void scan();
      } else if (s.auto && still && change > s.changeT && !busy.current) {
        scanSource.current = "auto";
        if (fromEmpty < s.changeT) {
          // Volvió a verse vacía: quitar la etiqueta sin preguntarle a la IA.
          lastScanSig.current = sig;
          setTag(null);
          void pushOverlay(null);
        } else {
          void scan();
        }
      }
    }, SAMPLE_MS);
    return () => window.clearInterval(id);
  }, [pushOverlay, scan, videoSize, zoneRect]);

  // Al mover la zona, lo que recordaba de ella ya no sirve.
  useEffect(() => {
    emptySig.current = null;
    lastScanSig.current = null;
  }, [zone]);

  // ---- ¡HIT! (pedal, botón o tecla H) ----
  const hitNow = useCallback(() => {
    const t = tagRef.current;
    // La carta que ya leyó sigue en el recuadro: sale al instante.
    if (t?.state === "done" && !busy.current && lastChange.current < settings.current.changeT) {
      pedalFire(t.card);
      return;
    }
    if (!videoRef.current?.videoWidth) {
      setHitNotice({ ok: false, text: "Pedal: la cámara no está prendida en esta pestaña", at: Date.now() });
      return;
    }
    hitPending.current = Date.now();
    // Si ya está leyendo, esa lectura sale al terminar.
    if (!busy.current) {
      scanSource.current = "pedal";
      forceNext.current = true;
    }
  }, [pedalFire]);

  // Pedal: escucha la escena `scan` del overlay (WebSocket; si no, revisa cada 2 s).
  const lastScanTrigger = useRef<string | null | undefined>(undefined);
  const onOverlayState = useCallback(
    (state: LiveOverlayState) => {
      const trigger = state.scenes.find((sc) => sc.type === "scan")?.triggeredAt ?? null;
      // La primera lectura solo marca dónde va (no dispara un pedal viejo).
      if (lastScanTrigger.current === undefined) {
        lastScanTrigger.current = trigger;
        return;
      }
      if (!trigger || trigger === lastScanTrigger.current) return;
      lastScanTrigger.current = trigger;
      hitNow();
    },
    [hitNow]
  );
  const { connected: pedalSocket } = useOverlaySocket({ token: overlayToken, onState: onOverlayState });
  const [pedalPolling, setPedalPolling] = useState(false);
  useEffect(() => {
    if (!overlayToken) return;
    let stop = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/admin/live-overlay?token=${encodeURIComponent(overlayToken)}`, { cache: "no-store" });
        const data = await res.json();
        if (!stop && res.ok && data?.state) {
          setPedalPolling(true);
          onOverlayState(data.state);
        }
      } catch {
        if (!stop) setPedalPolling(false);
      }
    };
    void tick();
    // Con WebSocket basta un respaldo lento.
    const id = window.setInterval(tick, pedalSocket ? 15_000 : PEDAL_POLL_MS);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [overlayToken, onOverlayState, pedalSocket]);

  // Espacio = escanear ya; H = ¡HIT! al stream; Esc = quitar la etiqueta.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        forceNext.current = true;
      } else if (e.key === "h" || e.key === "H") {
        e.preventDefault();
        hitNow();
      } else if (e.key === "Escape") {
        setTag(null);
        void pushOverlay(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pushOverlay, hitNow]);

  const addSet = () => {
    const next = setDraft
      .split(/[\s,]+/)
      .map(normalizeSet)
      .filter((v) => /^[A-Z]{1,4}\d{1,3}$/.test(v));
    if (next.length) saveSets(Array.from(new Set([...sets, ...next])).slice(0, 8));
    setSetDraft("");
  };
  const pedalReady = Boolean(overlayToken) && (pedalSocket || pedalPolling);

  // ---- Posición de la zona y la etiqueta (en % del video) ----
  const box = videoSize ? zoneRect(zone, videoSize.w, videoSize.h) : null;
  const boxPct = box && videoSize
    ? { left: (box.x / videoSize.w) * 100, top: (box.y / videoSize.h) * 100, width: (box.w / videoSize.w) * 100, height: (box.h / videoSize.h) * 100 }
    : null;
  // Con espejo, la zona se ve del otro lado.
  const shownLeft = boxPct ? (mirror ? 100 - boxPct.left - boxPct.width : boxPct.left) : 0;
  const tagOnLeft = boxPct ? shownLeft + boxPct.width > 64 : false;

  const total = history.reduce((s, h) => s + (withOverlayPrice(h.card, priceSource).price ?? 0), 0);

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-st-hover text-st-ink">
      {/* Barra superior del workspace (alineada a 44px con el resto de Studio) */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-st-border bg-st-surface px-4">
        <div className="flex min-w-0 items-center gap-2">
          <ScanLine className="h-4 w-4 shrink-0 text-st-subtle" />
          <select
            aria-label="Cámara"
            className="h-8 max-w-[220px] cursor-pointer rounded-lg border border-st-border bg-st-surface px-2.5 text-xs font-medium text-st-ink transition-colors hover:border-st-subtle/40 focus-visible:border-st-subtle/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-st-focus/15"
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
          >
            <option value="">Cámara por defecto</option>
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || "Cámara"}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => (forceNext.current = true)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-st-primary px-3 text-xs font-medium text-st-on-primary transition-colors hover:bg-st-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-st-focus/15"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Escanear ya</span>
            <kbd className="hidden rounded bg-st-on-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-st-on-primary/70 sm:inline">
              Espacio
            </kbd>
          </button>
          <button
            type="button"
            onClick={hitNow}
            disabled={!overlayToken}
            title={
              pedalMode === "hit"
                ? "Lee la carta del recuadro y la pone en grande en el stream con su precio (también con el pedal)"
                : `Lee la carta del recuadro y la muestra en el stream con su precio ${pedalSeconds} s (también con el pedal)`
            }
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-st-border bg-st-surface px-3 text-xs font-medium text-st-ink transition-colors hover:border-st-subtle/40 hover:bg-st-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-st-focus/15 disabled:opacity-50"
          >
            {pedalMode === "hit" ? <Flame className="h-3.5 w-3.5 text-st-live-ink" /> : <Send className="h-3.5 w-3.5 text-st-subtle" />}
            <span>{pedalMode === "hit" ? "¡HIT! al stream" : `Mostrar ${pedalSeconds} s`}</span>
            <kbd className="hidden rounded bg-st-muted px-1.5 py-0.5 text-[10px] font-medium text-st-subtle sm:inline">H</kbd>
          </button>
          <span
            className={`hidden items-center gap-1.5 text-xs md:inline-flex ${pedalReady ? "text-st-ok-ink" : "text-st-subtle"}`}
            title={pedalReady ? "El pedal (scan_hit) lee la carta y la manda al stream desde esta pestaña" : "Sin conexión con el overlay: el pedal no llega"}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${pedalReady ? "bg-st-ok-dot" : "bg-st-faint/50"}`} />
            Pedal {pedalReady ? "listo" : "sin conexión"}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-xs text-st-subtle">
          <span className="hidden sm:inline">
            Total escaneado: <b className="font-semibold tabular-nums text-st-ink">{usd(total)}</b>
            {usdMxn ? <span className="ml-1 tabular-nums text-st-subtle">({mxn(total * usdMxn)})</span> : null}
          </span>
        </div>
      </div>

      {/* Área de trabajo: cámara + panel lateral */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 xl:flex-row">
          {/* Monitor de cámara */}
          <div className="min-w-0 flex-1">
            <div
              className="relative mx-auto max-w-full cursor-crosshair overflow-hidden rounded-xl border border-st-border bg-black shadow-st-xs"
              // Cámara vertical (celular): el cuadro toma su forma y cabe en la pantalla (78 % del alto).
              style={videoSize && videoSize.h > videoSize.w ? { width: `min(100%, ${((78 * videoSize.w) / videoSize.h).toFixed(2)}vh)` } : undefined}
              title="Clic para poner la zona ahí"
              onClick={(e) => {
                // Clic en el video = la zona se centra ahí (donde pones la carta).
                const rect = e.currentTarget.getBoundingClientRect();
                const fx = (e.clientX - rect.left) / rect.width;
                const fy = (e.clientY - rect.top) / rect.height;
                setZone((z) => ({ ...z, cx: mirror ? 1 - fx : fx, cy: fy }));
              }}
            >
              <video
                ref={videoRef}
                playsInline
                muted
                className="block h-auto w-full"
                style={mirror ? { transform: "scaleX(-1)" } : undefined}
              />
              {camError ? (
                <div className="absolute inset-0 flex items-center justify-center bg-black/90 p-6 text-center text-sm text-red-300">
                  {camError}
                </div>
              ) : null}
              {boxPct ? (
                <div
                  className={`pointer-events-none absolute rounded-lg border-2 transition-colors ${
                    tag?.state === "reading" || tag?.state === "picking"
                      ? "border-st-warn-dot"
                      : tag?.state === "done"
                        ? "border-st-ok-dot"
                        : "border-dashed border-white/60"
                  }`}
                  style={{ left: `${shownLeft}%`, top: `${boxPct.top}%`, width: `${boxPct.width}%`, height: `${boxPct.height}%` }}
                />
              ) : null}
              {boxPct && tag ? (
                <div
                  className="absolute w-[min(300px,40%)] text-white"
                  style={{
                    top: `${boxPct.top + 4}%`,
                    ...(tagOnLeft
                      ? { right: `${100 - shownLeft + 1.5}%` }
                      : { left: `${shownLeft + boxPct.width + 1.5}%` }),
                  }}
                >
                  <PriceTag
                    tag={tag}
                    usdMxn={usdMxn}
                    priceSource={priceSource}
                    onPick={(c) => {
                      if (tag.state !== "done") return;
                      if (shadow && !shadow.verdict) markSample(Number(c.id), Number(c.id) === shadow.llmCardId ? "ok" : "wrong");
                      showFinal(c, tag.versions, tag.ms);
                    }}
                  />
                </div>
              ) : null}
            </div>
            {hitNotice ? (
              <div
                className={`mt-2 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                  hitNotice.ok ? "border-st-ok-line bg-st-ok-soft text-st-ok-ink" : "border-st-warn-line bg-st-warn-soft text-st-warn-ink"
                }`}
              >
                <span className="min-w-0 truncate">{hitNotice.text}</span>
                <button type="button" onClick={() => setHitNotice(null)} aria-label="Cerrar" className="shrink-0 text-current opacity-60 hover:opacity-100">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
            <p className="mt-2 text-xs text-st-subtle">
              Haz clic en cualquier punto del video para centrar el recuadro de lectura donde colocas la carta.
            </p>
          </div>

          {/* Controles + historial */}
          <aside className="flex w-full shrink-0 flex-col gap-4 xl:w-[360px]">
            <ShadowPanel status={embedStatus} shadow={shadow} stats={sampleStats} onMark={markSample} onChoose={() => setShadow((s) => (s ? { ...s, choosing: true } : s))} />
            <section className="overflow-hidden rounded-xl border border-st-border bg-st-surface shadow-st-xs">
              <div className="flex items-center gap-1.5 border-b border-st-border-soft px-4 py-2.5">
                <Layers className="h-3.5 w-3.5 text-st-subtle" />
                <h2 className="text-xs font-semibold uppercase tracking-wide text-st-subtle">Sets que abres</h2>
              </div>
              <div className="flex flex-col gap-2 p-4">
                <div className="flex flex-wrap gap-1.5">
                  {sets.map((code) => (
                    <span key={code} className="inline-flex h-7 items-center gap-1 rounded-md border border-st-border bg-st-hover pl-2.5 pr-1 text-xs font-medium tabular-nums text-st-ink">
                      {code}
                      <button
                        type="button"
                        aria-label={`Quitar ${code}`}
                        onClick={() => saveSets(sets.filter((c) => c !== code))}
                        className="rounded p-0.5 text-st-subtle hover:bg-st-border hover:text-st-text"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  {sets.length === 0 ? <span className="text-xs text-st-subtle">Todos los sets</span> : null}
                </div>
                <input
                  value={setDraft}
                  onChange={(e) => setSetDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addSet();
                  }}
                  onBlur={addSet}
                  placeholder="Agregar set (OP19, EB06…) y Enter"
                  className="h-8 rounded-lg border border-st-border bg-st-surface px-2.5 text-xs text-st-ink placeholder:text-st-faint focus-visible:border-st-subtle/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-st-focus/15"
                />
                <p className="text-[11px] leading-snug text-st-subtle">
                  Solo busca en estos sets (más rápido y sin confundir alternas de otros). Si la carta no es de aquí, busca en todos.
                </p>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-st-border bg-st-surface shadow-st-xs">
              <div className="flex items-center gap-1.5 border-b border-st-border-soft px-4 py-2.5">
                <Flame className="h-3.5 w-3.5 text-st-subtle" />
                <h2 className="text-xs font-semibold uppercase tracking-wide text-st-subtle">Pedal</h2>
              </div>
              <div className="flex flex-col gap-2 p-4">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-st-muted p-0.5 text-xs font-medium">
                  {(
                    [
                      ["card", "Mostrar carta"],
                      ["hit", "¡HIT! (rayos)"],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => savePedal({ mode, seconds: pedalSeconds })}
                      className={`h-7 rounded-md transition-colors ${pedalMode === mode ? "bg-st-surface text-st-ink shadow-sm" : "text-st-subtle hover:text-st-text"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {pedalMode === "card" ? (
                  <div className="flex items-center justify-between gap-2 text-xs text-st-subtle">
                    <span>Tiempo en pantalla</span>
                    <div className="flex gap-1">
                      {PEDAL_SECONDS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => savePedal({ mode: pedalMode, seconds: sec })}
                          className={`h-7 min-w-[40px] rounded-md border px-2 tabular-nums transition-colors ${
                            pedalSeconds === sec ? "border-st-primary bg-st-primary text-st-on-primary" : "border-st-border bg-st-surface text-st-text hover:border-st-subtle/40"
                          }`}
                        >
                          {sec} s
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                <p className="text-[11px] leading-snug text-st-subtle">
                  {pedalMode === "card"
                    ? `Al pisar el pedal lee la carta y sale en el stream como «mostrar carta», con su precio, ${pedalSeconds} s; luego se quita sola.`
                    : "Al pisar el pedal lee la carta y sale la escena ¡HIT! (rayos, confeti y valor en pesos, 9 s)."}
                </p>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-st-border bg-st-surface shadow-st-xs">
              <div className="border-b border-st-border-soft px-4 py-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-st-subtle">Ajustes</h2>
              </div>
              <div className="flex flex-col gap-1 p-4 text-sm">
                <Toggle label="Leer antes (al quedarse quieta, sin mandarla)" on={auto} set={setAuto} />
                <Toggle label="Huella primero (al instante si está segura; Claude si duda)" on={huellaFirst} set={saveHuellaFirst} />
                <Toggle label="Distinguir versión (alterna, manga, SP…)" on={variants} set={setVariants} />
                <Toggle label="Video en espejo" on={mirror} set={setMirror} />
                <Toggle
                  label={overlayToken ? "Mandar al overlay del stream" : "Mandar al overlay (falta LIVE_OVERLAY_TOKEN)"}
                  on={toOverlay && Boolean(overlayToken)}
                  set={(v) => overlayToken && setToOverlay(v)}
                  icon={<Send className="h-3.5 w-3.5 text-st-subtle" />}
                />
                <Toggle label="Carta acostada (horizontal)" on={zone.landscape} set={(v) => setZone((z) => ({ ...z, landscape: v }))} />
                <div className="mt-3 flex flex-col gap-2.5 border-t border-st-border-soft pt-3">
                  <Slider label="Zona: tamaño" value={zone.size} min={0.3} max={1} step={0.02} onChange={(v) => setZone((z) => ({ ...z, size: v }))} />
                  <Slider label="Zona: horizontal" value={zone.cx} min={0} max={1} step={0.01} onChange={(v) => setZone((z) => ({ ...z, cx: mirror ? 1 - v : v }))} display={mirror ? 1 - zone.cx : zone.cx} />
                  <Slider label="Zona: vertical" value={zone.cy} min={0} max={1} step={0.01} onChange={(v) => setZone((z) => ({ ...z, cy: v }))} />
                </div>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-st-border bg-st-surface shadow-st-xs">
              <div className="flex items-center gap-1.5 border-b border-st-border-soft px-4 py-2.5">
                <Eye className="h-3.5 w-3.5 text-st-subtle" />
                <h2 className="text-xs font-semibold uppercase tracking-wide text-st-subtle">Detector</h2>
              </div>
              <div className="flex flex-col gap-2 p-4 text-xs">
                <Meter label="Movimiento" value={meter.motion} threshold={stillT} hint="debajo de la línea = quieta" />
                <Meter label="Cambio vs. lo último reconocido" value={meter.change} threshold={changeT} hint="arriba de la línea = algo nuevo" />
                <div className="mt-2 flex flex-col gap-2.5 border-t border-st-border-soft pt-3">
                  <Slider label="Quieta si el movimiento es menor a" value={stillT} min={0.005} max={0.1} step={0.005} onChange={setStillT} />
                  <Slider label="Nuevo si cambió más de" value={changeT} min={0.02} max={0.3} step={0.01} onChange={setChangeT} />
                </div>
              </div>
            </section>

            <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-st-border bg-st-surface shadow-st-xs">
              <div className="flex items-center justify-between border-b border-st-border-soft px-4 py-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-st-subtle">
                  Salieron <span className="tabular-nums text-st-subtle">({history.length})</span>
                </h2>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-sm font-semibold tabular-nums text-st-ok-ink">{usd(total)}</span>
                  {usdMxn ? <span className="text-[11px] tabular-nums text-st-subtle">{mxn(total * usdMxn)}</span> : null}
                </div>
              </div>
              <ul className="flex max-h-[380px] flex-col divide-y divide-st-border-soft overflow-y-auto p-1.5 text-sm">
                {history.map((h) => (
                  <li key={`${h.card.id}-${h.at}`}>
                    <button
                      type="button"
                      onClick={() => showFinal(h.card, [], 0)}
                      className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-st-hover"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={h.card.imageUrl ?? ""} alt="" className="h-11 w-auto rounded border border-st-border/80" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium text-st-ink">{h.card.name}</span>
                        <span className="truncate text-[11px] text-st-subtle">
                          {h.card.code} · {h.card.alternateArt ?? "Normal"}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-semibold tabular-nums ${
                          (withOverlayPrice(h.card, priceSource).price ?? 0) >= HIT_USD ? "text-st-warn-ink" : "text-st-text"
                        }`}
                      >
                        {(() => {
                          const price = withOverlayPrice(h.card, priceSource).price;
                          return price !== null ? usd(price) : "—";
                        })()}
                      </span>
                    </button>
                  </li>
                ))}
                {history.length === 0 ? (
                  <li className="px-4 py-8 text-center text-xs text-st-subtle">
                    Pon una carta dentro del recuadro y déjala quieta un momento.
                  </li>
                ) : null}
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

function PriceTag({
  tag,
  usdMxn,
  priceSource,
  onPick,
}: {
  tag: Tag;
  usdMxn: number | null;
  priceSource: OverlayPriceSource;
  onPick: (card: LiveScanCard) => void;
}) {
  if (tag.state === "error") {
    return (
      <div className="rounded-2xl border border-st-live-dot/40 bg-black/80 p-3 text-sm text-red-200 backdrop-blur">
        {tag.message}
      </div>
    );
  }
  if (tag.state === "reading" || tag.state === "picking") {
    return (
      <div className="flex flex-col gap-1 rounded-2xl border border-st-warn-dot/40 bg-black/80 p-3 backdrop-blur">
        <span className="flex items-center gap-2 text-sm font-semibold text-st-warn-dot">
          <Loader2 className="h-4 w-4 animate-spin" />
          {tag.state === "reading" ? "Leyendo carta…" : tag.name ?? "Carta"}
        </span>
        {tag.state === "picking" ? (
          <span className="text-xs text-white/60">Eligiendo versión entre {tag.versions.length}…</span>
        ) : null}
      </div>
    );
  }

  const { ms, by } = tag;
  const card = withOverlayPrice(tag.card, priceSource);
  const versions = tag.versions.map((v) => withOverlayPrice(v, priceSource));
  const hit = card.price !== null && card.price >= HIT_USD;
  return (
    <div
      className={`animate-in fade-in slide-in-from-left-2 flex flex-col gap-2 rounded-2xl border bg-black/85 p-3 shadow-2xl backdrop-blur duration-300 ${
        hit ? "border-st-warn-dot shadow-amber-500/30" : "border-white/20"
      }`}
    >
      <div className="flex gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={card.imageUrl ?? ""} alt="" className="h-24 w-auto rounded-md" />
        <div className="flex min-w-0 flex-col">
          {hit ? (
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-st-warn-dot">
              <Sparkles className="h-3 w-3" /> Hit
            </span>
          ) : null}
          <span className="text-base font-bold leading-tight">{card.name}</span>
          <span className="text-xs text-white/60">{card.code}</span>
          <span className="text-xs text-white/60">{card.alternateArt ?? "Normal"}</span>
          {ms > 0 ? (
            <span className="text-[10px] tabular-nums text-white/40">
              {by === "huella" ? "Huella" : "Claude"} · {(ms / 1000).toFixed(1)} s
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col">
        {card.price !== null ? (
          <>
            <span className={`text-3xl font-black leading-none ${hit ? "text-st-warn-dot" : "text-st-ok-dot"}`}>
              {usd(card.price)}
            </span>
            <span className="text-sm text-white/70">
              {usdMxn ? `≈ ${mxn(card.price * usdMxn)} · ` : ""}
              {OVERLAY_PRICE_LABEL[priceSource]}
            </span>
          </>
        ) : (
          <span className="text-sm text-white/60">Sin precio de TCGplayer</span>
        )}
      </div>
      {versions.length > 1 ? (
        <div className="flex flex-col gap-1 border-t border-white/10 pt-2">
          <span className="text-[10px] uppercase tracking-wider text-white/40">¿Otra versión?</span>
          <div className="flex flex-wrap gap-1">
            {versions.map((v) => (
              <button
                key={v.id}
                onClick={() => onPick(v)}
                title={`${v.code} · ${v.alternateArt ?? "Normal"} · ${v.price !== null ? usd(v.price) : "sin precio"}`}
                className={`overflow-hidden rounded border ${v.id === card.id ? "border-st-ok-dot" : "border-white/10 opacity-70 hover:opacity-100"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.imageUrl ?? ""} alt="" className="h-10 w-auto" />
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {ms > 0 ? <span className="text-[10px] text-white/30">{(ms / 1000).toFixed(1)} s</span> : null}
    </div>
  );
}

function Toggle({ label, on, set, icon }: { label: string; on: boolean; set: (v: boolean) => void; icon?: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5">
      <span className="flex items-center gap-1.5 text-[13px] text-st-text">
        {icon}
        {label}
      </span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-4 w-4 rounded accent-st-ink" />
    </label>
  );
}

function Slider({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  display?: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const shown = display ?? value;
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between text-xs text-st-subtle">
        <span>{label}</span>
        <span className="font-medium tabular-nums text-st-ink">{shown.toFixed(3)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={shown} onChange={(e) => onChange(Number(e.target.value))} className="accent-st-ink" />
    </label>
  );
}

function Meter({ label, value, threshold, hint }: { label: string; value: number; threshold: number; hint: string }) {
  const scale = 0.3;
  return (
    <div className="flex flex-col gap-1 py-1">
      <span className="flex justify-between text-xs text-st-subtle">
        <span>{label}</span>
        <span className="font-medium tabular-nums text-st-ink">{value.toFixed(3)}</span>
      </span>
      <div className="relative h-2 overflow-hidden rounded-full bg-st-muted">
        <div className="h-full bg-st-primary transition-[width] duration-100" style={{ width: `${Math.min(100, (value / scale) * 100)}%` }} />
        <div className="absolute top-0 h-full w-0.5 bg-st-warn-dot" style={{ left: `${Math.min(100, (threshold / scale) * 100)}%` }} />
      </div>
      <span className="text-[11px] text-st-subtle">{hint}</span>
    </div>
  );
}

/** Huella de imagen (prueba): estado del modelo, qué dijo contra Claude y ✓/✗ del dueño para medir. */
const VERSION_METHOD: Record<VersionPick<ScanIndexCard>["method"], string> = {
  unica: "única",
  gemela: "misma imagen que otra",
  huella: "otro dibujo",
  zonas: "por zonas",
  sobre: "la de tus sobres",
};

function ShadowPanel({
  status,
  shadow,
  stats,
  onMark,
  onChoose,
}: {
  status: EmbedStatus;
  shadow: Shadow | null;
  stats: SampleStats | null;
  onMark: (finalCardId: number | null, verdict: "ok" | "wrong") => void;
  onChoose: () => void;
}) {
  const best = shadow ? shadowAnswer(shadow)[0] ?? null : null;
  const pick = shadow?.pick ?? null;
  const agree = Boolean(best && shadow && best.card.id === shadow.llmCardId);
  const margin = shadow && shadow.top.length > 1 ? shadow.top[0].score - shadow.top[1].score : null;
  const choices = shadow
    ? [
        ...shadowAnswer(shadow).map((m) => ({ id: m.card.id, code: m.card.code, label: m.card.alt ?? "" })),
        ...(pick?.alternatives ?? []).map((c) => ({ id: c.id, code: c.code, label: c.alt ?? "" })),
        ...shadow.versions.map((v) => ({ id: Number(v.id), code: v.code, label: v.alternateArt ?? "" })),
      ].filter((c, i, all) => all.findIndex((o) => o.id === c.id) === i)
    : [];
  return (
    <section className="overflow-hidden rounded-xl border border-st-border bg-st-surface shadow-st-xs">
      <div className="flex items-center gap-1.5 border-b border-st-border-soft px-4 py-2.5">
        <Fingerprint className="h-3.5 w-3.5 text-st-subtle" />
        <h2 className="text-xs font-semibold uppercase tracking-wide text-st-subtle">Huella de imagen</h2>
      </div>
      <div className="flex flex-col gap-2.5 p-4 text-xs text-st-subtle">
        {status.phase === "loading" ? (
          <span className="inline-flex items-center gap-1.5">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-st-subtle" />
            Descargando el modelo (solo la primera vez){status.pct !== null ? ` · ${status.pct}%` : "…"}
          </span>
        ) : status.phase === "building" ? (
          <div className="flex flex-col gap-1">
            <span className="tabular-nums">
              Preparando huellas de cartas US {status.done.toLocaleString("es-MX")} / {status.total.toLocaleString("es-MX")}
            </span>
            <div className="h-1 overflow-hidden rounded-full bg-st-muted">
              <div className="h-full bg-st-primary transition-[width]" style={{ width: `${Math.min(100, (100 * status.done) / Math.max(1, status.total))}%` }} />
            </div>
          </div>
        ) : status.phase === "ready" ? (
          <span className="tabular-nums">
            Lista · {status.cards.toLocaleString("es-MX")} cartas US ·{" "}
            {status.device === "webgpu" ? "tarjeta gráfica" : <span className="text-st-warn-ink">procesador (lento)</span>}
          </span>
        ) : (
          <span className="text-st-live-ink">No cargó: {status.message}</span>
        )}

        {shadow ? (
          <div className="flex flex-col gap-2 rounded-lg border border-st-border-soft bg-st-hover/70 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[11px] text-st-subtle">Huella</span>
                {best ? (
                  <span className="truncate font-medium text-st-ink">
                    {best.card.code} {best.card.alt ? <span className="font-normal text-st-subtle">· {best.card.alt}</span> : null}
                  </span>
                ) : (
                  <span className="text-st-subtle">sin resultado</span>
                )}
                {best ? (
                  <span className="tabular-nums text-[11px] text-st-subtle">
                    {best.raw.toFixed(3)} · margen {margin !== null ? margin.toFixed(3) : "—"} · {Math.round(shadow.ms)} ms
                    {shadow.rectified ? "" : " · sin enderezar"}
                  </span>
                ) : null}
                {pick ? (
                  <span
                    className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-medium ${pick.sure ? "bg-st-ok-soft text-st-ok-ink" : "bg-st-warn-soft text-st-warn-ink"}`}
                  >
                    {pick.sure ? "Versión segura" : "Versión por confirmar"} · {VERSION_METHOD[pick.method]}
                    {!pick.sure && pick.alternatives.length
                      ? ` (o ${pick.alternatives.map((c) => c.alt ?? "base").slice(0, 2).join(", ")})`
                      : ""}
                  </span>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                <span className="text-[11px] text-st-subtle">Claude</span>
                <span className="font-medium text-st-ink">{shadow.llmCode}</span>
                {best ? (
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${agree ? "bg-st-ok-soft text-st-ok-ink" : "bg-st-warn-soft text-st-warn-ink"}`}>
                    {agree ? "Igual" : "Distinto"}
                  </span>
                ) : null}
              </div>
            </div>
            {shadow.verdict ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-st-ok-ink">
                <Check className="h-3 w-3" /> Guardado {shadow.verdict === "ok" ? "(era la de Claude)" : "(era otra)"}
              </span>
            ) : shadow.choosing ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] text-st-subtle">¿Cuál era?</span>
                <div className="flex flex-wrap gap-1">
                  {choices.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onMark(c.id, c.id === shadow.llmCardId ? "ok" : "wrong")}
                      className="h-7 rounded-md border border-st-border bg-st-surface px-2 text-[11px] text-st-text hover:border-st-subtle/40"
                    >
                      {c.code}
                      {c.label ? <span className="text-st-subtle"> · {c.label}</span> : null}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onMark(null, "wrong")}
                    className="h-7 rounded-md border border-st-border bg-st-surface px-2 text-[11px] text-st-subtle hover:border-st-subtle/40"
                  >
                    Ninguna
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onMark(shadow.llmCardId, "ok")}
                  className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-st-primary text-[11px] font-medium text-st-on-primary hover:bg-st-primary-hover"
                >
                  <Check className="h-3 w-3" /> Claude acertó
                </button>
                <button
                  type="button"
                  onClick={onChoose}
                  className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-st-border bg-st-surface text-[11px] font-medium text-st-text hover:border-st-subtle/40"
                >
                  <X className="h-3 w-3" /> Era otra
                </button>
              </div>
            )}
          </div>
        ) : null}

        {stats && stats.total > 0 ? (
          <span className="tabular-nums text-[11px] text-st-subtle">
            Revisadas {stats.total}: huella acertó {stats.embedOk}/{stats.withEmbed} · Claude {stats.llmOk}/{stats.total}
          </span>
        ) : null}
        <p className="text-[11px] leading-snug text-st-subtle">
          Con «Huella primero» la carta sale al instante si la huella está segura; si duda, sale lo de Claude. Marca
          ✓/✗ para medir cuál acierta más con tu cámara.
        </p>
      </div>
    </section>
  );
}
