import { createHmac } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { throttle } from "./rate-limit";

/**
 * Comptes de demonstration des tableaux de bord internes de l'Incubateur (dossier v3.1) :
 * double authentification obligatoire, secrets TOTP connus (backend/core/demo/internal_accounts.py).
 */
export const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? "Decouverte!2026#GCL";

export const INTERNAL_OFFICERS = {
  memoire: { email: "suivi.memoire@gcl.demo.cd", secret: "GCLDEMOSUIVIMEMOIREPROJETAAAAAAA", home: "/suivi-memoire" },
  pme: { email: "suivi.pme@gcl.demo.cd", secret: "GCLDEMOSUIVIPARCOURSPMEAAAAAAAAA", home: "/suivi-pme" },
  jurys: { email: "suivi.jurys@gcl.demo.cd", secret: "GCLDEMOSUIVIJURYSAAAAAAAAAAAAAAA", home: "/suivi-jurys" },
} as const;

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(secret: string): Buffer {
  const clean = secret.replace(/=+$/, "").toUpperCase();
  let bits = "";
  for (const char of clean) {
    const value = BASE32.indexOf(char);
    if (value < 0) throw new Error(`Secret TOTP invalide : ${char}`);
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** Code TOTP (RFC 6238 : SHA-1, 6 chiffres, pas de 30 s), comme pyotp cote serveur. */
export function totp(secret: string, now = Date.now()): string {
  const counter = Math.floor(now / 1000 / 30);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", base32Decode(secret)).update(message).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, "0");
}

/**
 * Le serveur refuse un code TOTP deja utilise (anti-rejeu) : deux connexions du meme compte dans la meme
 * fenetre de 30 s echoueraient. On attend la fenetre suivante si ce secret a deja servi dans celle-ci.
 */
// Partage par tout le processus de test (un import dynamique du module en cree une seconde instance).
const globalStore = globalThis as typeof globalThis & { __gclLastTotpStep?: Map<string, number> };
const lastTotpStep = (globalStore.__gclLastTotpStep ??= new Map<string, number>());
async function waitForFreshTotpWindow(secret: string): Promise<void> {
  const step = () => Math.floor(Date.now() / 30_000);
  if (lastTotpStep.get(secret) === step()) {
    await new Promise((resolve) => setTimeout(resolve, (step() + 1) * 30_000 - Date.now() + 500));
  }
  lastTotpStep.set(secret, step());
}

/** Connexion d'un responsable interne : mot de passe, puis code TOTP demande par le formulaire. */
export async function loginInternalOfficer(page: Page, email: string, secret: string, password = DEMO_PASSWORD): Promise<void> {
  await page.goto("/connexion");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await throttle("login");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.locator("#mfaCode")).toBeVisible({ timeout: 10_000 });
  await waitForFreshTotpWindow(secret);
  await page.locator("#mfaCode").fill(totp(secret));
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion", { timeout: 10_000 });
}
