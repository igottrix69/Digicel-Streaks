import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Semantic tokens — driven by CSS variables so light/dark are fully themed.
        background: "var(--background)",
        foreground: "var(--foreground)",
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        subtle: "var(--subtle)",
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        sidebar: {
          DEFAULT: "var(--sidebar)",
          foreground: "var(--sidebar-foreground)",
          muted: "var(--sidebar-muted)",
          border: "var(--sidebar-border)",
          hover: "var(--sidebar-hover)",
          active: "var(--sidebar-active)",
        },
        // Digicel brand palette
        brand: {
          DEFAULT: "var(--brand)",
          dark: "var(--brand-dark)",
          fg: "var(--brand-foreground)",
        },
        navy: "var(--navy)",
        success: {
          DEFAULT: "var(--success)",
          fg: "var(--success-foreground)",
        },
        danger: {
          DEFAULT: "var(--danger)",
          fg: "var(--danger-foreground)",
        },
        warning: "var(--warning)",
        // Soft tint tokens (pre-mixed, so they render correctly in both themes)
        "brand-soft": "var(--brand-soft)",
        "navy-soft": "var(--navy-soft)",
        "success-soft": "var(--success-soft)",
        "danger-soft": "var(--danger-soft)",
        "warning-soft": "var(--warning-soft)",
        "row-selected": "var(--row-selected)",
        // Chart series tokens
        "chart-k3": "var(--chart-k3)",
        "chart-k5": "var(--chart-k5)",
        "chart-combined": "var(--chart-combined)",
        "chart-grid": "var(--chart-grid)",
        "chart-axis": "var(--chart-axis)",
      },
      borderRadius: {
        lg: "0.875rem",
        xl: "1.125rem",
        "2xl": "1.5rem",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
      },
      fontFamily: {
        sans: [
          "Arial",
          "Helvetica",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.25s ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
