/**
 * Quién va en cada mesa de la sala (dueño 2026-12-27). Puro: el servidor lo usa para la mesa que espera y para enseñar las que siguen.
 *
 *   · Las mesas se llenan en orden con la fila. Nadie está amarrado a una mesa: si alguien se adelanta, todos se recorren un lugar.
 *   · `fixed` = lo puso el dueño a mano: ahí se queda y nadie más lo mueve.   · `out` = lo quitó de ESA mesa: pasa a la siguiente.
 *   · `solo` = solo entra quien el dueño ponga: la fila no la llena.
 *   · Quien sigue en su mesa conserva su lugar (y su color).
 *   · En la fila alguien puede venir varias veces (una por ficha): nunca le tocan dos lugares en la misma mesa.
 *   · Una ficha = un lugar (dueño 2026-12-28), también para quien él puso a mano: sin ficha que gastar, no aparece.
 */
export type Mesa = {
  size: number;
  /** Quién está ahorita en cada lugar. */
  now?: (number | null)[];
  fixed: number[];
  out: number[];
  solo?: boolean;
};

/** `line` = las fichas de quien está adentro, en orden. `owned` = todas, también las de quien no ha llegado o se salió. */
export function repartir(mesas: Mesa[], line: number[], owned: number[] = line): (number | null)[][] {
  const [left, spare] = [[...line], [...owned]];
  /** Gasta una ficha suya. false = ya no tiene. */
  const use = (id: number) => {
    const [i, j] = [left.indexOf(id), spare.indexOf(id)];
    if (i >= 0) left.splice(i, 1);
    if (j >= 0) spare.splice(j, 1);
    return j >= 0;
  };
  const fixedOf = mesas.map((m) => Array.from(new Set(m.fixed)).filter(use).slice(0, m.size));
  return mesas.map((mesa, n) => {
    const chosen = [...fixedOf[n]];
    for (let i = 0; !mesa.solo && i < left.length && chosen.length < mesa.size; ) {
      const id = left[i];
      if (chosen.includes(id) || mesa.out.includes(id)) i += 1;
      else {
        chosen.push(id);
        use(id);
      }
    }
    // Se salió, pero su lugar lo espera mientras nadie más lo necesite.
    for (const id of mesa.now ?? []) if (!mesa.solo && id !== null && chosen.length < mesa.size && !chosen.includes(id) && !mesa.out.includes(id) && use(id)) chosen.push(id);
    const places: (number | null)[] = Array.from({ length: mesa.size }, (_, i) => {
      const id = mesa.now?.[i] ?? null;
      return id !== null && chosen.includes(id) ? id : null;
    });
    const entering = chosen.filter((id) => !places.includes(id));
    return places.map((id) => id ?? entering.shift() ?? null);
  });
}
