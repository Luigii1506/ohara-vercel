/**
 * «Pegar lista» de /proxies (puro). Entiende lo que exportan los simuladores y las páginas de mazos de One Piece:
 *   4xOP01-016 · 4 OP01-016 · 4x OP01-016 Nami · OP01-016 x4 · Nami (OP01-016) ×4 · 1 Monkey.D.Luffy ST01-001
 * Un renglón sin cantidad = 1 (el líder suele venir así). Los códigos repetidos se suman.
 */

export type DecklistEntry = { code: string; quantity: number };

export type ParsedDecklist = {
  entries: DecklistEntry[];
  /** Renglones con texto que no traen un código reconocible (se le enseñan a la persona). */
  unparsed: string[];
  total: number;
};

/** OP01-016, ST01-001, EB01-001, PRB01-001, P-001, OP05-119_p1 (se ignora el sufijo). */
const CODE_RE = /\b((?:[A-Z]{1,4}\d{0,2})-\d{3})(?:_[A-Z0-9]+)?\b/i;
const LEADING_QTY_RE = /^\s*(\d{1,3})\s*[x×]?\s*(?=\S)/i;
const TRAILING_QTY_RE = /(?:^|\s)[x×]\s*(\d{1,3})\s*$|\s(\d{1,3})\s*[x×]\s*$/i;

/** Hasta 50 copias por carta: nadie imprime 400 de una carta por error de dedo. */
export const MAX_COPIES_PER_CARD = 50;

export function parseDecklist(text: string): ParsedDecklist {
  const order: string[] = [];
  const quantities = new Map<string, number>();
  const unparsed: string[] = [];

  for (const raw of text.split(/\r?\n/)) {
    // Comentarios y encabezados («// Leader», «# Main deck», «Leader:»).
    const trimmed = raw.replace(/\s+/g, " ").trim();
    if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("#")) continue;
    // «4xOP01-016» / «OP01-016x4»: se separa la cantidad para que el código quede suelto.
    const line = trimmed
      .replace(/^(\d{1,3})\s*[x×]\s*/i, "$1 ")
      .replace(/(-\d{3})[x×](\d{1,3})\b/i, "$1 x$2");

    const codeMatch = line.match(CODE_RE);
    if (!codeMatch) {
      if (!/^[A-Za-zÁÉÍÓÚáéíóúñÑ ]+:?$/.test(line) || line.length > 24) unparsed.push(line);
      continue;
    }
    const code = codeMatch[1].toUpperCase();

    // La cantidad va antes (4xOP01-016) o al final (OP01-016 x4); si no hay, 1.
    const withoutCode = line.replace(codeMatch[0], " ").trim();
    let quantity = 1;
    const leading = line.match(LEADING_QTY_RE);
    if (leading && !line.trimStart().toUpperCase().startsWith(code)) {
      quantity = Number(leading[1]);
    } else {
      const trailing = withoutCode.match(TRAILING_QTY_RE);
      if (trailing) quantity = Number(trailing[1] ?? trailing[2]);
    }
    if (!Number.isFinite(quantity) || quantity <= 0) continue;

    if (!quantities.has(code)) order.push(code);
    quantities.set(code, Math.min(MAX_COPIES_PER_CARD, (quantities.get(code) ?? 0) + quantity));
  }

  const entries = order.map((code) => ({ code, quantity: quantities.get(code) ?? 1 }));
  return { entries, unparsed, total: entries.reduce((sum, entry) => sum + entry.quantity, 0) };
}
