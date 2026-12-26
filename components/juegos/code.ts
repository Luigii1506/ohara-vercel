import { normalizeCode } from "@/lib/chests/rules";

/**
 * El código de quien juega sin cuenta, recordado en este navegador: así el ícono de juego de arriba y /juegos ya saben quién es. Uno solo
 * le sirve todo el live, aunque tenga más fichas (`playOfCode`).
 */
const KEY = "ohara-juego-codigo";
const CHANGED = "ohara-juego-codigo";

export function savedCode() {
  try {
    return normalizeCode(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
function save(code: string | null) {
  try {
    if (code) localStorage.setItem(KEY, code);
    else localStorage.removeItem(KEY);
  } catch {
    // Navegación privada: solo no se recuerda.
  }
  window.dispatchEvent(new Event(CHANGED));
}
export const rememberCode = (code: string) => void (savedCode() !== code && save(code));
/** Ya no sirve. Solo si es ese: pudo haber puesto otro. */
export const forgetCode = (code: string) => void (savedCode() === normalizeCode(code) && save(null));

export function onCodeChange(run: () => void) {
  window.addEventListener(CHANGED, run);
  window.addEventListener("storage", run);
  return () => {
    window.removeEventListener(CHANGED, run);
    window.removeEventListener("storage", run);
  };
}
