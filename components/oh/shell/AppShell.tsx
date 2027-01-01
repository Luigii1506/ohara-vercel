"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import * as RP from "@radix-ui/react-popover";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Folder,
  Globe,
  Languages,
  Layers,
  LogIn,
  LogOut,
  Moon,
  MoreHorizontal,
  Shield,
  Sun,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/components/i18n/I18nProvider";
import { useRegion } from "@/components/region/RegionProvider";
import LoginModal from "@/components/LoginModal";
import { useTheme, type ThemePref } from "@/components/oh/theme";
import { IconButton, Segmented } from "@/components/oh/primitives";
import { Sheet } from "@/components/oh/overlays";
import { ADMIN_NAV, MORE_NAV, PRIMARY_NAV, SOCIAL_LINKS, isActive } from "@/components/oh/shell/nav";
import { OharaLogo } from "@/components/oh/OharaLogo";
import { RewardDot, RewardPill, RewardsCallout, hasRewardsCallout, usePendingRewards } from "@/components/oh/shell/PendingRewards";
import { GamesButton, GamesTab, GamesTopButton, HideWhenCalled } from "@/components/oh/shell/GameButton";
import { Wallet, WhatsAppButton } from "@/components/oh/shell/Wallet";
import { InstallAppMenuRow } from "@/components/pwa/InstallAppButton";
import { PushMenuRow } from "@/components/push/PushSettings";

/**
 * Marco de la web pública (Tema Ohara, docs/diseno.md: barra azul marino = navegación e identidad). Dos versiones:
 *   · Escritorio: barra superior completa (secciones, región, idioma, tema, admin, cuenta).
 *   · Celular: barra compacta arriba + pestañas abajo (al alcance del pulgar) + hoja «Más».
 * Se renderizan las dos y CSS esconde una (md = 768 px).
 */

const NAV_ICON = { "card-list": Layers, lists: Folder, proxies: Copy } as const;

function Wordmark({ className, size }: { className?: string; size?: "sm" }) {
  const { tx } = useI18n();
  return (
    <Link href="/card-list" aria-label={tx("Ohara TCG, inicio", "Ohara TCG, home")} className={cn("oh-press flex shrink-0 items-center text-oh-on-bar", className)}>
      <OharaLogo label={null} className={size === "sm" ? "h-4" : "h-[18px] lg:h-[22px]"} />
    </Link>
  );
}

function Avatar({ size = 36 }: { size?: number }) {
  const { data } = useSession();
  const name = data?.user?.name ?? "";
  const image = data?.user?.image;
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      className="flex items-center justify-center rounded-full bg-oh-gold font-bold text-oh-on-gold"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase() || "O"}
    </span>
  );
}

