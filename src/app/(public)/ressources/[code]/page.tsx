import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, Download, FileText } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { WAITING_TEXT, codedDocuments, fileHref, findCodedDocument, resourceCodeHref } from "@/lib/resource-codes";
import { CtaLink, CtaRow, Prose, Section } from "@/components/public/ui";

/**
 * Page d'un document par son code (/ressources/<code>) : adresse exacte imprimée dans le QR code « Vérifier la
 * version officielle » de chaque document du Programme. Document publié : titre, référence, résumé et
 * téléchargement. Document en attente : présentation et mention d'attente, sans aucun fichier (les versions de
 * travail ne sont jamais mises en ligne).
 */
interface Props {
  params: Promise<{ code: string }>;
}

export function generateStaticParams() {
  return [...codedDocuments().keys()].map((code) => ({ code }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const doc = findCodedDocument(decodeURIComponent(code));
  if (!doc?.code) return { title: "Document introuvable", robots: { index: false } };
  return pageMetadata({
    title: `${doc.title} (${doc.code})`,
    description: doc.summary.slice(0, 300),
    path: resourceCodeHref(doc.code),
  });
}

function formatSize(bytes: number): string | null {
  if (!bytes) return null;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
  return `${Math.round(bytes / 1024)} Ko`;
}

export default async function CodedDocumentPage({ params }: Props) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw);
  const doc = findCodedDocument(code);
  if (!doc?.code) notFound();
  // Adresse canonique en majuscules (un QR code ou une saisie en minuscules mène à la même page).
  if (code !== doc.code) permanentRedirect(resourceCodeHref(doc.code));

  const published = doc.files.length > 0;
  return (
    <>
      <section className="border-b border-border bg-surface">
        <div className="container py-12 sm:py-16">
          <Link
            href="/ressources"
            className="focus-ring inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" /> Ressources à télécharger
          </Link>
          <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-kicker">Référence {doc.code}</p>
          <h1 className="mt-2 max-w-3xl font-display text-display-md font-bold text-heading">{doc.title}</h1>
          {doc.subtitle && <p className="mt-3 max-w-3xl text-lg text-foreground/85">{doc.subtitle}</p>}
          <dl className="mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pour qui</dt>
              <dd className="mt-1 font-medium">{doc.audience}</dd>
            </div>
            <div className="rounded-xl border border-border p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Statut</dt>
              <dd className="mt-1 font-medium" data-document-status={published ? "publie" : "en-attente"}>
                {published ? ["Publié", doc.version, doc.date].filter(Boolean).join(" · ") : "À paraître"}
              </dd>
            </div>
          </dl>
          {doc.summary && (
            <Prose className="mt-8">
              <p>{doc.summary}</p>
            </Prose>
          )}
        </div>
      </section>

      <Section title={published ? "Télécharger" : "Publication"}>
        {published ? (
          <ul className="grid max-w-3xl gap-3">
            {doc.files.map((file) => (
              <li key={file.file}>
                <a
                  href={fileHref(file.file)}
                  download={file.file}
                  className="focus-ring group flex items-center gap-3 rounded-lg border border-border bg-surface p-4 hover:border-primary-300"
                >
                  <Download aria-hidden className="h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="block font-semibold text-foreground group-hover:text-primary">Télécharger ({file.format})</span>
                    <span className="block break-all text-sm text-muted-foreground">
                      {[file.file, formatSize(file.size)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex max-w-3xl gap-3 rounded-lg border border-dashed border-border bg-surface-muted/60 p-5" role="status">
            <FileText aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
            <p className="font-medium">{WAITING_TEXT[doc.waiting ?? "definitive"]}</p>
          </div>
        )}
        {published && (
          <Prose className="mt-6">
            <p>Seule la version publiée sur cette page fait foi.</p>
          </Prose>
        )}
        <CtaRow className="mt-8">
          {(doc.related ?? []).map((link, index) => (
            <CtaLink key={link.href} href={link.href} variant={index === 0 && !published ? "primary" : "outline"}>
              {link.label}
            </CtaLink>
          ))}
          <CtaLink href="/ressources" variant="outline">
            Toutes les ressources
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
