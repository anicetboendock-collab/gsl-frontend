"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, FilePlus2, ArrowRight, MessageSquareWarning } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { FieldError, HelpText, Label, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { APPLICANT_STATUS_TONE, formatDate, formatDateTime } from "@/lib/kyu/labels";
import { useKyuConfig, useKyuDossier, useKyuStatus, useRefreshKyu } from "@/lib/kyu/queries";
import { KyuConfirmModal } from "@/components/kyu/confirm-modal";
import { MIN_APPEAL_LENGTH, validateAppeal } from "@/lib/kyu/forms";
import { DossierSummary } from "@/components/kyu/journey/step-recap";
import { AnnexError } from "@/components/admin-programme/kit";
import { COURRIEL_BRANCHE, SMS_BRANCHE } from "@/components/public/service-notices";

/**
 * Page de statut du demandeur (KYU-NOT-04) : exactement le statut des
 * notifications (`label` de l'API), sans alerte, motif ni grille. Rejet :
 * message generique, recours (un seul, dans le delai) et date de resoumission.
 */

/** Precision affichee sous le statut : jamais de detail interne. */
const STATUS_TEXT: Record<string, string> = {
  BROUILLON: "Votre dossier n'est pas encore soumis. Complétez les étapes puis soumettez-le.",
  SOUMIS:
    COURRIEL_BRANCHE && SMS_BRANCHE
      ? "Votre dossier est en cours de traitement. Une décision vous sera notifiée par e-mail et SMS dans les 72 heures suivant la soumission."
      : "Votre dossier est en cours de traitement ; la décision est attendue dans les 72 heures suivant la soumission. Les courriels et les SMS ne sont pas encore actifs : revenez sur cette page pour la consulter.",
  COMPLEMENT_DEMANDE: "Un agent vous demande de renvoyer certaines pièces avant la date limite.",
  VALIDE: "Votre compte étudiant est actif : vous avez accès à toute la plateforme.",
  REJETE: "Votre dossier n'a pas pu être validé.",
  CLOS: "Votre dossier a été clos. Vous pouvez en commencer un nouveau.",
  DESACTIVE: "Ce compte est désactivé.",
};

function AppealForm({ deadline, onFiled }: { deadline: string | null; onFiled: () => void }) {
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>();
  const length = text.trim().length;

  function review() {
    const problem = validateAppeal(text);
    setError(problem);
    if (!problem) setConfirming(true);
  }

  async function submit(): Promise<boolean> {
    try {
      await apiClient.post("/kyu/demandeur/recours", { text: text.trim() });
      push({ title: "Recours enregistré", description: "Il sera examiné par un superviseur.", variant: "success" });
      setConfirming(false);
      setOpen(false);
      onFiled();
      return true;
    } catch (e) {
      setConfirming(false);
      setError(errorMessage(e));
      push({ title: "Recours impossible", description: errorMessage(e), variant: "error" });
      return false;
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquareWarning className="h-4 w-4 text-primary" /> Déposer un recours
        </CardTitle>
        <CardDescription>
          Un seul recours écrit est possible, jusqu&apos;au {formatDateTime(deadline)}. Il est examiné par un superviseur qui n&apos;a pas
          traité votre dossier.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button type="button" onClick={() => setOpen(true)}>
          Rédiger mon recours
        </Button>
      </CardContent>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title="Recours contre le rejet"
        description="Un seul recours écrit est possible : relisez-le avant de l'envoyer."
        locked={confirming}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="button" onClick={review}>
              Envoyer le recours
            </Button>
          </>
        }
      >
        <Label htmlFor="kyu-appeal">Texte du recours</Label>
        <Textarea
          id="kyu-appeal"
          value={text}
          maxLength={2000}
          rows={7}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "kyu-appeal-error" : undefined}
          onChange={(e) => setText(e.target.value)}
          placeholder="Expliquez pourquoi votre dossier devrait être réexaminé."
        />
        <FieldError id="kyu-appeal-error" message={error} />
        <HelpText>
          {length} / 2000 caractères ({MIN_APPEAL_LENGTH} au moins)
        </HelpText>
      </Modal>

      <KyuConfirmModal
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={submit}
        title="Envoyer votre recours ?"
        description="Vous ne pourrez pas en déposer un deuxième."
        confirmLabel="Confirmer l'envoi du recours"
      />
    </Card>
  );
}

