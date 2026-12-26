"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Coins, Gamepad2, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { BODY_MAX, TITLE_MAX, cleanPushUrl, type PushAudience } from "@/lib/push/rules";
import type { PushOverview, PushPerson } from "@/lib/push/campaigns";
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
  StudioSelect,
  StudioStatStrip,
  StudioTable,
  StudioTextarea,
  STUDIO_TD,
  STUDIO_TH,
  STUDIO_TR,
} from "@/components/studio/ui";
import { pct, pushApi, pushPost, shortDate } from "@/components/studio/push/shared";
import { PeopleView, PersonPicker } from "@/components/studio/push/PushPeople";
import { AutoView } from "@/components/studio/push/PushAuto";

/**
 * Studio → Notificaciones (dueño 2026-12-24), tres pestañas:
 *   Mandar      = escribir un mensaje (todos, con cuenta, una persona o mis teléfonos) + historial con cuántas llegaron
 *                 al teléfono y cuántas abrieron (lib/push/campaigns.ts). El borrador se guarda solo en el navegador.
 *   Personas    = quién las tiene, sus teléfonos, qué le llegó y mandarle una prueba (PushPeople.tsx).
 *   Automáticas = recordatorio de Berries y «¿Te avisamos?» (PushAuto.tsx).
 */

type Draft = { title: string; body: string; titleEn: string; bodyEn: string; url: string; image: string; audience: PushAudience };
const EMPTY: Draft = { title: "", body: "", titleEn: "", bodyEn: "", url: "/", image: "", audience: "test" };
const DRAFT_KEY = "ohara-push-draft";

const PAGES: { value: string; label: string }[] = [
  { value: "/", label: "Portada" },
  { value: "/tienda", label: "Tienda" },
  { value: "/mystery", label: "Mystery (resultados)" },
  { value: "/perfil", label: "Mi perfil" },
  { value: "/canje", label: "Canje de Berries" },
  { value: "/card-list", label: "Cartas" },
  { value: "/lists", label: "Carpetas" },
  { value: "/compras", label: "Mis compras" },
];
const OTHER = "__other";

const AUDIENCE_LABEL: Record<string, string> = {
  all: "Todos",
  accounts: "Con cuenta",
  test: "Mis teléfonos",
  user: "Una persona",
  berries: "Berries",
  game: "Les toca jugar",
};

type View = "send" | "people" | "auto";

export default function PushStudioClient({ view }: { view: View }) {
  const [data, setData] = useState<PushOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await pushApi<PushOverview>());
      setLoadError(null);
    } catch (error) {
      setLoadError((error as Error).message);
    }
  }, []);

  useEffect(() => {
    if (view !== "people") void load();
  }, [load, view]);

  return (
    <StudioPage>
      <div className="flex flex-col gap-5">
        {loadError ? (
          <StudioBanner tone="danger" action={<StudioButton size="sm" onClick={() => void load()}>Reintentar</StudioButton>}>
            {loadError}
          </StudioBanner>
        ) : null}
        {data && !data.configured ? (
          <StudioBanner tone="warning">
            Faltan las llaves de notificaciones en Vercel: crea un par con <code className="font-mono">npm run pwa:vapid</code> y agrega{" "}
            <code className="font-mono">NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> y <code className="font-mono">VAPID_PRIVATE_KEY</code>. Hasta entonces nadie
            puede activarlas.
          </StudioBanner>
        ) : null}
        {view === "people" ? (
          <PeopleView />
        ) : view === "auto" ? (
          <AutoView data={data} onSaved={(settings) => setData((d) => (d ? { ...d, settings } : d))} />
        ) : (
          <SendView data={data} reload={load} />
        )}
      </div>
    </StudioPage>
  );
}

