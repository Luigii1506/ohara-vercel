import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import sharp from "sharp";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";

/**
 * Las cartas de «El Mantra de Enel» (dueño 2026-12-27; las reglas están en public/juegos/mantra/mantra-reglas.js). Salen del catálogo (región US),
 * así que nunca se acaban, y el teléfono NUNCA sabe la respuesta antes de tiempo:
 *   · `u` = la carta cifrada con una llave que solo tiene Ohara. Con eso se piden sus dibujos (`mantraArt`): 6 etapas y la carta completa, cada una
 *     cifrada con SU llave (ChaCha20). Se bajan antes de que salga la carta: así a todos les aparece a la vez.
 *   · Las llaves y la respuesta van solo a la sala (`options.lote`), que suelta cada una cuando toca.
 *   · El dibujo se recorta donde no se ve ni el nombre, ni el código, ni el «SAMPLE».
 */
export type MantraMode = "nube" | "cerca" | "pedazos" | "relampago";
export type MantraCard = { u: string; k: string[]; m: MantraMode; op: string[]; ok: number; n: string; c: string };
type Level = 1 | 2 | 3 | 4;

// ─── Quién es quién ───────────────────────────────────────────────────────

/** El mismo personaje con otro nombre: nunca sale como opción equivocada de sí mismo. */
const ALIAS: Record<string, string> = {
  "Vinsmoke Sanji": "Sanji", "Mr.Prince": "Sanji", "Soba Mask": "Sanji", Sogeking: "Usopp", "Uso-Hachi": "Usopp", "Luffy-Tarou": "Monkey.D.Luffy", "Zoro-Juurou": "Roronoa Zoro",
  "O-Nami": "Nami", "O-Robi": "Nico Robin", "Ms. All Sunday": "Nico Robin", "Ms. Wednesday": "Nefeltari Vivi", "Chopa-Emon": "Tony Tony.Chopper", Chopperman: "Tony Tony.Chopper", "Hone-Kichi": "Brook",
  Komurasaki: "Kouzuki Hiyori", Kyoshirou: "Denjiro", Okiku: "Kikunojo", "Hitokiri Kamazo": "Killer", Violet: "Viola", Buckin: "Miss Buckingham Stussy", "Bell-mere": "Bell-mère",
  "Kurozumi Kanjuro": "Kanjuro", "One-Legged Toy Soldier": "Kyros", "Amatsuki Toki": "Kouzuki Toki", "Tenguyama Hitetsu": "Kozuki Sukiyaki", Lola: "Charlotte Lola", "General Franky": "Franky",
};
/** Grupos, animales sin nombre propio y disfraces donde el dibujo no dice quién es. */
export const FUERA = /&|^S-|^Lucy$|^Girl$|Crew|Sisters|Performers|Elders|Warriors?$|Neptunian|Brothers|Brother Marine|Soldier|Pirates|Troops|Generals|Decuplets|Doctors|Prisoner|Dancers|Family|Gang$|Humandrill|Pacifista|Sheepshead|Ice Oni|Clone|Fighting Fish|Sea Cat|Building Snake|Wolves|Dragon Number|Vega Force/i;
/** El personaje, sin importar con qué nombre salga en la carta. */
export const quien = (name: string) => {
  const plain = name.replace(/\s*\([^)]*\)\s*/g, "").trim();
  return ALIAS[plain] ?? plain;
};
/** Como se lee en los botones. */
export const bonito = (name: string) =>
  name
    .replace(/\s*\([^)]*\)\s*/g, "")
    .replace(/([a-zà-ÿ])"([^"]+)"([A-Z])/g, '$1 "$2" $3')
    .replace(/\b(Mr|Ms|St|Dr|Jr)\.\s*/g, "$1. ")
    .replace(/\b([A-Z])\.(?=[A-Z])/g, "$1. ")
    .replace(/([a-zà-ÿ0-9])\.(?=[A-Za-z])/g, "$1 ")
    .replace(/\s+/g, " ")
    .trim();

