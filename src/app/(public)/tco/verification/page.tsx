import type { Metadata } from "next";
import { Container, SectionHeading } from "@/components/ui/misc";
import { FingerprintForm } from "@/components/tco/verification";

export const metadata: Metadata = {
  title: "Vérifier un rapport TCO",
  description: "Vérifiez qu'un rapport TCO ou une fiche de viabilité correspond à une version enregistrée et signée sur la plateforme GCL.",
};

export default function TcoVerificationPage() {
  return (
    <Container className="py-16">
      <SectionHeading
        eyebrow="Calculateurs TCO"
        title="Vérifier un rapport"
        description="Chaque rapport PDF porte l'empreinte SHA-256 de la version qu'il présente et un QR code. Saisissez l'empreinte pour vérifier qu'elle correspond à une version enregistrée sur la plateforme, et si elle a été signée."
      />
      <div className="mt-10 max-w-2xl">
        <FingerprintForm />
      </div>
    </Container>
  );
}
