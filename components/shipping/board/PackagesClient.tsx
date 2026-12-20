"use client";

import { useEffect, useState } from "react";
import { Loader2, Package, Plus, ReceiptText, Star, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardHeader,
  StudioEmpty,
  StudioInput,
  StudioPage,
  StudioSelect,
} from "@/components/studio/ui";
import { PACKAGING_TYPES, type ContentProduct, type ParcelPreset } from "@/lib/shipping/address";

/**
 * Pedidos → Paquetes («Mis paquetes» de Skydropx): las cajas y bolsas que se usan.
 * El principal es el que toma «Preparar» por defecto. Contenido vacío = «Cartas TCG».
 */

type Row = { key: string; label: string; packaging: string; lengthCm: string; widthCm: string; heightCm: string; weightKg: string; content: string; isDefault: boolean };

const toRow = (p: ParcelPreset): Row => ({
  key: p.key,
  label: p.label,
  packaging: p.packaging ?? "Caja de cartón",
  lengthCm: String(p.lengthCm),
  widthCm: String(p.widthCm),
  heightCm: String(p.heightCm),
  weightKg: String(p.weightKg),
  content: p.content ?? "",
  isDefault: Boolean(p.isDefault),
});

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 30);

export default function PackagesClient() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [products, setProducts] = useState<ProductRow[] | null>(null);

  useEffect(() => {
    fetch("/api/admin/shipping/board?view=packages", { cache: "no-store" })
      .then((res) => res.json())
      .then((board: { presets: ParcelPreset[]; products?: ContentProduct[] }) => {
        const next = board.presets.map(toRow);
        setRows(next);
        setSaved(JSON.stringify(next));
        setProducts((board.products ?? []).map(toProductRow));
      })
      .catch(() => setFlash({ tone: "danger", text: "No se pudieron cargar los paquetes." }));
  }, []);

  const dirty = rows ? JSON.stringify(rows) !== saved : false;
  const set = (i: number, patch: Partial<Row>) => setRows((prev) => (prev ? prev.map((r, j) => (j === i ? { ...r, ...patch } : r)) : prev));

  const save = async () => {
    if (!rows) return;
    setBusy(true);
    setFlash(null);
    try {
      const presets = rows.map((r) => ({
        key: r.key || slug(r.label),
        label: r.label,
        packaging: r.packaging,
        lengthCm: Number(r.lengthCm),
        widthCm: Number(r.widthCm),
        heightCm: Number(r.heightCm),
        weightKg: Number(r.weightKg),
        content: r.content,
        isDefault: r.isDefault,
      }));
      const res = await fetch("/api/admin/shipping/board", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "packages", presets }),
      });
      const json = (await res.json()) as { presets?: ParcelPreset[]; error?: string };
      if (!res.ok || !json.presets) throw new Error(json.error || "No se pudo guardar");
      const next = json.presets.map(toRow);
      setRows(next);
      setSaved(JSON.stringify(next));
      setFlash({ tone: "success", text: "Paquetes guardados." });
    } catch (error) {
      setFlash({ tone: "danger", text: error instanceof Error ? error.message : "No se pudo guardar" });
    } finally {
      setBusy(false);
    }
  };

  const add = () =>
    setRows((prev) => [
      ...(prev ?? []),
      { key: "", label: "Nuevo paquete", packaging: "Caja de cartón", lengthCm: "20", widthCm: "15", heightCm: "5", weightKg: "1", content: "", isDefault: false },
    ]);

  const num = (v: string) => v.replace(/[^\d.]/g, "");

  return (
    <StudioPage size="default">
      {flash ? (
        <StudioBanner tone={flash.tone} onDismiss={() => setFlash(null)}>
          {flash.text}
        </StudioBanner>
      ) : null}
      <StudioCard>
        <StudioCardHeader
          title="Mis paquetes"
          description="La estrella es el principal: lo toma «Preparar» si no eliges otro. Peso = el del paquete ya armado."
          icon={Package}
          actions={
            <>
              <StudioButton size="sm" onClick={add} disabled={!rows || rows.length >= 20}>
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </StudioButton>
              <StudioButton size="sm" variant="primary" disabled={!dirty || busy} onClick={save}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Guardar
              </StudioButton>
            </>
          }
        />
        {!rows ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-st-subtle">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </div>
        ) : !rows.length ? (
          <StudioEmpty icon={Package} title="Sin paquetes" description="Agrega las cajas y bolsas que usas." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-st-border-soft text-left text-xs font-medium text-st-subtle">
                  <th className="w-10 px-4 py-2" />
                  <th className="px-2 py-2">Nombre</th>
                  <th className="px-2 py-2">Empaque</th>
                  <th className="px-2 py-2">Largo × ancho × alto (cm)</th>
                  <th className="px-2 py-2">Peso (kg)</th>
                  <th className="px-2 py-2">Contenido</th>
                  <th className="w-10 px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-st-border-soft">
                {rows.map((row, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        aria-label={row.isDefault ? "Principal" : "Hacer principal"}
                        title={row.isDefault ? "Principal" : "Hacer principal"}
                        onClick={() => setRows((prev) => prev && prev.map((r, j) => ({ ...r, isDefault: j === i })))}
                        className={cn("grid h-7 w-7 place-items-center rounded-md hover:bg-st-muted", row.isDefault ? "text-st-gold" : "text-st-faint")}
                      >
                        <Star className={cn("h-4 w-4", row.isDefault && "fill-current")} />
                      </button>
                    </td>
                    <td className="px-2 py-2">
                      <StudioInput controlSize="sm" maxLength={40} value={row.label} onChange={(e) => set(i, { label: e.target.value })} />
                    </td>
                    <td className="px-2 py-2">
                      <StudioSelect controlSize="sm" value={row.packaging} onChange={(e) => set(i, { packaging: e.target.value })}>
                        {PACKAGING_TYPES.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </StudioSelect>
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-1">
                        {(["lengthCm", "widthCm", "heightCm"] as const).map((k, n) => (
                          <span key={k} className="flex items-center gap-1">
                            {n ? <span className="text-st-faint">×</span> : null}
                            <StudioInput controlSize="sm" inputMode="numeric" className="w-14 text-center" value={row[k]} onChange={(e) => set(i, { [k]: num(e.target.value) })} />
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      <StudioInput controlSize="sm" inputMode="decimal" className="w-16 text-center" value={row.weightKg} onChange={(e) => set(i, { weightKg: num(e.target.value) })} />
                    </td>
                    <td className="px-2 py-2">
                      <StudioInput controlSize="sm" maxLength={20} placeholder="Cartas TCG" value={row.content} onChange={(e) => set(i, { content: e.target.value })} />
                    </td>
                    <td className="px-4 py-2">
                      <StudioButton
                        size="icon-sm"
                        variant="danger-ghost"
                        aria-label={`Borrar ${row.label}`}
                        onClick={() => setRows((prev) => prev && prev.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </StudioButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </StudioCard>

      {products ? <ProductsCard initial={products} onFlash={setFlash} /> : null}
    </StudioPage>
  );
}

// ─── Mis productos (lo que va en la caja, para aduana) ─────────────────────

type ProductRow = { key: string; name: string; unitMxn: string };
const toProductRow = (p: ContentProduct): ProductRow => ({ key: p.key, name: p.name, unitMxn: p.unitMxn ? String(p.unitMxn) : "" });

function ProductsCard({
  initial,
  onFlash,
}: {
  initial: ProductRow[];
  onFlash: (flash: { tone: "success" | "danger"; text: string }) => void;
}) {
  const [rows, setRows] = useState<ProductRow[]>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(rows) !== saved;
  const set = (i: number, patch: Partial<ProductRow>) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = async () => {
    setBusy(true);
    try {
      const products = rows.map((r) => ({ key: r.key || slug(r.name), name: r.name, unitMxn: Number(r.unitMxn) || 0 }));
      const res = await fetch("/api/admin/shipping/board", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "packages", products }),
      });
      const json = (await res.json()) as { products?: ContentProduct[]; error?: string };
      if (!res.ok || !json.products) throw new Error(json.error || "No se pudo guardar");
      const next = json.products.map(toProductRow);
      setRows(next);
      setSaved(JSON.stringify(next));
      onFlash({ tone: "success", text: "Productos guardados." });
    } catch (error) {
      onFlash({ tone: "danger", text: error instanceof Error ? error.message : "No se pudo guardar" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id="productos" className="scroll-mt-4">
    <StudioCard>
      <StudioCardHeader
        title="Mis productos"
        description="Lo que puede ir en una caja, con el valor por unidad que TÚ le pones. En cada envío los eliges (Qué lleva) y ahí cambias cantidad o valor; sale en «Observaciones» de la guía para aduana. El PRIMERO es el fijo: toda guía nueva ya lo trae (1) con su valor."
        icon={ReceiptText}
        actions={
          <>
            <StudioButton size="sm" onClick={() => setRows((prev) => [...prev, { key: "", name: "", unitMxn: "" }])} disabled={rows.length >= 40}>
              <Plus className="h-3.5 w-3.5" />
              Agregar
            </StudioButton>
            <StudioButton size="sm" variant="primary" disabled={!dirty || busy} onClick={save}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Guardar
            </StudioButton>
          </>
        }
      />
      {!rows.length ? (
        <StudioEmpty icon={ReceiptText} title="Sin productos" description="Agrega «Cartas Sueltas TCG», revistas, playmats…" />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-st-border-soft text-left text-xs font-medium text-st-subtle">
              <th className="px-4 py-2">Producto</th>
              <th className="w-40 px-2 py-2">Valor por unidad (MXN)</th>
              <th className="w-10 px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-st-border-soft">
            {rows.map((row, i) => (
              <tr key={i}>
                <td className="px-4 py-2">
                  <StudioInput controlSize="sm" maxLength={40} placeholder="Cartas Sueltas TCG" value={row.name} onChange={(e) => set(i, { name: e.target.value })} />
                </td>
                <td className="px-2 py-2">
                  <StudioInput
                    controlSize="sm"
                    inputMode="decimal"
                    placeholder="$"
                    className="text-right tabular-nums"
                    value={row.unitMxn}
                    onChange={(e) => set(i, { unitMxn: e.target.value.replace(/[^\d.]/g, "") })}
                  />
                </td>
                <td className="px-4 py-2">
                  <StudioButton
                    size="icon-sm"
                    variant="danger-ghost"
                    aria-label={`Borrar ${row.name || "producto"}`}
                    onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </StudioButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </StudioCard>
    </div>
  );
}
