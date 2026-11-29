/**
 * Calculettes de l'assistant plan d'affaires (section 3 du document de conception) : MIROIR LIGNE A LIGNE de
 * `backend/dcl_assistant/formulas.py`, qui reste la source de verite (le serveur recalcule et seul son resultat
 * est enregistre, imprime et transmis a l'etude GCL). Ce module sert le retour instantane a l'ecran.
 *
 * Parite verifiee par `backend/dcl_assistant/tests/test_formulas_parity.py`, qui execute ce fichier (via
 * `scripts/plan-affaires-calculs.ts`) sur l'exemple de l'atelier de couture et sur des cas varies.
 * Toute modification d'une formule se fait dans les DEUX fichiers.
 *
 * Aucun import : le fichier est execute tel quel par tsx dans le test de parite.
 */

export const MONTHS = 24;
export const MAX_PRODUCTS = 5;
export const NNBSP = " ";
const EPS = 1e-9;

export type Line = { libelle?: string | null; montant?: number | string | null; deja?: boolean };
export type ProductInput = {
  nom?: string | null;
  unite?: string | null;
  couts?: Line[] | null;
  prix_vente?: number | string | null;
  ventes_debut?: number | string | null;
  ventes_6_mois?: number | string | null;
  prix_concurrents?: number | string | null;
};
export type FormulaInputs = {
  devise?: string | null;
  produits?: ProductInput[] | null;
  prix_concurrents?: number | string | null;
  materiel?: Line[] | null;
  stock?: Line[] | null;
  frais?: Line[] | null;
  fonds_roulement?: number | string | null;
  apport_montant?: number | string | null;
  charges?: Line[] | null;
  remuneration_porteur?: number | string | null;
  saison_varie?: boolean | null;
  saison_coefficients?: Record<string, number | string | null> | null;
  date_demarrage?: string | null;
};
export type FormulaParams = {
  montant_min_usd: number;
  montant_max_usd: number;
  taux_cdf_usd: number | null;
  ecart_prix_pct: number;
  arrondi_fonds_roulement: number;
};
export type Alert = { code: string; text: string; mois?: number };
export type ProductResult = {
  index: number;
  nom: string;
  unite: string;
  cout_revient: number;
  prix_vente: number | null;
  marge: number | null;
  taux_marge: number | null;
  ventes_debut: number;
  ventes_6_mois: number;
  prix_concurrents: number | null;
  ecart_concurrents_pct: number | null;
  phrase: string | null;
  alertes: Alert[];
};
export type MonthRow = {
  mois: number;
  encaissements: number;
  achats: number;
  decaissements: number;
  resultat: number;
  tresorerie_fin: number;
  negatif: boolean;
};
export type StatementRow = {
  mois: number;
  ventes: number;
  achats: number;
  marge_brute: number;
  charges_fixes: number;
  dont_remuneration: number;
  resultat: number;
};
export type Band = "DANS_FOURCHETTE" | "EN_DESSOUS" | "AU_DESSUS" | "TAUX_MANQUANT";
export type FormulaResult = {
  devise: string;
  produits: ProductResult[];
  marge_moyenne: number | null;
  charges_fixes: number;
  remuneration_porteur: number;
  seuil_unites: number | null;
  ventes_prevues_debut: number;
  resultat_mensuel_debut: number;
  resultat_mensuel_6_mois: number;
  phrase_seuil: string | null;
  premier_mois_couverture: number | null;
  besoin: {
    materiel: number;
    materiel_deja_possede: number;
    stock: number;
    frais: number;
    fonds_roulement: number;
    fonds_roulement_propose: number;
    fonds_roulement_modifie: boolean;
    total: number;
    apport: number;
    montant_demande: number;
  };
  fourchette: {
    statut: Band;
    montant_demande_usd: number | null;
    min_usd: number;
    max_usd: number;
    bornes_devise: { min: number; max: number } | null;
    taux_cdf_usd: number | null;
  };
  tresorerie: MonthRow[];
  mois_negatifs: number[];
  fonds_roulement_conseille: number | null;
  compte_exploitation: StatementRow[];
  alertes: Alert[];
};

