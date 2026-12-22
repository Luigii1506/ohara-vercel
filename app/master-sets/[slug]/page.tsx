export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMasterSetDetail } from "@/lib/master-sets/query";
import { getMasterSetViewerId } from "@/lib/master-sets/viewer";
import MasterSetCardsClient from "./MasterSetCardsClient";
import { REGIONS, type PriceField } from "../cameoConstants";
import { tx } from "@/lib/i18n/lang";
import { getRequestLang } from "@/lib/i18n/server";

type PageProps = {
  params: { slug: string };
  searchParams: Record<string, string | string[] | undefined>;
};

const read = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] ?? "" : value ?? "");

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const name = params.slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
  const lang = getRequestLang();
  return {
    title: tx(lang, `${name}: cameos y cartas · Ohara TCG`, `${name}: cameos and cards · Ohara TCG`),
    description: tx(
      lang,
      `Todas las cartas del One Piece Card Game donde aparece ${name}, con su precio.`,
      `Every One Piece Card Game card where ${name} appears, with its price.`
    ),
  };
}

export default async function MasterSetDetailPage({ params, searchParams }: PageProps) {
  const userId = await getMasterSetViewerId();
  const regionParam = read(searchParams.region);
  const region = REGIONS.some((item) => item.value === regionParam) ? regionParam : "US";
  const priceField: PriceField = read(searchParams.priceField) === "midPrice" ? "midPrice" : "marketPrice";

  const detail = await getMasterSetDetail(params.slug, {
    userId,
    variantMode: "all",
    region,
    relationType: "all",
  });
  if (!detail) notFound();

  return (
    <MasterSetCardsClient
      character={{ name: detail.character.name, description: detail.character.description ?? null }}
      cards={detail.cards}
      region={region}
      priceField={priceField}
      signedIn={userId !== null}
    />
  );
}
