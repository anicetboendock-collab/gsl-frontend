"use client";

import { RegistrationFichePage } from "@/components/registration/fiche-page";

/** « Ma fiche d'enregistrement » de l'espace institution (fiche donneur-ordres, servie par l'API). */
export default function FicheEnregistrementPage() {
  return <RegistrationFichePage slug="donneur-ordres" />;
}
