// Materiales que reaccionan a la luz como de verdad (PBR) para los LUGARES de los juegos: oro, madera barnizada, mármol, tela… Ohara chan se queda de caricatura con su contorno negro.
// Por qué hace falta esta pieza y no basta MeshStandardMaterial: las luces de la escena están puestas para la caricatura (planas y muy fuertes). Aquí cada material las recibe a su manera,
// sin cambiarle nada a ella, y lo muy brillante se dobla suave en vez de quemarse en blanco.
//   const pbr = crearPbr(stage, { luces, paredes })   luces = [[x, y, z, ancho, alto, color, fuerza]…]: lo que se refleja; no se dibuja, solo se ve en los brillos
// **Versión ligera** = la caricatura de siempre, con su contorno. Los TELÉFONOS siempre van con ella: en chico casi no se nota la diferencia y ahí lo primero es que no se trabe (`TELEFONO`). En lo demás se decide solo: `mide` lo prueba en la pantalla de carga y, si aun así se
// atrasa a media partida, motor/escena.js llama `stage.alivia`. Se recuerda un día en ese aparato. OBS solo se mide al cargar: ahí 30 cuadros por segundo es lo normal, no que vaya atrasado. `#ligero=1` o `0` = a fuerza.
//   pbr.hecho({ color, metalness, roughness, … }, { ruido, charco, parejo, extra })   un material · pbr.grano(…) = textura · pbr.charco = dónde cae la luz de la mesa
import * as THREE from "three";

const RUIDO = "float hP(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float nP(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hP(i),hP(i+vec2(1,0)),f.x),mix(hP(i+vec2(0,1)),hP(i+1.),f.x),f.y);}" +
  /* `bulto(normal, -vViewPosition, h)` = relieve sin textura: `h` dice qué tanto sale cada punto */ "float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 a=i.xy+i.z*vec2(37.,17.),b=a+vec2(37.,17.);return mix(mix(mix(hP(a),hP(a+vec2(1,0)),f.x),mix(hP(a+vec2(0,1)),hP(a+1.),f.x),f.y),mix(mix(hP(b),hP(b+vec2(1,0)),f.x),mix(hP(b+vec2(0,1)),hP(b+1.),f.x),f.y),f.z);}vec3 bulto(vec3 N,vec3 p,float h){vec3 a=dFdx(p),b=dFdy(p),r=cross(b,N),s=cross(N,a);float d=dot(a,r);vec3 g=sign(d)*(dFdx(h)*r+dFdy(h)*s);return normalize(abs(d)*N-g);}";

const LLAVE = "ohara-juegos-ligero", DIA = 864e5, HASH = new URLSearchParams(location.hash.slice(1)), A_FUERZA = HASH.get("ligero");
const recuerda = () => { try { return Date.now() - Number(localStorage.getItem(LLAVE) || 0) < DIA; } catch { return false; } }, apunta = () => { try { localStorage.setItem(LLAVE, String(Date.now())); } catch { /* sin memoria: se vuelve a medir */ } };
/** Un teléfono: se toca con el dedo y su lado corto es chico. Las tabletas y computadoras no. */
const TELEFONO = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;
/** Cuánto puede tardar un cuadro en la pantalla de carga (ms). Aquí se espera a que termine por completo; jugando, el siguiente se va armando mientras, así que alcanza aunque pase de 16.7. */
const ALCANZA = 26;

