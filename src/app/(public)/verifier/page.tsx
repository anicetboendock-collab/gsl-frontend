import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import type { ReactNode } from "react";
import { Container } from "@/components/ui/misc";
import { SideIllustration } from "@/components/public/visuels";
import { VerificationForm } from "@/components/dashboard/verification-form";

export const metadata: Metadata = pageMetadata({
  title: "Vérifier une attestation",
  description: "Vérifiez l'authenticité d'un document délivré par l'Incubateur Génération Contenu Local à l'aide de son code de vérification.",
  path: "/verifier",
});

/**
 * Types de documents vérifiables (note GCL-SITE-2026-11-COR, section 7), dans l'ordre de la note. Chaque ligne indique
 * ce qu'il faut saisir : le formulaire oriente vers la bonne page de vérification.
 */
const VERIFIABLE: { type: string; how: ReactNode }[] = [
  { type: "Attestation GCL des MPME", how: <>code de vérification imprimé sur l&apos;attestation (ABCD-EFGH-JKLM).</> },
  { type: "Label Génération Contenu Local", how: <>code de vérification imprimé sur le document du Label.</> },
  { type: "Attestation GCL de niveau de maturité", how: <>code de vérification imprimé sur l&apos;attestation.</> },
  {
    type: "Attestation LSO",
    how: (
      <>
        numéro d&apos;attestation (GCL-LSO-AAAA-NNNNN), également vérifiable depuis l&apos;
        <Link href="/index-lso" className="font-medium text-primary underline underline-offset-2">
          Index public des Licences Sociales d&apos;Opérer
        </Link>
        .
      </>
    ),
  },
  { type: "Exemplaires de classeurs", how: <>identifiant de l&apos;exemplaire (GCL-CLS-…), inscrit sous le QR code du classeur.</> },
];

/** Page publique « Verifier une attestation » (dossier des contenus, Partie C) : aucune connexion requise. */
export default function VerifierPage() {
  return (
    <Container className="relative py-16">
      <h1 className="font-display text-display-md font-bold text-heading">Vérifier une attestation</h1>
      {/* Marge droite vide sur grand écran (contenu limité à 42 rem) : attestation vérifiable, décorative. */}
      <SideIllustration name="attestation" opacity={0.6} className="absolute right-8 top-24 mt-0 max-w-[15rem] lg:hidden xl:block" />
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Les documents officiels délivrés par l&apos;Incubateur Génération Contenu Local portent un code et un QR code de vérification. Saisissez
        le code inscrit sur le document : la plateforme indique son titulaire, son objet, sa date de délivrance, sa validité et son statut.
      </p>
      <div className="mt-8 max-w-2xl">
        <VerificationForm />
      </div>
      <section className="mt-12 max-w-2xl" aria-labelledby="types-verifiables" data-testid="types-verifiables">
        <h2 id="types-verifiables" className="font-display text-xl font-bold text-heading">
          Documents vérifiables
        </h2>
        <ul className="mt-4 space-y-3 text-sm leading-relaxed text-foreground/90">
          {VERIFIABLE.map((item) => (
            <li key={item.type} className="rounded-lg border border-border bg-surface p-4">
              <strong className="font-semibold text-foreground">{item.type}</strong> : {item.how}
            </li>
          ))}
        </ul>
      </section>
    </Container>
  );
}
