"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { CounterActionResult } from "@/components/live-overlay/LiveCountersManager";
import type { LiveOverlayChatItem, LiveOverlayScene } from "@/lib/live-overlay/types";
import { OVERLAY_H, OVERLAY_W } from "@/lib/live-overlay/gallery";
import {
  CHAT_CORNERS,
  CHAT_FONT_MAX,
  CHAT_FONT_MIN,
  CHAT_FONT_PRESETS,
  CHAT_LIFETIMES,
  CHAT_LOOKS,
  CHAT_OFFSET_X_MAX,
  CHAT_OFFSET_Y_MAX,
  CHAT_PLATFORM_CHOICES,
  CHAT_VISIBLE_MAX,
  CHAT_VISIBLE_MIN,
  CHAT_WIDTH_MAX,
  CHAT_WIDTH_MIN,
  RELAY_SPEEDS,
  chatBox,
  chatIntoSafeZone,
  placeChatBox,
  unifiedChatFromScenes,
  visibleChatItems,
  type ChatCorner,
  type ChatLook,
  type ChatPlatforms,
  type ChatSettings,
} from "@/lib/live-overlay/unifiedChat";
import { ChatColumn, UnifiedChatKeyframes } from "@/components/live-overlay/scenes/UnifiedChat";
import { SAFE_ZONE } from "@/components/live-overlay/overlayTheme";
import { PlatformIcon } from "@/components/live-stream/PlatformIcon";
import { StudioBadge, StudioBanner, StudioButton, StudioCard, StudioSegmented } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

/**
 * Chat en pantalla (Live Desk → Chat en pantalla; dueño 2026-12-24): los comentarios de Palmstreet y TikTok juntos en el
 * overlay, cada uno con su ícono, para que las dos audiencias se lean. Tiene su propia pestaña (dueño 2026-12-30) y va por
 * bloques: Posición (también se arrastra en la vista previa o con las flechas), Letra (12 a 36 px), Comentarios (cuáles,
 * cuántos y cuánto duran) y TikTok → Palmstreet. Todo se guarda solo.
 */

type RunAction = (payload: Record<string, unknown>, loadingKey: string) => Promise<CounterActionResult>;

/** Ancho de la vista previa: chica junto a los ajustes cuando la mesa de control está angosta (Despacho y Sala abiertas). */
const PREVIEW_W = { small: 170, large: 260 };
const WIDE_PANEL = 640;

/** Ejemplos para la vista previa cuando todavía no hay comentarios. */
const SAMPLE: LiveOverlayChatItem[] = [
  { id: "s1", user: "luffy_fan", avatar: "", text: "¿Cuánto la Nami alterna? 🔥", receivedAt: new Date(0).toISOString(), platform: "tiktok" },
  { id: "s2", user: "cheques", avatar: "", text: "Yo la quiero!!", receivedAt: new Date(0).toISOString(), platform: "palmstreet" },
  { id: "s3", user: "zoro.mx", avatar: "", text: "Saludos desde TikTok 👋", receivedAt: new Date(0).toISOString(), platform: "tiktok" },
];

