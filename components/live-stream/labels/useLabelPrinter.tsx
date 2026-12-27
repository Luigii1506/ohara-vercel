"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { SHOP_TZ } from "@/lib/time/shopZone";
import {
  DEFAULT_LABEL_SETTINGS,
  SAMPLE_LABEL,
  labelContent,
  labelsHtml,
  labelsZpl,
  parseLabelSettings,
  type LabelSettings,
  type OrderLabel,
} from "@/lib/live-stream/orderLabel";
import { LabelPrintError, findZebra, printHtmlInBrowser, printZplDirect } from "@/components/live-stream/labels/labelPrinter";

/**
 * Impresora de etiquetas de la fila (Zebra 2 × 1 in): ajustes y qué ya se imprimió (en este navegador), imprimir una
 * o varias órdenes y la impresión sola (al entrar la compra o al despachar). Un solo trabajo a la vez: lo que llega
 * mientras imprime se forma detrás.
 */

const SETTINGS_KEY = "ohara-label-settings";
const PRINTED_KEY = "ohara-label-printed";
const PRINTED_MAX = 3000;

/** Órdenes que ya se están imprimiendo en esta pestaña (aunque haya dos paneles montados). */
const inFlight = new Set<number>();

/** Llave de «ya impresa» de un cliente (las órdenes usan su id tal cual). */
export const customerPrintedKey = (customerId: number) => `c${customerId}`;

type Job = { kind: "orders"; ids: number[] } | { kind: "customers"; ids: number[]; copies: number; account?: string };

type Printed = Record<string, number>;
export type LabelNotice = { tone: "ok" | "error"; text: string } | null;