/** Solo en computadora: en tablet está en el globo y en celular en «Más» (arriba va lo que la persona tiene). */
function ThemeIconButton() {
  const { mode, toggle, paused } = useTheme();
  const { tx } = useI18n();
  if (paused) return null;
  return (
    <IconButton
      aria-label={mode === "noche" ? tx("Cambiar a modo claro", "Switch to light mode") : tx("Cambiar a modo oscuro", "Switch to dark mode")}
      onClick={(event) => {
        // El tema nuevo crece en círculo desde el centro del botón.
        const box = event.currentTarget.getBoundingClientRect();
        toggle({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
      }}
      tone="ghost"
      className={cn(BAR_CONTROL, "w-10 px-0")}
    >
      {mode === "noche" ? <Sun className="h-[18px] w-[18px]" aria-hidden /> : <Moon className="h-[18px] w-[18px]" aria-hidden />}
    </IconButton>
  );
}

/* ─────────────── Preferencias (idioma, tema, región): mismas en la hoja y en el popover ─────────────── */

function Preferences() {
  const { pref, setPref } = useTheme();
  const { lang, setLang, languages, tx } = useI18n();
  const { selectedRegions, toggleRegion, regionOptions } = useRegion();
  return (
    <div className="flex flex-col gap-5">
      {/* Idioma de la PÁGINA (dueño 2026-12-22: no el de las cartas). Primero: es lo que busca quien no entiende. */}
      <div className="flex flex-col gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-oh-subtle">
          <Languages className="h-4 w-4" aria-hidden />
          {tx("Idioma", "Language")}
        </span>
        <Segmented
          ariaLabel={tx("Idioma de la página", "Page language")}
          full
          value={lang}
          onChange={(value) => setLang(value as typeof lang)}
          options={languages.map((option) => ({ value: option.code, label: option.label }))}
        />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-oh-subtle">{tx("Tema", "Theme")}</span>
        <Segmented<ThemePref>
          ariaLabel={tx("Tema", "Theme")}
          full
          value={pref}
          onChange={setPref}
          options={[
            { value: "marfil", label: tx("Claro", "Light") },
            { value: "noche", label: tx("Oscuro", "Dark") },
            { value: "system", label: tx("Automático", "Auto") },
          ]}
        />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-oh-subtle">{tx("Región de las cartas", "Card region")}</span>
        <div className="flex flex-wrap gap-2">
          {regionOptions.map((option) => {
            const active = selectedRegions.includes(option.code);
            return (
              <button
                key={option.code}
                type="button"
                aria-pressed={active}
                onClick={() => toggleRegion(option.code)}
                className={cn(
                  "oh-press flex h-10 items-center gap-2 rounded-oh-control border px-3.5 text-sm font-semibold",
                  active ? "border-transparent bg-oh-primary text-oh-on-primary" : "border-oh-border-strong bg-oh-bg text-oh-ink",
                )}
              >
                <span className="font-oh-mono text-xs">{option.code}</span>
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SocialRow() {
  return (
    <div className="flex flex-wrap gap-2">
      {SOCIAL_LINKS.map((link) => (
        <a
          key={link.href}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={link.label}
          className="oh-press flex h-11 w-11 items-center justify-center rounded-oh-control border border-oh-border-strong bg-oh-bg text-oh-heading hover:bg-oh-muted"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current" aria-hidden>
            <path d={link.path} />
          </svg>
        </a>
      ))}
    </div>
  );
}

/* ─────────────── Escritorio ─────────────── */

/** Controles sobre la barra azul marino (región, admin, tema). */
const BAR_CONTROL =
  "oh-press flex h-10 items-center rounded-oh-control border border-white/15 bg-oh-bar-field text-oh-bar-subtle hover:bg-white/10 hover:text-oh-on-bar";

function DesktopBar({ onLogin }: { onLogin: () => void }) {
  const pathname = usePathname() ?? "";
  const { userId, role, loading } = useUser();
  const { selectedRegions } = useRegion();
  const { lang, tx } = useI18n();
  const isAdmin = role === "ADMIN";
  const items = PRIMARY_NAV.filter((item) => !item.special && (!item.private || userId));
  const pending = usePendingRewards();

  return (
    <header className="sticky top-0 z-40 hidden h-16 shrink-0 items-center gap-4 bg-oh-bar px-4 text-oh-on-bar md:flex lg:gap-6 lg:px-8 xl:gap-8">
      <Wordmark />
      <nav aria-label={tx("Secciones", "Sections")} className="flex h-full items-center gap-2.5 lg:gap-6">
        {items.map((item) => {
          const active = isActive(pathname, item.match);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-full items-center text-sm lg:text-[15px] font-semibold transition-colors",
                active ? "text-oh-on-bar" : "text-oh-bar-subtle hover:text-oh-on-bar",
              )}
            >
              {tx(item.label, item.labelEn)}
              {active ? <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-oh-gold" /> : null}
            </Link>
          );
        })}
        <span className="flex items-center gap-2">
          <GamesButton />
          <HideWhenCalled>
            <WhatsAppButton />
          </HideWhenCalled>
        </span>
      </nav>

      <div className="ml-auto flex items-center gap-1.5 lg:gap-2">
        <RP.Root>
          <RP.Trigger asChild>
            <button
              type="button"
              aria-label={tx("Idioma, tema y región", "Language, theme and region")}
              className={cn(BAR_CONTROL, "gap-2 px-3 text-sm font-semibold xl:px-3.5")}
            >
              {/* En tablet solo el globo: que «Juegos» quepa siempre. */}
              <Globe className="h-4 w-4" aria-hidden />
              <span className="hidden font-oh-mono text-xs xl:inline">
                {selectedRegions.length > 1 ? `${selectedRegions[0]}+${selectedRegions.length - 1}` : selectedRegions[0]}
              </span>
              <span className="hidden opacity-60 xl:inline">·</span>
              <span className="hidden font-oh-mono text-xs uppercase xl:inline">{lang}</span>
            </button>
          </RP.Trigger>
          <RP.Portal>
            <RP.Content align="end" sideOffset={10} className="oh-fade z-50 w-[360px] rounded-oh-modal border border-oh-border bg-oh-raised p-5 font-oh-sans text-oh-ink shadow-oh-pop outline-none">
              <Preferences />
            </RP.Content>
          </RP.Portal>
        </RP.Root>

        {/* En tablet el tema se cambia desde el globo. */}
        <span className="hidden xl:block">
          <ThemeIconButton />
        </span>

        {isAdmin ? (
          <RP.Root>
            <RP.Trigger asChild>
              <button
                type="button"
                aria-label="Admin"
                className={cn(BAR_CONTROL, "gap-1.5 px-3 text-sm font-semibold xl:px-3.5")}
              >
                <Shield className="h-4 w-4 text-oh-gold" aria-hidden />
                <span className="hidden xl:inline">Admin</span>
                <ChevronDown className="hidden h-3.5 w-3.5 opacity-70 lg:block" aria-hidden />
              </button>
            </RP.Trigger>
            <RP.Portal>
              {/* Admin (dueño 2026-12-22: «no tiene scroll, se corta y hay muchísimo espacio»): Studio arriba como acceso
                  principal y los demás grupos en 3 columnas compactas; alto máximo = lo que cabe en pantalla, con scroll. */}
              <RP.Content
                align="end"
                sideOffset={10}
                collisionPadding={16}
                className="oh-fade z-50 flex max-h-[calc(100dvh-96px)] w-[min(780px,calc(100vw-32px))] flex-col overflow-hidden rounded-oh-modal border border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop outline-none"
              >
                <div className="min-h-0 overflow-y-auto overscroll-contain p-3">
                  {ADMIN_NAV.filter((group) => group.featured).flatMap((group) => group.items).map((item) => (
                    <RP.Close asChild key={item.href}>
                      <Link
                        href={item.href}
                        className="group flex items-center gap-3 rounded-oh-card bg-oh-muted px-3.5 py-3 transition-colors hover:bg-oh-gold-soft"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-oh-control bg-oh-surface text-oh-gold-ink shadow-oh-card">
                          <item.icon className="h-[18px] w-[18px]" aria-hidden />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="text-[15px] font-bold text-oh-heading">{item.label}</span>
                          <span className="truncate text-[12.5px] text-oh-subtle">{item.description}</span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-oh-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </Link>
                    </RP.Close>
                  ))}
                  <div className="mt-3 grid grid-cols-3 gap-x-2 gap-y-4">
                    {ADMIN_NAV.filter((group) => !group.featured).map((group) => (
                      <div key={group.category} className="flex min-w-0 flex-col">
                        <span className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">
                          {group.category}
                        </span>
                        {group.items.map((item) => (
                          <RP.Close asChild key={item.href}>
                            <Link
                              href={item.href}
                              title={item.description}
                              className="flex min-w-0 items-center gap-2.5 rounded-oh-control px-2.5 py-1.5 transition-colors hover:bg-oh-muted"
                            >
                              <item.icon className="h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden />
                              <span className="flex min-w-0 flex-col leading-tight">
                                <span className="truncate text-[13px] font-semibold">{item.label}</span>
                                <span className="truncate text-[11.5px] text-oh-subtle">{item.description}</span>
                              </span>
                            </Link>
                          </RP.Close>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </RP.Content>
            </RP.Portal>
          </RP.Root>
        ) : null}

        <Wallet />
        {loading ? (
          <span className="h-10 w-10 rounded-full bg-oh-bar-field" />
        ) : userId ? (
          <RP.Root>
            <RP.Trigger asChild>
              <button type="button" aria-label={tx("Mi cuenta", "My account")} className="oh-press relative rounded-full ring-2 ring-transparent hover:ring-oh-gold">
                <Avatar size={40} />
                <RewardDot className="right-0 top-0" />
              </button>
            </RP.Trigger>
            <RP.Portal>
              <RP.Content align="end" sideOffset={10} className="oh-fade z-50 max-h-[calc(100dvh-80px)] w-[320px] overflow-y-auto rounded-oh-modal border border-oh-border bg-oh-raised p-2 font-oh-sans text-oh-ink shadow-oh-pop outline-none">
                {hasRewardsCallout(pending) ? (
                  <RP.Close asChild>
                    <RewardsCallout pending={pending} className="mb-1.5" />
                  </RP.Close>
                ) : null}
                {MORE_NAV.filter((item) => !item.sheet).map((item) => (
                  <RP.Close asChild key={item.href}>
                    <Link href={item.href} className="flex items-center gap-3 rounded-oh-control px-3 py-2.5 transition-colors hover:bg-oh-muted">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm font-semibold">{tx(item.label, item.labelEn)}</span>
                        <span className="text-xs text-oh-subtle">{tx(item.hint, item.hintEn)}</span>
                      </span>
                      {item.href === "/perfil" ? <RewardPill /> : null}
                    </Link>
                  </RP.Close>
                ))}
                <RP.Close asChild>
                  <InstallAppMenuRow variant="popover" />
                </RP.Close>
                <RP.Close asChild>
                  <PushMenuRow variant="popover" />
                </RP.Close>
                <div className="my-1 h-px bg-oh-border" />
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/?from=logout" })}
                  className="flex w-full items-center gap-2 rounded-oh-control px-3 py-2.5 text-left text-sm font-semibold text-oh-live transition-colors hover:bg-oh-live-soft"
                >
                  <LogOut className="h-4 w-4" aria-hidden />
                  {tx("Cerrar sesión", "Sign out")}
                </button>
              </RP.Content>
            </RP.Portal>
          </RP.Root>
        ) : (
          <button
            type="button"
            onClick={onLogin}
            className="oh-press flex h-10 items-center gap-2 rounded-oh-control bg-oh-gold px-5 text-sm font-semibold text-oh-on-gold hover:brightness-105"
          >
            {tx("Entrar", "Sign in")}
          </button>
        )}
      </div>
    </header>
  );
}

/* ─────────────── Celular ─────────────── */

function MobileTopBar({ onLogin, onMore }: { onLogin: () => void; onMore: () => void }) {
  const { userId, loading } = useUser();
  const { tx } = useI18n();
  return (
    <header className="sticky top-0 z-40 flex shrink-0 items-center justify-between bg-oh-bar px-4 pb-2 pt-[calc(env(safe-area-inset-top)+8px)] text-oh-on-bar md:hidden">
      <Wordmark size="sm" />
      <div className="flex items-center gap-1.5">
        <GamesTopButton />
        <HideWhenCalled>
          <WhatsAppButton />
        </HideWhenCalled>
        <Wallet />
        {loading ? (
          <span className="h-9 w-9 rounded-full bg-oh-bar-field" />
        ) : userId ? (
          <button type="button" aria-label={tx("Mi cuenta y más opciones", "My account and more")} onClick={onMore} className="oh-press relative rounded-full">
            <Avatar size={36} />
            <RewardDot className="-right-0.5 -top-0.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onLogin}
            className="oh-press flex h-9 items-center gap-1.5 rounded-oh-control bg-oh-gold px-3 text-sm font-semibold text-oh-on-gold min-[375px]:px-4"
          >
            <LogIn className="hidden h-4 w-4 min-[375px]:block" aria-hidden />
            {tx("Entrar", "Sign in")}
          </button>
        )}
      </div>
    </header>
  );
}

export function BottomTabs({ onMore, onLogin }: { onMore: () => void; onLogin: () => void }) {
  const pathname = usePathname() ?? "";
  const { userId } = useUser();
  const { tx } = useI18n();
  return (
    <nav
      aria-label={tx("Secciones", "Sections")}
      className="oh-safe-b z-40 shrink-0 border-t border-oh-border bg-oh-surface/95 backdrop-blur-xl md:hidden"
    >
      <div className="grid h-[var(--oh-tabbar-h)] grid-cols-5 px-1.5">
        {PRIMARY_NAV.filter((item) => !item.bar).map((item) => {
          if (item.special) return <GamesTab key={item.href} />;
          const active = isActive(pathname, item.match);
          const Icon = NAV_ICON[item.match as keyof typeof NAV_ICON] ?? Layers;
          const needsLogin = item.private && !userId;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={(event) => {
                if (needsLogin) {
                  event.preventDefault();
                  onLogin();
                }
              }}
              className={cn(
                "oh-press flex flex-col items-center justify-center gap-1 text-[11.5px] font-semibold",
                active ? "text-oh-heading" : "text-oh-subtle",
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-14 items-center justify-center rounded-oh-control transition-colors duration-300",
                  active && "bg-oh-gold-soft text-oh-heading",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              {tx(item.label, item.labelEn)}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={onMore}
          className="oh-press flex flex-col items-center justify-center gap-1 text-[11.5px] font-semibold text-oh-subtle"
        >
          <span className="relative flex h-8 w-14 items-center justify-center">
            <MoreHorizontal className="h-5 w-5" aria-hidden />
            <RewardDot tone="surface" className="right-3 top-0.5" />
          </span>
          {tx("Más", "More")}
        </button>
      </div>
    </nav>
  );
}

function MoreSheet({ open, onOpenChange, onLogin }: { open: boolean; onOpenChange: (open: boolean) => void; onLogin: () => void }) {
  const { userId, role } = useUser();
  const { data } = useSession();
  const isAdmin = role === "ADMIN";
  const { tx } = useI18n();
  const pending = usePendingRewards();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={tx("Más", "More")} full>
      <div className="flex flex-col gap-7 pt-1">
        {userId ? (
          <div className="flex items-center gap-3 rounded-oh-card bg-oh-muted p-3">
            <Avatar size={44} />
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-semibold">{data?.user?.name ?? tx("Tu cuenta", "Your account")}</span>
              <span className="truncate text-sm text-oh-subtle">{data?.user?.email}</span>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onLogin();
            }}
            className="oh-press flex h-12 items-center justify-center gap-2 rounded-oh-control bg-oh-primary text-base font-semibold text-oh-on-primary"
          >
            <LogIn className="h-5 w-5" aria-hidden />
            {tx("Entrar o crear cuenta", "Sign in or create an account")}
          </button>
        )}

        {userId && hasRewardsCallout(pending) ? (
          <RewardsCallout pending={pending} onClick={() => onOpenChange(false)} className="-mt-3 p-3.5" />
        ) : null}

        <div className="flex flex-col">
          {MORE_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => onOpenChange(false)}
              className="oh-press flex min-h-[60px] items-center gap-3 border-b border-oh-border/70 px-1 last:border-b-0"
            >
              <span className="flex min-w-0 flex-1 flex-col justify-center">
                <span className="text-base font-semibold">{tx(item.label, item.labelEn)}</span>
                <span className="text-[13px] text-oh-subtle">{tx(item.hint, item.hintEn)}</span>
              </span>
              {item.href === "/perfil" ? <RewardPill /> : null}
            </Link>
          ))}
          <InstallAppMenuRow variant="sheet" onOpen={() => onOpenChange(false)} />
          <PushMenuRow variant="sheet" onOpen={() => onOpenChange(false)} />
        </div>

        <Preferences />

        {isAdmin ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-oh-subtle">Admin</span>
            <div className="grid grid-cols-2 gap-2">
              {ADMIN_NAV.flatMap((group) => group.items).map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => onOpenChange(false)}
                  className="oh-press flex min-h-12 items-center gap-2 rounded-oh-control border border-oh-border bg-oh-surface px-3 text-sm font-semibold"
                >
                  <item.icon className="h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden />
                  <span className="truncate">{item.label}</span>
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-oh-subtle">{tx("Síguenos", "Follow us")}</span>
          <SocialRow />
        </div>

        {userId ? (
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/?from=logout" })}
            className="oh-press flex h-12 items-center justify-center gap-2 rounded-oh-control bg-oh-live-soft text-[15px] font-semibold text-oh-live"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {tx("Cerrar sesión", "Sign out")}
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}

/* ─────────────── Juntos ─────────────── */

/** Barra superior (escritorio o celular) + hoja «Más» + login. Las pestañas de abajo las pone ClientLayout. */
export function useShellState() {
  const [loginOpen, setLoginOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);
  return { loginOpen, setLoginOpen, moreOpen, setMoreOpen };
}

export function TopBars({ shell }: { shell: ReturnType<typeof useShellState> }) {
  return (
    <>
      <DesktopBar onLogin={() => shell.setLoginOpen(true)} />
      <MobileTopBar onLogin={() => shell.setLoginOpen(true)} onMore={() => shell.setMoreOpen(true)} />
      <MoreSheet open={shell.moreOpen} onOpenChange={shell.setMoreOpen} onLogin={() => shell.setLoginOpen(true)} />
      <LoginModal isOpen={shell.loginOpen} onClose={() => shell.setLoginOpen(false)} />
    </>
  );
}
