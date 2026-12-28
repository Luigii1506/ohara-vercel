// «Cuerda de fuego»: todo lo que se ve menos Ohara chan, hecho con código: la playita de noche, la luna, el barco ballena, el banquete y,
// sobre todo, LA CUERDA. La cuerda es la única luz fuerte: pinta la arena por donde va pasando y sus sombras giran con ella.
import * as THREE from "three";
import { calm } from "../motor/escena.js";

const INK = "#0b0a14", ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
let seedR = 23; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a;
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
const cyl = (a, b, h, x, y, z, n = 14) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz).translate(x, y, z);
const tubo = (pts, r, n = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 7);

// ---------- La forma de la cuerda ----------
/** Mitad del largo, altura de las manos, radio de la panza y radio del girito de las manos. θ = 0 es cuando pasa por el suelo. */
export const L = 3.2, HY = 1.32, A = 1.25, PUNTA = 0.2, ISLA = 6.5;
const radio = (s) => PUNTA + (A - PUNTA) * (1 - Math.abs(s) ** 8);
export const punto = (s, th, out = V()) => { const r = radio(s); return out.set(s * L, HY - Math.cos(th) * r, -Math.sin(th) * r); };
const FORMA = `const float L=${L.toFixed(3)},HY=${HY.toFixed(3)},A=${A.toFixed(3)},P=${PUNTA.toFixed(3)};
vec3 cuerda(float s,float th){float r=P+(A-P)*(1.-pow(abs(s),8.));return vec3(L*s,HY-cos(th)*r,-sin(th)*r);}`;
const RUIDO = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}`;
const FIN = "\n#include <colorspace_fragment>\n}";
/** Del fuego tranquilo al fuego azul: [orilla, medio, corazón, luz]. */
const FUEGO = [["#e2401b", "#ff9320", "#ffe88a", "#ff9a3c"], ["#e8331f", "#ffb01f", "#fff6b8", "#ffb04a"], ["#8a2be8", "#cf6bff", "#f8e0ff", "#c98cff"], ["#2a4bff", "#37b4ff", "#eafcff", "#62b8ff"]].map((l) => l.map((c) => new THREE.Color(c)));

// ---------- Dibujos planos que miran a la cámara ----------
const nube = (x, color, k, off = 0) => { x.fillStyle = color; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + off, d = 62 * k; x.beginPath(); x.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, (34 + (i % 3) * 7) * k, 0, 7); x.fill(); } x.beginPath(); x.arc(128, 128, 72 * k, 0, 7); x.fill(); };
const estrella = (x, n, R, r) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n, k = i % 2 ? r : R * (0.82 + ((i * 7) % 5) * 0.045); x.lineTo(128 + Math.cos(a) * k, 128 + Math.sin(a) * k); } x.closePath(); x.fill(); };
const DIBUJOS = {
  aro: lienzo(256, 256, (x) => { x.strokeStyle = "#fff"; x.lineWidth = 15; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.stroke(); }),
  humo: lienzo(256, 256, (x) => { nube(x, "#5d6688", 1.05); x.save(); x.translate(-10, -14); nube(x, "#a9b4d2", 0.84, 0.35); x.restore(); }),
  hollin: lienzo(256, 256, (x) => { nube(x, "#1c1826", 1.05); x.save(); x.translate(-10, -14); nube(x, "#4b4459", 0.8, 0.35); x.restore(); }),
  vapor: lienzo(256, 256, (x) => { nube(x, "#b9cdf0", 1.02); x.save(); x.translate(-8, -12); nube(x, "#ffffff", 0.84, 0.35); x.restore(); }),
  arena: lienzo(256, 256, (x) => { nube(x, "#a8793f", 1.02); x.save(); x.translate(-8, -12); nube(x, "#f0c07a", 0.84, 0.35); x.restore(); }),
  boom: lienzo(256, 256, (x) => { x.fillStyle = INK; estrella(x, 11, 126, 66); x.fillStyle = "#ef4a22"; estrella(x, 11, 116, 60); x.fillStyle = "#ffa524"; estrella(x, 11, 92, 46); x.fillStyle = "#fff3b0"; estrella(x, 11, 62, 30); }),
  gota: lienzo(128, 256, (x) => { x.fillStyle = "#dff4ff"; x.beginPath(); x.moveTo(64, 10); x.quadraticCurveTo(112, 170, 64, 246); x.quadraticCurveTo(16, 170, 64, 10); x.fill(); }),
  llama: lienzo(256, 256, (x) => { for (const [c, k] of [["#e2401b", 1], ["#ff9a24", 0.72], ["#fff0a0", 0.4]]) { x.fillStyle = c; x.beginPath(); const w = 78 * k, t = 250 - 236 * k; x.moveTo(128, t); x.bezierCurveTo(128 + w * 0.4, t + 60 * k, 128 + w * 1.4, 150, 128 + w, 200); x.bezierCurveTo(128 + w * 0.7, 252, 128 - w * 0.7, 252, 128 - w, 200); x.bezierCurveTo(128 - w * 1.3, 150, 128 - w * 0.2, t + 80 * k, 128, t); x.fill(); } }),
};
const halo = lienzo(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "#ffffff"); g.addColorStop(0.35, "rgba(255,255,255,.32)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); });

export function crearMundo(stage) {
  const { scene, renderer, grad, time } = stage, toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra });
  const lines = new Map();
  function contorno(w) { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `l${w}`; lines.set(w, m); } return lines.get(w); }
  const pon = (to, geo, mat, line = 0, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };
  // Lo de atrás gira con la cámara: la luna y el barco quedan bien puestos en teléfono parado y en pantalla ancha.
  const fondo = new THREE.Group(); scene.add(fondo);

  // ---------- Luz: la luna (fría, pareja) y el fuego (con sombras) ----------
  let fire, sea, sky, hemi; scene.traverse((o) => { if (o.isDirectionalLight) fire = o; if (o.isHemisphereLight) hemi = o; if (o.geometry?.parameters?.width === 560) sea = o; if (o.geometry?.parameters?.radius === 300) sky = o; });
  hemi.color.set("#9db8ff"); hemi.groundColor.set("#3b3a78"); hemi.intensity = 1.05;
  const moon = new THREE.DirectionalLight("#a9c4ff", 0.75); moon.position.set(-5, 7, 3); fondo.add(moon, moon.target);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; fire.castShadow = true; fire.shadow.mapSize.set(1024, 1024); fire.shadow.bias = -0.001; fire.shadow.normalBias = 0.04; Object.assign(fire.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 26 }); scene.add(fire.target); fire.target.position.set(0, 0.5, 0);
  const bulbs = [-0.55, 0, 0.55].map((s) => { const l = new THREE.PointLight("#ff9a3c", 0, 6, 1.1); l.userData.s = s; scene.add(l); return l; });

  // ---------- Cielo ----------
  const MOON = V(-0.15, 0.052, -0.985).normalize();
  sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: time, m: { value: MOON } }, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t;uniform vec3 m;varying vec3 d;${RUIDO}
    void main(){vec3 e=normalize(d);float y=clamp(e.y*1.7+.04,0.,1.);vec3 c=mix(vec3(.27,.30,.62),vec3(.055,.075,.26),pow(y,.6));c=mix(c,vec3(.62,.42,.66),exp(-abs(e.y)*13.)*.55);
    vec2 u=vec2(atan(e.x,-e.z)*22.,e.y*24.),i=floor(u),f=fract(u)-.5;float r=h2(i);vec2 o=vec2(h2(i+3.1),h2(i+7.7))*.6-.3;float st=smoothstep(.02+.07*fract(r*9.),0.,length(f-o))*step(.62,r)*(.6+.4*sin(t*(1.+r*2.)+r*40.));c+=vec3(.9,.95,1.)*st*smoothstep(.03,.16,e.y);
    float q=distance(e,m);c+=vec3(.42,.5,.85)*exp(-q*8.)*.85;float disc=smoothstep(.0535,.052,q);vec3 mc=vec3(1.,.97,.84);vec2 w=(e-m).xy*43.;mc-=vec3(.10,.10,.07)*(smoothstep(.62,.55,length(w-vec2(-.7,.5)))+smoothstep(.42,.36,length(w-vec2(.8,-.4)))+smoothstep(.3,.25,length(w-vec2(.5,1.))));c=mix(c,mc,disc);
    vec2 k=vec2(atan(e.x,-e.z)*4.+t*.008,e.y*17.);float n=no(k)*.6+no(k*2.1)*.3+no(k*4.3)*.1,cl=smoothstep(.55,.62,n)*smoothstep(.0,.07,e.y)*smoothstep(.5,.2,e.y);c=mix(c,mix(vec3(.24,.27,.56),vec3(.50,.54,.86),smoothstep(.58,.72,n)+exp(-q*4.)*.5),cl*.8);
    gl_FragColor=vec4(c,1.);${FIN}` });
  fondo.add(sky);

  // ---------- Mar: noche, camino de luna y espuma alrededor de la playita ----------
  sea.geometry.dispose(); sea.geometry = new THREE.CircleGeometry(290, 64).rotateX(-Math.PI / 2); sea.position.y = -0.34;
  const warm = { value: new THREE.Color("#ff9a3c") }, uTh = { value: 1 }, uLuz = { value: 0 };
  sea.material = new THREE.ShaderMaterial({ uniforms: { t: time, m: { value: V(MOON.x, 0, MOON.z).normalize() }, warm, uLuz }, vertexShader: "varying vec2 p;varying float q;void main(){p=position.xz;vec4 m=modelViewMatrix*vec4(position,1.);q=-m.z;gl_Position=projectionMatrix*m;}", fragmentShader: `uniform float t,uLuz;uniform vec3 m,warm;varying vec2 p;varying float q;${RUIDO}
    void main(){float r=length(p),a=atan(p.y,p.x),w=no(p*.22+t*.12);vec3 c=mix(vec3(.045,.10,.32),vec3(.10,.24,.52),w);float fade=1.-smoothstep(18.,120.,q);
    float l=smoothstep(.955,.99,sin(p.y*1.5+sin(p.x*.5+t*.5)*1.3+t*.7));c=mix(c,vec3(.32,.5,.86),l*.6*fade);
    float al=dot(p,m.xz),ac=abs(dot(p,vec2(-m.z,m.x))),wd=1.4+al*.10;float g=step(0.,al-4.)*smoothstep(wd,wd*.2,ac)*smoothstep(.50,.62,no(vec2(ac*.8/(1.+al*.03),al*2.6/(1.+al*.05)-t*1.2)+vec2(3.,0.))+(1.-smoothstep(0.,wd,ac))*.18);c=mix(c,vec3(1.,.95,.78),g*.85);
    float n=no(vec2(a*7.,t*.35))*.32+sin(t*.9)*.12,sh=smoothstep(${(ISLA + 1.5).toFixed(2)},${ISLA.toFixed(2)},r);c=mix(c,vec3(.17,.50,.66),sh*.8);
    float e1=smoothstep(.10,.05,abs(r-${(ISLA + 0.12).toFixed(2)}-n)),e2=smoothstep(.05,.02,abs(r-${(ISLA + 0.75).toFixed(2)}-n*1.6))*step(.42,no(vec2(a*11.,t*.2)));c=mix(c,vec3(.93,.97,1.),max(e1,e2*.8));c+=warm*uLuz*.10*smoothstep(${(ISLA + 5).toFixed(2)},${(ISLA - 1).toFixed(2)},r);
    c=mix(c,vec3(.36,.36,.68),smoothstep(60.,270.,q)*.8);gl_FragColor=vec4(c,1.);${FIN}` });
  fondo.add(sea);

  // ---------- Arena: la cuerda la va alumbrando por donde pasa ----------
  const grano = lienzo(1024, 1024, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(110,70,40,${0.05 + rnd() * 0.12})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 1 + rnd() * 3.4, 1 + rnd() * 1.6, rnd() * 3, 0, 7); x.fill(); } x.lineCap = "round"; for (let i = 0; i < 46; i++) { x.strokeStyle = `rgba(120,80,50,${0.08 + rnd() * 0.08})`; x.lineWidth = 3 + rnd() * 4; const a = rnd() * w, b = rnd() * h; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 40, b - 12 - rnd() * 14, a + 80 + rnd() * 50, b + rnd() * 8); x.stroke(); } });
  const sandMat = toon("#b39a8e", { map: grano });
  sandMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTh, uLuz, warm, t: time }); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <project_vertex>", "#include <project_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW;uniform float uTh,uLuz,t;uniform vec3 warm;${FORMA}${RUIDO}`).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float sx=clamp(vW.x/L,-1.,1.);vec3 c=cuerda(sx,uTh);vec3 k=c-vec3(vW.x,max(0.,vW.y),vW.z);k.y*=.72;float d=length(k)+(no(vW.xz*2.6+t*.7)-.5)*.16;
        float e=0.; for(int i=0;i<2;i++){vec3 h=vec3(i==0?-L:L,HY,0.)-vW;h.y*=.8;e=max(e,1.45-length(h));} d=min(d,1.7-e);
        float l=smoothstep(1.75,1.6,d)*.26+smoothstep(1.22,1.1,d)*.30+smoothstep(.72,.62,d)*.42+exp(-d*1.1)*.30;totalEmissiveRadiance+=warm*diffuseColor.rgb*l*uLuz*1.3; }`);
  };
  const dome = new THREE.CircleGeometry(ISLA + 0.5, 72, 0, Math.PI * 2), rings = 22, disc = new THREE.RingGeometry(0.001, ISLA + 0.5, 72, rings).rotateX(-Math.PI / 2); dome.dispose();
  { const p = disc.attributes.position, uv = disc.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), edge = ISLA + Math.sin(a * 3 + 1) * 0.16 + Math.sin(a * 5) * 0.1, k = Math.max(0, r - edge + 1.3) / 1.3; p.setY(i, -0.36 * k * k); uv.setXY(i, x / 7, z / 7); } disc.computeVertexNormals(); grano.wrapS = grano.wrapT = THREE.RepeatWrapping; }
  const sand = new THREE.Mesh(disc, sandMat); sand.receiveShadow = true; scene.add(sand);

  // ---------- Palmeras y la guirnalda de faroles ----------
  const leaf = (() => { const g = new THREE.PlaneGeometry(0.8, 2.7, 4, 9).translate(0, 1.35, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / 2.7, side = p.getX(i), x = side * Math.sin(Math.PI * Math.min(1, 0.1 + k * 0.9)) * (1 + (i % 2) * 0.12); p.setXYZ(i, x, Math.sin(k * 2.1) * 0.75 - k * k * 1.1 - Math.abs(x) * 0.55, -(0.1 + k * 2.2)); } g.computeVertexNormals(); return g; })();
  const palmas = [];
  function palma(x, z, lean, s) {
    const g = new THREE.Group(), top = V(lean, 5.1, 0); pon(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(0, -0.4, 0), V(lean * 0.1, 2.7, 0), top), 14, 0.2, 9), toon("#8a5d3c"), 0.04); const curve = new THREE.QuadraticBezierCurve3(V(0, -0.4, 0), V(lean * 0.1, 2.7, 0), top);
    pon(g, junta(many(7, (i) => { const at = curve.getPoint(0.12 + i * 0.12); return new THREE.TorusGeometry(0.205, 0.035, 6, 16).rotateX(Math.PI / 2).translate(at.x, at.y, at.z); })), toon("#6b4429"));
    const crown = new THREE.Group(); crown.position.copy(top); g.add(crown); for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(leaf, toon(i % 2 ? "#2f8f5b" : "#257a52", { side: THREE.DoubleSide })); l.castShadow = true; l.rotation.y = (i / 9) * 6.283 + 0.3; crown.add(l); const o = new THREE.Mesh(leaf, contorno(0.03)); l.add(o); }
    pon(g, junta([ball(0.2, lean + 0.2, 4.95, 0.18), ball(0.19, lean - 0.2, 4.93, 0.2), ball(0.18, lean, 4.9, -0.2)]), toon("#6d4226"), 0.025); g.position.set(x, 0, z); g.scale.setScalar(s); fondo.add(g); palmas.push({ crown, k: rnd() * 6 }); return top.clone().multiplyScalar(s).add(g.position);
  }
  const faroles = []; let guirnalda = null;
  function decora(wide) { // (se vuelve a colgar si la pantalla cambia de forma)
    if (guirnalda) return; guirnalda = new THREE.Group(); fondo.add(guirnalda);
    const a = palma(-4.5, -3.7, 0.7, 0.98), b = palma(4.6, -3.6, -0.7, 0.92); a.y -= 0.5; b.y -= 0.5; const c = new THREE.QuadraticBezierCurve3(a, V(0, 2.2, -4.4), b); pon(guirnalda, new THREE.TubeGeometry(c, 40, 0.022, 5), toon("#3a2a2c"), 0, false);
    const glow = new THREE.MeshBasicMaterial({ color: "#ffd98a" }), red = new THREE.MeshBasicMaterial({ color: "#ff8f5a" }), cap = toon("#4a2f2a");
    for (let i = 1; i < 10; i++) { const at = c.getPoint(i / 10), f = new THREE.Group(); f.position.copy(at); pon(f, ball(0.17, 0, -0.26, 0, 1, 1.15, 1), i % 2 ? glow : red, 0.022, false); pon(f, junta([cyl(0.07, 0.09, 0.06, 0, -0.05, 0), cyl(0.09, 0.07, 0.06, 0, -0.47, 0)]), cap, 0.012, false); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: "#ffb25a", transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending })); h.position.y = -0.26; h.scale.setScalar(1.25); f.add(h); guirnalda.add(f); faroles.push({ f, k: i }); }
  }
  decora();

  // ---------- El banquete: carne de hueso, barriles de sake y un cofre ----------
  { const barril = (x, z, s, ry = 0) => { const g = new THREE.Group(); pon(g, new THREE.LatheGeometry([[0, 0], [0.34, 0], [0.42, 0.25], [0.45, 0.5], [0.42, 0.75], [0.34, 1], [0.3, 1], [0.3, 0.94], [0, 0.94]].map(([a, b]) => new THREE.Vector2(a, b)), 18), toon("#a7652f", { side: THREE.DoubleSide }), 0.03); pon(g, junta([cyl(0.445, 0.43, 0.09, 0, 0.27, 0, 18), cyl(0.43, 0.445, 0.09, 0, 0.73, 0, 18)]), toon("#5b6480"), 0.015); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s); fondo.add(g); return g; };
    barril(-3.7, -4.55, 0.95); barril(-3, -5, 0.84); barril(3.75, -4.6, 0.92);
    const carne = (x, y, z, s, ry) => { const g = new THREE.Group(); pon(g, new THREE.SphereGeometry(0.36, 20, 16).scale(1.15, 0.88, 0.88), toon("#b5532c"), 0.028); pon(g, junta([cyl(0.075, 0.075, 1.35, 0, 0, 0).rotateZ(Math.PI / 2), ...[-1, 1].flatMap((k) => [ball(0.1, k * 0.7, 0.07, 0), ball(0.1, k * 0.7, -0.07, 0)])]), toon("#f7ecd2"), 0.022); g.position.set(x, y, z); g.rotation.set(0.1, ry, 0.16); g.scale.setScalar(s); fondo.add(g); };
    const plato = pon(fondo, junta([cyl(0.62, 0.42, 0.1, -2, 0.42, -5.05, 28)]), toon("#d8b36c"), 0.02); plato.receiveShadow = true; pon(fondo, cyl(0.5, 0.56, 0.4, -2, 0.18, -5.05, 20), toon("#7a4b2a"), 0.028); carne(-2.15, 0.74, -5, 0.78, 0.35); carne(-1.8, 0.7, -5.2, 0.62, -0.6);
    const cofre = new THREE.Group(); pon(cofre, new THREE.BoxGeometry(1, 0.5, 0.66).translate(0, 0.25, 0), toon("#8a4a28"), 0.03); const lid = pon(cofre, new THREE.CylinderGeometry(0.33, 0.33, 1, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, 0.33), toon("#9c552d", { side: THREE.DoubleSide }), 0.03); lid.position.set(0, 0.5, -0.33); lid.rotation.x = -1.0;
    pon(cofre, junta([-0.4, 0.4].map((x) => new THREE.BoxGeometry(0.1, 0.52, 0.7).translate(x, 0.25, 0)).concat([new THREE.BoxGeometry(0.18, 0.2, 0.06).translate(0, 0.4, 0.35)])), toon("#f0b63a"), 0.015); pon(cofre, junta(many(16, (i) => ball(0.13, -0.36 + (i % 6) * 0.145, 0.5 + rnd() * 0.12, -0.16 + Math.floor(i / 6) * 0.15, 1, 0.6, 1))), new THREE.MeshToonMaterial({ color: "#ffcf3f", gradientMap: grad, emissive: "#a86a08", emissiveIntensity: 0.5 }), 0.012); cofre.position.set(2.85, 0, -4.95); cofre.rotation.y = -0.3; fondo.add(cofre);
    pon(fondo, junta([[-5.3, 1.6, 0.36], [-5.05, 2.05, 0.22], [5.5, 0.9, 0.34], [5.2, 1.45, 0.2]].map(([x, z, r]) => new THREE.IcosahedronGeometry(r, 1).scale(1.25, 0.75, 1).translate(x, 0.02, z))), toon("#6d7299"), 0.03); }

  // ---------- El barco ballena, anclado bajo la luna ----------
  const barco = new THREE.Group(); barco.position.set(17, -0.4, -96); barco.rotation.y = -0.32; barco.scale.setScalar(1.12); fondo.add(barco);
  { const night = (c, e = 0.16) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad, emissive: c, emissiveIntensity: e, side: THREE.DoubleSide }), blanco = night("#cdd6f2", 0.24), madera = night("#6d5478"), vela = night("#c3c9ec", 0.26);
    const s = new THREE.Shape(); s.moveTo(-6.5, 2.4); s.quadraticCurveTo(-5.8, -0.6, -4, -1); s.lineTo(7.5, -1); s.quadraticCurveTo(9.4, 0.6, 9.8, 3.6); s.lineTo(7.4, 3.4); s.lineTo(7, 2.4); s.closePath(); pon(barco, new THREE.ExtrudeGeometry(s, { depth: 3.4, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.3, bevelSegments: 2 }).translate(0, 0, -1.7), madera, 0.09, false);
    pon(barco, new THREE.SphereGeometry(1, 28, 22).scale(3.1, 2.45, 2.5).translate(-7.1, 1.6, 0), blanco, 0.1, false); pon(barco, new THREE.SphereGeometry(1, 24, 16).scale(2.9, 0.9, 2.3).translate(-7.3, -0.35, 0), night("#9aa6d4", 0.2), 0.08, false); // cabeza de ballena
    pon(barco, junta([ball(0.24, -8.4, 2.1, 2.05), ball(0.24, -8.4, 2.1, -2.05)]), new THREE.MeshBasicMaterial({ color: INK })); pon(barco, tubo([V(-9.9, 0.7, 0.9), V(-8.8, 0.25, 2.1), V(-6.6, 0.35, 2.5), V(-4.9, 1, 1.9)], 0.07), new THREE.MeshBasicMaterial({ color: INK }));
    const sail = (x, y, w, h) => { const g = new THREE.PlaneGeometry(w, h, 10, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / w, b = p.getY(i) / h; p.setZ(i, (1 - (a * 2) ** 2) * 0.9 * (0.6 - b * 0.6)); p.setX(i, p.getX(i) * (1 - b * 0.16)); } g.computeVertexNormals(); const m = pon(barco, g, vela, 0.07, false); m.position.set(x, y, 0.3); return m; };
    pon(barco, junta([cyl(0.16, 0.24, 10.5, -1.6, 6.6, 0), cyl(0.18, 0.26, 12.5, 2.4, 7.6, 0), cyl(0.15, 0.22, 9, 6.2, 6, 0), new THREE.CylinderGeometry(0.1, 0.16, 5, 8).rotateZ(-1).translate(-3.9, 4.9, 0)]), madera, 0.05, false);
    sail(-1.6, 6, 3.4, 2.5); sail(-1.6, 9, 2.7, 2); const big = sail(2.4, 6.7, 4.2, 3); sail(2.4, 10.4, 3.3, 2.4); sail(6.2, 6, 3, 2.2); sail(6.2, 8.6, 2.4, 1.7);
    const bigote = new THREE.Shape(); bigote.moveTo(0, -0.15); bigote.quadraticCurveTo(0.7, -0.9, 1.35, 0.55); bigote.quadraticCurveTo(0.7, 0.05, 0, 0.3); bigote.quadraticCurveTo(-0.7, 0.05, -1.35, 0.55); bigote.quadraticCurveTo(-0.7, -0.9, 0, -0.15); const bm = new THREE.Mesh(new THREE.ShapeGeometry(bigote), new THREE.MeshBasicMaterial({ color: "#5b4b86", side: THREE.DoubleSide })); bm.position.set(0, -0.1, 0.98); big.add(bm);
    const ven = new THREE.MeshBasicMaterial({ color: "#ffcf73" }); pon(barco, junta(many(7, (i) => new THREE.CircleGeometry(0.24, 12).translate(-3 + i * 1.6, 0.8, 2.03))), ven, 0, false); for (const [x, y] of [[-4.2, 3.4], [2.4, 14], [9.3, 4.3]]) { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: "#ffb25a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(3.2); h.position.set(x, y, 0.6); barco.add(h); pon(barco, ball(0.26, x, y, 0.5), ven, 0.05, false); } }
  const lejos = (x, z, w, h, c) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), new THREE.MeshBasicMaterial({ color: c })); m.scale.set(w, h, w * 0.4); m.position.set(x, -1, z); fondo.add(m); }; lejos(-70, -190, 32, 13, "#3d4490"); lejos(-36, -200, 20, 7, "#474d9c"); lejos(82, -190, 40, 17, "#3a4189");

  // ---------- Las cajas de Ace y Sabo ----------
  const TX = L + 0.86, CAJA = 0.42; for (const s of [-1, 1]) { const g = new THREE.Group(); pon(g, new THREE.BoxGeometry(1.12, CAJA, 1.12).translate(0, CAJA / 2, 0), toon("#a9703f"), 0.03); pon(g, junta([0.05, CAJA - 0.05].flatMap((y) => [new THREE.BoxGeometry(1.17, 0.1, 1.17).translate(0, y, 0)])), toon("#7d4b28"), 0.015); g.position.set(s * TX, 0, 0); g.rotation.y = s * -0.25; scene.add(g); }

  // ---------- LA CUERDA ----------
  const col = many(4, () => new THREE.Color()), uni = (c, extra = {}) => ({ t: time, uTh, uV: { value: 0 }, uOn: { value: 1 }, c: { value: c }, ...extra }), uV = { value: 0 }, uOn = { value: 0 }, soga = new THREE.Group(); scene.add(soga);
  const share = (u) => ((u.uV = uV), (u.uOn = uOn), u);
  // 1) El alma: un tubo al rojo blanco
  { const S = 96, M = 8, pos = [], idx = []; for (let i = 0; i <= S; i++) for (let j = 0; j < M; j++) pos.push((i / S) * 2 - 1, (j / M) * 6.28319, 0); for (let i = 0; i < S; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M); idx.push(a, a + M, b, b, a + M, b + M); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: share(uni(col[2])), vertexShader: `uniform float uTh,t,uOn;${FORMA}void main(){float s=position.x;vec3 a=cuerda(s,uTh),b=cuerda(s+.004,uTh),T=normalize(b-a),N=normalize(vec3(0.,cos(uTh),sin(uTh))-T*dot(T,vec3(0.,cos(uTh),sin(uTh)))),B=cross(T,N);float r=(.042+.008*sin(s*46.+t*14.))*uOn;gl_Position=projectionMatrix*modelViewMatrix*vec4(a+(N*cos(position.y)+B*sin(position.y))*r,1.);}`, fragmentShader: `uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);${FIN}` })); m.frustumCulled = false; m.renderOrder = 4; soga.add(m); }
  // 2) Las llamas: tres capas de un solo tono, una sobre otra (como dibujo animado), que se estiran hacia atrás cuando corre
  const N = calm ? 60 : 96;
  const capa = (c, w, h, corte, order, ruido) => {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1, 1, 5).translate(0, 0.5, 0); g.index = q.index; g.setAttribute("position", q.attributes.position); g.instanceCount = N; g.setAttribute("s", new THREE.InstancedBufferAttribute(new Float32Array(many(N, (i) => (i / (N - 1)) * 2 - 1)), 1)); g.setAttribute("k", new THREE.InstancedBufferAttribute(new Float32Array(many(N, (i) => (i * 0.618) % 1)), 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, transparent: true, uniforms: share(uni(c, { z: { value: new THREE.Vector2(w, h) }, corte: { value: corte }, ruido: { value: ruido } })), vertexShader: `attribute float s,k;uniform float uTh,t,uV,uOn;uniform vec2 z;varying vec2 u;varying float vk;${FORMA}
      void main(){u=vec2(position.x*2.,position.y);vk=k;float f=.78+.22*sin(t*(9.+k*7.)+k*40.),punta=1.+.45*smoothstep(.86,1.,abs(s));vec3 a=cuerda(s,uTh),tr=cuerda(s,uTh-uV*.075*f)-a;float mv=length(tr);vec3 dir=vec3(0.,1.,0.)*(.36+.14*k)+tr*(1.15+.35*k);float len=(z.y*f*punta)*(.62+min(1.25,mv*1.15));dir=normalize(dir+vec3(sin(t*6.+k*30.)*.09,0.,0.));
      vec4 A=modelViewMatrix*vec4(a-dir*.05,1.),B=modelViewMatrix*vec4(a+dir*len,1.);vec2 d=B.xy-A.xy;float dl=length(d);vec2 n=dl>.0001?vec2(-d.y,d.x)/dl:vec2(1.,0.);vec4 q=mix(A,B,position.y);if(dl<z.x)q.xy+=(dl>.0001?d/dl:vec2(0.,1.))*(position.y-.35)*(z.x-dl);q.xy+=n*position.x*z.x*punta*uOn*(1.+sin(position.y*7.-t*13.+k*20.)*.12);q.z+=.02;gl_Position=projectionMatrix*q;if(uOn<.02)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: `uniform vec3 c;uniform float t,corte,ruido;varying vec2 u;varying float vk;${RUIDO}void main(){float y=u.y,x=abs(u.x),w=(y<.24?sqrt(max(0.,1.-pow((.24-y)/.24,2.))):pow(1.-(y-.24)/.76,.8));float n=no(vec2(u.x*2.2+vk*30.,y*3.4-t*5.5+vk*17.));float a=w-x+(n-.5)*ruido*smoothstep(.12,.8,y);if(a<corte)discard;gl_FragColor=vec4(c,1.);${FIN}` })); m.frustumCulled = false; m.renderOrder = order; soga.add(m); return m;
  };
  // 3) El resplandor y la estela que deja al girar
  const g3 = new THREE.PlaneGeometry(2, 1, 80, 14).translate(0, 0.5, 0), estela = new THREE.Mesh(g3, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: share(uni(col[1])), vertexShader: `uniform float uTh,uV,uOn;varying vec2 u;varying float f;${FORMA}void main(){u=position.xy;float w=min(1.5,uV*.17);f=smoothstep(.12,.6,w)*uOn;gl_Position=projectionMatrix*modelViewMatrix*vec4(cuerda(position.x,uTh-position.y*w),1.);}`, fragmentShader: `uniform vec3 c;uniform float t;varying vec2 u;varying float f;${RUIDO}void main(){float n=no(vec2(u.x*26.,u.y*2.-t*2.));float a=pow(1.-u.y,1.7)*(.30+.7*smoothstep(.42,.75,n))*smoothstep(1.,.9,abs(u.x))*f*.46;gl_FragColor=vec4(c*a,1.);${FIN}` })); estela.frustumCulled = false; estela.renderOrder = 1; soga.add(estela);
  { const g = new THREE.PlaneGeometry(2, 2, 90, 1), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: share(uni(col[0])), vertexShader: `uniform float uTh,uOn;varying float v;varying float s;${FORMA}void main(){s=position.x;v=position.y;vec4 A=modelViewMatrix*vec4(cuerda(s,uTh),1.),B=modelViewMatrix*vec4(cuerda(s+.01,uTh),1.);vec2 d=normalize(B.xy-A.xy+vec2(.00001,0.));A.xy+=vec2(-d.y,d.x)*v*.55*uOn;gl_Position=projectionMatrix*A;}`, fragmentShader: `uniform vec3 c;varying float v;varying float s;void main(){float a=pow(1.-abs(v),2.2)*.42*smoothstep(1.,.86,abs(s));gl_FragColor=vec4(c*a,1.);${FIN}` })); m.frustumCulled = false; m.renderOrder = 0; soga.add(m); }
  capa(col[0], 0.25, 0.34, 0.02, 2, 0.75); capa(col[1], 0.19, 0.22, 0.03, 3, 0.7); capa(col[2], 0.12, 0.11, -0.04, 5, 0.36); // delgada: lo que se ve es lo que quema
  // 4) La bola de fuego en cada punta
  const bolas = [-1, 1].map(() => { const g = new THREE.Group(), geo = new THREE.IcosahedronGeometry(1, 5); [[0, 0.3, 6], [1, 0.235, 7], [2, 0.15, 8]].forEach(([i, r, o]) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ depthWrite: i === 0, uniforms: { t: time, c: { value: col[i] }, r: { value: r } }, vertexShader: `uniform float t,r;${RUIDO}void main(){vec3 p=position;float up=smoothstep(-.2,1.,p.y),n=no(vec2(atan(p.x,p.z)*2.,p.y*2.-t*5.));p*=1.+n*.35;p.y+=up*up*(.9+n*1.1);p.xz*=1.-up*.45;gl_Position=projectionMatrix*modelViewMatrix*vec4(p*r,1.);gl_Position.z-=${(i * 0.004).toFixed(3)}*gl_Position.w;}`, fragmentShader: `uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);${FIN}` })); m.renderOrder = o; g.add(m); }); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(2.4); g.add(h); g.userData.h = h; scene.add(g); return g; });
  const mangos = [-1, 1].map(() => { const m = pon(scene, cyl(0.05, 0.062, 1, 0, 0, 0, 10), toon("#6b4028"), 0.022); return m; }), up = V(0, 1), aim = V(), mid = V();

  let calor = 0, last = 0, luzF = 0;
  /** Cada cuadro: ángulo, velocidad (rad/s), qué tan prendida va (0–1) y qué tan caliente (0 = naranja … 3 = azul). */
  function cuerda({ th, vel, on, heat, manos, fiesta = 0 }, dt, ms) {
    hemi.intensity += ((fiesta ? 1.45 : 1.05) - hemi.intensity) * Math.min(1, dt * 3); moon.intensity = 0.75 + (hemi.intensity - 1.05) * 0.9;
    uTh.value = th; uV.value = calm ? Math.min(vel, 3) : vel; uOn.value = on; calor += (heat - calor) * Math.min(1, dt * 3); const i = Math.min(2, Math.floor(calor)), f = calor - i; for (let k = 0; k < 4; k++) col[k].copy(FUEGO[i][k]).lerp(FUEGO[i + 1][k], f); warm.value.copy(col[3]);
    const fl = 0.93 + Math.sin(ms / 47) * 0.04 + Math.sin(ms / 23) * 0.03; uLuz.value = (0.25 + on * 0.75) * fl;
    for (const l of bulbs) { punto(l.userData.s, th, l.position); l.position.y = Math.max(0.35, l.position.y); l.color.copy(col[3]); l.intensity = 5.2 * on * fl; }
    // La sombra gira con la cuerda y se borra cuando va por el suelo
    punto(0, th, mid); const h = Math.max(0, Math.min(1, (mid.y - 0.75) / 1.1)); fire.position.set(0.8, 0.5 + Math.max(2.4, (mid.y - 0.4) * 5), mid.z * 5.4); fire.color.copy(col[3]); fire.intensity = 1.9 * on * fl * h * h * (3 - 2 * h);
    luzF += ((fiesta ? 1 : 0) - luzF) * Math.min(1, dt * 2.5); if (luzF > 0.02) { fire.position.set(3, 7, 7.5).applyAxisAngle(up, fondo.rotation.y); fire.color.set("#ffc98a"); fire.intensity = 2.5 * luzF; }
    bolas.forEach((b, j) => { punto(j ? 1 : -1, th, b.position); const z = (0.55 + on * 0.25) * fl; b.scale.setScalar(z); b.userData.h.material.color.copy(col[3]); const hand = manos[j]; if (hand) { aim.copy(b.position).sub(hand); const len = aim.length(); mangos[j].position.copy(hand).addScaledVector(aim, 0.42); mangos[j].scale.set(1, len * 1.15, 1); mangos[j].quaternion.setFromUnitVectors(up, aim.normalize()); } });
    // Chispas que se le van cayendo
    if (on > 0.5 && !calm && ms - last > 42) { last = ms; const s = azar(0.95); punto(s, th, mid); stage.brillos(mid, vel > 6 ? 2 : 1, ["#ffb13a", "#ffe58a", "#ff6a2a"].map((c, k) => (calor > 2.2 ? ["#6fd0ff", "#e6fbff", "#3f7bff"][k] : c)), { up: 1.4, spread: 0.7, size: 0.13, life: 0.8, grav: 1.2 }); }
  }

  // ---------- Dibujos que saltan ----------
  const sprites = [], libre = () => { let s = sprites.find((q) => !q.visible); if (!s) { if (sprites.length > 140) return null; s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); s.visible = false; sprites.push(s); scene.add(s); } return s; };
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, color = "#ffffff", v = null, alpha = 1, ancho = 1, detras = true, espera = 0, cae = 0 } = {}) {
    const s = libre(); if (!s) return; const map = DIBUJOS[name]; if (s.material.map !== map) { s.material.map = map; s.material.needsUpdate = true; } s.material.color.set(color); s.material.rotation = giro; s.material.depthTest = detras; s.renderOrder = detras ? 9 : 12; s.position.copy(at); s.scale.setScalar(0.001); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v, alpha, ancho, espera, cae };
  }
  const humo = (at, n, { size = 0.8, color = "humo", up: u = 0.7, spread = 0.7, vida = 0.8, cerca = 0.2, alpha = 0.92 } = {}) => { if (calm) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) dibujo(color, at.clone().add(V(azar(cerca), azar(cerca * 0.6), azar(cerca))), { de: size * 0.45, a: size * (0.9 + Math.random() * 0.7), vida: vida * (0.6 + Math.random() * 0.7), gira: azar(1.2), v: V(azar(spread), u * (0.4 + Math.random()), azar(spread) * 0.6), alpha }); };
  /** Cayó al agua: corona de gotas, aros y vapor (venía ardiendo). */
  function chapuzon(at) { for (let i = 0; i < (calm ? 7 : 16); i++) { const a = (i / 16) * 6.283, sp = 1.1 + Math.random() * 0.9; dibujo("gota", at, { de: 0.34, a: 0.12, vida: 0.7, giro: -Math.cos(a) * 0.5, v: V(Math.cos(a) * sp, 3 + Math.random() * 2.2, Math.sin(a) * sp), cae: 9, ancho: 0.45 }); } humo(at.clone().add(V(0, 0.4, 0)), 7, { size: 1.2, color: "vapor", up: 1.7, spread: 0.9, vida: 1.3, cerca: 0.35 }); ondas.push({ m: onda(at), k: 0 }, { m: onda(at), k: -0.22 }); }
  const ondas = [], aroG = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), onda = (at) => { const m = new THREE.Mesh(aroG, new THREE.MeshBasicMaterial({ color: "#dff1ff", transparent: true, depthWrite: false })); m.position.set(at.x, -0.31, at.z); m.scale.setScalar(0.01); scene.add(m); return m; };

  function mueve(dt, ms) {
    const s = ms / 1000; barco.position.y = -0.4 + Math.sin(s * 0.7) * 0.16; barco.rotation.z = Math.sin(s * 0.55) * 0.012; for (const p of palmas) p.crown.rotation.set(Math.sin(s * 1.1 + p.k) * 0.035, 0, Math.sin(s * 0.8 + p.k) * 0.04); for (const q of faroles) q.f.rotation.z = Math.sin(s * 1.5 + q.k * 0.7) * 0.09;
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.espera -= dt) > 0) continue; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const k = 1 - u.vida / u.todo, e = 1 - (1 - k) ** 3, z = u.de + (u.a - u.de) * e; q.scale.set(z * u.ancho, z, 1); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5); if (u.v) { u.v.y -= u.cae * dt; q.position.addScaledVector(u.v, dt); } }
    for (let i = ondas.length - 1; i >= 0; i--) { const o = ondas[i]; o.k += dt / 1.1; if (o.k >= 1) { scene.remove(o.m); o.m.material.dispose(); ondas.splice(i, 1); } else if (o.k > 0) { o.m.scale.setScalar(0.3 + o.k * 1.5); o.m.material.opacity = 0.85 * (1 - o.k); } }
  }
  return { dibujos: DIBUJOS, fondo, cuerda, dibujo, humo, chapuzon, mueve, contorno, TX, CAJA, get calor() { return calor; } };
}
