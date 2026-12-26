"use client";

import { useEffect, useState } from "react";

/** Buscar a cualquiera de Clientes por nombre o @usuario (dar fichas y meter a alguien que no está en la fila). */
export type Person = { id: number; name: string; avatarUrl: string | null; identities: { key: string; label: string }[]; messages: number };

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/^@+/, "").trim();
export const personName = (p: Person) => p.identities.find((i) => i.key.startsWith("ps:"))?.label.replace(/^@+/, "") ?? p.name;

/** Se piden al abrir. */
export function usePeople(open: boolean) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    setFailed(false);
    fetch("/api/admin/customers?mode=search", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((json) => setPeople(json.customers))
      .catch(() => setFailed(true));
  }, [open]);
  return { people, failed };
}

export function findPeople(people: Person[] | null, query: string, skip: Set<number>) {
  const q = fold(query);
  if (q.length < 2 || !people) return [];
  return people
    .filter((p) => !skip.has(p.id) && [p.name, ...p.identities.map((i) => i.label)].some((text) => fold(text).includes(q)))
    .sort((a, b) => Number(fold(personName(b)).startsWith(q)) - Number(fold(personName(a)).startsWith(q)) || b.messages - a.messages)
    .slice(0, 8);
}
export const matches = (name: string, query: string) => fold(name).includes(fold(query));
