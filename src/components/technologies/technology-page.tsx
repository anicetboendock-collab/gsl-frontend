"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Download, FileText, MessageSquare, Paperclip, Pencil, Trash2 } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  DOCUMENT_KIND_LABELS,
  DOCUMENT_KINDS,
  formatDate,
  formatDateTime,
  LICENCE_TYPE_LABELS,
  LICENCE_TYPES,
  PATENT_STATUS_LABELS,
  PATENT_STATUSES,
  REVIEW_DECISION_LABELS,
  SECTOR_LABELS,
  SECTORS,
  TRL_LEVELS,
  useNdaStatus,
  useTechnology,
  type Technology,
  type TechnologyDocument,
} from "@/lib/technologies";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { HOLDER_BASE, NdaRequired, ReadOnlyField, TechnologyStatusBadge } from "@/components/technologies/shared";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

const AUTOSAVE_DELAY_MS = 1200;

interface DraftForm {
  title: string;
  description: string;
  trl: string;
  maturityEvidence: string;
  applications: string;
  sectors: string[];
  industrialReferences: string;
  patentStatus: string;
  patentTitle: string;
  patentNumber: string;
  patentCountries: string;
  licenceConditions: string;
  transferSupport: string;
}

function toDraft(t: Technology): DraftForm {
  return {
    title: t.title === "Technologie sans titre" ? "" : t.title,
    description: t.description,
    trl: t.trl ? String(t.trl) : "",
    maturityEvidence: t.maturityEvidence,
    applications: t.applications,
    sectors: t.sectors,
    industrialReferences: t.industrialReferences,
    patentStatus: t.patentStatus ?? "",
    patentTitle: t.patentTitle ?? "",
    patentNumber: t.patentNumber ?? "",
    patentCountries: t.patentCountries.join(", "),
    licenceConditions: t.licenceConditions,
    transferSupport: t.transferSupport,
  };
}

/** Valeur envoyee a l'API pour un champ du brouillon. */
function payloadValue(key: keyof DraftForm, form: DraftForm): unknown {
  switch (key) {
    case "trl":
      return form.trl ? Number(form.trl) : null;
    case "patentStatus":
      return form.patentStatus || null;
    case "patentCountries":
      return form.patentCountries
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
    default:
      return form[key];
  }
}

