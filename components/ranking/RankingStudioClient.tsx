"use client";

import { SHOP_TZ } from "@/lib/time/shopZone";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Crown, Film, History, Link2, MonitorPlay, Play, Radio, Sparkles, Trash2, Trophy, Upload } from "lucide-react";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardBody,
  StudioCardHeader,
  StudioEmpty,
  StudioField,
  StudioInput,
  StudioPage,
  StudioSegmented,
  StudioTabs,
  StudioToolbar,
} from "@/components/studio/ui";
import { OverlayPreview } from "@/components/mystery/MysteryTestLab";
import {
  RANK_SEAT_KEYS,
  RANK_TRIGGERS,
  SEAT_LABEL,
  handleKey,
  momentDurationMs,
  normalizeRankMomentConfig,
  videoFor,
  type RankMomentConfig,
  type RankMomentRule,
  type RankLook,
  type RankCardAt,
  CARD_PRESETS,
  clampCardAt,
  type RankRepeat,
  type RankSeatKey,
  type RankTrigger,
  type RankVideo,
} from "@/lib/ranking/moments";
import type { RankMomentsPanel } from "@/lib/ranking/momentsServer";

/**
 * Studio → Ranking (dueño 2026-12-19): el Rey de los Piratas y los 4 Yonko de la semana en el stream. Por lugar y por
 * momento (compra / entra al live): prendido o no, animación de Ohara o video propio, cada cuánto. Se guarda solo.
 * Arriba: quién ocupa cada lugar (y si está en el live). Al lado: vista previa, carrera de la semana e historial.
 */

const API = "/api/admin/ranking-moments";

const mxn = (n: number) => `$${Math.round(n).toLocaleString("es-MX")}`;
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: SHOP_TZ, day: "numeric", month: "short" }).format(new Date(iso)).replace(".", "");
const timeAgo = (iso: string) => {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `hace ${h} h` : shortDate(iso);
};

/** Sube un archivo a R2 (link firmado del overlay) y regresa su link público. */
async function uploadVideo(file: File) {
  const contentType = file.type || "video/mp4";
  if (!/^video\/(mp4|webm)$/.test(contentType)) throw new Error("Sube un MP4 o WebM");
  const res = await fetch("/api/admin/live-overlay/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename: `ranking-${file.name}`, contentType }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error ?? "No se pudo firmar la subida");
  const put = await fetch(data.uploadUrl, { method: "PUT", headers: { "Content-Type": data.contentType }, body: file }).catch(() => null);
  if (!put?.ok) throw new Error("R2 rechazó la subida (en localhost no se puede: súbelo desde oharatcg.com o pega un link)");
  return data.publicUrl as string;
}

/** Duración real de un video (archivo local o link), medida en el navegador. */
function measureVideoMs(src: string): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const done = (ms: number | null) => {
      video.removeAttribute("src");
      video.load();
      resolve(ms);
    };
    const timer = window.setTimeout(() => done(null), 20_000);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration * 1000) : null);
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    video.src = src;
  });
}

type SaveState = "idle" | "saving" | "saved" | "error";

