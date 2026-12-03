"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, FilePlus2, Scale, ShieldCheck } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { ARSP_MENTION, MPME_BASE, NATURE_LABELS, REGISTRY_NAME, formatDate, formatDateTime, pct, type Card as CardData, type Detail, type MyFile, type Nature, type OtpSent } from "@/lib/ownership-registry";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { DeclarationReadView } from "./declaration-view";
import { ErrorNote, OtpSignature, OutcomeBadge, PrivateToolNote, RegistryGate, Section, StatusBadge, downloadFile } from "./shared";
import { DeclarationWizard } from "./wizard";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

function useMyFile() {
  return useQuery({ queryKey: ["propriete-reelle", "mon-dossier"], queryFn: async () => (await apiClient.get<MyFile>("/propriete-reelle/mon-dossier")).data! });
}

/** Carte « Propriété réelle » du tableau de bord MPME (Partie F §7). Invisible tant que le module est fermé. */
export function OwnershipRegistryCard({ base = MPME_BASE }: { base?: string }) {
  const { data, isError, error, refetch } = useQuery({ queryKey: ["propriete-reelle", "carte"], queryFn: async () => (await apiClient.get<CardData>("/propriete-reelle/carte")).data!, retry: false });
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data?.enabled) return null;
  return (
    <Card data-testid="ownership-registry-card">
      <CardContent className="flex flex-wrap items-center gap-4 p-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
          <ShieldCheck className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">Propriété réelle</p>
          <p className="text-sm text-muted-foreground">{data.message}</p>
          {data.nextDeadline && <p className="text-xs text-muted-foreground">Prochaine échéance : {formatDate(data.nextDeadline)}</p>}
        </div>
        <Link href={base} className="focus-ring inline-flex h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary-700">
          {data.action}
        </Link>
      </CardContent>
    </Card>
  );
}

export function MpmeRegistryPage({ base = MPME_BASE }: { base?: string }) {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-heading">Propriété réelle</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Déclarez qui possède et contrôle réellement votre entreprise au {REGISTRY_NAME}, outil du Programme GCL. La déclaration vérifiée conditionne l&apos;Attestation GCL et le référencement fournisseur.
        </p>
      </header>
      <RegistryGate>
        <MpmeOverview base={base} />
      </RegistryGate>
      <PrivateToolNote />
    </div>
  );
}

