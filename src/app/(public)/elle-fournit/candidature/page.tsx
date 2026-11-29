import { redirect } from "next/navigation";
import { ELLE_FOURNIT_FORM_PATH } from "@/lib/elle-fournit";
import { withCanal } from "@/lib/elle-fournit-public";

/**
 * /elle-fournit/candidature (adresse du chapitre 1 de la note GCL-SITE-2026-11-EF) : redirection vers le formulaire de
 * candidature de l'espace connecté. Sans session, le middleware conduit à /connexion (lien vers l'inscription conservant
 * le retour au formulaire). Le ?canal= éventuel est transmis.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ canal?: string | string[] }>;
}) {
  const { canal } = await searchParams;
  redirect(
    withCanal(ELLE_FOURNIT_FORM_PATH, Array.isArray(canal) ? canal[0] : canal),
  );
}
