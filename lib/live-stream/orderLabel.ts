/**
 * Etiqueta de una orden del live (Zebra ZD421, papel 2 × 1 pulgadas; dueño 2026-12-23): SOLO quién la compró
 * (@usuario y su nombre corto si lo tenemos: «Juan P.», dueño 2026-12-24), cuándo la compró y, ya despachada, cuándo se despachó (dueño 2026-12-31). Sin lo que compró ni precio (dueño: «no quiero mostrar el contenido»). Puro: lo usan la vista previa, la impresión por la ventana del navegador (HTML a
 * tamaño real) y la impresión directa a la Zebra (ZPL por Zebra Browser Print).
 *
 * El ticket de fichas (dueño 2026-12-31) es otra etiqueta del mismo papel: «FICHA» o «5 FICHAS», su @usuario y la fecha y hora de la compra.
 */

export type OrderLabel = {
  orderId: number;
  username: string;
  /** Nombre corto («Juan P.», de su dirección de Palmstreet o la que nos dejó); null = no lo sabemos. */
  name: string | null;
  /** ISO de la compra; sin compra (Clientes), ahora. */
  createdAt: string;
  /** Es de una compra: el pie dice «Compra» y «Despacho». */
  bought?: boolean;
  /** ISO de cuándo se despachó; null = todavía no. */
  dispatchedAt?: string | null;
  /** Cuántas fichas dio esa compra. */
  fichas?: number;
};

/** order = la de siempre · ficha = el ticket de sus fichas. */
export type LabelKind = "order" | "ficha";

export type LabelPrintMode = "dialog" | "zebra";
export type LabelAuto = "off" | "new" | "dispatch";

export type LabelSettings = {
  /** dialog = ventana de impresión del navegador (cualquier compu) · zebra = directo con Zebra Browser Print. */
  mode: LabelPrintMode;
  /** Puntos por pulgada de la cabeza (ZD421: 203 o 300). Solo para el modo directo. */
  dpi: 203 | 300;
  /** Imprimir sola: nunca, al entrar cada compra o al despachar. */
  auto: LabelAuto;
  /** Imprimir solo el ticket de cada compra que da fichas. null = sí, en la compu donde ya se imprimen etiquetas (`printsFichas`). */
  fichas: boolean | null;
};

export const DEFAULT_LABEL_SETTINGS: LabelSettings = { mode: "dialog", dpi: 203, auto: "off", fichas: null };

/** Tamaño del papel. */
export const LABEL_WIDTH_IN = 2;
export const LABEL_HEIGHT_IN = 1;

export function parseLabelSettings(raw: unknown): LabelSettings {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<LabelSettings>;
  return {
    mode: value.mode === "zebra" ? "zebra" : "dialog",
    dpi: value.dpi === 300 ? 300 : 203,
    auto: value.auto === "new" || value.auto === "dispatch" ? value.auto : "off",
    fichas: typeof value.fichas === "boolean" ? value.fichas : null,
  };
}

/** ¿Este navegador imprime solo los tickets de fichas? Sin elegirlo, solo donde ya se usó la impresora: que un teléfono no abra ventanas de impresión. */
export const printsFichas = (settings: LabelSettings, usedBefore: boolean) => settings.fichas ?? (usedBefore || settings.mode === "zebra" || settings.auto !== "off");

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

/** { date: «23 dic 2026», time: «19:42» } en la zona dada. */
export function labelDate(iso: string, timeZone: string): { date: string; time: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: "", time: "" };
  const parts = Object.fromEntries(DATE_PARTS(timeZone).formatToParts(date).map((part) => [part.type, part.value]));
  return { date: `${parts.day} ${String(parts.month).replace(".", "")} ${parts.year}`, time: `${parts.hour}:${parts.minute}` };
}

export type LabelContent = {
  /** «@usuario». */
  user: string;
  /** Nombre corto («Juan P.»); vacío si no lo sabemos (o si es igual al usuario). */
  name: string;
  /** «FICHA» o «5 FICHAS», arriba y en grande; vacío en la etiqueta normal. */
  ficha: string;
  /** El pie, de arriba a abajo: { title: «Compra», date: «23 dic 2026», time: «19:42» }. Sin título cuando solo es la fecha. */
  rows: { title: string; date: string; time: string }[];
};

const NAME_PARTICLES = new Set(["de", "del", "la", "las", "los", "y", "e", "da", "das", "do", "dos", "van", "von", "di", "le"]);

/** Letras latinas con acentos y ñ (sin la bandera «u»: el tsconfig no la deja). */
const LETTER = "A-Za-zÀ-ÖØ-öø-ÿĀ-ž";
const LETTER_RE = new RegExp(`[${LETTER}]`);

