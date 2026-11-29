import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Tests unitaires (fonctions pures de src/lib : garde de role, origine publique, isolement du
 * back-office). Limites a src/**\/*.test.ts : les specs Playwright (tests/e2e, tests/visual) ont
 * leur propre lanceur. `npm run test:unit`.
 */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Composants testes en jsdom (docblock `@vitest-environment jsdom`, ex. bouton « Parler à quelqu'un ») : JSX automatique.
  esbuild: { jsx: "automatic" },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
