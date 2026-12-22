import Link from "next/link";
import { ArrowRight, ShieldAlert } from "lucide-react";

import { StatusPage, statusPrimary } from "@/components/oh/StatusPage";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export default function Unauthorized() {
  const lang = getRequestLang();
  return (
    <StatusPage
      icon={<ShieldAlert className="h-7 w-7" aria-hidden />}
      title={tx(lang, "No tienes acceso a esta página", "You don’t have access to this page")}
      description={tx(lang, "Entra con una cuenta que tenga permiso para verla.", "Sign in with an account that has permission to see it.")}
      actions={
        <Link href="/" className={statusPrimary}>
          {tx(lang, "Ir al inicio", "Go to home")}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      }
    />
  );
}
