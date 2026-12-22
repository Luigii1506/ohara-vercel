import "server-only";
import { cookies, headers } from "next/headers";
import { LANG_COOKIE, resolveLang, type Lang } from "@/lib/i18n/lang";

/**
 * Idioma de la página en el servidor (layout, páginas del servidor). Lee la cookie del menú y, si no hay, el idioma del
 * teléfono (`Accept-Language`) y el país de Vercel (`x-vercel-ip-country`). Ver `lib/i18n/lang.ts`.
 */
export function getRequestLang(): Lang {
  const h = headers();
  return resolveLang({
    cookie: cookies().get(LANG_COOKIE)?.value,
    acceptLanguage: h.get("accept-language"),
    country: h.get("x-vercel-ip-country"),
  });
}

/** Lo mismo para una ruta de API (mensajes de error que ve el cliente). */
export function langFromRequest(request: Request): Lang {
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${LANG_COOKIE}=`))
    ?.slice(LANG_COOKIE.length + 1);
  return resolveLang({
    cookie,
    acceptLanguage: request.headers.get("accept-language"),
    country: request.headers.get("x-vercel-ip-country"),
  });
}
