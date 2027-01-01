// Los golpes en los juegos donde se camina (La carta enterrada, Davy Back, Bombazo). Un golpe se sabe un poco tarde por el internet y a veces se corrige:
// aquí el vuelo sale de donde SE VE al personaje y siempre completo, y una corrección se camina rápido. Nadie brinca de lugar (dueño 2026-12-28). Solo dibujo: no cambia reglas.
const mix = (a, b, k) => a + (b - a) * k;
/** Lo menos que dura un vuelo en pantalla aunque el golpe se sepa tarde (ms) y qué tan rápido se corrige un lugar (veces su velocidad). */
const MINIMO = 340, CORRIGE = 2.1;

/** `g` = el muñeco (guarda `g.vuelo`; `g.lejos` = no estaba a la vista) · `k` = el golpe de las reglas { x0, z0, x1, z1, a } · `dura` = lo que dura el vuelo en las reglas.
 *  Mueve `g.root` en x/z y regresa { e: 0–1 (más de 1 = ya cayó), x, z: dónde cae }. Al dejar de volar: `g.vuelo = null`. */
export function volar(g, k, t, dt, dura) {
  const pos = g.root.position; let w = g.vuelo;
  if (!w || g.lejos || Math.abs(w.a - k.a) > 700) {
    const va = t - k.a, u = Math.min(1, Math.max(0, va / dura)); if (g.lejos) { pos.x = mix(k.x0, k.x1, u); pos.z = mix(k.z0, k.z1, u); }
    w = g.vuelo = { a: k.a, de: pos.x, dez: pos.z, x: k.x1, z: k.z1, t, dura: g.lejos ? Math.max(1, dura - va) : Math.min(dura, Math.max(MINIMO, dura - va)) }; g.lejos = false;
  }
  const q = 1 - Math.exp(-dt * 6), e = (t - w.t) / w.dura, u = Math.min(1, Math.max(0, e)); w.x += (k.x1 - w.x) * q; w.z += (k.z1 - w.z) * q; pos.x = mix(w.de, w.x, u); pos.z = mix(w.dez, w.z, u);
  return { e, x: w.x, z: w.z };
}

/** Lo lleva hacia donde está de verdad (`at`), sin brincos. `rapidez` = qué tan pegado lo sigue · `vel` = lo más rápido que camina. */
export function acercar(pos, at, dt, rapidez, vel) {
  const falta = Math.hypot(at.x - pos.x, at.z - pos.z), k = Math.min(1 - Math.exp(-dt * rapidez), Math.max((vel * CORRIGE * dt) / (falta || 1), 1 - Math.exp(-dt * 8)));
  pos.x += (at.x - pos.x) * k; pos.z += (at.z - pos.z) * k;
}

/** Igual, pero sin quedarse atrás: `acercar` siempre va un poco tarde (~30 cm corriendo, ~75 en una barrida) y en un juego de puntería se le tira a donde se VE. Aquí se ve justo donde está y solo las
 *  correcciones del internet se reparten en un momento. `fue` = lo que regresó el cuadro anterior (null = venía de otro lado). Regresa lo que hay que guardar para el siguiente. */
export function pegado(pos, at, fue, dt, vel) {
  const salto = fue && Math.hypot(at.x - fue.x, at.z - fue.z) > vel * CORRIGE * dt + 0.02, de = fue && !salto ? fue : at, k = Math.exp(-dt * 18), x = (pos.x - de.x) * k, z = (pos.z - de.z) * k;
  pos.x = at.x + x; pos.z = at.z + z; return { x: at.x, z: at.z };
}
