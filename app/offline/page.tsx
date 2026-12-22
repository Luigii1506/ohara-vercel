"use client";

import { Home, RefreshCw, WifiOff } from "lucide-react";
import { useRouter } from "next/navigation";

import { StatusPage, statusPrimary, statusSecondary } from "@/components/oh/StatusPage";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Página sin conexión: se muestra cuando no hay internet y la página no está guardada.
 */
export default function OfflinePage() {
  const router = useRouter();
  const { tx } = useI18n();

  return (
    <StatusPage
      icon={<WifiOff className="h-7 w-7" aria-hidden />}
      title={tx("Sin conexión", "You’re offline")}
      description={tx(
        "No pudimos cargar esta página porque no hay internet. Revisa tu WiFi o tus datos y vuelve a intentar; si ya la habías visto, puede cargarse de lo guardado.",
        "We couldn’t load this page because there’s no internet. Check your Wi-Fi or data and try again; if you’ve seen it before, it may load from what’s saved."
      )}
      actions={
        <>
          <button type="button" className={statusPrimary} onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            {tx("Intentar de nuevo", "Try again")}
          </button>
          <button type="button" className={statusSecondary} onClick={() => router.push("/")}>
            <Home className="h-4 w-4" aria-hidden />
            {tx("Ir al inicio", "Go to home")}
          </button>
        </>
      }
      footnote={tx("Cuando regrese la conexión, vuelve a intentar.", "When your connection is back, try again.")}
    />
  );
}
