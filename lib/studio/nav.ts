/**
 * Ohara Studio (/studio): el panel del stream, aparte de la web de cartas.
 * Secciones por momento de trabajo (ver AGENTS.md → Ohara Studio). Sin
 * imports de servidor: lo usan la barra lateral y las páginas.
 */

export const STUDIO_HOME = "/studio/en-vivo";

export type StudioSectionKey = "en-vivo" | "mystery" | "pedidos" | "guia" | "clientes" | "ranking" | "juegos" | "giveaway" | "berries" | "notificaciones" | "archivos" | "historial" | "muse" | "ajustes";

/** short: nombre corto para el celular (pestañas en la línea del encabezado). */
export type StudioTab = { href: string; label: string; short?: string };

/** Grupos del menú (docs/STUDIO_DESIGN_SYSTEM.md §7.1, decisión del dueño 2026-12-20). */
export type StudioGroupKey = "live" | "ventas" | "archivo";

export const STUDIO_GROUPS: { key: StudioGroupKey; label: string }[] = [
  { key: "live", label: "Durante el live" },
  { key: "ventas", label: "Ventas y envíos" },
  { key: "archivo", label: "Archivo" },
];

export type StudioSection = {
  key: StudioSectionKey;
  group: StudioGroupKey;
  href: string;
  label: string;
  hint: string;
  /** Pestañas de la sección (la primera es la página base). */
  tabs?: StudioTab[];
  /** En la barra de abajo del celular (el resto va en «Más»). */
  mobile?: boolean;
  /** Pantalla de trabajo: encabezado compacto y, en celular, menú en vez de barra de abajo (la barra lateral NO se colapsa sola). */
  immersive?: boolean;
};