// --- Arithmetique (identique a la version Python) ------------------------------------------------------

export function num(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === "boolean") return null;
  let x: number;
  if (typeof value === "number") {
    x = value;
  } else {
    const text = String(value).trim().split(NNBSP).join("").split(" ").join("").split(" ").join("").split(",").join(".");
    if (!text) return null;
    // float() Python : refuse tout texte qui n'est pas un nombre complet.
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(text)) return null;
    x = Number(text);
  }
  return Number.isFinite(x) ? x : null;
}

const z = (value: unknown): number => num(value) ?? 0;

export function round2(x: number): number {
  const sign = x < 0 ? -1 : 1;
  return (sign * Math.floor(Math.abs(x) * 100 + 0.5 + EPS)) / 100;
}

export function ceilSafe(x: number): number {
  return Math.ceil(Math.floor(x * 1e6 + 0.5) / 1e6);
}

function ceilTo(x: number, step: number): number {
  if (step <= 0) return round2(x);
  return ceilSafe(x / step) * step;
}

function total(lines: Line[] | null | undefined): number {
  return (lines ?? []).reduce((s, line) => (line && typeof line === "object" ? s + z(line.montant) : s), 0);
}

// --- Mise en forme (identique a la version Python) ----------------------------------------------------

export function fmtNumber(x: number | null | undefined): string {
  if (x === null || x === undefined) return "-";
  const v = round2(x);
  const negative = v < 0;
  const cents = Math.floor(Math.abs(v) * 100 + 0.5);
  const whole = Math.floor(cents / 100);
  const dec = cents % 100;
  let digits = String(whole);
  const groups: string[] = [];
  while (digits.length > 3) {
    groups.unshift(digits.slice(-3));
    digits = digits.slice(0, -3);
  }
  groups.unshift(digits);
  let text = groups.join(NNBSP);
  if (dec) text += "," + String(dec).padStart(2, "0").replace(/0+$/, "");
  return (negative && cents ? "-" : "") + text;
}

export function fmtMoney(x: number | null | undefined, currency: string): string {
  return x === null || x === undefined ? "-" : `${fmtNumber(x)} ${currency}`;
}

function isUpper(ch: string): boolean {
  return ch !== ch.toLowerCase() && ch === ch.toUpperCase();
}

export function lowerFirst(text: string): string {
  const t = (text ?? "").trim();
  if (t.length >= 2 && isUpper(t.charAt(1))) return t;
  return t.charAt(0).toLowerCase() + t.slice(1);
}

const STOP_WORDS = ["de", "du", "des", "à", "au", "aux", "pour", "en"];
const AL_EXCEPTIONS = ["bal", "festival", "récital", "carnaval", "chacal"];

function pluralWord(word: string): string {
  const lower = word.toLowerCase();
  if (/[sxz]$/.test(lower)) return word;
  if (lower.endsWith("au") || lower.endsWith("eu")) return word + "x";
  if (lower.endsWith("al") && !AL_EXCEPTIONS.includes(lower)) return word.slice(0, -2) + "aux";
  return word + "s";
}

export function plural(label: string, count: number): string {
  const text = lowerFirst(label || "unité");
  if (Math.abs(count) <= 1) return text;
  let stop = false;
  return text
    .split(" ")
    .map((word) => {
      const lower = word.toLowerCase();
      if (!stop && (STOP_WORDS.includes(lower) || lower.startsWith("d’") || lower.startsWith("d'"))) stop = true;
      return stop || !word ? word : pluralWord(word);
    })
    .join(" ");
}

