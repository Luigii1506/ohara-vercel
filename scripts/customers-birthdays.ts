/**
 * Cumpleaños desde TODO el chat guardado: «mi cumpleaños es el 18 de diciembre», «cumplo el 3 de mayo», «hoy es mi
 * cumple»… → ficha del cliente (lib/customers/birthdays.ts). De aquí en adelante el ingest lo hace solo.
 *
 *   npm run customers:birthdays            # guarda
 *   npm run customers:birthdays -- --dry   # solo enseña qué encontró
 *
 * Idempotente: lo que puso el dueño no se toca; del chat, lo último que dijo cada quien manda.
 */
import "dotenv/config";
import prisma from "@/lib/prisma";
import { birthdayLabel } from "@/lib/customers/birthday";
import { saveBirthdaysFromChat } from "@/lib/customers/birthdays";

const dry = process.argv.includes("--dry");

async function main() {
  const rows = await prisma.liveStreamEvent.findMany({
    where: {
      platform: "palmstreet",
      kind: "chat",
      OR: ["cumple", "cumplo", "naci", "nací", "birthday", "bday"].map((w) => ({ text: { contains: w, mode: "insensitive" as const } })),
    },
    orderBy: { createdAt: "asc" },
    select: { userId: true, username: true, avatarUrl: true, text: true, createdAt: true, liveId: true },
  });
  const res = await saveBirthdaysFromChat(
    rows.map((r) => ({ userId: r.userId, username: r.username, avatarUrl: r.avatarUrl, text: r.text, at: r.createdAt, liveId: r.liveId })),
    { dry }
  );
  for (const f of res.found) console.log(`${f.username}: ${birthdayLabel(f.birthday)}`);
  console.log(`${rows.length} mensajes revisados · ${res.found.length} personas con cumpleaños · ${dry ? "(prueba, nada guardado)" : `${res.saved} guardados`}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
