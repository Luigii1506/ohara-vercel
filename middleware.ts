import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken, type JWT } from "next-auth/jwt";

/**
 * /api/admin/* — cerrado por defecto: requiere rol ADMIN salvo las
 * excepciones de abajo. Antes estas rutas no tenían ninguna protección
 * (cualquiera podía editar/borrar cartas, sets, linkear TCGplayer…).
 *
 * OJO al añadir excepciones: varias páginas PÚBLICAS leen el catálogo desde
 * /api/admin/cards y /api/admin/sets (card-list, deckbuilder, prefetch SSR).
 */

// Lecturas (GET/HEAD) públicas que usan páginas no-admin.
const PUBLIC_READ_API = [
  /^\/api\/admin\/cards$/, // catálogo: card-list, deckbuilder, prefetch
  /^\/api\/admin\/cards\/\d+$/, // detalle de carta
  /^\/api\/admin\/cards\/code\/[^/]+$/,
  /^\/api\/admin\/cards\/by-code\/[^/]+$/,
  /^\/api\/admin\/cards\/by-set(\/[^/]+)?$/,
  /^\/api\/admin\/cards\/by-set-id\/[^/]+$/,
  /^\/api\/admin\/cards\/last-updated$/,
  /^\/api\/admin\/sets$/, // useSetsQuery
  /^\/api\/admin\/shop-decks(\/\d+)?$/, // decks publicados de la tienda
  /^\/api\/admin\/deck\/\d+$/, // simulador
];

// Decks del usuario: cualquier usuario logueado (los handlers / el check de
// abajo limitan a los suyos).
const USER_DECKS_LIST_API = /^\/api\/admin\/decks\/user\/([^/]+)$/;
const USER_DECK_CREATE_API = /^\/api\/admin\/decks$/;

const jsonError = (status: 401 | 403, error: string) =>
  NextResponse.json({ error }, { status });

const isAdmin = (token: JWT | null) => token?.role === "ADMIN";

async function guardAdminApi(request: NextRequest, pathname: string) {
  const method = request.method.toUpperCase();
  const isRead = method === "GET" || method === "HEAD";
  // Los decks sin publicar de la tienda solo los ve un admin.
  const wantsUnpublished =
    request.nextUrl.searchParams.get("includeUnpublished") === "true";

  if (
    isRead &&
    !wantsUnpublished &&
    PUBLIC_READ_API.some((re) => re.test(pathname))
  ) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });
  if (!token) return jsonError(401, "Unauthorized");
  if (isAdmin(token)) return NextResponse.next();

  // Usuario normal: solo sus decks.
  const userDecks = pathname.match(USER_DECKS_LIST_API);
  if (isRead && userDecks && userDecks[1] === token.sub) {
    return NextResponse.next();
  }
  if (method === "POST" && USER_DECK_CREATE_API.test(pathname)) {
    return NextResponse.next();
  }

  return jsonError(403, "Forbidden");
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAdminRoute = pathname.startsWith("/admin");
  const isAdminApi =
    pathname === "/api/admin" || pathname.startsWith("/api/admin/");
  const isMasterSetsPage =
    pathname === "/master-sets" || pathname.startsWith("/master-sets/");
  const isMasterSetsApi =
    pathname === "/api/master-sets" || pathname.startsWith("/api/master-sets/");

  // Permitir rutas públicas y archivos estáticos
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/favicon.ico")
  ) {
    return NextResponse.next();
  }

  if (isAdminApi) {
    return guardAdminApi(request, pathname);
  }

  // Solo interceptar rutas protegidas
  if (!isAdminRoute && !isMasterSetsPage && !isMasterSetsApi) {
    return NextResponse.next();
  }

  // Obtener el token que contiene el rol y demás datos
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  // Si no hay token o no se encontró email, redirige a login o responde 401 en API
  if (!token || !token.email) {
    if (isMasterSetsApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const loginUrl = new URL("/login", request.url);
    if (isMasterSetsPage) {
      const callbackUrl = `${pathname}${request.nextUrl.search}`;
      loginUrl.searchParams.set("callbackUrl", callbackUrl);
    }
    return NextResponse.redirect(loginUrl);
  }

  // Para todas las rutas de /admin, solo permitir ADMIN
  if (isAdminRoute && token.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/unauthorized", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/api/admin/:path*",
    "/master-sets/:path*",
    "/api/master-sets/:path*",
  ],
};
