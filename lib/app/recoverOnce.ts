/**
 * Recuperarse solo de un «Application error» (dueño 2026-12-22: «después de los cambios en perfil, al entrar tronó; al
 * refrescar ya no»). Casi siempre es un deploy nuevo: la pestaña tenía la versión anterior y pide archivos que ya no
 * existen; recargar trae la nueva y funciona. Recarga UNA vez por minuto (sessionStorage) para nunca quedar en un ciclo
 * si el error es de verdad; solo en producción (en local se quiere ver el error).
 */
const KEY = "ohara-error-reload";
const WINDOW_MS = 60_000;

export function reloadOnceAfterError(): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  try {
    const last = Number(window.sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < WINDOW_MS) return false;
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}
