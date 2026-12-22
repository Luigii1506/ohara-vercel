"use client";

import { useEffect, useState } from "react";
import { reloadOnceAfterError } from "@/lib/app/recoverOnce";
import { LANG_COOKIE, isLang, type Lang } from "@/lib/i18n/lang";

/** Aquí no hay I18nProvider: el idioma sale de la cookie del menú, del <html lang> o del navegador. */
function clientLang(): Lang {
  const cookie = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${LANG_COOKIE}=`))
    ?.slice(LANG_COOKIE.length + 1);
  if (isLang(cookie)) return cookie;
  const htmlLang = document.documentElement.lang?.slice(0, 2);
  if (isLang(htmlLang)) return htmlLang;
  return (navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en";
}

/**
 * Lo mismo que app/error.tsx, pero cuando truena el layout de la raíz (aquí no hay estilos de la app: va con estilos
 * propios, mínimos).
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const [reloading, setReloading] = useState(true);
  const [lang, setLang] = useState<Lang>("es");
  const tx = (es: string, en: string) => (lang === "en" ? en : es);

  useEffect(() => {
    setLang(clientLang());
  }, []);

  useEffect(() => {
    console.error(error);
    if (!reloadOnceAfterError()) setReloading(false);
  }, [error]);

  return (
    <html lang={lang} translate="no">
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
            {reloading
              ? tx("Cargando la versión nueva…", "Loading the new version…")
              : tx("Algo no cargó bien", "Something didn’t load right")}
          </h1>
          <p style={{ fontSize: 15, lineHeight: 1.5, margin: "0 0 24px", color: "#5B6472" }}>
            {reloading
              ? tx("Ohara se acaba de actualizar. Un segundo.", "Ohara was just updated. One second.")
              : tx("Recarga la página. Si vuelve a pasar, avísanos en el live.", "Reload the page. If it happens again, let us know on the live.")}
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
              {tx("Recargar", "Reload")}
            </button>
          )}
        </div>
      </body>
    </html>
  );
}
