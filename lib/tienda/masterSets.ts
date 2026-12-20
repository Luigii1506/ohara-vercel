import prisma from "@/lib/prisma";
import type { TiendaFolder } from "@/lib/tienda/hub";

/**
 * Carpetas «Master Set» (dueño 2026-12-19): una carpeta por set OP / EB, 4×4, con el playset de cada carta del set
 * (4 copias de la versión normal US, sin alternas ni DON!!), en orden de código: la fila 1 de la página 1 = 4× OP01-001.
 * Son carpetas normales del dueño (privadas, General); se reconocen por el nombre (`MASTER_SET_PREFIX`).
 * En /tienda → Carpetas, solo un ADMIN las ve con el interruptor «Master sets».
 * Crear / rehacer: `npm run folders:master-sets -- [--sets=OP01,EB02] [--rebuild] [--dry]`.
 */

export const MASTER_SET_PREFIX = "Master Set ";
export const MASTER_SET_COPIES = 4;
export const MASTER_SET_ROWS = 4;
export const MASTER_SET_COLUMNS = 4;

/** Color de cada set (portada de la carpeta). Se puede cambiar en «Editar carpeta»; el script no lo pisa si ya existe. */
export const MASTER_SET_COLORS: Record<string, string> = {
  OP01: "#DC2626",
  OP02: "#EA580C",
  OP03: "#2563EB",
  OP04: "#CA8A04",
  OP05: "#7C3AED",
  OP06: "#16A34A",
  OP07: "#0891B2",
  OP08: "#BE123C",
  OP09: "#475569",
  OP10: "#7F1D1D",
  OP11: "#FACC15",
  OP12: "#0D9488",
  OP13: "#F97316",
  OP14: "#0284C7",
  OP15: "#65A30D",
  OP16: "#C026D3",
  OP17: "#B45309",
  OP18: "#E5E7EB",
  EB01: "#DB2777",
  EB02: "#0EA5E9",
  EB03: "#F472B6",
  EB04: "#22D3EE",
  EB05: "#A855F7",
};

export const masterSetName = (setCode: string, title: string | null) =>
  `${MASTER_SET_PREFIX}${setCode}${title ? ` · ${title}` : ""}`;

/** Sets OP/EB que hay en el catálogo (por el prefijo del código de sus cartas base US). */
export async function masterSetCodes(): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ prefix: string }[]>`
    SELECT DISTINCT split_part(code, '-', 1) AS prefix FROM "Card"
    WHERE region = 'US' AND "baseCardId" IS NULL AND code ~ '^(OP|EB)[0-9]{2}-[0-9]{3}$'`;
  return rows.map((r) => r.prefix).sort((a, b) => (a.slice(0, 2) === b.slice(0, 2) ? a.localeCompare(b) : a.startsWith("OP") ? -1 : 1));
}

/** Cartas del master set: una por código (la normal US: base, sin alterna, la de id más bajo), en orden de código. */
export async function masterSetCards(setCode: string) {
  const rows = await prisma.card.findMany({
    where: { region: "US", baseCardId: null, code: { startsWith: `${setCode}-` } },
    select: { id: true, code: true, alternateArt: true },
    orderBy: [{ code: "asc" }, { id: "asc" }],
  });
  const re = new RegExp(`^${setCode}-\\d{3}$`);
  const picked = new Map<string, number>();
  for (const card of rows) {
    if (!re.test(card.code) || card.alternateArt) continue;
    if (!picked.has(card.code)) picked.set(card.code, card.id);
  }
  return Array.from(picked.entries()).map(([code, id]) => ({ code, id }));
}

/** Posiciones 4×4: cada carta llena una fila con sus 4 copias. */
export function masterSetSlots(cardIds: number[]) {
  const perPage = MASTER_SET_ROWS * MASTER_SET_COLUMNS;
  const slots: { cardId: number; page: number; row: number; column: number }[] = [];
  cardIds.forEach((cardId) => {
    for (let copy = 0; copy < MASTER_SET_COPIES; copy++) {
      const index = slots.length;
      slots.push({
        cardId,
        page: Math.floor(index / perPage) + 1,
        row: Math.floor((index % perPage) / MASTER_SET_COLUMNS) + 1,
        column: (index % MASTER_SET_COLUMNS) + 1,
      });
    }
  });
  return { slots, totalPages: Math.max(1, Math.ceil(slots.length / perPage)) };
}

