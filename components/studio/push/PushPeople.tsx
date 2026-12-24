"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Coins, Send, Users, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { cn } from "@/lib/utils";
import { BODY_MAX, TITLE_MAX } from "@/lib/push/rules";
import type { PushPerson, PushPersonDetail } from "@/lib/push/campaigns";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioEmpty,
  StudioField,
  StudioIconButton,
  StudioInput,
  StudioSearchInput,
  StudioTable,
  StudioTextarea,
  STUDIO_TD,
  STUDIO_TH,
  STUDIO_TR,
} from "@/components/studio/ui";
import { DEVICE_LABEL, DeliveryBadge, DeviceIcon, ago, pct, pushApi, pushPost, shortDate } from "@/components/studio/push/shared";

/**
 * Studio → Notificaciones → Personas: quién las tiene activadas (con cuenta), en qué teléfonos, cuántas le llegan y
 * abre, y su ficha con TODO lo que le llegó + mandarle una prueba y ver en vivo si le llega.
 */

type PeopleResponse = { people: PushPerson[]; anonymous: number };

export function usePeople(query: string) {
  const [data, setData] = useState<PeopleResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(() => {
      pushApi<PeopleResponse>(`?view=people&q=${encodeURIComponent(query)}`)
        .then((res) => {
          if (!cancelled) {
            setData(res);
            setError(null);
          }
        })
        .catch((e: Error) => !cancelled && setError(e.message));
    }, query ? 250 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [query]);
  return { data, error };
}