type Art = { id: number; name: string; code: string; alt: boolean };
type Persona = { key: string; arts: Art[]; fame: number; crews: Set<string> };
const ARTES = ["Alternate Art", "Special Card", "Manga Art", "Full Art"];
const POOL_MS = 60 * 60_000;
let pool: { at: number; list: Promise<Persona[]> } | null = null;

async function loadPool(): Promise<Persona[]> {
  const rows = await prisma.card.findMany({
    where: { region: "US", pendingImage: false, category: { in: ["Character", "Leader"] }, OR: [{ alternateArt: null }, { alternateArt: "" }, { alternateArt: { in: ARTES } }], src: { startsWith: "https://" } },
    select: { id: true, name: true, code: true, alternateArt: true, types: { select: { type: true } } },
  });
  const by = new Map<string, Persona & { codes: Set<string> }>();
  for (const r of rows) {
    if (FUERA.test(r.name)) continue;
    const key = quien(r.name);
    let p = by.get(key);
    if (!p) by.set(key, (p = { key, arts: [], fame: 0, crews: new Set(), codes: new Set() }));
    p.arts.push({ id: r.id, name: r.name, code: r.code, alt: Boolean(r.alternateArt) });
    p.codes.add(r.code);
    for (const t of r.types) p.crews.add(t.type);
  }
  return Array.from(by.values()).map(({ codes, ...p }) => ({ ...p, fame: codes.size }));
}
const personas = () => {
  if (!pool || Date.now() - pool.at > POOL_MS) {
    const list = loadPool();
    pool = { at: Date.now(), list };
    list.catch(() => (pool = null));
  }
  return pool.list;
};

// ─── La baraja de una partida ─────────────────────────────────────────────

/** `fama` = en cuántas cartas distintas sale el personaje · `suyos` = cuántos de los otros 3 nombres son de su misma tripulación. */
const NIVEL: Record<Level, { fama: number; otros: number; suyos: [number, number]; alternas: number; modos: MantraMode[] }> = {
  1: { fama: 9, otros: 6, suyos: [0, 0], alternas: 0.15, modos: ["nube", "cerca", "pedazos"] },
  2: { fama: 5, otros: 4, suyos: [1, 1], alternas: 0.35, modos: ["nube", "cerca", "pedazos", "relampago"] },
  3: { fama: 3, otros: 3, suyos: [2, 3], alternas: 0.5, modos: ["nube", "cerca", "pedazos", "relampago"] },
  4: { fama: 2, otros: 2, suyos: [3, 3], alternas: 0.6, modos: ["nube", "cerca", "pedazos", "relampago"] },
};
const one = <T,>(list: T[]) => list[randomInt(list.length)];
function mix<T>(list: T[]) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Cartas de más, para los desempates. */
const EXTRA = 3;

export async function mantraDeck(rawLevel: unknown, rawCards: unknown): Promise<MantraCard[]> {
  const level = ([1, 2, 3, 4].includes(rawLevel as number) ? rawLevel : 2) as Level;
  const many = ([5, 6, 8].includes(rawCards as number) ? (rawCards as number) : 6) + EXTRA;
  const cfg = NIVEL[level];
  const all = await personas();
  const stars = mix(all.filter((p) => p.fame >= cfg.fama)).slice(0, many);
  if (stars.length < many) throw new ChestError("No hay suficientes cartas para «El Mantra de Enel».");
  const others = all.filter((p) => p.fame >= cfg.otros);
  let bag: MantraMode[] = [];
  return stars.map((p) => {
    const suyos = (q: Persona) => Array.from(q.crews).some((c) => p.crews.has(c));
    const rest = mix(others.filter((q) => q !== p)), near = rest.filter(suyos), far = rest.filter((q) => !suyos(q));
    const n = randomInt(cfg.suyos[0], cfg.suyos[1] + 1);
    const wrong = [...near.slice(0, n), ...far, ...near.slice(n)].slice(0, 3);
    const alts = p.arts.filter((a) => a.alt), base = p.arts.filter((a) => !a.alt);
    const art = one(alts.length && (!base.length || randomInt(1000) < cfg.alternas * 1000) ? alts : base);
    if (!bag.length) bag = mix(cfg.modos);
    const m = bag.pop()!, ok = randomInt(4), op = wrong.map((q) => bonito(q.key)), n0 = bonito(p.key);
    op.splice(ok, 0, n0);
    const u = seal(`${art.id}.${MODES.indexOf(m)}.${level}`);
    return { u, k: Array.from({ length: STAGES + 1 }, (_, j) => keyOf(u, j).toString("base64url")), m, op, ok, n: n0, c: art.code };
  });
}

