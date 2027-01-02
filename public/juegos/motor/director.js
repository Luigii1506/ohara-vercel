// La cámara de quien NO juega: OBS y quien solo mira (dueño 2027-01-01: «hay muchos juegos que no se entiende qué está pasando por la forma en que los observamos… una forma
// más inteligente que ayude a los espectadores a entender toda la partida»). Solo es dibujo: no cambia nada de lo que se ve cuando juegas.
//   Juegos donde todo el lugar cabe:  return aTodos(todo, puntos)            → el lugar completo, o un poco más cerca si todos andan juntos. Nadie queda fuera del cuadro.
//   Juegos de mundo grande:           const dos = crearDirector({ T })       → dos cámaras a la vez, como en la tele: SIEMPRE se ve a quien va ganando, y en la otra, la mejor pelea del momento.
//     dos.escoge([{ i, lider, vale, final }], cuantas) = a quién enseña cada mitad ([a, b]; −1 = a nadie). `vale` = qué tan interesante está lo que hace (0 a 10; de 3 para arriba ya es acción).
//       cuantas = 1 (`lente.cuantas()` de motor/sigue.js, lo que escogió el dueño): una sola cámara que va y viene entre quien va ganando y la acción.
//     dos.parte({ x, y, w, h })         = las dos ventanas dentro de ese hueco: una arriba de la otra, o lado a lado si el hueco es ancho (`una` = no se parte).
//     dos.rotula([{ color, lugar, nombre, dice }, …] | null) = el letrero de cada mitad: quién es, en qué lugar va y qué está haciendo (`sube` = más arriba, si algo le cae encima).
//     dos.altos = lo alto de cada letrero (para poner algo encima)
//     dos.pinta(stage, dt, [{ box, pon }, …]) = dibuja las dos; `pon()` deja la cámara (y lo que se esconde) lista para esa mitad.
const lim = (x, a, b) => Math.min(b, Math.max(a, x));

/** `todo` = la toma del lugar completo ({ x, y, z, w, h, tilt, dist }). `puntos` = quienes siguen en juego. `min` = lo más que se acerca (0.7 = 70 % del lugar); `orilla` y `alto` = el aire alrededor (un nombre, una bandera). */
export function aTodos(todo, puntos, { min = 0.72, orilla = 2.1, alto = 3 } = {}) {
  if (!puntos.length) return todo; const s = Math.sin(todo.tilt); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of puntos) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  const k = lim(Math.max((b - a + orilla * 2) / todo.w, ((d - c) * s + alto) / todo.h), min, 1), w = todo.w * k, h = todo.h * k, mx = (todo.w - w) / 2, mz = (todo.h - h) / 2 / s; // el cuadro nunca se sale del lugar
  return { ...todo, x: lim((a + b) / 2, todo.x - mx, todo.x + mx), z: lim((c + d) / 2, todo.z - mz, todo.z + mz), w, h, e: 1.3 };
}

/** Viendo el lugar completo, la gente se dibuja `tam` veces más grande (solo el dibujo: nadie ocupa más lugar). `on` = nada más jugando: de cerca y en las escenas va de su tamaño. Queda en `g.tam`. */
export function agranda(guys, base, tam, on, dt) { for (const g of guys) { if (!on && (g.tam ?? 1) === 1) continue; g.tam = on ? (g.tam ?? 1) + (tam - (g.tam ?? 1)) * Math.min(1, dt * 5) : 1; g.root.scale.setScalar(base * g.tam); } }

const ESTILO = `.dir{position:fixed;z-index:2;left:0;top:0;display:none;align-items:center;gap:8px;max-width:78vw;padding:4px 12px 4px 5px;border-radius:11px;background:#12203aeb;color:#fff;font:800 16px/1.15 "Plus Jakarta Sans",system-ui,sans-serif;box-shadow:inset 0 0 0 2px var(--c);pointer-events:none}.dir.ve{display:flex}
.dir em{display:grid;place-items:center;min-width:34px;height:30px;padding:0 6px;border-radius:8px;background:var(--c);font:400 19px/1 "Lilita One","Arial Black",sans-serif;font-style:normal}.dir span{min-width:0}.dir b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dir small{display:block;font-size:13px;font-weight:700;color:#ffd45a;text-wrap:balance}.dir small:empty{display:none}
.dir-raya{position:fixed;z-index:2;background:#12203a;display:none;pointer-events:none}.dir-raya.ve{display:block}`;

