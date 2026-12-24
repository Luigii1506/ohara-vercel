"use client";

/**
 * Cómo sale la etiqueta a la Zebra (lib/live-stream/orderLabel.ts arma el contenido):
 *  - «dialog»: documento de 2 × 1 in en un iframe oculto → ventana de impresión del navegador (la Zebra con su
 *    controlador de macOS/Windows; Chrome recuerda la impresora y el tamaño).
 *  - «zebra»: ZPL directo con Zebra Browser Print (programa gratis de Zebra que escucha en 127.0.0.1): sin ventana.
 */

const BROWSER_PRINT_HOSTS = ["http://127.0.0.1:9100", "https://127.0.0.1:9101"] as const;

type ZebraDevice = { name?: string; uid?: string; connection?: string; deviceType?: string; provider?: string; manufacturer?: string };

export class LabelPrintError extends Error {}

/** Imprime el HTML de las etiquetas con la ventana del navegador. Resuelve cuando se cierra la ventana. */
export function printHtmlInBrowser(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none";
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      window.setTimeout(() => frame.remove(), 500);
      resolve();
    };
    frame.onload = () => {
      const win = frame.contentWindow;
      if (!win) {
        frame.remove();
        reject(new LabelPrintError("No se pudo preparar la etiqueta"));
        return;
      }
      win.addEventListener("afterprint", cleanup);
      // Deja que el script del documento acomode los tamaños antes de imprimir.
      window.setTimeout(() => {
        try {
          win.focus();
          win.print();
        } catch {
          frame.remove();
          reject(new LabelPrintError("El navegador no dejó imprimir"));
          return;
        }
        // Safari/Firefox no siempre avisan «afterprint».
        window.setTimeout(cleanup, 60_000);
      }, 80);
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

async function withTimeout(input: string, init: RequestInit = {}, ms = 2500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    window.clearTimeout(timer);
  }
}

let knownHost: string | null = null;

/** La Zebra predeterminada de Zebra Browser Print (y en qué dirección contestó). */
export async function findZebra(): Promise<{ host: string; device: ZebraDevice }> {
  const hosts = knownHost ? [knownHost, ...BROWSER_PRINT_HOSTS.filter((h) => h !== knownHost)] : [...BROWSER_PRINT_HOSTS];
  let reached = false;
  for (const host of hosts) {
    try {
      const res = await withTimeout(`${host}/default?type=printer`);
      reached = true;
      const text = (await res.text()).trim();
      if (!res.ok || !text) continue;
      const device = JSON.parse(text) as ZebraDevice;
      if (!device?.uid && !device?.name) continue;
      knownHost = host;
      return { host, device };
    } catch {
      // Sin Browser Print en esa dirección (o el navegador la bloqueó): probar la otra.
    }
  }
  throw new LabelPrintError(
    reached
      ? "Zebra Browser Print está abierto pero no tiene impresora predeterminada: elígela en su menú (ícono de Zebra)."
      : "No encuentro Zebra Browser Print. Ábrelo en esta compu (o usa «Ventana de impresión»)."
  );
}

/** Manda ZPL a la Zebra predeterminada. */
export async function printZplDirect(zpl: string): Promise<string> {
  const { host, device } = await findZebra();
  // text/plain = sin preflight (así lo manda la librería oficial de Zebra).
  const res = await withTimeout(
    `${host}/write`,
    { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify({ device, data: zpl }) },
    8000
  ).catch(() => null);
  if (!res || !res.ok) {
    knownHost = null;
    throw new LabelPrintError("La Zebra no recibió la etiqueta. Revisa que esté prendida y conectada.");
  }
  return device.name || "Zebra";
}
