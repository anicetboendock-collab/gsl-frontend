"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminHeading } from "@/components/public-forms/admin-kit";
import { EmptyState } from "@/components/ui/misc";
import { useSujetsEnabled, useSujetsReferentiels } from "@/components/sujets/use-sujets";
import { CampagneForm, CampagnesListe, useCanManageCampagnes } from "@/components/sujets-suivi/campagnes";
import { LoadError } from "@/components/admin-programme/kit";

/** Campagnes d'invitation à valider (GCL-SPEC-VAL-2026-01 §7.2 ; décision Q14 du 8 novembre 2026). */
export default function CampagnesPage() {
  const router = useRouter();
  const referentiels = useSujetsReferentiels();
  const { isLoading } = referentiels;
  const enabled = useSujetsEnabled();
  const canManage = useCanManageCampagnes();
  if (referentiels.isError && referentiels.data === undefined) return <LoadError error={referentiels.error} onRetry={() => void referentiels.refetch()} />;
  if (!isLoading && !enabled) return <EmptyState title="Module non ouvert" description="Le module des sujets n'est pas encore ouvert." />;
  return (
    <div className="min-w-0 space-y-6">
      <Link href="/admin/sujets/suivi" className="focus-ring inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Tableau de suivi
      </Link>
      <AdminHeading title="Campagnes d'invitation à valider">
        Invitations par courriel aux entreprises et institutions d&apos;un fichier de contacts, avec un lien personnel valable 30 jours et
        à usage unique, des relances à J+7 et J+14 et une désinscription en un clic, respectée définitivement.
      </AdminHeading>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {canManage && <CampagneForm onCreated={(id) => router.push(`/admin/sujets/suivi/campagnes/${id}`)} />}
        <div className="min-w-0 space-y-3">
          <h2 className="font-semibold text-foreground">Campagnes</h2>
          <CampagnesListe />
        </div>
      </div>
    </div>
  );
}