/** Carpetas Master Set de los ADMIN, para el interruptor de /tienda (solo ADMIN: va por /api/admin). */
export async function loadMasterSetFolders(): Promise<TiendaFolder[]> {
  const lists = await prisma.userList.findMany({
    where: { masterSetCode: { not: null }, user: { role: "ADMIN" } },
    select: {
      id: true,
      name: true,
      color: true,
      totalPages: true,
      cards: { select: { quantity: true, card: { select: { id: true, name: true, code: true, src: true, marketPrice: true } } } },
    },
  });
  const order = (name: string) => {
    const code = name.slice(MASTER_SET_PREFIX.length, MASTER_SET_PREFIX.length + 4);
    return `${code.startsWith("OP") ? 0 : 1}${code}`;
  };
  return lists
    .sort((a, b) => order(a.name).localeCompare(order(b.name)))
    .map((list) => {
      const distinct = new Map<number, (typeof list.cards)[number]["card"]>();
      for (const row of list.cards) distinct.set(row.card.id, row.card);
      const preview = Array.from(distinct.values())
        .filter((card) => card.src)
        .sort((a, b) => Number(b.marketPrice ?? 0) - Number(a.marketPrice ?? 0))
        .slice(0, 4)
        .map((card) => ({ name: card.name, code: card.code, src: card.src, price: null, currency: "USD" }));
      const slots = list.cards.reduce((sum, row) => sum + Math.max(1, row.quantity), 0);
      return {
        id: list.id,
        name: list.name.slice(MASTER_SET_PREFIX.length),
        description: null,
        color: list.color,
        available: slots,
        from: null,
        currency: "USD",
        preview,
        meta: `${distinct.size} cartas × ${MASTER_SET_COPIES} · ${list.totalPages} ${list.totalPages === 1 ? "página" : "páginas"}`,
      };
    });
}

/**
 * Crea (o rehace con `rebuild`) la carpeta Master Set de un set para `ownerId`. Marcada con `masterSetCode` y
 * `isDeletable: false` (dueño 2026-12-20: siempre existen y no se borran). Devuelve su id.
 */
export async function ensureMasterSetFolder(ownerId: number, code: string, opts: { rebuild?: boolean; title?: string | null } = {}) {
  const existing = await prisma.userList.findFirst({
    where: { userId: ownerId, OR: [{ masterSetCode: code }, { name: { startsWith: `${MASTER_SET_PREFIX}${code}` } }] },
    select: { id: true, masterSetCode: true, isDeletable: true },
  });
  if (existing && !opts.rebuild) {
    if (existing.masterSetCode !== code || existing.isDeletable) {
      await prisma.userList.update({ where: { id: existing.id }, data: { masterSetCode: code, isDeletable: false } });
    }
    return { id: existing.id, created: false };
  }
  const cards = await masterSetCards(code);
  const { slots, totalPages } = masterSetSlots(cards.map((c) => c.id));
  const id = await prisma.$transaction(
    async (tx) => {
      const list = existing
        ? await tx.userList.update({
            where: { id: existing.id },
            data: { totalPages, maxRows: MASTER_SET_ROWS, maxColumns: MASTER_SET_COLUMNS, isOrdered: true, masterSetCode: code, isDeletable: false },
          })
        : await tx.userList.create({
            data: {
              userId: ownerId,
              name: masterSetName(code, opts.title ?? null),
              description: `Master set de ${code}: ${cards.length} cartas × ${MASTER_SET_COPIES} (playset), sin alternas.`,
              purpose: "GENERAL",
              isOrdered: true,
              maxRows: MASTER_SET_ROWS,
              maxColumns: MASTER_SET_COLUMNS,
              totalPages,
              color: MASTER_SET_COLORS[code] ?? null,
              isPublic: false,
              isDeletable: false,
              masterSetCode: code,
            },
          });
      if (existing) await tx.userListCard.deleteMany({ where: { listId: list.id } });
      await tx.userListCard.createMany({ data: slots.map((slot) => ({ listId: list.id, quantity: 1, ...slot })) });
      return list.id;
    },
    { timeout: 60_000 }
  );
  return { id, created: !existing };
}

let lastEnsure = 0;
/**
 * Sale un set nuevo → su Master Set se crea solo (al abrir /lists un ADMIN, máx. una vez cada 10 min). Va para el
 * dueño de las Master Set que ya existen; sin ninguna todavía no hace nada (la primera vez es el script).
 */
export async function ensureMissingMasterSets() {
  if (Date.now() - lastEnsure < 10 * 60_000) return 0;
  lastEnsure = Date.now();
  const owner = await prisma.userList.findFirst({ where: { masterSetCode: { not: null } }, select: { userId: true } });
  if (!owner) return 0;
  const have = new Set(
    (await prisma.userList.findMany({ where: { userId: owner.userId, masterSetCode: { not: null } }, select: { masterSetCode: true } })).map(
      (row) => row.masterSetCode
    )
  );
  const missing = (await masterSetCodes()).filter((code) => !have.has(code));
  if (!missing.length) return 0;
  const titles = new Map(
    (await prisma.set.findMany({ where: { region: null, code: { in: missing } }, select: { code: true, title: true } })).map((s) => [s.code!, s.title])
  );
  for (const code of missing) await ensureMasterSetFolder(owner.userId, code, { title: titles.get(code) ?? null });
  return missing.length;
}

