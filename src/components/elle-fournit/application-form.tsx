"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, CheckCircle2, Download, FileText, Trash2, Upload } from "lucide-react";
import { ApiClientError, apiClient, errorMessage } from "@/lib/api-client";
import { PROVINCES } from "@/lib/public-forms";
import { elleFournitStepErrors } from "@/lib/dossier-steps";
import { ServerStepsModal } from "@/components/forms/server-steps-modal";
import { CELLULE_ECOUTE } from "@/lib/ecoute";
import {
  AUTOCHTONE_CONSENT,
  CHIFFRES_AFFAIRES,
  DECLARATIONS,
  DECL_CONTROLE,
  EDITION_LABELS,
  ELLE_FOURNIT_API,
  FORMES_JURIDIQUES,
  NATIONALITES,
  NORMES,
  NORME_STATUTS,
  PRIVACY_POLICY_PATH,
  SEXES,
  STEPS,
  TYPES_ACHETEURS,
  formatBytes,
  formatKinshasa,
  type Answers,
  type Category,
  type Edition,
  type Issue,
  type Overview,
  type SlotInfo,
} from "@/lib/elle-fournit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea, HelpText } from "@/components/ui/form-fields";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { scrollToTop } from "@/lib/scroll";

const QUERY_KEY = ["elle-fournit", "2027"];
const NUMERIC = new Set(["employes_total", "employes_femmes", "part_capital_femmes", "part_votes_femmes"]);
const ACCEPT = "application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png";
const OUI_NON = [
  { value: "OUI", label: "Oui" },
  { value: "NON", label: "Non" },
];

interface Reference {
  client?: string;
  produit?: string;
  annee?: number | string | null;
  contact?: string;
}
interface Dirigeante {
  nom?: string;
  fonction?: string;
}

/** Valeurs envoyées à l'API : nombres convertis, "" efface la réponse ; l'horodatage reste l'affaire du serveur. */
function toPayload(answers: Answers): Answers {
  const out: Answers = {};
  for (const [key, value] of Object.entries(answers)) {
    if (key === "horodatage") continue;
    if (NUMERIC.has(key)) {
      out[key] = value === "" || value === null || value === undefined ? null : Number(value);
    } else if (key === "references") {
      out[key] = ((value as Reference[]) ?? [])
        .map((r) => ({ ...r, annee: r.annee === "" || r.annee === undefined || r.annee === null ? null : Number(r.annee) }))
        .filter((r) => r.client || r.produit || r.annee || r.contact);
    } else if (key === "dirigeantes") {
      out[key] = ((value as Dirigeante[]) ?? []).filter((d) => d.nom || d.fonction);
    } else {
      out[key] = value === undefined ? null : value;
    }
  }
  return out;
}

