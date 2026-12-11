/**
 * Sandbox local del live: fila de compras de prueba SIN tocar el stream real.
 *
 * Se prende con `LIVE_SANDBOX=1` en `.env.local` y SOLO corre en `next dev`
 * (nunca en producción ni en Vercel). Con el sandbox prendido:
 *   · el "live actual" es `sandbox-local` (no existe en LiveStreamLive, así que
 *     producción jamás lo elige): la fila solo ve las órdenes de prueba;
 *   · el overlay usa otro token (`<LIVE_OVERLAY_TOKEN>-sandbox`): el overlay real
 *     del stream no cambia aunque juegues con contadores, break o duelo.
 * Las órdenes de prueba se crean y borran desde el Live Desk (/api/admin/live-sandbox).
 */

export const LIVE_SANDBOX_LIVE_ID = "sandbox-local";

export const isLiveSandbox = () =>
  process.env.LIVE_SANDBOX === "1" && process.env.NODE_ENV !== "production" && !process.env.VERCEL;

/** El live de la fila en el sandbox (o null si está apagado). */
export const sandboxLiveId = () => (isLiveSandbox() ? LIVE_SANDBOX_LIVE_ID : null);
