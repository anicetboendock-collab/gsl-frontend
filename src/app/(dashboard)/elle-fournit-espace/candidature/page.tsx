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
          className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-full bg-[#d6336c] px-5 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(214,51,108,0.28)] transition hover:bg-[#a61e55]"
        >
          <ExternalLink className="h-4 w-4" aria-hidden />
          Formulaire de candidature 8 étapes
        </Link>
      </div>

      {/* Note de confidentialité du formulaire GCL-EF-FORM-2026-01 */}
      <div className="flex items-start gap-3 rounded-3xl border border-[#f3a6c2] bg-[#fde4ee] p-5 text-sm text-[#3d1b32]">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#a61e55]" aria-hidden />
        <div>
          <p className="font-display font-bold text-[#a61e55]">Confidentialité stricte (GCL-EF-FORM-2026-01)</p>
          <p className="mt-0.5 text-xs leading-relaxed text-[#7a4a64]">
            Les informations de ce formulaire sont réservées à l&apos;équipe de vérification d&apos;Elle Fournit. Elles ne sont communiquées à aucun acheteur ni partenaire.
          </p>
        </div>
      </div>

      <OwnershipDeclarationModal />
    </div>
  );
}