export const STUDIO_SECTIONS: StudioSection[] = [
  {
    key: "en-vivo",
    group: "live",
    href: "/studio/en-vivo",
    label: "En vivo",
    hint: "Overlay, fila de compras, encuestas y juegos",
    mobile: true,
    immersive: true,
    tabs: [
      { href: "/studio/en-vivo", label: "Mesa de control", short: "Mesa" },
      { href: "/studio/en-vivo/escaner", label: "Escáner de cartas", short: "Escáner" },
      { href: "/studio/en-vivo/stream", label: "Panel del stream", short: "Stream" },
    ],
  },
  { key: "mystery", group: "live", href: "/studio/mystery", label: "Mystery 24/7", hint: "Pools, sorteos, empaque y salud", mobile: true },
  // Rey de los Piratas + 4 Yonko: qué sale en el stream cuando compran o entran (dueño 2026-12-19).
  { key: "ranking", group: "live", href: "/studio/ranking", label: "Ranking", hint: "Rey de los Piratas y Yonko: su momento en el stream al comprar o entrar" },
  // Juegos de Ohara chan que se ganan comprando en Palmstreet: un ganador por live y cartas físicas de premio (dueño 2026-12-25).
  {
    key: "juegos",
    group: "live",
    href: "/studio/juegos",
    label: "Juegos",
    hint: "La sala con sus mesas y su fila, cada juego con lo suyo y las fichas de cada quien",
    tabs: [
      { href: "/studio/juegos", label: "Sala" },
      { href: "/studio/juegos/todos", label: "Juegos" },
      { href: "/studio/juegos/torneos", label: "Torneos" },
      { href: "/studio/juegos/personas", label: "Personas" },
      { href: "/studio/juegos/ranking", label: "Ranking" },
      { href: "/studio/juegos/sacrificios", label: "Sacrificios" },
    ],
  },
  // «!ficha» en el chat: fichas al azar entre quien tiene su cuenta vinculada (dueño 2026-12-30).
  { key: "giveaway", group: "live", href: "/studio/giveaway", label: "Giveaway", hint: "Fichas al azar para quien escriba «!ficha» en el chat y tenga su cuenta vinculada" },
  { key: "muse", group: "live", href: "/studio/muse", label: "Muse", hint: "Ohara chan: conexión, lore y vista previa" },
  {
    key: "pedidos",
    group: "ventas",
    href: "/studio/pedidos",
    label: "Pedidos",
    hint: "Empaque de Mystery y Carpeta, guías de J&T, aduanas, paquetes, direcciones, intercambios y deudas",
    mobile: true,
    tabs: [
      { href: "/studio/pedidos", label: "Empaque" },
      { href: "/studio/pedidos/guias", label: "Envíos J&T" },
      { href: "/studio/pedidos/aduanas", label: "Aduanas" },
      { href: "/studio/pedidos/paquetes", label: "Paquetes" },
      { href: "/studio/pedidos/envios", label: "Direcciones" },
      { href: "/studio/pedidos/intercambios", label: "Intercambios" },
      { href: "/studio/pedidos/deudas", label: "Deudas" },
    ],
  },
  // Cualquier cliente → su guía de J&T en un paso (decisión del dueño 2026-12-16).
  { key: "guia", group: "ventas", href: "/studio/guia", label: "Generar guía", hint: "Cualquier cliente del directorio → su guía de J&T" },
  // Puntos de /perfil y premios de /canje (dueño 2026-12-21).
  {
    key: "berries",
    group: "ventas",
    href: "/studio/berries",
    label: "Berries",
    hint: "Canjes de premios, la tienda de /canje, quién tiene cuántos Berries y quién pide vincular su Palmstreet",
    tabs: [
      { href: "/studio/berries", label: "Canjes" },
      { href: "/studio/berries/premios", label: "Premios" },
      { href: "/studio/berries/saldos", label: "Saldos" },
      { href: "/studio/berries/vincular", label: "Vincular" },
    ],
  },
  // Notificaciones a los teléfonos con la app (dueño 2026-12-24).
  {
    key: "notificaciones",
    group: "ventas",
    href: "/studio/notificaciones",
    label: "Notificaciones",
    hint: "Mensajes a los teléfonos con la app, a quién le llegan y las automáticas (Berries por reclamar)",
    tabs: [
      { href: "/studio/notificaciones", label: "Mandar" },
      { href: "/studio/notificaciones/personas", label: "Personas" },
      { href: "/studio/notificaciones/automaticas", label: "Automáticas" },
    ],
  },
  { key: "clientes", group: "ventas", href: "/studio/clientes", label: "Clientes", hint: "Cada persona: compras, chat, Muse, VIP y envío", mobile: true },
  { key: "historial", group: "archivo", href: "/studio/historial", label: "Historial de lives", hint: "Resumen, conversación y repetición de cada live" },
  // Lo que hay en R2: copiar el link sin buscarlo y ver qué subí dos veces (dueño 2026-12-19).
  { key: "archivos", group: "archivo", href: "/studio/archivos", label: "Archivos", hint: "Videos, imágenes y sonidos de R2: ver, copiar el link y encontrar repetidos" },
  {
    key: "ajustes",
    group: "archivo",
    href: "/studio/ajustes",
    label: "Ajustes",
    hint: "Voz, TikTok, overlay, extensión, modo claro u oscuro y herramientas",
    tabs: [
      { href: "/studio/ajustes", label: "General" },
      { href: "/studio/ajustes/voz", label: "Voz del live" },
      { href: "/studio/ajustes/tiktok", label: "TikTok" },
    ],
  },
];

const startsWith = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function studioSectionOf(pathname: string): StudioSection | null {
  return STUDIO_SECTIONS.find((section) => startsWith(pathname, section.href)) ?? null;
}

/** La pestaña activa: la más larga que coincide (/studio/pedidos/envios gana a /studio/pedidos). */
export function studioTabOf(section: StudioSection, pathname: string): StudioTab | null {
  const tabs = section.tabs ?? [];
  return (
    [...tabs]
      .sort((a, b) => b.href.length - a.href.length)
      .find((tab) => (tab.href === section.href ? pathname === tab.href : startsWith(pathname, tab.href))) ??
    (pathname === section.href ? tabs[0] ?? null : null)
  );
}

export const STUDIO_VOICE_PATH = "/studio/ajustes/voz";
