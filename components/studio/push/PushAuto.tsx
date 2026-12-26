"use client";

import { useEffect, useRef, useState } from "react";
import { BellRing, Coins, Gamepad2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { berryReminder, normalizePushSettings, type PushSettings } from "@/lib/push/rules";
import type { PushOverview } from "@/lib/push/campaigns";
import {
  StudioBanner,
  StudioCard,
  StudioCardBody,
  StudioCardHeader,
  StudioField,
  StudioInput,
  StudioSegmented,
  StudioSelect,
  StudioTable,
  STUDIO_TD,
  STUDIO_TH,
  STUDIO_TR,
} from "@/components/studio/ui";
import { pct, pushPost, shortDate } from "@/components/studio/push/shared";

/**
 * Studio → Notificaciones → Automáticas: el recordatorio de Berries (prendido, horario de CADA quien, urgentes, si
 * cuenta el diario, mínimo), «¡Te toca!» de los juegos y el aviso «¿Te avisamos?» de la app instalada. Se guarda solo (sin botón «Guardar»).
 */

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hourLabel = (h: number, min = "00") => `${h % 12 === 0 ? 12 : h % 12}:${min} ${h < 12 ? "am" : "pm"}`;

const SAMPLE_NOW = Date.parse("2026-12-24T12:00:00Z");
const SAMPLE = {
  normal: { linked: true, total: 25, items: [{ kind: "lives" as const, amount: 20, count: 2, until: new Date(SAMPLE_NOW + 40 * 3600e3).toISOString() }, { kind: "daily" as const, amount: 5 }] },
  urgent: { linked: true, total: 10, items: [{ kind: "lives" as const, amount: 10, count: 1, until: new Date(SAMPLE_NOW + 5 * 3600e3).toISOString() }] },
};

export function AutoView({ data, onSaved }: { data: PushOverview | null; onSaved: (settings: PushSettings) => void }) {
  const [settings, setSettings] = useState<PushSettings | null>(data?.settings ?? null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const timer = useRef<number | null>(null);
  const pending = useRef<Partial<PushSettings> | null>(null);

  useEffect(() => {
    if (data && !settings) setSettings(data.settings);
  }, [data, settings]);

  if (!settings) {
    return (
      <StudioCard>
        <div className="h-60 animate-pulse bg-st-muted/50" />
      </StudioCard>
    );
  }

  const change = <K extends keyof PushSettings>(group: K, patch: Partial<PushSettings[K]>) => {
    const next = normalizePushSettings({ ...settings, [group]: { ...settings[group], ...patch } });
    setSettings(next);
    pending.current = next;
    setState("saving");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      try {
        const res = await pushPost<{ settings: PushSettings }>({ op: "settings", ...pending.current });
        onSaved(res.settings);
        setState("saved");
      } catch {
        setState("error");
      }
    }, 500);
  };

  const b = settings.berries;
  const p = settings.prompt;
  const normal = berryReminder(SAMPLE.normal, b.from, SAMPLE_NOW, "es", b, true);
  const urgent = b.urgentHours > 0 ? berryReminder(SAMPLE.urgent, b.urgentFrom, SAMPLE_NOW, "es", b, true) : null;
  const runs = (data?.campaigns ?? []).filter((c) => c.kind === "berries" && c.audience === "berries").slice(0, 10);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-end text-xs text-st-subtle" aria-live="polite">
        {state === "saving" ? "Guardando…" : state === "saved" ? "Guardado" : state === "error" ? <span className="text-st-live-ink">No se guardó: revisa tu internet</span> : null}
      </div>

      <StudioCard>
        <StudioCardHeader
          icon={Coins}
          title="Berries por reclamar"
          description="Recordatorio a quien tiene cuenta, Palmstreet vinculado y Berries prendido. Máximo una al día por persona."
          actions={
            <StudioSegmented<"on" | "off">
              size="xs"
              value={b.enabled ? "on" : "off"}
              onChange={(v) => change("berries", { enabled: v === "on" })}
              options={[
                { value: "on", label: "Prendido" },
                { value: "off", label: "Apagado" },
              ]}
            />
          }
        />
        <StudioCardBody className={cn("flex flex-col gap-5", !b.enabled && "opacity-60")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <StudioField label="Horario (la hora de cada quien)" hint="Sale en la primera hora de esta ventana en que tenga algo por reclamar.">
              <div className="flex items-center gap-2">
                <StudioSelect value={b.from} onChange={(e) => change("berries", { from: Number(e.target.value) })}>
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {hourLabel(h)}
                    </option>
                  ))}
                </StudioSelect>
                <span className="text-sm text-st-subtle">a</span>
                <StudioSelect value={b.to} onChange={(e) => change("berries", { to: Number(e.target.value) })}>
                  {HOURS.filter((h) => h >= b.from).map((h) => (
                    <option key={h} value={h}>
                      {hourLabel(h, "59")}
                    </option>
                  ))}
                </StudioSelect>
              </div>
            </StudioField>
            <StudioField label="Mínimo para avisar" hint="Si tiene menos Berries por reclamar, no se le avisa.">
              <div className="flex items-center gap-2">
                <StudioInput type="number" min={1} value={b.minTotal} onChange={(e) => change("berries", { minTotal: Number(e.target.value) })} className="max-w-[120px]" />
                <span className="text-sm text-st-subtle">฿</span>
              </div>
            </StudioField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <StudioField label="Urgente: sus lives se pierden en menos de" hint="Los lives se pierden 48 h después de terminar. El urgente sale desde temprano.">
              <div className="flex items-center gap-2">
                <StudioSelect value={b.urgentHours} onChange={(e) => change("berries", { urgentHours: Number(e.target.value) })}>
                  <option value={0}>No mandar urgentes</option>
                  {[6, 12, 24].map((h) => (
                    <option key={h} value={h}>
                      {h} horas
                    </option>
                  ))}
                </StudioSelect>
                {b.urgentHours > 0 ? (
                  <>
                    <span className="whitespace-nowrap text-sm text-st-subtle">desde las</span>
                    <StudioSelect value={b.urgentFrom} onChange={(e) => change("berries", { urgentFrom: Number(e.target.value) })}>
                      {HOURS.filter((h) => h >= 6 && h <= 14).map((h) => (
                        <option key={h} value={h}>
                          {hourLabel(h)}
                        </option>
                      ))}
                    </StudioSelect>
                  </>
                ) : null}
              </div>
            </StudioField>
            <StudioField label="El +5 diario, ¿cuenta solo?" hint="Si no, el diario solo se menciona cuando hay otra cosa por reclamar.">
              <StudioSegmented<"yes" | "no">
                value={b.countDaily ? "yes" : "no"}
                onChange={(v) => change("berries", { countDaily: v === "yes" })}
                options={[
                  { value: "yes", label: "Sí, avisa también por el diario" },
                  { value: "no", label: "No, solo junto a otras cosas" },
                ]}
              />
            </StudioField>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-medium text-st-text">Así se lee (ejemplo)</span>
            <div className="grid gap-2 sm:grid-cols-2">
              {[normal ? { tag: "Normal", ...normal } : null, urgent ? { tag: "Urgente", ...urgent } : null].filter(Boolean).map((m) => (
                <div key={m!.tag} className="flex flex-col gap-0.5 rounded-st border border-st-border-soft bg-st-muted/40 px-3 py-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-st-subtle">{m!.tag}</span>
                  <span className="text-sm font-semibold text-st-ink">{m!.title}</span>
                  <span className="text-[13px] text-st-text">{m!.body}</span>
                </div>
              ))}
            </div>
          </div>
        </StudioCardBody>
      </StudioCard>

      {runs.length ? (
        <StudioTable minWidth={560}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>Recordatorio automático</th>
              <th className={cn(STUDIO_TH, "text-right")}>Teléfonos</th>
              <th className={cn(STUDIO_TH, "text-right")}>Llegaron</th>
              <th className={cn(STUDIO_TH, "text-right")}>La abrieron</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.id} className={STUDIO_TR}>
                <td className={cn(STUDIO_TD, "tabular-nums")}>{shortDate(r.createdAt)}</td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>{r.targeted}</td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>
                  {r.received} <span className="text-st-subtle">· {pct(r.received, r.sent)}</span>
                </td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>
                  {r.clicked} <span className="text-st-subtle">· {pct(r.clicked, r.received)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      ) : (
        <StudioBanner tone="neutral">Cuando salga el primer recordatorio automático, aquí verás a cuántos les llegó y cuántos lo abrieron.</StudioBanner>
      )}

      <StudioCard>
        <StudioCardHeader
          icon={Gamepad2}
          title="«¡Te toca!» en los juegos"
          description="Al darles acceso a una tanda, a quien tenga notificaciones. Al tocarla se abre Juegos para entrar."
          actions={
            <StudioSegmented<"on" | "off">
              size="xs"
              value={settings.game.enabled ? "on" : "off"}
              onChange={(v) => change("game", { enabled: v === "on" })}
              options={[
                { value: "on", label: "Prendido" },
                { value: "off", label: "Apagado" },
              ]}
            />
          }
        />
      </StudioCard>

      <StudioCard>
        <StudioCardHeader
          icon={BellRing}
          title="«¿Te avisamos?»"
          description="La ventanita con el botón «Sí, avísame» que sale sola. El permiso del navegador solo se pide al tocar el botón."
          actions={
            <StudioSegmented<"on" | "off">
              size="xs"
              value={p.enabled ? "on" : "off"}
              onChange={(v) => change("prompt", { enabled: v === "on" })}
              options={[
                { value: "on", label: "Prendido" },
                { value: "off", label: "Apagado" },
              ]}
            />
          }
        />
        <StudioCardBody className={cn("flex flex-col gap-4", !p.enabled && "opacity-60")}>
          <StudioField label="Dónde sale" hint="En la app instalada, a todos. En el navegador, solo a quien ya vino antes o tiene cuenta (no a quien llega por primera vez). En iPhone solo en la app instalada.">
            <StudioSegmented<"all" | "app">
              value={p.where}
              onChange={(v) => change("prompt", { where: v })}
              options={[
                { value: "all", label: "Al entrar a la página" },
                { value: "app", label: "Solo en la app instalada" },
              ]}
            />
          </StudioField>
          <StudioField label="Cuándo sale" hint="Tiempo con la página a la vista (no cuenta si está en segundo plano).">
            <StudioSelect value={p.waitSec} onChange={(e) => change("prompt", { waitSec: Number(e.target.value) })} className="max-w-[220px]">
              {[3, 10, 15, 30, 60, 120, 300].map((s) => (
                <option key={s} value={s}>
                  {s === 3 ? "Al entrar (3 segundos)" : s < 60 ? `${s} segundos` : `${s / 60} ${s === 60 ? "minuto" : "minutos"}`}
                </option>
              ))}
            </StudioSelect>
          </StudioField>
          <p className="text-xs text-st-subtle">
            Siempre: una vez por visita (y si ya salió el aviso de instalar, espera a otra visita), nunca encima de otra ventana ni en el pago. Si dice «Ahora no» no vuelve a salir en 7 días, luego en 30, y a la
            tercera ya no sale solo (sigue en el menú y en su perfil). Apagado, solo se activan desde el menú y el perfil.
          </p>
        </StudioCardBody>
      </StudioCard>
    </div>
  );
}
