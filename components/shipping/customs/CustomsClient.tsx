"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  FileText,
  Info,
  Loader2,
  Mail,
  MapPin,
  Package,
  PackageCheck,
  Printer,
  ReceiptText,
  RefreshCw,
  Smartphone,
  Truck,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  StudioAlerts,
  StudioButton,
  StudioChips,
  StudioEmpty,
  StudioPage,
  StudioSearchInput,
  StudioStatStrip,
  StudioToolbar,
} from "@/components/studio/ui";
import { Avatar } from "@/components/shipping/board/ShippingBoardClient";
import type { CustomsGuide } from "@/lib/shipping/customs";

/**
 * Pedidos → Aduanas (lib/shipping/customs.ts): las guías de J&T ya impresas con TODO lo que se declaró, para cuando
 * cobren impuestos. Se ve como «Mis envíos» de Skydropx (dueño 2026-12-21): una tarjeta por guía y el ojo abre
 * «Detalles del envío». Solo lectura. Mes y guía abierta van en la URL sin pedirle la página al servidor.
 */

const TZ = "America/Mexico_City";

const money = (n: number | null | undefined, decimals = false) =>
  n == null
    ? "—"
    : n.toLocaleString("es-MX", {
        style: "currency",
        currency: "MXN",
        minimumFractionDigits: decimals ? 2 : 0,
        maximumFractionDigits: decimals ? 2 : 0,
      });

const dateOf = (iso: string | null, withTime = false) =>
  iso
    ? new Date(iso).toLocaleString("es-MX", {
        timeZone: TZ,
        day: "numeric",
        month: "short",
        year: "numeric",
        ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
      })
    : "—";

/** 2026-12-21 (hora de México): Excel la ordena como fecha. */
const isoDay = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

const monthKey = (iso: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).formatToParts(new Date(iso));
  return `${parts.find((p) => p.type === "year")?.value}-${parts.find((p) => p.type === "month")?.value}`;
};

const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("es-MX", { month: "long", year: "numeric", timeZone: "UTC" });
};

const STATUS = {
  picked: { text: "Recogida", dot: "bg-st-ok-dot", ink: "text-st-ok-ink", bg: "bg-st-ok-soft" },
  printed: { text: "Guía impresa", dot: "bg-st-info-dot", ink: "text-st-info-ink", bg: "bg-st-info-soft" },
  manual: { text: "Guía a mano", dot: "bg-st-subtle", ink: "text-st-text", bg: "bg-st-muted" },
} as const;
const statusOf = (g: CustomsGuide) => (g.carrierStatus === "picked" ? STATUS.picked : g.carrierStatus ? STATUS.printed : STATUS.manual);

