import R2FilesClient from "@/components/studio/files/R2FilesClient";

export const dynamic = "force-dynamic";

/** Studio → Archivos: videos, imágenes y sonidos de R2 (lib/r2/browser.ts). Ver, copiar el link y encontrar repetidos. */
export default function StudioArchivosPage() {
  return <R2FilesClient />;
}
