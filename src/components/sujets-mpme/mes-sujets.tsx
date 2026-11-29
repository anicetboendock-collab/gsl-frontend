"use client";

import Link from "next/link";
import { MessagesSquare, ShieldCheck } from "lucide-react";
import { errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { APPLICATION_STATUS_LABELS, INVITATION_LABELS, MPME_SUJETS_BASE, formatDate, useMesSujets } from "./api";
import { Section } from "./shared";

const sujetHref = (code: string) => `${MPME_SUJETS_BASE}/${encodeURIComponent(code)}`;

/** « Mes sujets » : la même entreprise peut porter des sujets et en valider d'autres (GCL-SPEC-DASH-2026-01 §4.4). */
export function MesSujetsMpme() {
  const { data, isLoading, error } = useMesSujets();
  if (isLoading) return <Skeleton className="h-80 w-full" />;
  if (error || !data) return <EmptyState title="Indisponible" description={errorMessage(error)} />;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6 lg:col-span-2">
        <Section
          title="Comme donneur d'ordre"
          description="Une même entreprise peut valider un sujet en tant que donneur d'ordre et en porter d'autres."
        >
          {data.donneurOrdre.peutValider && data.donneurOrdre.lien ? (
            <Link
              href={data.donneurOrdre.lien}
              className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-700"
              data-testid="lien-validation"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden /> Mes validations et sujets à valider
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">
              Votre compte n&apos;est pas inscrit comme donneur d&apos;ordre. Pour valider des sujets de votre secteur, demandez l&apos;ouverture
              d&apos;un espace donneur d&apos;ordre à l&apos;Incubateur.
            </p>
          )}
        </Section>
      </div>

      <Section title="Mes déclarations de capacité">
        {data.capacites.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune déclaration pour l&apos;instant.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.capacites.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                <Link href={sujetHref(c.sujetCode)} className="min-w-0 flex-1 font-medium text-foreground hover:text-primary-700">
                  <span className="font-mono text-xs text-muted-foreground">{c.sujetCode}</span> {c.sujetTitre}
                </Link>
                <Badge tone={c.statut === "ACTIVE" ? "success" : "muted"}>
                  {c.statut === "ACTIVE" ? (c.nature === "ACCUEIL" ? "Entreprise d'accueil" : "Capacité déclarée") : "Retirée"}
                </Badge>
                <Badge tone="default">{c.sujetStatut}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Mes candidatures">
        {data.candidatures.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune candidature pour l&apos;instant.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.candidatures.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                <Link href={`${sujetHref(c.sujetCode)}/candidater`} className="min-w-0 flex-1 font-medium text-foreground hover:text-primary-700">
                  <span className="font-mono text-xs text-muted-foreground">{c.sujetCode}</span> {c.sujetTitre}
                </Link>
                <Badge tone="primary">{APPLICATION_STATUS_LABELS[c.status] ?? c.status}</Badge>
                {c.submittedAt && <span className="text-xs text-muted-foreground">{formatDate(c.submittedAt)}</span>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="lg:col-span-2">
        <Section title="Mes invitations de binôme">
          {data.invitations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune invitation envoyée.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.invitations.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{i.chercheur.fullName}</span>
                    <span className="text-muted-foreground"> ; {i.sujet.code}</span>
                  </span>
                  <Badge tone={i.statut === "ACCEPTED" ? "success" : i.statut === "PENDING" ? "warning" : "muted"}>{INVITATION_LABELS[i.statut]}</Badge>
                  {i.conversationId && (
                    <Link href={`${MPME_SUJETS_BASE}/messages/${i.conversationId}`} className="inline-flex items-center gap-1 font-medium text-primary-700 hover:underline">
                      <MessagesSquare className="h-4 w-4" aria-hidden /> Conversation
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