export function crearPbr(stage, { luces, paredes = "#1a2238", piso = "#3a1a16", fuerza = 1, cielo = 0.3 }) {
  const { renderer, scene, grad } = stage; let ligero = A_FUERZA ? A_FUERZA === "1" : TELEFONO || recuerda(); const baratos = new WeakMap(), alCambiar = [];
  // ---------- Lo que se refleja ----------
  let env = null; if (!ligero) {
  const cuarto = new THREE.Scene(), planas = [], de = (geo, color, k = 1) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); planas.push(m); cuarto.add(m); return m; };
  de(new THREE.BoxGeometry(24, 12, 24).translate(0, 4, 0), paredes); de(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2).translate(0, -1.9, 0), piso);
  for (const [x, y, z, w, h, c, k] of luces) { const m = de(new THREE.PlaneGeometry(w, h), c, k); m.position.set(x, y, z); m.lookAt(0, 0, 0); }
  const pmrem = new THREE.PMREMGenerator(renderer); env = pmrem.fromScene(cuarto, 0.025, 0.1, 60).texture; pmrem.dispose(); for (const m of planas) { m.geometry.dispose(); m.material.dispose(); }
  scene.environment = env; scene.environmentIntensity = fuerza; }

  // ---------- Un material ----------
  /** x, z del centro y qué tan grande (ancho, fondo) es el charco de luz de la mesa; z de lo más oscuro. */
  const charco = { value: new THREE.Vector4(0, 0, 6, 6) }, luz = THREE.ShaderChunk.lights_fragment_begin.replace(/getHemisphereLightIrradiance\( hemisphereLights\[ i \], geometryNormal \)/, `getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ) * ${cielo.toFixed(2)}`);
  /** `ruido` = qué tan disparejo es el brillo (huellas, desgaste) · `brillo` = cuánto refleja del lugar (sin decirlo, `fuerza`) · `charco` = lo de lejos se apaga (0–1) · `parejo` = sin doblar lo brillante (lo que se tiene que leer: cartas) · `extra` = { fragmento: código } para lo propio de un juego (`vMundo` = dónde está el punto, `vSitio` = dónde en su pieza) · `simple` = cómo es en la versión ligera: lo que cambia del material de caricatura (`extra` también se vale), o una función que lo hace completo. */
  function hecho(params, { ruido = 0, charco: lejos = 0, parejo = false, fisico = false, brillo = null, extra = {}, uniforms = {}, vertice = "", simple = {} } = {}) {
    let b = null; const barato = () => (b ??= typeof simple === "function" ? simple() : caricatura(params, simple, uniforms)); if (ligero) return barato();
    const m = new (fisico ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ metalness: 0, ...(brillo === null ? {} : { envMap: env, envMapIntensity: brillo }), ...params });
    m.onBeforeCompile = (s) => {
      s.uniforms.uCharco = charco; Object.assign(s.uniforms, uniforms);
      s.vertexShader = `varying vec3 vMundo, vSitio;\n${s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>\n vSitio = position; { vec4 q = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vMundo = (modelMatrix * q).xyz; }${vertice}`)}`;
      let f = s.fragmentShader.replace("#include <lights_fragment_begin>", luz);
      if (ruido) f = f.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n { float q = nP(vMundo.xz * 2.3 + vMundo.y * 1.7) * .6 + nP(vMundo.xy * 6.1 + vMundo.z * 4.) * .4; roughnessFactor = clamp(roughnessFactor + (q - .45) * ${ruido.toFixed(3)}, .05, 1.); }`);
      for (const [k, v] of Object.entries(extra)) f = f.replace(`#include <${k}>`, `#include <${k}>\n${v}`);
      // Hombro suave: hasta .6 queda igual; de ahí en adelante se acerca al blanco sin llegar de golpe.
      s.fragmentShader = `varying vec3 vMundo, vSitio; uniform vec4 uCharco;\n${RUIDO}\n${f.replace("#include <opaque_fragment>", `${lejos ? `outgoingLight *= mix(${(1 - lejos).toFixed(2)}, 1., smoothstep(1.75, .55, length((vMundo.xz - uCharco.xy) / uCharco.zw)));` : ""} ${parejo ? "" : "{ float q = max(0., min(outgoingLight.r, outgoingLight.g) - 1.); outgoingLight.b += min(q * .1, .3); } outgoingLight = mix(outgoingLight, .6 + .4 * (1. - exp(-(outgoingLight - .6) / .4)), step(.6, outgoingLight));"}\n#include <opaque_fragment>`)}`;
    };
    m.customProgramCacheKey = () => `pbr${ruido}|${lejos}|${parejo}|${JSON.stringify(extra)}${vertice}`; baratos.set(m, barato); return m;
  }
  function caricatura({ color = "#ffffff", map = null, vertexColors = false, side = THREE.FrontSide, alphaTest = 0 }, { extra = null, ...mas }, uniforms) {
    const m = new THREE.MeshToonMaterial({ color, map, vertexColors, side, alphaTest, gradientMap: grad, ...mas }); if (!extra) return m;
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = `varying vec3 vMundo;\n${s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vMundo = (modelMatrix * vec4(transformed, 1.)).xyz;")}`; let f = s.fragmentShader; for (const [k, v] of Object.entries(extra)) f = f.replace(`#include <${k}>`, `#include <${k}>\n${v}`); s.fragmentShader = `varying vec3 vMundo;\n${RUIDO}\n${f}`; };
    m.customProgramCacheKey = () => `ligero${JSON.stringify(extra)}`; return m;
  }

  // ---------- La versión ligera ----------
  /** Cambia todo lo que ya está puesto. Lo que se haga después sale ligero de una vez. */
  function aligera() {
    if (ligero) return false; ligero = true; if (!A_FUERZA) apunta(); scene.environment = null; const fuera = new Set();
    scene.traverse((o) => { const f = o.isMesh && baratos.get(o.material); if (f) { fuera.add(o.material); o.material = f(); } }); for (const f of alCambiar) f(); for (const m of fuera) m.dispose(); env?.dispose(); return true;
  }
  if (A_FUERZA !== "0" && !HASH.has("obs")) stage.alivia = aligera;
  /** En la pantalla de carga, con todo ya en la tarjeta de video: si un cuadro tarda de más, se aligera antes de empezar. `readPixels` obliga a esperar a que de verdad termine. */
  function mide(camera) {
    if (ligero || A_FUERZA) return 0; const gl = renderer.getContext(), px = new Uint8Array(4), l = []; for (let i = 0; i < 9; i++) { const t = performance.now(); renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 2) l.push(performance.now() - t); if (i > 3 && performance.now() - t > 60) break; }
    l.sort((a, b) => a - b); const ms = l[l.length >> 1]; if (ms > ALCANZA) aligera(); return ms;
  }

  // ---------- Texturas ----------
  /** Una textura de relieve (normales) a partir de un dibujo en grises: lo claro sale, lo oscuro se hunde. */
  function relieve(w, h, draw, k = 2, repite = null) {
    if (ligero) return null;
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d", { willReadFrequently: true }); draw(x, w, h); const d = x.getImageData(0, 0, w, h), a = d.data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = a[i * 4] / 255;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (g[j * w + ((i + 1) % w)] - g[j * w + ((i + w - 1) % w)]) * k, dy = (g[((j + 1) % h) * w + i] - g[((j + h - 1) % h) * w + i]) * k, l = Math.hypot(dx, dy, 1), q = (j * w + i) * 4; a[q] = (-dx / l * 0.5 + 0.5) * 255; a[q + 1] = (dy / l * 0.5 + 0.5) * 255; a[q + 2] = (1 / l * 0.5 + 0.5) * 255; a[q + 3] = 255; }
    x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (repite) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repite); } return t;
  }
  return { hecho, relieve, charco, mide, get ligero() { return ligero; }, /** El material que toca ahora: el de verdad o su versión ligera. */ actual: (m) => (ligero ? baratos.get(m)?.() ?? m : m), /** Lo que hay que cambiar además de los materiales (prender contornos…). */ alCambiar: (f) => { alCambiar.push(f); if (ligero) f(); } };
}
