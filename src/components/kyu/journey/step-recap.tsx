"use client";

import { useEffect, useState } from "react";
import { Send, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { validateSubmission } from "@/lib/kyu/forms";
import { formatDate, PIECE_LABELS } from "@/lib/kyu/labels";
import type { KyuApplicantDossier, KyuApplicantStatus, KyuConfiguration, KyuIssue } from "@/lib/kyu/types";
import { IssueList, ReadRow, StepIntro } from "@/components/kyu/journey/common";
import { useLocationNames } from "@/components/kyu/journey/division-selects";
import { ApplicantPiecePreview } from "@/components/kyu/piece-slot";
import { useNationalities } from "@/lib/kyu/queries";
import { AnnexError } from "@/components/admin-programme/kit";

/** Recapitulatif complet de ses donnees et pieces (KYU-INS-07), en lecture seule. */
export function DossierSummary({ dossier, config }: { dossier: KyuApplicantDossier; config: KyuConfiguration }) {
  const i = dossier.identity;
  const a = dossier.academic;
  const names = useLocationNames(i);
  const countries = useNationalities();
  const idType = config.idTypes.find((t) => t.code === i.idType);
  const level = config.terminalLevels.find((l) => l.code === a.level);
  const pieces = [...dossier.pieces].sort((x, y) => x.kind.localeCompare(y.kind) || x.slot - y.slot);

  return (
    <div className="space-y-4" data-testid="dossier-summary">
      <AnnexError query={[countries, ...names.queries]} message="Certains libellés (nationalité, localisation) n'ont pas pu être chargés." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Compte et identité</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              <ReadRow label="E-mail" value={dossier.account.email} />
              <ReadRow label="Téléphone" value={dossier.account.phone} />
              <ReadRow label="Nom" value={i.lastName} />
              <ReadRow label="Postnom" value={i.postName} />
              <ReadRow label="Prénom(s)" value={i.firstNames} />
              <ReadRow label="Sexe" value={i.sex} />
              <ReadRow label="Naissance" value={[formatDate(i.birthDate), i.birthPlace].filter(Boolean).join(" à ")} />
              <ReadRow label="Nationalité" value={countries.data?.find((c) => c.code === i.nationality)?.nom ?? i.nationality} />
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Résidence et pièce d&apos;identité</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              <ReadRow label="Province" value={names.province} />
              <ReadRow label="Ville / territoire" value={names.city} />
              <ReadRow label="Commune" value={names.commune ?? i.communeText} />
              <ReadRow label="Adresse" value={i.address} />
              <ReadRow label="Type de pièce" value={idType?.label ?? i.idType} />
              <ReadRow label="Numéro" value={i.idNumber} />
              <ReadRow label="Délivrée le" value={formatDate(i.idIssueDate)} />
              <ReadRow label="Expire le" value={i.idExpiryDate ? formatDate(i.idExpiryDate) : "-"} />
              <ReadRow label="Autorité, lieu" value={[i.idIssuingAuthority, i.idIssuePlace].filter(Boolean).join(", ")} />
            </dl>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Université et parcours</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              <ReadRow
                label="Établissement"
                value={a.university ? `${a.university.name}${a.university.status !== "VERIFIED" ? " (en attente de vérification)" : ""}` : ""}
              />
              <ReadRow label="Faculté" value={a.faculty} />
              <ReadRow label="Département / filière" value={a.department} />
              <ReadRow label="Niveau" value={level?.label ?? a.level} />
              <ReadRow label="Matricule" value={a.studentNumber} />
              <ReadRow label="Année académique" value={a.academicYear} />
            </dl>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pièces et vidéo</CardTitle>
        </CardHeader>
        <CardContent>
          {pieces.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune pièce envoyée.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pieces.map((p) => (
                <li key={p.id} className="min-w-0 space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    {PIECE_LABELS[p.kind]}
                    {p.kind === "TRANSCRIPT" || (p.kind === "ATTESTATION" && p.slot > 1) ? ` n° ${p.slot}` : ""}
                    {p.academicYear ? ` (${p.academicYear})` : ""}
                  </p>
                  <ApplicantPiecePreview piece={p} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const TOTP_HELP = "Code de votre application d'authentification (6 chiffres). Un même code ne sert qu'une fois : attendez le suivant si besoin.";

/** Declaration sur l'honneur (KYU-INS-08) + re-authentification TOTP (KYU-INS-09), puis soumission (T1) ou reponse a un complement (T6). */
/** Commandes exposées à la modale du parcours, dont le pied de page porte le bouton d'envoi. */
export interface SubmitControls {
  /** Contrôle la déclaration et le code ; affiche l'erreur dans le panneau. Vrai si l'envoi peut être confirmé. */
  check: () => boolean;
  /** Envoie la soumission (appel inchangé). Vrai si le dossier est parti. */
  submit: () => Promise<boolean>;
}

export function SubmitPanel({
  dossier,
  label,
  onSubmitted,
  registerControls,
}: {
  dossier: KyuApplicantDossier;
  label: string;
  onSubmitted: (status: KyuApplicantStatus) => void;
  /** Si fourni, le bouton d'envoi est celui de la modale : le panneau ne montre pas le sien. */
  registerControls?: (controls: SubmitControls | null) => void;
}) {
  const { push } = useToast();
  const [accepted, setAccepted] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocking, setBlocking] = useState<KyuIssue[]>([]);
  const [error, setError] = useState<string | null>(null);

  function check(): boolean {
    setError(null);
    setBlocking([]);
    const problem = validateSubmission({ accepted, code });
    if (problem) setError(problem);
    return !problem;
  }

  async function submit(): Promise<boolean> {
    if (!check()) return false;
    setBusy(true);
    try {
      const res = await apiClient.post<KyuApplicantStatus>("/kyu/demandeur/soumission", {
        totpCode: code,
        declarationAccepted: true,
        declarationVersion: dossier.declaration.version,
      });
      push({ title: "Dossier envoyé", description: "Vous recevrez une décision dans les 72 heures.", variant: "success" });
      onSubmitted(res.data!);
      return true;
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "KYU_SUBMISSION_BLOCKED") {
        setBlocking(((e.details?.issues as KyuIssue[] | undefined) ?? []).map((i) => i));
        setError(e.message);
      } else if (e instanceof ApiClientError && e.code === "TOTP_INVALID") {
        setError("Code d'authentification invalide ou déjà utilisé : saisissez le code suivant affiché par l'application.");
      } else {
        setError(errorMessage(e));
      }
      setCode("");
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    registerControls?.({ check, submit });
    return () => registerControls?.(null);
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-primary" /> Déclaration sur l&apos;honneur
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <blockquote className="whitespace-pre-line rounded-xl bg-surface-muted/50 p-4 text-sm text-foreground" data-testid="declaration-text">
          {dossier.declaration.text}
        </blockquote>
        <label className="flex items-start gap-2 text-sm" htmlFor="kyu-declaration">
          <input id="kyu-declaration" type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-primary" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>
            Je certifie sur l&apos;honneur l&apos;exactitude des informations et des pièces fournies, et je reconnais qu&apos;une fausse
            déclaration entraîne l&apos;exclusion définitive du programme.
          </span>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="kyu-submit-totp" className="mb-1.5 block text-sm font-medium text-foreground">
              Code d&apos;authentification
            </label>
            <Input
              id="kyu-submit-totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
            <p className="mt-1 text-xs text-muted-foreground">{TOTP_HELP}</p>
          </div>
          {!registerControls && (
            <Button type="button" size="lg" disabled={!accepted} loading={busy} onClick={() => void submit()}>
              <Send className="h-4 w-4" /> {label}
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <IssueList issues={blocking} title="Points bloquants" />
      </CardContent>
    </Card>
  );
}

export function StepRecap({
  dossier,
  config,
  onSubmitted,
  registerControls,
}: {
  dossier: KyuApplicantDossier;
  config: KyuConfiguration;
  onSubmitted: (status: KyuApplicantStatus) => void;
  registerControls?: (controls: SubmitControls | null) => void;
}) {
  const issues = dossier.steps.slice(1, 6).flatMap((s) => s.issues.map((i) => ({ ...i, message: `Étape ${s.step} : ${i.message}` })));
  const accountIncomplete = !dossier.steps[0]?.complete;
  return (
    <div className="space-y-5">
      <StepIntro title="Étape 7 : Récapitulatif et soumission">
        Relisez l&apos;ensemble de votre dossier. Après la soumission, il ne pourra plus être modifié, sauf si un agent vous demande un
        complément.
      </StepIntro>
      {accountIncomplete && <IssueList issues={[{ field: "account", message: "Étape 1 : terminez la vérification de votre compte." }]} />}
      <IssueList issues={issues} title="Votre dossier est incomplet" />
      <DossierSummary dossier={dossier} config={config} />
      {dossier.canSubmit && <SubmitPanel dossier={dossier} label="Soumettre mon dossier" onSubmitted={onSubmitted} registerControls={registerControls} />}
    </div>
  );
}
