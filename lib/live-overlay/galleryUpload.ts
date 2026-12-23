/**
 * Subida masiva del carrusel de fotos (dueño 2026-12-22: «tengo un folder de muchas fotos… arrastrarlas todas o
 * seleccionar un folder»). Reglas puras: qué archivo es foto, en qué orden van y de dónde sale el @ de cada una
 * (nada · nombre del archivo · nombre de la carpeta). La subida en sí vive en el panel (navegador → R2).
 */

import { cleanUsername } from "@/lib/live-overlay/gallery";

/** Cuántas fotos se suben a la vez. */
export const GALLERY_UPLOAD_PARALLEL = 4;
/** Más archivos que esto en una carpeta = probablemente no era la carpeta de fotos. */
export const GALLERY_SCAN_LIMIT = 2000;

export type GalleryAtSource = "none" | "file" | "folder";
export const GALLERY_AT_SOURCES: { id: GalleryAtSource; label: string; hint: string }[] = [
  { id: "none", label: "Nada", hint: "Las fotos entran sin @ (lo pones tú)" },
  { id: "file", label: "Nombre del archivo", hint: "«roy (2).jpg» → @roy" },
  { id: "folder", label: "Nombre de la carpeta", hint: "«Fotos/roy/IMG_1.jpg» → @roy" },
];

const PHOTO_EXT = /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i;
const HEIC_EXT = /\.(heic|heif)$/i;

export const isPhotoFile = (name: string, type = "") => type.startsWith("image/") || PHOTO_EXT.test(name);
export const isHeic = (name: string, type = "") => /image\/hei[cf]/i.test(type) || HEIC_EXT.test(name);

/** Orden de la carpeta: «2.jpg» antes que «10.jpg». */
export const comparePaths = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/** Nombres que pone la cámara o el teléfono: no son un usuario. */
const CAMERA_NAME = [
  /^(img|dsc|dscn|dscf|dcim|pxl|mvimg|photo|image|imagen|foto|pic|wp|fb_img|received|snapchat|signal|gopr|p)[\s_-]?\d/i,
  /^(screenshot|captura|whatsapp image|whatsapp|screen shot|imagen de whatsapp|foto de whatsapp|untitled|sin título|sin titulo)\b/i,
  /^[\d\s_.:-]+$/,
  /^[0-9a-f]{8}-?[0-9a-f]{4}-?/i,
];

/** «roy (2).jpg», «roy 2.jpg», «roy copia.jpg», «@roy.png» → «roy». Nombre de cámara → "". */
export function usernameFromName(raw: string) {
  let name = raw.replace(/\.[a-z0-9]{2,5}$/i, "").trim();
  name = name
    .replace(/\s*\(\d+\)$/, "")
    .replace(/[\s_-]+(copy|copia|copie)(\s*\d+)?$/i, "")
    .replace(/\s+\d+$/, "")
    .trim();
  if (!name || CAMERA_NAME.some((re) => re.test(name))) return "";
  return cleanUsername(name);
}

/** El @ de una foto según de dónde lo quiere el dueño. `path` = «Carpeta/sub/foto.jpg» (o solo «foto.jpg»). */
export function usernameForPath(path: string, source: GalleryAtSource) {
  if (source === "none") return "";
  const parts = path.split("/").filter(Boolean);
  const file = parts[parts.length - 1] ?? "";
  if (source === "file") return usernameFromName(file);
  const folder = parts.length > 1 ? parts[parts.length - 2] : "";
  return folder ? usernameFromName(folder) : "";
}

/** Misma foto = mismo nombre, tamaño y fecha (para no subirla dos veces). */
export const photoKey = (file: { name: string; size: number; lastModified: number }) => `${file.name}|${file.size}|${file.lastModified}`;
