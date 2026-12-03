"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ClipboardList, FilePenLine, Paperclip, RotateCcw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { FieldError, HelpText, Input, Label } from "@/components/ui/form-fields";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import {
  CANDIDATE_STATUS_LABELS,
  contextOf,
  DOCUMENT_ACCEPT,
  FICHE_STATUS_META,
  fieldDomId,
  formatDate,
  formatDateTime,
  holds,
  isSlotRequired,
  useMyFiche,
  type Answers,
  type FicheDefinition,
  type FicheSlug,
  type FicheState,
  type FicheSectionDef,
  type MyFiche,
} from "@/lib/registration";
import { FicheField, FicheNote, REQUIRED_MARK, SectionHeading } from "@/components/registration/fiche-fields";
import { DocumentLine, FicheAnswers } from "@/components/registration/fiche-summary";
import { LoadError } from "@/components/admin-programme/kit";

const AUTOSAVE_DELAY_MS = 1200;
/** Nombre maximal de rubriques manquantes listées dans le récapitulatif d'erreurs. */
const MISSING_LIST_MAX = 30;
type SaveState = "idle" | "saving" | "saved" | "error";
type Header = Pick<FicheState, "source" | "sourcePrecision" | "applicationType" | "previousReference" | "signatoryName" | "signatoryFunction">;

/** Ligne de choix (bouton radio ou case) : au moins 44 px de haut, bordure et fond teintés quand elle est cochée. */
const CHOICE_ROW =
  "flex min-h-11 min-w-0 items-start gap-2 rounded-lg border border-border px-3 py-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5";

function headerOf(fiche: FicheState): Header {
  return {
    source: fiche.source,
    sourcePrecision: fiche.sourcePrecision,
    applicationType: fiche.applicationType,
    previousReference: fiche.previousReference,
    signatoryName: fiche.signatoryName,
    signatoryFunction: fiche.signatoryFunction,
  };
}

/** Défilement doux, sauf si la personne a demandé moins de mouvement. */
function scrollToTop() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
}

/** « Ma fiche d'enregistrement » : fiche du profil, brouillon enregistre automatiquement, soumission, decision. */
export function RegistrationFichePage({ slug }: { slug: FicheSlug }) {
  const { data, isLoading, isError, error, refetch } = useMyFiche(slug);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-3 py-16 text-sm text-muted-foreground" role="status">
        <Spinner />
        Chargement de la fiche…
      </div>
    );
  }
  if (isError && error instanceof ApiClientError && error.status === 403) {
    return (
      <EmptyState
        title="Aucune fiche d'enregistrement pour votre profil"
        description="La fiche d'enregistrement de cet espace concerne un autre profil. Votre compte n'a rien à compléter ici."
      />
    );
  }
  if (isError && !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data) {
    return <EmptyState title="Fiche indisponible" description="Votre fiche d'enregistrement n'a pas pu être chargée. Réessayez plus tard." />;
  }
  const { definition, fiche } = data;
  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-6" data-testid="fiche-enregistrement">
      <FicheTitle definition={definition} fiche={fiche} />
      <FicheNote title="Confidentialité et utilisation des données" text={definition.confidentiality} />
      <DecisionPanel slug={slug} fiche={fiche} />
      {fiche.editable ? <FicheEditor key={fiche.id ?? "new"} data={data} slug={slug} /> : <FicheAnswers definition={definition} fiche={fiche} ctx={contextOf(fiche)} />}
    </div>
  );
}

function FicheTitle({ definition, fiche }: { definition: FicheDefinition; fiche: FicheState }) {
  const meta = FICHE_STATUS_META[fiche.status];
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="font-mono text-xs font-semibold text-kicker" data-testid="fiche-form-code">
          {definition.formCode}
        </p>
        <h1 className="mt-1 break-words font-display text-2xl font-bold text-foreground">Ma fiche d&apos;enregistrement</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {definition.title} : {definition.subtitle}
        </p>
      </div>
      <Badge tone={meta.tone} className="self-start" data-testid="fiche-status">
        {meta.label}
      </Badge>
    </div>
  );
}

