import Link from "next/link";
import { ArrowLeft, Layers } from "lucide-react";

import { StatusPage, statusPrimary, statusSecondary } from "@/components/oh/StatusPage";
import { getRequestLang } from "@/lib/i18n/server";
import { tx } from "@/lib/i18n/lang";

export default function NotFound() {
  const lang = getRequestLang();
  return (
    <StatusPage
      code="404"
      title={tx(lang, "Esta página se perdió en el Grand Line", "This page got lost in the Grand Line")}
      description={tx(lang, "Ni el Log Pose la encuentra. Revisa el enlace o vuelve a las cartas.", "Not even the Log Pose can find it. Check the link or head back to the cards.")}
      actions={
        <>
          <Link href="/card-list" className={statusPrimary}>
            <Layers className="h-4 w-4" aria-hidden />
            {tx(lang, "Ver cartas", "See cards")}
          </Link>
          <Link href="/" className={statusSecondary}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {tx(lang, "Volver al inicio", "Back to home")}
          </Link>
        </>
      }
      footnote={tx(lang, "Gomu Gomu no… página no encontrada.", "Gomu Gomu no… page not found.")}
    />
  );
}
