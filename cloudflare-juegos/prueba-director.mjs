// A quién enseña la cámara de OBS (public/juegos/motor/director.js), con un reloj de mentiras: node prueba-director.mjs
import assert from "node:assert/strict";
import { crearDirector } from "../public/juegos/motor/director.js";
const ok = (s) => console.log("✓", s);
/** Corre `seg` segundos; `hace(s)` = la lista de ese momento. Regresa a quién se vio en cada cuadro y cada corte. */
function corre(cuantas, seg, hace, dos = null, t0 = 1000) {
  let t = t0; dos ??= crearDirector({ hora: () => t }); const ve = [], cortes = []; let antes = null, va = t;
  for (; t < t0 + seg * 1000; t += 33) { const l = hace((t - t0) / 1000), en = [...dos.escoge(l, cuantas)]; for (const i of en) assert(i < 0 || l.some((q) => q.i === i), "enseñó a alguien que ya no está"); ve.push({ s: (t - t0) / 1000, en, l: l.find((q) => q.lider)?.i }); if (antes && String(antes) !== String(en)) { cortes.push({ s: (t - t0) / 1000, duro: (t - va) / 1000, a: en }); va = t; } antes = en; }
  return { ve, cortes, parte: (i) => ve.filter((q) => q.en.includes(i)).length / ve.length };
}
const gente = (vales, lider = 0, mas = {}) => vales.map((vale, i) => ({ i, lider: i === lider, vale, ...mas[i] }));
{ const r = corre(1, 120, () => gente([1, 0.5, 0.5, 0.5])); assert(r.ve[0].en[0] === 0); assert(r.ve.every((q) => q.en[1] === -1 && q.en[0] >= 0)); assert(r.parte(0) > 0.65 && r.parte(0) < 0.9); assert(new Set(r.ve.map((q) => q.en[0])).size === 4, "no les dio su turno a todos"); ok(`una cámara, sin acción: ${Math.round(r.parte(0) * 100)} % con quien va ganando y una vuelta con cada quien`); }
{ const r = corre(1, 60, (s) => gente([1, 0.5, s > 12 && s < 18 ? 6 : 0.5, 0.5])); const c = r.cortes[0]; assert(c.a[0] === 2 && c.s > 11.9 && c.s < 12.2); assert(r.cortes[1].a[0] === 0 && r.cortes[1].duro > 5 && r.cortes[1].duro < 9.5); ok(`pasa algo bueno: va a verlo luego luego y regresa a los ${r.cortes[1].duro.toFixed(1)} s`); }
{ const r = corre(1, 60, () => gente([1, 6, 0.5])); assert(r.parte(0) > 0.33 && r.parte(1) > 0.5); assert(r.cortes.every((c) => c.duro > 4.9 && c.duro < 9.5)); ok("aunque la pelea no se acabe, regresa con quien va ganando"); }
{ const r = corre(1, 60, () => gente([7, 4, 4])); assert(r.parte(0) > 0.75); ok("si lo mejor le pasa a quien va ganando, ahí se queda"); }
{ const r = corre(1, 40, (s) => gente([1, 8, 8], 0, { 0: { final: s > 20 } })); assert(r.ve.filter((q) => q.s > 22).every((q) => q.en[0] === 0)); ok("ya por llegar a la meta, no se despega del primero"); }
{ const r = corre(1, 30, (s) => gente([2, 5, 1], s > 6 ? 2 : 0)); assert(r.cortes[0].a[0] === 1 || r.cortes[0].s < 9); const q = corre(1, 20, (s) => gente([4, 4, 1], s > 3 ? 1 : 0)); assert(q.cortes[0].a[0] === 1 && q.cortes[0].s > 5.4 && q.cortes[0].s < 5.7); ok("lo rebasan y ya no lo alcanza: la cámara se va con el nuevo primer lugar"); }
{ const r = corre(1, 60, (s) => gente([5, 5, 0.5], Math.floor(s * 2) % 2)); assert(r.cortes.every((c) => c.duro > 1.4), "brinca"); assert(r.cortes.length < 14); ok(`dos peleando el primer lugar: ${r.cortes.length} cortes en un minuto, sin brincar`); }
{ const r = corre(1, 120, () => gente([0, 1, 2, 3].map(() => Math.random() * 9))); assert(r.cortes.every((c) => c.duro > 1.4)); assert(r.cortes.length < 30); for (let k = 1; k < r.cortes.length; k++) assert(r.cortes[k].a[0] === 0 || r.cortes[k - 1].a[0] === 0, "brincó de una visita a otra"); assert(r.parte(0) > 0.35); ok(`puro alboroto (${Math.round(r.parte(0) * 100)} % con quien va ganando): ${r.cortes.length} cortes en dos minutos`); }
{ const r = corre(1, 30, (s) => gente([1, 0.5, 6]).filter((q) => s < 14 || q.i !== 2)); assert(r.ve.every((q) => q.en[0] >= 0)); ok("si quien se ve queda fuera, regresa con quien va ganando"); }
{ const r = corre(1, 20, () => gente([2])); assert(r.parte(0) === 1 && !r.cortes.length); ok("queda una sola persona: no se mueve"); }
{ const r = corre(2, 120, (s) => gente([0, 1, 2, 3, 4].map((i) => (Math.floor(s / 7) % 5 === i ? 6 : 1)), s > 60 ? 3 : 0)); const mal = r.ve.filter((q) => q.s > 1 && !q.en.includes(q.l)).length * 0.033; assert(mal < 2); assert(r.ve.every((q) => q.en[0] !== q.en[1] && q.en.every((i) => i >= 0))); assert(new Set(r.ve.flatMap((q) => q.en)).size === 5); ok(`dos cámaras: siempre quien va ganando (${mal.toFixed(1)} s sin verlo en dos minutos) y la otra va con la acción`); }
{ let t = 1000; const dos = crearDirector({ hora: () => t }), l = gente([1, 5, 1]); dos.escoge(l, 2); t += 33; assert(dos.escoge(l, 2).every((i) => i >= 0)); t += 33; assert.equal(dos.escoge(l, 1)[1], -1); t += 33; assert(dos.escoge(l, 2).every((i) => i >= 0)); ok("se cambia de dos a una y de regreso a media partida"); }
console.log("✓ todo bien");
