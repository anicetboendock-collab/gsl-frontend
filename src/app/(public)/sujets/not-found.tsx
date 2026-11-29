import Link from "next/link";
import { Section } from "@/components/public/ui";

/**
 * Module « Sujets » fermé (SUJETS_ENABLED faux) ou sujet introuvable : page 404 explicite, sans message d'erreur
 * technique. Les liens du menu et du plan du site n'apparaissent pas tant que le module est fermé.
 */
export default function SujetsNotFound() {
  return (
    <Section layout="stack" title="Catalogue des sujets">
      <div className="max-w-2xl space-y-4 text-base text-foreground/90">
        <p>Ce sujet est introuvable, ou le catalogue des sujets n&apos;est pas encore ouvert au public.</p>
        <p>
          En attendant, vous pouvez consulter les{" "}
          <Link href="/verrous" className="focus-ring rounded font-medium text-primary hover:underline">
            verrous publiés
          </Link>{" "}
          ou les{" "}
          <Link href="/guichets" className="focus-ring rounded font-medium text-primary hover:underline">
            guichets sectoriels
          </Link>
          .
        </p>
      </div>
    </Section>
  );
}
