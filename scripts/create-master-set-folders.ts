/**
 * Crea (o rehace) las carpetas «Master Set» del dueño: una por set OP / EB, 4×4, 4 copias de cada carta normal.
 * Ver lib/tienda/masterSets.ts.
 *
 *   npm run folders:master-sets -- --owner=8 --dry             # qué haría (--owner = el ADMIN dueño, obligatorio)
 *   npm run folders:master-sets -- --owner=8                   # crea las que falten
 *   npm run folders:master-sets -- --owner=8 --sets=OP01,EB02  # solo esas
 *   npm run folders:master-sets -- --owner=8 --rebuild         # vuelve a llenar las que ya existen (conserva nombre y color)
 */
import prisma from "@/lib/prisma";
import {
  MASTER_SET_COLORS,
  MASTER_SET_COLUMNS,
  MASTER_SET_PREFIX,
  MASTER_SET_ROWS,
  masterSetCards,
  masterSetCodes,
  masterSetName,
  masterSetSlots,
} from "@/lib/tienda/masterSets";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const flag = (name: string) => process.argv.includes(`--${name}`);

async function ownerId(): Promise<number> {
  const id = Number(arg("owner"));
  if (!Number.isInteger(id) || id <= 0) throw new Error("Falta --owner=<userId> (el ADMIN dueño de las carpetas)");
  const user = await prisma.user.findUnique({ where: { id }, select: { role: true } });
  if (user?.role !== "ADMIN") throw new Error(`El usuario ${id} no es ADMIN`);
  return id;
}

async function main() {
  const dry = flag("dry");
  const rebuild = flag("rebuild");
  const only = arg("sets")?.toUpperCase().split(",").filter(Boolean);
  const userId = await ownerId();
  const codes = (await masterSetCodes()).filter((code) => !only || only.includes(code));
  const titles = new Map(
    (await prisma.set.findMany({ where: { region: null, code: { in: codes } }, select: { code: true, title: true } })).map((s) => [s.code!, s.title])
  );
  console.log(`Dueño ${userId} · ${codes.length} sets${dry ? " · DRY" : ""}`);

  for (const code of codes) {
    const cards = await masterSetCards(code);
    const { slots, totalPages } = masterSetSlots(cards.map((c) => c.id));
    const existing = await prisma.userList.findFirst({
      where: { userId, name: { startsWith: `${MASTER_SET_PREFIX}${code}` } },
      select: { id: true, name: true, _count: { select: { cards: true } } },
    });
    const label = `${code}: ${cards.length} cartas → ${slots.length} lugares, ${totalPages} páginas`;
    if (existing && !rebuild) {
      console.log(`= ${label} (ya existe #${existing.id}, ${existing._count.cards} lugares; --rebuild para rehacer)`);
      continue;
    }
    if (dry) {
      console.log(`${existing ? "↻" : "+"} ${label}`);
      continue;
    }
    await prisma.$transaction(async (tx) => {
      const list = existing
        ? await tx.userList.update({ where: { id: existing.id }, data: { totalPages, maxRows: MASTER_SET_ROWS, maxColumns: MASTER_SET_COLUMNS, isOrdered: true } })
        : await tx.userList.create({
            data: {
              userId,
              name: masterSetName(code, titles.get(code) ?? null),
              description: `Master set de ${code}: ${cards.length} cartas × 4 (playset), sin alternas.`,
              purpose: "GENERAL",
              isOrdered: true,
              maxRows: MASTER_SET_ROWS,
              maxColumns: MASTER_SET_COLUMNS,
              totalPages,
              color: MASTER_SET_COLORS[code] ?? null,
              isPublic: false,
            },
          });
      if (existing) await tx.userListCard.deleteMany({ where: { listId: list.id } });
      await tx.userListCard.createMany({ data: slots.map((slot) => ({ listId: list.id, quantity: 1, ...slot })) });
      console.log(`${existing ? "↻" : "+"} ${label} (#${list.id})`);
    }, { timeout: 60_000 });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
