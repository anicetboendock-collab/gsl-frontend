"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { FilePlus2, Lightbulb, Lock } from "lucide-react";
import { useCandidateBase } from "@/components/candidate/candidate-space";
import {
  EncadrementSection,
  endorsementPayload,
  type CenterChoice,
  type SupervisorChoice,
} from "@/components/candidate/encadrement";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { ProblemMeta, excerpt, type ProblemDetailData } from "@/components/problems/problem-views";
import { LoadError } from "@/components/admin-programme/kit";

interface Guichet {
  id: string;
  code: string;
  name: string;
  slug: string;
  description: string | null;
  sector: string;
  status: string;
  isSensitive?: boolean;
}

interface Application {
  id: string;
}

interface NewApplicationModalProps {
  open: boolean;
  onClose: () => void;
  /** Candidature sur une problématique publiée : le guichet est celui de la problématique (verrouillé). */
  problemId?: string | null;
}

/**
 * « Nouvelle candidature » en modale à étapes : 1) guichet (ou problématique visée), 2) encadrement
 * (encadreur et centre, facultatif ici : il peut aussi être désigné plus tard depuis le brouillon).
 * « Créer ma candidature » crée le brouillon puis ouvre sa modale de saisie.
 */
export function NewApplicationModal({ open, onClose, problemId }: NewApplicationModalProps) {
  const base = useCandidateBase();
  const router = useRouter();
  const { push } = useToast();
  const [guichetId, setGuichetId] = useState("");
  const [targetError, setTargetError] = useState("");
  const [creating, setCreating] = useState(false);
  const [supervisorChoice, setSupervisorChoice] = useState<SupervisorChoice | undefined>(undefined);
  const [centerChoice, setCenterChoice] = useState<CenterChoice | undefined>(undefined);

  // Une modale rouverte repart d'un formulaire vierge.
  useEffect(() => {
    if (open) {
      setGuichetId("");
      setTargetError("");
      setSupervisorChoice(undefined);
      setCenterChoice(undefined);
    }
  }, [open]);

  const {
    data: guichets,
    isLoading: guichetsLoading,
    isError: guichetsFailed,
    error: guichetsError,
    refetch: reloadGuichets,
  } = useQuery({
    queryKey: ["guichets"],
    queryFn: async () => (await apiClient.get<Guichet[]>("/guichets")).data ?? [],
    enabled: open && !problemId,
  });

  const {
    data: problem,
    isLoading: problemLoading,
    isError: problemError,
  } = useQuery({
    queryKey: ["problematique", problemId],
    queryFn: async () => (await apiClient.get<ProblemDetailData>(`/problematiques/${problemId}`)).data ?? null,
    enabled: open && !!problemId,
  });

  async function handleCreate() {
    setCreating(true);
    try {
      const endorsements = endorsementPayload(supervisorChoice ?? undefined, centerChoice ?? undefined);
      const res = await apiClient.post<Application>(
        "/candidatures",
        problemId
          ? { problemId, formData: {}, ...endorsements }
          : { guichetId, formData: {}, ...endorsements },
      );
      if (res.data) {
        push({ title: "Brouillon créé", description: "Complétez votre candidature.", variant: "success" });
        // La navigation démonte la page (et la modale) : pas de onClose, qui ramènerait sur la liste.
        router.push(`${base}/candidatures/${res.data.id}?completer=1`);
      }
    } catch (error) {
      push({
        title: "Impossible de créer la candidature",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
    } finally {
      setCreating(false);
    }
  }

  const targetStep: ModalStep = {
    id: "cible",
    label: problemId ? "Problématique" : "Guichet",
    validate: () => {
      if (problemId ? !problem : !guichetId) {
        setTargetError(
          problemId
            ? "Cette problématique n'est plus disponible : fermez la fenêtre et choisissez-en une autre."
            : "Choisissez un guichet pour continuer.",
        );
        return false;
      }
      setTargetError("");
      return true;
    },
    content: problemId ? (
      <ProblemTarget problem={problem ?? null} loading={problemLoading} failed={problemError || (!problemLoading && !problem)} base={base} error={targetError} />
    ) : guichetsFailed && !guichets ? (
      <LoadError error={guichetsError} onRetry={() => void reloadGuichets()} />
    ) : (
      <GuichetChoice
        guichets={guichets}
        loading={guichetsLoading}
        value={guichetId}
        onChange={(id) => {
          setGuichetId(id);
          setTargetError("");
        }}
        error={targetError}
        base={base}
      />
    ),
  };

  const encadrementStep: ModalStep = {
    id: "encadrement",
    label: "Encadrement",
    content: (
      <div>
        <EncadrementSection
          endorsements={[]}
          requirements={{
            supervisorRequired: base !== "/chercheur",
            researchCenterRequired: true,
            ready: false,
            missing: [],
          }}
          editable
          supervisorChoice={supervisorChoice}
          centerChoice={centerChoice}
          onSupervisorChange={setSupervisorChoice}
          onCenterChange={setCenterChoice}
        />
        <p className="mt-3 text-xs text-muted-foreground">
          Vous pourrez aussi désigner l&apos;encadreur et le centre plus tard, depuis votre brouillon.
        </p>
      </div>
    ),
  };

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      size="lg"
      icon={<FilePlus2 />}
      title={problemId ? "Proposer mon mémoire" : "Nouvelle candidature"}
      description={
        problemId
          ? "Votre candidature sera rattachée à cette problématique et déposée dans son guichet."
          : "Choisissez le guichet sectoriel auquel vous souhaitez candidater."
      }
      steps={[targetStep, encadrementStep]}
      submitLabel="Créer ma candidature"
      submitting={creating}
      onSubmit={handleCreate}
    />
  );
}

function ProblemTarget({
  problem,
  loading,
  failed,
  base,
  error,
}: {
  problem: ProblemDetailData | null;
  loading: boolean;
  failed: boolean;
  base: string;
  error: string;
}) {
  if (loading) return <Skeleton className="h-48 w-full" />;
  if (failed || !problem) {
    return (
      <EmptyState
        title="Problématique introuvable"
        description="Elle n'est pas (ou plus) publiée. Choisissez une autre problématique ou candidatez librement à un guichet."
        action={
          <Link href={`${base}/problematiques`}>
            <Button variant="outline">Voir les problématiques</Button>
          </Link>
        }
      />
    );
  }
  return (
    <div className="space-y-4" data-testid="problem-summary">
      <div>
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <Lightbulb className="h-4 w-4 text-kicker" />
          Problématique visée
        </div>
        <h3 className="mt-2 break-words font-display text-lg font-semibold text-foreground">{problem.title}</h3>
        <p className="text-sm text-muted-foreground">{problem.company.name}</p>
      </div>
      <p className="text-sm text-muted-foreground">{excerpt(problem.description, 320)}</p>
      <ProblemMeta problem={problem} />
      <div className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-surface-muted/50 px-4 py-3 text-sm">
        <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="text-muted-foreground">Guichet :</span>
        <span className="min-w-0 truncate font-medium text-foreground">
          {problem.guichet.code} · {problem.guichet.name}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function GuichetChoice({
  guichets,
  loading,
  value,
  onChange,
  error,
  base,
}: {
  base: string;
  guichets: Guichet[] | undefined;
  loading: boolean;
  value: string;
  onChange: (id: string) => void;
  error: string;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  if (!guichets || guichets.length === 0) {
    return <EmptyState title="Aucun guichet disponible" description="Revenez plus tard." />;
  }
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="sr-only">Guichet sectoriel</legend>
      {guichets.map((guichet) => {
        if (guichet.isSensitive) {
          // Guichet sensible (DSEC) : pas de candidature en ligne, prise de contact avec l'Incubateur.
          return (
            <Link
              key={guichet.id}
              href="/contact?objet=etudiant"
              className="focus-ring flex min-w-0 items-start justify-between gap-3 rounded-xl border border-dashed border-border bg-surface p-4"
            >
              <span className="min-w-0">
                <span className="font-mono text-xs font-semibold text-kicker">{guichet.code}</span>
                <span className="mt-1 block font-display text-base font-semibold text-foreground">{guichet.name}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{guichet.sector}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="h-4 w-4" aria-hidden="true" />
                Sur contact avec l&apos;Incubateur
              </span>
            </Link>
          );
        }
        const selected = value === guichet.id;
        return (
          <label
            key={guichet.id}
            className={cn(
              "flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border bg-surface p-4 transition-colors focus-within:ring-2 focus-within:ring-primary hover:border-primary-300",
              selected ? "border-primary bg-primary-50/50" : "border-border",
            )}
          >
            <input
              type="radio"
              name="guichet"
              value={guichet.id}
              checked={selected}
              onChange={() => onChange(guichet.id)}
              className="mt-1 h-4 w-4 shrink-0"
            />
            <span className="min-w-0">
              <span className="font-mono text-xs font-semibold text-kicker">{guichet.code}</span>
              <span className="mt-1 block font-display text-base font-semibold text-foreground">{guichet.name}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{guichet.sector}</span>
              {guichet.description && (
                <span className="mt-2 line-clamp-2 block text-sm text-muted-foreground">{guichet.description}</span>
              )}
            </span>
          </label>
        );
      })}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Votre mémoire répond à un besoin précis d&apos;entreprise ?{" "}
        <Link href={`${base}/problematiques`} className="focus-ring rounded font-medium text-primary hover:underline">
          Partez d&apos;une problématique publiée
        </Link>
        .
      </p>
    </fieldset>
  );
}
