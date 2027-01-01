import {
  AlertTriangle,
  Calendar,
  Edit,
  FileText,
  Images,
  Languages,
  Layers,
  Plus,
  RefreshCw,
  Shield,
  ShoppingBag,
  Sparkles,
  Trophy,
  Upload,
  Users,
} from "lucide-react";
import { siDiscord, siFacebook, siInstagram, siTiktok, siWhatsapp, siYoutube } from "simple-icons/icons";

/**
 * Navegación pública (docs/DESIGN_NOIR_ORO.md). En inglés y en español (dueño 2026-12-22): `label` = español,
 * `labelEn` = inglés; el menú usa el idioma de la página. El de Admin va solo en español (solo lo ve el dueño).
 */

/** `bar` = solo en la barra de escritorio (en celular va en «Más»). `special` = botón dorado, siempre a la vista. */
export type NavItem = { href: string; label: string; labelEn: string; match: string; private?: boolean; bar?: boolean; special?: boolean };

/**
 * Las secciones principales: barra de escritorio y pestañas de abajo en celular (en este orden, Juegos al centro).
 * Dueño 2026-12-27: mucha gente entra por los juegos → Juegos siempre a la vista en dorado; la Tienda, en celular, se va a «Más».
 */
export const PRIMARY_NAV: NavItem[] = [
  { href: "/card-list", label: "Cartas", labelEn: "Cards", match: "card-list" },
  { href: "/lists", label: "Carpetas", labelEn: "Folders", match: "lists", private: true },
  { href: "/juegos", label: "Juegos", labelEn: "Games", match: "juegos", special: true },
  { href: "/tienda", label: "Tienda", labelEn: "Shop", match: "tienda", bar: true },
  { href: "/proxies", label: "Proxies", labelEn: "Proxies", match: "proxies" },
];

/** Lo que va en «Más» (celular) y en el menú de la cuenta (escritorio). `sheet` = solo en «Más»: en escritorio ya está en la barra. */
export const MORE_NAV: { href: string; label: string; labelEn: string; hint: string; hintEn: string; sheet?: boolean }[] = [
  { href: "/tienda", label: "Tienda", labelEn: "Shop", hint: "Cartas a la venta, Mystery y el ranking", hintEn: "Cards for sale, Mystery and the ranking", sheet: true },
  { href: "/perfil", label: "Mi perfil", labelEn: "My profile", hint: "Tus Berries, compras y números", hintEn: "Your Berries, purchases and stats" },
  { href: "/canje", label: "Canje de Berries", labelEn: "Redeem Berries", hint: "Cambia tus Berries por premios", hintEn: "Trade your Berries for rewards" },
  { href: "/compras", label: "Mis compras", labelEn: "My purchases", hint: "Lo que compraste en nuestras carpetas", hintEn: "What you bought from our folders" },
  { href: "/intercambios", label: "Intercambios", labelEn: "Trades", hint: "Dale cartas a alguien del live", hintEn: "Give cards to someone from the live" },
  { href: "/envio", label: "Mi dirección", labelEn: "My address", hint: "Para enviarte por J&T", hintEn: "So we can ship to you with J&T" },
  { href: "/mystery", label: "Mystery Pack", labelEn: "Mystery Pack", hint: "Qué le tocó a cada quien", hintEn: "What everyone pulled" },
  { href: "/master-sets", label: "Cameos", labelEn: "Cameos", hint: "Cada personaje y sus cartas", hintEn: "Every character and their cards" },
];

/** Menú Admin. `featured` = va arriba como acceso principal (Ohara Studio); los demás grupos van en columnas. */
export const ADMIN_NAV: {
  category: string;
  featured?: boolean;
  items: { href: string; label: string; icon: typeof Edit; description: string }[];
}[] = [
  {
    category: "Stream",
    featured: true,
    items: [{ href: "/studio/en-vivo", label: "Ohara Studio", icon: Sparkles, description: "En vivo, Mystery, pedidos, envíos y clientes" }],
  },
  {
    category: "Cartas y sets",
    items: [
      { href: "/admin/edit-card", label: "Editar carta", icon: Edit, description: "Modifica cartas existentes" },
      { href: "/admin/add-set", label: "Agregar set", icon: Plus, description: "Crea sets nuevos" },
      { href: "/admin/upload-sets", label: "Subir sets", icon: Upload, description: "Carga sets en bloque" },
      { href: "/admin/add-rulings", label: "Agregar rulings", icon: FileText, description: "Rulings de las cartas" },
      { href: "/admin/dons", label: "Admin Don!!", icon: Shield, description: "Don base y alternos" },
      { href: "/admin/region-alternates", label: "Alternas por región", icon: Images, description: "alternateArt desde cartas US" },
      { href: "/admin/card-groups", label: "Grupos de cartas", icon: Layers, description: "Agrupa cartas por región" },
      { href: "/admin/card-localizations", label: "Traducciones", icon: Languages, description: "Aprueba traducciones" },
      { href: "/admin/master-sets", label: "Cameos", icon: Users, description: "Relaciones carta-personaje" },
    ],
  },
  {
    category: "Eventos y scraping",
    items: [
      { href: "/admin/events", label: "Eventos", icon: Calendar, description: "Aprueba y edita eventos" },
      { href: "/admin/tournaments", label: "Torneos", icon: Trophy, description: "Resultados y decklists" },
      { href: "/admin/missing-sets", label: "Sets faltantes", icon: AlertTriangle, description: "Sets detectados" },
      { href: "/admin/missing-cards", label: "Cartas faltantes", icon: AlertTriangle, description: "Cartas detectadas" },
      { href: "/admin/missing-products", label: "Productos faltantes", icon: AlertTriangle, description: "Productos detectados" },
      { href: "/admin/event-scraper", label: "Laboratorio de scraping", icon: RefreshCw, description: "Pruebas sin guardar" },
      { href: "/admin/tcg-sync", label: "TCG Sync", icon: RefreshCw, description: "Catálogos de TCGplayer" },
    ],
  },
  {
    category: "Tienda y decks",
    items: [
      { href: "/admin/products", label: "Productos", icon: ShoppingBag, description: "Productos aprobados" },
      { href: "/admin/create-decks", label: "Crear decks", icon: ShoppingBag, description: "Decks para la tienda" },
      { href: "/admin/shop-decks", label: "Gestionar decks", icon: Layers, description: "Edita y publica decks" },
      { href: "/admin/upload-image-r2", label: "Subir imágenes", icon: Images, description: "Imágenes a R2" },
    ],
  },
];

export const SOCIAL_LINKS = [
  { href: "https://www.instagram.com/ohara.tcg", label: "Instagram", path: siInstagram.path },
  { href: "https://www.tiktok.com/@ohara.tcg", label: "TikTok", path: siTiktok.path },
  { href: "https://www.facebook.com/ohara.tcg.shop", label: "Facebook", path: siFacebook.path },
  { href: "https://discord.com/invite/BJYGaAuadB", label: "Discord", path: siDiscord.path },
  { href: "https://www.youtube.com/@oharatcg_op", label: "YouTube", path: siYoutube.path },
];

/** El grupo de WhatsApp de Ohara: soporte (dueño 2026-12-31). */
export const WHATSAPP_GROUP = { href: "https://chat.whatsapp.com/DjdZzPy25uLFKfjyH7AwvC", path: siWhatsapp.path };

export const isActive = (pathname: string, match: string) => pathname === `/${match}` || pathname.startsWith(`/${match}/`);
