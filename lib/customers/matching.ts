/**
 * ¿Quién es quién? Reglas PURAS (navegador y servidor) para encontrar a una persona por cualquier dato y para saber qué fichas
 * pueden ser la misma (dueño 2026-12-27: «a veces hacen cuentas múltiples»): correo, teléfono, dirección, nombre de quien
 * recibe y @. Solo SUGIERE: unir siempre es a mano (en la misma casa puede vivir un familiar).
 */

export type FactAddress = { street: string; interior: string | null; postalCode: string; city: string };
export type CustomerFacts = {
  /** Otros @ que ha tenido (o el que escribió como contacto en una carpeta). */
  aliases: string[];
  /** Nombres de persona: a nombre de quién recibe y el de su cuenta web. */
  people: string[];
  phones: string[];
  emails: string[];
  addresses: FactAddress[];
};
export const NO_FACTS: CustomerFacts = { aliases: [], people: [], phones: [], emails: [], addresses: [] };

/** Lo que se compara de una ficha (CustomerListItem cumple). */
export type Matchable = {
  id: number;
  name: string;
  identities: { key: string; label: string; kind: "ps" | "u" | "g" | "tt" }[];
  facts: CustomerFacts;
};

export type ClueKind = "email" | "phone" | "address" | "person" | "account";
export type Clue = { kind: ClueKind; label: string; detail: string; weight: number };
export type MatchLevel = "sure" | "likely" | "maybe";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
/** Como suena: Carvajal = Carbajal, Gonzales = González, Hernández = Ernandez. */
const sound = (word: string) =>
  word
    .replace(/(^|[^c])h/g, "$1")
    .replace(/v/g, "b")
    .replace(/z/g, "s")
    .replace(/ll/g, "y")
    .replace(/([a-z])\1+/g, "$1");
export const squash = (text: string) => plain(text).replace(/[^a-z0-9]/g, "");

const SMALL = new Set(["del", "las", "los", "san"]);
const wordsOf = (name: string) => Array.from(new Set(plain(name).split(/[^a-z]+/).filter((w) => w.length >= 3 && !SMALL.has(w)).map(sound)));

const STREET_NOISE = new Set(
  "calle call avenida ave av blvd boulevard bulevar paseo privada priv cerrada andador carretera camino calzada prolongacion circuito cluster fraccionamiento fracc colonia col manzana lote num numero numbero int interior ext exterior depto departamento casa edificio torre local entre esquina norte sur este oeste oriente poniente de del la las los el y".split(" ").map(sound)
);
export const streetWords = (street: string) => plain(street).split(/[^a-z0-9]+/).filter((w) => /[a-z]/.test(w) && w.length >= 3).map(sound).filter((w) => !STREET_NOISE.has(w));
/** Número exterior: el primero después del nombre de la calle («Av. 5 de Mayo 210» = 210). */
const houseNumber = (street: string) => {
  const found = plain(street).match(/\d+/g);
  return found ? found[found.length - 1] : null;
};
const aptOf = (address: FactAddress, house: string | null) => {
  const apt = squash(address.interior ?? "").match(/\d+/)?.[0] ?? null;
  return apt && apt !== house ? apt : null;
};

function sameAddress(a: FactAddress, b: FactAddress): boolean {
  if (!/^\d{5}$/.test(a.postalCode) || a.postalCode !== b.postalCode) return false;
  const exact = squash(a.street) === squash(b.street) && squash(a.street).length >= 5;
  const [ha, hb] = [houseNumber(a.street), houseNumber(b.street)];
  if (!exact) {
    if (!ha || ha !== hb) return false;
    const words = new Set(streetWords(b.street));
    if (!streetWords(a.street).some((w) => words.has(w))) return false;
  }
  // Mismo edificio, distinto departamento = vecinos.
  const [ia, ib] = [aptOf(a, ha), aptOf(b, hb)];
  return !(ia && ib && ia !== ib);
}

/** ¿Difieren en una sola letra (cambiada, de más o de menos)? */
export function oneOff(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j += 1;
  return Math.max(a.length, b.length) - i - j <= 1;
}

