/**
 * Ohara Studio (/studio): el panel del stream, aparte de la web de cartas.
 * Secciones por momento de trabajo (ver AGENTS.md → Ohara Studio). Sin
 * imports de servidor: lo usan la barra lateral y las páginas.
 */

export const STUDIO_HOME = "/studio/en-vivo";

export type StudioSectionKey = "en-vivo" | "mystery" | "pedidos" | "clientes" | "historial" | "muse" | "ajustes";

/** short: nombre corto para el celular (pestañas en la línea del encabezado). */
export type StudioTab = { href: string; label: string; short?: string };

export type StudioSection = {
  key: StudioSectionKey;
  href: string;
  label: string;
  hint: string;
  /** Pestañas de la sección (la primera es la página base). */
  tabs?: StudioTab[];
  /** En la barra de abajo del celular (el resto va en «Más»). */
  mobile?: boolean;
  /** Pantalla de trabajo: barra lateral solo con íconos y, en celular, menú en vez de barra de abajo. */
  immersive?: boolean;
};

export const STUDIO_SECTIONS: StudioSection[] = [
  {
    key: "en-vivo",
    href: "/studio/en-vivo",
    label: "En vivo",
    hint: "Overlay, fila de compras, chat y encuestas",
    mobile: true,
    // /studio/en-vivo/stream (panel completo: lives anteriores, depurar) sigue
    // existiendo, pero se abre desde el ⋯ de la pantalla del live.
    tabs: [
      { href: "/studio/en-vivo", label: "Pantalla del live", short: "Live" },
      { href: "/studio/en-vivo/escaner", label: "Escáner de cartas", short: "Escáner" },
    ],
    immersive: true,
  },
  { key: "mystery", href: "/studio/mystery", label: "Mystery 24/7", hint: "Pools, sorteos, empaque y salud", mobile: true },
  {
    key: "pedidos",
    href: "/studio/pedidos",
    label: "Pedidos",
    hint: "Lo vendido: empacar, enviar y direcciones",
    mobile: true,
    tabs: [
      { href: "/studio/pedidos", label: "Ventas y envíos" },
      { href: "/studio/pedidos/envios", label: "Direcciones" },
    ],
  },
  { key: "clientes", href: "/studio/clientes", label: "Clientes", hint: "Cada persona: compras, chat, Muse, VIP y envío", mobile: true },
  { key: "historial", href: "/studio/historial", label: "Historial de lives", hint: "Resumen, conversación y repetición de cada live" },
  { key: "muse", href: "/studio/muse", label: "Muse", hint: "Ohara chan: conexión, lore y vista previa" },
  {
    key: "ajustes",
    href: "/studio/ajustes",
    label: "Ajustes",
    hint: "Voz, overlay, extensión y herramientas",
    tabs: [
      { href: "/studio/ajustes", label: "General" },
      { href: "/studio/ajustes/voz", label: "Voz del live" },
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
