import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { robots: { index: false } };

/** Cible du champ « Numéro de l'attestation » de /index-lso (formulaire GET, sans JavaScript). */
export default async function VerifierRedirect({ searchParams }: { searchParams: Promise<{ numero?: string | string[] }> }) {
  const raw = (await searchParams).numero;
  const numero = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase().slice(0, 20);
  redirect(numero ? `/lso/verifier/${encodeURIComponent(numero)}` : "/index-lso#verifier");
}
