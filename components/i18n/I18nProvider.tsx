"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Messages, MessageKey, SupportedLanguage } from "./messages";
import { messages } from "./messages";
import { LANG_COOKIE, LANG_COOKIE_MAX_AGE, isLang, localeOf, type Lang } from "@/lib/i18n/lang";

/**
 * Idioma de la PÁGINA (inglés / español). Dueño 2026-12-22: se elige en el menú («Idioma» / «Language») y, si nunca lo
 * ha elegido, sale el de su teléfono o, si su teléfono está en otro idioma, por país (México → español, resto → inglés).
 * El servidor lo calcula (`lib/i18n/server.ts`) y lo manda como `initialLang`: la página llega ya en su idioma, sin
 * parpadeo. Lo que elige en el menú va a la cookie `ohara-lang`.
 *
 * Para traducir un texto:
 *   const { tx } = useI18n();  tx("Imprimir", "Print")  ·  tx(`${n} cartas`, `${n} cards`)
 * `t(key)` (diccionario de `messages.ts`) sigue para lo viejo.
 */

type LanguageOption = {
  code: SupportedLanguage;
  label: string;
};

// Cada idioma con su propio nombre: quien no entiende el actual reconoce el suyo.
const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "es", label: "Español" },
  { code: "en", label: "English" },
];

type I18nContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /** El texto en el idioma de la página: `tx("Hola", "Hello")`. */
  tx: (es: string, en: string) => string;
  /** «es-MX» / «en-US» para fechas y números. */
  locale: string;
  languages: LanguageOption[];
};

const I18nContext = createContext<I18nContextValue | null>(null);

function readLangCookie(): Lang | null {
  if (typeof document === "undefined") return null;
  const raw = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${LANG_COOKIE}=`))
    ?.slice(LANG_COOKIE.length + 1);
  return isLang(raw) ? raw : null;
}

export const I18nProvider = ({
  children,
  initialLang = "es",
}: {
  children: React.ReactNode;
  initialLang?: Lang;
}) => {
  // En el navegador manda la cookie (si se volvió a montar tras cambiarlo); en la primera carga es igual a `initialLang`.
  const [lang, setLangState] = useState<Lang>(() => readLangCookie() ?? initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const router = useRouter();
  const setLang = useCallback(
    (nextLang: Lang) => {
      document.cookie = `${LANG_COOKIE}=${nextLang}; path=/; max-age=${LANG_COOKIE_MAX_AGE}; samesite=lax`;
      setLangState(nextLang);
      // Lo que pinta el servidor (títulos de página, textos de páginas del servidor) también cambia.
      router.refresh();
    },
    [router]
  );

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => {
      const currentMessages: Messages = messages[lang];
      const fallbackMessages: Messages = messages.en;
      const template = currentMessages[key] ?? fallbackMessages[key] ?? key;
      if (!vars) return template;
      return Object.keys(vars).reduce((result, variable) => {
        return result.replace(`{${variable}}`, String(vars[variable]));
      }, template);
    },
    [lang]
  );

  const tx = useCallback((es: string, en: string) => (lang === "en" ? en : es), [lang]);

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      tx,
      locale: localeOf(lang),
      languages: LANGUAGE_OPTIONS,
    }),
    [lang, setLang, t, tx]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return context;
};

/** Atajo: `const tx = useTx(); tx("Hola", "Hello")`. */
export const useTx = () => useI18n().tx;