const CHANNEL: Record<string, string> = { stream: "Live", mystery: "Mystery", folder: "Carpeta", reward: "Premio" };

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("es-MX")} ${n === 1 ? one : many}`;

const dimsOf = (g: CustomsGuide) => {
  const { lengthCm: l, widthCm: w, heightCm: h } = g.parcel;
  return l != null && w != null && h != null ? { l, w, h } : null;
};

const declaredSummary = (g: CustomsGuide) => g.declared.map((l) => `${l.qty} × ${l.name}`).join(" · ");

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const haystack = (g: CustomsGuide) =>
  fold(
    [
      g.name,
      g.username,
      g.trackingNumber,
      g.jtOrderId,
      g.address?.recipientName,
      g.address?.postalCode,
      g.address?.colonia,
      g.address?.city,
      g.address?.state,
      declaredSummary(g),
      ...g.sales.map((s) => `${s.title} ${s.orderNumber ?? ""}`),
    ]
      .filter(Boolean)
      .join(" ")
  );

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// ─── CSV (una fila por producto declarado; Excel lo abre con acentos por el BOM) ───

const CSV_HEADER = [
  "Fecha de salida",
  "Guía J&T",
  "Pedido Ohara",
  "Estado",
  "Cliente",
  "Usuario",
  "Destinatario",
  "Calle",
  "Interior",
  "Colonia",
  "C.P.",
  "Ciudad",
  "Estado (MX)",
  "Teléfono",
  "Producto declarado",
  "Cantidad",
  "Valor c/u MXN",
  "Subtotal MXN",
  "Valor declarado de la guía MXN",
  "Vendido MXN",
  "Flete J&T MXN",
  "Peso kg",
  "Medidas cm",
  "Observaciones (etiqueta)",
];

const cell = (value: unknown) => {
  const s = value == null ? "" : String(value);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function toCsv(guides: CustomsGuide[]) {
  const lines = [CSV_HEADER.join(",")];
  for (const g of guides) {
    const a = g.address;
    const dims = dimsOf(g);
    const base = [
      isoDay(g.shippedAt),
      g.trackingNumber ?? "",
      g.jtOrderId,
      statusOf(g).text,
      g.name,
      g.username ? `@${g.username}` : "",
      a?.recipientName ?? "",
      a?.street ?? "",
      a?.interior ?? "",
      a?.colonia ?? "",
      a?.postalCode ?? "",
      a?.city ?? "",
      a?.state ?? "",
      a?.phone ?? "",
    ];
    const tail = [g.declaredTotal, g.soldTotal, g.freightMxn ?? "", g.parcel.weightKg ?? "", dims ? `${dims.l}x${dims.w}x${dims.h}` : "", g.remarks];
    for (const line of g.declared.length ? g.declared : [null]) {
      lines.push(
        [...base, line?.name ?? "(sin declarar)", line?.qty ?? "", line?.unitMxn ?? "", line ? line.qty * line.unitMxn : "", ...tail].map(cell).join(",")
      );
    }
  }
  return "﻿" + lines.join("\r\n");
}

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Texto de una guía para pegarlo en un correo o WhatsApp (agente aduanal). */
function guideText(g: CustomsGuide) {
  const a = g.address;
  return [
    `Guía J&T: ${g.trackingNumber ?? "—"} (${g.jtOrderId})`,
    `Salió: ${dateOf(g.shippedAt)}`,
    a ? `Para: ${a.recipientName} · ${a.street}${a.interior ? ` int. ${a.interior}` : ""}, ${a.colonia}, C.P. ${a.postalCode}, ${a.city}, ${a.state}` : null,
    "Contenido:",
    ...(g.declared.length ? g.declared.map((l) => `  ${l.qty} x ${l.name} — ${money(l.unitMxn, true)} c/u = ${money(l.qty * l.unitMxn, true)}`) : ["  (sin declarar)"]),
    `Valor declarado: ${money(g.declaredTotal, true)} MXN`,
  ]
    .filter(Boolean)
    .join("\n");
}

// ─── Piezas chicas ─────────────────────────────────────────────────────────

/** El sello de la paquetería (como el logo de DHL en Skydropx). */
function CarrierTile({ className }: { className?: string }) {
  return (
    <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-st-md bg-st-live-soft text-[13px] font-black tracking-tight text-st-live-ink", className)}>
      J&T
    </span>
  );
}

function StatusPill({ guide }: { guide: CustomsGuide }) {
  const s = statusOf(guide);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", s.bg, s.ink)}>
      <span className={cn("h-2 w-2 rounded-full", s.dot)} />
      {s.text}
    </span>
  );
}

function CopyButton({ text, label = "Copiar", className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={async (e) => {
        e.stopPropagation();
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }
      }}
      className={cn(
        "grid h-7 w-7 shrink-0 place-items-center rounded-st-sm border border-st-border text-st-subtle transition-colors hover:border-st-subtle/50 hover:text-st-ink",
        className
      )}
    >
      {done ? <Check className="h-3.5 w-3.5 text-st-ok-ink" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="text-[13px] font-semibold text-st-ink">{children}</span>;
}

// ─── Página ────────────────────────────────────────────────────────────────

export default function CustomsClient() {
  const params = useSearchParams();
  const [guides, setGuides] = useState<CustomsGuide[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState<string>(() => params.get("mes") ?? "all");
  const [openId, setOpenId] = useState<number | null>(() => Number(params.get("guia")) || null);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    fetch("/api/admin/shipping/board?view=customs", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { guides: CustomsGuide[] }) => setGuides(data.guides))
      .catch(() => setError("No se pudieron cargar las guías."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  // La URL solo guarda lo que ves: sin pedirle la página al servidor.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (month === "all") url.searchParams.delete("mes");
    else url.searchParams.set("mes", month);
    if (openId) url.searchParams.set("guia", String(openId));
    else url.searchParams.delete("guia");
    window.history.replaceState(window.history.state, "", url);
  }, [month, openId]);

  const months = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of guides ?? []) counts.set(monthKey(g.shippedAt), (counts.get(monthKey(g.shippedAt)) ?? 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [guides]);

  const inMonth = useMemo(() => (guides ?? []).filter((g) => month === "all" || monthKey(g.shippedAt) === month), [guides, month]);
  const shown = useMemo(() => {
    const q = fold(query.trim());
    return q ? inMonth.filter((g) => haystack(g).includes(q)) : inMonth;
  }, [inMonth, query]);

  const totals = useMemo(() => {
    const sum = (pick: (g: CustomsGuide) => number) => Math.round(shown.reduce((t, g) => t + pick(g), 0) * 100) / 100;
    return {
      declared: sum((g) => g.declaredTotal),
      units: sum((g) => g.declaredUnits),
      sold: sum((g) => g.soldTotal),
      freight: sum((g) => g.freightMxn ?? 0),
      undeclared: shown.filter((g) => !g.declared.length).length,
    };
  }, [shown]);

  const open = openId ? guides?.find((g) => g.id === openId) ?? null : null;

  if (!guides) {
    return (
      <StudioPage>
        {error ? (
          <StudioAlerts
            alerts={[
              {
                key: "err",
                tone: "danger",
                content: error,
                action: (
                  <StudioButton size="sm" variant="secondary" onClick={load}>
                    Reintentar
                  </StudioButton>
                ),
              },
            ]}
          />
        ) : (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-st-subtle">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando guías…
          </div>
        )}
      </StudioPage>
    );
  }

  return (
    <StudioPage>
      <StudioStatStrip
        items={[
          { label: "Guías impresas", value: shown.length, sub: month === "all" ? "desde el inicio" : monthLabel(month) },
          { label: "Artículos declarados", value: totals.units.toLocaleString("es-MX"), sub: "sobres, cajas…" },
          { label: "Valor declarado", value: money(totals.declared), tone: "gold", sub: "lo que ve aduana" },
          { label: "Vendido", value: money(totals.sold), sub: "lo que pagaron" },
          { label: "Flete J&T", value: money(totals.freight), sub: "según J&T" },
        ]}
      />

      <StudioAlerts
        alerts={
          totals.undeclared
            ? [
                {
                  key: "undeclared",
                  tone: "warning",
                  content: `${plural(totals.undeclared, "guía salió", "guías salieron")} sin contenido declarado: aduana no tiene valor para ${totals.undeclared === 1 ? "ella" : "ellas"}.`,
                },
              ]
            : []
        }
      />

      <StudioToolbar
        left={
          <StudioChips
            label="Mes"
            value={month}
            onChange={setMonth}
            options={[{ value: "all", label: "Todas", count: guides.length }, ...months.map(([key, count]) => ({ value: key, label: monthLabel(key), count }))]}
          />
        }
        right={
          <>
            <StudioSearchInput value={query} onChange={setQuery} placeholder="Busca por nombre, guía o C.P." className="w-full sm:w-72" />
            <StudioButton size="sm" variant="ghost" onClick={load} disabled={loading} aria-label="Actualizar">
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </StudioButton>
            <StudioButton size="sm" variant="primary" onClick={() => download(`ohara-aduanas-${month === "all" ? "todas" : month}.csv`, toCsv(shown))} disabled={!shown.length}>
              <Download className="h-4 w-4" /> Exportar
            </StudioButton>
          </>
        }
      />

      {!shown.length ? (
        <StudioEmpty
          icon={FileText}
          title={guides.length ? "Nada con ese filtro" : "Todavía no hay guías impresas"}
          description={guides.length ? "Prueba con otro mes o borra la búsqueda." : "Cuando J&T imprima una guía de Envíos J&T, sale aquí con lo que declaraste."}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <span className="text-right text-[13px] text-st-subtle">
            1–{shown.length} de {shown.length}
          </span>
          {shown.map((g) => (
            <GuideCard key={g.id} guide={g} onOpen={() => setOpenId(g.id)} />
          ))}
        </div>
      )}

      {open ? <GuideDrawer guide={open} onClose={() => setOpenId(null)} /> : null}
    </StudioPage>
  );
}

// ─── Tarjeta de una guía (como «Mis envíos» de Skydropx) ───────────────────

function GuideCard({ guide: g, onOpen }: { guide: CustomsGuide; onOpen: () => void }) {
  const a = g.address;
  return (
    <article className="overflow-hidden rounded-st-lg border border-st-border bg-st-surface shadow-st-xs">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-st-border-soft px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="grid h-7 w-7 place-items-center rounded-st-sm bg-st-muted text-st-subtle">
            <Package className="h-4 w-4" />
          </span>
          <span className="text-sm font-semibold text-st-ink">Núm. de orden</span>
          <span className="font-st-mono text-[13px] text-st-text">{g.jtOrderId}</span>
          <span className="text-[13px] text-st-subtle">{dateOf(g.shippedAt, true)}</span>
        </div>
        <StatusPill guide={g} />
      </header>

      <div className="grid grid-cols-2 gap-x-6 gap-y-4 px-4 py-4 sm:px-5 lg:grid-cols-[1fr_1.1fr_1.5fr_1.4fr_auto]">
        <div className="flex flex-col gap-2">
          <FieldLabel>Paquetería</FieldLabel>
          <div className="flex items-center gap-3">
            <CarrierTile />
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-st-ink">J&T</span>
              <span className="text-[13px] text-st-subtle">Express</span>
            </div>
          </div>
        </div>

        <div className="order-3 col-span-2 flex flex-col gap-2 lg:order-none lg:col-span-1">
          <FieldLabel>Núm. de rastreo</FieldLabel>
          {g.trackingNumber ? (
            <span className="flex items-center gap-2">
              <span className="font-st-mono text-[14px] font-semibold text-st-info-ink">#{g.trackingNumber}</span>
              <CopyButton text={g.trackingNumber} label="Copiar número de guía" />
            </span>
          ) : (
            <span className="text-sm text-st-subtle">—</span>
          )}
        </div>

        <div className="order-4 col-span-2 flex min-w-0 flex-col gap-2 lg:order-none lg:col-span-1">
          <FieldLabel>Destino</FieldLabel>
          {a ? (
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold uppercase text-st-ink">{a.recipientName || g.name}</span>
              <span className="truncate text-[13px] text-st-subtle">
                {a.postalCode} - {a.colonia || a.city}
              </span>
            </div>
          ) : (
            <span className="text-sm text-st-subtle">—</span>
          )}
        </div>

        <div className="order-5 col-span-2 flex min-w-0 flex-col gap-2 lg:order-none lg:col-span-1">
          <FieldLabel>Contenido declarado</FieldLabel>
          {g.declared.length ? (
            <div className="flex flex-col text-sm text-st-text">
              {g.declared.map((l, i) => (
                <span key={i} className="truncate">
                  <span className="font-semibold text-st-ink">{l.qty} ×</span> {l.name} <span className="text-st-subtle">· {money(l.unitMxn)} c/u</span>
                </span>
              ))}
            </div>
          ) : (
            <span className="w-fit rounded-md bg-st-warn-soft px-2 py-0.5 text-xs font-semibold text-st-warn-ink">Sin declarar</span>
          )}
        </div>

        <div className="order-2 flex flex-col items-end gap-2 lg:order-none">
          <FieldLabel>Valor declarado</FieldLabel>
          <span className="text-xl font-semibold tabular-nums tracking-tight text-st-ink">{money(g.declaredTotal, true)}</span>
          <span className="text-xs text-st-subtle">Flete {money(g.freightMxn, true)}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 px-4 pb-4 sm:px-5">
        <button
          type="button"
          onClick={onOpen}
          aria-label="Ver detalles del envío"
          title="Ver detalles del envío"
          className="grid h-9 w-9 place-items-center rounded-st-md border border-st-border text-st-text transition-colors hover:border-st-gold hover:text-st-gold-ink"
        >
          <Eye className="h-[18px] w-[18px]" />
        </button>
        <CopyButton text={guideText(g)} label="Copiar datos para aduana" className="h-9 w-9 rounded-st-md" />
      </div>

      <footer className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-st-border-soft bg-st-muted/50 px-4 py-2.5 text-[13px] sm:px-5">
        <span className="font-semibold text-st-ink">Cliente</span>
        <span className="h-4 w-px bg-st-border" />
        <span className="flex min-w-0 items-center gap-2">
          <Avatar name={g.name} url={g.avatarUrl} className="h-5 w-5 text-[10px]" />
          <span className="truncate text-st-text">{g.username ? `@${g.username}` : g.name}</span>
        </span>
        <span className="text-st-subtle">·</span>
        <span className="text-st-subtle">{g.sales.length ? `${plural(g.sales.length, "venta", "ventas")} · vendido ${money(g.soldTotal)}` : "Guía suelta"}</span>
      </footer>
    </article>
  );
}

// ─── Detalles del envío (como el panel del ojo de Skydropx) ─────────────────

function DetailCard({
  title,
  icon: Icon,
  pills,
  collapsible,
  defaultOpen = true,
  children,
}: {
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  pills?: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const head = (
    <>
      <span className="flex min-w-0 items-center gap-2">
        {Icon ? (
          <span className="grid h-6 w-6 place-items-center rounded-st-sm bg-st-muted text-st-subtle">
            <Icon className="h-3.5 w-3.5" />
          </span>
        ) : null}
        <span className="text-[15px] font-semibold text-st-ink">{title}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        {pills}
        {collapsible ? <ChevronDown className={cn("h-4 w-4 text-st-subtle transition-transform", open && "rotate-180")} /> : null}
      </span>
    </>
  );
  return (
    <section className="rounded-st-lg border border-st-border bg-st-surface">
      {collapsible ? (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left">
          {head}
        </button>
      ) : (
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">{head}</div>
      )}
      {open ? <div className="flex flex-col gap-3 px-4 pb-4">{children}</div> : null}
    </section>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return <span className="rounded-md bg-st-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-st-text">{children}</span>;
}

function KV({ label, children, strong, mono }: { label: string; children: React.ReactNode; strong?: boolean; mono?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", strong ? "text-[15px]" : "text-sm")}>
      <span className={cn("shrink-0", strong ? "font-semibold text-st-ink" : "text-st-text")}>{label}:</span>
      <span className={cn("min-w-0 text-right", strong ? "font-semibold text-st-ink" : "font-medium text-st-ink", mono && "font-st-mono")}>{children}</span>
    </div>
  );
}

function IconLine({ icon: Icon, children }: { icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 text-sm text-st-text">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-st-subtle" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

const STEPS = [
  { key: "created", label: "Guía creada", icon: ReceiptText },
  { key: "printed", label: "Impresa", icon: Printer },
  { key: "picked", label: "Recogida", icon: Truck },
] as const;

function Tracking({ guide: g }: { guide: CustomsGuide }) {
  const at: Record<(typeof STEPS)[number]["key"], string | null> = {
    created: g.createdAt,
    printed: g.printedAt ?? (g.carrierStatus ? g.shippedAt : null),
    picked: g.pickedAt,
  };
  const done = (key: (typeof STEPS)[number]["key"]) => (key === "picked" ? g.carrierStatus === "picked" : key === "printed" ? Boolean(g.carrierStatus) || Boolean(g.printedAt) : true);
  return (
    <>
      <div className="flex items-center gap-2 border-l-[3px] border-st-gold pl-2.5 text-[13px] text-st-text">
        Última actualización: {g.syncedAt ? dateOf(g.syncedAt, true) : "la guía se escribió a mano"}
      </div>
      <ol className="grid grid-cols-3">
        {STEPS.map((step, i) => {
          const ok = done(step.key);
          const Icon = step.icon;
          return (
            <li key={step.key} className="relative flex flex-col items-center gap-1.5 text-center">
              {i > 0 ? <span className={cn("absolute right-1/2 top-[18px] h-0.5 w-full -translate-x-[18px]", ok ? "bg-st-ink" : "bg-st-border")} /> : null}
              <span
                className={cn(
                  "relative z-10 grid h-9 w-9 place-items-center rounded-full border-2",
                  ok ? "border-st-ink bg-st-primary text-st-on-primary" : "border-st-border bg-st-surface text-st-subtle"
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className={cn("text-[13px]", ok ? "font-semibold text-st-ink" : "text-st-subtle")}>{step.label}</span>
              <span className="text-[11px] text-st-subtle">{ok && at[step.key] ? dateOf(at[step.key], true) : "—"}</span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function GuideDrawer({ guide: g, onClose }: { guide: CustomsGuide; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const a = g.address;
  const p = g.parcel;
  const dims = dimsOf(g);
  // Peso volumétrico como Skydropx/J&T: largo × ancho × alto / 5000.
  const volumetric = dims ? Math.round(((dims.l * dims.w * dims.h) / 5000) * 100) / 100 : null;
  const quoted = Math.max(p.weightKg ?? 0, volumetric ?? 0) || null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Cerrar" onClick={onClose} className="absolute inset-0 bg-black/30" />
      <aside className="relative flex h-full w-full max-w-[580px] flex-col border-l border-st-border bg-st-canvas shadow-xl">
        <header className="flex items-center gap-2 border-b border-st-border bg-st-surface px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 className="truncate text-lg font-semibold text-st-ink">Detalles del envío</h2>
            <span className="truncate text-xs text-st-subtle">
              {g.jtOrderId} · {g.username ? `@${g.username}` : g.name}
            </span>
          </div>
          <CopyButton text={guideText(g)} label="Copiar datos para aduana" className="h-9 w-9 rounded-st-md" />
          <StudioButton size="icon-sm" variant="ghost" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </StudioButton>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <DetailCard title="Rastreo">
            <Tracking guide={g} />
          </DetailCard>

          <DetailCard title="Información de paquetería" icon={Package}>
            <div className="flex flex-col gap-2.5 rounded-st-md bg-st-info-soft/60 px-3.5 py-3">
              <KV label="Paquetería">
                <span className="inline-flex items-center gap-2">
                  <CarrierTile className="h-6 w-6 rounded text-[8px]" /> J&T Express{p.service ? ` · ${p.service}` : ""}
                </span>
              </KV>
              <KV label="Número de rastreo" mono>
                <span className="text-st-info-ink">{g.trackingNumber ? `#${g.trackingNumber}` : "—"}</span>
              </KV>
              <KV label="Pedido del cliente" mono>
                {g.jtOrderId}
              </KV>
              <KV label="Tipo de artículo">{p.itemType ?? "—"}</KV>
            </div>
            <div className="flex items-center gap-2 border-t border-st-border-soft pt-3">
              <span className="grid h-6 w-6 place-items-center rounded-st-sm bg-st-muted text-st-subtle">
                <ReceiptText className="h-3.5 w-3.5" />
              </span>
              <span className="text-[15px] font-semibold text-st-ink">Resumen de pago</span>
            </div>
            <KV label="Envío">{g.freightMxn != null ? `${money(g.freightMxn, true)} MXN` : "J&T no mandó el costo"}</KV>
            <KV label="Asegurado">{p.insured ?? "No"}</KV>
            <KV label="Monto total" strong>
              {g.freightMxn != null ? `${money(g.freightMxn, true)} MXN` : "—"}
            </KV>
          </DetailCard>

          <DetailCard title="Dirección de origen" collapsible>
            <IconLine icon={Building2}>OharaTCG</IconLine>
            <IconLine icon={MapPin}>La dirección de remitente de tu cuenta de J&T · Tijuana, Baja California, México</IconLine>
          </DetailCard>

          <DetailCard title="Dirección de destino" collapsible>
            {a ? (
              <>
                <IconLine icon={Building2}>
                  <span className="font-medium uppercase text-st-ink">{a.recipientName || g.name}</span>
                </IconLine>
                <IconLine icon={MapPin}>
                  {a.street}
                  {a.interior ? `, int. ${a.interior}` : ""} | CP {a.postalCode} - {a.colonia} | {a.city}, {a.state}, México
                  {a.references ? <span className="mt-1 block text-st-subtle">Referencias: {a.references}</span> : null}
                </IconLine>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {a.phone ? (
                    <IconLine icon={Smartphone}>
                      <span className="font-st-mono">{a.phone}</span>
                    </IconLine>
                  ) : null}
                  {a.email ? <IconLine icon={Mail}>{a.email}</IconLine> : null}
                </div>
              </>
            ) : (
              <span className="text-sm text-st-subtle">No quedó la dirección guardada con la guía.</span>
            )}
            {g.customerId ? (
              <Link href={`/studio/clientes/${g.customerId}`} className="w-fit text-[13px] font-medium text-st-info-ink underline-offset-2 hover:underline">
                Ver ficha de {g.name}
              </Link>
            ) : null}
          </DetailCard>

          <DetailCard title="Paquete" collapsible>
            <KV label="Empaque">{[p.packaging, p.label].filter(Boolean).join(" · ") || "—"}</KV>
            <KV label="Dimensiones">{dims ? `${dims.l} x ${dims.w} x ${dims.h} cm` : "—"}</KV>
            <KV label="Peso masa (declarado)">{p.weightKg != null ? `${p.weightKg} kg` : "—"}</KV>
            <KV label="Peso volumétrico">{volumetric != null ? `${volumetric} kg` : "—"}</KV>
            <div className="border-t border-st-border-soft pt-3">
              <KV label="Peso cotizado" strong>
                {quoted != null ? `${quoted} kg` : "—"}
              </KV>
            </div>
            <div className="flex items-start gap-2 text-xs text-st-subtle">
              <Info className="mt-px h-3.5 w-3.5 shrink-0" />
              El mayor entre el peso masa y el volumétrico (largo × ancho × alto / 5000).
            </div>
            <div className="flex flex-col gap-2 rounded-st-md bg-st-muted/70 px-3.5 py-3">
              <KV label="Contenido del paquete">{p.content ?? "—"}</KV>
              <KV label="Piezas (bultos)">{p.pieces}</KV>
            </div>
          </DetailCard>

          <DetailCard
            title="Productos"
            icon={PackageCheck}
            collapsible
            pills={
              <>
                <Pill>Total: {plural(g.declaredUnits, "artículo", "artículos")}</Pill>
                <Pill>{money(g.declaredTotal, true)} MXN</Pill>
              </>
            }
          >
            {g.declared.length ? (
              <>
                {g.declared.map((line, i) => (
                  <div key={i} className="flex items-start justify-between gap-4 border-b border-st-border-soft pb-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-sm font-semibold text-st-ink">{line.name}</span>
                      <span className="text-[13px] text-st-subtle">
                        Valor c/u: <span className="font-medium text-st-text">{money(line.unitMxn, true)} MXN</span>
                      </span>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="text-sm font-semibold text-st-ink">{plural(line.qty, "artículo", "artículos")}</span>
                      <span className="text-[13px] tabular-nums text-st-text">{money(line.qty * line.unitMxn, true)} MXN</span>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-4 rounded-st-md bg-st-gold-soft px-3.5 py-2.5">
                  <span className="text-sm font-semibold text-st-gold-ink">Valor declarado</span>
                  <span className="flex items-center gap-4 text-sm font-semibold tabular-nums text-st-gold-ink">
                    <span>{plural(g.declaredUnits, "artículo", "artículos")}</span>
                    <span className="text-[15px]">{money(g.declaredTotal, true)} MXN</span>
                  </span>
                </div>
                {g.remarks ? (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-st-subtle">Así va en «Observaciones» de J&T (sale en la etiqueta)</span>
                    <span className="rounded-st-md border border-dashed border-st-border bg-st-muted/40 px-3 py-2 font-st-mono text-[12px] text-st-ink">{g.remarks}</span>
                  </div>
                ) : null}
              </>
            ) : (
              <StudioAlerts alerts={[{ key: "none", tone: "warning", content: "Esta guía salió sin contenido declarado." }]} />
            )}
          </DetailCard>

          <DetailCard
            title="Pedido en Ohara"
            icon={ReceiptText}
            collapsible
            defaultOpen={false}
            pills={g.sales.length ? <Pill>{plural(g.sales.length, "venta", "ventas")} · {money(g.soldTotal)}</Pill> : <Pill>Guía suelta</Pill>}
          >
            {g.sales.length ? (
              <>
                {g.sales.map((s) => {
                  // Una sola carta con el mismo nombre que la venta: el código va junto al nombre, sin repetirla abajo.
                  const single = s.items.length === 1 && s.items[0].name === s.title ? s.items[0] : null;
                  const items = single ? [] : s.items;
                  return (
                    <div key={s.key} className="flex flex-col gap-1.5 border-b border-st-border-soft pb-3 last:border-b-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="text-sm font-medium text-st-ink">
                            {single?.code ? <span className="mr-1.5 font-st-mono text-st-subtle">{single.code}</span> : null}
                            {s.title}
                          </span>
                          <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-st-subtle">
                            <span className="font-semibold text-st-text">{CHANNEL[s.channel] ?? s.channel}</span>
                            {s.origin ? <span>· {s.origin}</span> : null}
                            {s.orderNumber ? <span className="font-st-mono">· #{s.orderNumber}</span> : null}
                            <span>· {dateOf(s.at)}</span>
                          </span>
                        </div>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-st-ink">
                          {s.quantity > 1 ? <span className="mr-1.5 font-normal text-st-subtle">×{s.quantity}</span> : null}
                          {money(s.amountMxn, true)}
                        </span>
                      </div>
                      {items.length ? (
                        <ul className="flex flex-col gap-0.5 pl-3">
                          {items.map((item, i) => (
                            <li key={i} className="flex items-baseline justify-between gap-3 text-xs">
                              <span className="min-w-0 truncate text-st-text">
                                {item.code ? <span className="mr-1.5 font-st-mono text-st-subtle">{item.code}</span> : null}
                                {item.name}
                              </span>
                              {item.valueMxn != null ? <span className="shrink-0 tabular-nums text-st-subtle">{money(item.valueMxn)}</span> : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  );
                })}
                <KV label="Total vendido" strong>
                  {money(g.soldTotal, true)} MXN
                </KV>
              </>
            ) : (
              <span className="text-sm text-st-subtle">Guía suelta: no lleva ventas registradas.</span>
            )}
          </DetailCard>
        </div>
      </aside>
    </div>
  );
}
