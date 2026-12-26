/**
 * Instalar Ohara como app (PWA; dueño 2026-12-23: «las mejores prácticas… un modal que aparezca y desaparezca bien y
 * un lugar donde siempre se pueda descargar, iPhone y Android»). Puro: qué teléfono/navegador es (cada uno se instala
 * distinto) y CUÁNDO puede salir solo el aviso. La parte del navegador está en lib/pwa/installStore.ts.
 */

/** Cómo se instala en este navegador. */
export type InstallPlatform =
  /** iPhone/iPad en Safari: Compartir → «Agregar a inicio». */
  | "ios-safari"
  /** iPhone/iPad en Chrome, Edge o Firefox (iOS 16.4+ también deja agregar a inicio, desde su botón Compartir). */
  | "ios-browser"
  /** Navegador dentro de Instagram, TikTok, Facebook…: ahí NO se puede instalar, hay que abrirla en el navegador. */
  | "in-app"
  /** Android (Chrome, Samsung, Edge, Firefox…): botón «Instalar» si el navegador lo ofrece; si no, desde su menú. */
  | "android"
  /** Computadora con Chrome / Edge / Opera / Brave: botón «Instalar» o el ícono de la barra de direcciones. */
  | "desktop-chromium"
  /** Mac con Safari 17+: Archivo → Agregar al Dock. */
  | "desktop-safari"
  /** Firefox de computadora: no instala apps. */
  | "desktop-other";

export type AndroidBrowser = "chrome" | "samsung" | "firefox" | "edge" | "other";
export type InAppName = "Instagram" | "TikTok" | "Facebook" | "Messenger" | "Snapchat" | "LINE" | "X" | null;

export type DeviceInfo = {
  platform: InstallPlatform;
  /** Celular o tablet (táctil). El aviso solo sale SOLO en estos. */
  mobile: boolean;
  ios: boolean;
  androidBrowser: AndroidBrowser;
  inApp: InAppName;
};

/** `ua` = navigator.userAgent · `touchMac` = iPadOS se presenta como Mac (maxTouchPoints > 1). */
export function detectDevice(ua: string, touchMac = false): DeviceInfo {
  const inApp: InAppName = /Instagram/i.test(ua)
    ? "Instagram"
    : /musical_ly|BytedanceWebview|TikTok|Trill/i.test(ua)
      ? "TikTok"
      : /FBAN\/Messenger|MessengerForiOS|FB_IAB\/Orca/i.test(ua)
        ? "Messenger"
        : /FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)
          ? "Facebook"
          : /Snapchat/i.test(ua)
            ? "Snapchat"
            : /\bLine\//i.test(ua)
              ? "LINE"
              : /Twitter/i.test(ua)
                ? "X"
                : null;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (touchMac && /Macintosh/i.test(ua));
  const android = /Android/i.test(ua);
  const androidBrowser: AndroidBrowser = !android
    ? "other"
    : /SamsungBrowser/i.test(ua)
      ? "samsung"
      : /Firefox/i.test(ua)
        ? "firefox"
        : /EdgA/i.test(ua)
          ? "edge"
          : /Chrome/i.test(ua)
            ? "chrome"
            : "other";
  // WebView de Android sin nombre conocido («; wv)»): tampoco instala.
  const androidWebView = android && /; wv\)/.test(ua);
  const mobile = ios || android || /Mobile|Tablet/i.test(ua);

  let platform: InstallPlatform;
  if (inApp || androidWebView) platform = "in-app";
  else if (ios) platform = /CriOS|EdgiOS|FxiOS|OPiOS/i.test(ua) ? "ios-browser" : "ios-safari";
  else if (android) platform = "android";
  else if (/Firefox/i.test(ua)) platform = "desktop-other";
  else if (/Chrome|Chromium|Edg\//i.test(ua)) platform = "desktop-chromium";
  else if (/Safari/i.test(ua) && /Macintosh/i.test(ua)) platform = "desktop-safari";
  else platform = "desktop-other";

  return { platform, mobile, ios, androidBrowser, inApp };
}

/* ─────────────── Cuándo sale solo el aviso ─────────────── */

/** Lo que el navegador recuerda (localStorage). */
export type InstallMemory = {
  /** Sesiones (pestañas nuevas) en las que ha entrado. */
  sessions: number;
  /** «Ahora no» (o cerrar) del aviso que salió solo. */
  dismissals: number;
  lastDismissAt: number | null;
  /** Cuándo salió solo por última vez. */
  lastShownAt: number | null;
  /** La instaló (evento `appinstalled` o se abrió como app). */
  installedAt: number | null;
};

