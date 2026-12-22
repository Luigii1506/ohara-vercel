"use client";

import { useEffect, useState } from "react";
import { reloadOnceAfterError } from "@/lib/app/recoverOnce";

/**
 * Lo mismo que app/error.tsx, pero cuando truena el layout de la raíz (aquí no hay estilos de la app: va con estilos
 * propios, mínimos).
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const [reloading, setReloading] = useState(true);

  useEffect(() => {
    console.error(error);
    if (!reloadOnceAfterError()) setReloading(false);
  }, [error]);

  return (
    <html lang="es" translate="no">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#F4F6F9",
          color: "#20252D",
          fontFamily: "system-ui, -apple-system, sans-serif",
          textAlign: "center",
          padding: 24,
        }}
      >
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 26, color: "#102642", margin: "0 0 12px" }}>
            {reloading ? "Cargando la versión nueva…" : "Algo no cargó bien"}
          </h1>
          <p style={{ fontSize: 15, lineHeight: 1.5, margin: "0 0 24px", color: "#5B6472" }}>
            {reloading ? "Ohara se acaba de actualizar. Un segundo." : "Recarga la página. Si vuelve a pasar, avísanos en el live."}
          </p>
          {reloading ? null : (
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                height: 48,
                padding: "0 24px",
                borderRadius: 8,
                border: 0,
                background: "#102642",
                color: "#fff",
                fontSize: 15,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Recargar
            </button>
          )}
        </div>
      </body>
    </html>
  );
}