const readJson = (key: string) => {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

function trimPrinted(map: Printed): Printed {
  const entries = Object.entries(map);
  if (entries.length <= PRINTED_MAX) return map;
  return Object.fromEntries(entries.sort((a, b) => b[1] - a[1]).slice(0, PRINTED_MAX));
}

export function useLabelPrinterState() {
  const [settings, setSettingsState] = useState<LabelSettings>(DEFAULT_LABEL_SETTINGS);
  const [printed, setPrinted] = useState<Printed>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<LabelNotice>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const queue = useRef<Job[]>([]);
  const running = useRef(false);

  useEffect(() => {
    setSettingsState(parseLabelSettings(readJson(SETTINGS_KEY)));
    setPrinted((readJson(PRINTED_KEY) as Printed | null) ?? {});
    const onStorage = (event: StorageEvent) => {
      if (event.key === SETTINGS_KEY) setSettingsState(parseLabelSettings(readJson(SETTINGS_KEY)));
      if (event.key === PRINTED_KEY) setPrinted((readJson(PRINTED_KEY) as Printed | null) ?? {});
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!notice || notice.tone === "error") return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const setSettings = useCallback((patch: Partial<LabelSettings>) => {
    setSettingsState((current) => {
      const next = parseLabelSettings({ ...current, ...patch });
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const markPrinted = useCallback((ids: (number | string)[]) => {
    if (!ids.length) return;
    const now = Date.now();
    const next = trimPrinted({ ...((readJson(PRINTED_KEY) as Printed | null) ?? {}), ...Object.fromEntries(ids.map((id) => [id, now])) });
    window.localStorage.setItem(PRINTED_KEY, JSON.stringify(next));
    setPrinted(next);
  }, []);

  /** Manda etiquetas ya armadas a la impresora (según el modo elegido). */
  const send = useCallback(async (labels: OrderLabel[]) => {
    const current = settingsRef.current;
    const contents = labels.map((label) => labelContent(label, SHOP_TZ));
    if (current.mode === "zebra") return printZplDirect(labelsZpl(contents, current.dpi));
    await printHtmlInBrowser(labelsHtml(contents));
    return null;
  }, []);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      while (queue.current.length) {
        const job = queue.current.shift()!;
        const ids = job.ids;
        try {
          const res = await fetch("/api/admin/live-stream/labels", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(job.kind === "customers" ? { customerIds: ids, account: job.account } : { orderIds: ids }),
          });
          const json = (await res.json().catch(() => null)) as { labels?: OrderLabel[]; error?: string } | null;
          if (!res.ok || !json?.labels?.length) {
            throw new LabelPrintError(json?.error ?? (job.kind === "customers" ? "No encontré a ese cliente" : "No encontré esas órdenes"));
          }
          const labels = job.kind === "customers" ? json.labels.flatMap((label) => Array.from({ length: job.copies }, () => label)) : json.labels;
          const printer = await send(labels);
          markPrinted(json.labels.map((label) => (job.kind === "customers" ? customerPrintedKey(label.orderId) : label.orderId)));
          const what = labels.length === 1 ? `Etiqueta de @${labels[0].username.replace(/^@+/, "")}` : `${labels.length} etiquetas`;
          setNotice({ tone: "ok", text: printer ? `${what} enviada${labels.length === 1 ? "" : "s"} a ${printer}` : `${what} lista${labels.length === 1 ? "" : "s"}` });
        } catch (err) {
          setNotice({ tone: "error", text: err instanceof Error ? err.message : "No se pudo imprimir" });
        } finally {
          if (job.kind === "orders") ids.forEach((id) => inFlight.delete(id));
        }
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [markPrinted, send]);

  /** Imprime estas órdenes (en este orden). Las que ya se están imprimiendo se saltan. */
  const printOrders = useCallback(
    (orderIds: number[]) => {
      const ids = orderIds.filter((id) => !inFlight.has(id));
      if (!ids.length) return;
      ids.forEach((id) => inFlight.add(id));
      // De 50 en 50: un trabajo enorme en la ventana de impresión tarda en prepararse.
      for (let i = 0; i < ids.length; i += 50) queue.current.push({ kind: "orders", ids: ids.slice(i, i + 50) });
      void run();
    },
    [run]
  );

  /** Etiqueta de clientes sin compra (fecha y hora de ahora); `copies` de cada uno, máx. 10. `account` = con cuál de sus cuentas. */
  const printCustomers = useCallback(
    (customerIds: number[], copies = 1, account?: string) => {
      const ids = Array.from(new Set(customerIds)).filter((id) => Number.isInteger(id) && id > 0);
      if (!ids.length) return;
      queue.current.push({ kind: "customers", ids: ids.slice(0, 50), copies: Math.min(10, Math.max(1, Math.floor(copies))), account });
      void run();
    },
    [run]
  );

  const printSample = useCallback(async () => {
    setBusy(true);
    try {
      const printer = await send([{ ...SAMPLE_LABEL, createdAt: new Date().toISOString() }]);
      setNotice({ tone: "ok", text: printer ? `Prueba enviada a ${printer}` : "Prueba lista" });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "No se pudo imprimir" });
    } finally {
      setBusy(false);
    }
  }, [send]);

  /** ¿Está Zebra Browser Print? Devuelve el nombre de la impresora. */
  const testZebra = useCallback(async () => {
    try {
      const { device } = await findZebra();
      const name = device.name || "Zebra";
      setNotice({ tone: "ok", text: `Conectada: ${name}` });
      return name;
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "No se encontró la Zebra" });
      return null;
    }
  }, []);

  return { settings, setSettings, printed, busy, notice, setNotice, printOrders, printCustomers, printSample, testZebra };
}

export type LabelPrinter = ReturnType<typeof useLabelPrinterState>;

const LabelPrinterContext = createContext<LabelPrinter | null>(null);
export const LabelPrinterProvider = LabelPrinterContext.Provider;
export const useLabelPrinter = () => useContext(LabelPrinterContext);

type WatchedOrder = { id: number; status: string; createdAt: string; queuePosition: number | null };

/**
 * Impresión sola: «new» = cada compra que entra a la fila mientras el panel está abierto; «dispatch» = cada orden que
 * pasa a despachada (con el botón, el pedal o el teclado). Nunca imprime lo que ya estaba al abrir ni lo ya impreso.
 */
export function useAutoLabels(printer: LabelPrinter, orders: WatchedOrder[], scope: string | null, enabled: boolean) {
  const prev = useRef<{ scope: string | null; status: Map<number, string> } | null>(null);
  const { settings, printed, printOrders } = printer;

  useEffect(() => {
    const status = new Map(orders.map((order) => [order.id, order.status]));
    const before = prev.current;
    prev.current = { scope, status };
    // Primera lectura o cambio de live: solo se anota lo que hay.
    if (!enabled || settings.auto === "off" || !before || before.scope !== scope) return;
    const fresh =
      settings.auto === "new"
        ? orders
            .filter(
              (order) =>
                !before.status.has(order.id) &&
                order.status === "PENDING" &&
                Date.now() - Date.parse(order.createdAt) < 15 * 60_000
            )
            .sort((a, b) => (a.queuePosition ?? 1e9) - (b.queuePosition ?? 1e9) || a.id - b.id)
        : orders.filter((order) => before.status.get(order.id) === "PENDING" && order.status === "OPENED");
    const ids = fresh.map((order) => order.id).filter((id) => !printed[id]);
    if (ids.length) printOrders(ids);
  }, [orders, scope, enabled, settings.auto, printed, printOrders]);
}
