"use client";

import { Home, RefreshCw, WifiOff } from "lucide-react";
import { useRouter } from "next/navigation";

import { StatusPage, statusPrimary, statusSecondary } from "@/components/oh/StatusPage";

/**
 * Página sin conexión: se muestra cuando no hay internet y la página no está guardada.
 */
export default function OfflinePage() {
  const router = useRouter();

  return (
    <StatusPage
      icon={<WifiOff className="h-7 w-7" aria-hidden />}
      title="Sin conexión"
      description="No pudimos cargar esta página porque no hay internet. Revisa tu WiFi o tus datos y vuelve a intentar; si ya la habías visto, puede cargarse de lo guardado."
      actions={
        <>
          <button type="button" className={statusPrimary} onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            Intentar de nuevo
          </button>
          <button type="button" className={statusSecondary} onClick={() => router.push("/")}>
            <Home className="h-4 w-4" aria-hidden />
            Ir al inicio
          </button>
        </>
      }
      footnote="Cuando regrese la conexión, vuelve a intentar."
    />
  );
}
