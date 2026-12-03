"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ArrowRight, Info } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import {
  FOLLOWUP_BASE,
  FOLLOWUP_STATUS,
  TRANCHE_STATUS,
  formatMoney,
  type FollowUpDetail,
  type FollowUpItem,
  type FollowUpScope,
  type FollowUpSpace,
} from "@/lib/followup";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { OutcomeBanner, ProjectThread } from "@/components/followup/project-thread";
import { DeliverableTimeline } from "./deliverable-timeline";
import { FollowUpHeaderCard } from "./follow-up-header";
import { ProjectJourney } from "./project-journey";
import { canShowAmounts } from "@/lib/followup-logic";
import { DepositForm, OpinionForm } from "./participant-forms";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

const SCOPE: Record<FollowUpSpace, FollowUpScope> = {
  etudiant: "own",
  chercheur: "own",
  professeur: "supervised",
  "centre-recherche": "supervised",
  entreprise: "funded",
  "donneur-ordre": "funded",
};

const INTRO: Record<FollowUpScope, { title: string; text: string; empty: string }> = {
  own: {
    title: "Mon projet et ma bourse",
    text:
      "Votre bourse d'amorçage est versée par tranches, à la validation de chacun de vos livrables par le Programme. " +
      "Déposez vos livrables avant leur échéance ; votre encadreur et le tuteur industriel donnent leur avis, puis le Programme décide.",
    empty: "Votre dossier de suivi sera ouvert par le Programme après la sélection de votre projet et la signature de votre convention.",
  },
  supervised: {
    title: "Suivi des boursiers",
    text:
      "Les boursiers que vous encadrez ou que votre laboratoire accueille : leurs livrables, les avis attendus de votre part et l'historique " +
      "des décisions du Programme. Les montants de bourse ne sont pas affichés.",
    empty: "Aucun boursier suivi pour le moment.",
  },
  funded: {
    title: "Projets financés",
    text:
      "Les projets de recherche que votre entreprise finance : livrables, avis du tuteur industriel et tranches de bourse versées au fil des validations.",
    empty: "Aucun projet financé pour le moment.",
  },
};

export function useFollowUp(id: string | undefined) {
  return useQuery({
    queryKey: ["suivis", id],
    queryFn: async () => (await apiClient.get<FollowUpDetail>(`/suivis/${id}`)).data!,
    enabled: Boolean(id),
    retry: false,
  });
}

