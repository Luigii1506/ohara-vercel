/**
 * Etiqueta de una orden del live (Zebra ZD421, papel 2 × 1 pulgadas; dueño 2026-12-23): quién la compró (@usuario y
 * nombre), qué compró, fecha y hora. Puro: lo usan la vista previa, la impresión por la ventana del navegador (HTML a
 * tamaño real) y la impresión directa a la Zebra (ZPL por Zebra Browser Print).
 */

export type OrderLabel = {
  orderId: number;
  username: string;
  /** Nombre real (el de su dirección de Palmstreet o la que nos dejó); null = no lo sabemos. */
  name: string | null;
  productName: string;
  quantity: number;
  /** ISO de la compra. */
  createdAt: string;
  orderNumber: string | null;
  priceCents: number | null;
  currency: string | null;
};

export type LabelPrintMode = "dialog" | "zebra";
export type LabelAuto = "off" | "new" | "dispatch";

export type LabelSettings = {
  /** dialog = ventana de impresión del navegador (cualquier compu) · zebra = directo con Zebra Browser Print. */
  mode: LabelPrintMode;
  /** Puntos por pulgada de la cabeza (ZD421: 203 o 300). Solo para el modo directo. */
  dpi: 203 | 300;
  /** Precio en la esquina (si no, el número de orden de Palmstreet). */
  showPrice: boolean;
  /** Imprimir sola: nunca, al entrar cada compra o al despachar. */
  auto: LabelAuto;
};

export const DEFAULT_LABEL_SETTINGS: LabelSettings = { mode: "dialog", dpi: 203, showPrice: false, auto: "off" };

/** Tamaño del papel. */
export const LABEL_WIDTH_IN = 2;
export const LABEL_HEIGHT_IN = 1;

export function parseLabelSettings(raw: unknown): LabelSettings {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<LabelSettings>;
  return {
    mode: value.mode === "zebra" ? "zebra" : "dialog",
    dpi: value.dpi === 300 ? 300 : 203,
    showPrice: value.showPrice === true,
    auto: value.auto === "new" || value.auto === "dispatch" ? value.auto : "off",
  };
}

// Construidas con RegExp() porque el target de TS no acepta el flag /u literal.
const PICTO_RE = new RegExp("[\\p{Extended_Pictographic}\\u{FE0F}\\u{200D}\\u{20E3}]", "gu");
const CONTROL_RE = new RegExp("[\\u0000-\\u001F\\u007F-\\u009F]", "g");

/** Texto imprimible: sin emojis ni caracteres de control, espacios juntos. */
export const printable = (text: string | null | undefined) =>
  (text ?? "").replace(PICTO_RE, "").replace(CONTROL_RE, " ").replace(/\s+/g, " ").trim();

const DATE_PARTS = (timeZone: string) =>
  new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  });

/** «23 dic 2026 · 19:42» en la zona dada. */
export function labelDate(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(DATE_PARTS(timeZone).formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.day} ${String(parts.month).replace(".", "")} ${parts.year} · ${parts.hour}:${parts.minute}`;
}

const priceText = (cents: number, currency: string | null) =>
  `$${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}${
    currency && currency !== "MXN" ? ` ${currency}` : ""
  }`;

export type LabelContent = {
  /** «@usuario». */
  user: string;
  name: string;
  /** «2× Sobre OP13…». */
  product: string;
  date: string;
  /** Esquina de abajo a la derecha: precio o número de orden. */
  corner: string;
};

export function labelContent(label: OrderLabel, settings: Pick<LabelSettings, "showPrice">, timeZone: string): LabelContent {
  const username = printable(label.username).replace(/^@+/, "");
  const name = printable(label.name);
  const product = printable(label.productName) || "Compra";
  const corner =
    settings.showPrice && label.priceCents !== null
      ? priceText(label.priceCents, label.currency)
      : label.orderNumber
        ? `#${printable(label.orderNumber)}`
        : "";
  return {
    user: username ? `@${username}` : "@—",
    // Si el nombre es el mismo usuario, no se repite.
    name: name && name.toLowerCase() !== username.toLowerCase() ? name : "",
    product: label.quantity > 1 ? `${label.quantity}× ${product}` : product,
    date: labelDate(label.createdAt, timeZone),
    corner,
  };
}

/** Etiqueta de ejemplo (vista previa y «Imprimir prueba»). */
export const SAMPLE_LABEL: OrderLabel = {
  orderId: 0,
  username: "ohara_tcg",
  name: "Juan Pérez García",
  productName: "Booster OP13 Carrying On His Will (3 Sobres)",
  quantity: 2,
  createdAt: new Date().toISOString(),
  orderNumber: "PRUEBA",
  priceCents: 45000,
  currency: "MXN",
};

// ─── HTML a tamaño real (ventana de impresión y vista previa) ──────────────────

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Documento con una página de 2 × 1 in por etiqueta. Negro puro y letra gruesa (térmica). El script del final achica
 * cada renglón hasta que quepa (usuario y nombre en 1 renglón, producto en 2) y si aun así no cabe, corta con «…».
 */