export const emptyMemory = (): InstallMemory => ({ sessions: 0, dismissals: 0, lastDismissAt: null, lastShownAt: null, installedAt: null });

export function parseMemory(raw: string | null): InstallMemory {
  if (!raw) return emptyMemory();
  try {
    const r = JSON.parse(raw) as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return {
      sessions: num(r.sessions) ?? 0,
      dismissals: num(r.dismissals) ?? 0,
      lastDismissAt: num(r.lastDismissAt),
      lastShownAt: num(r.lastShownAt),
      installedAt: num(r.installedAt),
    };
  } catch {
    return emptyMemory();
  }
}

const DAY = 24 * 60 * 60 * 1000;
/** Tras el 1.er «Ahora no» espera 7 días; tras el 2.º, 30; al 3.º ya no sale solo (sigue en el menú y en /app). */
export const DISMISS_COOLDOWN_DAYS = [7, 30] as const;
export const MAX_AUTO_DISMISSALS = 3;
/** Tiempo en la página antes de ofrecerla: primera visita (más) y visitas que regresan (menos). */
export const FIRST_SESSION_WAIT_MS = 60_000;
export const RETURN_SESSION_WAIT_MS = 20_000;
/** En la primera visita además tiene que haber visto al menos estas páginas. */
export const FIRST_SESSION_MIN_PAGES = 3;

/** Donde el aviso NUNCA sale solo: pago, envío, login, herramientas del dueño, el overlay y la propia página /app. */
const QUIET_PREFIXES = ["/pago", "/envio", "/juegos", "/login", "/studio", "/admin", "/overlay", "/seller", "/user-store", "/share", "/app", "/unauthorized"];
export const isQuietPath = (pathname: string) => QUIET_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export type AutoPromptInput = {
  memory: InstallMemory;
  device: DeviceInfo;
  /** Ya abierta como app. */
  standalone: boolean;
  pathname: string;
  /** Tiempo en el sitio en esta sesión y páginas vistas. */
  activeMs: number;
  pagesThisSession: number;
  /** Ya salió (o se abrió a mano) en esta sesión. */
  shownThisSession: boolean;
  /** El navegador ofrece instalar con un toque (`beforeinstallprompt`). */
  canPrompt: boolean;
  now: number;
};

export type AutoPromptDecision = { show: true } | { show: false; reason: string; retry: boolean };

/**
 * ¿Sale SOLO el aviso ahora? Reglas (web.dev / Chrome «patterns for promoting PWA installation»): nunca al entrar,
 * solo tras interés real, una vez por sesión, nunca en el pago ni encima de otra ventana, y si dice «Ahora no» se
 * respeta (cada vez más tiempo; al tercero, solo desde el menú). En computadora no sale solo: ahí está el ícono del
 * navegador y la opción del menú.
 */
export function shouldAutoPrompt(input: AutoPromptInput): AutoPromptDecision {
  const { memory, device, standalone, now } = input;
  if (standalone || memory.installedAt) return { show: false, reason: "installed", retry: false };
  if (!device.mobile) return { show: false, reason: "desktop", retry: false };
  if (input.shownThisSession) return { show: false, reason: "session", retry: false };
  if (memory.dismissals >= MAX_AUTO_DISMISSALS) return { show: false, reason: "dismissed-for-good", retry: false };
  if (memory.dismissals > 0 && memory.lastDismissAt != null) {
    const days = DISMISS_COOLDOWN_DAYS[Math.min(memory.dismissals, DISMISS_COOLDOWN_DAYS.length) - 1];
    if (now - memory.lastDismissAt < days * DAY) return { show: false, reason: "cooldown", retry: false };
  }
  // Android con Chrome/Edge/Samsung sin el botón del navegador = casi siempre ya la tiene (o el navegador aún no la
  // ofrece): ahí no se molesta. Firefox y otros nunca lo ofrecen: esos sí ven los pasos.
  if (device.platform === "android" && !input.canPrompt && ["chrome", "edge", "samsung"].includes(device.androidBrowser)) {
    return { show: false, reason: "no-native-prompt", retry: true };
  }
  if (isQuietPath(input.pathname)) return { show: false, reason: "quiet-path", retry: true };
  const returning = memory.sessions >= 2;
  if (returning) {
    if (input.activeMs < RETURN_SESSION_WAIT_MS) return { show: false, reason: "too-soon", retry: true };
  } else if (input.activeMs < FIRST_SESSION_WAIT_MS || input.pagesThisSession < FIRST_SESSION_MIN_PAGES) {
    return { show: false, reason: "not-engaged", retry: true };
  }
  return { show: true };
}
