"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw, RotateCcw } from "lucide-react";
import { StatusPage, statusPrimary, statusSecondary } from "@/components/oh/StatusPage";
import { reloadOnceAfterError } from "@/lib/app/recoverOnce";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Si una página truena (casi siempre: la pestaña venía de antes de un deploy), recarga sola una vez en vez de dejar la
 * pantalla «Application error». Si vuelve a tronar, enseña esto con «Recargar».
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { tx } = useI18n();
  const [reloading, setReloading] = useState(true);

  useEffect(() => {
    console.error(error);
    if (!reloadOnceAfterError()) setReloading(false);
  }, [error]);

  if (reloading) {
    return (
      <StatusPage
        icon={<Loader2 className="h-7 w-7 animate-spin" aria-hidden />}
        title={tx("Cargando la versión nueva…", "Loading the new version…")}
        description={tx("Ohara se acaba de actualizar. Un segundo.", "Ohara was just updated. One second.")}
      />
    );
  }

  return (
    <StatusPage
      icon={<RefreshCw className="h-7 w-7" aria-hidden />}
      title={tx("Algo no cargó bien", "Something didn’t load right")}
      description={tx("Recarga la página. Si vuelve a pasar, avísanos en el live.", "Reload the page. If it happens again, let us know on the live.")}
      actions={
        <>
          <button type="button" className={statusPrimary} onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            {tx("Recargar", "Reload")}
          </button>
          <button type="button" className={statusSecondary} onClick={() => reset()}>
            <RotateCcw className="h-4 w-4" aria-hidden />
            {tx("Intentar otra vez", "Try again")}
          </button>
        </>
      }
      footnote={error.digest ? tx(`Código: ${error.digest}`, `Code: ${error.digest}`) : undefined}
    />
  );
}
