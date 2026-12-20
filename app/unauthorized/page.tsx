import Link from "next/link";
import { ArrowRight, ShieldAlert } from "lucide-react";

import { StatusPage, statusPrimary } from "@/components/oh/StatusPage";

export default function Unauthorized() {
  return (
    <StatusPage
      icon={<ShieldAlert className="h-7 w-7" aria-hidden />}
      title="No tienes acceso a esta página"
      description="Entra con una cuenta que tenga permiso para verla."
      actions={
        <Link href="/" className={statusPrimary}>
          Ir al inicio
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      }
    />
  );
}
