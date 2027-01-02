// Los juegos listos para publicar (dueño 2027-01-01: «que siempre carguen los juegos, de la forma más óptima»).
//   node scripts/juegos-build.mjs   (lo corre `npm run build` antes de `next build`)
// Lee public/juegos/ (lo que se edita, no cambia) y escribe public/juegos-listos/:
//   · <juego>/index.html con sus letras, arranque.js y la lista de TODO lo que va a necesitar, para que se pida de un jalón y no en cadena
//   · a/… = código junto y compacto + modelos e imágenes, cada uno con su huella en el nombre: si no cambió, el teléfono ya no lo vuelve a pedir nunca; si cambió, es otro archivo
// next.config.mjs manda /juegos/<juego>/index.html a esa versión solo en producción: los links son los mismos de siempre y en `next dev` se usa public/juegos/ tal cual.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), ".."), DE = join(RAIZ, "public/juegos"), A = join(RAIZ, "public/juegos-listos"), URL_A = "/juegos-listos/a/", MOTOR = join(DE, "motor");
// Teléfonos de hace varios años: sin esto hacía falta iOS 16.4 (importmap) para abrir cualquier juego.
const TARGET = ["es2020", "safari14", "chrome87"];
rmSync(A, { recursive: true, force: true }); mkdirSync(join(A, "a"), { recursive: true });

const huella = (datos) => createHash("sha256").update(datos).digest("hex").slice(0, 10), puestos = new Map();
/**
 * El modelo con los números redondeados a lo que se alcanza a ver (1/8000 de Ohara chan): se ve igual y comprimido pesa como la mitad. El formato no cambia, no hace falta nada para abrirlo.
 * En las mallas de ohara-avatar que van de un solo color, las coordenadas de la textura no se usan: en cero no pesan.
 */
const FINO = { POSITION: 8192, NORMAL: 512, TEXCOORD_0: 8192, WEIGHTS_0: 256 }, VEC = { VEC2: 2, VEC3: 3, VEC4: 4 };
const pule = (nombre, datos) => {
  const b = Buffer.from(datos), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bin = 28 + n, ya = new Set();
  for (const m of g.meshes) for (const p of m.primitives) for (const [k, i] of Object.entries(p.attributes)) {
    const a = g.accessors[i], c = VEC[a.type]; if (!FINO[k] || a.componentType !== 5126 || a.sparse || ya.has(i)) continue; ya.add(i);
    const q = k === "TEXCOORD_0" && nombre === "ohara-avatar.glb" && !/^face$|_paja$/.test(m.name) ? 0 : FINO[k], v = g.bufferViews[a.bufferView], de = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), paso = v.byteStride ?? c * 4;
    for (let j = 0; j < a.count; j++) for (let e = 0; e < c; e++) { const en = de + j * paso + e * 4; b.writeFloatLE(q ? Math.round(b.readFloatLE(en) * q) / q : 0, en); }
  }
  return b;
};
/** Un archivo con su huella en el nombre → su dirección. */
const pon = (ruta, datos = readFileSync(ruta)) => {
  if (puestos.has(ruta)) return puestos.get(ruta);
  if (ruta.endsWith(".glb")) datos = pule(basename(ruta), datos);
  const ext = extname(ruta), url = `${URL_A}${basename(ruta, ext)}-${huella(datos)}${ext}`; writeFileSync(join(A, "a", basename(url)), datos); puestos.set(ruta, url); return url;
};
const alias = { three: join(MOTOR, "three/three.module.min.js") };
// «Los dos cofres» y el vestidor esperan algo al arrancar (top-level await): esos piden iOS 15.
const comun = { bundle: true, format: "esm", minify: true, target: TARGET, supported: { "top-level-await": true }, alias, legalComments: "none", logLevel: "warning", write: false, absWorkingDir: RAIZ };
const addons = { name: "addons", setup(b) { b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: join(MOTOR, "three/addons", a.path.slice("three/addons/".length)) })); } };

/** `new URL("./algo", import.meta.url)`: el código se junta en otra carpeta, así que aquí se resuelve de una vez. Un .js es un Worker: se arma aparte, completo. */
const obreros = new Map();
const direcciones = { name: "direcciones", setup(b) {
  b.onLoad({ filter: /\.js$/ }, async ({ path }) => {
    if (path.includes("/three/")) return null;
    let code = readFileSync(path, "utf8"); if (!code.includes("import.meta.url")) return null;
    for (const [todo, que] of code.matchAll(/new URL\("(\.[^"]+)", import\.meta\.url\)/g)) {
      const ruta = resolve(dirname(path), que);
      if (que.endsWith(".js") && !obreros.has(ruta)) obreros.set(ruta, pon(ruta, (await build({ ...comun, entryPoints: [ruta], plugins: [addons, direcciones] })).outputFiles[0].contents));
      code = code.replaceAll(todo, `new URL(${JSON.stringify(obreros.get(ruta) ?? pon(ruta))}, location.origin)`);
    }
    return { contents: code.replaceAll("import.meta.url", `new URL(${JSON.stringify(`/juegos/${relative(DE, path)}`)}, location.origin).href`), loader: "js" };
  });
} };

