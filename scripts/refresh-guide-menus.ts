/**
 * Actualise le menu lateral des captures « pendant l'action » du guide utilisateur qui ne peuvent pas
 * etre rejouees sans recreer leurs donnees (candidature deja soumise, decision deja rendue...), quand
 * seul le menu de l'espace a change depuis (commit dbe462d : « Ma fiche d'enregistrement », « Mon binôme
 * Co-Research », entrees de l'administration). Meme mecanisme que `menus` de capture-guide-scenarios.ts
 * (`refreshSidebar` de guide-capture-lib.ts) : meme compte, meme page (meme entree active), meme
 * hauteur de fenetre ; le contenu de la page reste celui de l'execution d'origine.
 *
 *   E2E_BASE_URL=http://localhost:3000 npx tsx scripts/refresh-guide-menus.ts <liste.json>
 *
 * <liste.json> : [[capture, e-mail du compte, chemin de la page, mot de passe facultatif], ...] ; e-mail « admin » :
 * administrateur ; sans mot de passe : mot de passe de demonstration commun.
 */
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { ADMIN, loadTestIds, refreshSidebar, sessionFor } from "./guide-capture-lib";

async function main() {
  const list = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as [string, string, string, string?][];
  loadTestIds();
  const browser = await chromium.launch();
  try {
    const byAccount = new Map<string, [string, string][]>();
    const passwords = new Map<string, string>();
    for (const [name, email, path, password] of list) {
      byAccount.set(email, [...(byAccount.get(email) ?? []), [name, path]]);
      if (password) passwords.set(email, password);
    }
    for (const [email, items] of byAccount) {
      const s = email === "admin" ? await sessionFor(browser, ADMIN.email, ADMIN.password) : await sessionFor(browser, email, passwords.get(email));
      for (const [name, path] of items) await refreshSidebar(s.page, name, path);
      await s.context.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
