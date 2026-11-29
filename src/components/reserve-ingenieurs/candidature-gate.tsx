"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, FileText, LogIn, UserPlus } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { Button } from "@/components/ui/button";
import { Container, Spinner } from "@/components/ui/misc";
import {
  ENGINEER_FORM_PATH,
  ENGINEER_PROFILE_LABEL,
  normalizeCanal,
  readStoredCanal,
  storeCanal,
  withCanal,
} from "@/lib/reserve-ingenieurs";

const STEPS = [
  "Créez votre compte avec le profil « Ingénieur (Réserve du transfert) » et confirmez votre adresse électronique.",
  "Connectez-vous : la fiche FE-GCL-INGENIEUR-2026 s'ouvre. Huit étapes, enregistrées une par une.",
  "Téléversez vos pièces en PDF (10 Mo au plus chacune), dont la lettre signée et cachetée de votre PME.",
  "Signez en ligne la déclaration d'engagement, le consentement et la déclaration d'exactitude, puis soumettez.",
];

/**
 * « Je candidate » : un ingénieur déjà connecté va droit au formulaire ; un visiteur crée son compte (profil présélectionné)
 * ou se connecte, avec retour au formulaire. Le canal (?canal=) est gardé dans le navigateur pendant ce temps.
 */
export function ReserveCandidatureGate() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, isLoading, hasRole } = useSession();
  const canal = normalizeCanal(params.get("canal"));
  const isEngineer = hasRole("RESERVE_ENGINEER");
  const formHref = withCanal(ENGINEER_FORM_PATH, canal ?? undefined);

  useEffect(() => {
    if (canal) storeCanal(canal);
  }, [canal]);

  useEffect(() => {
    if (!isLoading && isEngineer) router.replace(withCanal(ENGINEER_FORM_PATH, canal ?? readStoredCanal()));
  }, [isLoading, isEngineer, canal, router]);

  if (isLoading || isEngineer) {
    return (
      <div className="flex justify-center py-24" aria-busy="true">
        <Spinner />
      </div>
    );
  }

  const registerHref = `/inscription?profil=ingenieur&next=${encodeURIComponent(formHref)}`;
  const loginHref = `/connexion?next=${encodeURIComponent(formHref)}`;

  return (
    <Container className="max-w-3xl py-12 sm:py-16" data-testid="reserve-candidature">
      <p className="text-sm font-semibold text-primary">Réserve des ingénieurs du transfert technologique</p>
      <h1 className="mt-2 font-display text-3xl font-bold text-foreground">Je candidate</h1>
      <p className="mt-4 text-muted-foreground">
        La candidature est gratuite et se fait uniquement en ligne, avec le profil « {ENGINEER_PROFILE_LABEL} ». Aucun score TOEFL
        n&apos;est demandé à l&apos;inscription : un relevé TOEFL iBT d&apos;au moins 4,0 sur 6 le sera seulement avant un départ en
        formation.
      </p>

      {user ? (
        <div className="mt-8 rounded-xl border border-border p-5 text-sm" data-testid="reserve-candidature-other-profile">
          <p className="text-foreground">
            Vous êtes connecté(e) en tant que {user.email}, avec un autre profil. La candidature à la Réserve se fait avec un compte
            « {ENGINEER_PROFILE_LABEL} » : déconnectez-vous puis créez ce compte avec une autre adresse électronique.
          </p>
        </div>
      ) : (
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={registerHref}>
            <Button size="lg">
              <UserPlus className="h-4 w-4" aria-hidden />
              Créer mon compte
            </Button>
          </Link>
          <Link href={loginHref}>
            <Button size="lg" variant="outline">
              <LogIn className="h-4 w-4" aria-hidden />
              J&apos;ai déjà un compte
            </Button>
          </Link>
        </div>
      )}

      <ol className="mt-10 space-y-3">
        {STEPS.map((step, i) => (
          <li key={step} className="flex gap-3 text-sm text-foreground">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-semibold text-primary">
              {i + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>

      <div className="mt-10 space-y-2 rounded-xl bg-surface-muted p-5 text-sm text-muted-foreground">
        <p className="flex items-start gap-2">
          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          Préparez la lettre de recommandation de votre PME (modèle GCL-RIT-2026-03), signée et cachetée par son dirigeant.
        </p>
        <p className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          Personne n&apos;est autorisé à demander de l&apos;argent au nom du Programme. Une recommandation fausse ou achetée entraîne le
          rejet de la candidature et l&apos;exclusion de la PME.
        </p>
      </div>
    </Container>
  );
}
