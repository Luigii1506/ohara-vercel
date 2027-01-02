import type { SupportTotals } from "./support";

const num = (value: number) => value.toLocaleString("es-MX");
export const tipLabel = (mxn: number) => `$${mxn.toLocaleString("es-MX", { minimumFractionDigits: mxn % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const coinsLabel = (coins: number) => `${num(coins)} ${coins === 1 ? "moneda" : "monedas"}`;

/** «$100 · 13 monedas» (vacío si nunca ha dado nada). Un regalo que llegó sin valor se cuenta como regalo. */
export function supportLabel({ tipsMxn, gifts, coins }: SupportTotals): string {
  return [tipsMxn > 0 && tipLabel(tipsMxn), coins > 0 ? coinsLabel(coins) : gifts > 0 && `${num(gifts)} ${gifts === 1 ? "regalo" : "regalos"}`].filter(Boolean).join(" · ");
}