export default function RankingStudioClient() {
  const [panel, setPanel] = useState<RankMomentsPanel | null>(null);
  const [config, setConfig] = useState<RankMomentConfig | null>(null);
  const [seat, setSeat] = useState<RankSeatKey>("king");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>("idle");
  const [previewKey, setPreviewKey] = useState(0);
  const saveTimer = useRef<number | undefined>(undefined);
  const dirty = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(API, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? `Error ${res.status}`);
      setPanel(data as RankMomentsPanel);
      if (!dirty.current) setConfig(normalizeRankMomentConfig((data as RankMomentsPanel).config));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos cargar el ranking");
    }
  }, []);

  useEffect(() => {
    load();
    // Quién está en el live y el historial cambian solos.
    const id = window.setInterval(load, 20_000);
    return () => window.clearInterval(id);
  }, [load]);

  // Autoguardado (sin botón «Guardar»): 0.7 s después del último cambio.
  const persist = useCallback((next: RankMomentConfig) => {
    window.clearTimeout(saveTimer.current);
    setSave("saving");
    saveTimer.current = window.setTimeout(async () => {
      try {
        const res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "config", config: next }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error ?? `Error ${res.status}`);
        dirty.current = false;
        setSave("saved");
      } catch (e) {
        setSave("error");
        setError(e instanceof Error ? e.message : "No se guardó");
      }
    }, 700);
  }, []);

  const update = useCallback(
    (mutate: (draft: RankMomentConfig) => void) => {
      setConfig((prev) => {
        if (!prev) return prev;
        const draft = structuredClone(prev);
        mutate(draft);
        dirty.current = true;
        persist(draft);
        return draft;
      });
    },
    [persist]
  );

  const test = useCallback(
    async (seatKey: RankSeatKey, trigger: RankTrigger, target: "preview" | "obs") => {
      setError(null);
      try {
        const res = await fetch(API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "test", seat: seatKey, trigger, target, config }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error ?? `Error ${res.status}`);
        setNotice(target === "obs" ? "Mandado a OBS" : "Mira la vista previa →");
        window.setTimeout(() => setNotice(null), 3000);
        load();
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo probar");
      }
    },
    [config, load]
  );

  if (!panel || !config) {
    return (
      <StudioPage>
        {error ? <StudioBanner tone="danger">{error}</StudioBanner> : <StudioEmpty icon={Crown} title="Cargando el ranking…" />}
      </StudioPage>
    );
  }

  const seatView = panel.seats.find((s) => s.seat === seat);
  const previewSrc = panel.previewToken ? `/overlay/${panel.previewToken}?sinMystery=1` : null;

  return (
    <StudioPage>
      <StudioToolbar
        left={
          <div className="flex flex-wrap items-center gap-2">
            <StudioSegmented<"on" | "off">
              value={config.enabled ? "on" : "off"}
              options={[
                { value: "on", label: "Prendido en el stream" },
                { value: "off", label: "Apagado" },
              ]}
              onChange={(v) => update((d) => void (d.enabled = v === "on"))}
              size="sm"
            />
            {panel.onAir ? (
              <StudioBadge tone="live" dot>
                Al aire
              </StudioBadge>
            ) : null}
          </div>
        }
        right={
          <span className="text-xs tabular-nums text-st-subtle">
            {notice ? <b className="font-medium text-st-ok-ink">{notice}</b> : save === "saving" ? "Guardando…" : save === "saved" ? "Guardado ✓" : save === "error" ? "No se guardó" : "Se guarda solo"}
          </span>
        }
      />

      {error ? (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      ) : null}
      {!config.enabled ? (
        <StudioBanner tone="warning">Apagado: en el stream no sale nada. Las pruebas sí funcionan.</StudioBanner>
      ) : null}

      <ThroneCard panel={panel} active={seat} onPick={setSeat} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-4">
          <StudioCard>
            <StudioCardHeader
              icon={Sparkles}
              title="Qué sale en el stream"
              description={seatView?.username ? `Esta semana: @${seatView.username}` : "Lugar vacío esta semana"}
              actions={
                seat !== "king" ? (
                  <StudioButton
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      update((d) => {
                        for (const key of RANK_SEAT_KEYS) if (key !== "king" && key !== seat) d.seats[key] = structuredClone(d.seats[seat]);
                      })
                    }
                  >
                    <Copy className="h-3.5 w-3.5" /> Igual a los 4 Yonko
                  </StudioButton>
                ) : null
              }
            />
            <div className="border-b border-st-border-soft px-4 pt-2">
              <StudioTabs<RankSeatKey>
                value={seat}
                onChange={setSeat}
                items={RANK_SEAT_KEYS.map((key) => ({
                  key,
                  label: key === "king" ? "👑 Rey" : `Yonko ${key.slice(-1)}`,
                  dot: RANK_TRIGGERS.some((t) => config.seats[key][t].enabled) ? "bg-st-ok-dot" : "bg-st-faint/50",
                }))}
              />
            </div>
            <div className="grid grid-cols-1 divide-y divide-st-border-soft lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              {RANK_TRIGGERS.map((trigger) => (
                <RuleEditor
                  key={`${seat}-${trigger}`}
                  seat={seat}
                  trigger={trigger}
                  rule={config.seats[seat][trigger]}
                  holder={seatView?.username ?? null}
                  holderAvatar={seatView?.avatarUrl ?? null}
                  onChange={(mutate) => update((d) => mutate(d.seats[seat][trigger]))}
                  onTest={(target) => test(seat, trigger, target)}
                  onAir={panel.onAir}
                  onError={setError}
                />
              ))}
            </div>
          </StudioCard>

          <RaceCard panel={panel} />
        </div>

        <div className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-4 xl:self-start">
          <StudioCard>
            <StudioCardHeader
              icon={MonitorPlay}
              title="Vista previa"
              description="El overlay de prueba: nada sale en OBS"
              actions={
                <StudioButton size="sm" variant="ghost" onClick={() => setPreviewKey((k) => k + 1)}>
                  Recargar
                </StudioButton>
              }
            />
            <StudioCardBody>
              {previewSrc ? <OverlayPreview src={previewSrc} reloadKey={previewKey} /> : <StudioEmpty icon={MonitorPlay} title="Falta LIVE_OVERLAY_TOKEN" />}
            </StudioCardBody>
          </StudioCard>
          <LogCard panel={panel} />
        </div>
      </div>
    </StudioPage>
  );
}