export const addressLine = (a: FactAddress) => [a.street, a.interior, a.postalCode, a.city].filter(Boolean).join(", ");
export const phoneLine = (digits: string) => (digits.length === 10 ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}` : digits);

/** Lo de cada ficha ya listo para comparar (se calcula una vez). */
type Ready = {
  phones: Set<string>;
  emails: Set<string>;
  cps: Set<string>;
  people: { text: string; words: string[] }[];
  /** `heard` = como suena, sin números. */
  handles: { text: string; flat: string; heard: string }[];
};
const cache = new WeakMap<Matchable, Ready>();
function ready(c: Matchable): Ready {
  const kept = cache.get(c);
  if (kept) return kept;
  const handles = [c.name, ...c.identities.filter((i) => i.kind !== "g").map((i) => i.label), ...c.facts.aliases];
  const made: Ready = {
    phones: new Set(c.facts.phones.filter((p) => p.length === 10 && !/^(\d)\1+$/.test(p) && p !== "1234567890")),
    emails: new Set(c.facts.emails.map((e) => e.trim().toLowerCase()).filter(Boolean)),
    cps: new Set(c.facts.addresses.map((a) => a.postalCode).filter(Boolean)),
    people: c.facts.people.map((text) => ({ text, words: wordsOf(text) })).filter((p) => p.words.length >= 2),
    handles: Array.from(new Map(handles.map((text) => [squash(text), text] as const)))
      .filter(([flat]) => flat.length >= 3)
      .map(([flat, text]) => ({ text, flat, heard: sound(flat.replace(/\d+/g, "")) })),
  };
  cache.set(c, made);
  return made;
}

/** @JuanCarbajal lleva el nombre de «Jose Juan Carbajal». */
const handleIsPerson = (heard: string, words: string[]) => {
  const inside = words.filter((w) => w.length >= 4 && heard.includes(w));
  return inside.length >= 2 && inside.join("").length >= heard.length * 0.8;
};

const nameInHandle = (a: Ready, b: Ready): string | null => {
  for (const h of a.handles) for (const p of b.people) if (handleIsPerson(h.heard, p.words)) return `${h.text} · ${p.text}`;
  return null;
};

/** Qué tienen en común dos fichas, lo más fuerte primero. [] = nada que valga la pena. */
export function cluesBetween(a: Matchable, b: Matchable): Clue[] {
  const [x, y] = [ready(a), ready(b)];
  const clues: Clue[] = [];
  const email = Array.from(x.emails).find((e) => y.emails.has(e));
  if (email) clues.push({ kind: "email", label: "Mismo correo", detail: email, weight: 3 });
  const phone = Array.from(x.phones).find((p) => y.phones.has(p));
  if (phone) clues.push({ kind: "phone", label: "Mismo teléfono", detail: phoneLine(phone), weight: 3 });

  const sharedCp = Array.from(x.cps).some((cp) => y.cps.has(cp));
  if (sharedCp) {
    const address = a.facts.addresses.find((one) => b.facts.addresses.some((two) => sameAddress(one, two)));
    if (address) clues.push({ kind: "address", label: "Misma dirección", detail: addressLine(address), weight: 2 });
  }

  // Dos «Kevin Ramírez» en ciudades distintas casi nunca son el mismo: con dirección distinta conocida pesa menos.
  const farAway = x.cps.size > 0 && y.cps.size > 0 && !sharedCp;
  let person: Clue | null = null;
  for (const one of x.people) {
    for (const two of y.people) {
      const both = one.words.filter((w) => two.words.includes(w)).length;
      const same = both === one.words.length && both === two.words.length;
      const part = !same && both >= 2 && both === Math.min(one.words.length, two.words.length);
      if (!same && !(part && (sharedCp || both >= 3))) continue;
      const weight = farAway && both < 3 ? 1 : 2;
      if (!person || weight > person.weight) {
        person = { kind: "person", label: same ? "Mismo nombre" : "Nombre parecido", detail: same ? one.text : `${one.text} · ${two.text}`, weight };
      }
    }
  }

  const twin = x.handles.find((h) => y.handles.some((k) => k.flat === h.flat));
  let account: Clue | null = twin ? { kind: "account", label: "Mismo usuario", detail: twin.text, weight: 2 } : null;
  if (!account && !person) {
    const named = nameInHandle(x, y) ?? nameInHandle(y, x);
    if (named) person = { kind: "person", label: "El usuario lleva ese nombre", detail: named, weight: farAway ? 1 : 2 };
  }
  if (!account) {
    for (const h of x.handles) {
      const near = h.flat.length >= 7 ? y.handles.find((k) => k.flat.length >= 7 && oneOff(h.flat, k.flat)) : null;
      if (near) {
        account = { kind: "account", label: "Usuario casi igual", detail: `${h.text} · ${near.text}`, weight: 1 };
        break;
      }
    }
  }
  if (person) clues.push(person);
  if (account) clues.push(account);
  return weightOf(clues) >= 2 ? clues.sort((p, q) => q.weight - p.weight) : [];
}

export const weightOf = (clues: Clue[]) => clues.reduce((sum, c) => sum + c.weight, 0);
export const levelOf = (weight: number): MatchLevel => (weight >= 4 ? "sure" : weight >= 3 ? "likely" : "maybe");
export const LEVEL_LABEL: Record<MatchLevel, string> = { sure: "Casi seguro", likely: "Probable", maybe: "Por revisar" };

// ─── «No son la misma» ──────────────────────────────────────────────────────
/** Se recuerda por CUENTA (no por ficha): sigue valiendo aunque una de las dos se una con otra. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const areNotSame = (a: Matchable, b: Matchable, notSame: Set<string>) =>
  notSame.size > 0 && a.identities.some((i) => b.identities.some((j) => notSame.has(pairKey(i.key, j.key))));
/** Las parejas de cuentas que hay que guardar para no volver a sugerir este grupo. */
export function notSamePairs(group: Matchable[]): [string, string][] {
  const pairs: [string, string][] = [];
  group.forEach((a, i) => {
    for (const b of group.slice(i + 1)) if (a.identities[0] && b.identities[0]) pairs.push([a.identities[0].key, b.identities[0].key]);
  });
  return pairs;
}

export type MatchLink<T extends Matchable> = { a: T; b: T; clues: Clue[] };
export type MatchGroup<T extends Matchable> = { key: string; items: T[]; clues: Clue[]; weight: number; level: MatchLevel };

/**
 * Todas las parejas con algo en común (lo pesado: se calcula una vez por carga). `extra` = cuentas web que todavía no tienen ficha:
 * solo salen si coinciden con alguien (entre ellas no se comparan).
 */
export function matchLinks<T extends Matchable>(items: T[], extra: T[] = []): MatchLink<T>[] {
  const all = [...items, ...extra];
  const links: MatchLink<T>[] = [];
  items.forEach((a, i) => {
    for (let j = i + 1; j < all.length; j += 1) {
      const clues = cluesBetween(a, all[j]);
      if (clues.length) links.push({ a, b: all[j], clues });
    }
  });
  return links;
}

/** Las parejas juntas en grupos de «puede ser la misma persona», lo más seguro primero. */
export function matchGroups<T extends Matchable>(links: MatchLink<T>[], notSame: Set<string>): MatchGroup<T>[] {
  const live = links.filter(({ a, b }) => !areNotSame(a, b, notSame));
  const parent = new Map<number, number>();
  const find = (id: number): number => {
    const up = parent.get(id) ?? id;
    if (up === id) return id;
    const root = find(up);
    parent.set(id, root);
    return root;
  };
  for (const { a, b } of live) parent.set(find(a.id), find(b.id));
  const groups = new Map<number, { items: Map<number, T>; clues: Map<ClueKind, Clue>; weight: number }>();
  for (const { a, b, clues } of live) {
    const root = find(a.id);
    const group = groups.get(root) ?? { items: new Map<number, T>(), clues: new Map<ClueKind, Clue>(), weight: 0 };
    group.items.set(a.id, a).set(b.id, b);
    for (const clue of clues) if ((group.clues.get(clue.kind)?.weight ?? 0) < clue.weight) group.clues.set(clue.kind, clue);
    group.weight = Math.max(group.weight, weightOf(clues));
    groups.set(root, group);
  }
  return Array.from(groups.values())
    .map((g) => ({
      key: Array.from(g.items.keys()).sort((p, q) => p - q).join("_"),
      items: Array.from(g.items.values()),
      clues: Array.from(g.clues.values()).sort((p, q) => q.weight - p.weight),
      weight: g.weight,
      level: levelOf(g.weight),
    }))
    .sort((p, q) => q.weight - p.weight);
}

// ─── Buscar por cualquier dato ──────────────────────────────────────────────
/**
 * ¿Es a quien buscan? `why` = por qué salió cuando no es por su nombre de hoy («Recibe como Jose Juan Carbajal»). `loose` acepta una
 * letra de diferencia: solo se usa si nadie coincide bien.
 */
export function findIn(c: Matchable, query: string, loose = false): { why: string | null } | null {
  const text = plain(query.trim().replace(/^@+/, ""));
  if (!text) return { why: null };
  const parts = text.split(/\s+/).map((w) => sound(w.replace(/[^a-z0-9]/g, ""))).filter(Boolean);
  const hits = (field: string) => {
    if (plain(field).includes(text)) return true;
    if (!parts.length) return false;
    const flat = sound(squash(field));
    const words = plain(field).split(/[^a-z0-9]+/).map(sound);
    // Un número se busca dentro de UNA palabra: pegado con el de junto daría cualquier cosa.
    if (parts.every((w) => (/^\d+$/.test(w) ? words.some((other) => other.includes(w)) : flat.includes(w)))) return true;
    if (!loose) return false;
    return parts.every((w) => flat.includes(w) || (w.length >= 5 && (words.some((other) => oneOff(w, other)) || oneOff(w, flat))));
  };
  if ([c.name, ...c.identities.map((i) => i.label)].some(hits)) return { why: null };
  const { aliases, people, phones, emails, addresses } = c.facts;
  const alias = aliases.find(hits);
  if (alias) return { why: `También @${alias.replace(/^@+/, "")}` };
  const person = people.find(hits);
  if (person) return { why: `Recibe como ${person}` };
  const digits = text.replace(/[\s()+.-]/g, "");
  if (/^\d{4,}$/.test(digits)) {
    const phone = phones.find((p) => p.includes(digits.length > 10 ? digits.slice(-10) : digits));
    if (phone) return { why: `Teléfono ${phoneLine(phone)}` };
  }
  const email = text.length >= 3 ? emails.find((e) => e.toLowerCase().includes(text)) : undefined;
  if (email) return { why: email };
  const address = text.length >= 3 ? addresses.find((a) => hits(addressLine(a))) : undefined;
  return address ? { why: addressLine(address) } : null;
}
