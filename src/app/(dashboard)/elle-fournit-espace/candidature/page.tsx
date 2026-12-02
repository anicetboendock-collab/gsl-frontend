import Link from "next/link";
import { ExternalLink, Lock } from "lucide-react";
import { ELLE_FOURNIT_FORM_PATH } from "@/lib/elle-fournit";
import { OwnershipDeclarationModal } from "@/components/elle-fournit/espace/declaration-modal";

export default function ElleFournitCandidatureFormPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Ma candidature & Propriété effective</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Dossier Bootcamp Elle Fournit 2027 et déclaration anti-prête-nom (référence <span className="font-mono font-semibold">GCL-EF-FORM-2026-01</span>).
          </p>
        </div>
        <Link
          href={ELLE_FOURNIT_FORM_PATH}
          className="focus-ring inline-flex h-9 items-center gap-2 rounded-lg bg-[#0C1B33] px-4 text-sm font-semibold text-white hover:bg-[#132647]"
        >
          <ExternalLink className="h-4 w-4 text-[#F0C000]" aria-hidden />
          Formulaire de candidature 8 étapes
        </Link>
      </div>

      {/* Note de confidentialité du formulaire GCL-EF-FORM-2026-01 */}
      <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="font-semibold text-foreground">Confidentialité stricte (GCL-EF-FORM-2026-01)</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Les informations de ce formulaire sont réservées à l&apos;équipe de vérification d&apos;Elle Fournit. Elles ne sont communiquées à aucun acheteur ni partenaire.
          </p>
        </div>
      </div>

      <OwnershipDeclarationModal />
    </div>
  );
}