function ItemCard({ item, href }: { item: FollowUpItem; href: string }) {
  const status = FOLLOWUP_STATUS[item.status];
  return (
    <Link href={href} className="block focus-ring rounded-2xl" data-testid="follow-up-item">
      <Card className="transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
        <CardContent className="space-y-2 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">
                {item.scholar.fullName} · {item.guichet.code}
              </p>
              <p className="font-display text-base font-semibold text-foreground [overflow-wrap:anywhere]">{item.projectTitle}</p>
            </div>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              {item.progress.validated}/{item.progress.total} livrables validés
            </span>
            {item.nextDeliverable && (
              <span>
                Prochain : {item.nextDeliverable.title} ({formatDate(item.nextDeliverable.dueDate)})
              </span>
            )}
            {item.toReviewCount > 0 && <Badge tone="accent">{item.toReviewCount} à évaluer</Badge>}
            {item.lateCount > 0 && (
              <Badge tone="danger">
                <AlertTriangle className="h-3 w-3" aria-hidden /> {item.lateCount} en retard
              </Badge>
            )}
            {item.totalAmount !== undefined && item.viewerRole !== "SUPERVISOR" && item.viewerRole !== "CENTER" && <span>Bourse : {formatMoney(item.totalAmount, item.currency)}</span>}
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-medium text-primary-700">
            Ouvrir le dossier <ArrowRight className="h-4 w-4" aria-hidden />
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}

/** Synthese des tranches pour le boursier : en attente, livrable depose, valide, paye (avec la date), refuse. */
function TrancheSummary({ followUp }: { followUp: FollowUpDetail }) {
  if (!canShowAmounts(followUp)) return null;
  return (
    <Card>
      <CardContent className="p-5">
        <h2 className="font-display text-base font-semibold text-foreground">Tranches de ma bourse</h2>
        <ul className="mt-3 divide-y divide-border" data-testid="tranche-summary">
          {followUp.deliverables.map((d) => {
            const tranche = d.trancheStatus ? TRANCHE_STATUS[d.trancheStatus] : null;
            return (
              <li key={d.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0 text-sm text-foreground [overflow-wrap:anywhere]">
                  {d.order}. {d.title}
                </span>
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium tabular-nums">{formatMoney(d.trancheAmount, followUp.currency)}</span>
                  {tranche && (
                    <Badge tone={tranche.tone}>
                      {tranche.label}
                      {d.trancheStatus === "PAYE" && d.lastPaidOn ? ` le ${formatDate(d.lastPaidOn)}` : ""}
                    </Badge>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          Une tranche devient payable quand son livrable est validé par votre directeur de mémoire (et par le tuteur industriel si la
          convention le prévoit) ; le responsable du suivi en vérifie alors la conformité et transmet la demande de paiement au circuit de
          la dépense. Le montant de votre bourse est confidentiel.
        </p>
      </CardContent>
    </Card>
  );
}

/** Dossier vu par un participant (boursier, encadreur, centre, entreprise) : formulaires selon son role. */
export function FollowUpParticipantDetail({ id, space, showBack = true }: { id: string; space: FollowUpSpace; showBack?: boolean }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch: reload } = useFollowUp(id);
  const refresh = (detail: FollowUpDetail) => {
    queryClient.setQueryData(["suivis", id], detail);
    void queryClient.invalidateQueries({ queryKey: ["suivis", "list"] });
  };
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void reload()} />;
  if (isError || !data) {
    return (
      <EmptyState
        title="Dossier introuvable"
        description="Ce dossier de suivi n'existe pas, ne vous concerne pas, ou le service est momentanément indisponible. Réessayez dans un instant."
        action={
          <Link href={FOLLOWUP_BASE[space]} className="text-primary-700 underline">
            Retour à la liste
          </Link>
        }
      />
    );
  }
  const scholar = data.viewer.role === "SCHOLAR";
  return (
    <div className="min-w-0 space-y-6">
      {showBack && (
        <Link href={FOLLOWUP_BASE[space]} className="focus-ring inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Retour à la liste
        </Link>
      )}
      <FollowUpHeaderCard followUp={data} level={showBack ? 1 : 2} />
      <OutcomeBanner followUp={data} />
      <ProjectJourney followUp={data} />
      {scholar && <TrancheSummary followUp={data} />}
      {data.status === "SUSPENDU" && (
        <p className="rounded-xl bg-warning/10 px-4 py-3 text-sm text-foreground">
          Le projet est suspendu : aucun dépôt ni validation de tranche n&apos;est possible jusqu&apos;à sa reprise.
        </p>
      )}
      <section aria-labelledby="plan-title" className="space-y-3">
        <h2 id="plan-title" className="font-display text-lg font-semibold text-foreground">
          Plan de livrables
        </h2>
        {scholar && (
          <p className="text-sm text-muted-foreground">
            Les avis de votre directeur de mémoire et du tuteur industriel vous sont communiqués avec la décision du responsable du suivi.
          </p>
        )}
        <DeliverableTimeline
          followUp={data}
          renderActions={(d) => (
            <>
              {d.canDeposit && (
                <DepositForm deliverable={d} onDone={refresh} />
              )}
              {d.canGiveOpinion && <OpinionForm followUp={data} deliverable={d} onDone={refresh} />}
            </>
          )}
        />
      </section>
      <ProjectThread followUp={data} allowAttachments={scholar || data.viewer.role === "FUNDER"} />
    </div>
  );
}

/** Page « suivi » d'un espace : liste des dossiers ; le boursier voit directement son dossier s'il n'en a qu'un. */
export function FollowUpSpacePage({ space }: { space: FollowUpSpace }) {
  const scope = SCOPE[space];
  const intro = INTRO[scope];
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["suivis", "list", scope],
    queryFn: async () => (await apiClient.get<FollowUpItem[]>(`/suivis?scope=${scope}`)).data ?? [],
    retry: false,
  });
  const single = scope === "own" && data?.length === 1 ? data[0] : null;
  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">{intro.title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{intro.text}</p>
      </div>
      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : isError ? (
        <EmptyState
          title="Dossiers indisponibles"
          description="La liste n'a pas pu être chargée. Vérifiez votre connexion puis réessayez."
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
              Réessayer
            </Button>
          }
        />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Aucun dossier de suivi" description={intro.empty} />
      ) : single ? (
        <FollowUpParticipantDetail id={single.id} space={space} showBack={false} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.map((item) => (
            <ItemCard key={item.id} item={item} href={`${FOLLOWUP_BASE[space]}/${item.id}`} />
          ))}
        </div>
      )}
    </div>
  );
}
