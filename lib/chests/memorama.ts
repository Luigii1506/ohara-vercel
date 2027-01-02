import { randomInt } from "node:crypto";
import sharp from "sharp";
import prisma from "@/lib/prisma";
import { bonito, FUERA, quien } from "@/lib/chests/mantra";

/**
 * Las cartas de «Los recuerdos de Pudding» (dueño 2027-01-01; las reglas están en public/juegos/memorama/memorama-reglas.js). Salen del catálogo (región US): 28 personajes
 * conocidos por partida, cada uno con dos dibujos distintos (en Difícil y Extremo la pareja es el mismo personaje con OTRO dibujo). Los teléfonos bajan los dibujos mientras
 * esperan: cuáles salen no es secreto; dónde está cada uno solo lo sabe la sala. Bajan nada más el recorte (`memoramaArt`, ~20 KB, guardado en el CDN); si falla, la carta completa.
 */
export type MemoramaDeck = { /** Con qué empiezan y terminan los links. */ b: string; z: string; /** [nombre, primer dibujo, segundo dibujo] */ l: [string, string, string][] };

/** Cuántos personajes trae una partida (`PERSONAJES` en las reglas) y de cuántos de los más conocidos se escogen. */
const MANY = 28, FAMOUS = 72, POOL_MS = 60 * 60_000;
type Persona = { name: string; arts: { code: string; stem: string }[] };
/** De dónde salen las imágenes del catálogo. Solo se recorta lo de aquí. */
const HOME = "https://ohara-image-worker.luis-encinas1506.workers.dev/cards/";
let pool: { at: number; data: Promise<Persona[]> } | null = null;

const STEM = /^([\w%.-]{1,160})\.webp$/;
async function loadPool(): Promise<Persona[]> {
  const rows = await prisma.card.findMany({
    where: { region: "US", pendingImage: false, category: { in: ["Character", "Leader"] }, OR: [{ alternateArt: null }, { alternateArt: "" }], src: { startsWith: "https://" } },
    select: { name: true, code: true, src: true },
  });
  const by = new Map<string, Map<string, string>>();
  for (const r of rows) {
    const stem = r.src.startsWith(HOME) ? STEM.exec(r.src.slice(HOME.length))?.[1] : null;
    if (!stem || FUERA.test(r.name)) continue;
    const key = quien(r.name), arts = by.get(key) ?? new Map<string, string>();
    // Un dibujo por código: dos impresiones del mismo código suelen traer el mismo arte.
    if (!arts.has(r.code)) arts.set(r.code, stem);
    by.set(key, arts);
  }
  const list = Array.from(by, ([key, arts]) => ({ name: bonito(key), arts: Array.from(arts, ([code, stem]) => ({ code, stem })) }))
    .filter((p) => p.arts.length > 1 && p.name.length <= 24)
    .sort((a, b) => b.arts.length - a.arts.length)
    .slice(0, FAMOUS);
  if (list.length < MANY) throw new Error(`Solo hay ${list.length} personajes para el memorama`);
  return list;
}
const personas = () => {
  if (!pool || Date.now() - pool.at > POOL_MS) {
    const data = loadPool();
    pool = { at: Date.now(), data };
    data.catch(() => (pool = null));
  }
  return pool.data;
};
function pick<T>(list: T[], many: number) {
  const a = [...list];
  for (let i = 0; i < many; i += 1) {
    const j = i + randomInt(a.length - i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, many);
}

export async function memoramaDeck(): Promise<MemoramaDeck> {
  const list = await personas();
  return {
    b: HOME,
    z: "-medium.webp",
    l: pick(list, MANY).map((p) => {
      const [x, y] = pick(p.arts, 2);
      return [p.name, x.stem, y.stem];
    }),
  };
}

/** El puro dibujo de una carta: de la cara para abajo, sin su costo, su código, su texto ni el «SAMPLE» (empieza como a la mitad). null = no existe. */
export async function memoramaArt(stem: string): Promise<Buffer | null> {
  if (!/^[\w%.-]{1,160}$/.test(stem) || stem.includes("..")) return null;
  const res = await fetch(`${HOME}${stem}-medium.webp`, { signal: AbortSignal.timeout(12_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`memorama: imagen ${res.status}`);
  const full = Buffer.from(await res.arrayBuffer()), { width: w = 600, height: h = 838 } = await sharp(full).metadata(), side = Math.round(w * 0.5);
  return sharp(full).extract({ left: Math.round(w * 0.25), top: Math.round(h * 0.075), width: side, height: side }).resize(300, 300).webp({ quality: 82 }).toBuffer();
}
