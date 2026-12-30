// «La fuga de Impel Down»: ¿se puede salir? Busca una ruta con la MISMA cuenta con la que se juega (impel-reglas.js). La usa el teléfono de quien va a poner una pieza (en un Worker, para que la pantalla
// no se trabe) y la prueba. La sala NO busca: solo camina la ruta que le mandan (`sirve`), que es instantáneo.
import * as R from "./impel-reglas.js";
const { ANCHO, H, PASO, TRAMO, META } = R, OPCIONES = [1, 0, 2, 5, 4, 6];
/**
 * Va por partes para poder detenerse: `sigue(ms, cuantos)` regresa null (todavía busca) o { ruta } (null = no hay salida, o no la encontró a tiempo). `desde` = { e, n } si ya va corriendo; `suelto` = no
 * escoge siempre lo mismo (cada computadora se va por su lado). Si no la encontró, `alto` = cómo llegar parado a lo más alto que sí alcanzó. `cuantos` es para la sala: en Cloudflare el reloj no avanza mientras se calcula.
 */
export function buscador(m, tope = 45_000, desde = null, suelto = 0) {
  const vistos = new Set(), cubos = Array.from({ length: 220 }, () => []), hay = m.malas.some((p) => p.k !== "agujas" && p.k !== "agujas2"); let top = 0, n = 0, alto = null; const t0 = (desde?.n ?? 0) * PASO;
  const vale = (e, t) => Math.min(219, Math.max(0, Math.floor((e.y / H) * 150 + (e.su ? 6 : 0) + (e.pa ? 4 : 0) - (e.y > H - 3.2 ? Math.abs(e.x + ANCHO / 2 - (META.x + META.w / 2)) * 4 : 0) - (t - t0) * 1.5 + 44 + (suelto ? (Math.random() - 0.5) * suelto : 0))));
  const mete = (c) => { const q = vale(c.e, c.n * PASO); cubos[q].push(c); if (q > top) top = q; }; mete({ e: { ...(desde?.e ?? R.nace()) }, n: desde?.n ?? 0, b: 0, antes: null });
  const lee = (c) => { let r = ""; for (; c.antes; c = c.antes) r = c.b + r; return r; };
  return {
    sigue(ms, cuantos = Infinity) {
      const fin = performance.now() + ms; for (let vez = 0; ; vez++) {
        if (vez >= cuantos || (vez % 24 === 0 && performance.now() > fin)) return null; while (top >= 0 && !cubos[top].length) top--; if (top < 0 || n > tope) return { ruta: null, alto: alto && lee(alto), n }; const s = cubos[top].pop(); n++;
        for (const b of OPCIONES) {
          const e = { ...s.e }; let q = s.n, vive = true, fin = false; R.pideBrinco(e, s.b, b); for (let i = 0; i < TRAMO; i++) { R.paso(m, e, b); q++; const t = q * PASO; if (R.veneno(m, t) > e.y || t > m.LIM || R.mata(m, e.x, e.y, t)) { vive = false; break; } if (R.llego(e)) { fin = true; break; } }
          if (!vive) continue; const c = { e, n: q, b, antes: s }; if (fin) return { ruta: lee(c), n };
          const k = `${Math.round(e.x * 2)},${Math.round(e.y * 2)},${Math.sign(Math.round(e.vx / 3))},${e.su ? 9 : Math.round(e.vy / 5)},${e.su}${e.pa}${b & 4}${e.hi},${hay ? Math.floor(R.ritmo(m, q * PASO) * 6) : 0}`; if (vistos.has(k)) continue; vistos.add(k); mete(c); if (e.su && e.y > (alto?.e.y ?? (desde?.e.y ?? 0) + 0.9)) alto = c;
        }
      }
    },
  };
}
export const busca = (m, tope) => { const b = buscador(m, tope); let r; while (!(r = b.sigue(1000))); return r; };
/** La misma ruta con menos cambios de botón (la que siguen las computadoras y la muestra se ve de persona). */
export function alisa(m, ruta) {
  let r = [...ruta]; for (let vez = 0; vez < 3; vez++) { let hubo = false; for (let i = 1; i < r.length; i++) { if (r[i] === r[i - 1]) continue; for (const q of [r[i - 1], r[i + 1], String(+r[i] & 3), String((+r[i] & 4) | (+r[i - 1] & 3))]) { if (q === undefined || q === r[i]) continue; const o = [...r]; o[i] = q; const cambios = (l) => l.reduce((k, x, j) => k + (j && x !== l[j - 1] ? 1 : 0), 0); if (cambios(o) < cambios(r) && R.sirve(m, o.join(""))) { r = o; hubo = true; break; } } } if (!hubo) break; }
  return r.join("");
}

// Dentro del Worker: llega { id, s: { mapa, level, piezas, ronda }, p } y contesta { id, ruta }.
if (typeof WorkerGlobalScope !== "undefined" && globalThis instanceof WorkerGlobalScope) {
  let ultimo = 0, va = null; const sigue = () => { if (!va) return; const r = va.b.sigue(30); if (!r) return setTimeout(sigue, 0); const { id, m } = va; va = null; postMessage({ id, ruta: r.ruta && alisa(m, r.ruta) }); };
  addEventListener("message", ({ data }) => { ultimo = data.id; void ultimo; const m = R.con(data.s, data.p), libre = !va; va = { id: data.id, m, b: buscador(m) }; if (libre) sigue(); });
}
