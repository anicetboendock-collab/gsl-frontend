"use client";

import { FicheCallout } from "@/components/registration/fiche-callout";
import { UserCircle2 } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { ChangePasswordCard, MfaCard } from "@/components/dashboard/account-security";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/misc";
import { Reveal } from "@/components/motion/reveal";

interface MentorProfile {
  type?: string;
  organization?: string | null;
  department?: string | null;
  title?: string | null;
  expertiseAreas?: string[] | null;
}

const MENTOR_TYPE_LABELS: Record<string, string> = {
  PROFESSOR: "Professeur",
  EXPERT: "Expert",
};

export default function ProfesseurProfilPage() {
  const { user, isLoading } = useSession();
  const mentorProfile = user?.mentorProfile as MentorProfile | null;
  const fields: [string, string | null | undefined][] = [
    ["Nom", user?.fullName],
    [
      "Profil",
      mentorProfile?.type
        ? (MENTOR_TYPE_LABELS[mentorProfile.type] ?? mentorProfile.type)
        : null,
    ],
    ["Email", user?.email],
    ["Établissement ou organisation", mentorProfile?.organization],
    ["Département", mentorProfile?.department],
    ["Titre", mentorProfile?.title],
  ];

  return (
    <div className="space-y-8">
      <Reveal>
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">
            Mon profil
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Vos informations de mentor et vos paramètres de sécurité.
          </p>
        </div>
      </Reveal>

      {/* Fiche d'enregistrement du profil (FE-GCL-*-2026). */}
      <FicheCallout />

      <Reveal delay={0.05}>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <UserCircle2 className="h-5 w-5 text-primary" />
              <CardTitle>Informations de mentor</CardTitle>
            </div>
            <CardDescription>
              Ces informations sont gérées par l&apos;équipe du programme.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-5 w-2/3" />
              </div>
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                {fields.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-foreground">
                      {value || "-"}
                    </dd>
                  </div>
                ))}
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Domaines d&apos;expertise
                  </dt>
                  <dd className="mt-1.5 flex flex-wrap gap-1.5">
                    {mentorProfile?.expertiseAreas &&
                    mentorProfile.expertiseAreas.length > 0 ? (
                      mentorProfile.expertiseAreas.map((area) => (
                        <Badge key={area} tone="accent">
                          {area}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-sm text-muted-foreground">-</span>
                    )}
                  </dd>
                </div>
              </dl>
            )}
          </CardContent>
        </Card>
      </Reveal>

      <Reveal delay={0.1}>
        <ChangePasswordCard />
      </Reveal>

      {user && (
        <Reveal delay={0.15}>
          <MfaCard mfaEnabled={user.mfaEnabled} />
        </Reveal>
      )}
    </div>
  );
}