/** `str.format` Python minimal : remplace `{nom}` par la valeur. */
function fill(template: string | undefined, values: Record<string, string | number>): string {
  return (template ?? "").replace(/\{(\w+)\}/g, (m, key: string) => (key in values ? String(values[key]) : m));
}

// --- Calculs ------------------------------------------------------------------------------------------

function calendarMonth(startMonth: number, m: number): number {
  return ((startMonth - 1 + m - 1) % 12) + 1;
}

function startMonthOf(dateText: unknown): number {
  if (typeof dateText === "string" && dateText.length >= 7 && dateText.charAt(4) === "-") {
    const month = Number(dateText.slice(5, 7));
    if (Number.isInteger(month) && month >= 1 && month <= 12) return month;
  }
  return 1;
}

function coefficient(inputs: FormulaInputs, month: number): number {
  if (!inputs.saison_varie) return 1;
  const value = num((inputs.saison_coefficients ?? {})[String(month)]);
  return value === null ? 1 : Math.max(value, 0) / 100;
}

type Work = ProductResult & { _cost: number; _price: number; _start: number; _later: number };

export function compute(inputs: FormulaInputs, params: FormulaParams, templates: Record<string, string> = {}): FormulaResult {
  const tpl = templates;
  const currency = inputs.devise || "USD";
  const productsIn = (inputs.produits ?? []).filter((p) => p && typeof p === "object").slice(0, MAX_PRODUCTS);
  const step3Competitor = num(inputs.prix_concurrents);
  const gapLimit = z(params.ecart_prix_pct);

  // 3.1 Cout de revient, marge, taux de marge
  const products: Work[] = productsIn.map((p, index) => {
    const cost = total(p.couts);
    const price = num(p.prix_vente);
    const margin = price === null ? null : price - cost;
    const rate = price === null || price <= 0 || margin === null ? null : (margin / price) * 100;
    const start = z(p.ventes_debut);
    const laterRaw = num(p.ventes_6_mois);
    const later = laterRaw === null ? start : laterRaw;
    let competitor = num(p.prix_concurrents);
    if (competitor === null && index === 0) competitor = step3Competitor;
    const alerts: Alert[] = [];
    const name = (p.nom ?? "").trim() || `Produit ${index + 1}`;
    if (price !== null && price < cost - EPS) {
      alerts.push({
        code: "PRIX_SOUS_COUT",
        text: fill(tpl["alert.prix_sous_cout"], { produit: name, prix: fmtMoney(price, currency), cout: fmtMoney(cost, currency) }),
      });
    }
    let gap: number | null = null;
    if (price !== null && competitor !== null && competitor > 0) {
      gap = (Math.abs(price - competitor) / competitor) * 100;
      if (gap > gapLimit + EPS) {
        alerts.push({
          code: "PRIX_CONCURRENTS",
          text: fill(tpl["alert.prix_concurrents"], {
            produit: name,
            prix: fmtMoney(price, currency),
            concurrent: fmtMoney(competitor, currency),
            ecart: fmtNumber(gap),
          }),
        });
      }
    }
    const sentence =
      price !== null && margin !== null
        ? fill(tpl["calc.marge_phrase"], { produit: lowerFirst(name), prix: fmtMoney(price, currency), marge: fmtMoney(margin, currency) })
        : null;
    return {
      index,
      nom: name,
      unite: (p.unite ?? "").trim(),
      cout_revient: round2(cost),
      prix_vente: price === null ? null : round2(price),
      marge: margin === null ? null : round2(margin),
      taux_marge: rate === null ? null : round2(rate),
      ventes_debut: round2(start),
      ventes_6_mois: round2(later),
      prix_concurrents: competitor === null ? null : round2(competitor),
      ecart_concurrents_pct: gap === null ? null : round2(gap),
      phrase: sentence,
      alertes: alerts,
      _cost: cost,
      _price: z(price),
      _start: start,
      _later: later,
    };
  });

  // 3.3 Charges fixes et seuil de rentabilite
  const pay = z(inputs.remuneration_porteur);
  const fixed = total(inputs.charges) + pay;
  const priced = products.filter((p) => p.prix_vente !== null);
  const planned = priced.reduce((s, p) => s + p._start, 0);
  let avgMargin: number | null;
  if (planned > 0) avgMargin = priced.reduce((s, p) => s + (p._price - p._cost) * p._start, 0) / planned;
  else if (priced.length) avgMargin = priced.reduce((s, p) => s + (p._price - p._cost), 0) / priced.length;
  else avgMargin = null;
  let threshold: number | null = null;
  if (avgMargin !== null && avgMargin > EPS) threshold = fixed > 0 ? ceilSafe(fixed / avgMargin) : 0;
  const resultStart = priced.reduce((s, p) => s + (p._price - p._cost) * p._start, 0) - fixed;
  const resultLater = priced.reduce((s, p) => s + (p._price - p._cost) * p._later, 0) - fixed;

  // 3.4 Plan de tresorerie (flux du mois, sans fonds de roulement)
  const startMonth = startMonthOf(inputs.date_demarrage);
  const flows: [number, number, number][] = [];
  for (let m = 1; m <= MONTHS; m++) {
    const coef = coefficient(inputs, calendarMonth(startMonth, m));
    let sales = 0;
    let purchases = 0;
    for (const p of priced) {
      const units = (m <= 6 ? p._start : p._later) * coef;
      sales += units * p._price;
      purchases += units * p._cost;
    }
    flows.push([m, sales, purchases]);
  }

  // 3.2 Fonds de roulement propose
  let cumulative = 0;
  let trough = 0;
  for (const [, sales, purchases] of flows) {
    cumulative += sales - purchases - fixed;
    trough = Math.min(trough, cumulative);
  }
  const rounding = z(params.arrondi_fonds_roulement);
  const proposedFdr = Math.max(-trough, fixed) > EPS ? ceilTo(Math.max(-trough, fixed), rounding) : 0;
  const declaredFdr = num(inputs.fonds_roulement);
  const fdr = declaredFdr === null ? proposedFdr : declaredFdr;

  const months: MonthRow[] = [];
  let cash = fdr;
  let lowest: number | null = null;
  let firstCovered: number | null = null;
  for (const [m, sales, purchases] of flows) {
    const outflow = purchases + fixed;
    const result = sales - outflow;
    cash += result;
    if (firstCovered === null && result >= -EPS) firstCovered = m;
    if (lowest === null || cash < lowest) lowest = cash;
    months.push({
      mois: m,
      encaissements: round2(sales),
      achats: round2(purchases),
      decaissements: round2(outflow),
      resultat: round2(result),
      tresorerie_fin: round2(cash),
      negatif: cash < -0.005,
    });
  }
  const negativeMonths = months.filter((r) => r.negatif).map((r) => r.mois);
  const alerts: Alert[] = [];
  let cashProposal: number | null = null;
  if (negativeMonths.length && lowest !== null) {
    cashProposal = ceilTo(fdr - lowest, rounding);
    const firstNegative = months.find((r) => r.negatif)!;
    alerts.push({
      code: "TRESORERIE_NEGATIVE",
      mois: negativeMonths[0],
      text: fill(tpl["alert.tresorerie_negative"], {
        mois: negativeMonths[0]!,
        montant: fmtMoney(firstNegative.tresorerie_fin, currency),
        propose: fmtMoney(cashProposal, currency),
      }),
    });
  }

  // 3.2 Besoin de demarrage et montant demande
  const equipment = total(inputs.materiel);
  const stock = total(inputs.stock);
  const costs = total(inputs.frais);
  const owned = (inputs.materiel ?? []).reduce((s, line) => (line && typeof line === "object" && line.deja ? s + z(line.montant) : s), 0);
  const need = equipment + stock + costs + fdr;
  const contribution = Math.max(z(inputs.apport_montant), 0);
  const requested = Math.max(need - contribution, 0);

  // 1.5 Fourchette du montant demande
  const low = z(params.montant_min_usd);
  const high = z(params.montant_max_usd);
  const rate = num(params.taux_cdf_usd);
  const requestedUsd = currency === "USD" ? requested : rate && rate > 0 ? requested / rate : null;
  let band: Band;
  if (requestedUsd === null) band = "TAUX_MANQUANT";
  else if (requestedUsd < low - EPS) band = "EN_DESSOUS";
  else if (requestedUsd > high + EPS) band = "AU_DESSUS";
  else band = "DANS_FOURCHETTE";
  const boundsLocal =
    currency === "USD"
      ? { min: round2(low), max: round2(high) }
      : rate && rate > 0
        ? { min: round2(low * rate), max: round2(high * rate) }
        : null;

  // Phrase du seuil
  let thresholdSentence: string | null = null;
  if (threshold !== null && priced.length) {
    const unitLabel = priced.length === 1 ? priced[0]!.unite || priced[0]!.nom : "unité";
    const unitsText = plural(unitLabel, threshold);
    let suite: string;
    if (planned >= threshold - EPS) {
      const gapUnits = planned - threshold;
      suite = fill(tpl["calc.seuil_ok"], { ecart: fmtNumber(gapUnits), unites: plural(unitLabel, gapUnits) });
    } else if (firstCovered !== null) {
      suite = fill(tpl["calc.seuil_plus_tard"], { mois: firstCovered });
    } else {
      suite = tpl["calc.seuil_ko"] ?? "";
    }
    thresholdSentence = fill(tpl["calc.seuil_phrase"], {
      seuil: fmtNumber(threshold),
      unites: unitsText,
      remuneration: pay > 0 ? (tpl["calc.seuil_remuneration"] ?? "") : "",
      ventes: fmtNumber(planned),
      suite,
    });
  }

  const statement: StatementRow[] = [1, 6, 12, 24].map((m) => {
    const row = months[m - 1]!;
    return {
      mois: m,
      ventes: row.encaissements,
      achats: row.achats,
      marge_brute: round2(row.encaissements - row.achats),
      charges_fixes: round2(fixed),
      dont_remuneration: round2(pay),
      resultat: row.resultat,
    };
  });

  return {
    devise: currency,
    produits: products.map(({ _cost, _price, _start, _later, ...rest }) => {
      void _cost;
      void _price;
      void _start;
      void _later;
      return rest;
    }),
    marge_moyenne: avgMargin === null ? null : round2(avgMargin),
    charges_fixes: round2(fixed),
    remuneration_porteur: round2(pay),
    seuil_unites: threshold,
    ventes_prevues_debut: round2(planned),
    resultat_mensuel_debut: round2(resultStart),
    resultat_mensuel_6_mois: round2(resultLater),
    phrase_seuil: thresholdSentence,
    premier_mois_couverture: firstCovered,
    besoin: {
      materiel: round2(equipment),
      materiel_deja_possede: round2(owned),
      stock: round2(stock),
      frais: round2(costs),
      fonds_roulement: round2(fdr),
      fonds_roulement_propose: round2(proposedFdr),
      fonds_roulement_modifie: declaredFdr !== null,
      total: round2(need),
      apport: round2(contribution),
      montant_demande: round2(requested),
    },
    fourchette: {
      statut: band,
      montant_demande_usd: requestedUsd === null ? null : round2(requestedUsd),
      min_usd: round2(low),
      max_usd: round2(high),
      bornes_devise: boundsLocal,
      taux_cdf_usd: rate,
    },
    tresorerie: months,
    mois_negatifs: negativeMonths,
    fonds_roulement_conseille: cashProposal === null ? null : round2(cashProposal),
    compte_exploitation: statement,
    alertes: alerts,
  };
}
