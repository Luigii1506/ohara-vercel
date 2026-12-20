import { ListObjectsV2Command, S3Client, type _Object } from "@aws-sdk/client-s3";
import { R2_IMAGE_SIZES, r2FolderOf, r2KindOf, type R2File, type R2ListResult } from "@/lib/r2/folders";

/**
 * Studio → Archivos: lista lo que hay en R2 (solo lectura). Agrupa los tamaños de una imagen
 * (`x.webp`, `x-large.webp`, `x-thumb.webp`…) en un solo archivo.
 */

const BUCKET = process.env.R2_BUCKET_NAME || "ohara";
const PUBLIC_URL = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
/** Carpeta chica: se trae completa (las de subidas tienen decenas; products ~500). */
const SMALL_MAX_PAGES = 10;
/** Carpeta grande (cartas, 230 mil): por búsqueda y por partes. */
const BIG_MAX_PAGES = 4;

export class R2BrowserError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

let client: S3Client | null = null;
function s3(): S3Client {
  if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY || !PUBLIC_URL) {
    throw new R2BrowserError("Falta la configuración de R2 (CLOUDFLARE_ACCOUNT_ID / R2_* / R2_PUBLIC_URL)", 500);
  }
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
  });
  return client;
}

const publicUrl = (key: string) => `${PUBLIC_URL}/${key.split("/").map(encodeURIComponent).join("/")}`;

const SIZE_RE = new RegExp(`^(.*)-(${R2_IMAGE_SIZES.join("|")})(\\.[a-z0-9]+)$`, "i");

/** Junta los tamaños de cada imagen en uno solo. */
function groupObjects(objects: _Object[], folder: string): R2File[] {
  const groups = new Map<string, { main: _Object | null; sizes: Map<string, _Object> }>();
  for (const obj of objects) {
    const key = obj.Key;
    if (!key || key.endsWith("/")) continue;
    const match = r2KindOf(key) === "image" ? SIZE_RE.exec(key) : null;
    const base = match ? `${match[1]}${match[3]}` : key;
    const group = groups.get(base) ?? { main: null, sizes: new Map() };
    if (match) group.sizes.set(match[2].toLowerCase(), obj);
    else group.main = obj;
    groups.set(base, group);
  }

  const files: R2File[] = [];
  for (const [base, { main, sizes }] of Array.from(groups)) {
    // Sin original: el tamaño más grande hace de principal.
    const fallback = R2_IMAGE_SIZES.map((s) => sizes.get(s)).find(Boolean) ?? null;
    const head = main ?? fallback;
    if (!head?.Key) continue;
    const thumb = sizes.get("thumb") ?? sizes.get("small") ?? sizes.get("xs") ?? null;
    files.push({
      key: head.Key,
      name: base.slice(folder.length),
      url: publicUrl(head.Key),
      kind: r2KindOf(head.Key),
      size: head.Size ?? 0,
      modified: head.LastModified ? head.LastModified.toISOString() : null,
      etag: head.ETag ? head.ETag.replace(/"/g, "") : null,
      thumb: thumb?.Key ? publicUrl(thumb.Key) : null,
      variants: R2_IMAGE_SIZES.flatMap((s) => {
        const obj = sizes.get(s);
        return obj?.Key && obj !== head ? [{ label: s, url: publicUrl(obj.Key) }] : [];
      }),
    });
  }
  return files;
}

async function listPrefix(prefix: string, maxPages: number, cursor?: string | null) {
  const objects: _Object[] = [];
  let token = cursor || undefined;
  for (let page = 0; page < maxPages; page++) {
    const res = await s3().send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix, ContinuationToken: token }));
    objects.push(...(res.Contents ?? []));
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
    if (!token) break;
  }
  return { objects, cursor: token ?? null };
}

/**
 * Carpeta chica: todo (la búsqueda la hace la página). Carpeta grande: lo que EMPIEZA con `q`
 * (como se escribe y en mayúsculas: «op12-041» encuentra «OP12-041…»), por partes con `cursor`.
 */
export async function listR2Files(input: { folder: unknown; q?: unknown; cursor?: unknown }): Promise<R2ListResult> {
  const folder = r2FolderOf(typeof input.folder === "string" ? input.folder : null);
  if (!folder) throw new R2BrowserError("Carpeta no permitida");
  if (!folder.big) {
    const { objects } = await listPrefix(folder.prefix, SMALL_MAX_PAGES);
    return { folder: folder.prefix, files: groupObjects(objects, folder.prefix), cursor: null };
  }

  const q = typeof input.q === "string" ? input.q.trim().replace(/^\/+/, "").slice(0, 80) : "";
  const cursor = typeof input.cursor === "string" && input.cursor ? input.cursor : null;
  const prefixes = Array.from(new Set([q, q.toUpperCase()])).map((s) => folder.prefix + s);
  // Con cursor se sigue solo la primera variante (la que lo dio).
  if (cursor) {
    const { objects, cursor: next } = await listPrefix(prefixes[0], BIG_MAX_PAGES, cursor);
    return { folder: folder.prefix, files: groupObjects(objects, folder.prefix), cursor: next };
  }
  const results = await Promise.all(prefixes.map((p) => listPrefix(p, BIG_MAX_PAGES)));
  const seen = new Set<string>();
  const objects = results.flatMap((r) => r.objects).filter((o) => (o.Key && !seen.has(o.Key) ? (seen.add(o.Key), true) : false));
  return { folder: folder.prefix, files: groupObjects(objects, folder.prefix), cursor: results[0].cursor };
}