function DecisionPanel({ slug, fiche }: { slug: FicheSlug; fiche: FicheState }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (fiche.status === "NOT_STARTED" || fiche.status === "DRAFT") {
    if (fiche.applicationType === "RESUBMISSION" && fiche.previousReference) {
      return (
        <Card>
          <CardContent className="p-4 text-sm text-foreground">
            Resoumission après ajournement du dossier n° <span className="font-mono">{fiche.previousReference}</span> : vos réponses et pièces
            ont été reprises ; vérifiez-les, cochez à nouveau les déclarations et soumettez la fiche.
          </CardContent>
        </Card>
      );
    }
    return null;
  }
  const decision = fiche.decision;

  async function resubmit() {
    setBusy(true);
    try {
      const res = await apiClient.post<MyFiche>(`/fiches-enregistrement/${slug}/resoumettre`);
      if (res.data) queryClient.setQueryData(["fiche-enregistrement", slug], res.data);
      void queryClient.invalidateQueries({ queryKey: ["fiches-enregistrement"] });
    } catch (error) {
      push({ title: "Reprise impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-testid="fiche-decision">
      <CardContent className="space-y-3 p-5">
        <div className="flex items-start gap-2">
          {fiche.status === "AJOURNEE" || fiche.status === "REJETEE" ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          )}
          <div className="min-w-0 text-sm text-foreground">
            <p className="font-medium">
              Dossier n° <span className="font-mono">{fiche.reference}</span>, soumis le {formatDateTime(fiche.submittedAt)}.
            </p>
            {decision ? (
              <p className="mt-1">
                Recevabilité : <strong>{decision.label}</strong> (décision du {formatDate(decision.decidedAt)}).
              </p>
            ) : (
              <p className="mt-1 text-muted-foreground">Votre fiche est en cours d&apos;examen par l&apos;équipe du Programme GCL.</p>
            )}
            {decision?.message && <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-surface-muted p-3">{decision.message}</p>}
          </div>
        </div>
        {fiche.parcours.length > 0 && (
          <dl className="grid gap-2 sm:grid-cols-2">
            {fiche.parcours.map((item) => (
              <div key={item.field} className="min-w-0">
                <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
                <dd className="text-sm text-foreground">{item.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {fiche.canResubmit && (
          // Libellé long : sur téléphone le bouton prend toute la largeur et le texte passe à la ligne au lieu d'être coupé.
          <Button
            onClick={() => void resubmit()}
            loading={busy}
            className="h-auto min-h-10 w-full whitespace-normal py-2 sm:w-auto"
            data-testid="fiche-resubmit"
          >
            {!busy && <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />}
            Reprendre ma fiche et la soumettre à nouveau
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function errorFor(fieldName: string, missing: FicheState["missing"], label: string): string | undefined {
  const item = missing.find((m) => m.field === fieldName);
  if (!item) return undefined;
  return item.label === label ? "Cette rubrique est obligatoire." : item.label;
}

function FicheEditor({ data, slug }: { data: MyFiche; slug: FicheSlug }) {
  const { definition } = data;
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [server, setServer] = useState<FicheState>(data.fiche);
  /** Dernier état serveur, lisible juste après un enregistrement (avant le prochain rendu) : sert à valider une étape. */
  const serverRef = useRef<FicheState>(data.fiche);
  /** La fiche s'ouvre d'elle-même en modale ; fermée, la page garde un bouton pour la rouvrir. */
  const [open, setOpen] = useState(true);
  /** Étapes dont les erreurs sont affichées (après un « Suivant » refusé ou un envoi refusé). */
  const [errorSteps, setErrorSteps] = useState<Set<string>>(() => new Set());
  const [values, setValues] = useState<Answers>(() => ({ ...data.fiche.linkedAnswers, ...data.fiche.answers }));
  const [header, setHeader] = useState<Header>(() => headerOf(data.fiche));
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** Code de la pièce en cours d'envoi (un seul envoi à la fois) : sur réseau lent, la personne voit que ça travaille. */
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const dirtyAnswers = useRef<Set<string>>(new Set());
  const dirtyHeader = useRef<Set<keyof Header>>(new Set());
  const valuesRef = useRef(values);
  const headerRef = useRef(header);
  const timer = useRef<number | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    valuesRef.current = values;
    headerRef.current = header;
  }, [values, header]);

  const readonly = useMemo(() => new Set(server.readonlyFields), [server.readonlyFields]);
  const origins = useMemo(() => Object.fromEntries(server.linkedOrigins.map((o) => [o.field, o.label])), [server.linkedOrigins]);
  const ctx = useMemo(() => ({ ...values, candidate_status: server.candidateStatus }), [values, server.candidateStatus]);

  const applyServer = useCallback((next: FicheState) => {
    serverRef.current = next;
    setServer(next);
  }, []);

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    if (dirtyAnswers.current.size === 0 && dirtyHeader.current.size === 0) return true;
    const answerKeys = [...dirtyAnswers.current];
    const headerKeys = [...dirtyHeader.current];
    dirtyAnswers.current.clear();
    dirtyHeader.current.clear();
    const payload: Record<string, unknown> = {};
    if (answerKeys.length) {
      payload.answers = Object.fromEntries(
        answerKeys.map((k) => {
          const v = valuesRef.current[k];
          return [k, v === "" || (Array.isArray(v) && v.length === 0) ? null : v];
        }),
      );
    }
    headerKeys.forEach((k) => {
      payload[k] = headerRef.current[k] ?? "";
    });
    setSaveState("saving");
    try {
      const res = await apiClient.patch<MyFiche>(`/fiches-enregistrement/${slug}`, payload);
      if (res.data) applyServer(res.data.fiche);
      setSaveState("saved");
      setSavedAt(new Date().toISOString());
      return true;
    } catch (error) {
      answerKeys.forEach((k) => dirtyAnswers.current.add(k));
      headerKeys.forEach((k) => dirtyHeader.current.add(k));
      setSaveState("error");
      push({ title: "Enregistrement automatique impossible", description: errorMessage(error), variant: "error" });
      return false;
    }
  }, [slug, push, applyServer]);

  useEffect(
    () => () => {
      void flush();
    },
    [flush],
  );

  function schedule() {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
  }

  function setAnswer(name: string, value: unknown) {
    setValues((v) => ({ ...v, [name]: value }));
    dirtyAnswers.current.add(name);
    schedule();
  }

  function setHeaderValue<K extends keyof Header>(key: K, value: Header[K]) {
    setHeader((h) => ({ ...h, [key]: value }));
    dirtyHeader.current.add(key);
    schedule();
  }

  async function submit() {
    setSubmitting(true);
    try {
      if (!(await flush())) return;
      const res = await apiClient.post<MyFiche>(`/fiches-enregistrement/${slug}/soumettre`);
      if (res.data) queryClient.setQueryData(["fiche-enregistrement", slug], res.data);
      void queryClient.invalidateQueries({ queryKey: ["fiches-enregistrement"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      push({ title: "Fiche soumise", description: "Votre fiche d'enregistrement a été transmise au Programme GCL.", variant: "success" });
      scrollToTop();
    } catch (error) {
      setErrorSteps(new Set(["*"]));
      push({ title: "Soumission impossible", description: errorMessage(error), variant: "error" });
      const refreshed = await apiClient.get<MyFiche>(`/fiches-enregistrement/${slug}`).catch(() => null);
      if (refreshed?.data) applyServer(refreshed.data.fiche);
      window.setTimeout(() => summaryRef.current?.focus(), 50);
    } finally {
      setSubmitting(false);
    }
  }

  async function uploadTo(slot: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingSlot(slot);
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append("file", file);
        form.append("confidentiality", "CONFIDENTIAL");
        const uploaded = await apiClient.upload<{ id: string }>("/documents", form);
        if (uploaded.data) {
          const res = await apiClient.post<MyFiche>(`/fiches-enregistrement/${slug}/pieces`, { documentId: uploaded.data.id, slot });
          if (res.data) applyServer(res.data.fiche);
        }
      }
      push({ title: "Pièce ajoutée", variant: "success" });
    } catch (error) {
      push({ title: "Dépôt impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setUploadingSlot(null);
    }
  }

  async function removeDocument(linkId: string) {
    try {
      const res = await apiClient.delete<MyFiche>(`/fiches-enregistrement/${slug}/pieces/${linkId}`);
      if (res.data) applyServer(res.data.fiche);
    } catch (error) {
      push({ title: "Retrait impossible", description: errorMessage(error), variant: "error" });
    }
  }

  const missing = server.missing;
  const stepHasErrors = (stepId: string) => errorSteps.has("*") || errorSteps.has(stepId);
  const fieldMissing = (stepId: string, field: string) => stepHasErrors(stepId) && missing.some((m) => m.field === field);
  const saveLabel =
    saveState === "saving"
      ? "Enregistrement…"
      : saveState === "error"
        ? "Modifications non enregistrées"
        : savedAt
          ? `Brouillon enregistré à ${new Date(savedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
          : "Brouillon enregistré automatiquement à chaque modification";
  const sigNameId = fieldDomId("signatory_name");
  const sigFunctionId = fieldDomId("signatory_function");

  /** Validation d'une étape : enregistre le brouillon, puis refuse si une rubrique de l'étape manque encore (selon le serveur). */
  function validator(stepId: string, names: Set<string>) {
    return async (): Promise<boolean> => {
      if (!(await flush())) return false;
      if (!serverRef.current.missing.some((m) => names.has(m.field))) return true;
      setErrorSteps((current) => new Set(current).add(stepId));
      return false;
    };
  }

  /** Rubriques manquantes listées dans une étape (`names` nul : l'étape finale liste tout ce qui manque, pour un envoi refusé). */
  function missingSummary(stepId: string, names: Set<string> | null) {
    const items = missing.filter((m) => names === null || names.has(m.field));
    if (!stepHasErrors(stepId) || items.length === 0) return null;
    return (
      <div ref={summaryRef} tabIndex={-1} role="alert" className="rounded-lg border border-danger/40 bg-surface p-4 text-sm" data-testid="fiche-missing">
        <p className="font-medium text-danger">
          {names === null ? "Votre fiche ne peut pas encore être soumise. Rubriques à compléter :" : "Complétez ces rubriques pour passer à l'étape suivante :"}
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {items.slice(0, MISSING_LIST_MAX).map((m) => (
            <li key={`${m.field}-${m.label}`}>
              {m.section ? `${m.section} : ` : ""}
              {m.label}
            </li>
          ))}
          {items.length > MISSING_LIST_MAX && <li className="text-muted-foreground">et {items.length - MISSING_LIST_MAX} autres rubriques.</li>}
        </ul>
      </div>
    );
  }

  // Une étape par section de premier niveau ; les sous-sections suivent leur section parente.
  const groups: FicheSectionDef[][] = [];
  for (const section of definition.sections.filter((s) => holds(s.showIf, ctx))) {
    if (section.level > 1 && groups.length > 0) groups[groups.length - 1]!.push(section);
    else groups.push([section]);
  }

  const headerNames = new Set(["source", "source_precision", "application_type", "previous_reference"]);
  const documentNames = new Set(definition.documents.map((slot) => `document:${slot.code}`));
  const finalNames = new Set([
    ...definition.declarations.map((d) => d.name),
    ...definition.declarationFields.map((f) => f.name),
    "signatory_name",
    "signatory_function",
  ]);

  const steps: ModalStep[] = [
    {
      id: "candidature",
      label: "Candidature",
      validate: validator("candidature", headerNames),
      content: (
        <div className="space-y-5">
          {missingSummary("candidature", headerNames)}
          <HeaderBlock definition={definition} fiche={server} header={header} onChange={setHeaderValue} onBlur={() => void flush()} />
        </div>
      ),
    },
    ...groups.map((group): ModalStep => {
      const id = `section-${group[0]!.id}`;
      const names = new Set(group.flatMap((section) => section.fields.map((field) => field.name)));
      return {
        id,
        label: group[0]!.title,
        validate: validator(id, names),
        content: (
          <div className="space-y-6">
            {missingSummary(id, names)}
            {group.map((section) => (
              <div key={section.id} className={cn("space-y-4", section.level > 1 && "border-t border-border pt-5")}>
                <div className="space-y-2">
                  <SectionHeading section={section} />
                  {section.intro && <p className="whitespace-pre-line text-sm text-muted-foreground">{section.intro}</p>}
                </div>
                {section.notice && <FicheNote text={section.notice} />}
                {section.id === "1" && server.candidateStatus && (
                  <p className="text-sm text-muted-foreground">
                    Statut déclaré : <strong>{CANDIDATE_STATUS_LABELS[server.candidateStatus]}</strong>
                    {server.kyuReference ? `, identité vérifiée par le KYU (dossier ${server.kyuReference}).` : "."}
                  </p>
                )}
                {section.fields.map((field) => (
                  <FicheField
                    key={field.name}
                    field={field}
                    ctx={ctx}
                    onChange={setAnswer}
                    onBlur={() => void flush()}
                    readonly={readonly.has(field.name)}
                    origin={readonly.has(field.name) ? origins[field.name] : undefined}
                    error={stepHasErrors(id) ? errorFor(field.name, missing, field.label) : undefined}
                  />
                ))}
                {section.notes.map((note) => (
                  <FicheNote key={note.title} title={note.title} text={note.text} />
                ))}
              </div>
            ))}
          </div>
        ),
      };
    }),
    {
      id: "pieces",
      label: "Pièces",
      validate: validator("pieces", documentNames),
      content: (
        <div className="space-y-4">
          {missingSummary("pieces", documentNames)}
          <div className="space-y-1">
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
              <Paperclip className="h-4 w-4 text-primary" aria-hidden="true" />
              {definition.documentsTitle}
            </h3>
            <p className="text-sm text-muted-foreground">PDF, JPEG, PNG ou Word (.docx). Chaque pièce est chiffrée et analysée par l&apos;antivirus.</p>
          </div>
          <div className="divide-y divide-border">
            {definition.documents.map((slot) => {
              const links = server.documents.filter((d) => d.slot === slot.code);
              const reused = server.reusedDocuments.find((r) => r.slot === slot.code);
              const required = isSlotRequired(slot, ctx);
              const error = fieldMissing("pieces", `document:${slot.code}`);
              const inputId = `fiche-doc-input-${slot.code}`;
              const uploadingHere = uploadingSlot === slot.code;
              return (
                <div key={slot.code} id={`fiche-doc-${slot.code}`} className="min-w-0 scroll-mt-24 py-3">
                  <p className="text-sm font-medium text-foreground">
                    {slot.label}
                    {required && !reused && REQUIRED_MARK}
                  </p>
                  {reused ? (
                    <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                      {reused.label}
                    </p>
                  ) : (
                    <>
                      {links.length > 0 && (
                        <ul className="mt-1">
                          {links.map((link) => (
                            <DocumentLine key={link.id} link={link} onRemove={() => void removeDocument(link.id)} />
                          ))}
                        </ul>
                      )}
                      <div className="mt-2" aria-live="polite">
                        {/* Le champ fichier est masqué : `peer` permet d'afficher le focus clavier sur le libellé qui sert de bouton. */}
                        <input
                          id={inputId}
                          type="file"
                          accept={DOCUMENT_ACCEPT}
                          className="peer sr-only"
                          disabled={uploadingSlot !== null}
                          data-testid={`fiche-file-${slot.code}`}
                          onChange={(e) => {
                            void uploadTo(slot.code, e.target.files);
                            e.target.value = "";
                          }}
                        />
                        <label
                          htmlFor={inputId}
                          className={cn(
                            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted [@media(pointer:coarse)]:min-h-11",
                            "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[hsl(var(--ring))]",
                            uploadingSlot !== null && "cursor-wait opacity-60",
                          )}
                        >
                          {uploadingHere ? <Spinner className="h-3.5 w-3.5" /> : <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />}
                          {uploadingHere ? "Envoi en cours…" : links.length ? "Ajouter une autre pièce" : "Joindre la pièce"}
                          <span className="sr-only"> : {slot.label}</span>
                        </label>
                      </div>
                      {error && <FieldError message="Pièce obligatoire." />}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ),
    },
    {
      id: "declarations",
      label: "Déclarations",
      validate: validator("declarations", finalNames),
      content: (
        <div className="space-y-4">
          {missingSummary("declarations", null)}
          <div className="space-y-1">
            <h3 className="font-display text-lg font-semibold text-foreground">{definition.declarationsTitle}</h3>
            <p className="text-sm text-muted-foreground">Chaque déclaration se coche une à une ; aucune n&apos;est pré-cochée.</p>
          </div>
          <div className="space-y-3">
            {definition.declarations.map((d) => {
              const id = fieldDomId(d.name);
              const error = fieldMissing("declarations", d.name);
              return (
                <div key={d.name} id={`${id}-wrapper`} className="scroll-mt-24">
                  <label htmlFor={id} className={cn(CHOICE_ROW, error && "border-danger/60")}>
                    <input
                      id={id}
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                      checked={values[d.name] === true}
                      aria-required="true"
                      aria-invalid={error || undefined}
                      aria-describedby={error ? `${id}-erreur` : undefined}
                      onChange={(e) => setAnswer(d.name, e.target.checked)}
                    />
                    <span className="min-w-0 break-words text-foreground">
                      {d.label}
                      {REQUIRED_MARK}
                    </span>
                  </label>
                  {error && <FieldError id={`${id}-erreur`} message="Cette déclaration est obligatoire." />}
                </div>
              );
            })}
            {definition.declarationFields.map((field) => (
              <FicheField key={field.name} field={field} ctx={ctx} onChange={setAnswer} />
            ))}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0 scroll-mt-24" id={`${sigNameId}-wrapper`}>
                <Label htmlFor={sigNameId}>
                  {definition.signatureLabel}
                  {REQUIRED_MARK}
                </Label>
                <Input
                  id={sigNameId}
                  value={header.signatoryName}
                  maxLength={200}
                  autoComplete="name"
                  aria-required="true"
                  aria-invalid={fieldMissing("declarations", "signatory_name") || undefined}
                  aria-describedby={`${sigNameId}-aide${fieldMissing("declarations", "signatory_name") ? ` ${sigNameId}-erreur` : ""}`}
                  onChange={(e) => setHeaderValue("signatoryName", e.target.value)}
                  onBlur={() => void flush()}
                />
                <HelpText id={`${sigNameId}-aide`}>Votre nom saisi vaut signature électronique ; la date est celle de la soumission.</HelpText>
                {fieldMissing("declarations", "signatory_name") && <FieldError id={`${sigNameId}-erreur`} message="Signature obligatoire." />}
              </div>
              {definition.signatureFunctionLabel && (
                <div className="min-w-0 scroll-mt-24" id={`${sigFunctionId}-wrapper`}>
                  <Label htmlFor={sigFunctionId}>
                    {definition.signatureFunctionLabel}
                    {REQUIRED_MARK}
                  </Label>
                  <Input
                    id={sigFunctionId}
                    value={header.signatoryFunction}
                    maxLength={200}
                    aria-required="true"
                    aria-invalid={fieldMissing("declarations", "signatory_function") || undefined}
                    aria-describedby={fieldMissing("declarations", "signatory_function") ? `${sigFunctionId}-erreur` : undefined}
                    onChange={(e) => setHeaderValue("signatoryFunction", e.target.value)}
                    onBlur={() => void flush()}
                  />
                  {fieldMissing("declarations", "signatory_function") && <FieldError id={`${sigFunctionId}-erreur`} message="Fonction obligatoire." />}
                </div>
              )}
            </div>
          </div>
          <p className="text-sm text-muted-foreground">Une fois soumise, la fiche n&apos;est plus modifiable ; un N° de dossier vous est attribué.</p>
        </div>
      ),
    },
  ];

  function closeModal() {
    setOpen(false);
    void flush();
  }

  return (
    <div className="space-y-6" data-testid="fiche-editor">
      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
            <span className="font-medium text-foreground">Progression : {server.progress} %</span>
            <span className="text-muted-foreground" aria-live="polite" data-testid="fiche-autosave">
              {saveLabel}
            </span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-surface-muted"
            role="progressbar"
            aria-label="Progression de la fiche"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={server.progress}
          >
            <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${server.progress}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">
            {missing.length === 0
              ? "Toutes les rubriques obligatoires sont renseignées : vous pouvez soumettre votre fiche."
              : `${missing.length} rubrique${missing.length > 1 ? "s" : ""} obligatoire${missing.length > 1 ? "s" : ""} à compléter. Les rubriques marquées d'un astérisque sont obligatoires.`}
          </p>
          <Button onClick={() => setOpen(true)} data-testid="fiche-open">
            <FilePenLine className="h-4 w-4" aria-hidden="true" />
            {server.progress > 0 ? "Reprendre ma fiche" : "Compléter ma fiche"}
          </Button>
        </CardContent>
      </Card>

      <MultiStepModal
        open={open}
        onClose={closeModal}
        size="lg"
        icon={<ClipboardList />}
        title="Ma fiche d'enregistrement"
        description={`${definition.formCode} : votre brouillon est enregistré automatiquement à chaque modification.`}
        steps={steps}
        submitLabel="Soumettre ma fiche"
        submitting={submitting || uploadingSlot !== null}
        onSubmit={submit}
      />
    </div>
  );
}

/** En-tete de la fiche : N° de dossier (reserve GCL), source et type de candidature (première étape de la modale). */
function HeaderBlock({
  definition,
  fiche,
  header,
  onChange,
  onBlur,
}: {
  definition: FicheDefinition;
  fiche: FicheState;
  header: Header;
  onChange: <K extends keyof Header>(key: K, value: Header[K]) => void;
  onBlur: () => void;
}) {
  const sourceOption = definition.sourceOptions.find((o) => o.value === header.source);
  return (
    <div className="space-y-5">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
        <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" />
        Votre candidature
      </h3>
      <div className="space-y-5">
        <div>
          <p className="text-xs font-medium text-muted-foreground">N° de dossier (réservé GCL)</p>
          <p className="text-sm text-foreground">{fiche.reference ?? "Attribué à la soumission de la fiche"}</p>
        </div>
        {definition.sourceOptions.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-medium text-foreground">Source de la candidature</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {definition.sourceOptions.map((option) => (
                <label key={option.value} htmlFor={`fiche-source-${option.value}`} className={CHOICE_ROW}>
                  <input
                    id={`fiche-source-${option.value}`}
                    type="radio"
                    name="fiche-source"
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                    checked={header.source === option.value}
                    onChange={() => onChange("source", option.value)}
                  />
                  <span className="min-w-0 break-words">{option.label}</span>
                </label>
              ))}
            </div>
            {sourceOption?.precision && (
              <div className="mt-2">
                <Label htmlFor="fiche-source-precision">Préciser</Label>
                <Input
                  id="fiche-source-precision"
                  value={header.sourcePrecision ?? ""}
                  maxLength={200}
                  onChange={(e) => onChange("sourcePrecision", e.target.value)}
                  onBlur={onBlur}
                />
              </div>
            )}
          </fieldset>
        )}
        {definition.hasApplicationType && (
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-medium text-foreground">Type de candidature</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["FIRST", "Première soumission"],
                  ["RESUBMISSION", "Resoumission après ajournement"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} htmlFor={`fiche-type-${value}`} className={CHOICE_ROW}>
                  <input
                    id={`fiche-type-${value}`}
                    type="radio"
                    name="fiche-type"
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                    checked={header.applicationType === value}
                    disabled={Boolean(fiche.previousReference) && fiche.applicationType === "RESUBMISSION"}
                    onChange={() => onChange("applicationType", value)}
                  />
                  <span className="min-w-0">{label}</span>
                </label>
              ))}
            </div>
            {header.applicationType === "RESUBMISSION" && (
              <div className="mt-2 scroll-mt-24" id="fiche-previous-reference">
                <Label htmlFor="fiche-previous-reference-input">
                  Dossier précédent n°
                  {REQUIRED_MARK}
                </Label>
                <Input
                  id="fiche-previous-reference-input"
                  value={header.previousReference ?? ""}
                  maxLength={40}
                  aria-required="true"
                  onChange={(e) => onChange("previousReference", e.target.value)}
                  onBlur={onBlur}
                />
              </div>
            )}
          </fieldset>
        )}
      </div>
    </div>
  );
}