function SendView({ data, reload }: { data: PushOverview | null; reload: () => Promise<void> }) {
  const [person, setPerson] = useState<PushPerson | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [hydrated, setHydrated] = useState(false);
  const [otherPage, setOtherPage] = useState(false);
  const [showEn, setShowEn] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [preview, setPreview] = useState<"ios" | "android">("ios");
  const confirmTimer = useRef<number | null>(null);

  // Borrador: se guarda solo (sin botón «Guardar»).
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = { ...EMPTY, ...(JSON.parse(saved) as Partial<Draft>) };
        setDraft(parsed);
        setOtherPage(!PAGES.some((p) => p.value === parsed.url));
        setShowEn(Boolean(parsed.titleEn || parsed.bodyEn));
      }
    } catch {
      /* borrador roto: empezar de cero */
    }
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* nada */
    }
  }, [draft, hydrated]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setConfirming(false);
    setResult(null);
  };

  const urlOk = cleanPushUrl(draft.url) != null;
  const imageOk = !draft.image.trim() || /^https:\/\//i.test(draft.image.trim());
  const enHalf = Boolean(draft.titleEn.trim()) !== Boolean(draft.bodyEn.trim());
  const baseReady = Boolean(draft.title.trim() && draft.body.trim() && urlOk && imageOk && !enHalf);
  const personDevices = person ? person.devices.ios + person.devices.android + person.devices.desktop : 0;
  const count = draft.audience === "user" ? personDevices : data ? data.audiences[draft.audience] : 0;
  const ready = baseReady && (draft.audience !== "user" || Boolean(person));

  const doSend = async () => {
    setSending(true);
    setResult(null);
    try {
      const res = await pushPost<{ campaign: { sent: number; failed: number; removed: number } }>({
        op: "send",
        ...draft,
        userId: draft.audience === "user" ? person?.userId : undefined,
      });
      const { sent, failed, removed } = res.campaign;
      const extra = [failed ? `${failed} fallaron` : null, removed ? `${removed} ya no existían (se borraron)` : null].filter(Boolean).join(" · ");
      setResult({
        tone: "success",
        text: `Google/Apple la aceptaron para ${sent} ${sent === 1 ? "teléfono" : "teléfonos"}${extra ? ` · ${extra}` : ""}. En el historial ves cuántas llegan y se abren.`,
      });
      // Lo de prueba (o a una persona) se queda para mandarlo otra vez; lo de todos se limpia.
      if (draft.audience === "all" || draft.audience === "accounts") setDraft({ ...EMPTY, audience: "test" });
      void reload();
    } catch (error) {
      setResult({ tone: "danger", text: (error as Error).message });
    } finally {
      setSending(false);
      setConfirming(false);
    }
  };

  const onSend = () => {
    if (!ready || sending) return;
    if (draft.audience === "test" || draft.audience === "user") return void doSend();
    setConfirming(true);
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    confirmTimer.current = window.setTimeout(() => setConfirming(false), 12_000);
  };

  const stats = data?.stats;
  const health = data?.health;

  return (
      <div className="flex flex-col gap-5">
        <StudioStatStrip
          items={[
            { label: "Teléfonos", value: stats?.total ?? "—", sub: stats ? `${stats.standalone} en la app instalada` : undefined, tone: "gold" },
            { label: "Con cuenta", value: stats?.accounts ?? "—", sub: stats ? `${stats.berries} con Berries` : undefined },
            { label: "Novedades", value: stats?.news ?? "—", sub: stats ? `iPhone ${stats.ios} · Android ${stats.android} · Compu ${stats.desktop}` : undefined },
            {
              label: "Llegan al teléfono",
              value: health ? pct(health.received, health.sent) : "—",
              sub: health ? `${health.received} de ${health.sent} · 30 días` : undefined,
              tone: health && health.sent && health.received / health.sent < 0.7 ? "warn" : "ok",
            },
            { label: "Las abren", value: health ? pct(health.clicked, health.received) : "—", sub: health ? `${health.clicked} abiertas` : undefined },
            {
              label: "Fallaron",
              value: health ? health.failed + health.gone : "—",
              sub: health ? `${health.gone} teléfonos ya no existían` : undefined,
              tone: health && health.failed ? "warn" : undefined,
            },
          ]}
        />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <StudioCard>
            <StudioCardHeader icon={Send} title="Nuevo mensaje" description="El borrador se guarda solo" />
            <StudioCardBody className="flex flex-col gap-4">
              <StudioField label={`Título · ${draft.title.length}/${TITLE_MAX}`}>
                <StudioInput value={draft.title} maxLength={TITLE_MAX} onChange={(e) => set("title", e.target.value)} placeholder="¡Nuevo Mystery de OP13!" />
              </StudioField>
              <StudioField label={`Texto · ${draft.body.length}/${BODY_MAX}`}>
                <StudioTextarea
                  value={draft.body}
                  maxLength={BODY_MAX}
                  rows={3}
                  onChange={(e) => set("body", e.target.value)}
                  placeholder="Ya está a la venta: 120 sobres con 6 hits adentro. Entra antes de que se acaben."
                />
              </StudioField>

              {showEn ? (
                <div className="flex flex-col gap-4 rounded-st border border-st-border-soft bg-st-muted/40 p-3.5">
                  <StudioField label={`Título en inglés · ${draft.titleEn.length}/${TITLE_MAX}`} hint="A quien tiene la página en inglés. Si lo dejas vacío, le llega en español.">
                    <StudioInput value={draft.titleEn} maxLength={TITLE_MAX} onChange={(e) => set("titleEn", e.target.value)} />
                  </StudioField>
                  <StudioField label={`Texto en inglés · ${draft.bodyEn.length}/${BODY_MAX}`}>
                    <StudioTextarea value={draft.bodyEn} maxLength={BODY_MAX} rows={2} onChange={(e) => set("bodyEn", e.target.value)} />
                  </StudioField>
                  {enHalf ? <span className="text-xs font-medium text-st-warn-ink">Escribe el título y el texto en inglés, o deja los dos vacíos.</span> : null}
                </div>
              ) : (
                <StudioButton variant="ghost" size="sm" className="self-start" onClick={() => setShowEn(true)}>
                  + Versión en inglés (opcional)
                </StudioButton>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <StudioField label="Al tocarla abre">
                  <StudioSelect
                    value={otherPage ? OTHER : draft.url}
                    onChange={(e) => {
                      if (e.target.value === OTHER) {
                        setOtherPage(true);
                        set("url", "");
                      } else {
                        setOtherPage(false);
                        set("url", e.target.value);
                      }
                    }}
                  >
                    {PAGES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label} · {p.value}
                      </option>
                    ))}
                    <option value={OTHER}>Otra página…</option>
                  </StudioSelect>
                </StudioField>
                {otherPage ? (
                  <StudioField label="Página" hint={urlOk ? undefined : "Una página de Ohara: /lists/123 o https://www.oharatcg.com/…"}>
                    <StudioInput value={draft.url} onChange={(e) => set("url", e.target.value)} placeholder="/lists/123" />
                  </StudioField>
                ) : null}
              </div>
              <StudioField label="Imagen grande (opcional)" hint={imageOk ? "Solo Android y computadora; iPhone no la enseña." : "Debe ser un link https"}>
                <StudioInput value={draft.image} onChange={(e) => set("image", e.target.value)} placeholder="https://images.oharatcg.com/…" />
              </StudioField>

              <StudioField label="A quién">
                <StudioSegmented<PushAudience>
                  value={draft.audience}
                  onChange={(value) => set("audience", value)}
                  options={[
                    { value: "test", label: "Solo mis teléfonos", count: data?.audiences.test ?? null },
                    { value: "user", label: "Una persona" },
                    { value: "all", label: "Todos", count: data?.audiences.all ?? null },
                    { value: "accounts", label: "Con cuenta", count: data?.audiences.accounts ?? null },
                  ]}
                />
              </StudioField>
              {draft.audience === "user" ? (
                <StudioField label="¿A quién?" hint="Le llega a todos sus teléfonos, aunque tenga apagadas las Novedades. En Personas ves si le llegó.">
                  <PersonPicker
                    value={person}
                    onChange={(p) => {
                      setPerson(p);
                      setConfirming(false);
                      setResult(null);
                    }}
                  />
                </StudioField>
              ) : null}

              {result ? <StudioBanner tone={result.tone}>{result.text}</StudioBanner> : null}

              {confirming ? (
                <StudioBanner
                  tone="warning"
                  action={
                    <div className="flex gap-1.5">
                      <StudioButton size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                        Cancelar
                      </StudioButton>
                      <StudioButton size="sm" variant="primary" disabled={sending} onClick={() => void doSend()}>
                        {sending ? "Mandando…" : "Sí, mandar"}
                      </StudioButton>
                    </div>
                  }
                >
                  Llega a {count} {count === 1 ? "teléfono" : "teléfonos"} y no se puede deshacer.
                </StudioBanner>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <StudioButton variant="primary" size="lg" disabled={!ready || sending || !data?.configured || !count} onClick={onSend}>
                    <Send className="h-4 w-4" />
                    {sending
                      ? "Mandando…"
                      : draft.audience === "test"
                        ? `Probar en mis teléfonos (${count})`
                        : draft.audience === "user"
                          ? person
                            ? `Mandar a ${person.palmstreet ? `@${person.palmstreet}` : person.name} (${count} ${count === 1 ? "teléfono" : "teléfonos"})`
                            : "Elige a la persona"
                          : `Mandar a ${count} ${count === 1 ? "teléfono" : "teléfonos"}`}
                  </StudioButton>
                  {draft.audience === "test" && data && !count ? (
                    <span className="text-xs text-st-subtle">Activa las notificaciones en tu perfil (en tu celular) para probar.</span>
                  ) : null}
                </div>
              )}
            </StudioCardBody>
          </StudioCard>

          <StudioCard className="self-start">
            <StudioCardHeader
              title="Así se ve"
              actions={
                <StudioSegmented<"ios" | "android">
                  size="xs"
                  value={preview}
                  onChange={setPreview}
                  options={[
                    { value: "ios", label: "iPhone" },
                    { value: "android", label: "Android" },
                  ]}
                />
              }
            />
            <StudioCardBody>
              <NotificationPreview kind={preview} title={draft.title} body={draft.body} image={imageOk ? draft.image.trim() : ""} />
              <p className="mt-3 text-xs text-st-subtle">
                En iPhone solo les llega a quien tiene la app instalada (iOS 16.4 o más nuevo). Si no la abren, la notificación se descarta en 24 h.
              </p>
            </StudioCardBody>
          </StudioCard>
        </div>

        <History data={data} />
      </div>
  );
}

