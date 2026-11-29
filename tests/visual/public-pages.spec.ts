import { test, expect } from "@playwright/test";

const PUBLIC_PAGES: { name: string; path: string }[] = [
  { name: "home", path: "/" },
  { name: "guichets", path: "/guichets" },
  { name: "connexion", path: "/connexion" },
  { name: "inscription", path: "/inscription" },
  { name: "a-propos", path: "/a-propos" },
  { name: "parcours", path: "/etudiants-chercheurs" },
];

for (const { name, path } of PUBLIC_PAGES) {
  test(`public page renders consistently: ${path}`, async ({ page }) => {
    // Desactive les animations de montage (framer-motion) via
    // prefers-reduced-motion, respecte par src/app/globals.css - plus
    // robuste qu'un simple delai fixe pour obtenir des captures stables.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await page.waitForLoadState("load");
    await page.waitForTimeout(200); // marge de securite pour les fetchs de donnees

    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  });
}
