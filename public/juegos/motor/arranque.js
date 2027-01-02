// Que el juego SIEMPRE abra (dueño 2027-01-01). Va en cada index.html ANTES del juego y no depende de nada: si algo no bajó, vuelve a intentar solo; si de plano no se puede, deja un botón.
// Es un <script> normal, no un módulo: tiene que correr aunque lo demás falle. Al publicar, scripts/juegos-build.mjs lo mete dentro de la página.
(() => {
  // Link directo en un teléfono, en los juegos que cada quien puede girar (`LIBRES` de ./acostado.js): se abre adentro de acostado.html, que lo gira sin volver a cargarlo.
  if (/^\/juegos\/(marineford)\//.test(location.pathname) && parent === window && matchMedia("(pointer: coarse)").matches && !/[#&](obs|ver)=/.test(location.hash)) return location.replace(`/juegos/motor/acostado.html#${location.pathname}${location.hash}`);
  const obs = /[#&]obs=/.test(location.hash), es = (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? navigator.language ?? "es").toLowerCase().startsWith("es"), T = (a, b) => (obs || es ? a : b);
  const LLAVE = "ohara-juego-intentos", VECES = 3, $ = (id) => document.getElementById(id);
  let listo = false, yendo = false;
  const lee = () => { try { const v = JSON.parse(sessionStorage.getItem(LLAVE)); return v?.de === location.pathname && Date.now() - v.at < 120_000 ? v.n : 0; } catch { return VECES; } };
  const recarga = () => { if (!yendo) { yendo = true; location.reload(); } };
  /** Abre la página otra vez, cada vez más despacio y solo con internet. false = ya lo intentó varias veces: toca decírselo a la persona. */
  const otraVez = () => {
    if (yendo) return true; const n = lee(); if (n >= VECES) return false;
    try { sessionStorage.setItem(LLAVE, JSON.stringify({ de: location.pathname, n: n + 1, at: Date.now() })); } catch { return false; }
    const va = () => setTimeout(recarga, 500 * 2 ** n);
    if (navigator.onLine === false) addEventListener("online", va, { once: true }); else va();
    if ($("lt")) $("lt").textContent = navigator.onLine === false ? T("Sin internet. En cuanto regrese, entras solo.", "You’re offline. You’ll get in as soon as it’s back.") : T("Un momento, volviendo a intentar…", "One moment, trying again…");
    return true;
  };
  /** «Volver a intentar», debajo del mensaje. */
  const boton = () => {
    if (obs || $("otravez") || !$("lt")) return;
    const b = document.createElement("button"); b.id = "otravez"; b.type = "button"; b.textContent = T("Volver a intentar", "Try again"); b.onclick = recarga;
    b.style.cssText = "display:block;margin:4px auto 0;min-height:56px;padding:13px 28px;border:0;border-radius:15px;background:linear-gradient(#ffd466,#f7b02a);color:#14110f;font:400 22px/1.2 'Lilita One','Arial Black',sans-serif;cursor:pointer";
    $("lt").after(b);
  };
  const falla = () => { if (listo || otraVez()) return; if ($("lt")) $("lt").textContent = T("El juego no cargó. Revisa tu internet y vuelve a intentar.", "The game didn’t load. Check your connection and try again."); if ($("bar")) $("bar").hidden = true; if ($("back")) $("back").hidden = obs; boton(); };
  // Un archivo del juego no bajó: el navegador ya no lo vuelve a pedir en esta página.
  document.addEventListener("error", (e) => { if (e.target?.tagName === "SCRIPT") falla(); }, true);
  // Tronó antes de empezar (un teléfono sin memoria para el 3D, por ejemplo): si no avanza, se intenta otra vez.
  let tope = 20_000, quieto = 0, antes = "";
  addEventListener("error", (e) => { if (e.target === window && !listo) tope = Math.min(tope, 3000); });
  const reloj = setInterval(() => {
    const load = $("load"), bar = $("bar"); if (!load) return; // todavía se está leyendo la página
    if (load.classList.contains("bye")) { listo = true; clearInterval(reloj); $("otravez")?.remove(); try { sessionStorage.removeItem(LLAVE); } catch { /* sin permiso para guardar */ } return; }
    if (yendo || bar?.hidden || document.hidden) return; // ya se lo dijo el juego, o está viendo otra cosa
    const ahora = `${bar?.firstElementChild?.style.width}${$("lt")?.textContent}`; if (ahora !== antes) { antes = ahora; quieto = 0; return; }
    if ((quieto += 500) < tope) return;
    quieto = 0; if (tope === 3000) return falla();
    if ($("otravez")) return; $("lt").textContent = T("Tu internet va lento. Sigue bajando…", "Your connection is slow. Still loading…"); antes = `${bar?.firstElementChild?.style.width}${$("lt").textContent}`; boton();
  }, 500);
  // El teléfono le quitó el 3D al juego (pasa al regresar de otra app): casi siempre vuelve solo; si no, se abre de nuevo en lugar de quedarse en negro.
  let perdido = 0;
  document.addEventListener("webglcontextlost", () => { clearTimeout(perdido); if (globalThis.arranque.descansa) return; // lo soltó a propósito (el tablero de La ruta, mientras se juega otro juego encima)
    const ve = () => { perdido = setTimeout(() => (document.hidden ? ve() : otraVez()), 4000); }; ve(); }, true);
  document.addEventListener("webglcontextrestored", () => clearTimeout(perdido), true);
  globalThis.arranque = { otraVez, boton };
})();
