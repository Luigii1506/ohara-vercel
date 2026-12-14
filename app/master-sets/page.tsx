export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { getMasterSetSummariesPage } from "@/lib/master-sets/query";
import { getMasterSetViewerId } from "@/lib/master-sets/viewer";
import MasterSetsListClient from "./MasterSetsListClient";
import { REGIONS, type PriceField } from "./cameoConstants";

export const metadata: Metadata = {
  title: "Cameos · One Piece Card Game | Ohara TCG",
  description:
    "Todas las cartas del One Piece Card Game donde aparece cada personaje: cameos en el arte, sus cartas y su valor.",
};

type PageProps = {
  searchParams: Record<string, string | string[] | undefined>;
};

const read = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] ?? "" : value ?? "");

export default async function MasterSetsPage({ searchParams }: PageProps) {
  const userId = await getMasterSetViewerId();
  const search = read(searchParams.search).trim();
  const regionParam = read(searchParams.region);
  const region = REGIONS.some((item) => item.value === regionParam) ? regionParam : "US";
  const priceField: PriceField = read(searchParams.priceField) === "midPrice" ? "midPrice" : "marketPrice";

  const initialPage = await getMasterSetSummariesPage({
    userId,
    search: search || undefined,
    variantMode: "all",
    region,
    relationType: "all",
    limit: 24,
  });

  return (
    <MasterSetsListClient
      initialPage={initialPage}
      search={search}
      region={region}
      priceField={priceField}
      signedIn={userId !== null}
    />
  );
}