// ─── El trono de esta semana ──────────────────────────────────────────────

function Avatar({ url, name, size }: { url: string | null; name: string; size: number }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" onError={() => setBroken(true)} className="shrink-0 rounded-full bg-st-muted object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-st-muted font-semibold uppercase text-st-subtle" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {name.slice(0, 1) || "?"}
    </span>
  );
}

function ThroneCard({ panel, active, onPick }: { panel: RankMomentsPanel; active: RankSeatKey; onPick: (seat: RankSeatKey) => void }) {
  return (
    <StudioCard>
      <StudioCardHeader
        icon={Crown}
        title="El trono de esta semana"
        description={`Ranking del ${shortDate(panel.weekStart)} al ${shortDate(new Date(Date.parse(panel.weekEnd) - 1).toISOString())} · el que sale en /tienda y manda en el stream`}
      />
      <div className="grid grid-cols-2 gap-px bg-st-muted sm:grid-cols-5">
        {panel.seats.map((s) => (
          <button
            key={s.seat}
            type="button"
            onClick={() => onPick(s.seat)}
            className={`flex flex-col items-center gap-1.5 bg-st-surface px-3 py-4 text-center transition-colors hover:bg-st-hover ${
              active === s.seat ? "ring-2 ring-inset ring-st-primary" : ""
            } ${s.seat === "king" ? "col-span-2 sm:col-span-1" : ""}`}
          >
            <span className="text-[11px] font-medium uppercase tracking-wide text-st-subtle">{s.seat === "king" ? "👑 Rey de los Piratas" : s.label}</span>
            <Avatar url={s.avatarUrl} name={s.username ?? ""} size={s.seat === "king" ? 56 : 44} />
            <span className="max-w-full truncate text-sm font-semibold text-st-ink">{s.username ? `@${s.username}` : "Vacío"}</span>
            {s.spentMxn !== null ? <span className="text-xs tabular-nums text-st-subtle">{mxn(s.spentMxn)} esa semana</span> : null}
            {s.presence === "here" ? (
              <StudioBadge tone="success" dot>
                En el live
              </StudioBadge>
            ) : s.presence === "left" ? (
              <StudioBadge tone="neutral">Se fue {s.presenceAt ? timeAgo(s.presenceAt) : ""}</StudioBadge>
            ) : null}
          </button>
        ))}
      </div>
    </StudioCard>
  );
}

// ─── Una regla: lugar × momento ───────────────────────────────────────────