export function ElleFournitApplicationForm() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => (await apiClient.get<Overview>(ELLE_FOURNIT_API)).data as Overview,
  });
  const [answers, setAnswers] = useState<Answers>({});
  const [category, setCategory] = useState<Category | "">("");
  const [edition, setEdition] = useState<Edition | "">("");
  const [step, setStep] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitIssues, setSubmitIssues] = useState<Issue[] | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  // null : la modale s'ouvre d'office tant que le dossier n'est pas soumis.
  const [open, setOpen] = useState<boolean | null>(null);
  const [stepErrors, setStepErrors] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  const overview = query.data;
  const application = overview?.application ?? null;
  const submitted = !!application && application.status !== "DRAFT";

  // Premier chargement : réponses enregistrées, sinon coordonnées du compte (les cases ne sont jamais pré-cochées).
  useEffect(() => {
    if (!overview || loaded) return;
    if (application) {
      setAnswers(application.answers ?? {});
      setCategory(application.category ?? "");
      setEdition(application.edition ?? "");
    } else {
      setAnswers({ email: overview.account.email, ...(overview.account.phone ? { telephone: overview.account.phone } : {}) });
    }
    setLoaded(true);
  }, [overview, application, loaded]);

  const refresh = (data: Overview | undefined) => {
    if (data) queryClient.setQueryData(QUERY_KEY, data);
  };
  const set = (key: string, value: unknown) => setAnswers((prev) => ({ ...prev, [key]: value }));
  const str = (key: string) => (answers[key] === undefined || answers[key] === null ? "" : String(answers[key]));
  const list = (key: string) => (Array.isArray(answers[key]) ? (answers[key] as string[]) : []);
  const bool = (key: string) => answers[key] === true;

  async function save(quiet = false): Promise<boolean> {
    setSaving(true);
    try {
      const res = await apiClient.patch<Overview>(`${ELLE_FOURNIT_API}/candidature`, {
        category: category || null,
        edition: edition || null,
        answers: toPayload(answers),
      });
      refresh(res.data);
      setSubmitIssues(null);
      if (!quiet) {
        push(
          submitted
            ? { title: "Modifications enregistrées", description: "Votre dossier soumis est à jour.", variant: "success" }
            : { title: "Étape enregistrée", description: "Vous pouvez reprendre votre candidature à tout moment.", variant: "success" },
        );
      }
      return true;
    } catch (error) {
      if (error instanceof ApiClientError && Array.isArray(error.details?.issues)) setSubmitIssues(error.details.issues as Issue[]);
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
      return false;
    } finally {
      setSaving(false);
    }
  }

  function jump(target: number) {
    if (target > step) {
      const errors = elleFournitStepErrors(step, answers);
      setStepErrors(errors);
      if (errors.length) return;
    } else {
      setStepErrors([]);
    }
    setStep(Math.max(1, Math.min(8, target)));
  }

  async function next() {
    const errors = elleFournitStepErrors(step, answers);
    setStepErrors(errors);
    if (errors.length) return;
    if (await save(true)) setStep((s) => Math.min(8, s + 1));
  }

  /** Enregistre d'abord, puis demande confirmation : la soumission est un acte qui ne se retire pas en ligne. */
  async function requestSubmit() {
    setSubmitIssues(null);
    if (await save(true)) setConfirming(true);
  }

  async function submit() {
    setSubmitting(true);
    try {
      const res = await apiClient.post<Overview>(`${ELLE_FOURNIT_API}/candidature/valider`);
      refresh(res.data);
      setOpen(false);
      scrollToTop();
    } catch (error) {
      if (error instanceof ApiClientError && Array.isArray(error.details?.issues)) setSubmitIssues(error.details.issues as Issue[]);
      push({ title: "Candidature non soumise", description: errorMessage(error), variant: "error" });
    } finally {
      setConfirming(false);
      setSubmitting(false);
    }
  }

  async function uploadPiece(slot: SlotInfo, file: File | undefined) {
    if (!file || !overview) return;
    const limit = overview.catalog.maxPieceBytes;
    if (file.size > limit) {
      push({
        title: "Fichier trop volumineux",
        description: `« ${file.name} » pèse ${formatBytes(file.size)} : ${formatBytes(limit)} au plus par fichier. Réduisez-le (photo moins lourde, PDF compressé) puis déposez-le à nouveau.`,
        variant: "error",
      });
      return;
    }
    const form = new FormData();
    form.append("slot", slot.code);
    form.append("file", file);
    setUploading(slot.code);
    try {
      refresh((await apiClient.upload<Overview>(`${ELLE_FOURNIT_API}/candidature/pieces`, form)).data);
    } catch (error) {
      push({ title: "Document non déposé", description: errorMessage(error), variant: "error" });
    } finally {
      setUploading(null);
    }
  }

  async function removePiece(id: string) {
    try {
      refresh((await apiClient.delete<Overview>(`${ELLE_FOURNIT_API}/candidature/pieces/${id}`)).data);
    } catch (error) {
      push({ title: "Document non retiré", description: errorMessage(error), variant: "error" });
    }
  }

  const employs = Number(str("employes_total") || 0) > 0;
  const issues = useMemo(() => submitIssues ?? application?.issues ?? [], [submitIssues, application]);
  const issueFields = useMemo(() => new Set(issues.map((i) => i.field)), [issues]);
  const issuesByStep = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const i of issues) counts[i.step] = (counts[i.step] ?? 0) + 1;
    return counts;
  }, [issues]);

  if (query.isError && !overview) {
    return (
      <div role="alert" className="space-y-3 text-sm">
        <p className="text-danger">{errorMessage(query.error)}</p>
        <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>
          Réessayer
        </Button>
      </div>
    );
  }
  if (!overview || !loaded) return <Skeleton className="h-96" />;

  const { window: period, catalog } = overview;
  const isA = category === "A";
  const isB = category === "B";

  if (period.phase === "BEFORE") {
    return (
      <PeriodNotice icon={<CalendarClock className="h-6 w-6 text-primary" aria-hidden />} title="Les candidatures ne sont pas encore ouvertes">
        Le formulaire « Elle Fournit 2027 » sera disponible ici à partir du <strong>{period.opensLabel}</strong>, heure de Kinshasa.
        Les candidatures seront reçues jusqu’au {period.closesLabel}.
      </PeriodNotice>
    );
  }
  if (period.phase === "CLOSED") {
    return (
      <div className="space-y-4">
        {submitted && <SubmittedNotice overview={overview} closed />}
        <PeriodNotice icon={<CalendarClock className="h-6 w-6 text-muted-foreground" aria-hidden />} title="Les candidatures sont closes">
          Les candidatures Elle Fournit 2027 étaient ouvertes jusqu’au {period.closesLabel}, heure de Kinshasa.
          {application && !submitted ? " Votre brouillon n’a pas été soumis avant la clôture : il n’est pas pris en compte." : ""}
        </PeriodNotice>
      </div>
    );
  }
  if (submitted && !application!.editable) return <SubmittedNotice overview={overview} closed />;

  const piecesBySlot = (code: string) => (application?.pieces ?? []).filter((p) => p.slot === code);
  const slotRequired = (slot: SlotInfo) => slot.requiredAlways || (isA && slot.requiredCategoryA) || (isA && employs && slot.requiredCategoryAIfStaff);
  const engagements = (answers.engagements_clinique as Record<string, boolean> | undefined) ?? {};
  const setEngagement = (code: string, value: boolean) => {
    const nextValue = { ...engagements };
    if (value) nextValue[code] = true;
    else delete nextValue[code];
    set("engagements_clinique", nextValue);
  };
  const flag = (key: string) => issueFields.has(key);
  const dirigeantes: Dirigeante[] = (answers.dirigeantes as Dirigeante[] | undefined) ?? [];
  const stepIssues = issues.filter((i) => i.step === step);

  const isOpen = open ?? !submitted;
  const closeModal = () => {
    setConfirming(false);
    setOpen(false);
  };

  return (
    <div className="space-y-6">
      {submitted && <SubmittedNotice overview={overview} />}
      <Card>
        <CardContent className="space-y-3 pt-5 text-sm text-muted-foreground">
          <p>
            Candidatures ouvertes jusqu’au <strong className="text-foreground">{period.closesLabel}</strong>, heure de Kinshasa.
            {period.forced && (
              <Badge tone="warning" className="ml-2">
                Ouverture forcée (essai)
              </Badge>
            )}
          </p>
          <p>
            Huit étapes, enregistrées une par une : vous pouvez reprendre plus tard, sur téléphone ou sur ordinateur. Les champs marqués
            d’un astérisque (*) sont obligatoires. La candidature est gratuite.
          </p>
          <p>
            Vos données sont traitées selon notre{" "}
            <Link href={PRIVACY_POLICY_PATH} className="text-primary underline" target="_blank">
              politique de confidentialité
            </Link>
            .
          </p>
          <Button
            type="button"
            onClick={() => {
              setStepErrors([]);
              setOpen(true);
            }}
          >
            {submitted ? "Modifier mon dossier" : application ? "Continuer ma candidature" : "Commencer ma candidature"}
          </Button>
        </CardContent>
      </Card>

      <ServerStepsModal
        open={isOpen}
        onClose={closeModal}
        title={submitted ? "Modifier mon dossier Elle Fournit 2027" : "Ma candidature Elle Fournit 2027"}
        testId="elle-fournit-form"
        navTestId="elle-fournit-steps"
        steps={STEPS.map((label, i) => ({ n: i + 1, label, issues: issuesByStep[i + 1] }))}
        step={step}
        onJump={jump}
        onPrevious={() => jump(step - 1)}
        onNext={() => void next()}
        onSave={() => void save()}
        saveLabel={submitted ? "Enregistrer les modifications" : "Enregistrer"}
        saving={saving}
        submitting={submitting}
        errors={stepErrors}
        submit={
          submitted
            ? undefined
            : {
                label: "Soumettre ma candidature",
                confirmLabel: "Confirmer la soumission",
                confirmText: `La soumission est définitive : un numéro de dossier est attribué et aucun retrait en ligne n’est proposé. Les modifications restent possibles jusqu’au ${period.closesLabel}, heure de Kinshasa.`,
                confirming,
                onRequest: () => void requestSubmit(),
                onCancel: () => setConfirming(false),
                onConfirm: () => void submit(),
              }
        }
      >
      {step === 1 && (
        <Section n={1} title="Catégorie">
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-foreground">Choisissez votre catégorie *</legend>
            <div className="grid gap-3 md:grid-cols-2">
              {catalog.categories.map((c) => (
                <label
                  key={c.value}
                  className={cn("flex cursor-pointer gap-3 rounded-xl border p-4 text-sm", category === c.value ? "border-primary bg-primary-50" : "border-border")}
                >
                  <input type="radio" name="categorie" value={c.value} checked={category === c.value} onChange={() => setCategory(c.value)} />
                  <span>
                    <span className="block font-semibold text-foreground">{c.label}</span>
                    <span className="text-muted-foreground">{c.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-sm text-muted-foreground">Votre catégorie détermine les questions et les documents des étapes suivantes.</p>
        </Section>
      )}

      {step === 2 && (
        <Section n={2} title="Candidate">
          <Grid>
            <TextField id="nom" label="Nom et post-nom" required value={str("nom")} onChange={set} flagged={flag("nom")} />
            <TextField id="prenom" label="Prénom" required value={str("prenom")} onChange={set} flagged={flag("prenom")} />
            <Field
              id="date_naissance"
              label="Date de naissance"
              required
              flagged={flag("date_naissance")}
              help={isB ? `Catégorie B : de 18 à 35 ans au ${catalog.ageReferenceLabel}, contrôlé automatiquement.` : undefined}
            >
              <Input id="date_naissance" type="date" value={str("date_naissance")} onChange={(e) => set("date_naissance", e.target.value)} />
            </Field>
            <SelectField id="sexe" label="Sexe" required options={SEXES} value={str("sexe")} onChange={set} flagged={flag("sexe")} />
            <SelectField id="nationalite" label="Nationalité" required options={NATIONALITES} value={str("nationalite")} onChange={set} flagged={flag("nationalite")} />
            <TextField id="fonction" label="Fonction dans l’entreprise" required={isA} value={str("fonction")} onChange={set} flagged={flag("fonction")} />
            <TextField id="telephone" label="Téléphone" required type="tel" value={str("telephone")} onChange={set} flagged={flag("telephone")} help="Numéro utilisé par le Programme pour vous joindre." />
            <TextField id="whatsapp" label="WhatsApp, s’il est différent" type="tel" value={str("whatsapp")} onChange={set} />
            <TextField id="email" label="Adresse électronique" required type="email" value={str("email")} onChange={set} flagged={flag("email")} />
            <SelectField id="province_residence" label="Province de résidence" required options={PROVINCES.map((p) => ({ value: p, label: p }))} value={str("province_residence")} onChange={set} flagged={flag("province_residence")} />
            <TextField id="ville_residence" label="Ville de résidence" required value={str("ville_residence")} onChange={set} flagged={flag("ville_residence")} />
          </Grid>
        </Section>
      )}

      {step === 3 && (
        <Section n={3} title="Entreprise ou projet">
          {isB && <p className="text-sm text-muted-foreground">Catégorie B : un projet d’entreprise est accepté. Les champs de l’entreprise sont alors facultatifs.</p>}
          <Grid>
            <TextField id="nom_entreprise" label="Raison sociale ou nom du projet" required value={str("nom_entreprise")} onChange={set} flagged={flag("nom_entreprise")} />
            <SelectField id="forme_juridique" label="Forme juridique" required={isA} options={FORMES_JURIDIQUES} value={str("forme_juridique")} onChange={set} flagged={flag("forme_juridique")} />
            {str("forme_juridique") === "AUTRE" && (
              <TextField id="forme_juridique_precision" label="Forme juridique : précisez" required value={str("forme_juridique_precision")} onChange={set} flagged={flag("forme_juridique_precision")} />
            )}
            <Field id="date_creation" label="Date de création ou de début d’activité" required={isA} flagged={flag("date_creation")}>
              <Input id="date_creation" type="date" value={str("date_creation")} onChange={(e) => set("date_creation", e.target.value)} />
            </Field>
            <SelectField
              id="secteur"
              label="Secteur (catégorie d’achats)"
              required
              options={catalog.sectors.map((s) => ({ value: s.value, label: s.label }))}
              value={str("secteur")}
              onChange={set}
              flagged={flag("secteur")}
              help={catalog.sectors.find((s) => s.value === str("secteur"))?.examples}
            />
            <TextField id="employes_total" label="Effectif" required={isA} type="number" min={0} value={str("employes_total")} onChange={set} flagged={flag("employes_total")} />
            <TextField id="employes_femmes" label="Dont femmes" required={isA} type="number" min={0} value={str("employes_femmes")} onChange={set} flagged={flag("employes_femmes")} />
            <SelectField id="chiffre_affaires" label="Chiffre d’affaires de la dernière année (tranche)" required={isA} options={CHIFFRES_AFFAIRES} value={str("chiffre_affaires")} onChange={set} flagged={flag("chiffre_affaires")} />
            <TextField id="adresse" label="Adresse du siège ou du lieu d’activité" value={str("adresse")} onChange={set} />
          </Grid>
          <TextAreaField id="produits_services" label="Activités : produits ou services proposés" required value={str("produits_services")} onChange={set} flagged={flag("produits_services")} />
          <details className="rounded-xl border border-border p-4">
            <summary className="cursor-pointer text-sm font-medium text-foreground">Compléments facultatifs : capacités, références, normes, acheteurs visés</summary>
            <div className="mt-4 space-y-4">
              <CheckboxGroup id="provinces_livraison" label="Provinces où l’entreprise peut livrer" options={PROVINCES.map((p) => ({ value: p, label: p }))} values={list("provinces_livraison")} onChange={(v) => set("provinces_livraison", v)} columns />
              <TextAreaField id="capacite" label="Capacité : quantités livrables par mois, délais de livraison" value={str("capacite")} onChange={set} />
              <TextAreaField id="equipements" label="Équipements, locaux, véhicules dont vous disposez" value={str("equipements")} onChange={set} />
              <TextAreaField id="fabrique_rdc" label="Produits fabriqués ou transformés en RDC ? Lesquels ?" value={str("fabrique_rdc")} onChange={set} />
              <TextAreaField id="prix" label="Prix indicatifs ou fourchette de prix" value={str("prix")} onChange={set} />
              <References value={(answers.references as Reference[]) ?? []} onChange={(v) => set("references", v)} />
              <NormesGrid value={(answers.normes as Record<string, string | null>) ?? {}} onChange={(v) => set("normes", v)} answers={answers} set={set} />
              <TextAreaField id="normes_formation" label="Sur quelles normes souhaitez-vous être formée ?" value={str("normes_formation")} onChange={set} />
              <CheckboxGroup id="types_acheteurs" label="Types d’acheteurs que vous souhaitez rencontrer" options={TYPES_ACHETEURS} values={list("types_acheteurs")} onChange={(v) => set("types_acheteurs", v)} />
              {list("types_acheteurs").includes("AUTRES") && (
                <TextField id="types_acheteurs_autres" label="Autres : précisez" required value={str("types_acheteurs_autres")} onChange={set} flagged={flag("types_acheteurs_autres")} />
              )}
              <TextAreaField id="deja_fourni" label="Avez-vous déjà fourni une entreprise minière ou une administration ? Laquelle et quoi ?" value={str("deja_fourni")} onChange={set} />
            </div>
          </details>
        </Section>
      )}

      {step === 4 && (
        <Section n={4} title="Propriété et direction">
          {isA ? (
            <p className="text-sm text-muted-foreground">
              Catégorie A : une ou plusieurs femmes détiennent au moins 51 % du capital et des droits de vote, dirigent et contrôlent l’entreprise.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Catégorie B : étape facultative, à remplir si votre entreprise existe déjà.</p>
          )}
          <Grid>
            <TextField id="part_capital_femmes" label="Part du capital détenue par des femmes (en %)" required={isA} type="number" min={0} max={100} value={str("part_capital_femmes")} onChange={set} flagged={flag("part_capital_femmes")} />
            <TextField id="part_votes_femmes" label="Part des droits de vote détenue par des femmes (en %)" required={isA} type="number" min={0} max={100} value={str("part_votes_femmes")} onChange={set} flagged={flag("part_votes_femmes")} />
          </Grid>
          {issues
            .filter((i) => i.field === "part_capital_femmes" || i.field === "part_votes_femmes")
            .filter((i, idx, arr) => arr.findIndex((j) => j.message === i.message) === idx)
            .map((i) => (
              <p key={i.message} role="alert" className="flex gap-2 rounded-lg bg-danger/5 p-3 text-sm text-danger">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> {i.message}
              </p>
            ))}
          <fieldset>
            <legend className={cn("mb-2 text-sm font-medium text-foreground", flag("dirigeantes") && "text-warning")}>
              Dirigeantes : nom et fonction{isA && <span className="text-danger"> *</span>}
            </legend>
            <div className="space-y-2">
              {[...dirigeantes, {}].slice(0, 5).map((d, i) => (
                <div key={i} className="grid gap-2 md:grid-cols-2">
                  <Input
                    aria-label={`Dirigeante ${i + 1} : nom`}
                    placeholder="Nom"
                    value={d.nom ?? ""}
                    onChange={(e) => set("dirigeantes", Object.assign([...dirigeantes], { [i]: { ...d, nom: e.target.value } }))}
                  />
                  <Input
                    aria-label={`Dirigeante ${i + 1} : fonction`}
                    placeholder="Fonction"
                    value={d.fonction ?? ""}
                    onChange={(e) => set("dirigeantes", Object.assign([...dirigeantes], { [i]: { ...d, fonction: e.target.value } }))}
                  />
                </div>
              ))}
            </div>
          </fieldset>
          <TextAreaField id="associes" label="Associés ou actionnaires et part de chacun" value={str("associes")} onChange={set} />
          <TextAreaField id="decisions_quotidiennes" label="Qui prend les décisions quotidiennes de l’entreprise ?" value={str("decisions_quotidiennes")} onChange={set} />
          <TextAreaField id="signataire_contrats" label="Qui signe les contrats et les chèques ?" value={str("signataire_contrats")} onChange={set} />
          <RadioGroup
            id="dependance"
            label="L’entreprise dépend-elle d’une autre entreprise ou d’une autre personne (prêt, contrat de gestion, franchise, actionnaire qui décide) ?"
            required={isA}
            options={OUI_NON}
            value={str("dependance")}
            onChange={set}
            flagged={flag("dependance")}
          />
          {str("dependance") === "OUI" && (
            <TextAreaField id="dependance_explication" label="Si oui, expliquez" required value={str("dependance_explication")} onChange={set} flagged={flag("dependance_explication")} />
          )}
          <label className="flex gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={bool("decl_controle")} onChange={(e) => set("decl_controle", e.target.checked)} />
            <span className={cn(flag("decl_controle") && "text-warning")}>
              {DECL_CONTROLE}
              {isA && " *"}
            </span>
          </label>
          {isA && (
            <div className="rounded-xl border border-border bg-surface-muted/40 p-4 text-sm">
              <p className="font-medium text-foreground">Déclaration de propriété, de direction et de contrôle effectifs (GCL-EF-FORM-2026-01)</p>
              <p className="mt-1 text-muted-foreground">
                Téléchargez le modèle, faites-le signer par la dirigeante et chaque associée détenant au moins 10 % du capital, puis déposez-le à l’étape 5.
              </p>
              <a href={catalog.declarationProprieteHref} download className="mt-2 inline-flex items-center gap-2 text-primary underline">
                <Download className="h-4 w-4" aria-hidden /> Télécharger le modèle (Word)
              </a>
            </div>
          )}
        </Section>
      )}

      {step === 5 && (
        <Section n={5} title="Documents">
          <p className="text-sm text-muted-foreground">
            PDF ou image (JPEG, PNG), {formatBytes(catalog.maxPieceBytes)} au plus par fichier : vous pouvez photographier vos documents avec votre
            téléphone. Un document vous manque ? Cochez l’engagement : la clinique de conformité vous aide à l’obtenir. Ces documents ne sont jamais
            transmis aux acheteurs.
          </p>
          <ul className="space-y-3">
            {catalog.slots.map((slot) => {
              const pieces = piecesBySlot(slot.code);
              const inputId = `piece-${slot.code}`;
              if (slot.code === "DECLARATION_PROPRIETE" && !isA) return null;
              return (
                <li key={slot.code} className={cn("rounded-xl border p-4", flag(`piece:${slot.code}`) ? "border-warning" : "border-border")}>
                  <p className="text-sm font-medium text-foreground">
                    {slot.label}
                    {slotRequired(slot) && <span className="text-danger"> *</span>}
                    {slot.requiredCategoryAIfStaff && isA && !employs && <span className="font-normal text-muted-foreground"> (si l’entreprise emploie du personnel)</span>}
                  </p>
                  {pieces.map((p) => (
                    <div key={p.id} className="mt-2 flex items-center gap-2 text-sm">
                      <FileText className="h-4 w-4 shrink-0 text-success" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{p.originalName}</span>
                      <span className="text-xs text-muted-foreground">{formatBytes(p.sizeBytes)}</span>
                      <Button type="button" variant="ghost" size="sm" onClick={() => void removePiece(p.id)} aria-label={`Retirer ${p.originalName}`}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  ))}
                  {pieces.length < catalog.maxFilesPerSlot && (
                    <div className="mt-3">
                      <label htmlFor={inputId} className="sr-only">
                        Déposer : {slot.label}
                      </label>
                      <input
                        id={inputId}
                        type="file"
                        accept={ACCEPT}
                        data-slot={slot.code}
                        disabled={uploading !== null}
                        className="block w-full min-w-0 text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2"
                        onChange={(e) => {
                          void uploadPiece(slot, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      {uploading === slot.code && (
                        <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                          <Upload className="h-4 w-4" aria-hidden /> Envoi en cours…
                        </p>
                      )}
                    </div>
                  )}
                  {slot.engageable && pieces.length === 0 && (
                    <label className="mt-3 flex gap-2 text-sm">
                      <input type="checkbox" className="mt-1" checked={engagements[slot.code] === true} onChange={(e) => setEngagement(slot.code, e.target.checked)} />
                      <span>{slot.engagementText}</span>
                    </label>
                  )}
                </li>
              );
            })}
          </ul>
          <Grid>
            <TextField id="rccm" label="Numéro RCCM" value={str("rccm")} onChange={set} flagged={flag("rccm")} />
            <TextField id="id_nat" label="Numéro d’identification nationale" value={str("id_nat")} onChange={set} />
            <TextField id="numero_impot" label="Numéro d’impôt" value={str("numero_impot")} onChange={set} flagged={flag("numero_impot")} />
            <TextField id="cnss_numero" label="Numéro d’affiliation CNSS" value={str("cnss_numero")} onChange={set} />
            <TextField id="arsp_numero" label="Numéro de l’attestation ARSP" value={str("arsp_numero")} onChange={set} />
            <TextField id="quitus_numero" label="Quitus fiscal : numéro" value={str("quitus_numero")} onChange={set} />
          </Grid>
        </Section>
      )}

      {step === 6 && (
        <Section n={6} title="Profil d’inclusion">
          <p className="text-sm text-muted-foreground">
            Toutes ces questions sont facultatives. Elles permettent au projet de porter une attention particulière à certaines candidates. Le handicap et
            l’appartenance à un peuple autochtone sont des données sensibles : chiffrées, réservées à l’équipe habilitée, jamais communiquées aux acheteurs.
          </p>
          <CheckField id="riveraine" label="Je suis une femme d’une communauté riveraine d’un site minier ou industriel" checked={bool("riveraine")} onChange={set} />
          {bool("riveraine") && (
            <TextField id="riveraine_site" label="Site ou entreprise voisine" required value={str("riveraine_site")} onChange={set} flagged={flag("riveraine_site")} />
          )}
          <CheckField id="cooperative_miniere" label="Je représente une coopérative de l’exploitation minière artisanale" checked={bool("cooperative_miniere")} onChange={set} />
          <CheckField id="zone_rurale" label="Je vis ou travaille en zone rurale" checked={bool("zone_rurale")} onChange={set} />
          <CheckField id="handicap" label="Je suis une femme vivant avec un handicap" checked={bool("handicap")} onChange={set} />
          <div className="rounded-xl border border-border p-4">
            <CheckField id="consentement_autochtone" label={AUTOCHTONE_CONSENT} checked={bool("consentement_autochtone")} onChange={(k, v) => { set(k, v); if (!v) set("autochtone", null); }} />
            {bool("consentement_autochtone") && (
              <div className="mt-3">
                <CheckField id="autochtone" label="J’appartiens à un peuple autochtone" checked={bool("autochtone")} onChange={set} />
              </div>
            )}
          </div>
        </Section>
      )}

      {step === 7 && (
        <Section n={7} title="Bootcamp">
          <fieldset>
            <legend className={cn("mb-2 text-sm font-medium text-foreground", flag("edition") && "text-warning")}>
              Je souhaite participer à <span className="text-danger">*</span>
            </legend>
            <div className="flex flex-wrap gap-3">
              {(Object.keys(EDITION_LABELS) as Edition[]).map((value) => (
                <label key={value} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm", edition === value ? "border-primary bg-primary-50" : "border-border")}>
                  <input type="radio" name="edition" value={value} checked={edition === value} onChange={() => setEdition(value)} />
                  {EDITION_LABELS[value]}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="rounded-lg bg-surface-muted/60 p-3 text-sm text-foreground">
            Les frais de transport et d’hébergement des candidates venant d’autres provinces sont à leur charge.
          </p>
          <RadioGroup
            id="participation_complete"
            label="Je peux participer à tout le Bootcamp choisi (cinq jours à Kolwezi, trois jours à Kinshasa)"
            required
            options={OUI_NON}
            value={str("participation_complete")}
            onChange={set}
            flagged={flag("participation_complete")}
          />
          <TextField id="amenagement" label="Besoins particuliers (accessibilité, enfant en bas âge, autre)" value={str("amenagement")} onChange={set} />
          <TextField id="connu_par" label="Comment avez-vous connu Elle Fournit ?" value={str("connu_par")} onChange={set} />
          <details className="rounded-xl border border-border p-4">
            <summary className="cursor-pointer text-sm font-medium text-foreground">Pour mieux vous connaître (facultatif)</summary>
            <div className="mt-4 space-y-4">
              <TextAreaField id="motivation" label="Pourquoi voulez-vous participer au Bootcamp Elle Fournit ?" maxLength={1500} value={str("motivation")} onChange={set} />
              <TextAreaField id="obstacle" label="Quel est votre principal obstacle pour vendre aux grands acheteurs ?" maxLength={1500} value={str("obstacle")} onChange={set} />
              <TextAreaField id="vision" label="Où voulez-vous que votre entreprise soit dans deux ans ?" maxLength={1500} value={str("vision")} onChange={set} />
            </div>
          </details>
        </Section>
      )}

      {step === 8 && (
        <Section n={8} title="Engagements et consentement">
          <p className="text-sm text-foreground">Cochez chacune des cases (obligatoires) :</p>
          <div className="space-y-3">
            {DECLARATIONS.map((d) => (
              <label key={d.key} className="flex gap-3 text-sm">
                <input type="checkbox" className="mt-1" checked={bool(d.key)} onChange={(e) => set(d.key, e.target.checked)} />
                <span className={cn(flag(d.key) && "text-warning")}>{d.text} *</span>
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            La date et l’heure auxquelles vous cochez chaque case sont enregistrées.{" "}
            <Link href={PRIVACY_POLICY_PATH} className="text-primary underline" target="_blank">
              Politique de confidentialité
            </Link>
          </p>
          <Grid>
            <TextField id="fait_a" label="Fait à" required value={str("fait_a")} onChange={set} flagged={flag("fait_a")} />
            <TextField id="signature" label="Signature : saisissez vos nom et prénom" required value={str("signature")} onChange={set} flagged={flag("signature")} help="La date est celle de la soumission en ligne." />
          </Grid>
        </Section>
      )}

      {(step === 8 ? issues : stepIssues).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-5 w-5 text-warning" aria-hidden /> {step === 8 ? "À compléter avant de soumettre" : "À compléter dans cette étape"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1 pl-5 text-sm text-foreground" data-testid="elle-fournit-issues">
              {Array.from(new Map((step === 8 ? issues : stepIssues).map((i) => [i.message, i])).values()).map((i) => (
                <li key={i.message}>
                  {step === 8 && <span className="text-muted-foreground">Étape {i.step} : </span>}
                  {i.message}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">Liste mise à jour à chaque enregistrement.</p>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        Besoin de parler ? Cellule d’écoute du Programme, gratuite et confidentielle :{" "}
        <a href={CELLULE_ECOUTE.whatsappHref} className="text-primary underline" target="_blank" rel="noopener noreferrer">
          {CELLULE_ECOUTE.phone} sur WhatsApp
        </a>
        , 24 h sur 24.
      </p>

      </ServerStepsModal>
    </div>
  );
}

// --- États hors formulaire -------------------------------------------------------------------------------------------

function PeriodNotice({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card data-testid="elle-fournit-period">
      <CardContent className="flex gap-4 pt-5">
        {icon}
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{children}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function SubmittedNotice({ overview, closed = false }: { overview: Overview; closed?: boolean }) {
  const app = overview.application!;
  return (
    <Card data-testid="elle-fournit-submitted">
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-7 w-7 text-success" aria-hidden />
          <h2 className="font-display text-xl font-semibold text-foreground">Votre candidature est soumise</h2>
          <Badge>{app.statusLabel}</Badge>
        </div>
        <p className="text-sm text-foreground">
          Numéro de dossier : <span className="font-mono font-semibold" data-testid="elle-fournit-reference">{app.reference}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          Soumise le {formatKinshasa(app.submittedAt)} (heure de Kinshasa). Notez ce numéro de dossier : ne comptez pas sur un accusé par SMS ou par courriel.
          Bootcamp choisi : {app.edition ? EDITION_LABELS[app.edition] : ""}. Résultats {overview.window.resultsLabel}.
        </p>
        {!closed && app.editable && (
          <p className="text-sm text-muted-foreground">
            Vous pouvez modifier votre dossier jusqu’au {overview.window.closesLabel}, heure de Kinshasa : chaque modification est enregistrée.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// --- Champs ----------------------------------------------------------------------------------------------------------------

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">Étape {n} sur 8</p>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 md:grid-cols-2">{children}</div>;
}

function Field({ id, label, required, flagged, help, children }: { id: string; label: string; required?: boolean; flagged?: boolean; help?: string; children: ReactNode }) {
  return (
    <div className={cn(flagged && "[&_input]:border-warning [&_select]:border-warning [&_textarea]:border-warning")}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-danger"> *</span>}
      </Label>
      {children}
      {help && <HelpText>{help}</HelpText>}
    </div>
  );
}

type Setter = (key: string, value: unknown) => void;

function TextField({
  id,
  label,
  value,
  onChange,
  required,
  flagged,
  help,
  type = "text",
  min,
  max,
}: {
  id: string;
  label: string;
  value: string;
  onChange: Setter;
  required?: boolean;
  flagged?: boolean;
  help?: string;
  type?: string;
  min?: number;
  max?: number;
}) {
  return (
    <Field id={id} label={label} required={required} flagged={flagged} help={help}>
      <Input id={id} name={id} type={type} min={min} max={max} value={value} onChange={(e) => onChange(id, e.target.value)} />
    </Field>
  );
}

function TextAreaField({ id, label, value, onChange, required, flagged, maxLength = 3000 }: { id: string; label: string; value: string; onChange: Setter; required?: boolean; flagged?: boolean; maxLength?: number }) {
  return (
    <Field id={id} label={label} required={required} flagged={flagged}>
      <Textarea id={id} name={id} rows={3} maxLength={maxLength} value={value} onChange={(e) => onChange(id, e.target.value)} />
    </Field>
  );
}

function SelectField({ id, label, options, value, onChange, required, flagged, help }: { id: string; label: string; options: { value: string; label: string }[]; value: string; onChange: Setter; required?: boolean; flagged?: boolean; help?: string }) {
  return (
    <Field id={id} label={label} required={required} flagged={flagged} help={help}>
      <Select id={id} name={id} value={value} onChange={(e) => onChange(id, e.target.value)}>
        <option value="">Choisir…</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function CheckField({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: Setter }) {
  return (
    <label className="flex gap-3 text-sm" htmlFor={id}>
      <input id={id} type="checkbox" className="mt-1" checked={checked} onChange={(e) => onChange(id, e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function RadioGroup({ id, label, options, value, onChange, required, flagged }: { id: string; label: string; options: { value: string; label: string }[]; value: string; onChange: Setter; required?: boolean; flagged?: boolean }) {
  return (
    <fieldset>
      <legend className={cn("mb-2 text-sm font-medium text-foreground", flagged && "text-warning")}>
        {label}
        {required && <span className="text-danger"> *</span>}
      </legend>
      <div className="flex flex-wrap gap-4">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-sm">
            <input type="radio" name={id} value={o.value} checked={value === o.value} onChange={() => onChange(id, o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CheckboxGroup({ id, label, options, values, onChange, columns }: { id: string; label: string; options: { value: string; label: string }[]; values: string[]; onChange: (v: string[]) => void; columns?: boolean }) {
  return (
    <fieldset id={id}>
      <legend className="mb-2 text-sm font-medium text-foreground">{label}</legend>
      <div className={cn(columns ? "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" : "flex flex-wrap gap-4")}>
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name={id}
              value={o.value}
              checked={values.includes(o.value)}
              onChange={(e) => onChange(e.target.checked ? [...values, o.value] : values.filter((v) => v !== o.value))}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NormesGrid({ value, onChange, answers, set }: { value: Record<string, string | null>; onChange: (v: Record<string, string | null>) => void; answers: Answers; set: Setter }) {
  return (
    <div className="overflow-x-auto">
      <p className="mb-2 text-sm font-medium text-foreground">Normes et certifications</p>
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-2 pr-3 font-medium">Norme ou certification</th>
            {NORME_STATUTS.map((s) => (
              <th key={s.value} className="w-24 py-2 text-center font-medium">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {NORMES.map((n) => (
            <tr key={n.key} className="border-b border-border/60 align-top">
              <td className="py-2 pr-3">
                <span className="font-medium text-foreground">{n.name}</span>
                {n.description && <span className="block text-muted-foreground">{n.description}</span>}
                {n.precision && value[n.key] && (
                  <Input aria-label={`${n.name} : précision`} className="mt-2" value={answers[n.precision] ? String(answers[n.precision]) : ""} onChange={(e) => set(n.precision!, e.target.value)} />
                )}
              </td>
              {NORME_STATUTS.map((s) => (
                <td key={s.value} className="py-2 text-center">
                  <input
                    type="checkbox"
                    aria-label={`${n.name} : ${s.label}`}
                    checked={value[n.key] === s.value}
                    onChange={(e) => onChange({ ...value, [n.key]: e.target.checked ? s.value : null })}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function References({ value, onChange }: { value: Reference[]; onChange: (v: Reference[]) => void }) {
  const rows: Reference[] = [0, 1, 2].map((i) => value[i] ?? {});
  const update = (i: number, key: keyof Reference, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-foreground">Vos références clients</p>
      {rows.map((r, i) => (
        <div key={i} className="grid gap-3 rounded-xl border border-border p-3 md:grid-cols-4">
          <Field id={`ref-client-${i}`} label={`${i + 1}. Client`}>
            <Input id={`ref-client-${i}`} value={r.client ?? ""} onChange={(e) => update(i, "client", e.target.value)} />
          </Field>
          <Field id={`ref-produit-${i}`} label="Produit ou service fourni">
            <Input id={`ref-produit-${i}`} value={r.produit ?? ""} onChange={(e) => update(i, "produit", e.target.value)} />
          </Field>
          <Field id={`ref-annee-${i}`} label="Année">
            <Input id={`ref-annee-${i}`} type="number" min={1960} max={2100} value={r.annee ?? ""} onChange={(e) => update(i, "annee", e.target.value)} />
          </Field>
          <Field id={`ref-contact-${i}`} label="Contact du client (facultatif)">
            <Input id={`ref-contact-${i}`} value={r.contact ?? ""} onChange={(e) => update(i, "contact", e.target.value)} />
          </Field>
        </div>
      ))}
    </div>
  );
}
