import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import prisma from "@/lib/prisma";

/**
 * Reconocimiento de una carta a partir de una imagen (foto del escáner o
 * cuadro de la cámara del stream). Lo usan `/api/scan/identify` y el escáner
 * en vivo (`/api/admin/live-card-scan`).
 *
 * 1. Claude lee la carta (código impreso, nombre, idioma…) → `recognizeCard`.
 * 2. Se buscan candidatas en la base y se ordenan → `findCandidates`.
 * 3. Si varias versiones comparten código (normal, alterna, manga, SP…),
 *    Claude compara la imagen contra las fotos de cada una → `pickVariant`.
 */

const MAX_IMAGE_DIMENSION = 1400;
/** Rápido y barato: el reconocimiento es solo leer la carta. */
export const CARD_SCAN_MODEL = process.env.CARD_SCAN_MODEL || "claude-haiku-5-5";

export type VisionRecognition = {
  hasCard: boolean;
  code: string | null;
  name: string | null;
  setCode: string | null;
  rarity: string | null;
  region: string | null;
  language: string | null;
  category: string | null;
  cost: number | null;
  power: number | null;
  colors: string[];
  confidence: number;
  notes: string | null;
};

export type CardCandidate = {
  id: number;
  name: string;
  code: string;
  setCode: string;
  rarity: string | null;
  region: string | null;
  language: string | null;
  src: string;
  alternateArt: string | null;
  setTitle: string | null;
  marketPrice: number | null;
  /** Listed Median de TCGplayer. */
  midPrice: number | null;
  priceCurrency: string | null;
  confidence: number;
  reasons: string[];
};

export type VariantPick = {
  /** id de la carta elegida (null = ninguna se parece). */
  cardId: number | null;
  confidence: number;
  compared: number;
};

let client: Anthropic | null = null;
function getClient() {
  const apiKey = process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured. Add it before using the scanner.");
  }
  client ??= new Anthropic({ apiKey });
  return client;
}

export function normalizeCode(value: string | null | undefined) {
  if (!value) return null;
  return value
    .toUpperCase()
    .replace(/[—–−]/g, "-")
    .replace(/\s+/g, "")
    .replace(/_/g, "-")
    .replace(/([A-Z]+)(\d{2})(\d{3})$/, "$1$2-$3");
}

