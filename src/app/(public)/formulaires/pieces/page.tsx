import type { Metadata } from "next";
import { Suspense } from "react";
import { FormPage } from "@/components/public-forms/page-layout";
import { PiecesUpload } from "@/components/soutiens/pieces-upload";

export const metadata: Metadata = {
  title: "Joindre les documents de votre dossier",
  description: "Dépôt sécurisé des pièces demandées par Génération Contenu Local.",
  robots: { index: false, follow: false },
};

export default function PiecesPage() {
  return (
    <FormPage
      title="Joindre les documents de votre dossier"
      intro={<p>Lien personnel envoyé par GCL, valable 14 jours. Les fichiers sont analysés, chiffrés et consultés uniquement par GCL.</p>}
    >
      <Suspense fallback={null}>
        <PiecesUpload defaultOpen />
      </Suspense>
    </FormPage>
  );
}
