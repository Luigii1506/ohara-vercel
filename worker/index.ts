/**
 * Código propio del service worker (lo junta @ducanh2912/next-pwa: compila esto a public/worker-<hash>.js y el sw.js
 * lo importa). Solo notificaciones push (lib/push/, dueño 2026-12-24): pintarlas, abrir la página al tocarlas y
 * renovar la suscripción si el navegador la cambia. Nada de caché aquí (eso es runtimeCaching de next.config.mjs).
 *
 * Tipos propios mínimos: el proyecto compila con la librería "dom" y la de "webworker" choca con ella.
 */

type Payload = { title?: string; body?: string; url?: string; image?: string | null; tag?: string; c?: number; s?: number; k?: string };

type WindowClientLike = { url: string; focus: () => Promise<unknown>; navigate?: (url: string) => Promise<unknown> };
type PushEventLike = Event & { data: { json: () => unknown; text: () => string } | null; waitUntil: (p: Promise<unknown>) => void };
type ClickEventLike = Event & {
  notification: { close: () => void; data?: { url?: string; c?: number; s?: number; k?: string } };
  waitUntil: (p: Promise<unknown>) => void;
};
type SubscriptionLike = { endpoint: string; options?: { applicationServerKey?: ArrayBuffer | null }; toJSON: () => unknown };
type ChangeEventLike = Event & {
  oldSubscription?: SubscriptionLike | null;
  newSubscription?: SubscriptionLike | null;
  waitUntil: (p: Promise<unknown>) => void;
};
type SwScope = {
  location: Location;
  registration: {
    showNotification: (title: string, options: Record<string, unknown>) => Promise<void>;
    pushManager: { subscribe: (options: { userVisibleOnly: boolean; applicationServerKey: ArrayBuffer }) => Promise<SubscriptionLike> };
  };
  clients: {
    matchAll: (options: { type: "window"; includeUncontrolled: boolean }) => Promise<WindowClientLike[]>;
    openWindow: (url: string) => Promise<unknown>;
  };
  addEventListener: (type: string, listener: (event: never) => void) => void;
};

const sw = self as unknown as SwScope;

const report = (path: string, body: Record<string, unknown>) =>
  fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => undefined);

sw.addEventListener("push", (event: PushEventLike) => {
  let data: Payload = {};
  try {
    data = (event.data?.json() as Payload) ?? {};
  } catch {
    data = { body: event.data?.text() ?? "" };
  }
  const title = data.title || "Ohara TCG";
  const receipt = data.c && data.s && data.k ? { c: data.c, s: data.s, k: data.k } : null;
  event.waitUntil(
    Promise.all([
      sw.registration.showNotification(title, {
        body: data.body ?? "",
        icon: "/icons/icon-192x192-maskable.png",
        badge: "/icons/badge-96x96.png",
        ...(data.image ? { image: data.image } : {}),
        ...(data.tag ? { tag: data.tag } : {}),
        data: { url: data.url || "/", ...(receipt ?? {}) },
      }),
      // «Llegó a este teléfono» (Studio → Notificaciones lo enseña por persona y por envío).
      receipt ? report("/api/push/ack", receipt) : null,
    ]),
  );
});

sw.addEventListener("notificationclick", (event: ClickEventLike) => {
  event.notification.close();
  const info = event.notification.data ?? {};
  const origin = sw.location.origin;
  let target = `${origin}/`;
  try {
    const url = new URL(info.url || "/", origin);
    if (url.origin === origin) target = url.href;
  } catch {
    /* link raro: a la portada */
  }
  event.waitUntil(
    (async () => {
      if (info.c && info.s && info.k) void report("/api/push/click", { c: info.c, s: info.s, k: info.k });
      // Si Ohara ya está abierta (app o pestaña), se usa esa; si no, se abre.
      const windows = await sw.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => {
        try {
          return new URL(client.url).origin === origin;
        } catch {
          return false;
        }
      });
      if (open) {
        await open.focus().catch(() => undefined);
        if (open.navigate) {
          const moved = await open.navigate(target).catch(() => null);
          if (moved) return;
        }
      }
      await sw.clients.openWindow(target);
    })(),
  );
});

// El navegador cambió la suscripción (venció o la renovó): se vuelve a guardar con la misma cuenta y temas.
sw.addEventListener("pushsubscriptionchange", (event: ChangeEventLike) => {
  event.waitUntil(
    (async () => {
      const old = event.oldSubscription ?? null;
      let next = event.newSubscription ?? null;
      const key = old?.options?.applicationServerKey;
      if (!next && key) next = await sw.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      if (!next) return;
      await fetch("/api/push/subscribe", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: next.toJSON(), oldEndpoint: old?.endpoint ?? null, keepUser: true }),
      });
    })().catch(() => undefined),
  );
});

export {};