function normalizeText(value: string | null | undefined) {
  if (!value) return "";
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function clamp01(value: unknown) {
  const num = Number(value);
  if (Number.isNaN(num)) return 0;
  return Math.max(0, Math.min(1, num));
}

function overlapScore(left: string, right: string) {
  if (!left || !right) return 0;
  if (left === right) return 1;
  if (left.includes(right) || right.includes(left)) return 0.85;
  const leftTokens = new Set(left.split(" ").filter(Boolean));
  const rightTokens = new Set(right.split(" ").filter(Boolean));
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0;
  let overlap = 0;
  leftTokens.forEach((token) => {
    if (rightTokens.has(token)) overlap += 1;
  });
  return overlap / Math.max(leftTokens.size, rightTokens.size);
}

/** Endereza, achica a 1400 px y realza el texto chico antes de mandarla. */
export async function preprocessImage(buffer: Buffer, { enhance = true } = {}) {
  const image = sharp(buffer, { failOn: "none" }).rotate();
  const metadata = await image.metadata();
  const landscape = (metadata.width ?? 0) > (metadata.height ?? 0);
  let pipeline = image.resize({
    width: landscape ? MAX_IMAGE_DIMENSION : undefined,
    height: landscape ? undefined : MAX_IMAGE_DIMENSION,
    fit: "inside",
    withoutEnlargement: true,
  });
  if (enhance) pipeline = pipeline.normalize().sharpen({ sigma: 1.1, m1: 1.2, m2: 0.6 });
  const processed = await pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
  const finalMetadata = await sharp(processed).metadata();
  return {
    buffer: processed,
    width: finalMetadata.width ?? metadata.width ?? null,
    height: finalMetadata.height ?? metadata.height ?? null,
    mimeType: "image/jpeg" as const,
  };
}

const RECOGNITION_TOOL = "report_card_identification";

const recognitionTool: Anthropic.Tool = {
  name: RECOGNITION_TOOL,
  description: "Report the identified One Piece Card Game card fields.",
  input_schema: {
    type: "object",
    properties: {
      hasCard: {
        type: "boolean",
        description:
          "True only if a One Piece Card Game card face is clearly visible. False for an empty scene, a card back, a pack, or a hand with no card.",
      },
      code: {
        type: ["string", "null"],
        description: "Card code like OP01-001, ST10-003, EB02-045, P-001. Null if not legible.",
      },
      name: { type: ["string", "null"], description: "Printed card name." },
      setCode: {
        type: ["string", "null"],
        description: "Set code like OP01, ST10, EB02, PRB01, P.",
      },
      rarity: { type: ["string", "null"] },
      category: {
        type: ["string", "null"],
        enum: ["Leader", "Character", "Event", "Stage", "DON", null],
      },
      cost: {
        type: ["integer", "null"],
        description: "Number in the top-left circle (cost). Null for leaders or if not legible.",
      },
      power: {
        type: ["integer", "null"],
        description: "Power printed at the top right, e.g. 5000. Null if none or not legible.",
      },
      colors: {
        type: "array",
        items: { type: "string", enum: ["Red", "Green", "Blue", "Purple", "Black", "Yellow"] },
        description: "Card color(s) from the frame.",
      },
      region: {
        type: ["string", "null"],
        description: "One of US, JP, CN, KR, TH, FR when inferable from language or print style.",
      },
      language: {
        type: ["string", "null"],
        description: "ISO-like lowercase code such as en, ja, zh-Hans, ko, th, fr.",
      },
      confidence: {
        type: "number",
        description: "Overall confidence between 0 and 1 that this identification is correct.",
      },
      notes: {
        type: ["string", "null"],
        description: "Brief note about uncertainty, glare, blur, or partial occlusion. Null if none.",
      },
    },
    required: ["hasCard", "confidence"],
  },
};

const RECOGNITION_PROMPT = [
  "You are identifying a single One Piece Card Game trading card from one image.",
  "The image may come from a webcam during a live stream: the card can be held in a hand, slightly tilted, blurred, or partly covered by fingers. It may also show no card at all — then set hasCard to false and leave the other fields null.",
  "Read the small printed code carefully — it is tiny text usually in a bottom corner, formatted like OP01-001, ST10-003, EB02-045, or P-001. From a webcam it is often unreadable: then return null (or only the set part you can read, like OP09) — never fill in digits you cannot see.",
  "Always report the name, category, cost, power and colors when visible: they identify the card when the code cannot be read.",
  "Foil/holo glare, blur, or occlusion are common. Use whatever text and art is legible instead of guessing, and lower confidence rather than inventing a plausible-looking value.",
  "If a field is not legible, return null for it.",
  "confidence reflects how sure you are of the overall identification, from 0 (no idea) to 1 (fully legible and certain) — use notes to briefly explain what made the read difficult, if anything.",
  "Call the report_card_identification tool with your findings — that is the only way to respond.",
].join("\n");

function toolInput<T>(response: Anthropic.Message, name: string): Partial<T> {
  const block = response.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === name
  );
  if (!block) throw new Error("Claude no devolvió una identificación estructurada.");
  return block.input as Partial<T>;
}

/** Sets que se están abriendo (p. ej. OP18, EB05): la búsqueda se queda ahí. */
export type ScanScope = { sets?: string[] };

/** "op18, EB05 ,xx" → ["OP18","EB05"] (solo códigos con forma de set, máx. 8). */
export function parseScanSets(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(",") : String(value ?? "");
  const sets = raw
    .split(/[\s,]+/)
    .map((s) => s.trim().toUpperCase().replace(/-/g, ""))
    .filter((s) => /^[A-Z]{1,4}\d{1,3}$/.test(s));
  return Array.from(new Set(sets)).slice(0, 8);
}