export function labelsHtml(contents: LabelContent[], options?: { preview?: boolean }): string {
  const pages = contents
    .map(
      (c) => `<section class="label">
  <div class="user fit" data-max="15" data-min="8.5">${escapeHtml(c.user)}</div>
  ${c.name ? `<div class="name fit" data-max="11" data-min="6.5">${escapeHtml(c.name)}</div>` : ""}
  <div class="product" data-max="13" data-min="7">${escapeHtml(c.product)}</div>
  <div class="foot"><span class="date">${escapeHtml(c.date)}</span>${c.corner ? `<span class="corner">${escapeHtml(c.corner)}</span>` : ""}</div>
</section>`
    )
    .join("\n");
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Etiquetas</title>
<style>
  @page { size: ${LABEL_WIDTH_IN}in ${LABEL_HEIGHT_IN}in; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #fff; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; }
  .label {
    width: ${LABEL_WIDTH_IN}in; height: ${LABEL_HEIGHT_IN}in; overflow: hidden;
    padding: 0.045in 0.07in 0.04in; display: flex; flex-direction: column;
    break-after: page; page-break-after: always;
  }
  .label:last-child { break-after: auto; page-break-after: auto; }
  .user { font-size: 15pt; font-weight: 800; line-height: 1.05; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    padding-bottom: 1.5pt; border-bottom: 1.2pt solid #000; }
  .name { font-size: 9.5pt; font-weight: 700; line-height: 1.15; margin-top: 2pt; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .product { flex: 1; min-height: 0; font-size: 10pt; font-weight: 800; line-height: 1.12; margin-top: 2pt; overflow: hidden;
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; word-break: break-word; }
  .foot { display: flex; justify-content: space-between; align-items: baseline; gap: 4pt; font-size: 7pt; font-weight: 700; line-height: 1.1; padding-top: 1pt; white-space: nowrap; }
  .corner { overflow: hidden; text-overflow: ellipsis; }
  ${options?.preview ? "html, body { overflow: hidden; } .label { break-after: auto; }" : ""}
</style></head>
<body>
${pages}
<script>
(function () {
  function shrink(el, fits) {
    var max = parseFloat(el.getAttribute("data-max")), min = parseFloat(el.getAttribute("data-min"));
    for (var size = max; size >= min; size -= 0.5) {
      el.style.fontSize = size + "pt";
      if (fits(el)) return;
    }
  }
  var wide = function (el) { return el.scrollWidth <= el.clientWidth + 0.5; };
  // Producto: los renglones completos que caben en el espacio que queda (máx. 4); se mide sin el recorte «…».
  var linesOf = function (el) {
    var lh = parseFloat(getComputedStyle(el).lineHeight) || 12;
    return { lh: lh, lines: Math.max(1, Math.min(4, Math.floor((el.clientHeight + 0.5) / lh))) };
  };
  var tall = function (el) {
    var m = linesOf(el);
    return el.scrollHeight <= m.lines * m.lh + 0.5;
  };
  document.querySelectorAll(".fit").forEach(function (el) { shrink(el, wide); });
  document.querySelectorAll(".product").forEach(function (el) {
    el.style.display = "block";
    shrink(el, tall);
    var m = linesOf(el);
    el.style.display = "";
    el.style.webkitLineClamp = String(m.lines);
    el.style.maxHeight = m.lines * m.lh + "px";
  });
})();
</script>
</body></html>`;
}

// ─── ZPL (impresión directa a la Zebra) ───────────────────────────────────────

/** Ancho aproximado de un carácter de la fuente 0 de Zebra (CG Triumvirate condensada) en múltiplos del alto. */
function charWidth(ch: string): number {
  if (/[iljI.,:;'!|]/.test(ch)) return 0.27;
  if (/[ftr()[\]\- ]/.test(ch)) return 0.36;
  if (/[mwMW@]/.test(ch)) return 0.82;
  if (/[A-Z#%&]/.test(ch)) return 0.62;
  if (/[0-9$]/.test(ch)) return 0.55;
  return 0.52;
}

/** Ancho estimado en puntos (con margen de seguridad). */
export const zplTextWidth = (text: string, height: number) =>
  Math.ceil(Array.from(text).reduce((sum, ch) => sum + charWidth(ch), 0) * height * 0.97);

function truncateTo(text: string, height: number, maxWidth: number): string {
  if (zplTextWidth(text, height) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && zplTextWidth(`${cut}...`, height) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}...`;
}

/** Un renglón: el tamaño más grande (máx → mín) en que cabe; si no cabe ni al mínimo, se corta con «...». */
export function fitLine(text: string, maxWidth: number, maxHeight: number, minHeight: number): { text: string; height: number } {
  for (let height = maxHeight; height >= minHeight; height -= 2) {
    if (zplTextWidth(text, height) <= maxWidth) return { text, height };
  }
  return { text: truncateTo(text, minHeight, maxWidth), height: minHeight };
}

function wrapWords(text: string, height: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (zplTextWidth(next, height) <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Varios renglones: el tamaño más grande en que cabe en `maxLines`; si no, al mínimo y el último se corta. */
export function fitBlock(
  text: string,
  maxWidth: number,
  maxLines: number,
  maxHeight: number,
  minHeight: number
): { lines: string[]; height: number } {
  for (let height = maxHeight; height >= minHeight; height -= 2) {
    const lines = wrapWords(text, height, maxWidth);
    if (lines.length <= maxLines && lines.every((line) => zplTextWidth(line, height) <= maxWidth)) return { lines, height };
  }
  const lines = wrapWords(text, minHeight, maxWidth).map((line) => truncateTo(line, minHeight, maxWidth));
  if (lines.length <= maxLines) return { lines, height: minHeight };
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = truncateTo(`${kept[maxLines - 1]} ${lines.slice(maxLines).join(" ")}`, minHeight, maxWidth);
  return { lines: kept, height: minHeight };
}

/** ^FH: «_», «^» y «~» van en hexadecimal para que no corten el campo. */
const zplField = (text: string) => text.replace(/_/g, "_5F").replace(/\^/g, "_5E").replace(/~/g, "_7E");

/** Un ^XA…^XZ por etiqueta. Diseñado en puntos de 203 ppp y escalado a la cabeza elegida. */
export function labelsZpl(rawContents: LabelContent[], dpi: 203 | 300): string {
  // Solo letras de Latin-1 en la fuente de la Zebra: «×» y «·» van como «x» y «-».
  const safe = (text: string) => text.replace(/×/g, "x").replace(/·/g, "-").replace(/…/g, "...");
  const contents = rawContents.map((c) => ({
    user: safe(c.user),
    name: safe(c.name),
    product: safe(c.product),
    date: safe(c.date),
    corner: safe(c.corner),
  }));
  const k = dpi / 203;
  const d = (n: number) => Math.round(n * k);
  const W = 406;
  const H = 203;
  const mx = 14;
  const inner = W - mx * 2;

  return contents
    .map((c) => {
      const out: string[] = ["^XA", "^CI28", `^PW${d(W)}`, `^LL${d(H)}`, "^LH0,0", "^LT0", "^MNY"];
      const text = (x: number, y: number, height: number, value: string) =>
        out.push(`^FO${d(x)},${d(y)}^A0N,${d(height)},${d(height)}^FH^FD${zplField(value)}^FS`);

      let y = 10;
      const user = fitLine(c.user, inner, 48, 26);
      text(mx, y, user.height, user.text);
      y += user.height + 3;
      out.push(`^FO${d(mx)},${d(y)}^GB${d(inner)},${d(3)},${d(3)}^FS`);
      y += 3 + 6;

      if (c.name) {
        const name = fitLine(c.name, inner, 30, 20);
        text(mx, y, name.height, name.text);
        y += name.height + 5;
      }

      const footH = 21;
      const footY = H - 9 - footH;
      // Producto: el tamaño más grande (38 → 20) con los renglones que quepan en lo que queda arriba del pie.
      const room = footY - 3 - y;
      const linesAt = (h: number) => Math.max(1, Math.min(4, Math.floor((room + h * 0.14) / (h * 1.14))));
      let product = { lines: [c.product], height: 20 };
      for (let h = 38; h >= 20; h -= 2) {
        product = fitBlock(c.product, inner, linesAt(h), h, h);
        const fits = product.lines.every((line) => !line.endsWith("...")) && product.lines.length <= linesAt(h);
        if (fits) break;
        if (h === 20) product = fitBlock(c.product, inner, linesAt(20), 20, 20);
      }
      const gap = Math.round(product.height * 0.14);
      for (const line of product.lines) {
        text(mx, y, product.height, line);
        y += product.height + gap;
      }

      // Pie: la fecha completa manda; la esquina (orden o precio) toma lo que sobra, y de un número largo, el final.
      const date = fitLine(c.date, inner, footH, 16);
      text(mx, footY, date.height, date.text);
      const free = inner - zplTextWidth(date.text, date.height) - 24;
      if (c.corner && free > 40) {
        let corner = fitLine(c.corner, free, footH, 16);
        if (corner.text.endsWith("...")) {
          let tail = c.corner;
          while (tail.length > 3 && zplTextWidth(`...${tail}`, 16) > free) tail = tail.slice(1);
          corner = { text: `...${tail}`, height: 16 };
        }
        out.push(`^FO${d(mx)},${d(footY + footH - corner.height)}^FB${d(inner)},1,0,R^A0N,${d(corner.height)},${d(corner.height)}^FH^FD${zplField(corner.text)}^FS`);
      }

      out.push("^PQ1", "^XZ");
      return out.join("\n");
    })
    .join("\n");
}
