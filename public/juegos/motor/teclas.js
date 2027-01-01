// En computadora cada botón dice con qué tecla se aprieta (en el teléfono, nada). `pares` = [[botón o selector, "Espacio", "Space"], …]. Si la tecla se llama igual en los dos idiomas, basta una.
/** ¿Se juega con ratón y teclado? */
export const conTeclado = matchMedia("(hover:hover) and (pointer:fine)").matches;
export function ponTeclas(T, pares) {
  if (!conTeclado) return; if (!document.getElementById("css-teclas")) { const s = document.createElement("style"); s.id = "css-teclas"; s.textContent = `[data-tecla]::after{content:attr(data-tecla);position:absolute;right:9px;top:8px;padding:1px 9px;border-radius:7px;background:#10182ac7;color:#fff;font:800 15px/1.5 "Plus Jakarta Sans",sans-serif;letter-spacing:0;text-shadow:none;-webkit-text-stroke:0;pointer-events:none}.ver [data-tecla]::after{display:none}`; document.head.append(s); }
  for (const [q, es, en = es] of pares) for (const b of typeof q === "string" ? document.querySelectorAll(q) : [q]) { b.dataset.tecla = T(es, en); if (getComputedStyle(b).position === "static") b.style.position = "relative"; }
}
