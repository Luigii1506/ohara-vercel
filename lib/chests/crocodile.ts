import { createHash } from "node:crypto";
import prisma from "@/lib/prisma";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";

/**
 * Las cartas que saca Crocodile en «Las arenas de Crocodile» (dueño 2026-12-28; las reglas están en public/juegos/crocodile/crocodile-reglas.js).
 * Solo son el dibujo del color que sale: no deciden nada, por eso son las mismas para todos y no hay nada que esconder. Cartas del catálogo (US) de UN
 * solo color, de los personajes con más cartas (los que la gente reconoce), y cambian cada día.
 */
export type ArenaCard = { n: string; c: string; src: string };
/** En el mismo orden que `COLOR` de public/juegos/crocodile/mundo.js: el juego solo manda el número. */
const COLORS = ["Red", "Green", "Blue", "Purple", "Black", "Yellow"];
/** Cuántas por color (el teléfono las baja todas al entrar) y de cuántos personajes se escogen. */
const EACH = 4, KNOWN = 14;
const DAY_MS = 86_400_000;
let saved: { day: number; list: Promise<ArenaCard[][]> } | null = null;

async function load(day: number): Promise<ArenaCard[][]> {
  const rows = await prisma.card.findMany({
    where: { region: "US", pendingImage: false, category: { in: ["Character", "Leader"] }, OR: [{ alternateArt: null }, { alternateArt: "" }], src: { startsWith: "https://" } },
    select: { name: true, code: true, src: true, colors: { select: { color: true } } },
    orderBy: { id: "asc" },
  });
  const order = (text: string) => createHash("sha256").update(`${day}:${text}`).digest("hex");
  return COLORS.map((color) => {
    const people = new Map<string, Map<string, ArenaCard>>();
    for (const r of rows) {
      if (r.colors.length !== 1 || r.colors[0].color !== color) continue;
      const cards = people.get(r.name) ?? new Map<string, ArenaCard>();
      if (!cards.has(r.code)) cards.set(r.code, { n: r.name, c: r.code, src: getOptimizedImageUrl(r.src, "thumb") });
      people.set(r.name, cards);
    }
    return Array.from(people.values())
      .sort((a, b) => b.size - a.size)
      .slice(0, KNOWN)
      .map((cards) => Array.from(cards.values()).sort((a, b) => order(a.c).localeCompare(order(b.c)))[0])
      .sort((a, b) => order(a.n).localeCompare(order(b.n)))
      .slice(0, EACH);
  });
}

export function arenaCards(): Promise<ArenaCard[][]> {
  const day = Math.floor(Date.now() / DAY_MS);
  if (saved?.day !== day) {
    const list = load(day);
    saved = { day, list };
    list.catch(() => (saved = null));
  }
  return saved!.list;
}