const REPEAT_OPTIONS: Record<RankTrigger, { value: RankRepeat; label: string }[]> = {
  purchase: [
    { value: "always", label: "Cada compra" },
    { value: "live", label: "1 vez por live" },
    { value: "minutes", label: "Cada N min" },
  ],
  join: [
    { value: "live", label: "1 vez por live" },
    { value: "minutes", label: "Cada N min" },
    { value: "always", label: "Siempre" },
  ],
};

/** Lienzo del overlay (710×1265) en chico: arrastra su foto y nombre a donde va encima del video. */
const CANVAS = { w: 710, h: 1265 };
const SAFE = { left: 82, top: 240, width: 538, height: 414 };

function CardPlacer({
  videoUrl,
  name,
  avatarUrl,
  king,
  at,
  onCommit,
}: {
  videoUrl: string;
  name: string;
  avatarUrl: string | null;
  king: boolean;
  at: RankCardAt;
  onCommit: (at: RankCardAt) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<RankCardAt | null>(null);
  const pos = drag ?? at;
  const width = 144;
  const scale = width / CANVAS.w;
  const ring = king ? "#FFC83D" : "#FF3B3B";
  const atOf = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return clampCardAt({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        ref={box}
        className="relative cursor-grab touch-none select-none overflow-hidden rounded-md bg-black active:cursor-grabbing"
        style={{ width, height: (width * CANVAS.h) / CANVAS.w }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(atOf(e));
        }}
        onPointerMove={(e) => {
          if (drag) setDrag(atOf(e));
        }}
        onPointerUp={(e) => {
          if (!drag) return;
          onCommit(atOf(e));
          setDrag(null);
        }}
        title="Arrastra su foto y nombre"
      >
        <video src={`${videoUrl}#t=1`} muted playsInline preload="metadata" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
        <div
          className="pointer-events-none absolute border border-dashed border-white/60"
          style={{ left: pct(SAFE.left, CANVAS.w), top: pct(SAFE.top, CANVAS.h), width: pct(SAFE.width, CANVAS.w), height: pct(SAFE.height, CANVAS.h) }}
        />
        <div
          className="pointer-events-none absolute"
          style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: `translate(-50%, -50%) scale(${scale})` }}
        >
          <div className="flex items-center gap-4 whitespace-nowrap rounded-2xl bg-st-surface py-3 pl-3 pr-6 text-[40px] font-black leading-none text-st-ink" style={{ boxShadow: `0 0 0 4px ${ring}` }}>
            <Avatar url={avatarUrl} name={name} size={72} />
            @{name.replace(/^@/, "")}
          </div>
        </div>
      </div>
      <span className="max-w-[144px] text-center text-[10px] leading-tight text-st-subtle">Lo punteado: donde Palmstreet no tapa</span>
    </div>
  );
}

