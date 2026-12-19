import { prisma } from "@/lib/prisma";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";

/**
 * Tipo de cambio automático de una carpeta en pesos: el del día (lib/fx/usdMxn.ts),
 * guardado en `UserList.exchangeRate` para que TODO (página, carrito, cobro) use
 * el mismo número. Se refresca al abrir la carpeta y al cobrar; si la API no
 * responde se queda el último guardado.
 */
export async function refreshAutoRate(listId: number): Promise<void> {
  const list = await prisma.userList.findUnique({
    where: { id: listId },
    select: { displayCurrency: true, exchangeRate: true, exchangeRateAuto: true },
  });
  if (!list?.exchangeRateAuto || (list.displayCurrency || "USD").toUpperCase() !== "MXN") return;
  try {
    const { rate } = await getUsdMxnRate();
    const rounded = Math.round(rate * 10000) / 10000;
    if (Number(list.exchangeRate) !== rounded) {
      await prisma.userList.update({ where: { id: listId }, data: { exchangeRate: rounded } });
    }
  } catch (error) {
    console.error("[lists] tipo de cambio automático", error);
  }
}
