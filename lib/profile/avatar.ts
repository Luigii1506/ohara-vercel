import { randomBytes } from "node:crypto";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";
import prisma from "@/lib/prisma";
import { ensureCustomers } from "@/lib/customers";
import type { WebUser } from "./link";

/**
 * «Subir mi foto» del perfil (dueño 2026-12-21: «¿por qué no puedo cambiar mi foto?»; Palmstreet no manda foto de
 * quien no tiene una puesta allá). La foto se revisa con sharp (si no es imagen, no entra), se endereza (EXIF), se
 * recorta cuadrada a 400 px en WebP y va a R2 `avatars/` (pública por el Worker de imágenes). Queda como la foto de su
 * cliente (`Customer.avatarUrl`): la misma que se ve en el resto de la web.
 */

export const AVATAR_MAX_BYTES = 6 * 1024 * 1024;
const AVATAR_PREFIX = "avatars/";

export class AvatarError extends Error {}

const publicBase = () => (process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_WORKER_URL || "https://images.oharatcg.com").replace(/\/+$/, "");

/** ¿Es una foto subida desde el perfil? */
export const isUploadedAvatar = (url: string | null | undefined) => Boolean(url && url.includes(`/${AVATAR_PREFIX}`));

let client: S3Client | null = null;
const s3 = () =>
  (client ??= new S3Client({
    region: "auto",
    endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  }));

export async function uploadProfileAvatar(user: WebUser, file: Buffer) {
  if (!file.length) throw new AvatarError("Elige una foto.");
  if (file.length > AVATAR_MAX_BYTES) throw new AvatarError("La foto pesa mucho (máx. 6 MB).");
  if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
    throw new Error("Config de R2 faltante");
  }
  let webp: Buffer;
  try {
    const meta = await sharp(file, { limitInputPixels: 40_000_000 }).metadata();
    if (!meta.width || !meta.height || meta.width < 64 || meta.height < 64) throw new AvatarError("La foto es muy chica.");
    webp = await sharp(file, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(400, 400, { fit: "cover", position: "attention" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (error) {
    if (error instanceof AvatarError) throw error;
    throw new AvatarError("No pudimos leer esa foto. Prueba con una JPG o PNG.");
  }
  const key = `${AVATAR_PREFIX}u${user.id}-${randomBytes(6).toString("hex")}.webp`;
  await s3().send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME || "ohara",
      Key: key,
      Body: webp,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    })
  );
  const url = `${publicBase()}/${key}`;
  const ids = await ensureCustomers([{ key: `u:${user.id}`, label: user.name || "Cliente", avatarUrl: user.image }]);
  const customerId = ids.get(`u:${user.id}`);
  if (!customerId) throw new Error("Sin cliente");
  await prisma.customer.update({ where: { id: customerId }, data: { avatarUrl: url } });
  return url;
}