export async function recognizeCard(imageJpeg: Buffer, scope: ScanScope = {}): Promise<VisionRecognition> {
  const sets = scope.sets ?? [];
  const prompt = sets.length
    ? `${RECOGNITION_PROMPT}\nThe card almost certainly comes from one of these sets: ${sets.join(", ")}. Alternate-art / SP reprints in them can carry an older code; still report only what you can read.`
    : RECOGNITION_PROMPT;
  const response = await getClient().messages.create({
    model: CARD_SCAN_MODEL,
    max_tokens: 1024,
    thinking: { type: "disabled" },
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          {
            type: "image",
            source: { type: "base64", media_type: "image/jpeg", data: imageJpeg.toString("base64") },
          },
        ],
      },
    ],
    tools: [recognitionTool],
    tool_choice: { type: "tool", name: RECOGNITION_TOOL },
  });

  const parsed = toolInput<VisionRecognition>(response, RECOGNITION_TOOL);
  const rawCode = normalizeCode(parsed.code);
  const code = rawCode && /^[A-Z]+\d*-\d{3}$/.test(rawCode) ? rawCode : null;
  const setFromCode = rawCode?.match(/^([A-Z]+\d{2})/)?.[1] ?? null;
  const name = parsed.name?.trim() || null;
  return {
    // Si no lo dice pero leyó código o nombre, sí hay carta.
    hasCard: parsed.hasCard ?? Boolean(code || name),
    code,
    name,
    setCode: normalizeCode(parsed.setCode)?.replace(/-.*$/, "") || setFromCode,
    rarity: parsed.rarity?.trim() || null,
    region: parsed.region?.trim().toUpperCase() || null,
    language: parsed.language?.trim() || null,
    category: parsed.category?.trim() || null,
    cost: typeof parsed.cost === "number" ? parsed.cost : null,
    power: typeof parsed.power === "number" ? parsed.power : null,
    colors: Array.isArray(parsed.colors) ? parsed.colors.filter((c) => typeof c === "string") : [],
    confidence: clamp01(parsed.confidence),
    notes: parsed.notes?.trim() || null,
  };
}

const POOL_INCLUDE = {
  sets: { take: 1, include: { set: { select: { title: true, code: true } } } },
  colors: { select: { color: true } },
} as const;

/**
 * Las versiones del código que leyó + las cartas con ese nombre (hasta 400;
 * Luffy tiene ~330 en inglés), para ordenarlas por costo / poder / color en
 * `scoreCandidate`. Las dos cosas juntas: a veces lee mal un dígito del código.
 */
async function fetchCardPool(recognition: VisionRecognition, sets: string[] = []) {
  // Con sets: el set completo (OP18 + EB05 ≈ 255 cartas) y el puntaje decide;
  // así un nombre mal leído igual encuentra la carta. Por `setCode` (las SP/
  // alternas traen el código de otro set) y no por el prefijo del código.
  if (sets.length > 0) {
    return prisma.card.findMany({
      where: { setCode: { in: sets } },
      include: POOL_INCLUDE,
      take: 1500,
      orderBy: { id: "asc" },
    });
  }
  const name = recognition.name?.trim();
  const [byCode, byName] = await Promise.all([
    recognition.code
      ? prisma.card.findMany({
          where: { code: { equals: recognition.code, mode: "insensitive" } },
          include: POOL_INCLUDE,
          take: 80,
        })
      : [],
    name
      ? prisma.card.findMany({
          where: { name: { contains: name, mode: "insensitive" } },
          include: POOL_INCLUDE,
          take: 400,
          orderBy: { id: "asc" },
        })
      : [],
  ]);
  const seen = new Set<number>();
  return [...byCode, ...byName].filter((c) => !seen.has(c.id) && seen.add(c.id));
}

