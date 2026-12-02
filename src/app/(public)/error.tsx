"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/misc";

/**
 * Filet des pages publiques dont l'appel à l'API échoue (fiche d'un guichet, d'un article, d'un sujet...) : le mode
 * hors ligne n'existant pas en production, on le dit sans détail technique ni donnée de remplacement.
 */
export default function PublicError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Container className="py-16">
      <div role="alert" className="max-w-2xl" data-testid="page-indisponible">
        <h1 className="font-display text-display-md font-bold text-heading">Page momentanément indisponible</h1>
        <p className="mt-4 text-base text-foreground/90">
          Les informations de cette page n&apos;ont pas pu être chargées. Réessayez dans quelques instants.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Button type="button" onClick={reset}>
            Réessayer
          </Button>
          <Link href="/" className="focus-ring rounded font-medium text-primary underline underline-offset-2">
            Retour à l&apos;accueil
          </Link>
        </div>
      </div>
    </Container>
  );
}