export function TechnologyPage() {
  const { id } = useParams<{ id: string }>();
  const nda = useNdaStatus();
  const { data: technology, isLoading, isError, error, refetch } = useTechnology(id);

  const back = (
    <Link
      href={`${HOLDER_BASE}/technologie`}
      className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      Retour à mes fiches
    </Link>
  );

  if (isLoading || nda.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  // Une panne (fiche ou accord de confidentialité) n'est ni une fiche absente ni un accord non signé.
  const failure = isError && !technology && !isRefusal(error) ? error : nda.isError && !nda.data ? nda.error : null;
  if (failure) {
    return (
      <div className="space-y-6">
        {back}
        <LoadError
          error={failure}
          onRetry={() => {
            void refetch();
            void nda.refetch();
          }}
        />
      </div>
    );
  }
  if (!technology) {
    return (
      <div className="space-y-6">
        {back}
        <EmptyState title="Fiche introuvable" description="Elle n'existe pas ou ne vous appartient pas." />
      </div>
    );
  }

  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-6">
      {back}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold text-kicker">
            {technology.formCode}
            {technology.reference ? ` · ${technology.reference}` : ""}
          </p>
          <h1 className="mt-1 break-words font-display text-2xl font-bold text-foreground">
            {technology.status === "DRAFT" && technology.title === "Technologie sans titre" ? "Présenter ma technologie" : technology.title}
          </h1>
        </div>
        <TechnologyStatusBadge status={technology.status} />
      </div>

      {technology.matchReport && (
        <Card data-testid="match-report-available">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm text-foreground">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              <span>
                Votre technologie correspond à {technology.matchReport.matches.length} verrou
                {technology.matchReport.matches.length > 1 ? "s" : ""} déposé{technology.matchReport.matches.length > 1 ? "s" : ""}.
              </span>
            </p>
            <Link href={`${HOLDER_BASE}/technologie/${technology.id}/rapport`}>
              <Button variant="outline">
                Rapport d&apos;appariement <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      <ReviewThread technology={technology} />

      {!nda.data?.accepted ? (
        <NdaRequired />
      ) : technology.status === "DRAFT" ? (
        <DraftEditor technology={technology} />
      ) : (
        <>
          <TechnologySummary technology={technology} />
          {technology.status !== "REJECTED" && <LicenceProposalForm technology={technology} />}
        </>
      )}
    </div>
  );
}

function ReviewThread({ technology }: { technology: Technology }) {
  if (technology.reviews.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquare className="h-4 w-4 text-primary" />
          Échanges avec le Guichet international
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="space-y-3">
          {technology.reviews.map((review) => (
            <li key={review.id} className="rounded-xl border border-border p-3">
              <p className="text-xs font-medium text-muted-foreground">
                {REVIEW_DECISION_LABELS[review.decision] ?? review.decision} · {formatDateTime(review.createdAt)}
              </p>
              {review.comment && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{review.comment}</p>}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

type SaveState = "idle" | "saving" | "saved" | "error";

function DraftEditor({ technology }: { technology: Technology }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<DraftForm>(() => toDraft(technology));
  const [missing, setMissing] = useState<string[]>(technology.missingForSubmission);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [open, setOpen] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const missingRef = useRef(technology.missingForSubmission);
  const dirty = useRef<Set<keyof DraftForm>>(new Set());
  const formRef = useRef(form);
  const timer = useRef<number | null>(null);
  useEffect(() => {
    formRef.current = form;
  }, [form]);

  const save = useCallback(async (): Promise<boolean> => {
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    if (dirty.current.size === 0) return true;
    const keys = [...dirty.current];
    dirty.current.clear();
    const payload = Object.fromEntries(keys.map((k) => [k, payloadValue(k, formRef.current)]));
    setSaveState("saving");
    try {
      const res = await apiClient.patch<Technology>(`/technologies/${technology.id}`, payload);
      if (res.data) {
        missingRef.current = res.data.missingForSubmission;
        setMissing(res.data.missingForSubmission);
      }
      setSaveState("saved");
      setSavedAt(new Date().toISOString());
      return true;
    } catch (error) {
      keys.forEach((k) => dirty.current.add(k));
      setSaveState("error");
      push({ title: "Enregistrement automatique impossible", description: errorMessage(error), variant: "error" });
      return false;
    }
  }, [technology.id, push]);

  // Les enregistrements se suivent : la soumission attend celui qui est en cours.
  const pending = useRef<Promise<boolean>>(Promise.resolve(true));
  const flush = useCallback((): Promise<boolean> => {
    pending.current = pending.current.then(save);
    return pending.current;
  }, [save]);

  useEffect(
    () => () => {
      // Quitter la page : derniere sauvegarde des champs modifies.
      void flush();
    },
    [flush],
  );

  function update<K extends keyof DraftForm>(key: K, value: DraftForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    dirty.current.add(key);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
  }

  function toggleSector(value: string) {
    const next = form.sectors.includes(value) ? form.sectors.filter((s) => s !== value) : [...form.sectors, value];
    update("sectors", next);
  }

  async function submit() {
    setSubmitting(true);
    try {
      if (!(await flush())) return;
      if (missingRef.current.length > 0) {
        setBlocked(true);
        return;
      }
      await apiClient.post(`/technologies/${technology.id}/soumettre`);
      push({ title: "Fiche soumise", description: "Votre technologie a été transmise au Guichet international.", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["technologie", technology.id] });
      void queryClient.invalidateQueries({ queryKey: ["technologies"] });
      void queryClient.invalidateQueries({ queryKey: ["detenteur"] });
    } catch (error) {
      push({ title: "Soumission impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  function close() {
    setOpen(false);
    setBlocked(false);
    void flush().then((saved) => {
      if (saved) void queryClient.invalidateQueries({ queryKey: ["technologie", technology.id] });
    });
  }

  const saveLabel =
    saveState === "saving"
      ? "Enregistrement…"
      : saveState === "error"
        ? "Modifications non enregistrées"
        : savedAt
          ? `Brouillon enregistré à ${new Date(savedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
          : "Brouillon enregistré automatiquement";

  const steps: ModalStep[] = [
    {
      id: "technologie",
      label: "Votre technologie",
      content: (
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Nous recherchons des technologies matures, déjà utilisées en conditions réelles d&apos;exploitation.
          </p>
          <div>
            <Label htmlFor="title">Titre de la technologie</Label>
            <Input id="title" value={form.title} maxLength={220} onChange={(e) => update("title", e.target.value)} onBlur={() => void flush()} />
          </div>
          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" rows={6} value={form.description} onChange={(e) => update("description", e.target.value)} onBlur={() => void flush()} />
            <HelpText>Procédé, produit obtenu, avantages par rapport aux solutions importées (50 caractères au moins).</HelpText>
          </div>
        </div>
      ),
    },
    {
      id: "maturite",
      label: "Maturité",
      content: (
        <div className="space-y-5">
          <div>
            <Label htmlFor="trl">Niveau de maturité technologique</Label>
            <Select id="trl" value={form.trl} onChange={(e) => update("trl", e.target.value)}>
              <option value="">Choisir…</option>
              {TRL_LEVELS.map((level) => (
                <option key={level.value} value={level.value}>
                  {level.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="maturityEvidence">Preuves de maturité</Label>
            <Textarea id="maturityEvidence" rows={4} value={form.maturityEvidence} onChange={(e) => update("maturityEvidence", e.target.value)} onBlur={() => void flush()} />
            <HelpText>Exploitation en conditions réelles, essais, certifications, volumes produits.</HelpText>
          </div>
        </div>
      ),
    },
    {
      id: "applications",
      label: "Applications",
      content: (
        <div className="space-y-5">
          <div>
            <Label htmlFor="applications">Applications</Label>
            <Textarea id="applications" rows={4} value={form.applications} onChange={(e) => update("applications", e.target.value)} onBlur={() => void flush()} />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-foreground">Filières prioritaires concernées</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {SECTORS.map((sector) => (
                <label key={sector.value} className="flex min-w-0 items-start gap-2 rounded-xl border border-border p-3 text-sm" htmlFor={`sector-${sector.value}`}>
                  <input
                    id={`sector-${sector.value}`}
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                    checked={form.sectors.includes(sector.value)}
                    onChange={() => toggleSector(sector.value)}
                  />
                  <span className="min-w-0">
                    <span className="font-medium text-foreground">{sector.label}</span>
                    <span className="block text-xs text-muted-foreground">{sector.examples}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <Label htmlFor="industrialReferences">Références industrielles</Label>
            <Textarea
              id="industrialReferences"
              rows={4}
              value={form.industrialReferences}
              onChange={(e) => update("industrialReferences", e.target.value)}
              onBlur={() => void flush()}
            />
            <HelpText>Sites, clients ou partenaires qui exploitent la technologie, avec les années.</HelpText>
          </div>
        </div>
      ),
    },
    {
      id: "brevet",
      label: "Brevet et conditions",
      content: (
        <div className="space-y-5">
          <div>
            <Label htmlFor="patentStatus">Situation</Label>
            <Select id="patentStatus" value={form.patentStatus} onChange={(e) => update("patentStatus", e.target.value)}>
              <option value="">Choisir…</option>
              {PATENT_STATUSES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </div>
          {form.patentStatus && form.patentStatus !== "NONE" && (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label htmlFor="patentTitle">Titre du brevet</Label>
                  <Input id="patentTitle" value={form.patentTitle} onChange={(e) => update("patentTitle", e.target.value)} onBlur={() => void flush()} />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="patentNumber">Numéro du brevet ou de la demande</Label>
                  <Input id="patentNumber" value={form.patentNumber} onChange={(e) => update("patentNumber", e.target.value)} onBlur={() => void flush()} />
                </div>
              </div>
              <div>
                <Label htmlFor="patentCountries">Pays de protection</Label>
                <Input id="patentCountries" value={form.patentCountries} onChange={(e) => update("patentCountries", e.target.value)} onBlur={() => void flush()} />
                <HelpText>Séparés par des virgules. Le dépôt du brevet en RDC est organisé avant toute production.</HelpText>
              </div>
            </>
          )}
          <div>
            <Label htmlFor="licenceConditions">Conditions de licence et de transfert envisagées</Label>
            <Textarea id="licenceConditions" rows={4} value={form.licenceConditions} onChange={(e) => update("licenceConditions", e.target.value)} onBlur={() => void flush()} />
          </div>
          <div>
            <Label htmlFor="transferSupport">Assistance technique et formation proposées</Label>
            <Textarea id="transferSupport" rows={3} value={form.transferSupport} onChange={(e) => update("transferSupport", e.target.value)} onBlur={() => void flush()} />
          </div>
        </div>
      ),
    },
    {
      id: "envoi",
      label: "Pièces et envoi",
      content: (
        <div className="space-y-5">
          <DocumentsCard technology={technology} editable />
          {missing.length > 0 ? (
          <div className="flex items-start gap-2 text-sm text-foreground" data-testid="missing-fields" role={blocked ? "alert" : undefined}>
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
            <div className="min-w-0">
              <p className="font-medium">{blocked ? "La fiche n'a pas été soumise. À compléter :" : "À compléter avant la soumission :"}</p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                {missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-sm text-foreground">
            <CheckCircle2 className="h-5 w-5 text-success" />
            Fiche complète : vous pouvez la soumettre au Guichet international.
          </p>
        )}
        </div>
      ),
    },
  ];

  return (
    <div data-testid="technology-draft">
      <Card>
        <CardContent className="space-y-4 p-6">
          <p className="text-sm text-muted-foreground" aria-live="polite" data-testid="autosave-status">
            {saveLabel}
          </p>
          {missing.length > 0 ? (
            <div className="text-sm text-foreground">
              <p className="font-medium">À compléter avant la soumission :</p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                {missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-sm text-foreground">
              <CheckCircle2 className="h-5 w-5 text-success" />
              Fiche complète : vous pouvez la soumettre au Guichet international.
            </p>
          )}
          <Button type="button" onClick={() => setOpen(true)} data-testid="technology-edit">
            <Pencil className="h-4 w-4" aria-hidden />
            Compléter ma fiche
          </Button>
        </CardContent>
      </Card>
      <MultiStepModal
        open={open}
        onClose={close}
        title="Présenter ma technologie"
        description={`${saveLabel}. Vous pouvez fermer la fenêtre et reprendre plus tard.`}
        icon={<FileText />}
        size="lg"
        steps={steps}
        onSubmit={submit}
        submitLabel="Soumettre la fiche"
        submitting={submitting}
      />
    </div>
  );
}

function TechnologySummary({ technology }: { technology: Technology }) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Fiche soumise</CardTitle>
          <CardDescription>
            {technology.submittedAt ? `Soumise le ${formatDate(technology.submittedAt)}. ` : ""}
            La fiche n&apos;est plus modifiable, sauf si le Guichet vous demande des compléments.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <ReadOnlyField label="Description">{technology.description}</ReadOnlyField>
            </div>
            <ReadOnlyField label="Maturité">{technology.trl ? TRL_LEVELS.find((l) => l.value === technology.trl)?.label : null}</ReadOnlyField>
            <ReadOnlyField label="Filières">{technology.sectors.map((s) => SECTOR_LABELS[s] ?? s).join(", ")}</ReadOnlyField>
            <div className="sm:col-span-2">
              <ReadOnlyField label="Preuves de maturité">{technology.maturityEvidence}</ReadOnlyField>
            </div>
            <div className="sm:col-span-2">
              <ReadOnlyField label="Applications">{technology.applications}</ReadOnlyField>
            </div>
            <div className="sm:col-span-2">
              <ReadOnlyField label="Références industrielles">{technology.industrialReferences}</ReadOnlyField>
            </div>
            <ReadOnlyField label="Brevet">{technology.patentStatus ? PATENT_STATUS_LABELS[technology.patentStatus] : null}</ReadOnlyField>
            <ReadOnlyField label="Titre ou numéro">{[technology.patentTitle, technology.patentNumber].filter(Boolean).join(" · ")}</ReadOnlyField>
            <ReadOnlyField label="Pays de protection">{technology.patentCountries.join(", ")}</ReadOnlyField>
            <div className="sm:col-span-2">
              <ReadOnlyField label="Conditions de licence et de transfert envisagées">{technology.licenceConditions}</ReadOnlyField>
            </div>
            <div className="sm:col-span-2">
              <ReadOnlyField label="Assistance technique et formation">{technology.transferSupport}</ReadOnlyField>
            </div>
          </dl>
        </CardContent>
      </Card>
      <DocumentsCard technology={technology} editable={technology.status !== "REJECTED"} />
    </>
  );
}

function DocumentsCard({ technology, editable }: { technology: Technology; editable: boolean }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState("TECHNICAL_SHEET");
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isDraft = technology.status === "DRAFT";

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const data = new FormData();
        data.append("file", file);
        data.append("confidentiality", "CONFIDENTIAL");
        const res = await apiClient.upload<{ id: string }>("/documents", data);
        if (res.data) await apiClient.post(`/technologies/${technology.id}/pieces`, { documentId: res.data.id, kind });
      }
      void queryClient.invalidateQueries({ queryKey: ["technologie", technology.id] });
      push({ title: "Pièce ajoutée", variant: "success" });
    } catch (error) {
      push({ title: "Dépôt impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(link: TechnologyDocument) {
    try {
      await apiClient.delete(`/technologies/${technology.id}/pieces/${link.id}`);
      void queryClient.invalidateQueries({ queryKey: ["technologie", technology.id] });
    } catch (error) {
      push({ title: "Retrait impossible", description: errorMessage(error), variant: "error" });
    }
  }

  async function download(link: TechnologyDocument) {
    try {
      const res = await apiClient.post<{ url: string }>(`/documents/${link.document.id}/download-link`);
      if (res.data?.url) window.open(res.data.url, "_blank", "noopener");
    } catch (error) {
      push({ title: "Téléchargement impossible", description: errorMessage(error), variant: "error" });
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Paperclip className="h-4 w-4 text-primary" />
          Pièces jointes
        </CardTitle>
        <CardDescription>
          Titre ou demande de brevet, fiche technique et preuves de maturité, conditions de licence envisagées, documents de la
          société. Aucune analyse antivirus n&apos;est branchée : les pièces sont « non analysées ».
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {technology.documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune pièce jointe.</p>
        ) : (
          <ul className="divide-y divide-border">
            {technology.documents.map((link) => (
              <li key={link.id} className="flex min-w-0 flex-wrap items-center gap-2 py-2 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 break-words">
                  <span className="font-medium text-foreground">{link.document.originalName}</span>
                  <span className="block text-xs text-muted-foreground">{DOCUMENT_KIND_LABELS[link.kind] ?? link.kind}</span>
                </span>
                <button type="button" onClick={() => void download(link)} className="focus-ring inline-flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline">
                  <Download className="h-3.5 w-3.5" /> Télécharger
                </button>
                {isDraft && (
                  <button
                    type="button"
                    onClick={() => void remove(link)}
                    className="focus-ring inline-flex items-center gap-1 rounded text-xs font-medium text-danger hover:underline"
                    aria-label={`Retirer ${link.document.originalName}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Retirer
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {editable && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 sm:w-72">
              <Label htmlFor="documentKind">Type de pièce</Label>
              <Select id="documentKind" value={kind} onChange={(e) => setKind(e.target.value)}>
                {DOCUMENT_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </Select>
            </div>
            <input ref={inputRef} type="file" className="hidden" onChange={(e) => void upload(e.target.files)} data-testid="technology-file-input" />
            <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} loading={uploading}>
              {!uploading && <Paperclip className="h-4 w-4" />}
              Ajouter une pièce
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const EMPTY_LICENCE = {
  licenceType: "TO_DISCUSS",
  territory: "",
  duration: "",
  upfrontFee: "",
  royalties: "",
  technicalAssistance: "",
  training: "",
  otherConditions: "",
};

/** « Proposition de conditions de licence » : enregistrable en brouillon puis transmise au Guichet. */
function LicenceProposalForm({ technology }: { technology: Technology }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const proposal = technology.licenceProposal;
  const [form, setForm] = useState(() => (proposal ? { ...EMPTY_LICENCE, ...pick(proposal) } : EMPTY_LICENCE));
  const [saving, setSaving] = useState<"save" | "submit" | null>(null);
  const [open, setOpen] = useState(false);

  function pick(p: NonNullable<Technology["licenceProposal"]>) {
    return {
      licenceType: p.licenceType,
      territory: p.territory,
      duration: p.duration,
      upfrontFee: p.upfrontFee,
      royalties: p.royalties,
      technicalAssistance: p.technicalAssistance,
      training: p.training,
      otherConditions: p.otherConditions,
    };
  }

  function set(key: keyof typeof EMPTY_LICENCE, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save(submit: boolean) {
    setSaving(submit ? "submit" : "save");
    try {
      await apiClient.put(`/technologies/${technology.id}/licence`, { ...form, submit });
      push({ title: submit ? "Proposition transmise" : "Proposition enregistrée", variant: "success" });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["technologie", technology.id] });
    } catch (error) {
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(null);
    }
  }

  const steps: ModalStep[] = [
    {
      id: "perimetre",
      label: "Forme et périmètre",
      content: (
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="min-w-0">
            <Label htmlFor="licenceType">Forme envisagée</Label>
            <Select id="licenceType" value={form.licenceType} onChange={(e) => set("licenceType", e.target.value)}>
              {LICENCE_TYPES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="territory">Territoire</Label>
            <Input id="territory" value={form.territory} onChange={(e) => set("territory", e.target.value)} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="duration">Durée</Label>
            <Input id="duration" value={form.duration} onChange={(e) => set("duration", e.target.value)} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="upfrontFee">Droit d&apos;entrée</Label>
            <Input id="upfrontFee" value={form.upfrontFee} onChange={(e) => set("upfrontFee", e.target.value)} />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="royalties">Redevances</Label>
            <Input id="royalties" value={form.royalties} onChange={(e) => set("royalties", e.target.value)} />
          </div>
        </div>
      ),
    },
    {
      id: "accompagnement",
      label: "Accompagnement",
      content: (
        <div className="space-y-5">
          <div>
            <Label htmlFor="technicalAssistance">Assistance technique</Label>
            <Textarea id="technicalAssistance" rows={3} value={form.technicalAssistance} onChange={(e) => set("technicalAssistance", e.target.value)} />
          </div>
          <div>
            <Label htmlFor="training">Formation des équipes</Label>
            <Textarea id="training" rows={3} value={form.training} onChange={(e) => set("training", e.target.value)} />
          </div>
          <div>
            <Label htmlFor="otherConditions">Autres conditions</Label>
            <Textarea id="otherConditions" rows={3} value={form.otherConditions} onChange={(e) => set("otherConditions", e.target.value)} />
          </div>
          <Button type="button" variant="outline" onClick={() => void save(false)} loading={saving === "save"} disabled={saving !== null}>
            Enregistrer sans transmettre
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Card data-testid="licence-proposal">
      <CardHeader>
        <CardTitle className="text-base">Proposition de conditions de licence</CardTitle>
        <CardDescription>
          Licence, assistance technique, formation des équipes : les conditions de chaque transfert sont définies au cas par cas,
          selon la valeur de la technologie et du marché, conformément à la réglementation congolaise.
          {proposal?.submittedAt ? ` Dernière transmission le ${formatDateTime(proposal.submittedAt)}.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {proposal && (
          <p className="text-sm text-muted-foreground">
            Forme actuellement enregistrée : {LICENCE_TYPE_LABELS[proposal.licenceType] ?? proposal.licenceType}.
          </p>
        )}
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          <Pencil className="h-4 w-4" aria-hidden />
          {proposal ? "Modifier ma proposition" : "Préparer une proposition"}
        </Button>
        <MultiStepModal
          open={open}
          onClose={() => setOpen(false)}
          title="Conditions de licence"
          size="lg"
          steps={steps}
          onSubmit={() => save(true)}
          submitLabel="Transmettre au Guichet"
          submitting={saving !== null}
        />
      </CardContent>
    </Card>
  );
}
