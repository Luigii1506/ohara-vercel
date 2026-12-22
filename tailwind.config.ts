/** @type {import('tailwindcss').Config} */
/** Tema Ohara (docs/diseno.md): tokens `oh-*` = variables CSS de :root (claro) / [data-theme="noche"] (oscuro). */
const oh = (v: string) => `rgb(var(--oh-${v}) / <alpha-value>)`;
/** Ohara Studio v2 (docs/STUDIO_DESIGN_SYSTEM.md): tokens `st-*` = variables CSS de [data-studio] (Marfil / Noche). */
const st = (v: string) => `rgb(var(--st-${v}) / <alpha-value>)`;
const stState = (s: string) => ({ ink: st(`${s}-ink`), soft: st(`${s}-soft`), line: st(`${s}-line`), dot: st(`${s}-dot`), strong: st(`${s}-strong`) });
module.exports = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        oh: {
          bg: oh("bg"),
          surface: oh("surface"),
          raised: oh("raised"),
          muted: oh("muted"),
          border: oh("border"),
          "border-strong": oh("border-strong"),
          page: oh("page"),
          band: oh("band"),
          line: oh("line"),
          navy: oh("navy"),
          heading: oh("heading"),
          bar: oh("bar"),
          "on-bar": oh("on-bar"),
          "bar-subtle": oh("bar-subtle"),
          "bar-field": oh("bar-field"),
          ink: oh("ink"),
          subtle: oh("subtle"),
          faint: oh("faint"),
          primary: oh("primary"),
          "on-primary": oh("on-primary"),
          gold: oh("gold"),
          "gold-ink": oh("gold-ink"),
          "gold-soft": oh("gold-soft"),
          "on-gold": oh("on-gold"),
          live: oh("live"),
          "live-soft": oh("live-soft"),
          ok: oh("ok"),
          "ok-soft": oh("ok-soft"),
          warn: oh("warn"),
          "warn-soft": oh("warn-soft"),
          shadow: oh("shadow"),
        },
        st: {
          canvas: st("canvas"),
          sidebar: st("sidebar"),
          surface: st("surface"),
          raised: st("raised"),
          muted: st("muted"),
          hover: st("hover"),
          border: st("border"),
          "border-soft": st("border-soft"),
          ink: st("ink"),
          text: st("text"),
          subtle: st("subtle"),
          faint: st("faint"),
          primary: st("primary"),
          "on-primary": st("on-primary"),
          "primary-hover": st("primary-hover"),
          gold: st("gold"),
          "gold-ink": st("gold-ink"),
          "gold-soft": st("gold-soft"),
          "on-gold": st("on-gold"),
          focus: st("focus"),
          "on-strong": st("on-strong"),
          live: stState("live"),
          ok: stState("ok"),
          warn: stState("warn"),
          info: stState("info"),
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          orange: "#D48D3B",
          green: "#3E9242",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        "gray-200": "#EAECF0",
        "gray-300": "D0D5DD",
        "gray-500": "#667085",
        "gray-600": "#475467",
        "gray-700": "#344054",
        "gray-900": "#101828",
        "white-100": "#F4F4F4",
        "white-200": "#EDF0F8",
        "black-100": "#3D4258",
        "neutral-black": "#23263B",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        chart: {
          "1": "hsl(var(--chart-1))",
          "2": "hsl(var(--chart-2))",
          "3": "hsl(var(--chart-3))",
          "4": "hsl(var(--chart-4))",
          "5": "hsl(var(--chart-5))",
        },
      },
      boxShadow: {
        xs: "0px 1px 2px 0px rgba(16, 24, 40, 0.05)",
        "oh-xs": "0 1px 2px rgb(var(--oh-shadow) / var(--oh-shadow-a, 0.06))",
        // Sombras casi imperceptibles (docs/diseno.md): las tarjetas se separan por el borde, no por la sombra.
        "oh-card": "0 1px 3px rgb(var(--oh-shadow) / var(--oh-shadow-b, 0.08))",
        "oh-pop": "0 18px 44px -18px rgb(var(--oh-shadow) / var(--oh-shadow-c, 0.22))",
        "oh-glow": "0 0 0 1px rgb(var(--oh-gold) / 0.45), 0 6px 18px -8px rgb(var(--oh-gold) / 0.4)",
        "st-xs": "0 1px 2px rgb(var(--st-shadow) / 0.06)",
        "st-card": "0 10px 30px -12px rgb(var(--st-shadow) / 0.25)",
        "st-pop": "0 12px 32px -12px rgb(var(--st-shadow) / 0.3)",
      },
      maxWidth: {
        "10xl": "1440px",
      },
      fontFamily: {
        inter: ["Inter", "sans-serif"],
        spaceGrotesk: ["Space Grotesk", "sans-serif"],
        // Tema Ohara (docs/diseno.md): UNA sola familia, Plus Jakarta Sans (app/layout.tsx). `oh-mono` se quedó como
        // nombre: es la misma letra con cifras tabulares (precios, códigos, cantidades; ver globals.css).
        "oh-display": ["var(--font-oh-display)", "var(--font-oh-jp)", "system-ui", "sans-serif"],
        "oh-sans": ["var(--font-oh-sans)", "var(--font-oh-jp)", "system-ui", "sans-serif"],
        "oh-mono": ["var(--font-oh-sans)", "var(--font-oh-jp)", "system-ui", "sans-serif"],
        "st-sans": ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        "st-mono": ["var(--font-geist-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        "10": "10px",
        "st-sm": "8px",
        st: "10px",
        "st-md": "12px",
        "st-lg": "14px",
        "oh-control": "var(--oh-r-control)",
        "oh-card": "var(--oh-r-card)",
        "oh-modal": "var(--oh-r-modal)",
        "oh-badge": "var(--oh-r-badge)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      height: {
        "calc-custom": "calc(100vw * 259 / 595)",
      },
      transitionTimingFunction: {
        oh: "cubic-bezier(.2,.7,.2,1)",
      },
      screens: {
        "3xl": "1920px", // A partir de 1920px se aplicará el breakpoint "3xl"
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    // `noche:` = solo en el tema oscuro de la web pública (<html data-theme="noche">). Para lo que trae colores fijos de
    // claro (p. ej. el detalle de carta original) y necesita su versión oscura sin cambiar cómo se ve en claro.
    ({ addVariant }: { addVariant: (name: string, selector: string) => void }) =>
      addVariant("noche", ':root[data-theme="noche"] &'),
  ],
};