function NotificationPreview({ kind, title, body, image }: { kind: "ios" | "android"; title: string; body: string; image: string }) {
  const shownTitle = title.trim() || "Título";
  const shownBody = body.trim() || "Texto de la notificación";
  return (
    <div className="rounded-st-lg bg-st-muted p-3">
      <div className={cn("flex gap-3 border border-st-border-soft bg-st-surface p-3 shadow-st-xs", kind === "ios" ? "rounded-[18px]" : "rounded-[14px]")}>
        <Image src="/icons/apple-touch-icon-180x180.png" alt="" width={36} height={36} className={cn("h-9 w-9 shrink-0", kind === "ios" ? "rounded-[9px]" : "rounded-full")} />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 text-[11px] text-st-subtle">
            <span className="font-semibold uppercase tracking-wide">{kind === "ios" ? "Ohara TCG" : "Ohara TCG · oharatcg.com"}</span>
            <span>ahora</span>
          </div>
          <span className="truncate text-[14px] font-semibold text-st-ink">{shownTitle}</span>
          <span className={cn("text-[13px] text-st-text", kind === "ios" ? "line-clamp-4" : "line-clamp-2")}>{shownBody}</span>
          {kind === "android" && image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="mt-2 max-h-40 w-full rounded-st object-cover" />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function History({ data }: { data: PushOverview | null }) {
  const rows = data?.campaigns ?? null;
  const total = useMemo(() => rows?.length ?? 0, [rows]);
  if (!rows) {
    return (
      <StudioCard>
        <div className="h-40 animate-pulse bg-st-muted/50" />
      </StudioCard>
    );
  }
  if (!total) {
    return (
      <StudioCard>
        <StudioEmpty icon={Bell} title="Todavía no se ha mandado nada" description="Aquí sale cada mensaje con cuántos llegaron y cuántos lo abrieron." />
      </StudioCard>
    );
  }
  return (
    <StudioTable minWidth={860}>
      <thead>
        <tr>
          <th className={STUDIO_TH}>Cuándo</th>
          <th className={STUDIO_TH}>Mensaje</th>
          <th className={STUDIO_TH}>A quién</th>
          <th className={cn(STUDIO_TH, "text-right")} title="Google/Apple la aceptaron">Mandadas</th>
          <th className={cn(STUDIO_TH, "text-right")} title="El teléfono avisó que le llegó">Llegaron</th>
          <th className={cn(STUDIO_TH, "text-right")}>La abrieron</th>
          <th className={cn(STUDIO_TH, "text-right")}>Fallaron</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className={STUDIO_TR}>
            <td className={cn(STUDIO_TD, "whitespace-nowrap tabular-nums text-st-subtle")}>{shortDate(row.createdAt)}</td>
            <td className={STUDIO_TD}>
              <div className="flex min-w-0 max-w-[420px] flex-col">
                <span className="flex items-center gap-1.5 font-semibold text-st-ink">
                  {row.kind === "berries" ? <Coins className="h-3.5 w-3.5 shrink-0 text-st-gold-ink" /> : row.kind === "game" ? <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-st-subtle" /> : null}
                  <span className="truncate">{row.title}</span>
                </span>
                <span className="truncate text-st-subtle">{row.kind === "berries" && row.audience === "berries" ? "Automático · a cada quien su cuenta de Berries" : row.body}</span>
              </div>
            </td>
            <td className={STUDIO_TD}>
              <StudioBadge tone={row.audience === "test" ? "neutral" : row.kind === "berries" ? "gold" : "info"}>
                {row.audience === "user" && row.targetName ? row.targetName : AUDIENCE_LABEL[row.audience] ?? row.audience}
              </StudioBadge>
              {row.status === "failed" ? <StudioBadge tone="danger" className="ml-1.5">Falló</StudioBadge> : null}
              {row.status === "sending" ? <StudioBadge tone="warning" className="ml-1.5">Mandando</StudioBadge> : null}
            </td>
            <td className={cn(STUDIO_TD, "text-right tabular-nums")}>
              {row.sent}
              <span className="text-st-subtle"> / {row.targeted}</span>
            </td>
            <td className={cn(STUDIO_TD, "text-right tabular-nums")}>
              {row.received}
              <span className="text-st-subtle"> · {pct(row.received, row.sent)}</span>
            </td>
            <td className={cn(STUDIO_TD, "text-right tabular-nums")}>
              {row.clicked}
              <span className="text-st-subtle"> · {pct(row.clicked, row.received)}</span>
            </td>
            <td className={cn(STUDIO_TD, "text-right tabular-nums", row.failed ? "text-st-warn-ink" : "text-st-subtle")}>
              {row.failed + row.removed || "—"}
            </td>
          </tr>
        ))}
      </tbody>
    </StudioTable>
  );
}
