/**
 * Pesos escritos a mano → centavos (puro, lo usan el chat, la API y Studio).
 * Vale: «200», «$1,500», «1500.50», «200 pesos», «$80 mxn». Cualquier otra cosa = null (no se adivina).
 */

/** Tope por deuda: un millón de pesos (un número pegado de más no debe inflar el total). */
export const DEBT_MAX_CENTS = 100_000_000;

const PESOS_RE = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d{1,9})(?:\.(\d{1,2}))?\s*(?:pesos?|mxn|m\.?n\.?)?$/i;

export function parsePesos(text: string | null | undefined): number | null {
  const match = PESOS_RE.exec((text ?? "").trim());
  if (!match) return null;
  const cents = Number(match[1].replace(/,/g, "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents <= DEBT_MAX_CENTS ? cents : null;
}

/** 125050 → «$1,250.50»; sin centavos si es cerrado («$1,250»). */
export function formatPesos(cents: number): string {
  return `$${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}
