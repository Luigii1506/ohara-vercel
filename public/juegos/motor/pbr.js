// Materiales que reaccionan a la luz como de verdad (PBR) para los LUGARES de los juegos: oro, madera barnizada, mármol, tela… Ohara chan se queda de caricatura con su contorno negro.
// Por qué hace falta esta pieza y no basta MeshStandardMaterial: las luces de la escena están puestas para la caricatura (planas y muy fuertes). Aquí cada material las recibe a su manera,
// sin cambiarle nada a ella, y lo muy brillante se dobla suave en vez de quemarse en blanco.
//   const pbr = crearPbr(stage, { luces, paredes })   luces = [[x, y, z, ancho, alto, color, fuerza]…]: lo que se refleja; no se dibuja, solo se ve en los brillos
//   pbr.hecho({ color, metalness, roughness, … }, { ruido, charco, parejo, extra })   un material · pbr.grano(…) = textura · pbr.charco = dónde cae la luz de la mesa
import * as THREE from "three";

const RUIDO = "float hP(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float nP(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hP(i),hP(i+vec2(1,0)),f.x),mix(hP(i+vec2(0,1)),hP(i+1.),f.x),f.y);}";

export function crearPbr({ renderer, scene }, { luces, paredes = "#1a2238", piso = "#3a1a16", fuerza = 1, cielo = 0.3 }) {
  // ---------- Lo que se refleja ----------
  const cuarto = new THREE.Scene(), planas = [], de = (geo, color, k = 1) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); planas.push(m); cuarto.add(m); return m; };
  de(new THREE.BoxGeometry(24, 12, 24).translate(0, 4, 0), paredes); de(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2).translate(0, -1.9, 0), piso);
  for (const [x, y, z, w, h, c, k] of luces) { const m = de(new THREE.PlaneGeometry(w, h), c, k); m.position.set(x, y, z); m.lookAt(0, 0, 0); }
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(cuarto, 0.025, 0.1, 60).texture; pmrem.dispose(); for (const m of planas) { m.geometry.dispose(); m.material.dispose(); }
  scene.environment = env; scene.environmentIntensity = fuerza;

  // ---------- Un material ----------
  /** x, z del centro y qué tan grande (ancho, fondo) es el charco de luz de la mesa; z de lo más oscuro. */
  const charco = { value: new THREE.Vector4(0, 0, 6, 6) }, luz = THREE.ShaderChunk.lights_fragment_begin.replace(/getHemisphereLightIrradiance\( hemisphereLights\[ i \], geometryNormal \)/, `getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ) * ${cielo.toFixed(2)}`);
  /** `ruido` = qué tan disparejo es el brillo (huellas, desgaste) · `brillo` = cuánto refleja del lugar (sin decirlo, `fuerza`) · `charco` = lo de lejos se apaga (0–1) · `parejo` = sin doblar lo brillante (lo que se tiene que leer: cartas) · `extra` = { fragmento: código } para lo propio de un juego. */
  function hecho(params, { ruido = 0, charco: lejos = 0, parejo = false, fisico = false, brillo = null, extra = {}, uniforms = {}, vertice = "" } = {}) {
    const m = new (fisico ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ metalness: 0, ...(brillo === null ? {} : { envMap: env, envMapIntensity: brillo }), ...params });
    m.onBeforeCompile = (s) => {
      s.uniforms.uCharco = charco; Object.assign(s.uniforms, uniforms);
      s.vertexShader = `varying vec3 vMundo;\n${s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>\n { vec4 q = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vMundo = (modelMatrix * q).xyz; }${vertice}`)}`;
      let f = s.fragmentShader.replace("#include <lights_fragment_begin>", luz);
      if (ruido) f = f.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n { float q = nP(vMundo.xz * 2.3 + vMundo.y * 1.7) * .6 + nP(vMundo.xy * 6.1 + vMundo.z * 4.) * .4; roughnessFactor = clamp(roughnessFactor + (q - .45) * ${ruido.toFixed(3)}, .05, 1.); }`);
      for (const [k, v] of Object.entries(extra)) f = f.replace(`#include <${k}>`, `#include <${k}>\n${v}`);
      // Hombro suave: hasta .6 queda igual; de ahí en adelante se acerca al blanco sin llegar de golpe.
      s.fragmentShader = `varying vec3 vMundo; uniform vec4 uCharco;\n${RUIDO}\n${f.replace("#include <opaque_fragment>", `${lejos ? `outgoingLight *= mix(${(1 - lejos).toFixed(2)}, 1., smoothstep(1.75, .55, length((vMundo.xz - uCharco.xy) / uCharco.zw)));` : ""} ${parejo ? "" : "{ float q = max(0., min(outgoingLight.r, outgoingLight.g) - 1.); outgoingLight.b += min(q * .1, .3); } outgoingLight = mix(outgoingLight, .6 + .4 * (1. - exp(-(outgoingLight - .6) / .4)), step(.6, outgoingLight));"}\n#include <opaque_fragment>`)}`;
    };
    m.customProgramCacheKey = () => `pbr${ruido}|${lejos}|${parejo}|${JSON.stringify(extra)}${vertice}`; return m;
  }

  // ---------- Texturas ----------
  /** Una textura de relieve (normales) a partir de un dibujo en grises: lo claro sale, lo oscuro se hunde. */
  function relieve(w, h, draw, k = 2, repite = null) {
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d", { willReadFrequently: true }); draw(x, w, h); const d = x.getImageData(0, 0, w, h), a = d.data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = a[i * 4] / 255;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (g[j * w + ((i + 1) % w)] - g[j * w + ((i + w - 1) % w)]) * k, dy = (g[((j + 1) % h) * w + i] - g[((j + h - 1) % h) * w + i]) * k, l = Math.hypot(dx, dy, 1), q = (j * w + i) * 4; a[q] = (-dx / l * 0.5 + 0.5) * 255; a[q + 1] = (dy / l * 0.5 + 0.5) * 255; a[q + 2] = (1 / l * 0.5 + 0.5) * 255; a[q + 3] = 255; }
    x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (repite) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repite); } return t;
  }
  return { hecho, relieve, charco, env };
}
