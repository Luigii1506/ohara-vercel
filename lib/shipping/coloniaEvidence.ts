import { editDistance, foldColonia } from "./colonia";

/**
 * Con qué certeza se sabe una colonia que faltaba (dueño 2026-12-28: «solo cambiaremos las certezas altas» y «dejar evidencia»).
 * Puro: lo usan el servidor (coloniaFinder.ts) y Studio → Generar guía.
 *
 * La certeza NO es lo que la IA dice de sí misma: cuando contesta «segura» falla 1 de cada 10. Medido el 2026-12-28 con 51
 * direcciones cuya colonia escribió el propio comprador (escondida): Maps y Google de acuerdo, los dos seguros y con fuentes =
 * 26 de 27; de acuerdo pero uno con dudas = 8 de 10; de memoria (sin buscar) = 6 de cada 10.
 */

export type ColoniaConfidence = "high" | "medium" | "low";
export type ColoniaStatus = "auto" | "review" | "unknown" | "accepted" | "undone";
export type EvidenceKind = "delivery" | "guide" | "home" | "maps" | "web";

export type ColoniaEvidence = {
  kind: EvidenceKind;
  /** Colonia oficial a la que apunta (null = no se supo). */
  colonia: string | null;
  certainty: "segura" | "probable" | "duda";
  text: string;
  links: { title: string; url: string }[];
  /** Otras del mismo C.P. que también podrían ser. */
  others?: string[];
};

export type ColoniaCheckView = {
  status: ColoniaStatus;
  confidence: ColoniaConfidence;
  colonia: string | null;
  alternatives: string[];
  reason: string;
  sources: ColoniaEvidence[];
  at: string;
};

export const EVIDENCE_LABEL: Record<EvidenceKind, string> = {
  delivery: "Envío por Skydropx",
  guide: "Guía de J&T",
  home: "Otro cliente en esa dirección",
  maps: "Google Maps",
  web: "Google",
};

const plain = (text: string | null | undefined) =>
  (text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Lo que se buscó: si cambia la calle o el C.P., lo encontrado ya no vale. */
export const coloniaInputKey = (address: { street: string; postalCode: string }) => `${address.postalCode}|${plain(address.street)}`;

/** Iguales, o con una letra distinta en palabras de 4+ («Yoel» / «Joel»). */
const nearWord = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && editDistance(a, b, 1) <= 1);

/** ¿Es la misma persona? Todas las palabras del nombre más corto están en el otro: mínimo dos idénticas y, si acaso, una con error de dedo. */
export function samePerson(a: string, b: string) {
  const words = (name: string) => Array.from(new Set(foldColonia(name).split(" ").filter((w) => w.length >= 3)));
  const [short, long] = [words(a), words(b)].sort((x, y) => x.length - y.length);
  const exact = short.filter((w) => long.includes(w)).length;
  return exact >= 2 && exact >= short.length - 1 && short.every((w) => long.some((other) => nearWord(w, other)));
}

const same = (a: string | null, b: string | null) => Boolean(a && b && foldColonia(a) === foldColonia(b));
const uniq = (names: (string | null | undefined)[]) =>
  names.filter((n): n is string => Boolean(n)).filter((n, i, all) => all.findIndex((x) => same(x, n)) === i);

/** Lo que ya sabemos sin preguntarle a nadie: a esa persona ya le mandamos ahí. */
export const isKnown = (e: ColoniaEvidence) => e.kind === "delivery" || e.kind === "guide";

export type ColoniaVerdict = { confidence: ColoniaConfidence; colonia: string | null; alternatives: string[]; reason: string };

/**
 * `written` = colonias oficiales que se parecen a lo que escribió: si apuntan a otra, no es certeza alta.
 */
export function decideColonia(evidence: ColoniaEvidence[], written: string[] = []): ColoniaVerdict {
  const known = uniq(evidence.filter(isKnown).map((e) => e.colonia));
  const maps = evidence.find((e) => e.kind === "maps");
  const web = evidence.find((e) => e.kind === "web");
  // Otro cliente con la misma calle y número: ayuda, pero «Calle 5 #10» puede existir en dos colonias del mismo C.P.
  const homes = uniq(evidence.filter((e) => e.kind === "home").map((e) => e.colonia));
  const all = uniq([...known, ...homes, maps?.colonia, web?.colonia, ...(maps?.others ?? []), ...(web?.others ?? [])]);
  const verdict = (confidence: ColoniaConfidence, colonia: string | null, reason: string): ColoniaVerdict => ({
    confidence,
    colonia,
    reason,
    alternatives: all.filter((n) => !same(n, colonia)).slice(0, 4),
  });

  if (known.length === 1) return verdict("high", known[0], "Ya le enviamos ahí.");
  if (known.length > 1) return verdict("medium", known[0], "Ya le enviamos a más de una colonia de ese C.P.");

  const agree = same(maps?.colonia ?? null, web?.colonia ?? null) && Boolean(maps?.links.length && web?.links.length);
  if (maps && web && agree) {
    const pick = maps.colonia!;
    if (written.length && !written.some((w) => same(w, pick))) return verdict("medium", pick, `Google dice ${pick}, pero lo que escribió se parece más a ${written[0]}.`);
    if (homes.length && !homes.some((h) => same(h, pick))) return verdict("medium", pick, `Google dice ${pick}, pero otro cliente en esa misma calle y número está en ${homes[0]}.`);
    if (maps.certainty === "segura" && web.certainty === "segura") return verdict("high", pick, "Google Maps y Google encontraron la calle en la misma colonia.");
    if (written.length === 1 && maps.certainty !== "duda" && web.certainty !== "duda") return verdict("high", pick, "Es la que escribió, y Google Maps y Google la confirman.");
    if (maps.certainty !== "duda" && web.certainty !== "duda") return verdict("medium", pick, "Google Maps y Google coinciden, pero la calle toca otra colonia o el número queda lejos.");
  }
  const best = [maps, web].filter((e): e is ColoniaEvidence => Boolean(e?.colonia && e.links.length && e.certainty !== "duda"));
  // No coinciden (o solo una encontró algo), pero una de las dos es justo la que escribió.
  const wrote = written.length === 1 ? best.find((e) => same(e.colonia, written[0])) : undefined;
  if (wrote) return verdict("medium", wrote.colonia, `Se parece a la que escribió y ${EVIDENCE_LABEL[wrote.kind]} la encontró.`);
  if (homes.length === 1 && best.every((e) => same(e.colonia, homes[0]))) return verdict("medium", homes[0], "Otro cliente tiene esa misma calle y número.");
  if (best.length === 2 && !same(best[0].colonia, best[1].colonia)) {
    return verdict("low", null, `No coinciden: Google Maps dice ${maps!.colonia} y Google dice ${web!.colonia}.`);
  }
  if (best.length) return verdict("low", null, `Solo ${EVIDENCE_LABEL[best[0].kind]} encontró algo (${best[0].colonia}).`);
  return verdict("low", null, "No se encontró esa calle en ese C.P.");
}