const juegos = readdirSync(DE).filter((d) => existsSync(join(DE, d, "index.html"))), html = new Map(juegos.map((j) => [j, readFileSync(join(DE, j, "index.html"), "utf8")]));
const entrada = (j) => join(DE, j, /<script type="module" src="([^"]+)"><\/script>/.exec(html.get(j))[1]);
const { outputFiles, metafile } = await build({ ...comun, entryPoints: juegos.map(entrada), plugins: [addons, direcciones], splitting: true, metafile: true, outdir: join(A, "a"), publicPath: URL_A, entryNames: "[name]-[hash]", chunkNames: "comun-[hash]" });
for (const f of outputFiles) writeFileSync(f.path, f.contents);
const salidas = Object.fromEntries(Object.entries(metafile.outputs).map(([ruta, o]) => [resolve(RAIZ, ruta), o]));
/** Todo el código que baja un juego, no solo el primer archivo. */
const cadena = (ruta, vistos = new Set()) => { if (!vistos.has(ruta)) { vistos.add(ruta); for (const i of salidas[ruta].imports) if (!i.external) cadena(resolve(RAIZ, i.path), vistos); } return vistos; };
const fuentes = (ruta) => Object.keys(salidas[ruta].inputs).map((i) => resolve(RAIZ, i));

const letras = readFileSync(join(MOTOR, "fuentes/fuentes.css"), "utf8").replace(/\/\*.*?\*\//gs, "").replace(/url\(([^)]+)\)/g, (_, f) => `url(${pon(join(MOTOR, "fuentes", f))})`).trim();
const arranque = (await build({ ...comun, format: "iife", entryPoints: [join(MOTOR, "arranque.js")] })).outputFiles[0].text.trim();
const PIEZAS = Object.fromEntries(readdirSync(join(DE, "piezas")).map((f) => [`../piezas/${f}`, pon(join(DE, "piezas", f))]));
const AVATARES = ["ohara-avatar.glb", "ohara-chan.glb"].map((f) => [f, puestos.get(join(MOTOR, f))]);

const cambia = (texto, que, por) => { if (!texto.includes(que)) throw new Error(`juegos-build: no encontré ${que.slice(0, 60)}`); return texto.replace(que, () => por); };
let total = 0;
for (const j of juegos) {
  const js = entrada(j), [salida] = Object.entries(salidas).find(([, o]) => o.entryPoint && resolve(RAIZ, o.entryPoint) === js), todo = [...cadena(salida)], usa = new Set(todo.flatMap(fuentes)), fuente = readFileSync(js, "utf8");
  // Sus modelos, imágenes y canciones (menos la portada, que es de la web).
  const propios = Object.fromEntries(readdirSync(join(DE, j)).filter((f) => /\.(glb|webp|png|mp3)$/.test(f) && !f.startsWith("portada")).map((f) => [f, pon(join(DE, j, f))]));
  const avatar = usa.has(join(MOTOR, "avatar.js")) ? AVATARES[/\bAVATAR\b/.test(fuente) ? 0 : 1][1] : null;
  const pide = [
    ...todo.map((r) => `<link rel="modulepreload" href="${URL_A}${basename(r)}">`),
    ...(avatar ? [`<link rel="preload" as="fetch" crossorigin href="${avatar}">`] : []),
    ...["lilita.woff2", "jakarta.woff2"].map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${pon(join(MOTOR, "fuentes", f))}">`),
  ].join("");
  let t = html.get(j);
  if (j !== "vestidor") { t = cambia(t, '<script src="../motor/arranque.js"></script>\n', ""); t = cambia(t, '<link rel="stylesheet" href="../motor/fuentes/fuentes.css">', `<style>${letras}</style>`); }
  // Otras hojas de motor/ (marca-cel.css) van adentro: ni un viaje más ni una versión vieja guardada.
  t = t.replace(/<link rel="stylesheet" href="\.\.\/motor\/([\w-]+\.css)">/g, (_, f) => `<style>${readFileSync(join(MOTOR, f), "utf8").replace(/\/\*.*?\*\//gs, "").trim()}</style>`);
  t = t.replace(/<script type="importmap">.*?<\/script>\n?/s, "");
  t = cambia(t, '<meta charset="utf-8">', `<meta charset="utf-8">\n<script>${j === "vestidor" ? "" : arranque}globalThis.JUEGO_ARCHIVOS=${JSON.stringify({ ...propios, ...(avatar ? PIEZAS : {}) })}</script>\n${pide}`);
  t = t.replace(/<script type="module" src="[^"]+"><\/script>/, `<script type="module" src="${URL_A}${basename(salida)}"></script>`);
  mkdirSync(join(A, j)); writeFileSync(join(A, j, "index.html"), t); total += todo.length;
}
// La señal de que quedó completo: sin este archivo, next.config.mjs sirve public/juegos/.
writeFileSync(join(A, "listos.json"), JSON.stringify({ juegos }));
console.log(`Juegos listos: ${juegos.length} · ${readdirSync(join(A, "a")).length} archivos · ${(total / juegos.length).toFixed(1)} de código por juego`);
