"use client";

/**
 * Preuve de travail anti-robot (ALTCHA, auto-hebergee — MoU tableau 15).
 * Le serveur fournit un defi signe ; on cherche n tel que sha256(sel + n) = defi,
 * puis on renvoie la solution encodee en base64. Aucun service tiers ni cookie.
 */
interface AltchaChallenge {
  algorithm: string;
  challenge: string;
  maxnumber: number;
  salt: string;
  signature: string;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function solveAltcha(): Promise<string> {
  const res = await fetch("/api/v1/anti-robot/defi", { credentials: "include" });
  if (!res.ok) throw new Error("Verification anti-robot indisponible.");
  const challenge = (await res.json()) as AltchaChallenge;
  for (let n = 0; n <= challenge.maxnumber; n++) {
    if ((await sha256Hex(`${challenge.salt}${n}`)) === challenge.challenge) {
      const payload = { algorithm: challenge.algorithm, challenge: challenge.challenge, number: n, salt: challenge.salt, signature: challenge.signature };
      return btoa(JSON.stringify(payload));
    }
  }
  throw new Error("Verification anti-robot impossible.");
}
