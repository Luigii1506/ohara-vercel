/** @type {import('tailwindcss').Config} */
/** Noir & Oro (docs/DESIGN_NOIR_ORO.md): tokens `oh-*` = variables CSS de :root (Marfil) / [data-theme="noche"]. */
const oh = (v: string) => `rgb(var(--oh-${v}) / <alpha-value>)`;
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
        "oh-card": "0 12px 32px -14px rgb(var(--oh-shadow) / var(--oh-shadow-b, 0.28))",
        "oh-pop": "0 24px 60px -20px rgb(var(--oh-shadow) / var(--oh-shadow-c, 0.45))",
        "oh-glow": "0 0 0 1px rgb(var(--oh-gold) / 0.35), 0 24px 60px -24px rgb(var(--oh-gold) / 0.55)",
      },
      maxWidth: {
        "10xl": "1440px",
      },
      fontFamily: {
        inter: ["Inter", "sans-serif"],
        spaceGrotesk: ["Space Grotesk", "sans-serif"],
        "oh-display": ["var(--font-oh-display)", "Georgia", "serif"],
        "oh-sans": ["var(--font-geist-sans)", "var(--font-oh-jp)", "system-ui", "sans-serif"],
        "oh-mono": ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        "10": "10px",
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
  plugins: [require("tailwindcss-animate")],
};
