import type { Metadata } from "next";
import { FormPage } from "@/components/public-forms/page-layout";
import { ConfiguredForm } from "@/components/public-forms/configured-form";

export const metadata: Metadata = {
  title: "Inviter le Campus Tour dans mon université",
  description:
    "Universités et instituts supérieurs : invitez le Campus Tour de Génération Contenu Local dans votre établissement, gratuitement.",
};

export default function CampusTourPage() {
  return (
    <FormPage
      title="Inviter le Campus Tour dans mon université"
      badge="Gratuit"
      intro={
        <>
          <p>
            Le Campus Tour s&apos;adresse à toutes les universités et à tous les instituts supérieurs du pays, quelle que soit leur
            province. Le Campus Tour est gratuit pour les étudiants et pour toutes les universités.
          </p>
        </>
      }
    >
      <ConfiguredForm slug="campus-tour" defaultOpen />
    </FormPage>
  );
}