/** «JUAN» / «juan» → «Juan»; lo que ya trae mayúsculas y minúsculas se deja. */
function tidyWord(word: string) {
  const lower = word.toLocaleLowerCase("es-MX");
  if (word !== lower && word !== word.toLocaleUpperCase("es-MX")) return word;
  return lower.replace(new RegExp(`(^|[-'’])([${LETTER}])`, "g"), (_, sep: string, ch: string) => sep + ch.toLocaleUpperCase("es-MX"));
}

/**
 * Nombre corto para la etiqueta (dueño 2026-12-24: «un nombre y la primera letra de su apellido»):
 * «Juan Pérez García» → «Juan P.» · «María de la Cruz» → «María C.» · «JUAN» → «Juan». Nunca el nombre completo.
 */
export function shortLabelName(name: string | null | undefined): string | null {
  const words = String(name ?? "")
    .replace(new RegExp(`[^${LETTER}\\s'’.-]`, "g"), " ")
    .split(/\s+/)
    .map((word) => word.replace(/^[.'’-]+|[.'’-]+$/g, ""))
    .filter((word) => LETTER_RE.test(word));
  if (!words.length) return null;
  const first = tidyWord(words[0]);
  const surname = words.slice(1).find((word) => !NAME_PARTICLES.has(word.toLocaleLowerCase("es-MX")));
  const initial = surname?.match(LETTER_RE)?.[0]?.toLocaleUpperCase("es-MX");
  return initial ? `${first} ${initial}.` : first;
}

export function labelContent(label: OrderLabel, timeZone: string, kind: LabelKind = "order"): LabelContent {
  const username = printable(label.username).replace(/^@+/, "");
  const name = printable(shortLabelName(label.name));
  const row = (title: string, iso: string) => ({ title, ...labelDate(iso, timeZone) });
  const count = label.fichas ?? 1;
  const user = username ? `@${username}` : "@—";
  if (kind === "ficha") return { user, name: "", ficha: count === 1 ? "FICHA" : `${count} FICHAS`, rows: [row("", label.createdAt)] };
  return {
    user,
    // Si el nombre es el mismo usuario, no se repite.
    name: name && name.toLowerCase() !== username.toLowerCase() ? name : "",
    ficha: "",
    rows: label.bought ? [row("Compra", label.createdAt), ...(label.dispatchedAt ? [row("Despacho", label.dispatchedAt)] : [])] : [row("", label.createdAt)],
  };
}

/** Etiqueta de ejemplo (vista previa y «Imprimir prueba»): despachada en ese momento, comprada 25 minutos antes. */
export const sampleLabel = (now: Date, fichas = 1): OrderLabel => ({
  orderId: 0,
  username: "ohara_tcg",
  name: "Juan P.",
  createdAt: new Date(now.getTime() - 25 * 60_000).toISOString(),
  bought: true,
  dispatchedAt: now.toISOString(),
  fichas,
});

// ─── HTML a tamaño real (ventana de impresión y vista previa) ──────────────────

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Documento con una página de 2 × 1 in por etiqueta. Negro puro y letra gruesa (térmica). @usuario grande en 1 renglón,
 * el nombre en hasta 2 renglones y abajo cada fecha (izq.) con su hora (der.). En el ticket de fichas, arriba va «FICHA» en una franja negra. El script achica cada uno hasta que quepa.
 */
