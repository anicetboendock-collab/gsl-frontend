"use client";

import { RegistrationFichePage } from "@/components/registration/fiche-page";

/** « Ma fiche d'enregistrement » de l'espace (fiche etudiant, servie par l'API). */
export default function FicheEnregistrementPage() {
  return <RegistrationFichePage slug="etudiant" />;
}