function Avatar({ src, name, size = 32 }: { src: string | null; name: string; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="flex shrink-0 items-center justify-center rounded-full bg-st-muted text-xs font-semibold text-st-subtle" style={{ width: size, height: size }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function Devices({ devices }: { devices: PushPerson["devices"] }) {
  const parts = (["ios", "android", "desktop"] as const).filter((k) => devices[k] > 0);
  return (
    <span className="flex flex-wrap gap-1.5">
      {parts.map((k) => (
        <StudioBadge key={k}>
          <DeviceIcon device={k} className="h-3 w-3" />
          {DEVICE_LABEL[k]}
          {devices[k] > 1 ? ` ×${devices[k]}` : ""}
        </StudioBadge>
      ))}
    </span>
  );
}

export function PeopleView() {
  const [query, setQuery] = useState("");
  const { data, error } = usePeople(query);
  const [openId, setOpenId] = useState<number | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <StudioSearchInput value={query} onChange={setQuery} placeholder="Nombre, correo o @ de Palmstreet" containerClassName="w-full max-w-md" />
        {data ? (
          <span className="text-xs text-st-subtle">
            {data.people.length} {data.people.length === 1 ? "persona" : "personas"} con cuenta
            {data.anonymous ? ` · ${data.anonymous} ${data.anonymous === 1 ? "teléfono" : "teléfonos"} sin cuenta (no se pueden elegir)` : ""}
          </span>
        ) : null}
      </div>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {!data ? (
        <StudioCard>
          <div className="h-40 animate-pulse bg-st-muted/50" />
        </StudioCard>
      ) : !data.people.length ? (
        <StudioCard>
          <StudioEmpty
            icon={Users}
            title={query ? "Nadie con esa búsqueda" : "Nadie con cuenta las ha activado todavía"}
            description="Aquí sale cada persona que activó las notificaciones con su sesión iniciada."
          />
        </StudioCard>
      ) : (
        <StudioTable minWidth={900}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>Persona</th>
              <th className={STUDIO_TH}>Teléfonos</th>
              <th className={STUDIO_TH}>Recibe</th>
              <th className={cn(STUDIO_TH, "text-right")}>Llegan · 30 días</th>
              <th className={cn(STUDIO_TH, "text-right")}>Las abre</th>
              <th className={STUDIO_TH}>Última</th>
            </tr>
          </thead>
          <tbody>
            {data.people.map((p) => (
              <tr key={p.userId} className={cn(STUDIO_TR, "cursor-pointer")} onClick={() => setOpenId(p.userId)}>
                <td className={STUDIO_TD}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar src={p.avatar} name={p.name} />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold text-st-ink">{p.palmstreet ? `@${p.palmstreet}` : p.name}</span>
                      <span className="truncate text-xs text-st-subtle">{p.palmstreet ? `${p.name} · ${p.email}` : p.email}</span>
                    </div>
                  </div>
                </td>
                <td className={STUDIO_TD}>
                  <div className="flex flex-col gap-1">
                    <Devices devices={p.devices} />
                    {p.installed ? <span className="text-[11px] text-st-subtle">Con la app instalada</span> : null}
                  </div>
                </td>
                <td className={STUDIO_TD}>
                  <span className="flex flex-wrap gap-1.5">
                    {p.news ? <StudioBadge tone="info">Novedades</StudioBadge> : null}
                    {p.berries ? <StudioBadge tone="gold">Berries</StudioBadge> : null}
                    {!p.news && !p.berries ? <span className="text-xs text-st-subtle">Nada</span> : null}
                  </span>
                </td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>
                  {p.received}
                  <span className="text-st-subtle"> / {p.sent} · {pct(p.received, p.sent)}</span>
                </td>
                <td className={cn(STUDIO_TD, "text-right tabular-nums")}>
                  {p.clicked}
                  <span className="text-st-subtle"> · {pct(p.clicked, p.received)}</span>
                </td>
                <td className={cn(STUDIO_TD, "whitespace-nowrap text-st-subtle")}>{ago(p.lastSentAt)}</td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      )}
      {openId ? <PersonDrawer userId={openId} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

/** Elegir a UNA persona (para «A quién → Una persona» de Mandar). */
export function PersonPicker({ value, onChange }: { value: PushPerson | null; onChange: (person: PushPerson | null) => void }) {
  const [query, setQuery] = useState("");
  const { data } = usePeople(query);
  if (value) {
    return (
      <div className="flex items-center gap-2.5 rounded-st border border-st-gold bg-st-gold-soft/40 px-3 py-2">
        <Avatar src={value.avatar} name={value.name} size={28} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold text-st-ink">{value.palmstreet ? `@${value.palmstreet}` : value.name}</span>
          <span className="truncate text-xs text-st-subtle">
            {[value.devices.ios ? "iPhone" : null, value.devices.android ? "Android" : null, value.devices.desktop ? "Computadora" : null].filter(Boolean).join(" · ")}
          </span>
        </div>
        <StudioIconButton label="Elegir otra persona" onClick={() => onChange(null)}>
          <X className="h-4 w-4" />
        </StudioIconButton>
      </div>
    );
  }
  const people = data?.people.slice(0, 8) ?? [];
  return (
    <div className="flex flex-col gap-1.5">
      <StudioSearchInput value={query} onChange={setQuery} placeholder="Busca por nombre, correo o @ de Palmstreet" />
      <div className="flex max-h-64 flex-col overflow-y-auto rounded-st border border-st-border-soft">
        {!data ? (
          <span className="px-3 py-2.5 text-xs text-st-subtle">Buscando…</span>
        ) : !people.length ? (
          <span className="px-3 py-2.5 text-xs text-st-subtle">{query ? "Nadie con esa búsqueda tiene notificaciones" : "Nadie con cuenta las ha activado todavía"}</span>
        ) : (
          people.map((p) => (
            <button
              key={p.userId}
              type="button"
              onClick={() => onChange(p)}
              className="flex items-center gap-2.5 border-b border-st-border-soft px-3 py-2 text-left last:border-b-0 hover:bg-st-hover"
            >
              <Avatar src={p.avatar} name={p.name} size={26} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-st-ink">{p.palmstreet ? `@${p.palmstreet}` : p.name}</span>
                <span className="truncate text-xs text-st-subtle">{p.email}</span>
              </span>
              <Devices devices={p.devices} />
            </button>
          ))
        )}
      </div>
    </div>
  );
}

const TEST_TITLE = "Prueba de Ohara 👋";
const TEST_BODY = "Si ves esto, las notificaciones te llegan bien. Tócala para abrir tu perfil.";
/** Después de mandar, se revisa cada 3 s por 1 min para ver en vivo si llegó y si la abrió. */
const WATCH_MS = 60_000;

export function PersonDrawer({ userId, onClose }: { userId: number; onClose: () => void }) {
  const [detail, setDetail] = useState<PushPersonDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(TEST_TITLE);
  const [body, setBody] = useState(TEST_BODY);
  const [busy, setBusy] = useState<"test" | "berries" | null>(null);
  const [result, setResult] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [watchUntil, setWatchUntil] = useState(0);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await pushApi<PushPersonDetail>(`?view=person&userId=${userId}`);
      if (mounted.current) {
        setDetail(res);
        setError(null);
      }
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    }
  }, [userId]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  useEffect(() => {
    if (!watchUntil) return;
    const t = window.setInterval(() => {
      if (Date.now() > watchUntil) {
        window.clearInterval(t);
        setWatchUntil(0);
        return;
      }
      void load();
    }, 3000);
    return () => window.clearInterval(t);
  }, [watchUntil, load]);

  const send = async (kind: "test" | "berries") => {
    setBusy(kind);
    setResult(null);
    try {
      const res = await pushPost<{ campaign: { sent: number; failed: number; removed: number } }>(
        kind === "test" ? { op: "send", audience: "user", userId, title, body, url: "/perfil" } : { op: "berry_test", userId },
      );
      const { sent, failed, removed } = res.campaign;
      setResult({
        tone: sent ? "success" : "danger",
        text: `Aceptada para ${sent} de ${sent + failed + removed} ${sent + failed + removed === 1 ? "teléfono" : "teléfonos"}${failed ? ` · ${failed} fallaron` : ""}${removed ? ` · ${removed} ya no existían` : ""}. Abajo ves si llega.`,
      });
      setWatchUntil(Date.now() + WATCH_MS);
      void load();
    } catch (e) {
      setResult({ tone: "danger", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const person = detail?.person;
  return (
    <BaseDrawer isOpen onClose={onClose} desktopModal desktopMaxWidth="max-w-3xl" maxHeight="92vh">
      <div className="flex max-h-[calc(92dvh-2.25rem)] flex-col md:max-h-[calc(88vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-st-border-soft px-5 pb-3 pt-2">
          <div className="flex min-w-0 items-center gap-3">
            {person ? <Avatar src={person.avatar} name={person.name} size={40} /> : <span className="h-10 w-10 rounded-full bg-st-muted" />}
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-[15px] font-semibold text-st-ink">{person ? (person.palmstreet ? `@${person.palmstreet}` : person.name) : "…"}</span>
              <span className="truncate text-xs text-st-subtle">{person ? `${person.name} · ${person.email}` : ""}</span>
            </div>
          </div>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}

          <section className="flex flex-col gap-2">
            <h3 className="text-[13px] font-semibold text-st-ink">Sus teléfonos</h3>
            {!detail ? (
              <div className="h-16 animate-pulse rounded-st bg-st-muted/50" />
            ) : !detail.devices.length ? (
              <span className="text-sm text-st-subtle">Ya no tiene teléfonos con notificaciones (las apagó o quitó el permiso).</span>
            ) : (
              detail.devices.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-st border border-st-border-soft px-3 py-2.5">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-st-ink">
                    <DeviceIcon device={d.device} />
                    {DEVICE_LABEL[d.device ?? "desktop"] ?? "Teléfono"}
                  </span>
                  <span className="text-xs text-st-subtle">{d.standalone ? "App instalada" : "Navegador"}</span>
                  <span className="flex gap-1">
                    {d.news ? <StudioBadge tone="info">Novedades</StudioBadge> : null}
                    {d.berries ? <StudioBadge tone="gold">Berries</StudioBadge> : null}
                  </span>
                  <span className="text-xs text-st-subtle">Activada {ago(d.createdAt)}</span>
                  <span className="ml-auto text-xs tabular-nums text-st-text">
                    Llegaron {d.received}/{d.sent} · abrió {d.clicked}
                    {d.failCount ? <span className="text-st-warn-ink"> · {d.failCount} fallos seguidos</span> : null}
                  </span>
                </div>
              ))
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-st-lg border border-st-border bg-st-surface p-4">
            <h3 className="flex items-center gap-2 text-[13px] font-semibold text-st-ink">
              <BellRing className="h-4 w-4 text-st-subtle" />
              Mandarle una notificación
            </h3>
            <StudioField label={`Título · ${title.length}/${TITLE_MAX}`}>
              <StudioInput value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
            </StudioField>
            <StudioField label={`Texto · ${body.length}/${BODY_MAX}`}>
              <StudioTextarea value={body} maxLength={BODY_MAX} rows={2} onChange={(e) => setBody(e.target.value)} />
            </StudioField>
            <div className="flex flex-wrap items-center gap-2">
              <StudioButton variant="primary" disabled={busy != null || !detail?.devices.length || !title.trim() || !body.trim()} onClick={() => void send("test")}>
                <Send className="h-4 w-4" />
                {busy === "test" ? "Mandando…" : "Mandar"}
              </StudioButton>
              <StudioButton
                variant="secondary"
                disabled={busy != null || !detail?.devices.length || !detail?.berries.preview}
                onClick={() => void send("berries")}
                title={detail?.berries.preview ? `${detail.berries.preview.title} — ${detail.berries.preview.body}` : undefined}
              >
                <Coins className="h-4 w-4" />
                {busy === "berries" ? "Mandando…" : "Probar su recordatorio de Berries"}
              </StudioButton>
              {detail && !detail.berries.preview ? (
                <span className="text-xs text-st-subtle">{detail.berries.linked ? "Ahorita no tiene Berries por reclamar." : "No ha vinculado su Palmstreet."}</span>
              ) : null}
            </div>
            {detail?.berries.preview ? (
              <p className="text-xs text-st-subtle">
                Su recordatorio de ahorita: <span className="font-medium text-st-text">{detail.berries.preview.title}</span> — {detail.berries.preview.body}
              </p>
            ) : null}
            {result ? <StudioBanner tone={result.tone}>{result.text}</StudioBanner> : null}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 text-[13px] font-semibold text-st-ink">
              Lo que le ha llegado
              {watchUntil ? <span className="text-xs font-normal text-st-subtle">· revisando en vivo…</span> : null}
            </h3>
            {!detail ? (
              <div className="h-24 animate-pulse rounded-st bg-st-muted/50" />
            ) : !detail.deliveries.length ? (
              <span className="text-sm text-st-subtle">Todavía no se le ha mandado nada.</span>
            ) : (
              <StudioTable minWidth={600}>
                <thead>
                  <tr>
                    <th className={STUDIO_TH}>Cuándo</th>
                    <th className={STUDIO_TH}>Notificación</th>
                    <th className={STUDIO_TH}>Teléfono</th>
                    <th className={STUDIO_TH}>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.deliveries.map((d) => (
                    <tr key={d.id} className={STUDIO_TR}>
                      <td className={cn(STUDIO_TD, "whitespace-nowrap tabular-nums text-st-subtle")}>{shortDate(d.createdAt)}</td>
                      <td className={STUDIO_TD}>
                        <span className="flex min-w-0 items-center gap-1.5">
                          {d.kind === "berries" ? <Coins className="h-3.5 w-3.5 shrink-0 text-st-gold-ink" /> : null}
                          <span className="truncate">{d.title}</span>
                        </span>
                      </td>
                      <td className={cn(STUDIO_TD, "whitespace-nowrap text-st-subtle")}>
                        <span className="flex items-center gap-1.5">
                          <DeviceIcon device={d.device} />
                          {DEVICE_LABEL[d.device ?? "desktop"] ?? "—"}
                        </span>
                      </td>
                      <td className={STUDIO_TD}>
                        <DeliveryBadge delivery={d} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StudioTable>
            )}
            <p className="text-xs text-st-subtle">
              <b className="font-semibold">Llegó</b> = el teléfono avisó que la recibió. <b className="font-semibold">Sin confirmar</b> = Google o Apple la
              aceptaron pero el teléfono no avisó (apagado, sin internet o ahorro de batería). <b className="font-semibold">Ya no existe</b> = quitó el
              permiso o borró la app.
            </p>
          </section>
        </div>
      </div>
    </BaseDrawer>
  );
}