// ─── Cifrado ──────────────────────────────────────────────────────────────

const MODES: MantraMode[] = ["nube", "cerca", "pedazos", "relampago"];
export const STAGES = 6;
const secret = () => {
  const s = process.env.JUEGOS_SECRET || process.env.NEXTAUTH_SECRET;
  if (!s) throw new ChestError("Faltan conectar las mesas (JUEGOS_SECRET).");
  return createHash("sha256").update(`mantra:${s}`).digest();
};
function seal(text: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", secret(), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
function open(token: string) {
  try {
    const raw = Buffer.from(token, "base64url"), d = createDecipheriv("aes-256-gcm", secret(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const [id, mode, level] = Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8").split(".").map(Number);
    return { id, mode: MODES[mode], level: level as Level };
  } catch {
    return null;
  }
}
/** La llave de una etapa: se usa una sola vez (cada carta de cada partida trae su propio `u`), por eso el contador empieza en cero. */
const keyOf = (token: string, stage: number) => createHmac("sha256", secret()).update(`${token}:${stage}`).digest();
const lock = (token: string, stage: number, data: Buffer) => {
  const c = createCipheriv("chacha20", keyOf(token, stage), Buffer.alloc(16));
  return Buffer.concat([c.update(data), c.final()]);
};

// ─── Los dibujos ──────────────────────────────────────────────────────────

/** Dónde está el puro dibujo en la carta: sin costo, poder, nombre, código ni «SAMPLE». */
const RECORTE = { left: 0.1, top: 0.085, width: 0.8, height: 0.335 };
export const ANCHO = 480, ALTO = 281;
/** Qué tanto se ve en cada una de las 6 etapas, por nivel. En Extremo nunca llega a verse completo. */
const NUBE: Record<Level, number[]> = { 1: [6, 11, 19, 34, 64, 150], 2: [5, 8, 13, 22, 40, 90], 3: [4, 6, 10, 16, 27, 56], 4: [4, 6, 8, 12, 19, 32] };
const CERCA: Record<Level, number[]> = { 1: [0.2, 0.3, 0.42, 0.58, 0.78, 1], 2: [0.15, 0.22, 0.32, 0.46, 0.66, 1], 3: [0.11, 0.16, 0.23, 0.33, 0.48, 0.72], 4: [0.09, 0.13, 0.18, 0.25, 0.35, 0.5] };
const PEDAZOS: Record<Level, number[]> = { 1: [3, 6, 10, 14, 19, 24], 2: [2, 4, 7, 11, 16, 24], 3: [1, 3, 5, 8, 12, 17], 4: [1, 2, 4, 6, 9, 13] };
const COLS = 6, ROWS = 4;

const px = (x: number) => Math.max(1, Math.round(x));
const webp = (img: sharp.Sharp, quality = 76) => img.webp({ quality }).toBuffer();

async function stagesOf(art: Buffer, mode: MantraMode, level: Level, token: string): Promise<Buffer[]> {
  const W = ANCHO, H = ALTO;
  if (mode === "nube") return Promise.all(NUBE[level].map((w) => sharp(art).resize(w, px((w * H) / W), { fit: "fill" }).webp({ lossless: w < 40, quality: 80 }).toBuffer()));
  if (mode === "cerca") {
    // Se empieza donde está lo interesante (casi siempre la cara o el traje), no en el cielo.
    const spot = await sharp(art).resize(px(H * 0.75), H, { fit: "cover", position: sharp.strategy.attention }).toBuffer({ resolveWithObject: true });
    const cx = -(spot.info.cropOffsetLeft ?? -(W - H * 0.75) / 2) + H * 0.375, cy = H * 0.5;
    return Promise.all(CERCA[level].map((f) => {
      const w = px(W * f), h = px(H * f);
      return webp(sharp(art).extract({ left: Math.min(W - w, Math.max(0, px(cx - w / 2) - 1)), top: Math.min(H - h, Math.max(0, px(cy - h / 2) - 1)), width: w, height: h }).resize(W, H, { fit: "fill" }));
    }));
  }
  if (mode === "pedazos") {
    // El orden sale del propio `u`: siempre el mismo para esta carta de esta partida.
    const seed = createHash("sha256").update(`orden:${token}`).digest(), order = Array.from({ length: COLS * ROWS }, (_, i) => i).sort((a, b) => seed[a] - seed[b] || a - b);
    const tw = W / COLS, th = H / ROWS;
    const raw = await sharp(art).removeAlpha().raw().toBuffer();
    return Promise.all(PEDAZOS[level].map((n) => {
      const on = new Set(order.slice(0, n)), out = Buffer.alloc(W * H * 4);
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
        if (!on.has(Math.min(ROWS - 1, Math.floor(y / th)) * COLS + Math.min(COLS - 1, Math.floor(x / tw)))) continue;
        const a = (y * W + x) * 3, b = (y * W + x) * 4;
        out[b] = raw[a]; out[b + 1] = raw[a + 1]; out[b + 2] = raw[a + 2]; out[b + 3] = 255;
      }
      return webp(sharp(out, { raw: { width: W, height: H, channels: 4 } }));
    }));
  }
  // Relámpago: primero la pura silueta en blanco y negro, luego gris y al final a color.
  const gris = () => sharp(art).greyscale().normalise();
  const pasos: (() => Promise<Buffer>)[] = [
    () => gris().blur(7).threshold(128).toBuffer().then((b) => webp(sharp(b))),
    () => gris().blur(3.2).threshold(128).toBuffer().then((b) => webp(sharp(b))),
    () => gris().blur(1.1).threshold(120).toBuffer().then((b) => webp(sharp(b))),
    () => webp(gris().blur(level > 2 ? 4 : 2)),
    () => webp(gris()),
    () => webp(sharp(art)),
  ];
  const orden: Record<Level, number[]> = { 1: [1, 2, 3, 4, 5, 5], 2: [0, 1, 2, 3, 4, 5], 3: [0, 1, 1, 2, 3, 4], 4: [0, 0, 1, 1, 2, 3] };
  return Promise.all(orden[level].map((n) => pasos[n]()));
}

/** Los dibujos de una carta de la partida, cifrados: [cuántos][tamaño de cada uno]… y luego cada uno. null = ese `u` no es nuestro. */
export async function mantraArt(token: string): Promise<Buffer | null> {
  const what = token.length < 200 ? open(token) : null;
  if (!what?.mode) return null;
  const card = await prisma.card.findUnique({ where: { id: what.id }, select: { src: true } });
  if (!card) return null;
  const res = await fetch(card.src, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`mantra: imagen ${res.status}`);
  const full = Buffer.from(await res.arrayBuffer()), meta = await sharp(full).metadata(), w = meta.width ?? 600, h = meta.height ?? 838;
  const art = await sharp(full).extract({ left: px(w * RECORTE.left), top: px(h * RECORTE.top), width: px(w * RECORTE.width), height: px(h * RECORTE.height) }).resize(ANCHO, ALTO, { fit: "fill" }).removeAlpha().png().toBuffer();
  const parts = [...(await stagesOf(art, what.mode, what.level, token)), await webp(sharp(full).resize(440, 614, { fit: "fill" }), 80)];
  const head = Buffer.alloc(4 + parts.length * 4);
  head.writeUInt32BE(parts.length, 0);
  parts.forEach((p, i) => head.writeUInt32BE(p.length, 4 + i * 4));
  return Buffer.concat([head, ...parts.map((p, i) => lock(token, i, p))]);
}
