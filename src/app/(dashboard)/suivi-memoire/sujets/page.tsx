import { EmptyState } from "@/components/ui/misc";

/**
 * La page « Sujets et portefeuilles » est fermée (catégorie B de `docs/livrables/fonctions-plateforme-2026-11-25.md`) :
 * l'URL reste valide mais n'expose plus le module et n'est plus liée depuis le menu du suivi des mémoires.
 */
export default function GuichetSujetsPage() {
  return (
    <div className="min-w-0 space-y-4">
      <h1 className="font-display text-2xl font-bold text-foreground">Sujets du guichet</h1>
      <EmptyState
        title="Fonction fermée"
        description="Le module Sujets et portefeuilles n'est pas ouvert sur la plateforme pour le moment. Le suivi des projets reste disponible dans « Projets »."
      />
    </div>
  );
}
