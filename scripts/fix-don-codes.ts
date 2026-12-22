/**
 * DON!! de OP14 en adelante dados de alta como «DON-001» / set «DON» (dueño 2026-12-21: «a partir de OP15 si tengo el
 * tipo como DON no me aparecen»). El filtro «Código» busca el texto (OP15) dentro del código de la carta, así que no salían.
 *
 * Los deja como los viejos (OP13-DON, OP14-DON…): código `<SET>-DON`, setCode del set, el set en inglés (OP16 estaba
 * ligado al japonés), cada dibujo es una carta base y su dorada / Special Foil es su alterna. Los de Double Pack van como
 * los viejos (DP08-DON: setCode «DON»), con el personaje en el nombre para que se encuentren buscando. Crea los Double Pack 12 y 13 que TCGplayer tiene y
 * nosotros no (imagen de TCGplayer → R2). El mapeo sale del espejo de TCGplayer (`TcgCatalogProduct.metadata.groupName`).
 *
 *   npx tsx --env-file=.env.local --tsconfig tsconfig.scripts.json scripts/fix-don-codes.ts [--dry]
 */
import { prisma } from "@/lib/prisma";
import { computeCollectionOrder } from "@/lib/cards/collectionOrder";
import { uploadTcgplayerCardImage } from "@/lib/services/pendingCardImage";

const DRY = process.argv.includes("--dry");

const SET = { OP14: 233, OP15: 942, OP16: 943, OP16_JP: 1035, OP17: 1018, OP18: 1244, EB05: 1239 } as const;

type Fix = {
  id: number;
  code: string;
  setCode: string;
  name: string;
  /** Carta base de la que es alterna (dorada / Special Foil). */
  baseOf?: number;
  alias?: string;
  setId: number;
};

const base = (id: number, code: string, setCode: string, name: string, setId: number): Fix => ({ id, code, setCode, name, setId });
const gold = (id: number, of: number, code: string, setCode: string, name: string, setId: number, alias: string): Fix => ({
  id,
  code,
  setCode,
  name,
  baseOf: of,
  alias,
  setId,
});

const FIXES: Fix[] = [
  // OP14-EB04: The Azure Sea's Seven (Mihawk ya era OP14-DON; Egghead es la de EB04).
  base(32559, "EB04-DON", "EB04", "DON!! EB04 Egghead", SET.OP14),
  gold(32560, 32559, "EB04-DON", "EB04", "DON!! EB04 Egghead", SET.OP14, "DON!! EB04 Egghead Gold"),
  base(32562, "DP09-DON", "DON", "DON!! Double Pack V9 Doflamingo", SET.OP14),
  base(32563, "DP09-DON", "DON", "DON!! Double Pack V9 Crocodile", SET.OP14),
  // OP15: Adventure on Kami's Island
  base(32568, "OP15-DON", "OP15", "DON!! OP15 Luffy", SET.OP15),
  gold(32569, 32568, "OP15-DON", "OP15", "DON!! OP15 Luffy", SET.OP15, "DON!! OP15 Luffy Gold"),
  base(32570, "DP10-DON", "DON", "DON!! Double Pack V10 Enel Lightning", SET.OP15),
  base(32571, "DP10-DON", "DON", "DON!! Double Pack V10 Sky Island Map", SET.OP15),
  // OP16: The Time of Battle (estaban ligadas al set japonés)
  base(32575, "OP16-DON", "OP16", "DON!! OP16", SET.OP16),
  gold(32576, 32575, "OP16-DON", "OP16", "DON!! OP16", SET.OP16, "DON!! OP16 Gold"),
  base(32577, "DP11-DON", "DON", "DON!! Double Pack V11 Luffy and Ace", SET.OP16),
  base(32578, "DP11-DON", "DON", "DON!! Double Pack V11 Impel Down", SET.OP16),
  // OP17: The World's Strongest Warriors (4 dibujos, cada uno con su dorada / Special Foil)
  base(32589, "OP17-DON", "OP17", "DON!! OP17", SET.OP17),
  gold(32585, 32589, "OP17-DON", "OP17", "DON!! OP17", SET.OP17, "DON!! OP17 Gold"),
  base(32590, "OP17-DON", "OP17", "DON!! OP17 Luffy and Loki", SET.OP17),
  gold(32586, 32590, "OP17-DON", "OP17", "DON!! OP17 Luffy and Loki", SET.OP17, "DON!! OP17 Luffy and Loki Gold"),
  base(32591, "OP17-DON", "OP17", "DON!! OP17 Rocks", SET.OP17),
  gold(32587, 32591, "OP17-DON", "OP17", "DON!! OP17 Rocks", SET.OP17, "DON!! OP17 Rocks Special Foil"),
  base(32592, "OP17-DON", "OP17", "DON!! OP17 Four Emperors", SET.OP17),
  gold(32588, 32592, "OP17-DON", "OP17", "DON!! OP17 Four Emperors", SET.OP17, "DON!! OP17 Four Emperors Gold"),
  // OP18: The Dominance of God
  base(33830, "OP18-DON", "OP18", "DON!! OP18", SET.OP18),
  gold(33831, 33830, "OP18-DON", "OP18", "DON!! OP18", SET.OP18, "DON!! OP18 Gold"),
  // EB05: Heroines Edition Vol. 2 (normal y Alternate Art, cada una con su dorada)
  base(33832, "EB05-DON", "EB05", "DON!! EB05", SET.EB05),
  gold(33833, 33832, "EB05-DON", "EB05", "DON!! EB05", SET.EB05, "DON!! EB05 Gold"),
  base(33834, "EB05-DON", "EB05", "DON!! EB05 Alternate Art", SET.EB05),
  gold(33835, 33834, "EB05-DON", "EB05", "DON!! EB05 Alternate Art", SET.EB05, "DON!! EB05 Alternate Art Gold"),
];

