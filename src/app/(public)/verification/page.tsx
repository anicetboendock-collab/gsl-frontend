import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { Search } from "lucide-react";
import { Container } from "@/components/ui/misc";
import { SideIllustration } from "@/components/public/visuels";
import { ReferenceResult, loadReference } from "@/components/verification/reference-result";

export const metadata: Metadata = pageMetadata({
  title: "Vérifier un document",
  description:
    "Vérifiez l'authenticité d'un document publié par l'Incubateur Génération Contenu Local à l'aide de son numéro (QR code ou code-barres).",
  path: "/verification",
});

export const dynamic = "force-dynamic";

/**
 * Page des QR codes et codes-barres des documents de référence (`/verification?ref=GCL-NT-2026-01`) et saisie
 * manuelle du numéro. Les attestations et Labels (code XXXX-XXXX-XXXX) se vérifient sur /verifier.
 */
export default async function VerificationPage({ searchParams }: { searchParams: Promise<{ ref?: string | string[] }> }) {
  const params = await searchParams;
  const raw = (Array.isArray(params.ref) ? params.ref[0] : params.ref) ?? "";
  const query = raw.trim();
  const result = query ? await loadReference(query) : undefined;

  return (
    <Container className="relative py-16">
      <h1 className="font-display text-display-md font-bold text-heading">Vérifier un document</h1>
      {/* Marge droite vide sur grand écran (contenu limité à 42 rem) : attestation vérifiable, décorative. */}
      <SideIllustration name="attestation" opacity={0.6} className="absolute right-8 top-24 mt-0 max-w-[15rem] lg:hidden xl:block" />
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Les documents publiés par l&apos;Incubateur Génération Contenu Local portent un numéro (par exemple GCL-NT-2026-01), un QR code et un
        code-barres. Saisissez le numéro inscrit sur le document : la plateforme indique son titre, sa version, sa date, son statut et
        l&apos;empreinte du fichier authentique.
      </p>
      <div className="mt-8 max-w-2xl space-y-8">
        <form action="/verification" method="get" className="flex flex-col gap-3 sm:flex-row" role="search">
          <label htmlFor="ref" className="sr-only">
            Numéro du document
          </label>
          <input
            id="ref"
            name="ref"
            defaultValue={query}
            placeholder="Numéro du document (ex. : GCL-MAN-2026-01)"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="characters"
            required
            maxLength={60}
            className="focus-ring h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 font-mono text-sm uppercase"
          />
          <button
            type="submit"
            className="focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-700"
          >
            <Search className="h-4 w-4" aria-hidden />
            Vérifier
          </button>
        </form>
        {result !== undefined && <ReferenceResult query={query} result={result} />}
        <p className="text-xs text-muted-foreground">
          Attestation, Label ou autre document délivré à une personne (code XXXX-XXXX-XXXX) :{" "}
          <Link href="/verifier" className="font-medium text-primary-700 hover:underline">
            vérifier une attestation
          </Link>
          .
        </p>
      </div>
    </Container>
  );
}
