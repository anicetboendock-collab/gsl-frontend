"use client";

import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { apiClient } from "@/lib/api-client";

/**
 * Cle de securite des agents KYU (KYU-SEC-05, contrat §7). Les options du
 * serveur sont au format JSON WebAuthn (champs binaires en base64url) ;
 * `@simplewebauthn/browser` les decode et encode la reponse. `credential` est
 * envoye comme CHAINE JSON pour que la conversion camelCase/snake_case du
 * serveur ne l'altere pas.
 */

export function webauthnSupported(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential !== "undefined";
}

export async function registerSecurityKey(name: string): Promise<void> {
  const options = await apiClient.post<{ publicKey: PublicKeyCredentialCreationOptionsJSON }>("/kyu/webauthn/enregistrement/options");
  const credential = await startRegistration({ optionsJSON: options.data!.publicKey });
  await apiClient.post("/kyu/webauthn/enregistrement", { credential: JSON.stringify(credential), name });
}

export async function presentSecurityKey(): Promise<void> {
  const options = await apiClient.post<{ publicKey: PublicKeyCredentialRequestOptionsJSON }>("/kyu/webauthn/authentification/options");
  const credential = await startAuthentication({ optionsJSON: options.data!.publicKey });
  await apiClient.post("/kyu/webauthn/authentification", { credential: JSON.stringify(credential) });
}

/** Message lisible pour les erreurs du navigateur (annulation, cle absente, delai depasse). */
export function webauthnErrorMessage(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError") return "Opération annulée ou délai dépassé. Branchez votre clé de sécurité et touchez-la quand elle clignote.";
  if (name === "InvalidStateError") return "Cette clé est déjà enregistrée pour votre compte.";
  if (name === "NotSupportedError") return "Ce navigateur ne prend pas en charge les clés de sécurité.";
  return error instanceof Error ? error.message : "Opération impossible.";
}
