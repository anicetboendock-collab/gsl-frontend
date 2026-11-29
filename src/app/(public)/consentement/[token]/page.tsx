import type { Metadata } from "next";
import { Container } from "@/components/ui/misc";
import { ConsentPage } from "@/components/ownership-registry/consent";

export const metadata: Metadata = { title: "Consentement d'un bénéficiaire effectif", robots: { index: false, follow: false } };

/** Lien sécurisé à usage unique envoyé à un bénéficiaire effectif déclaré (Registre GCL de la propriété réelle). */
export default async function ConsentementPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <Container className="max-w-3xl py-12">
      <h1 className="font-display text-display-md font-bold text-heading">Votre consentement : Registre GCL de la propriété réelle</h1>
      <div className="mt-8">
        <ConsentPage token={token} />
      </div>
    </Container>
  );
}
