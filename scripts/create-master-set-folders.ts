/**
 * Crea (o rehace) las carpetas «Master Set» del dueño: una por set OP / EB, 4×4, 4 copias de cada carta normal.
 * Ver lib/tienda/masterSets.ts.
 *
 *   npm run folders:master-sets -- --owner=8 --dry             # qué haría (--owner = el ADMIN dueño, obligatorio)
 *   npm run folders:master-sets -- --owner=8                   # crea las que falten y marca las que ya existen (masterSetCode, no se borran)
 *   npm run folders:master-sets -- --owner=8 --sets=OP01,EB02  # solo esas
 *   npm run folders:master-sets -- --owner=8 --rebuild         # vuelve a llenar las que ya existen (conserva nombre y color)
 */
import prisma from "@/lib/prisma";
import { ensureMasterSetFolder, masterSetCards, masterSetCodes, masterSetSlots } from "@/lib/tienda/masterSets";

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
    const label = `${code}: ${cards.length} cartas → ${slots.length} lugares, ${totalPages} páginas`;
    if (dry) {
      console.log(`· ${label}`);
      continue;
    }
    const result = await ensureMasterSetFolder(userId, code, { rebuild, title: titles.get(code) ?? null });
    console.log(`${result.created ? "+" : rebuild ? "↻" : "="} ${label} (#${result.id})`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