/** Los que TCGplayer tiene y nosotros no. */
const MISSING = [
  { productId: 715681, code: "DP12-DON", name: "DON!! Double Pack V12 Shanks", setId: SET.OP17 },
  { productId: 715682, code: "DP12-DON", name: "DON!! Double Pack V12 Rocks D. Xebec", setId: SET.OP17 },
  { productId: 735286, code: "DP13-DON", name: "DON!! Double Pack V13 Monkey.D.Luffy", setId: SET.OP18 },
  { productId: 735287, code: "DP13-DON", name: "DON!! Double Pack V13 Saint Gunko", setId: SET.OP18 },
];

async function main() {
  const ids = FIXES.map((f) => f.id);
  const cards = await prisma.card.findMany({
    where: { id: { in: ids } },
    select: { id: true, code: true, name: true, category: true, setCode: true, baseCardId: true, sets: { select: { setId: true } } },
  });
  const byId = new Map(cards.map((c) => [c.id, c]));
  for (const f of FIXES) {
    const c = byId.get(f.id);
    if (!c) throw new Error(`No existe la carta ${f.id}`);
    if (c.category !== "DON") throw new Error(`${f.id} no es DON (${c.category})`);
  }

  // Bases primero: una alterna apunta a su base, que ya debe tener su código nuevo.
  const ordered = [...FIXES].sort((a, b) => Number(Boolean(a.baseOf)) - Number(Boolean(b.baseOf)));
  for (const f of ordered) {
    const c = byId.get(f.id)!;
    const isAlt = Boolean(f.baseOf);
    const order = isAlt ? "1" : "0";
    const collectionOrder = computeCollectionOrder({ id: f.id, code: f.code, category: "DON", baseCardId: f.baseOf ?? null, order });
    const setIds = c.sets.map((s) => s.setId);
    const relink = !setIds.includes(f.setId) || setIds.includes(SET.OP16_JP);
    console.log(
      `${DRY ? "[dry] " : ""}${f.id}: ${c.code} «${c.name}» → ${f.code} «${f.name}»${isAlt ? ` (alterna de ${f.baseOf})` : ""}` +
        (relink ? ` · set ${setIds.join(",") || "—"} → ${f.setId}` : ""),
    );
    if (DRY) continue;
    await prisma.$transaction(async (tx) => {
      await tx.card.update({
        where: { id: f.id },
        data: {
          code: f.code,
          setCode: f.setCode,
          name: f.name,
          alias: f.alias ?? null,
          baseCardId: f.baseOf ?? null,
          alternateArt: isAlt ? "Alternate Art" : null,
          isFirstEdition: !isAlt,
          order,
          collectionOrder,
          language: "en",
        },
      });
      if (relink) {
        await tx.cardSet.deleteMany({ where: { cardId: f.id, setId: SET.OP16_JP } });
        if (!setIds.includes(f.setId)) await tx.cardSet.create({ data: { cardId: f.id, setId: f.setId } });
      }
    });
  }

  for (const m of MISSING) {
    const exists = await prisma.card.findFirst({ where: { tcgplayerProductId: String(m.productId) }, select: { id: true } });
    if (exists) {
      console.log(`${m.productId}: ya existe (${exists.id})`);
      continue;
    }
    const prod = await prisma.tcgCatalogProduct.findUnique({ where: { productId: m.productId } });
    if (!prod) throw new Error(`Producto ${m.productId} no está en el espejo de TCGplayer`);
    console.log(`${DRY ? "[dry] " : ""}crear ${m.code} «${m.name}» (TCGplayer ${m.productId}: ${prod.name}) en set ${m.setId}`);
    if (DRY) continue;
    const filename = `${m.code}-tcg${m.productId}-${Date.now().toString(36)}`;
    const { src, pendingImage } = await uploadTcgplayerCardImage(m.productId, filename);
    const card = await prisma.card.create({
      data: {
        name: m.name,
        code: m.code,
        setCode: "DON",
        category: "DON",
        src,
        pendingImage,
        tcgUrl: prod.url ?? null,
        tcgplayerProductId: String(m.productId),
        tcgplayerLinkStatus: true,
        priceCurrency: "USD",
        order: "0",
        isFirstEdition: true,
        region: "US",
        language: "en",
        sets: { create: [{ setId: m.setId }] },
      },
      select: { id: true },
    });
    await prisma.card.update({
      where: { id: card.id },
      data: { collectionOrder: computeCollectionOrder({ id: card.id, code: m.code, category: "DON", baseCardId: null, order: "0" }) },
    });
    await prisma.tcgCatalogProduct.update({ where: { productId: m.productId }, data: { linkedCardId: card.id, linkedAt: new Date() } });
    console.log(`  → carta ${card.id}${pendingImage ? " (imagen pendiente)" : ""}`);
  }
  console.log(DRY ? "Simulación: no se cambió nada." : "Listo.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
