// Quien juega contra ti en la prueba (y las partidas de mentiras de prueba-corte.mjs): ve la carne «a ojo», con un error que se va corrigiendo, y mueve su punta como
// una persona: arranca tarde, se pasa y se acomoda. `ojo` = qué tanto se equivoca (0 = perfecto).
import * as R from "./corte-reglas.js";
export function crearBot({ rnd = Math.random, ojo = 0.05, mano = 3.4 } = {}) {
  let ronda = -1, x = 0, v = 0, sale = 0, err = 0, sesgo = 0, otra = 0;
  /** `s` = lo que se ve · dónde va su pareja · `ms` desde que empezó el corte. Regresa su x. */
  return (s, puesto, pareja, ms, dt, pts) => {
    if (ronda !== s.round) { ronda = s.round; x = R.orilla(s.carne); v = 0; sale = 250 + rnd() * 700; sesgo = (rnd() - 0.5) * 2 * ojo; otra = 0; }
    if (ms < sale) return x; if (ms > otra) { otra = ms + 500 + rnd() * 700; err = (rnd() - 0.5) * 2.4 * ojo * Math.max(0.35, 1 - ms / 9000); }
    const cerca = puesto % 2 === 0, l = R.izquierda(pts, cerca ? x : pareja, cerca ? pareja : x), falta = 0.5 + sesgo + err - l, quiere = Math.max(-mano, Math.min(mano, falta * 13)); v += (quiere - v) * Math.min(1, dt * 7); x = Math.min(R.B, Math.max(-R.B, x + v * dt)); return x;
  };
}
