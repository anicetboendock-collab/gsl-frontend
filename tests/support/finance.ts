import type { Browser } from "@playwright/test";
import { newIsolatedSession, type IsolatedSession } from "./context";
import { loginInternalOfficer } from "./internal";

/**
 * Comptes de demonstration de la transparence financiere (dossier v3.1, Partie E) : MFA obligatoire,
 * secrets TOTP connus (backend/core/demo/finance_seed.py). Donnees fictives marquees « EXEMPLE ».
 */
export const FINANCE_ACCOUNTS = {
  manager: { email: "finances@gcl.demo.cd", secret: "GCLDEMOFINANCESGESTIONAAAAAAAAAA", home: "/finances" },
  payer: { email: "paiements@gcl.demo.cd", secret: "GCLDEMOFINANCESPAIEMENTSAAAAAAAA", home: "/finances" },
  pm1: { email: "chef.projet1@gcl.demo.cd", secret: "GCLDEMOCHEFPROJETUNAAAAAAAAAAAAA", home: "/chef-projet" },
  pm2: { email: "chef.projet2@gcl.demo.cd", secret: "GCLDEMOCHEFPROJETDEUXAAAAAAAAAAA", home: "/chef-projet" },
  validator: { email: "validation@gcl.demo.cd", secret: "GCLDEMOVALIDATIONDEPENSESAAAAAAA", home: "/validation-depenses" },
  coordinator: { email: "coordination@gcl.demo.cd", secret: "GCLDEMOCOORDINATIONAAAAAAAAAAAAA", home: "/coordination" },
  auditor: { email: "audit.financier@gcl.demo.cd", secret: "GCLDEMOAUDITFINANCIERAAAAAAAAAAA", home: "/audit-financier" },
  partnerLevel1: { email: "partenaire.kivu@gcl.demo.cd", secret: "GCLDEMOPARTENAIREKIVUAAAAAAAAAAA", home: "/partenaire/transparence" },
  partnerLevel2: { email: "partenaire.katanga@gcl.demo.cd", secret: "GCLDEMOPARTENAIREKATANGAAAAAAAAA", home: "/partenaire/transparence" },
  partnerLevel3: { email: "partenaire.lualaba@gcl.demo.cd", secret: "GCLDEMOPARTENAIRELUALABAAAAAAAAA", home: "/partenaire/transparence" },
} as const;

export type FinanceAccount = keyof typeof FINANCE_ACCOUNTS;

/** Contexte isole connecte avec mot de passe et code TOTP. */
export async function financeSession(browser: Browser, account: FinanceAccount): Promise<IsolatedSession> {
  const session = await newIsolatedSession(browser);
  const { email, secret } = FINANCE_ACCOUNTS[account];
  await loginInternalOfficer(session.page, email, secret);
  return session;
}