function MpmeOverview({ base }: { base: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const file = useMyFile();
  const [busy, setBusy] = useState(false);
  if (file.isLoading) return <Skeleton className="h-64 w-full" />;
  if (file.error) return <ErrorNote error={file.error} onRetry={() => void file.refetch()} />;
  const data = file.data!;
  const start = async (nature: Nature) => {
    setBusy(true);
    try {
      const d = (await apiClient.post<Detail>("/propriete-reelle/declarations", { nature })).data!;
      await queryClient.invalidateQueries({ queryKey: ["propriete-reelle"] });
      router.push(`${base}/declaration/${d.id}`);
    } catch (error) {
      push({ title: "Impossible d'ouvrir la déclaration", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  };
  const current = data.current;
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-3 p-5">
          <p className="text-sm text-foreground" data-testid="registry-card-message">
            {data.card.message}
          </p>
          <div className="flex flex-wrap gap-2">
            {data.open ? (
              <Link href={`${base}/declaration/${data.open.id}`} className="focus-ring inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
                {data.open.status === "BROUILLON" || data.open.status === "INCOMPLETE" ? "Reprendre ma déclaration" : "Suivre mon dossier"}
              </Link>
            ) : current ? (
              <>
                <Button variant="outline" onClick={() => start("MISE_A_JOUR")} loading={busy}>
                  <FilePlus2 className="h-4 w-4" aria-hidden /> Déclarer un changement (mise à jour)
                </Button>
                <Button variant="outline" onClick={() => start("RENOUVELLEMENT")} loading={busy}>
                  Déclaration de renouvellement
                </Button>
              </>
            ) : (
              <Button onClick={() => start("INITIALE")} loading={busy}>
                <FilePlus2 className="h-4 w-4" aria-hidden /> Commencer ma déclaration
              </Button>
            )}
          </div>
          {data.company && (
            <p className="text-xs text-muted-foreground">
              Dossier n° {data.company.fileNumber} · prochaine confirmation annuelle : {formatDate(data.company.nextAnnualConfirmation)} ; renouvellement : {formatDate(data.company.renewalDue)}.
            </p>
          )}
        </CardContent>
      </Card>
      {current && (current.outcome === "VERIFIEE" || current.outcome === "VERIFIEE_RESERVES") && !data.open && (
        <OtpSignature
          title="Confirmation annuelle en un clic (rien n'a changé)"
          text={data.texts.confirmation}
          destinationHint={(channel) =>
            channel === "SMS"
              ? "Le code sera envoyé par SMS au téléphone du représentant légal déclaré en section A de votre déclaration vérifiée."
              : "Le code sera envoyé à l'adresse électronique de votre compte."
          }
          onRequestCode={async (channel) => (await apiClient.post<OtpSent>("/propriete-reelle/confirmation-annuelle/code", { channel })).data!}
          onSign={async (code, textId) => {
            await apiClient.post("/propriete-reelle/confirmation-annuelle", { code, textId, accepted: true });
            await queryClient.invalidateQueries({ queryKey: ["propriete-reelle"] });
          }}
        />
      )}
      {current && (current.outcome === "VERIFIEE" || current.outcome === "VERIFIEE_RESERVES") && (
        <Section title="Préparation de la déclaration à l'ARSP" description="Document reprenant les éléments de l'Art. 9 bis de la Loi n° 26/017, que vous déposez vous-même auprès de l'ARSP. La plateforme n'envoie rien à l'ARSP.">
          <p className="text-sm font-medium">{ARSP_MENTION}</p>
          <Button variant="outline" onClick={() => downloadFile(`/propriete-reelle/declarations/${current.id}/arsp`, "preparation-arsp.pdf").catch((e) => push({ title: "Téléchargement impossible", description: errorMessage(e), variant: "error" }))}>
            <FileDown className="h-4 w-4" aria-hidden /> Télécharger le document
          </Button>
        </Section>
      )}
      <Section title="Versions de ma déclaration">
        {data.declarations.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune déclaration pour l&apos;instant.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.declarations.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  Version {d.version} · {NATURE_LABELS[d.nature]} {d.isCurrent ? "(fait foi)" : ""} · PCR {pct(d.pcr)}
                </span>
                <span className="flex items-center gap-2">
                  <StatusBadge status={d.status} />
                  <OutcomeBadge outcome={d.outcome} />
                  <Link className="text-primary-700 hover:underline" href={`${base}/declaration/${d.id}`}>
                    Ouvrir<span className="sr-only"> la version {d.version}</span>
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {data.measures.length > 0 && <MeasuresPanel file={data} />}
      <Section title="Journal des consultations de mon dossier" description="Qui a consulté votre dossier, quand et pour quel motif (hors transmissions soumises à une obligation de discrétion).">
        {data.consultations.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune consultation.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {data.consultations.map((c, i) => (
              <li key={i} className="py-1.5">
                {formatDateTime(c.at)} · {c.label} : {c.organisation ?? "-"} · motif : {c.motive ?? "-"}
                {c.market ? ` (marché ${c.market})` : ""}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function MeasuresPanel({ file }: { file: MyFile }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [text, setText] = useState<Record<string, string>>({});
  return (
    <Section title="Procédures et mesures" description="Aucune mesure grave sans notification des faits et délai de quinze jours pour vos observations (Art. 25).">
      {file.measures.map((m) => (
        <div key={m.id} className="space-y-2 rounded-xl border border-border p-3 text-sm">
          <p className="font-semibold">
            {m.kindLabel} · {m.stepLabel}
          </p>
          <p className="whitespace-pre-line">{m.facts}</p>
          {m.step === "FAITS_NOTIFIES" && (
            <>
              <Label htmlFor={`obs-${m.id}`}>Mes observations (jusqu&apos;au {formatDate(m.observationsDeadline)})</Label>
              <Textarea id={`obs-${m.id}`} value={text[m.id] ?? ""} onChange={(e) => setText({ ...text, [m.id]: e.target.value })} />
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    await apiClient.post(`/propriete-reelle/mesures/${m.id}/observations`, { text: text[m.id] ?? "" });
                    await queryClient.invalidateQueries({ queryKey: ["propriete-reelle"] });
                  } catch (e) {
                    push({ title: "Observations non enregistrées", description: errorMessage(e), variant: "error" });
                  }
                }}
              >
                Envoyer mes observations
              </Button>
            </>
          )}
          {m.decisionMotivation && <p>Décision : {m.decisionMotivation}</p>}
        </div>
      ))}
    </Section>
  );
}

export function MpmeDeclarationPage({ id, base = MPME_BASE }: { id: string; base?: string }) {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["propriete-reelle", "declaration", id], queryFn: async () => (await apiClient.get<Detail>(`/propriete-reelle/declarations/${id}`)).data! });
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-heading">Déclaration des bénéficiaires effectifs</h1>
        <Link href={base} className="text-sm text-primary-700 hover:underline">
          Retour à mon dossier
        </Link>
      </header>
      <RegistryGate>
        {isLoading ? <Skeleton className="h-96 w-full" /> : error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : data ? <DeclarationBody detail={data} /> : <EmptyState title="Déclaration introuvable" />}
      </RegistryGate>
    </div>
  );
}

function DeclarationBody({ detail }: { detail: Detail }) {
  if (detail.status === "BROUILLON" || detail.status === "INCOMPLETE") return <DeclarationWizard declaration={detail} />;
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Dossier n° {detail.fileNumber} · version {detail.version} déposée le {formatDateTime(detail.submittedAt)}
        {detail.sla?.elapsedBusinessDays != null ? ` · instruction : ${detail.sla.elapsedBusinessDays} jour(s) ouvré(s) sur un délai indicatif de ${detail.sla.limit}` : ""}.
      </p>
      <RequestsPanel detail={detail} />
      {detail.decisions?.length ? (
        <Section title="Décision">
          {detail.decisions.map((d, i) => (
            <p key={i} className="text-sm">
              {formatDateTime(d.at)} · <span className="font-semibold">{d.outcomeLabel}</span> : {d.motivation}
            </p>
          ))}
        </Section>
      ) : null}
      <AppealPanel detail={detail} />
      <DeclarationReadView detail={detail} viewer="OWNER" />
    </div>
  );
}

function RequestsPanel({ detail }: { detail: Detail }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const open = (detail.requests ?? []).filter((r) => !r.answeredAt);
  if (!detail.requests?.length) return null;
  return (
    <Section title="Demandes de la Cellule de vérification" description={detail.status === "EN_ATTENTE" ? "Le délai indicatif d'instruction est suspendu jusqu'à votre réponse. Joignez les pièces depuis la rubrique « Pièces »." : undefined}>
      {detail.requests.map((r) => (
        <div key={r.id} className="space-y-2 rounded-xl border border-border p-3 text-sm">
          <p className="font-semibold">
            {r.kindLabel} · {formatDateTime(r.createdAt)}
            {r.dueDate ? `, avant le ${formatDate(r.dueDate)}` : ""}
          </p>
          <p className="whitespace-pre-line">{r.message}</p>
          {r.answeredAt ? (
            <p className="text-muted-foreground">Réponse du {formatDateTime(r.answeredAt)} : {r.answer}</p>
          ) : (
            open.includes(r) && (
              <>
                <Label htmlFor={`answer-${r.id}`}>Ma réponse</Label>
                <Textarea id={`answer-${r.id}`} value={answers[r.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [r.id]: e.target.value })} />
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await apiClient.post(`/propriete-reelle/declarations/${detail.id}/demandes/${r.id}/reponse`, { answer: answers[r.id] ?? "" });
                      await queryClient.invalidateQueries({ queryKey: ["propriete-reelle"] });
                    } catch (e) {
                      push({ title: "Réponse non envoyée", description: errorMessage(e), variant: "error" });
                    }
                  }}
                >
                  Envoyer ma réponse
                </Button>
              </>
            )
          )}
        </div>
      ))}
    </Section>
  );
}

