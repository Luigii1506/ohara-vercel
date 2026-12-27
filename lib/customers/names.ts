/** Nombre para comparar: sin mayúsculas, acentos, espacios ni signos («@Che_ques» = «cheques»). Con otras letras (龙) se queda tal cual. */
export function foldName(text: string): string {
  const low = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  return low.replace(/[^a-z0-9]/g, "") || low.replace(/^@+/, "");
}

/** Qué tan bien le queda el nombre a lo escrito: 0 igual · 1 empieza así · 2 lo trae en medio · null no. */
export function nameRank(name: string, foldedQuery: string): 0 | 1 | 2 | null {
  const folded = foldName(name);
  if (folded === foldedQuery) return 0;
  if (folded.startsWith(foldedQuery)) return 1;
  return folded.includes(foldedQuery) ? 2 : null;
}