export function KyuStatusView() {
  const router = useRouter();
  const { push } = useToast();
  const status = useKyuStatus();
  const dossier = useKyuDossier();
  const config = useKyuConfig();
  const refresh = useRefreshKyu();
  const [confirmNew, setConfirmNew] = useState(false);

  async function newDossier(): Promise<boolean> {
    try {
      await apiClient.post("/kyu/demandeur/nouveau-dossier");
      refresh();
      router.push("/kyu");
      return true;
    } catch (e) {
      const at = e instanceof ApiClientError ? (e.details?.availableAt as string | undefined) : undefined;
      push({ title: "Nouveau dossier impossible", description: at ? `Possible à partir du ${formatDate(at)}.` : errorMessage(e), variant: "error" });
      setConfirmNew(false);
      return false;
    }
  }

  if (status.isLoading) return <Skeleton className="h-48 w-full" />;
  if (status.error || !status.data) {
    const missing = status.error instanceof ApiClientError && (status.error.status === 404 || status.error.status === 403);
    if (status.error && !missing) {
      return (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm">
          <p className="flex items-center gap-2 font-medium text-danger">
            <AlertTriangle className="h-4 w-4" aria-hidden /> Statut indisponible
          </p>
          <p className="text-muted-foreground">Le statut de votre dossier n&apos;a pas pu être chargé.</p>
          <Button size="sm" variant="outline" onClick={() => void status.refetch()}>
            Réessayer
          </Button>
        </div>
      );
    }
    return <EmptyState title="Aucun dossier de vérification" description="Ce compte n'a pas de dossier KYU." />;
  }
  const s = status.data;
  const appeal = s.appeal;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Statut de mon dossier</h1>
        <p className="mt-1 text-sm text-muted-foreground">Référence {s.reference}</p>
      </div>

      <Card>
        <CardContent className="space-y-3 pt-5" data-testid="kyu-status">
          <Badge tone={APPLICANT_STATUS_TONE[s.status]} className="text-sm" data-status={s.status}>
            {s.label}
          </Badge>
          {s.status !== "REJETE" && <p className="text-sm text-muted-foreground">{STATUS_TEXT[s.status]}</p>}
          <p className="text-xs text-muted-foreground">Dernière mise à jour : {formatDateTime(s.updatedAt)}</p>

          {s.status === "BROUILLON" && (
            <Link href="/kyu">
              <Button type="button">
                Continuer mon dossier <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          )}
          {s.status === "COMPLEMENT_DEMANDE" && s.complement && (
            <div className="space-y-2">
              <ul className="list-disc pl-5 text-sm">
                {s.complement.pieces.map((p) => (
                  <li key={p.kind}>{p.label}</li>
                ))}
              </ul>
              <p className="text-sm">
                Date limite : <span className="font-medium">{formatDateTime(s.complement.deadline)}</span>
              </p>
              <Link href="/kyu">
                <Button type="button">
                  Répondre à la demande <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          )}
          {s.status === "VALIDE" && (
            <Link href="/etudiant">
              <Button type="button">
                Accéder à mon espace étudiant <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          )}
          {s.status === "REJETE" && (
            <div className="space-y-1 text-sm text-muted-foreground">
              {s.newDossierAllowedAt && !s.newDossierAllowed && (
                <p data-testid="resubmission-date">Vous pourrez soumettre un nouveau dossier à partir du {formatDate(s.newDossierAllowedAt)}.</p>
              )}
              {appeal.filedAt && (
                <p data-testid="appeal-state">
                  Recours déposé le {formatDate(appeal.filedAt)} : {appeal.state === "EXAMINE" ? "recours examiné." : "en cours d'examen."}
                </p>
              )}
            </div>
          )}
          {s.newDossierAllowed && (s.status === "CLOS" || s.status === "REJETE" || s.status === "VALIDE") && (
            <div className="space-y-1">
              {s.status === "VALIDE" && (
                <p className="text-xs text-muted-foreground">Vos données d&apos;identité ont changé ? Leur modification passe par un nouveau dossier.</p>
              )}
              <Button type="button" variant={s.status === "VALIDE" ? "outline" : "primary"} onClick={() => setConfirmNew(true)}>
                <FilePlus2 className="h-4 w-4" /> Commencer un nouveau dossier
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <KyuConfirmModal
        open={confirmNew}
        onClose={() => setConfirmNew(false)}
        onConfirm={newDossier}
        title="Commencer un nouveau dossier ?"
        description="Un nouveau dossier de vérification sera ouvert : vous repartirez du début du parcours."
        confirmLabel="Oui, commencer un nouveau dossier"
      />

      {s.status === "REJETE" && appeal.possible && !appeal.filedAt && <AppealForm deadline={appeal.deadline} onFiled={refresh} />}

      {["SOUMIS", "VALIDE"].includes(s.status) && <AnnexError query={[dossier, config]} message="Le détail de votre dossier n'a pas pu être chargé." hideRefusal />}

      {dossier.data && config.data && ["SOUMIS", "VALIDE"].includes(s.status) && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-foreground">Mon dossier (lecture seule)</h2>
          <DossierSummary dossier={dossier.data} config={config.data} />
        </section>
      )}
    </div>
  );
}
