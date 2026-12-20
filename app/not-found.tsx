import Link from "next/link";
import { ArrowLeft, Layers } from "lucide-react";

import { StatusPage, statusPrimary, statusSecondary } from "@/components/oh/StatusPage";

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="Esta página se perdió en el Grand Line"
      description="Ni el Log Pose la encuentra. Revisa el enlace o vuelve a las cartas."
      actions={
        <>
          <Link href="/card-list" className={statusPrimary}>
            <Layers className="h-4 w-4" aria-hidden />
            Ver cartas
          </Link>
          <Link href="/" className={statusSecondary}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Volver al inicio
          </Link>
        </>
      }
      footnote="Gomu Gomu no… página no encontrada."
    />
  );
}