function RuleEditor({
  seat,
  trigger,
  rule,
  holder,
  holderAvatar,
  onChange,
  onTest,
  onAir,
  onError,
}: {
  seat: RankSeatKey;
  trigger: RankTrigger;
  rule: RankMomentRule;
  holder: string | null;
  holderAvatar: string | null;
  onChange: (mutate: (rule: RankMomentRule) => void) => void;
  onTest: (target: "preview" | "obs") => void;
  onAir: boolean;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState("");
  const file = useRef<HTMLInputElement>(null);
  // Lo que de verdad saldría esta semana (un video «solo para @x» no le sale a otro).
  const video = holder ? videoFor(rule, holder) : rule.useVideo ? rule.video : null;
  const duration = useMemo(() => momentDurationMs(seat, video, rule.look), [seat, video, rule.look]);

  const setVideo = async (url: string, name: string | null, local?: File) => {
    setBusy(true);
    try {
      const durationMs = await measureVideoMs(local ? URL.createObjectURL(local) : url);
      const video: RankVideo = { url, durationMs, name, muted: false };
      onChange((r) => {
        r.video = video;
        r.useVideo = true;
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`flex flex-col gap-3 p-4 ${rule.enabled ? "" : "bg-st-hover/60"}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-st-ink">{trigger === "purchase" ? "🛒 Cuando compra" : "🚪 Cuando entra al live"}</span>
          <span className="text-xs text-st-subtle">
            {trigger === "purchase" ? "Con cada compra oficial de Palmstreet" : "Cuando Palmstreet avisa que entró al cuarto"}
          </span>
        </div>
        <StudioSegmented<"on" | "off">
          size="xs"
          value={rule.enabled ? "on" : "off"}
          options={[
            { value: "on", label: "Sí" },
            { value: "off", label: "No" },
          ]}
          onChange={(v) => onChange((r) => void (r.enabled = v === "on"))}
        />
      </div>

      <div className={`flex flex-col gap-3 ${rule.enabled ? "" : "pointer-events-none opacity-50"}`}>
        <StudioField label="Animación">
          <StudioSegmented<RankLook | "video">
            size="xs"
            value={rule.useVideo ? "video" : rule.look}
            options={[
              { value: "ohara", label: seat === "king" ? "Corona dorada" : "Tarjeta Yonko" },
              { value: "wanted", label: "Cartel WANTED" },
              { value: "video", label: "Video propio" },
            ]}
            // Cambiar de animación NO borra el video: se queda guardado para regresar a él.
            onChange={(v) =>
              onChange((r) => {
                if (v === "video") r.useVideo = true;
                else {
                  r.look = v;
                  r.useVideo = false;
                }
              })
            }
          />
        </StudioField>

        <input
          ref={file}
          type="file"
          accept="video/mp4,video/webm"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setBusy(true);
            try {
              const url = await uploadVideo(f);
              await setVideo(url, f.name, f);
            } catch (err) {
              onError(err instanceof Error ? err.message : "No se subió el video");
            } finally {
              setBusy(false);
            }
          }}
        />

        {!rule.useVideo ? (
          rule.video ? (
            <span className="text-xs text-st-subtle">
              Video guardado: {rule.video.name || rule.video.url.split("/").pop()} · elige «Video propio» para usarlo.
            </span>
          ) : null
        ) : rule.video ? (
          <div className="flex flex-col gap-2 rounded-lg border border-st-border p-3">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 shrink-0 text-st-subtle" />
              <span className="min-w-0 flex-1 truncate text-sm text-st-text" title={rule.video.url}>
                {rule.video.name || rule.video.url.split("/").pop()}
              </span>
              <span className="text-xs tabular-nums text-st-subtle">{rule.video.durationMs ? secs(rule.video.durationMs) : "¿duración?"}</span>
            </div>
            <div className="flex flex-wrap items-start justify-center gap-3">
              <video src={rule.video.url} muted playsInline controls className="aspect-[9/16] h-64 w-auto rounded-md bg-black" />
              {rule.showCard ? (
                <CardPlacer
                  videoUrl={rule.video.url}
                  name={holder ?? "usuario"}
                  avatarUrl={holderAvatar}
                  king={seat === "king"}
                  at={rule.cardAt}
                  onCommit={(at) => onChange((r) => void (r.cardAt = at))}
                />
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex flex-col">
                  <span className="text-xs font-medium text-st-text">Letrero encima del video</span>
                  <span className="text-[11px] text-st-subtle">Su foto y su @. Apágalo si el video ya lo dice.</span>
                </span>
                <StudioSegmented<"on" | "off">
                  size="xs"
                  value={rule.showCard ? "on" : "off"}
                  options={[
                    { value: "on", label: "Sí" },
                    { value: "off", label: "No" },
                  ]}
                  onChange={(v) => onChange((r) => void (r.showCard = v === "on"))}
                />
              </div>
              {rule.showCard ? (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-xs text-st-subtle">Arrástralo en el recuadro o:</span>
                  {CARD_PRESETS.map((p) => (
                    <StudioButton key={p.label} size="xs" variant="ghost" onClick={() => onChange((r) => void (r.cardAt = { ...p.at }))}>
                      {p.label}
                    </StudioButton>
                  ))}
                </div>
              ) : null}
            </div>
            <label className="flex items-center gap-2 text-xs text-st-text">
              <input
                type="checkbox"
                checked={Boolean(rule.video.onlyFor)}
                disabled={!rule.video.onlyFor && !holder}
                onChange={(e) => {
                  const only = e.target.checked && holder ? handleKey(holder) : null;
                  onChange((r) => void (r.video && (r.video.onlyFor = only)));
                }}
              />
              Solo para @{rule.video.onlyFor ?? holder ?? "…"} (el video lleva su nombre; apagado = le sale a quien tenga este lugar)
            </label>
            {rule.video.onlyFor && holder && handleKey(holder) !== rule.video.onlyFor ? (
              <span className="text-xs text-st-warn-ink">
                Esta semana el lugar es de @{holder}: le sale la animación propia, no este video.
              </span>
            ) : null}
            {rule.video.onlyFor ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-st-text">
                <span>Si es otra persona, sale:</span>
                <StudioSegmented<RankLook>
                  size="xs"
                  value={rule.look}
                  options={[
                    { value: "ohara", label: seat === "king" ? "Corona dorada" : "Tarjeta Yonko" },
                    { value: "wanted", label: "Cartel WANTED" },
                  ]}
                  onChange={(v) => onChange((r) => void (r.look = v))}
                />
              </div>
            ) : null}
            <label className="flex items-center gap-2 text-xs text-st-text">
              <input type="checkbox" checked={rule.video.muted === true} onChange={(e) => onChange((r) => void (r.video && (r.video.muted = e.target.checked)))} />
              Sin sonido
            </label>
            <div className="flex flex-wrap gap-1.5">
              <StudioButton size="xs" onClick={() => file.current?.click()} disabled={busy}>
                <Upload className="h-3.5 w-3.5" /> Cambiar
              </StudioButton>
              <StudioButton size="xs" variant="ghost" onClick={() => onChange((r) => void (r.video = null))}>
                <Trash2 className="h-3.5 w-3.5" /> Quitar
              </StudioButton>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-full text-xs text-st-subtle">
              Sube el video. Mientras no haya, sale {rule.look === "wanted" ? "el cartel WANTED" : seat === "king" ? "la corona dorada" : "la tarjeta Yonko"}.
            </span>
            <StudioButton size="xs" onClick={() => file.current?.click()} disabled={busy}>
              <Upload className="h-3.5 w-3.5" /> {busy ? "Subiendo…" : "Subir video"}
            </StudioButton>
            <StudioButton size="xs" variant="ghost" onClick={() => setLinkOpen((o) => !o)}>
              <Link2 className="h-3.5 w-3.5" /> Pegar link
            </StudioButton>
          </div>
        )}
        {linkOpen && rule.useVideo && !rule.video ? (
          <form
            className="flex gap-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              const url = link.trim();
              if (!/^https?:\/\//i.test(url)) return onError("Pega un link que empiece con https://");
              await setVideo(url, null);
              setLink("");
              setLinkOpen(false);
            }}
          >
            <StudioInput controlSize="sm" placeholder="https://images.oharatcg.com/videos/…mp4" value={link} onChange={(e) => setLink(e.target.value)} />
            <StudioButton size="sm" type="submit" variant="primary" disabled={busy}>
              Usar
            </StudioButton>
          </form>
        ) : null}

        <StudioField label="Cada cuánto (por persona)">
          <div className="flex flex-wrap items-center gap-2">
            <StudioSegmented<RankRepeat>
              size="xs"
              value={rule.repeat}
              options={REPEAT_OPTIONS[trigger]}
              onChange={(v) => onChange((r) => void (r.repeat = v))}
            />
            {rule.repeat === "minutes" ? (
              <span className="flex items-center gap-1 text-xs text-st-subtle">
                <StudioInput
                  controlSize="sm"
                  type="number"
                  min={1}
                  max={240}
                  className="w-16"
                  value={rule.minutes}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n > 0) onChange((r) => void (r.minutes = Math.min(240, Math.round(n))));
                  }}
                />
                min
              </span>
            ) : null}
          </div>
        </StudioField>

        <div className="flex flex-wrap items-center gap-1.5">
          <StudioButton size="xs" variant="secondary" onClick={() => onTest("preview")}>
            <Play className="h-3.5 w-3.5" /> Probar
          </StudioButton>
          <StudioButton
            size="xs"
            onClick={() => onTest("obs")}
            disabled={onAir}
            title={onAir ? "Al aire: parecería que compró de verdad" : "Sale en el overlay de OBS"}
          >
            <Radio className="h-3.5 w-3.5" /> Probar en OBS
          </StudioButton>
          <span className="text-xs tabular-nums text-st-subtle">Dura {secs(duration)}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Carrera de la semana y lo que ya salió ───────────────────────────────

function RaceCard({ panel }: { panel: RankMomentsPanel }) {
  const rows = panel.race.rows;
  const leader = rows[0];
  const second = rows[1];
  return (
    <StudioCard>
      <StudioCardHeader
        icon={Trophy}
        title="Carrera de esta semana"
        description={`Del ${shortDate(panel.race.weekStart)} a hoy · solo tú lo ves · el lunes estos son el nuevo trono`}
      />
      {rows.length ? (
        <>
          {leader ? (
            <div className="border-b border-st-border-soft px-4 py-2.5 text-xs text-st-subtle">
              Si la semana terminara hoy, el nuevo Rey sería <b className="text-st-ink">@{leader.username}</b>
              {second ? (
                <>
                  {" "}
                  · le lleva <b className="tabular-nums text-st-ink">{mxn(leader.spentMxn - second.spentMxn)}</b> a @{second.username}
                </>
              ) : null}
            </div>
          ) : null}
          <ol className="divide-y divide-st-border-soft">
            {rows.map((row, i) => (
              <li key={row.username} className="flex items-center gap-3 px-4 py-2">
                <span className="w-5 text-right text-xs tabular-nums text-st-subtle">{i + 1}</span>
                <Avatar url={row.avatarUrl} name={row.username} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm text-st-ink">
                  @{row.username}
                  {i === 0 ? " 👑" : i < 5 ? " ⚔️" : ""}
                </span>
                {row.holder ? <StudioBadge tone="info">{row.holder === "king" ? "Rey actual" : `Yonko ${row.holder.slice(-1)} actual`}</StudioBadge> : null}
                <span className="text-sm tabular-nums text-st-text">{mxn(row.spentMxn)}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <StudioEmpty icon={Trophy} title="Nadie ha comprado esta semana todavía" />
      )}
    </StudioCard>
  );
}

function LogCard({ panel }: { panel: RankMomentsPanel }) {
  return (
    <StudioCard>
      <StudioCardHeader icon={History} title="Lo que ya salió" description="Los últimos 40 momentos (reales y pruebas)" />
      {panel.log.length ? (
        <ul className="max-h-[360px] divide-y divide-st-border-soft overflow-y-auto">
          {panel.log.map((entry) => (
            <li key={entry.id} className="flex items-center gap-2 px-4 py-2 text-sm">
              <span className="shrink-0">{entry.seat === "king" ? "👑" : "⚔️"}</span>
              <span className="min-w-0 flex-1 truncate text-st-text">
                @{entry.username} · <span className="text-st-subtle">{entry.trigger === "purchase" ? "compró" : "entró"}</span>
              </span>
              {entry.test ? <StudioBadge tone="neutral">{entry.test === "obs" ? "Prueba OBS" : "Prueba"}</StudioBadge> : null}
              {entry.video ? <Film className="h-3.5 w-3.5 shrink-0 text-st-subtle" /> : null}
              <span className="shrink-0 text-xs tabular-nums text-st-subtle">{timeAgo(entry.at)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <StudioEmpty icon={History} title="Todavía no sale ninguno" />
      )}
    </StudioCard>
  );
}

