import CardListClient from "./CardListClient";
import {
  buildFiltersFromSearchParams,
  fetchCardsPageFromDb,
} from "@/lib/cards/query";
import type { CardsPage } from "@/lib/cards/types";
import { mergeFiltersWithSetCode } from "@/lib/cards/types";
import { cookies, headers } from "next/headers";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { linkStatusOf } from "@/lib/profile/link";
import type { StartInitial } from "@/lib/start/types";

// Carga inicial diferenciada: 60 en desktop, 40 en mobile
const INITIAL_LIMIT_DESKTOP = 60;
const INITIAL_LIMIT_MOBILE = 40;

type PageProps = {
  searchParams: Record<string, string | string[] | undefined>;
};

const toURLSearchParams = (
  params: Record<string, string | string[] | undefined>
) => {
  const searchParams = new URLSearchParams();

  for (const key in params) {
    if (!Object.prototype.hasOwnProperty.call(params, key)) continue;
    const value = params[key];
    if (Array.isArray(value)) {
      value.forEach((entry) => {
        if (entry !== undefined) {
          searchParams.append(key, entry);
        }
      });
    } else if (value !== undefined) {
      searchParams.set(key, value);
    }
  }

  return searchParams;
};

/** En qué paso de «Juega con Ohara» va quien entra, para pintarlo bien desde el principio. Sin sesión no pregunta nada. */
async function startInitialOf(): Promise<StartInitial> {
  if (!cookies().getAll().some((cookie) => cookie.name.includes("next-auth.session-token"))) return null;
  try {
    const auth = await getAuthenticatedUser();
    if (!auth.success || !auth.user) return null;
    return { name: auth.user.name ?? "", status: await linkStatusOf(auth.user.id as number) };
  } catch (error) {
    console.error("[card-list] juega con Ohara", error);
    return null;
  }
}

export default async function CardListPage({ searchParams }: PageProps) {
  const params = toURLSearchParams(searchParams);
  const setCode = params.get("setCode");

  // Se ven TODAS; «Solo legales» (o `?standardLegal=true`) deja solo lo que se juega en Standard (dueño 2026-12-21).
  // El orden elegido viaja en la página como `sort`; sin elegir nada, las más nuevas primero (dueño 2027-01-01).
  if (!params.has("sortBy")) params.set("sortBy", params.get("sort") ?? "newest");
  const urlFilters = buildFiltersFromSearchParams(params);
  const initialFilters = mergeFiltersWithSetCode({ ...urlFilters, sortBy: urlFilters.sortBy ?? "newest" }, setCode);

  // Detectar dispositivo móvil desde headers
  const headersList = headers();
  const userAgent = headersList.get("user-agent") || "";
  const isMobile = /Mobile|Android|iPhone/i.test(userAgent);

  const initialLimit = isMobile ? INITIAL_LIMIT_MOBILE : INITIAL_LIMIT_DESKTOP;

  const [initialData, start]: [CardsPage, StartInitial] = await Promise.all([
    fetchCardsPageFromDb({
      filters: initialFilters,
      includeRelations: true,
      includeAlternates: true,
      includeCounts: true,
      limit: initialLimit,
    }),
    startInitialOf(),
  ]);

  return (
    <CardListClient initialData={initialData} initialFilters={initialFilters} start={start} />
  );
}
