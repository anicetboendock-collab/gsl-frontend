
import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],

  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],

  theme: {
    container: {
      center: true,
      padding: "1.25rem",
      screens: { "2xl": "1280px" },
    },

    extend: {
      colors: {
        /* =====================================
           GCL OFFICIAL BRAND COLORS
           ===================================== */

        gcl: {
          blue: "#0050B8",
          "blue-dark": "#003F92",
          "blue-light": "#1D64C1",

          red: "#E80000",
          "red-dark": "#B80000",

          yellow: "#F0C000",
          "yellow-light": "#FFF5CC",
        },

        /* =====================================
           BASE DESIGN TOKENS
           ===================================== */

        border: "hsl(var(--border))",
        ring: "hsl(var(--ring))",

        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",

        surface: {
          DEFAULT: "hsl(var(--surface))",
          muted: "hsl(var(--surface-muted))",
        },

        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },

        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },

        input: "hsl(var(--input))",

        /* Voile derrière les modales */
        overlay: "hsl(var(--overlay) / <alpha-value>)",

        /* =====================================
           PRIMARY - GCL BLUE
           ===================================== */

        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",

          50: "#eef4fc",
          100: "#d6e5f8",
          200: "#adc9f0",
          300: "#7fb0f0",
          400: "#3d82db",
          500: "#0050b8",
          600: "#0050b8",
          700: "#003f92",
          800: "#00377f",
          900: "#002e6b",
        },

        /* =====================================
           ACCENT - GCL YELLOW
           ===================================== */

        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",

          50: "#fffbe6",
          100: "#fdf2bf",
          200: "#fae58a",
          300: "#f5d24a",
          400: "#f0c000",
          500: "#d9ad00",
          600: "#b38f00",
          700: "#806600",
          800: "#665200",
          900: "#4d3e00",
          950: "#2e2500",
        },

        /* =====================================
           FLAME - GCL RED
           ===================================== */

        flame: {
          DEFAULT: "hsl(var(--flame))",

          50: "#fff0f0",
          100: "#ffdcdc",
          200: "#ffb8b8",
          300: "#ff7a70",
          400: "#ff3b30",
          500: "#e80000",
          600: "#cc0000",
          700: "#b80000",
          800: "#8f0000",
          900: "#6b0000",
          950: "#3d0000",
        },

        /* =====================================
           MALACHITE - GOLD BRAND PALETTE
           ===================================== */

        malachite: {
          DEFAULT: "hsl(var(--malachite))",
          tint: "hsl(var(--malachite-tint))",

          50: "#fffbeb",
          100: "#fff5cc",
          200: "#ffe98a",
          300: "#ffdd4d",
          400: "#f0c000",
          500: "#c99e00",
          600: "#8a6a00",
          700: "#6e5400",
          800: "#574300",
          900: "#3f3000",
          950: "#2a2000",
        },

        /* =====================================
           PUBLIC WEBSITE COLORS
           ===================================== */

        ink: {
          DEFAULT: "hsl(var(--ink))",
          foreground: "hsl(var(--ink-foreground))",
        },

        heading: "hsl(var(--heading))",
        kicker: "hsl(var(--kicker))",

        sun: "hsl(var(--sun))",
        mark: "hsl(var(--mark))",

        line: "hsl(var(--line))",
        dot: "hsl(var(--dot))",

        /* =====================================
           CALL TO ACTION
           ===================================== */

        cta: {
          DEFAULT: "hsl(var(--cta))",
          foreground: "hsl(var(--cta-foreground))",
          hover: "hsl(var(--cta-hover))",
        },

        /* =====================================
           TCO CHART COLORS
           ===================================== */

        tco: {
          navy: "var(--tco-navy)",
          "navy-2": "var(--tco-navy-2)",

          copper: "var(--tco-copper)",
          "copper-2": "var(--tco-copper-2)",
          "copper-3": "var(--tco-copper-3)",

          malachite: "var(--tco-malachite)",
          alert: "var(--tco-alert)",
          violet: "var(--tco-violet)",
          slate: "var(--tco-slate)",
          blue: "var(--tco-blue)",
        },

        /* =====================================
           STATUS COLORS
           ===================================== */

        success: {
          DEFAULT: "#126c33",
          foreground: "#ecfdf3",
        },

        warning: {
          DEFAULT: "#9a4708",
          foreground: "#fffbeb",
        },

        danger: {
          DEFAULT: "#b91c1c",
          foreground: "#fef2f2",
        },

        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
      },

      /* =====================================
         BORDER RADIUS
         ===================================== */

      borderRadius: {
        DEFAULT: "var(--radius)",
        sm: "calc(var(--radius) - 2px)",
        md: "var(--radius)",
        lg: "calc(var(--radius) + 4px)",
        xl: "1rem",
        "2xl": "1.5rem",
      },

      /* =====================================
         SHADOWS
         ===================================== */

      boxShadow: {
        xs: "var(--shadow-xs)",
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
        footer: "var(--shadow-footer)",
      },

      /* =====================================
         TYPOGRAPHY
         ===================================== */

      fontFamily: {
        sans: [
          "var(--font-sans, ui-sans-serif)",
          "system-ui",
          "sans-serif",
        ],

        display: [
          "var(--font-display, ui-serif)",
          "Georgia",
          "serif",
        ],
      },

      fontSize: {
        "display-xl": [
          "clamp(2.35rem, 3.9vw + 1rem, 4.6rem)",
          {
            lineHeight: "1.1",
            letterSpacing: "-0.01em",
          },
        ],

        "display-lg": [
          "clamp(2.05rem, 2.7vw + 1rem, 3.6rem)",
          {
            lineHeight: "1.12",
            letterSpacing: "-0.01em",
          },
        ],

        "display-md": [
          "clamp(1.65rem, 1.5vw + 1.05rem, 2.6rem)",
          {
            lineHeight: "1.2",
            letterSpacing: "-0.005em",
          },
        ],

        "display-sm": [
          "clamp(1.35rem, 0.8vw + 1.05rem, 1.9rem)",
          {
            lineHeight: "1.25",
            letterSpacing: "0",
          },
        ],
      },

      /* =====================================
         ANIMATIONS
         ===================================== */

      keyframes: {
        "fade-up": {
          "0%": {
            opacity: "0",
            transform: "translateY(12px)",
          },

          "100%": {
            opacity: "1",
            transform: "translateY(0)",
          },
        },

        "pulse-soft": {
          "0%, 100%": {
            opacity: "1",
          },

          "50%": {
            opacity: "0.6",
          },
        },
      },

      animation: {
        "fade-up": "fade-up 0.6s ease-out both",
        "pulse-soft": "pulse-soft 2.4s ease-in-out infinite",
      },

      /* =====================================
         BACKGROUND PATTERNS
         ===================================== */

      backgroundImage: {
        "grid-pattern":
          "linear-gradient(to right, hsl(var(--border)) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--border)) 1px, transparent 1px)",
      },
    },
  },

  plugins: [],
};

export default config;