/**
 * `queda` = lo menos que se queda con alguien antes de cambiar · `rota` = cada cuánto le da su turno a otro si nadie está haciendo nada mejor.
 * Con UNA cámara (dueño 2027-01-01: «que esté mostrando al primer lugar y después de otro rato cambie a otros lugares donde hay más acción»), en milisegundos:
 */
const UNA = { base: 9000, /* con quien va ganando, antes de irse a ver algo bueno */ pronto: 5000, /* …o antes, si es MUCHO mejor que lo suyo */ calma: 16_000, /* si no pasa nada en ningún lado, de todos modos se da una vuelta */ visita: 5000, /* lo menos que se queda viendo a alguien más */ largo: 9000, /* lo más, aunque siga bueno: se regresa con quien va ganando */ firme: 2500 /* si lo rebasan, cuánto tiene que durar adelante el nuevo para irse con él (peleando pegados salen los dos) */ };
/** De aquí para arriba, lo que hace alguien ya es acción (`vale` va de 0 a 10). */
const ACCION = 3;
export function crearDirector({ queda = 5000, rota = 13_000, hora = () => performance.now() } = {}) {
  const en = [-1, -1], desde = [-1e9, -1e9], sabe = new Map(), el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; }; let caras = null, raya = null, cajas = [], casa = false, punta = { i: -1, t: 0 }; // casa = lo que se ve se puso por ir ganando · punta = quién va ganando y desde cuándo
  /** Lo bueno sube de golpe y baja despacio: así se alcanza a ver en qué acabó, y un instante flojo no mueve la cámara. Quien lleva rato sin salir pesa un poco más (`gana`). */
  const pesa = (lista, t) => { for (const q of lista) { const o = sabe.get(q.i) ?? { v: q.vale, t, visto: t - 20_000 }; o.v = Math.max(q.vale, o.v - ((t - o.t) / 1000) * 1.5); o.t = t; if (en.includes(q.i)) o.visto = t; o.gana = o.v + Math.min(1.5, (t - o.visto) / 14_000); sabe.set(q.i, o); } };
  const mejorDe = (lista) => lista.reduce((a, b) => (!a || sabe.get(b.i).gana > sabe.get(a.i).gana ? b : a), null);
  const arma = () => { if (caras) return; const s = el("style"); s.textContent = ESTILO; document.head.append(s); raya = el("div", "dir-raya"); caras = [0, 1].map(() => { const e = el("div", "dir"), t = el("span"); t.append(el("b"), el("small")); e.append(el("em"), t); document.body.append(e); return e; }); document.body.append(raya); };
  return {
    en, /** ¿Van lado a lado? */ get lado() { return cajas.length > 1 && cajas[1].x > cajas[0].x; },
    /** A quién enseña cada mitad. Con dos, quien va ganando sale siempre: si el que pasa adelante ya se ve en la otra mitad, no se corta nada, solo cambian los letreros. */
    escoge(lista, cuantas = 2) {
      const t = hora(), de = (i) => lista.find((q) => q.i === i), pon = (k, i) => { en[k] = i; desde[k] = t; }, v = (q) => sabe.get(q.i).v; for (const k of [0, 1]) if (en[k] >= 0 && !de(en[k])) pon(k, -1); pesa(lista, t);
      const L = lista.find((q) => q.lider); if (cuantas === 1) return this.sola(lista, L, t, pon, v);
      if (L && !en.includes(L.i)) { const k = en.indexOf(-1) >= 0 ? en.indexOf(-1) : (v(de(en[0])) <= v(de(en[1])) ? 0 : 1); if (en[k] < 0 || t - desde[k] > 1800) pon(k, L.i); }
      const k = L && en[0] === L.i ? 1 : L && en[1] === L.i ? 0 : 1, hoy = de(en[k]), fuera = mejorDe(lista.filter((q) => !en.includes(q.i))), g = fuera && sabe.get(fuera.i).gana;
      if (fuera && (!hoy || (t - desde[k] > queda && g > v(hoy) + 1) || (t - desde[k] > rota && g >= v(hoy) - 1))) pon(k, fuera.i); return en;
    },
    /** Una cámara: su casa es quien va ganando; de ahí se va a donde está la acción y regresa. Si ya va a llegar a la meta (`final`), no se despega. */
    sola(lista, L, t, pon, v) {
      if (en[1] >= 0) en[1] = -1; if (L && L.i !== punta.i) punta = { i: L.i, t }; const va0 = (q, c) => { pon(0, q.i); casa = c; }; const hoy = lista.find((q) => q.i === en[0]), va = t - desde[0], otro = mejorDe(lista.filter((q) => q !== hoy && q !== L)), g = otro ? sabe.get(otro.i).gana : 0; if (!hoy) { const q = L ?? otro; if (q) va0(q, q === L); return en; } if (!L) { if (otro && va > queda && g > v(hoy) + 1) va0(otro, false); return en; }
      if (hoy === L) { casa = true; if (otro && !L.final && ((va > UNA.base && v(otro) >= ACCION && g > v(L) - 1) || (va > UNA.pronto && v(otro) >= ACCION && g > v(L) + 3))) va0(otro, false); else if (otro && !L.final && va > UNA.calma) va0(lista.filter((q) => q !== L).reduce((a, b) => (sabe.get(b.i).visto < sabe.get(a.i).visto ? b : a)), false); /* a quien lleva más rato sin salir */ }
      else if ((L.final && va > 1500) || (casa && t - punta.t > UNA.firme) || va > UNA.largo || (va > UNA.visita && (v(hoy) < ACCION || v(L) > v(hoy) + 2))) va0(L, true); // de una visita nunca se brinca a otra: siempre se pasa por quien va ganando, para no perder el hilo de la partida
      return en;
    },
    /** Lo alto de cada letrero, para poner algo justo arriba. */ get altos() { return caras?.map((e) => e.offsetHeight) ?? []; },
    olvida() { en.fill(-1); desde.fill(-1e9); sabe.clear(); },
    parte({ x, y, w, h }, hueco = 4, una = false) {
      arma(); if (una) return (cajas = [{ x, y, w, h }]); const lado = w / h > 1.25, a = lado ? (w - hueco) / 2 : w, b = lado ? h : (h - hueco) / 2; cajas = lado ? [{ x, y, w: a, h: b }, { x: x + a + hueco, y, w: a, h: b }] : [{ x, y, w: a, h: b }, { x, y: y + b + hueco, w: a, h: b }];
      Object.assign(raya.style, lado ? { left: `${x + a}px`, top: `${y}px`, width: `${hueco}px`, height: `${h}px` } : { left: `${x}px`, top: `${y + b}px`, width: `${w}px`, height: `${hueco}px` }); return cajas;
    },
    /** El letrero va abajo a la izquierda de su mitad: ahí casi siempre es piso. */
    rotula(l) {
      if (!l && !caras) return; arma(); raya.classList.toggle("ve", Boolean(l) && l.length > 1); caras.forEach((e, k) => { const q = l?.[k]; e.classList.toggle("ve", Boolean(q)); if (!q) return; const c = cajas[k], [n, t] = e.children, pon = (o, s) => { if (o.textContent !== s) o.textContent = s; }; pon(n, q.lugar); if (e.quien !== q.nombre) { e.quien = q.nombre; e.animate?.([{ opacity: 0 }, { opacity: 1 }], 260); } pon(t.firstChild, q.nombre); pon(t.lastChild, q.dice ?? ""); e.style.setProperty("--c", q.color); e.style.maxWidth = `${c.w - 16}px`; e.style.transform = `translate(${c.x + 8}px,${c.y + c.h - 8 - (q.sube ?? 0)}px) translateY(-100%)`; });
    },
    pinta(stage, dt, vistas) {
      const r = stage.renderer, sombras = r.shadowMap.autoUpdate; stage.pintar(dt, vistas.map((v) => () => { const { x, y, w, h } = v.box; v.pon(); r.setScissorTest(true); const b = innerHeight - y - h; r.setViewport(x, b, w, h); r.setScissor(x, b, w, h); return h; }), () => { r.shadowMap.autoUpdate = false; }); r.shadowMap.autoUpdate = sombras; r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight);
    },
  };
}
