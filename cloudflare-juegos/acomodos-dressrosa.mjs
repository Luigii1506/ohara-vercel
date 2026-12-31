// «Escondidos en Dressrosa»: escoge los acomodos de objetos (public/juegos/dressrosa/acomodos.js). Se corre SOLO si cambian el mapa, las zonas o los objetos:
//   node cloudflare-juegos/acomodos-dressrosa.mjs
// Cada acomodo sale de una semilla; si algo tapó un paso, aquí se busca qué objetos quitar para que se llegue a todos lados. Así ni la sala ni los teléfonos lo tienen que revisar.
import { writeFileSync } from "node:fs";
const DE = "../public/juegos/dressrosa/", M = await import(`${DE}mapa.js`), { TIPOS } = await import(`${DE}tipos.js`), CUANTOS = 24;
function arregla(semilla, tope) {
  const objs = M.acomoda(semilla, TIPOS, tope), quita = new Set(), vacio = M.caminos(undefined, tope);
  for (let vuelta = 0; vuelta < 30; vuelta++) {
    const hay = objs.filter((o) => !quita.has(o.id)), grid = M.rejilla(hay), red = M.caminos(grid, tope), llega = new Set(red.nodos.map((n) => `${n.a},${n.b},${Math.round(n.y / 0.9)}`)), clave = (n) => `${n.a},${n.b},${Math.round(n.y / 0.9)}`;
    // Qué objeto tapa cada punto del pueblo vacío
    const tapa = vacio.nodos.map((n) => grid(n.x, n.z).filter((o) => o.y + o.h > n.y + M.PASO && o.y < n.y + M.ALTO && Math.hypot(n.x - o.x, n.z - o.z) < o.r + 0.42)), libre = vacio.nodos.map((n, i) => !tapa[i].length);
    const costo = new Int32Array(vacio.nodos.length).fill(9999), viene = new Int32Array(vacio.nodos.length).fill(-1); let capa = [0]; costo[0] = 0; // por capas: primero todo lo que se alcanza sin quitar nada, luego quitando uno…
    for (let c = 0; capa.length && c < 40; c++) { const sigue = []; for (let k = 0; k < capa.length; k++) { const i = capa[k]; if (costo[i] !== c) continue; for (const [j] of vacio.nodos[i].v) { const q = c + (libre[j] ? 0 : 1); if (q < costo[j]) { costo[j] = q; viene[j] = i; (q === c ? capa : sigue).push(j); } } } capa = sigue; }
    // Los rincones a donde ya no se llega (grupos de más de 5 puntos libres)
    const visto = new Set(); let peor = null; vacio.nodos.forEach((n, i) => { if (visto.has(i) || !libre[i] || llega.has(clave(n))) return; const g = [i]; visto.add(i); for (const a of g) for (const [b] of vacio.nodos[a].v) if (!visto.has(b) && libre[b] && !llega.has(clave(vacio.nodos[b]))) { visto.add(b); g.push(b); } if (g.length > 5 && (!peor || g.length > peor.length)) peor = g; });
    if (!peor) return { semilla, quita: [...quita].sort((a, b) => a - b), n: objs.length - quita.size };
    let i = peor.reduce((m, q) => (costo[q] < costo[m] ? q : m)), quito = 0; for (; i > 0; i = viene[i]) for (const o of tapa[i]) if (!quita.has(o.id)) { quita.add(o.id); quito++; } if (!quito) { const n = vacio.nodos[peor[0]]; const c = hay.filter((o) => Math.abs(o.y - n.y) < 1).sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z))[0]; quita.add(c.id); }
  } return null;
}
const sale = {}; for (const [nombre, tope] of [["CENTRO", M.CHICO], ["TODO", M.GRANDE]]) { const l = []; for (let s = 1; l.length < CUANTOS && s < 400; s++) { const r = arregla(s, tope); if (r && r.quita.length < 26) l.push(r); } sale[nombre] = l; console.log(nombre, l.length, "acomodos ·", Math.round(l.reduce((n, q) => n + q.n, 0) / l.length), "objetos · quita", Math.round(l.reduce((n, q) => n + q.quita.length, 0) / l.length)); }
writeFileSync(new URL(`${DE}acomodos.js`, import.meta.url), `// Hecho por cloudflare-juegos/acomodos-dressrosa.mjs: no se edita a mano. [semilla, ids de los objetos que taparían un paso]\n${Object.entries(sale).map(([k, l]) => `export const ${k} = ${JSON.stringify(l.map((q) => [q.semilla, q.quita]))};`).join("\n")}\n`);
