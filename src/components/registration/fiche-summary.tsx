"use client";

import { Download, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { apiClient, errorMessage } from "@/lib/api-client";
import { FicheValue, SectionHeading } from "@/components/registration/fiche-fields";
import { holds, type Answers, type FicheDefinition, type FicheDocument, type FicheState } from "@/lib/registration";

const SCAN_LABELS: Record<string, string> = {
  PENDING: "analyse antivirale en cours",
  CLEAN: "analysée",
  NOT_SCANNED: "déposée",
  INFECTED: "bloquée par l'antivirus",
  SCAN_ERROR: "analyse en échec",
};

export function useDocumentDownload() {
  const { push } = useToast();
  return async (documentId: string) => {
    try {
      const res = await apiClient.post<{ url: string }>(`/documents/${documentId}/download-link`);
      if (res.data?.url) window.open(res.data.url, "_blank", "noopener");
    } catch (error) {
      push({ title: "Téléchargement impossible", description: errorMessage(error), variant: "error" });
    }
  };
}

export function DocumentLine({ link, onRemove }: { link: FicheDocument; onRemove?: () => void }) {
  const download = useDocumentDownload();
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-2 py-1.5 text-sm">
      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words">
        <span className="font-medium text-foreground">{link.document.originalName}</span>
        <span className="block text-xs text-muted-foreground">{SCAN_LABELS[link.document.scanStatus] ?? link.document.scanStatus}</span>
      </span>
      <button
        type="button"
        onClick={() => void download(link.document.id)}
        className="focus-ring inline-flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline"
        aria-label={`Télécharger ${link.document.originalName}`}
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" /> Télécharger
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="focus-ring rounded text-xs font-medium text-danger hover:underline"
          aria-label={`Retirer ${link.document.originalName}`}
        >
          Retirer
        </button>
      )}
    </li>
  );
}

/** Toutes les reponses d'une fiche, section par section (lecture seule). */
export function FicheAnswers({ definition, fiche, ctx }: { definition: FicheDefinition; fiche: FicheState; ctx: Answers }) {
  return (
    <div className="space-y-4">
      {definition.sections
        .filter((s) => holds(s.showIf, ctx) && s.fields.length > 0)
        .map((section) => (
          <Card key={section.id} className={section.level > 1 ? "sm:ml-4" : undefined}>
            <CardHeader className="pb-2">
              <SectionHeading section={section} />
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-border">
                {section.fields.map((field) => (
                  <FicheValue key={field.name} field={field} ctx={ctx} />
                ))}
              </dl>
            </CardContent>
          </Card>
        ))}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">{definition.documentsTitle}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {definition.documents.map((slot) => {
            const links = fiche.documents.filter((d) => d.slot === slot.code);
            const reused = fiche.reusedDocuments.find((r) => r.slot === slot.code);
            return (
              <div key={slot.code} className="min-w-0">
                <p className="text-sm font-medium text-foreground">{slot.label}</p>
                {reused ? (
                  <p className="text-sm text-muted-foreground">{reused.label}</p>
                ) : links.length ? (
                  <ul>
                    {links.map((link) => (
                      <DocumentLine key={link.id} link={link} />
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Aucune pièce.</p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">{definition.declarationsTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm">
            {definition.declarations.map((d) => (
              <li key={d.name} className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-0.5 shrink-0">
                  {ctx[d.name] === true ? "☑" : "☐"}
                </span>
                <span className="min-w-0 break-words">
                  <span className="sr-only">{ctx[d.name] === true ? "Coché : " : "Non coché : "}</span>
                  {d.label}
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 divide-y divide-border">
            {definition.declarationFields.map((field) => (
              <FicheValue key={field.name} field={field} ctx={ctx} />
            ))}
            <div className="py-2">
              <dt className="text-xs font-medium text-muted-foreground">{definition.signatureLabel}</dt>
              <dd className="text-sm text-foreground">{fiche.signatoryName || "-"}</dd>
            </div>
            {definition.signatureFunctionLabel && (
              <div className="py-2">
                <dt className="text-xs font-medium text-muted-foreground">{definition.signatureFunctionLabel}</dt>
                <dd className="text-sm text-foreground">{fiche.signatoryFunction || "-"}</dd>
              </div>
            )}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