export default function ChatOverlayPanel({
  scenes,
  feed,
  runAction,
  actionLoading,
}: {
  scenes: LiveOverlayScene[];
  feed: LiveOverlayChatItem[];
  runAction: RunAction;
  actionLoading: string | null;
}) {
  const chat = useMemo(() => unifiedChatFromScenes(scenes), [scenes]);
  const [error, setError] = useState<string | null>(null);
  const act = async (payload: Record<string, unknown>, key: string) => {
    setError(null);
    const result = await runAction(payload, key);
    if (!result.ok) setError(result.error ?? "No se pudo guardar el cambio");
    return result.ok;
  };

  // Ajustes: se ven al instante y se guardan solos (los deslizadores esperan a que sueltes).
  const [draft, setDraft] = useState<Partial<ChatSettings>>({});
  const timer = useRef<number | null>(null);
  const pending = useRef<Partial<ChatSettings>>({});
  const setting = (patch: Partial<ChatSettings>, delay = 0) => {
    setDraft((d) => ({ ...d, ...patch }));
    pending.current = { ...pending.current, ...patch };
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      timer.current = null;
      const toSend = pending.current;
      pending.current = {};
      await act({ action: "chat_settings", settings: toSend }, "chat-settings");
      if (!Object.keys(pending.current).length) setDraft({});
    }, delay);
  };
  const view: ChatSettings = { ...chat, ...draft };

  // Vista previa: los últimos comentarios de verdad (o ejemplos), sin que se vayan.
  const live = visibleChatItems(feed, { ...view, lifeSec: 0 }, Date.now());
  const previewItems = live.length ? live : SAMPLE.slice(0, Math.min(SAMPLE.length, view.maxVisible));
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const watch = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= WIDE_PANEL));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const previewW = wide ? PREVIEW_W.large : PREVIEW_W.small;
  const scale = previewW / OVERLAY_W;
  const box = chatBox(view);
  const intoSafeZone = chatIntoSafeZone(view, SAFE_ZONE, { width: OVERLAY_W, height: OVERLAY_H });

  // Arrastrar el chat en la vista previa: se ve al instante y se guarda al soltar (la esquina = la más cercana).
  const boxRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number; height: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  /** La caja ahora, en px del lienzo (orilla de arriba a la izquierda). */
  const boxRect = () => {
    const height = boxRef.current?.offsetHeight ?? 0; // offsetHeight no lo cambia el scale() de la vista previa
    return {
      left: box.left ?? OVERLAY_W - (box.right ?? 0) - view.width,
      top: box.top ?? OVERLAY_H - (box.bottom ?? 0) - height,
      width: view.width,
      height,
    };
  };
  const canvas = { width: OVERLAY_W, height: OVERLAY_H };
  const onDragStart = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const rect = boxRect();
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left: rect.left, top: rect.top, height: rect.height };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const dragPlacement = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return null;
    return placeChatBox(
      { left: d.left + (e.clientX - d.x) / scale, top: d.top + (e.clientY - d.y) / scale, width: view.width, height: d.height },
      canvas
    );
  };
  const onDragMove = (e: PointerEvent<HTMLDivElement>) => {
    const next = dragPlacement(e);
    if (next) setDraft((dr) => ({ ...dr, ...next }));
  };
  const onDragEnd = (e: PointerEvent<HTMLDivElement>) => {
    const next = dragPlacement(e);
    drag.current = null;
    setDragging(false);
    if (next) setting(next);
  };
  const onBoxKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 20 : 4;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!move) return;
    e.preventDefault();
    const rect = boxRect();
    setting(placeChatBox({ ...rect, left: rect.left + move[0], top: rect.top + move[1] }, canvas), 350);
  };

  return (
    <StudioCard className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-st-border-soft px-4 py-3.5">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-st-ink">Chat en pantalla</h2>
            <span className="flex items-center gap-1">
              <PlatformIcon platform="palmstreet" className="h-3.5 w-3.5" />
              <PlatformIcon platform="tiktok" className="h-3.5 w-3.5" />
            </span>
            <StudioBadge tone={chat.visible ? "success" : "neutral"} dot>
              {chat.visible ? "En pantalla" : "Oculto"}
            </StudioBadge>
            {chat.relay ? <StudioBadge tone="info">Pasando TikTok a Palmstreet</StudioBadge> : null}
          </div>
          <span className="text-xs text-st-subtle">
            Los comentarios de Palmstreet y TikTok juntos, con su ícono: las dos audiencias se leen
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={chat.visible}
          disabled={actionLoading === "chat-visible"}
          onClick={() => act({ action: "chat_visible", visible: !chat.visible }, "chat-visible")}
          className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 text-left transition-colors disabled:opacity-50 ${
            chat.visible ? "border-st-ok-line bg-st-ok-soft/70" : "border-st-border bg-st-hover hover:border-st-subtle/40"
          }`}
        >
          <span className="text-xs font-medium text-st-text">{chat.visible ? "Visible en OBS" : "Mostrar en OBS"}</span>
          <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${chat.visible ? "bg-st-ok-strong" : "bg-st-faint/50"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${chat.visible ? "left-[18px]" : "left-0.5"}`} />
          </span>
        </button>
      </div>

      {error ? (
        <div className="px-4 pt-3">
          <StudioBanner tone="danger">{error}</StudioBanner>
        </div>
      ) : null}

      {/* La vista previa va fija junto a los ajustes, para ver cada cambio al hacerlo; en celular, arriba de ellos. */}
      <div ref={bodyRef} className="flex flex-wrap gap-5 p-4">
        {/* Vista previa: el lienzo completo, con la zona segura de Palmstreet marcada */}
        <div className="mx-auto shrink-0">
        <div className="flex flex-col items-center gap-2 md:sticky md:top-4" style={{ width: previewW }}>
          <div
            className="relative overflow-hidden rounded-lg border border-st-border bg-black/80"
            style={{ width: previewW, height: OVERLAY_H * scale }}
            aria-label="Vista previa de la pantalla"
          >
            <UnifiedChatKeyframes />
            <div style={{ position: "absolute", left: 0, top: 0, width: OVERLAY_W, height: OVERLAY_H, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
              <div
                className="border-[6px] border-dashed border-white/25"
                style={{ position: "absolute", left: SAFE_ZONE.left, top: SAFE_ZONE.top, width: SAFE_ZONE.width, height: SAFE_ZONE.height, borderRadius: 18 }}
              />
              <div
                ref={boxRef}
                role="button"
                tabIndex={0}
                aria-label="Chat: arrástralo o usa las flechas para moverlo"
                onPointerDown={onDragStart}
                onPointerMove={onDragMove}
                onPointerUp={onDragEnd}
                onPointerCancel={onDragEnd}
                onKeyDown={onBoxKey}
                className={cn("select-none outline-none", dragging ? "cursor-grabbing" : "cursor-grab")}
                style={{
                  position: "absolute",
                  left: box.left,
                  right: box.right,
                  top: box.top,
                  bottom: box.bottom,
                  width: view.width,
                  touchAction: "none",
                  borderRadius: 24,
                  outline: `8px dashed ${dragging ? "rgb(var(--st-gold))" : "transparent"}`,
                  outlineOffset: 10,
                }}
              >
                <ChatColumn items={previewItems} settings={{ ...view, lifeSec: 0 }} now={Date.now()} />
              </div>
            </div>
          </div>
          <span className="text-center text-[11px] text-st-subtle">
            Arrastra el chat para moverlo (o tócalo y usa las flechas) · {live.length ? "los últimos comentarios" : "ejemplo"} · la
            raya punteada es la zona segura de Palmstreet
          </span>
        </div>
        </div>

        <div className="flex min-w-[min(100%,220px)] flex-1 flex-col divide-y divide-st-border-soft">
          <Group title="Posición">
            <div className="flex flex-wrap gap-4">
              <CornerPicker value={view.corner} onChange={(corner) => setting({ corner })} />
              <div className="flex min-w-[min(100%,200px)] flex-1 flex-col gap-3">
                <Slider
                  label={view.corner === "tl" || view.corner === "bl" ? "Separación de la izquierda" : "Separación de la derecha"}
                  max={CHAT_OFFSET_X_MAX}
                  value={view.offsetX}
                  onChange={(offsetX) => setting({ offsetX }, 350)}
                />
                <Slider
                  label={view.corner === "tl" || view.corner === "tr" ? "Separación de arriba" : "Separación de abajo"}
                  max={CHAT_OFFSET_Y_MAX}
                  value={view.offsetY}
                  onChange={(offsetY) => setting({ offsetY }, 350)}
                />
                <Slider label="Ancho" min={CHAT_WIDTH_MIN} max={CHAT_WIDTH_MAX} value={view.width} onChange={(width) => setting({ width }, 350)} />
              </div>
            </div>
            {intoSafeZone ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-st-warn-line bg-st-warn-soft px-3 py-2">
                <span className="min-w-[min(100%,180px)] flex-1 text-xs text-st-warn-ink">Se sale de la zona segura: la app de Palmstreet puede taparlo.</span>
                <StudioButton variant="secondary" size="xs" onClick={() => setting(intoSafeZone)}>
                  Meter a la zona segura
                </StudioButton>
              </div>
            ) : null}
          </Group>

          <Group title="Letra">
            <Slider
              label="Tamaño de letra"
              min={CHAT_FONT_MIN}
              max={CHAT_FONT_MAX}
              step={1}
              value={view.fontPx}
              onChange={(fontPx) => setting({ fontPx }, 350)}
            />
            <div className="flex flex-wrap gap-1.5">
              {CHAT_FONT_PRESETS.map((p) => (
                <StudioButton key={p.px} size="xs" variant={view.fontPx === p.px ? "gold" : "secondary"} onClick={() => setting({ fontPx: p.px })}>
                  {p.label}
                </StudioButton>
              ))}
            </div>
            <Field label="Estilo" hint={CHAT_LOOKS.find((l) => l.id === view.look)?.hint}>
              <StudioSegmented<ChatLook>
                className="w-fit flex-wrap"
                value={view.look}
                onChange={(look) => setting({ look })}
                options={CHAT_LOOKS.map((l) => ({ value: l.id, label: l.label }))}
              />
            </Field>
          </Group>

          <Group title="Comentarios">
            <Field label="Cuáles salen">
              <StudioSegmented<ChatPlatforms>
                className="w-fit flex-wrap"
                value={view.platforms}
                onChange={(platforms) => setting({ platforms })}
                options={CHAT_PLATFORM_CHOICES.map((p) => ({ value: p.id, label: p.label }))}
              />
            </Field>
            <Field label="Cada uno dura">
              <StudioSegmented<number>
                className="w-fit flex-wrap"
                value={CHAT_LIFETIMES.includes(view.lifeSec as (typeof CHAT_LIFETIMES)[number]) ? view.lifeSec : 30}
                onChange={(lifeSec) => setting({ lifeSec })}
                options={CHAT_LIFETIMES.map((s) => ({ value: s, label: s === 0 ? "Siempre" : `${s} s` }))}
              />
            </Field>
            <Field label="Cuántos a la vez">
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: CHAT_VISIBLE_MAX - CHAT_VISIBLE_MIN + 1 }, (_, i) => i + CHAT_VISIBLE_MIN).map((n) => (
                  <StudioButton key={n} size="xs" variant={view.maxVisible === n ? "gold" : "secondary"} onClick={() => setting({ maxVisible: n })}>
                    {n}
                  </StudioButton>
                ))}
              </div>
            </Field>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-2">
              <Toggle
                label="Ocultar votos"
                hint="Números sueltos (1, 2️⃣, B): encuestas y duelo."
                on={view.hideNumbers}
                onChange={() => setting({ hideNumbers: !view.hideNumbers })}
              />
              <Toggle
                label="Ocultar comandos"
                hint="Lo que empieza con «!». «!cuenta» y «!envio» nunca salen."
                on={view.hideCommands}
                onChange={() => setting({ hideCommands: !view.hideCommands })}
              />
              <Toggle label="Fotos" hint="La foto de cada quien con el ícono encima." on={view.showAvatars} onChange={() => setting({ showAvatars: !view.showAvatars })} />
            </div>
            <p className="text-xs text-st-subtle">
              Entran los comentarios que llegan con el chat prendido: Palmstreet con la extensión abierta en el live y TikTok
              cuando su conexión está al aire.
            </p>
          </Group>

          <Group title="De TikTok a Palmstreet">
            <Toggle
              label="Pasar los de TikTok a Palmstreet"
              hint="La tienda escribe «🎵 @usuario: comentario» en el chat de tu live de Palmstreet (si llegan varios van juntos; nunca votos ni comandos). Funciona aunque el chat en pantalla esté oculto. Necesita la extensión 0.13 con la página del live abierta en el Seller Hub."
              on={view.relay}
              onChange={() => setting({ relay: !view.relay })}
            />
            {view.relay ? (
              <Field label="Un mensaje como máximo cada" hint="Si Palmstreet empieza a frenar o perder mensajes de la tienda, bájalo a Normal o Tranquilo.">
                <StudioSegmented<number>
                  className="w-fit flex-wrap"
                  value={view.relayGapSec}
                  onChange={(relayGapSec) => setting({ relayGapSec })}
                  options={RELAY_SPEEDS.map((s) => ({ value: s.sec, label: s.label }))}
                />
              </Field>
            ) : null}
          </Group>
        </div>
      </div>
    </StudioCard>
  );
}

