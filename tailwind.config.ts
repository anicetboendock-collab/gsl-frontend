import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    container: {
      center: true,
      padding: "1.25rem",
      screens: { "2xl": "1280px" },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        surface: {
          DEFAULT: "hsl(var(--surface))",
          muted: "hsl(var(--surface-muted))",
        },
        // Bleu du logo officiel et ses teintes. 500 = 600 = #0050B8 (decor, boutons, liens, titres, bandeaux :
        // blanc dessus 7.4:1, 7.3:1 sur le fond), 700 = #003F92 (survol), 300 = #7FB0F0 (liens en mode sombre).
        // Aucun bleu nuit : la gamme s'arrete aux ombres du bleu logo.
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
        // Jaune du logo : accent principal. 400 = #F0C000 (marque). Texte dessus : quasi-noir #1C1C1C
        // (9.9:1) ; jamais de texte jaune sur fond clair.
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
        // Rouge du logo : second accent, avec parcimonie. 500 = #E80000 (decor seulement),
        // 700 = #B80000 (texte sur fond clair, 6.8:1), 300 = #FF7A70 (texte en mode sombre, 7.4:1).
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
        // Or du logo GCL (gratuite, mises en avant positives) ; nom de jeton « malachite » conserve pour ne
        // pas toucher les composants. 400 = jaune du logo #F0C000 (decor), 600 = #8A6A00 (texte blanc 5.1:1),
        // 700 = #6E5400 (texte sur la teinte 6.6:1, sur le fond 7:1).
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
        // Bandeaux sombres : bleu logo #0050B8 (#003F92 en mode sombre).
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
        cta: {
          DEFAULT: "hsl(var(--cta))",
          foreground: "hsl(var(--cta-foreground))",
          hover: "hsl(var(--cta-hover))",
        },
        success: { DEFAULT: "#15803d", foreground: "#ecfdf3" },
        warning: { DEFAULT: "#b45309", foreground: "#fffbeb" },
        danger: { DEFAULT: "#b91c1c", foreground: "#fef2f2" },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.5rem",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
      },
      fontSize: {
        // Echelle editoriale fluide (titres d'affichage en Lora, serif : interlettrage neutre a tres
        // legerement resserre aux grandes tailles, interlignage 1.1 pour H1, 1.2 pour H2).
        "display-xl": ["clamp(2.35rem, 3.9vw + 1rem, 4.6rem)", { lineHeight: "1.1", letterSpacing: "-0.01em" }],
        "display-lg": ["clamp(2.05rem, 2.7vw + 1rem, 3.6rem)", { lineHeight: "1.12", letterSpacing: "-0.01em" }],
        "display-md": ["clamp(1.65rem, 1.5vw + 1.05rem, 2.6rem)", { lineHeight: "1.2", letterSpacing: "-0.005em" }],
        "display-sm": ["clamp(1.35rem, 0.8vw + 1.05rem, 1.9rem)", { lineHeight: "1.25", letterSpacing: "0" }],
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.6s ease-out both",
        "pulse-soft": "pulse-soft 2.4s ease-in-out infinite",
      },
      backgroundImage: {
        "grid-pattern":
          "linear-gradient(to right, hsl(var(--border)) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--border)) 1px, transparent 1px)",
      },
    },
  },
  plugins: [],
};

export default config;
