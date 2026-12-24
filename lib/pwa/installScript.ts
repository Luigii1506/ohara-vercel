/**
 * Script de <head> para «Instalar la app» (sin "use client": lo importa app/layout.tsx, que es del servidor).
 * Guarda `beforeinstallprompt` aunque llegue antes de que cargue React (sale UNA vez por carga) y apunta la
 * instalación (`appinstalled`). Lo recoge lib/pwa/installStore.ts.
 */
export const INSTALL_MEMORY_KEY = "ohara-pwa-install";

/** Va en <head>, antes de todo (app/layout.tsx). */
export const PWA_INSTALL_SCRIPT = `(function(){try{window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__ohInstallPrompt=e;window.dispatchEvent(new Event('oh-install-ready'));});window.addEventListener('appinstalled',function(){window.__ohInstallPrompt=null;try{var k='${INSTALL_MEMORY_KEY}',m=JSON.parse(localStorage.getItem(k)||'{}');m.installedAt=Date.now();localStorage.setItem(k,JSON.stringify(m));}catch(_){}window.dispatchEvent(new Event('oh-installed'));});}catch(_){}})();`;
