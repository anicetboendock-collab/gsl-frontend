// Fixtures dorees du moteur TCO : rejoue chaque cas (outil, onglet, etat natif du calculateur, parametres
// financiers) dans les calculateurs HTML de reference, sous Chromium sans interface (Playwright), et releve
// l'etat, les lignes de resultats (`rows()` de l'onglet, doubles exacts), `GCL.fin()` et le texte affiche.
// Les cas sont lus dans un fichier JSON ayant la forme des fixtures : la fixture existante sert d'entree.
//
//   node docs/tco/generer_fixtures.js docs/tco/prototypes backend/tco/tests/fixtures/prototype_golden.json /tmp/sortie.json
//
// Le texte releve recoit la substitution « Jury Souverain » -> « Jury Spécial » (dossier des contenus v1.8,
// voir docs/tco/moteur-tco.md, § 10). Aucun acces reseau (polices Google bloquees).
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const [dir, casesFile, outFile] = process.argv.slice(2);
const FILES = { DO: "calculateur_tco_gcl.html", PME: "argumentaire_tco_pme_gcl.html", ETU: "viabilite_chercheurs_gcl.html" };
const KEYS = {
  "DO/equip": "gcl-tco-v1", "PME/equip": "gcl-tco-pme-v1", "DO/intrant": "gcl-tco-intrant-v1", "PME/intrant": "gcl-tco-intrant-v1",
  "DO/service": "gcl-tco-service-v1", "PME/service": "gcl-tco-service-v1", "PME/imp": "gcl-tco-import-v1", "ETU/etu": "gcl-viab-chercheur-v1",
};
const TABBTN = { equip: "tabEquip", intrant: "tabIntr", service: "tabServ", imp: "tabImp" };
const OUT = { "DO/equip": "#resBody", "PME/equip": "#doc", intrant: "#i_res", service: "#sv_res", imp: "#m_res_out", etu: "#fiche" };
(async () => {
  const cases = JSON.parse(fs.readFileSync(casesFile, "utf8")).map((c) => ({ ...c, finances: { gl: 4, ...c.finances } }));
  const browser = await chromium.launch();
  const out = [];
  for (const c of cases) {
    const ctx = await browser.newContext({ locale: "fr-FR" });
    await ctx.route(/^https?:/, (r) => r.abort());
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.addInitScript(([key, state, fin]) => {
      localStorage.clear();
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem("gcl-fin", JSON.stringify(fin));
      window.__REG = {};
      let g;
      Object.defineProperty(window, "GCL", {
        configurable: true,
        get: () => g,
        set: (v) => { const reg = v.register; v.register = (m, api) => { window.__REG[m] = api; return reg(m, api); }; g = v; },
      });
    }, [KEYS[`${c.tool}/${c.tab}`], c.state, c.finances]);
    await page.goto("file://" + path.resolve(dir, FILES[c.tool]));
    await page.waitForTimeout(150);
    if (TABBTN[c.tab] && c.tab !== "equip") { await page.click("#" + TABBTN[c.tab]); }
    await page.evaluate(([c]) => {
      const st = c.state, eq = c.tab === "equip" ? (st.settings || st.s) : null, f = c.finances;
      const put = (id, v, ev) => { const e = document.getElementById(id); if (!e || v === undefined) return; e.value = v; e.dispatchEvent(new Event(ev || "input", { bubbles: true })); };
      put("gclR", eq ? eq.taux : f.r); put("gclG", eq ? eq.infl : f.g); put("gclGL", f.gl);
      put("gclPay", f.pay, "change"); put("gclDep", f.dep);
      window.GCL.rerender();
    }, [c]);
    await page.waitForTimeout(100);
    const sel = OUT[`${c.tool}/${c.tab}`] || OUT[c.tab];
    const got = await page.evaluate(([tab, sel]) => {
      const r = window.__REG[tab];
      return { state: JSON.parse(JSON.stringify(r.get())), rows: r.rows ? r.rows() : [], engineFin: window.GCL.fin(), text: document.querySelector(sel).innerText };
    }, [c.tab, sel]);
    if (errors.length) console.error(c.id, errors);
    got.text = got.text.replace(/Jury Souverain/g, "Jury Spécial");
    out.push({ id: c.id, tool: c.tool, tab: c.tab, finances: c.finances, note: c.note || "", ...got });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
  console.log("cas", out.length);
})();
