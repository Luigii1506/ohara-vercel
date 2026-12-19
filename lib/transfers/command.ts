/**
 * «!cambio OP12-004 @ozen» en el chat del live (puro, sin servidor).
 *
 * - Una o varias cartas por código (OP12-004, ST03-013, EB01-061, PRB01-001, P-001),
 *   con cantidad opcional pegada o suelta: «2x OP12-004», «OP12-004 x2», «OP12-004x2».
 * - A quién: «@usuario» (o la palabra que no es código, si no puso @).
 * Regresa null si no es el comando o le falta la carta o el usuario.
 */

const COMMAND_RE = /^\s*!\s*cambio\b(.*)$/i;
const CODE_RE = /^([A-Z]{1,4}\d{0,3}-\d{2,3})$/i;
const CODE_QTY_RE = /^([A-Z]{1,4}\d{0,3}-\d{2,3})x(\d{1,2})$/i;
// Con RegExp(): el target de TS no acepta el flag /u literal.
const HANDLE_RE = new RegExp("^[\\p{L}\\p{N}_.\\-]{2,40}$", "u");
const QTY_RE = /^(?:x(\d{1,2})|(\d{1,2})x?)$/i;

export type TransferCommand = { codes: { code: string; quantity: number }[]; to: string };

export function parseTransferCommand(text: string | null | undefined): TransferCommand | null {
  const match = COMMAND_RE.exec(text ?? "");
  if (!match) return null;
  const tokens = match[1].split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean);
  const codes = new Map<string, number>();
  let to: string | null = null;
  let loose: string | null = null;
  let pendingQty: number | null = null;
  let lastCode: string | null = null;

  const add = (code: string, qty: number) => {
    const key = code.toUpperCase();
    codes.set(key, Math.min(20, (codes.get(key) ?? 0) + Math.max(1, qty)));
    lastCode = key;
  };

  for (const token of tokens) {
    if (token.startsWith("@")) {
      const name = token.replace(/^@+/, "").trim();
      if (name && !to) to = name;
      continue;
    }
    const withQty = CODE_QTY_RE.exec(token);
    if (withQty) {
      add(withQty[1], Number(withQty[2]));
      pendingQty = null;
      continue;
    }
    if (CODE_RE.test(token)) {
      add(token, pendingQty ?? 1);
      pendingQty = null;
      continue;
    }
    const qty = QTY_RE.exec(token);
    if (qty) {
      const n = Number(qty[1] ?? qty[2]);
      // «x2» después de una carta = de esa; «2x» antes = de la siguiente.
      if (qty[1] && lastCode) codes.set(lastCode, Math.min(20, (codes.get(lastCode) ?? 1) - 1 + n));
      else pendingQty = n;
      continue;
    }
    if (!loose && HANDLE_RE.test(token)) loose = token;
  }

  const target = to ?? loose;
  if (!codes.size || !target) return null;
  return { codes: Array.from(codes, ([code, quantity]) => ({ code, quantity })), to: target };
}
