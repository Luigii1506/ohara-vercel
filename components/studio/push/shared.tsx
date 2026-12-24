"use client";

import { SHOP_TZ } from "@/lib/time/shopZone";
import { Laptop, Smartphone } from "lucide-react";
import { StudioBadge, type StudioTone } from "@/components/studio/ui";

/** Piezas compartidas de Studio → Notificaciones. */

export async function pushApi<T>(query = "", init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/admin/push${query}`, { cache: "no-store", ...init });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error || "Algo falló");
  return json as T;
}

export const pushPost = <T,>(body: Record<string, unknown>) =>
  pushApi<T>("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: SHOP_TZ })
    .format(new Date(iso))
    .replace(".", "");

export const pct = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)} %` : "—");

export function ago(iso: string | null): string {
  if (!iso) return "nunca";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "ahorita";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

export const DEVICE_LABEL: Record<string, string> = { ios: "iPhone", android: "Android", desktop: "Computadora" };

export function DeviceIcon({ device, className = "h-3.5 w-3.5" }: { device: string | null; className?: string }) {
  return device === "desktop" ? <Laptop className={className} /> : <Smartphone className={className} />;
}

export type DeliveryLike = { status: string; error: string | null; createdAt: string; receivedAt: string | null; clickedAt: string | null };

/** El estado de UNA notificación en UN teléfono, como se lee: Mandando → Llegó → La abrió (o Falló / Ya no existe). */
export function deliveryState(d: DeliveryLike): { label: string; tone: StudioTone; hint: string } {
  if (d.status === "failed") return { label: "Falló", tone: "danger", hint: `El servicio la rechazó${d.error ? ` (${d.error})` : ""}` };
  if (d.status === "gone") return { label: "Ya no existe", tone: "neutral", hint: "Ese teléfono quitó el permiso o borró la app: se borró" };
  if (d.status === "sending") return { label: "Mandando", tone: "neutral", hint: "Todavía se está mandando" };
  if (d.clickedAt) return { label: "La abrió", tone: "success", hint: `La tocó ${ago(d.clickedAt)}` };
  if (d.receivedAt) return { label: "Llegó", tone: "info", hint: `Llegó al teléfono ${ago(d.receivedAt)}` };
  const old = Date.now() - Date.parse(d.createdAt) > 3 * 60_000;
  return old
    ? { label: "Sin confirmar", tone: "warning", hint: "Google/Apple la aceptó pero el teléfono no avisó que llegó (apagado, sin internet o en ahorro de batería)" }
    : { label: "Mandada", tone: "neutral", hint: "Esperando a que el teléfono avise que llegó" };
}

export function DeliveryBadge({ delivery }: { delivery: DeliveryLike }) {
  const state = deliveryState(delivery);
  return (
    <StudioBadge tone={state.tone} title={state.hint}>
      {state.label}
    </StudioBadge>
  );
}