function AppealPanel({ detail }: { detail: Detail }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [grounds, setGrounds] = useState("");
  if (detail.status === "EN_RECOURS") {
    return (
      <Section title="Recours en cours">
        <p className="text-sm">Votre recours est examiné par le Comité de recours (trois membres, dont au moins un extérieur au Programme).</p>
      </Section>
    );
  }
  if (detail.status !== "DECISION_NOTIFIEE" || !detail.appealDeadline || new Date(`${detail.appealDeadline}T23:59:59`) < new Date()) return null;
  return (
    <Section title="Former un recours" description={`Possible jusqu'au ${formatDate(detail.appealDeadline)} (quinze jours suivant la notification, Art. 25).`}>
      <Label htmlFor="appeal-grounds">Motifs du recours</Label>
      <Textarea id="appeal-grounds" value={grounds} onChange={(e) => setGrounds(e.target.value)} />
      <Button
        variant="outline"
        onClick={async () => {
          try {
            await apiClient.post(`/propriete-reelle/declarations/${detail.id}/recours`, { grounds });
            await queryClient.invalidateQueries({ queryKey: ["propriete-reelle"] });
            push({ title: "Recours déposé", variant: "success" });
          } catch (e) {
            push({ title: "Recours refusé", description: errorMessage(e), variant: "error" });
          }
        }}
      >
        <Scale className="h-4 w-4" aria-hidden /> Déposer mon recours
      </Button>
    </Section>
  );
}