type PoolCard = Awaited<ReturnType<typeof fetchCardPool>>[number];

/** "5000 Power" → 5000, "9" → 9, "-" → null. */
const num = (value: string | null | undefined) => {
  const digits = value?.replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
};

/** Idioma que leyó → región de la base (solo US tiene precio de TCGplayer). */
const LANGUAGE_REGION: Record<string, string> = { en: "US", ja: "JP", fr: "FR", ko: "KR", th: "TH" };

function scoreCandidate(card: PoolCard, recognition: VisionRecognition): CardCandidate {
  let score = 0;
  const reasons: string[] = [];
  const candidateCode = normalizeCode(card.code);

  if (recognition.code && candidateCode === recognition.code) {
    score += 0.4;
    reasons.push("Coincide el código");
  }
  if (recognition.setCode && candidateCode?.startsWith(recognition.setCode)) {
    score += 0.1;
    reasons.push("Coincide el set");
  }
  const nameScore = overlapScore(normalizeText(card.name), normalizeText(recognition.name));
  if (nameScore > 0) {
    score += nameScore * 0.3;
    reasons.push(nameScore >= 0.95 ? "Coincide el nombre" : "Nombre cercano");
  }
  // Leyó un nombre y no es este: el código coincidió por un dígito mal leído.
  if (recognition.name && nameScore < 0.5) score -= 0.3;
  // Datos impresos: si los dos lados lo tienen, coincidir suma y no coincidir
  // resta (así se encuentra la carta aunque no se lea el código; un dato mal
  // leído no la descarta).
  const stat = (label: string, mine: number | string | null, theirs: number | string | null, w: number) => {
    if (mine === null || theirs === null) return;
    if (mine === theirs) {
      score += w;
      reasons.push(`Coincide ${label}`);
    } else score -= 0.12;
  };
  stat("el costo", recognition.cost, num(card.cost), 0.1);
  stat("el poder", recognition.power, num(card.power), 0.1);
  stat("el tipo", recognition.category?.toLowerCase() ?? null, card.category?.toLowerCase() ?? null, 0.05);
  const cardColors = card.colors.map((c) => c.color);
  if (recognition.colors.length > 0 && cardColors.some((c) => /^[A-Z][a-z]+$/.test(c))) {
    if (recognition.colors.every((c) => cardColors.includes(c))) {
      score += 0.05;
      reasons.push("Coincide el color");
    } else score -= 0.12;
  }
  if (recognition.rarity && card.rarity === recognition.rarity) {
    score += 0.03;
    reasons.push("Coincide la rareza");
  }
  const region = recognition.region ?? (recognition.language ? LANGUAGE_REGION[recognition.language] : null) ?? "US";
  if (card.region === region) score += 0.04;

  return {
    id: card.id,
    name: card.name,
    code: card.code,
    setCode: card.setCode,
    rarity: card.rarity,
    region: card.region,
    language: card.language,
    src: card.src.trim(),
    alternateArt: card.alternateArt,
    setTitle: card.sets?.[0]?.set?.title ?? null,
    marketPrice: card.marketPrice === null ? null : Number(card.marketPrice),
    midPrice: card.midPrice === null ? null : Number(card.midPrice),
    priceCurrency: card.priceCurrency ?? null,
    confidence: clamp01(score),
    reasons,
  };
}

/** Por debajo de esto, la carta probablemente no es de los sets elegidos. */
const SCOPE_MIN_CONFIDENCE = 0.3;

export async function findCandidates(recognition: VisionRecognition, limit = 40, scope: ScanScope = {}) {
  if (!recognition.hasCard) return [];
  const rank = (pool: PoolCard[]) =>
    pool
      .map((card) => scoreCandidate(card, recognition))
      .filter((c) => c.confidence > 0)
      .sort((a, b) => b.confidence - a.confidence || a.id - b.id)
      .slice(0, limit);
  const sets = scope.sets ?? [];
  if (sets.length > 0) {
    const scoped = rank(await fetchCardPool(recognition, sets));
    if ((scoped[0]?.confidence ?? 0) >= SCOPE_MIN_CONFIDENCE) return scoped;
    // Nada convincente en esos sets (otra carta en la mesa): buscar en todo.
    if (!recognition.code && !recognition.name) return scoped;
  }
  return rank(await fetchCardPool(recognition));
}

