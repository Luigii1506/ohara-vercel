"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw, RotateCcw } from "lucide-react";
import { StatusPage, statusPrimary, statusSecondary } from "@/components/oh/StatusPage";
import { reloadOnceAfterError } from "@/lib/app/recoverOnce";

/**
 * Si una página truena (casi siempre: la pestaña venía de antes de un deploy), recarga sola una vez en vez de dejar la
 * pantalla «Application error». Si vuelve a tronar, enseña esto con «Recargar».
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [reloading, setReloading] = useState(true);

  useEffect(() => {
    console.error(error);
    if (!reloadOnceAfterError()) setReloading(false);
  }, [error]);

  if (reloading) {
    return (
      <StatusPage
        icon={<Loader2 className="h-7 w-7 animate-spin" aria-hidden />}
        title="Cargando la versión nueva…"
        description="Ohara se acaba de actualizar. Un segundo."
      />
    );
  }

  return (
    <StatusPage
      icon={<RefreshCw className="h-7 w-7" aria-hidden />}
      title="Algo no cargó bien"
      description="Recarga la página. Si vuelve a pasar, avísanos en el live."
      actions={
        <>
          <button type="button" className={statusPrimary} onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            Recargar
          </button>
          <button type="button" className={statusSecondary} onClick={() => reset()}>
            <RotateCcw className="h-4 w-4" aria-hidden />
            Intentar otra vez
          </button>
        </>
      }
      footnote={error.digest ? `Código: ${error.digest}` : undefined}
    />
  );
}