export function labelsHtml(contents: LabelContent[], options?: { preview?: boolean }): string {
  const pages = contents
    .map(
      (c) => `<section class="label">
  ${c.ficha ? `<div class="ficha">${escapeHtml(c.ficha)}</div>` : ""}
  <div class="user fit" data-max="21" data-min="10">${escapeHtml(c.user)}</div>
  <div class="name" data-max="15" data-min="8">${escapeHtml(c.name)}</div>
  <div class="foot${c.rows.length > 1 ? " two" : ""}">${c.rows.map((r) => `${r.title ? `<span class="what">${escapeHtml(r.title)}</span>` : ""}<span>${escapeHtml(r.date)}</span><span class="time">${escapeHtml(r.time)}</span>`).map((row) => `<div>${row}</div>`).join("")}</div>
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
    padding: 0.05in 0.07in 0.045in; display: flex; flex-direction: column;
    break-after: page; page-break-after: always;
  }
  .label:last-child { break-after: auto; page-break-after: auto; }
  .user { font-size: 21pt; font-weight: 800; line-height: 1.05; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    padding-bottom: 2pt; border-bottom: 1.4pt solid #000; }
  .name { flex: 1; min-height: 0; font-size: 15pt; font-weight: 700; line-height: 1.12; margin-top: 3pt; overflow: hidden;
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; word-break: break-word; }
  .ficha { background: #000; color: #fff; margin-bottom: 3pt; padding: 1pt 0 1.5pt; text-align: center; font-size: 19pt; font-weight: 900; line-height: 1; letter-spacing: 0.06em; white-space: nowrap; }
  .foot { margin-top: auto; padding-top: 2pt; font-size: 10pt; font-weight: 800; line-height: 1.12; white-space: nowrap; }
  .foot.two { font-size: 9pt; }
  .foot div { display: flex; align-items: baseline; gap: 4pt; }
  .foot .what { width: 0.62in; }
  .foot .time { margin-left: auto; }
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
  // Nombre: hasta 2 renglones dentro del espacio que queda; se mide sin el recorte «…».
  var linesOf = function (el) {
    var lh = parseFloat(getComputedStyle(el).lineHeight) || 12;
    return { lh: lh, lines: Math.max(1, Math.min(2, Math.floor((el.clientHeight + 0.5) / lh))) };
  };
  var tall = function (el) {
    var m = linesOf(el);
    // Renglones de verdad: scrollHeight nunca baja del alto de la caja y con espacio de sobra la letra se iba al mínimo.
    var range = document.createRange(), tops = {};
    range.selectNodeContents(el);
    Array.prototype.forEach.call(range.getClientRects(), function (r) { tops[Math.round(r.top)] = 1; });
    var used = Object.keys(tops).length;
    return used <= m.lines && used * m.lh <= el.clientHeight + 1;
  };
  document.querySelectorAll(".fit").forEach(function (el) { shrink(el, wide); });
  document.querySelectorAll(".name").forEach(function (el) {
    if (!el.textContent) return;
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
  // Solo letras de Latin-1 en la fuente de la Zebra.
  const safe = (text: string) => text.replace(/×/g, "x").replace(/·/g, "-").replace(/…/g, "...");
  const contents = rawContents.map((c) => ({ user: safe(c.user), name: safe(c.name), ficha: safe(c.ficha), rows: c.rows.map((r) => ({ title: r.title, date: safe(r.date), time: safe(r.time) })) }));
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
      if (c.ficha) {
        // Franja negra con letra blanca (^FR = al revés de lo que tiene debajo), centrada.
        const band = 54;
        out.push(`^FO${d(mx)},${d(y)}^GB${d(inner)},${d(band)},${d(band)}^FS`);
        out.push(`^FO${d(mx)},${d(y + 7)}^FR^FB${d(inner)},1,0,C^A0N,${d(46)},${d(50)}^FH^FD${zplField(c.ficha)}^FS`);
        y += band + 10;
      }
      const user = fitLine(c.user, inner, 62, 30);
      text(mx, y, user.height, user.text);
      y += user.height + 3;
      out.push(`^FO${d(mx)},${d(y)}^GB${d(inner)},${d(3)},${d(3)}^FS`);
      y += 3 + 7;

      const footH = c.rows.length > 1 ? 23 : 26;
      const rowH = footH + 3;
      const footY = H - 9 - footH - rowH * (c.rows.length - 1);
      if (c.name) {
        // Nombre: el tamaño más grande (42 → 20) en hasta 2 renglones que quepan arriba del pie.
        const room = footY - 4 - y;
        const linesAt = (h: number) => Math.max(1, Math.min(2, Math.floor((room + h * 0.14) / (h * 1.14))));
        let name = fitBlock(c.name, inner, linesAt(20), 20, 20);
        for (let h = 42; h >= 20; h -= 2) {
          const block = fitBlock(c.name, inner, linesAt(h), h, h);
          if (block.lines.every((line) => !line.endsWith("...")) && block.lines.length <= linesAt(h)) {
            name = block;
            break;
          }
        }
        const gap = Math.round(name.height * 0.14);
        for (const line of name.lines) {
          text(mx, y, name.height, line);
          y += name.height + gap;
        }
      }

      // Pie: qué fue, la fecha a la izquierda y la hora a la derecha.
      c.rows.forEach((row, i) => {
        const at = footY + rowH * i;
        if (row.title) text(mx, at, footH, row.title);
        text(row.title ? mx + 104 : mx, at, footH, row.date);
        out.push(`^FO${d(mx)},${d(at)}^FB${d(inner)},1,0,R^A0N,${d(footH)},${d(footH)}^FH^FD${zplField(row.time)}^FS`);
      });

      out.push("^PQ1", "^XZ");
      return out.join("\n");
    })
    .join("\n");
}