/**
 * Las cartas que hay que distinguir a ojo (normal, alterna, manga, SP… o, sin
 * código, las del mismo nombre y datos): las que empatan con la mejor, de la
 * región que leyó (o US). Máximo 16.
 */
export function variantGroup(candidates: CardCandidate[], recognition: VisionRecognition) {
  const best = candidates[0];
  if (!best) return [];
  let group = candidates.filter((c) => c.confidence >= best.confidence - 0.051);
  const region = recognition.region ?? (recognition.language ? LANGUAGE_REGION[recognition.language] : null);
  const preferred = group.filter((c) => c.region === (region ?? "US"));
  if (preferred.length > 0) group = preferred;
  return group.slice(0, 16);
}

async function thumbnail(src: string): Promise<Buffer | null> {
  try {
    const res = await fetch(src.trim(), { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return await sharp(buf, { failOn: "none" })
      .resize({ height: 320, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch {
    return null;
  }
}

const VARIANT_TOOL = "pick_matching_version";

/**
 * Compara la foto contra las imágenes oficiales de cada versión (normal,
 * alterna, manga, SP…) y elige la que es. Solo se llama si hay más de una.
 */
export async function pickVariant(
  imageJpeg: Buffer,
  options: CardCandidate[]
): Promise<VariantPick> {
  const capped = options.slice(0, 16);
  const thumbs = await Promise.all(capped.map((c) => thumbnail(c.src)));
  const usable = capped
    .map((card, i) => ({ card, thumb: thumbs[i] }))
    .filter((o): o is { card: CardCandidate; thumb: Buffer } => o.thumb !== null);
  if (usable.length < 2) {
    return { cardId: usable[0]?.card.id ?? null, confidence: 0, compared: usable.length };
  }

  const content: Anthropic.ContentBlockParam[] = [
    {
      type: "text",
      text: [
        "The first image is a webcam photo of one One Piece Card Game card (it may be tilted, blurred, held in a hand, or have glare).",
        `Then come ${usable.length} official images of different printed versions that share the same card code (regular art, alternate/parallel art, manga art, SP, etc.).`,
        "Decide which official version is the card in the photo. Compare the artwork, frame, borders and finish — not the text, which is the same in all of them.",
        "Call the pick_matching_version tool with the option number, or null if none matches.",
      ].join("\n"),
    },
    {
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: imageJpeg.toString("base64") },
    },
  ];
  usable.forEach(({ thumb }, i) => {
    content.push({ type: "text", text: `Option ${i + 1}:` });
    content.push({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: thumb.toString("base64") },
    });
  });

  const response = await getClient().messages.create({
    model: CARD_SCAN_MODEL,
    max_tokens: 512,
    thinking: { type: "disabled" },
    messages: [{ role: "user", content }],
    tools: [
      {
        name: VARIANT_TOOL,
        description: "Report which official version matches the photographed card.",
        input_schema: {
          type: "object",
          properties: {
            option: {
              type: ["integer", "null"],
              description: `Matching option number from 1 to ${usable.length}, or null if none matches.`,
            },
            confidence: { type: "number", description: "Confidence between 0 and 1." },
          },
          required: ["option", "confidence"],
        },
      },
    ],
    tool_choice: { type: "tool", name: VARIANT_TOOL },
  });

  const parsed = toolInput<{ option: number | null; confidence: number }>(response, VARIANT_TOOL);
  const index = typeof parsed.option === "number" ? parsed.option - 1 : -1;
  const chosen = usable[index]?.card ?? null;
  return { cardId: chosen?.id ?? null, confidence: clamp01(parsed.confidence), compared: usable.length };
}
