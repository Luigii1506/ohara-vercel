// Lo que comparten los juegos de mesa: pantalla, cielo, mar, brillitos y una cámara que siempre deja ver la acción completa.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { insiste, archivo } from "./carga.js";
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const wait = (ms) => new Promise((f) => setTimeout(f, ms));

export function crearEscena(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.5, 400);
  const grad = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 3, 1); grad.needsUpdate = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b0c8, 2.2)); const sun = new THREE.DirectionalLight(0xfff0d8, 1.9); sun.position.set(4, 8, 7); scene.add(sun);
  const time = { value: 0 };
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: time }, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t;varying vec3 d;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){float y=clamp((d.y+.05)*1.9,0.,1.);vec3 c=mix(vec3(.74,.91,.98),vec3(.13,.47,.86),pow(y,.75));vec2 u=vec2(atan(d.x,-d.z)*5.+t*.012,d.y*15.);float q=n(u)*.6+n(u*2.1)*.3+n(u*4.3)*.1,k=smoothstep(.52,.6,q)*smoothstep(-.02,.08,d.y)*smoothstep(.62,.3,d.y);c=mix(c,mix(vec3(.86,.93,.99),vec3(1.),smoothstep(.55,.68,q)),k);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })));
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(560, 330).rotateX(-Math.PI / 2).translate(0, -3.4, -110), new THREE.ShaderMaterial({ uniforms: { t: time }, vertexShader: "varying vec2 p;varying float q;void main(){p=position.xz;vec4 m=modelViewMatrix*vec4(position,1.);q=-m.z;gl_Position=projectionMatrix*m;}", fragmentShader: "uniform float t;varying vec2 p;varying float q;void main(){float w=.5+.5*sin(p.x*.13+sin(p.y*.1+t*.3)*2.),l=smoothstep(.93,.99,sin(p.y*1.1+sin(p.x*.35+t*.6)*1.4+t*.9));vec3 c=mix(vec3(.06,.45,.68),vec3(.16,.72,.82),w);c=mix(c,vec3(1.),l*.5*(1.-smoothstep(30.,90.,q)));c=mix(c,vec3(.74,.91,.98),smoothstep(60.,250.,q));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}" })); scene.add(sea);

  // Brillitos
  const N = 260, bits = Array.from({ length: N }, () => ({ life: 0 })), pos = new Float32Array(N * 3).fill(-99), col = new Float32Array(N * 3), info = new Float32Array(N * 2), geo = new THREE.BufferGeometry(), scale = { value: 1 }; let next = 0;
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aCol", new THREE.BufferAttribute(col, 3)); geo.setAttribute("aInfo", new THREE.BufferAttribute(info, 2));
  const cloud = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { s: scale }, vertexShader: "attribute vec3 aCol;attribute vec2 aInfo;uniform float s;varying vec3 c;varying float a;void main(){c=aCol;a=aInfo.y;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(90.,aInfo.x*s/max(.5,-p.z));}", fragmentShader: "varying vec3 c;varying float a;void main(){vec2 p=abs(gl_PointCoord-.5)*2.;float d=pow(p.x,.6)+pow(p.y,.6);if(d>1.)discard;gl_FragColor=vec4(mix(vec3(1.),c,smoothstep(.1,.6,d)),a);\n#include <colorspace_fragment>\n}" })); cloud.frustumCulled = false; scene.add(cloud);
  function brillos(at, n, colors, { up = 3.4, spread = 2.4, size = 0.34, life = 0.9, grav = 5.5 } = {}) {
    if (calm) n = Math.ceil(n / 3); const list = [].concat(colors).map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) { next = (next + 1) % N; const q = life * (0.6 + Math.random() * 0.7); Object.assign(bits[next], { x: at.x + (Math.random() - 0.5) * 0.5, y: at.y, z: at.z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 2 * spread, vy: up * (0.3 + Math.random()), vz: (Math.random() - 0.3) * spread, life: q, all: q, size: size * (0.6 + Math.random() * 0.8), grav }); list[i % list.length].toArray(col, next * 3); }
    geo.attributes.aCol.needsUpdate = true;
  }
  function moverBrillos(dt) { scale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360)); bits.forEach((b, i) => { if (b.life > 0) { b.life -= dt; b.vy -= b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; } const q = b.life > 0 ? b.life / b.all : 0; pos.set(q ? [b.x, b.y, b.z] : [0, -99, 0], i * 3); info.set([b.size || 0, Math.min(1, q * 1.8)], i * 2); }); geo.attributes.position.needsUpdate = geo.attributes.aInfo.needsUpdate = true; }

  /**
   * Encuadre: la caja `width`×`height` centrada en `at` cabe siempre en lo que queda libre de pantalla (sin los botones ni la barra).
   * `free` = { top, bottom, left, right } en pixeles.
   */
  let dpr = Math.min(devicePixelRatio || 1, 2), slow = 0; const from = new THREE.Vector3();
  /** El dibujo del tamaño de la pantalla (si giran el teléfono o cambia la ventana). `encuadre` ya lo hace; las cámaras que no lo usan lo llaman. */
  const size = new THREE.Vector2(); function mide() { renderer.getSize(size); if (size.x === innerWidth && size.y === innerHeight && renderer.getPixelRatio() === dpr) return; renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); }
  function encuadre({ at, width, height, tilt = 0.17, dist = 15 }, free) {
    const W = innerWidth, H = innerHeight, w = Math.max(80, W - free.left - free.right), h = Math.max(80, H - free.top - free.bottom); mide();
    const tall = Math.max(height, (width * h) / w); camera.aspect = W / H; camera.fov = (2 * Math.atan(((tall / 2 / dist) * H) / h) * 180) / Math.PI;
    camera.position.copy(from.set(at.x, at.y + Math.sin(tilt) * dist, at.z + Math.cos(tilt) * dist)); camera.lookAt(at);
    camera.setViewOffset(W, H, -((free.left - free.right) / 2), -((free.top - free.bottom) / 2), W, H);
  }
  /** Si el teléfono no alcanza, primero deja los materiales caros (`alivia`, motor/pbr.js: nunca lo que hay que leer) y luego baja la definición poco a poco. */
  const ritmo = (dt) => { slow += dt > 0.024 ? 1 : -0.6; if (slow < 0) slow = 0; if (slow > 70 && stage.alivia?.()) slow = 0; else if (slow > 70 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; } };

  async function escenario(name, base) { // un modelo de Blender con su luz ya pintada
    const [g, t] = await Promise.all([insiste(() => new GLTFLoader().loadAsync(archivo(`${base}${name}.glb`))), insiste(() => new THREE.TextureLoader().loadAsync(archivo(`${base}${name}.webp`)))]); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const mat = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }); g.scene.traverse((o) => o.isMesh && ((o.material = mat), (o.frustumCulled = false))); scene.add(g.scene); renderer.initTexture(t); return g.scene;
  }
  /**
   * Antes de quitar la pantalla de carga: sube a la tarjeta de video TODO lo que va a salir, también lo escondido (humo, golpes, cofres…). Si no, el
   * teléfono lo prepara a media partida y el juego se traba la primera vez que sale algo. `crew` = lo de `cargar` · `gente` = los personajes de
   * `crew.crear` (se espera su ropa; la que traen escondida no se sube) · `dibujos` = { nombre: textura } de lo que salta (`mundo.dibujos`).
   */
  async function calienta(crew, gente = [], dibujos = {}) {
    await Promise.race([Promise.all(gente.map((g) => g?.lista)), wait(6000)]);
    const roots = new Set(gente.map((g) => g?.root)), antes = [], sube = (t) => t?.isTexture && !t.isRenderTargetTexture && t.image && renderer.initTexture(t), ve = (o) => {
      if (!o.isLight) { antes.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } // las luces no: cuántas hay prendidas cambia cómo se pinta todo lo demás
      if (roots.has(o)) return; for (const m of [].concat(o.material ?? [])) for (const t of [m.map, m.matcap, ...Object.values(m.uniforms ?? {}).map((u) => u?.value)]) sube(t); for (const c of o.children) ve(c);
    }, muestras = Object.values(dibujos).filter((t) => t?.isTexture).map((map) => new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })));
    try { crew.listo(renderer); if (muestras.length) scene.add(...muestras); ve(scene); renderer.render(scene, camera); } catch (e) { console.warn(e); } finally { for (const [o, v, f] of antes) { o.visible = v; o.frustumCulled = f; } for (const m of muestras) { scene.remove(m); m.material.dispose(); } }
  }
  const stage = { renderer, scene, camera, grad, time, brillos, encuadre, mide, escenario, calienta, /** `vistas` = varias cámaras en el mismo cuadro (motor/director.js): cada función deja lista la suya. */ pintar(dt, vistas = null, luego = null) { time.value += dt; ritmo(dt); moverBrillos(dt); if (!vistas) return renderer.render(scene, camera); vistas.forEach((pon, k) => { if (k) luego?.(); const alto = pon(); if (alto) scale.value = (alto * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360)); renderer.render(scene, camera); }); } }; return stage;
}