/** Un bloque de ajustes con su título. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <h3 className="text-sm font-semibold text-st-ink">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-st-text">{label}</span>
      {children}
      {hint ? <span className="text-xs text-st-subtle">{hint}</span> : null}
    </div>
  );
}

function CornerPicker({ value, onChange }: { value: ChatCorner; onChange: (c: ChatCorner) => void }) {
  const pos: Record<ChatCorner, string> = { tl: "left-1.5 top-1.5", tr: "right-1.5 top-1.5", bl: "bottom-1.5 left-1.5", br: "bottom-1.5 right-1.5" };
  return (
    <div className="relative h-[148px] w-[84px] rounded-lg border-2 border-st-border bg-st-hover">
      {CHAT_CORNERS.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-label={c.label}
          aria-pressed={value === c.id}
          title={c.label}
          onClick={() => onChange(c.id)}
          className={cn(
            "absolute h-9 w-7 rounded-md border-2 transition-colors",
            pos[c.id],
            value === c.id ? "border-st-gold bg-st-gold-soft shadow-st-xs" : "border-st-border bg-st-surface hover:border-st-subtle/50"
          )}
        />
      ))}
    </div>
  );
}

function Slider({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 2,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max: number;
  step?: number;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between text-xs font-medium text-st-text">
        {label} <span className="font-mono text-st-subtle">{value} px</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-st-gold" />
    </label>
  );
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onChange}
      className="flex items-start justify-between gap-3 rounded-lg border border-st-border-soft px-3 py-2 text-left hover:bg-st-hover"
    >
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium text-st-text">{label}</span>
        <span className="text-xs text-st-subtle">{hint}</span>
      </span>
      <span aria-hidden className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-st-ok-strong" : "bg-st-faint/50"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}
