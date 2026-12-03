"use client";

import { useState, type ComponentProps } from "react";
import { Handshake, Wallet } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfiguredFormModal } from "@/components/public-forms/configured-form";
import { interestInitialValues, type InterestProblem } from "@/lib/investor";

/**
 * Manifestation d'intérêt : ouvre en modale à étapes le formulaire « Rendez-vous investisseur »
 * existant (`/formulaires/rendez-vous-investisseur`), prérempli. L'API ne rattache pas la demande
 * à la problématique ni au compte : l'interface le dit.
 */
export function InterestButton({
  problem,
  label = "Manifester mon intérêt",
  variant,
}: {
  problem?: InterestProblem;
  label?: string;
  variant?: ComponentProps<typeof Button>["variant"];
}) {
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant={variant} onClick={() => setOpen(true)} data-testid="investor-interest">
        <Handshake className="h-4 w-4" aria-hidden />
        {label}
      </Button>
      {open && (
        <ConfiguredFormModal
          slug="rendez-vous-investisseur"
          title={problem ? "Manifester mon intérêt" : "Rendez-vous investisseur"}
          description="Votre demande est transmise à l'équipe investisseurs comme une demande de rendez-vous."
          initialValues={interestInitialValues(user, problem)}
          successContent={
            <p>
              Conservez la référence ci-dessous : votre espace ne tient pas encore la liste de vos demandes, et l&apos;envoi de
              courriels n&apos;est pas branché sur la plateforme.
            </p>
          }
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** État honnête du sprint 9 : ni demande de financement ni suivi des intérêts en ligne (API absente). */
export function FundingNotice() {
  return (
    <Card className="bg-primary-50/50" data-testid="investor-funding">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Wallet className="h-5 w-5 text-primary" aria-hidden />
          Intérêt et financement
        </CardTitle>
        <CardDescription>
          Le dépôt et le suivi des demandes de financement ne sont pas encore disponibles en ligne, pas plus que le catalogue des
          MPME et projets ouverts à l&apos;investissement ni la liste de vos manifestations d&apos;intérêt.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-foreground">
          Pour signaler un intérêt ou parler d&apos;un financement, demandez un rendez-vous à l&apos;équipe investisseurs en
          précisant vos critères, vos secteurs et vos montants.
        </p>
        <InterestButton label="Demander un rendez-vous" />
        <p className="text-xs italic text-muted-foreground">
          Ces informations ne constituent ni une offre de titres, ni une sollicitation, ni un conseil en investissement. Tout
          investissement comporte des risques, y compris celui de perte en capital.
        </p>
      </CardContent>
    </Card>
  );
}
