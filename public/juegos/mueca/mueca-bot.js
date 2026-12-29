// Quien juega solo en la prueba de «La cara de Mr. 2»: va punto por punto, jala poquito a poco y nunca le queda perfecta.
import { LARGO, PUNTOS } from "./mueca-reglas.js";
/** `mano` = qué tan bien lo hace (0–1). Regresa fn(t, muestra, desde, hasta) → lo jalado a esa hora. */
export function crearBot(mano = 0.6, rnd = Math.random) {
  let clave = "", plan = [];
  return (now, t, at, until) => {
    const id = `${at}`; if (id !== clave) {
      clave = id; const van = PUNTOS.map((_, k) => k).filter((k) => Math.hypot(t[k * 2], t[k * 2 + 1]) > 1).sort(() => rnd() - 0.5), dura = until - at, paso = Math.min(3600, (dura * 0.86) / Math.max(1, van.length)); let h = at + 700 + rnd() * 1300;
      const error = () => (rnd() + rnd() - 1) * (150 - mano * 125); plan = van.map((k) => { const a = h, b = h + paso * (0.4 + rnd() * 0.35); h += paso * (0.8 + rnd() * 0.3); const x = t[k * 2] + error(), y = t[k * 2 + 1] + error(); return rnd() > 0.97 - (1 - mano) * 0.25 ? null : { k, a, b, x, y, pasado: 1 + rnd() * 0.3 }; }).filter(Boolean);
    }
    const d = Array(PUNTOS.length * 2).fill(0); for (const p of plan) { const q = Math.min(1, Math.max(0, (now - p.a) / (p.b - p.a))); if (!q) continue; const e = q < 0.7 ? (q / 0.7) * p.pasado : p.pasado + (1 - p.pasado) * ((q - 0.7) / 0.3), l = Math.hypot(p.x, p.y) * e, c = l > LARGO ? LARGO / l : 1; d[p.k * 2] = Math.round(p.x * e * c); d[p.k * 2 + 1] = Math.round(p.y * e * c); }
    return d;
  };
}
