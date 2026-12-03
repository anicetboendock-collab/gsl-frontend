"use client";

import { Building2 } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { FicheCallout } from "@/components/registration/fiche-callout";
import { ChangePasswordCard } from "@/components/dashboard/account-security";

interface CompanyProfile {
  name?: string;
  rccm?: string;
  nif?: string;
  sector?: string;
  address?: string;
  website?: string;
  description?: string;
}

function ProfileField({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm text-foreground">{value?.trim() ? value : "-"}</p>
    </div>
  );
}

export default function InstitutionProfilPage() {
  const { user, isLoading } = useSession();

  const company = (user?.companyProfile ?? null) as CompanyProfile | null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Mon profil</h1>
        <p className="mt-1 text-sm text-muted-foreground">Informations de votre institution et sécurité du compte.</p>
      </div>

      {/* Fiche d'enregistrement FE-GCL-DONNEUR-ORDRES-2026. */}
      <FicheCallout />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Informations de l&apos;institution
          </CardTitle>
          <CardDescription>
            Ces informations proviennent de votre inscription. La modification en ligne n&apos;est pas encore
            disponible : contactez l&apos;équipe du programme pour toute correction.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement…</p>
          ) : !company ? (
            <p className="text-sm text-muted-foreground">Aucune information d&apos;institution disponible.</p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              <ProfileField label="Nom de l'institution" value={company.name} />
              <ProfileField label="Secteur" value={company.sector} />
              <ProfileField label="RCCM" value={company.rccm} />
              <ProfileField label="NIF" value={company.nif} />
              <ProfileField label="Adresse" value={company.address} />
              <ProfileField label="Site web" value={company.website} />
              <div className="sm:col-span-2">
                <ProfileField label="Description" value={company.description} />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ChangePasswordCard />
    </div>
  );
}
