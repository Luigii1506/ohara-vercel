/**
 * Carpetas de R2 que se pueden ver en Studio → Archivos (sin imports de servidor: lo usa la página).
 * Las privadas (card-scans, live-archive, live-downloads) NO van: el Worker público no las sirve.
 */

export type R2FolderGroup = "uploads" | "catalog";

export type R2Folder = {
  prefix: string;
  label: string;
  group: R2FolderGroup;
  /** Miles de archivos: se busca por código en el servidor y se carga por partes. */
  big?: boolean;
};

export const R2_FOLDERS: R2Folder[] = [
  { prefix: "videos/", label: "Videos", group: "uploads" },
  { prefix: "overlay-images/", label: "Imágenes del overlay", group: "uploads" },
  { prefix: "audio/", label: "Sonidos", group: "uploads" },
  { prefix: "avatars/", label: "Fotos de perfil", group: "uploads" },
  { prefix: "cards/", label: "Cartas", group: "catalog", big: true },
  { prefix: "products/", label: "Productos", group: "catalog" },
  { prefix: "sets/", label: "Sets", group: "catalog" },
  { prefix: "playmats/", label: "Playmats", group: "catalog" },
  { prefix: "sleeves/", label: "Fundas", group: "catalog" },
  { prefix: "uncut-sheets/", label: "Uncut sheets", group: "catalog" },
];

export const R2_GROUP_LABEL: Record<R2FolderGroup, string> = { uploads: "Mis subidas", catalog: "Catálogo" };

export const r2FolderOf = (prefix: string | null | undefined) => R2_FOLDERS.find((f) => f.prefix === prefix) ?? null;

export type R2FileKind = "video" | "image" | "audio" | "other";

export type R2File = {
  key: string;
  /** Nombre sin la carpeta. */
  name: string;
  url: string;
  kind: R2FileKind;
  size: number;
  modified: string | null;
  /** Mismo etag = mismo contenido (archivo repetido aunque tenga otro nombre). */
  etag: string | null;
  /** Imagen chica para la cuadrícula (la `-thumb` si existe). */
  thumb: string | null;
  /** Otros tamaños de la misma imagen (large, medium…), del más grande al más chico. */
  variants: { label: string; url: string }[];
};

export type R2ListResult = {
  folder: string;
  files: R2File[];
  /** Hay más (solo carpetas grandes): pedir otra vez con este cursor. */
  cursor: string | null;
};

const EXT_KIND: Record<string, R2FileKind> = {
  mp4: "video",
  webm: "video",
  mov: "video",
  m4v: "video",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
  gif: "image",
  avif: "image",
  mp3: "audio",
  m4a: "audio",
  ogg: "audio",
  wav: "audio",
};

export const r2KindOf = (key: string): R2FileKind => EXT_KIND[key.split(".").pop()?.toLowerCase() ?? ""] ?? "other";

/** Tamaños que genera la subida de imágenes (lib/r2/uploadCardImage.ts), del más grande al más chico. */
export const R2_IMAGE_SIZES = ["large", "medium", "small", "thumb", "xs", "tiny"] as const;
