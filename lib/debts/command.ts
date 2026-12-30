import { parsePesos } from "./money";

/**
 * «!debo una caja de OP12» en el chat del live (puro, sin servidor): todo lo que va después de «!debo» es la deuda.
 *
 * - Con o sin comillas: `!debo "una caja"` = una caja.
 * - Si lo escrito es SOLO dinero («200», «$1,500», «200 pesos») ya queda con ese precio. Con más texto
 *   («2 cajas de $500») no se adivina: se guarda el texto y el dueño le pone el precio.
 * Regresa null si no es el comando o no escribió nada.
 */

export const DEBT_TEXT_MAX = 300;

const COMMAND_RE = /^\s*!\s*debo(?![a-zà-öø-ÿ_])([\s\S]*)$/i;
const QUOTE = "[\"'`“”„«»‘’]";
const QUOTED_RE = new RegExp(`^${QUOTE}+([^"'\`“”„«»‘’]*)${QUOTE}+$`);
// Con RegExp(): el target de TS no acepta el flag /u literal.
const SOMETHING_RE = new RegExp("[\\p{L}\\p{N}\\p{Extended_Pictographic}]", "u");

export type DebtCommand = { text: string; amountCents: number | null };

export function parseDebtCommand(message: string | null | undefined): DebtCommand | null {
  const match = COMMAND_RE.exec(message ?? "");
  if (!match) return null;
  const written = match[1].replace(/\s+/g, " ").replace(/^[\s:=,\-–—]+/, "").trim();
  const text = Array.from(QUOTED_RE.exec(written)?.[1].trim() ?? written).slice(0, DEBT_TEXT_MAX).join("");
  if (!SOMETHING_RE.test(text)) return null;
  return { text, amountCents: parsePesos(text) || null };
}
