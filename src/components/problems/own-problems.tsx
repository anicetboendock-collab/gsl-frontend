"use client";

/**
 * Pages « problematiques » d'une organisation (entreprise ou donneur d'ordre) : liste,
 * soumission et detail avec les candidats retenus. Partagees par /entreprise/problematiques
 * et /tableau-de-bord/donneur-ordre/problematiques ; chaque espace fournit sa racine
 * (`basePath`) pour que les liens restent dans l'espace courant. L'espace /institution
 * (dossier v3.1) les reutilise avec `variant="institution"` : vocabulaire « verrou » et case
 * « institution publique » cochee d'office.
 */
import { useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FileText,
  GraduationCap,
  Landmark,
  Lock,
  MapPin,
  Paperclip,
  PlusCircle,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { createProblemSchema } from "@/modules/problems/schemas";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { RevealGroup, RevealItem } from "@/components/motion/reveal";
import { AnonymityField, AnonymitySettings, AnonymousBadge } from "@/components/problems/anonymity";
import {
  ConfidentialityBadge,
  ConfidentialityExplainer,
  ConfidentialityGuide,
  ProblemLifecycle,
  ProblemStatusBadge,
} from "@/components/problems/confidentiality";
import { STATUS_FILTERS, confidentialityLabel, countByStatus, filterByStatus } from "@/lib/problems";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

export type OwnProblemsVariant = "default" | "institution";

const TEXTS = {
  default: {
    listTitle: "Mes problématiques",
    listIntro: "Toutes les problématiques que vous avez soumises au programme.",
    newButton: "Nouvelle problématique",
    emptyTitle: "Aucune problématique pour le moment",
    emptyText: "Publiez votre première problématique pour la soumettre aux étudiants et chercheurs du programme.",
    emptyButton: "Publier une problématique",
    formTitle: "Nouvelle problématique",
    formIntro: "Décrivez le défi industriel que vous souhaitez soumettre aux étudiants et chercheurs du programme.",
    submit: "Publier la problématique",
    back: "Retour à mes problématiques",
  },
  institution: {
    listTitle: "Mes verrous",
    listIntro: "Les verrous que votre institution a déposés : produits, services ou problèmes techniques achetés aujourd'hui à l'étranger.",
    newButton: "Déposer un verrou",
    emptyTitle: "Aucun verrou pour le moment",
    emptyText: "Déposez votre premier verrou : il deviendra un sujet de recherche et une opportunité pour les MPME congolaises.",
    emptyButton: "Déposer un verrou",
    formTitle: "Déposer un verrou",
    formIntro:
      "Décrivez le produit, le service ou le problème technique que votre institution achète aujourd'hui à l'étranger. Pour les achats publics, l'attribution des marchés reste soumise aux procédures prévues par la législation sur les marchés publics.",
    submit: "Déposer le verrou",
    back: "Retour à mes verrous",
  },
} as const;

/** Verrou depose par une institution publique (case « institution publique », fiche FE-GCL-DONNEUR-ORDRES-2026). */
export function PublicInstitutionBadge() {
  return (
    <Badge tone="primary" data-testid="public-institution-badge">
      <Landmark className="h-3 w-3" aria-hidden />
      Institution publique
    </Badge>
  );
}

// --- Liste ------------------------------------------------------------------------------

export interface OwnProblem {
  id: string;
  title: string;
  description: string;
  challenge: string;
  status: string;
  confidentiality: string;
  /** Verrou publie sans le nom de l'entreprise (« Entreprise confidentielle » hors administration). */
  isAnonymous?: boolean;
  /** Case « institution publique » (dossier v3.1). */
  isPublicInstitution?: boolean;
  budgetIndicative: number | null;
  deadline: string | null;
  createdAt: string;
  guichet: { id: string; name: string; code: string };
}

/** Problematiques de l'appelant (entreprise ou donneur d'ordre) : `GET /problematiques?scope=own`. */
export function useOwnProblems() {
  return useQuery({
    queryKey: ["problematiques", "own"],
    queryFn: async () => {
      const res = await apiClient.get<OwnProblem[]>("/problematiques?scope=own");
      return res.data ?? [];
    },
  });
}

/**
 * Liste des problematiques soumises par l'appelant. `basePath` est la racine des pages de
 * l'espace (ex. `/entreprise/problematiques`, `/tableau-de-bord/donneur-ordre/problematiques`).
 */
export function OwnProblemList({
  basePath,
  variant = "default",
  defaultFormOpen = false,
}: {
  basePath: string;
  variant?: OwnProblemsVariant;
  /** Ouvre la modale de dépôt d'emblée (route `…/nouvelle`, qui garde son URL). */
  defaultFormOpen?: boolean;
}) {
  const { data, isLoading, isError, refetch } = useOwnProblems();
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(defaultFormOpen);
  const [statusFilter, setStatusFilter] = useState("");
  const t = TEXTS[variant];
  // Fermée depuis la route « nouvelle » : retour à la liste (l'adresse ne reste pas sur le formulaire).
  const closeForm = () => {
    setFormOpen(false);
    if (defaultFormOpen) router.replace(basePath);
  };

  const allProblems = (data ?? []).slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const problems = filterByStatus(allProblems, statusFilter);
  const counts = countByStatus(allProblems);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">{t.listTitle}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.listIntro}</p>
        </div>
        <Button type="button" onClick={() => setFormOpen(true)} data-testid="problem-new">
          <PlusCircle className="h-4 w-4" />
          {t.newButton}
        </Button>
      </div>
      {formOpen && <NewProblemModal basePath={basePath} variant={variant} onClose={closeForm} />}

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : isError ? (
        <EmptyState
          title="Chargement impossible"
          description="Vos problématiques n'ont pas pu être récupérées. Vérifiez votre connexion puis réessayez."
          action={
            <Button type="button" variant="outline" onClick={() => void refetch()}>
              Réessayer
            </Button>
          }
        />
      ) : allProblems.length > 0 && problems.length === 0 ? (
        <>
          <StatusFilter value={statusFilter} onChange={setStatusFilter} counts={counts} />
          <EmptyState
            title="Aucune problématique avec ce statut"
            description="Choisissez un autre statut pour voir le reste de vos problématiques."
            action={
              <Button type="button" variant="outline" onClick={() => setStatusFilter("")}>
                Voir toutes
              </Button>
            }
          />
        </>
      ) : problems.length === 0 ? (
        <EmptyState
          title={t.emptyTitle}
          description={t.emptyText}
          action={
            <Button type="button" onClick={() => setFormOpen(true)}>
              <PlusCircle className="h-4 w-4" />
              {t.emptyButton}
            </Button>
          }
        />
      ) : (
        <>
        <StatusFilter value={statusFilter} onChange={setStatusFilter} counts={counts} />
        <RevealGroup className="grid gap-4">
          {problems.map((problem) => {
            return (
              <RevealItem key={problem.id}>
                <Link href={`${basePath}/${problem.id}`}>
                  <Card className="transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg hover:shadow-primary/5">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-semibold text-kicker">
                            {problem.guichet.code}
                          </span>
                          <h3 className="mt-1 truncate font-display text-lg font-semibold text-foreground">
                            {problem.title}
                          </h3>
                          <p className="mt-1 text-sm text-muted-foreground">{problem.guichet.name}</p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <ProblemStatusBadge status={problem.status} />
                          <ConfidentialityBadge value={problem.confidentiality} />
                          {problem.isAnonymous && <AnonymousBadge />}
                          {problem.isPublicInstitution && <PublicInstitutionBadge />}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                        {problem.deadline && (
                          <span className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5" />
                            Échéance : {new Date(problem.deadline).toLocaleDateString("fr-FR")}
                          </span>
                        )}
                        {problem.budgetIndicative != null && (
                          <span className="flex items-center gap-1.5">
                            <Wallet className="h-3.5 w-3.5" />
                            Budget indicatif : {problem.budgetIndicative.toLocaleString("fr-FR")} USD
                          </span>
                        )}
                        <span className="ml-auto flex items-center gap-1 font-medium text-primary">
                          Voir le détail <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </RevealItem>
            );
          })}
        </RevealGroup>
        </>
      )}
    </div>
  );
}

function StatusFilter({
  value,
  onChange,
  counts,
}: {
  value: string;
  onChange: (value: string) => void;
  counts: Record<string, number>;
}) {
  return (
    <div className="max-w-xs">
      <Label htmlFor="problem-status-filter">Statut</Label>
      <Select id="problem-status-filter" value={value} onChange={(event) => onChange(event.target.value)}>
        {STATUS_FILTERS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
            {option.value ? ` (${counts[option.value] ?? 0})` : ""}
          </option>
        ))}
      </Select>
    </div>
  );
}

// --- Soumission -------------------------------------------------------------------------

interface GuichetOption {
  id: string;
  code: string;
  name: string;
  slug: string;
  sector: string;
}

const MAX_FILES = 5;

/**
 * Le schema createProblemSchema attend requiredSkills en tableau, budgetIndicative
 * en nombre et deadline en chaine ISO datetime : des types incompatibles avec des
 * champs de formulaire HTML natifs (texte separe par virgules, input number, input
 * date). On valide donc les champs de saisie avec un schema derive aux memes bornes,
 * puis on transforme et revalide la charge utile finale avec createProblemSchema
 * avant l'envoi a l'API.
 */
const problemFormSchema = z.object({
  guichetId: z.string().min(1, "Sélectionnez un guichet."),
  title: z.string().trim().min(5, "5 caractères minimum.").max(220, "220 caractères maximum."),
  description: z.string().trim().min(20, "20 caractères minimum.").max(5000, "5000 caractères maximum."),
  challenge: z.string().trim().min(20, "20 caractères minimum.").max(5000, "5000 caractères maximum."),
  constraints: z.string().trim().max(3000, "3000 caractères maximum.").optional().or(z.literal("")),
  requiredSkills: z.string().trim().max(3000).optional().or(z.literal("")),
  deliverables: z.string().trim().max(3000, "3000 caractères maximum.").optional().or(z.literal("")),
  location: z.string().trim().max(200, "200 caractères maximum.").optional().or(z.literal("")),
  budgetIndicative: z.string().optional().or(z.literal("")),
  deadline: z.string().optional().or(z.literal("")),
  confidentiality: z.enum(["PUBLIC", "RESTRICTED", "CONFIDENTIAL"]),
  isAnonymous: z.boolean(),
  isPublicInstitution: z.boolean().optional(),
});
type ProblemFormValues = z.infer<typeof problemFormSchema>;

const CONFIDENTIALITY_OPTIONS: { value: ProblemFormValues["confidentiality"]; label: string }[] = [
  { value: "PUBLIC", label: "Publique" },
  { value: "RESTRICTED", label: "Restreinte" },
  { value: "CONFIDENTIAL", label: "Confidentielle" },
];

interface UploadedDoc {
  id: string;
  originalName: string;
}

const STEP_FIELDS = {
  need: ["guichetId", "title", "description", "challenge"],
  details: ["constraints", "requiredSkills", "deliverables", "location", "budgetIndicative", "deadline"],
  broadcast: ["confidentiality", "isAnonymous", "isPublicInstitution"],
} as const;

/**
 * Formulaire de soumission d'une problematique, en modale a 3 etapes (Le besoin / Details / Diffusion et pieces) ;
 * redirige vers `${basePath}/{id}` apres creation. Les champs restent montes d'une etape a l'autre : la saisie est conservee.
 */
function NewProblemModal({
  basePath,
  variant = "default",
  onClose,
}: {
  basePath: string;
  variant?: OwnProblemsVariant;
  onClose: () => void;
}) {
  const t = TEXTS[variant];
  const institution = variant === "institution";
  const router = useRouter();
  const { push } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [documents, setDocuments] = useState<UploadedDoc[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    data: guichets,
    isLoading: guichetsLoading,
    isError: guichetsFailed,
    error: guichetsError,
    refetch: reloadGuichets,
  } = useQuery({
    queryKey: ["guichets"],
    queryFn: async () => {
      const res = await apiClient.get<GuichetOption[]>("/guichets");
      return res.data ?? [];
    },
  });

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    formState: { errors },
  } = useForm<ProblemFormValues>({
    resolver: zodResolver(problemFormSchema),
    defaultValues: { confidentiality: "PUBLIC", isAnonymous: false, isPublicInstitution: institution },
  });

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const remaining = MAX_FILES - documents.length;
    if (remaining <= 0) {
      push({ title: "Limite atteinte", description: `Vous pouvez joindre au maximum ${MAX_FILES} fichiers.`, variant: "warning" });
      return;
    }
    const files = Array.from(fileList).slice(0, remaining);
    setUploading(true);
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("confidentiality", "INTERNAL");
        const res = await apiClient.upload<{ id: string; originalName: string; mimeType: string }>(
          "/documents",
          formData,
        );
        if (res.data) {
          setDocuments((prev) => [...prev, { id: res.data!.id, originalName: res.data!.originalName }]);
        }
      }
    } catch (error) {
      const description = error instanceof ApiClientError ? error.message : "Une erreur est survenue lors de l'envoi du fichier.";
      push({ title: "Échec de l'envoi", description, variant: "error" });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function removeDocument(id: string) {
    setDocuments((prev) => prev.filter((doc) => doc.id !== id));
  }

  async function onSubmit(values: ProblemFormValues) {
    setSubmitting(true);
    try {
      const payload = createProblemSchema.parse({
        guichetId: values.guichetId,
        title: values.title,
        description: values.description,
        challenge: values.challenge,
        constraints: values.constraints ? values.constraints : undefined,
        requiredSkills: values.requiredSkills
          ? values.requiredSkills.split(",").map((s) => s.trim()).filter(Boolean)
          : undefined,
        deliverables: values.deliverables ? values.deliverables : undefined,
        location: values.location ? values.location : undefined,
        budgetIndicative: values.budgetIndicative ? Number(values.budgetIndicative) : undefined,
        deadline: values.deadline ? new Date(values.deadline).toISOString() : undefined,
        confidentiality: values.confidentiality,
        documentIds: documents.map((d) => d.id),
        isAnonymous: values.isAnonymous,
        // Toujours vrai pour une institution (le serveur l'impose aussi).
        isPublicInstitution: institution || !!values.isPublicInstitution,
      });

      const res = await apiClient.post<{ id: string }>("/problematiques", payload);
      push({
        title: institution ? "Verrou déposé" : "Problématique soumise",
        description: institution
          ? "Il a été soumis à l'administration pour revue ; il ne sera visible qu'une fois publié."
          : "Elle a été soumise à l'administration pour revue ; elle ne sera visible qu'une fois publiée.",
        variant: "success",
      });
      if (res.data?.id) {
        router.push(`${basePath}/${res.data.id}`);
      } else {
        router.push(basePath);
      }
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({ title: "Publication impossible", description: error.message, variant: "error" });
      } else if (error instanceof z.ZodError) {
        push({ title: "Formulaire invalide", description: "Vérifiez les champs saisis.", variant: "error" });
      } else {
        push({ title: "Erreur", description: "Une erreur inattendue est survenue.", variant: "error" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  /** Dernier filet : le schéma complet est revalidé à l'envoi, quelle que soit l'étape atteinte. */
  const submit = () => handleSubmit(onSubmit)();

  const steps: ModalStep[] = [
    {
      id: "need",
      label: "Le besoin",
      validate: () => trigger([...STEP_FIELDS.need], { shouldFocus: true }),
      content: (
        <div className="space-y-5">
          <div>
            <Label htmlFor="guichetId">Guichet sectoriel</Label>
            <Select id="guichetId" disabled={guichetsLoading} {...register("guichetId")}>
              <option value="">Sélectionnez un guichet…</option>
              {(guichets ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} · {g.name}
                </option>
              ))}
            </Select>
            <FieldError message={errors.guichetId?.message} />
          </div>

          {guichetsFailed && !guichets && <LoadError error={guichetsError} onRetry={() => void reloadGuichets()} />}

          <div>
            <Label htmlFor="title">Titre</Label>
            <Input id="title" {...register("title")} />
            <FieldError message={errors.title?.message} />
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" rows={4} {...register("description")} />
            <FieldError message={errors.description?.message} />
          </div>

          <div>
            <Label htmlFor="challenge">Le défi à résoudre</Label>
            <Textarea id="challenge" rows={4} {...register("challenge")} />
            <FieldError message={errors.challenge?.message} />
          </div>
        </div>
      ),
    },
    {
      id: "details",
      label: "Détails",
      validate: () => trigger([...STEP_FIELDS.details], { shouldFocus: true }),
      content: (
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">Ces champs sont facultatifs mais aident à préciser votre besoin.</p>
          <div>
            <Label htmlFor="constraints">Contraintes</Label>
            <Textarea id="constraints" rows={3} {...register("constraints")} />
            <FieldError message={errors.constraints?.message} />
          </div>

          <div>
            <Label htmlFor="requiredSkills">Compétences requises (séparées par des virgules)</Label>
            <Input id="requiredSkills" placeholder="Ex : Python, IoT, gestion de projet" {...register("requiredSkills")} />
            <FieldError message={errors.requiredSkills?.message} />
          </div>

          <div>
            <Label htmlFor="deliverables">Livrables attendus</Label>
            <Textarea id="deliverables" rows={3} {...register("deliverables")} />
            <FieldError message={errors.deliverables?.message} />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <Label htmlFor="location">Localisation</Label>
              <Input id="location" {...register("location")} />
              <FieldError message={errors.location?.message} />
            </div>

            <div>
              <Label htmlFor="budgetIndicative">Budget indicatif (USD)</Label>
              <Input id="budgetIndicative" type="number" min={0} step="any" {...register("budgetIndicative")} />
              <FieldError message={errors.budgetIndicative?.message} />
            </div>
          </div>

          <div>
            <Label htmlFor="deadline">Date limite</Label>
            <Input id="deadline" type="date" {...register("deadline")} />
            <FieldError message={errors.deadline?.message} />
          </div>
        </div>
      ),
    },
    {
      id: "broadcast",
      label: "Diffusion et pièces",
      validate: () => trigger([...STEP_FIELDS.broadcast], { shouldFocus: true }),
      content: (
        <div className="space-y-5">
          <div>
            <Label htmlFor="confidentiality">Confidentialité</Label>
            <Select id="confidentiality" {...register("confidentiality")}>
              {CONFIDENTIALITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <FieldError message={errors.confidentiality?.message} />
            <ConfidentialityExplainer value={watch("confidentiality")} />
            <HelpText>
              Dans tous les cas, l&apos;administration relit la problématique avant toute publication.
            </HelpText>
          </div>

          <AnonymityField {...register("isAnonymous")} />

          {institution ? (
            <div className="rounded-xl border border-border p-4" data-testid="public-institution-fixed">
              <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Landmark className="h-4 w-4 shrink-0 text-primary-700" aria-hidden />
                Institution publique
              </p>
              <HelpText>Case cochée d&apos;office pour votre institution (fiche FE-GCL-DONNEUR-ORDRES-2026).</HelpText>
            </div>
          ) : (
            <div className="rounded-xl border border-border p-4">
              <label className="flex items-start gap-2 text-sm font-medium text-foreground" htmlFor="isPublicInstitution">
                <input
                  id="isPublicInstitution"
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                  {...register("isPublicInstitution")}
                />
                <span>Institution publique</span>
              </label>
              <HelpText>
                Cochez cette case si votre organisation est un ministère, un régulateur, un organisme ou une entreprise publics.
              </HelpText>
            </div>
          )}

          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">Pièces jointes</p>
            {documents.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs text-foreground"
                  >
                    <Paperclip className="h-3 w-3 text-muted-foreground" />
                    <span className="max-w-[180px] truncate">{doc.originalName}</span>
                    <button
                      type="button"
                      onClick={() => removeDocument(doc.id)}
                      className="focus-ring rounded-full text-muted-foreground hover:text-danger"
                      aria-label={`Retirer ${doc.originalName}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => handleFilesSelected(e.target.files)}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading || documents.length >= MAX_FILES}
                loading={uploading}
              >
                {!uploading && <Paperclip className="h-4 w-4" />}
                Ajouter des fichiers
              </Button>
              <HelpText>
                {documents.length}/{MAX_FILES} fichier(s) joint(s) : cahier des charges, schémas, etc.
              </HelpText>
            </div>
          </div>
        </div>
      ),
    },
  ];

  return (
    <MultiStepModal
      open
      onClose={onClose}
      title={t.formTitle}
      description={t.formIntro}
      size="lg"
      steps={steps}
      onSubmit={submit}
      submitLabel={t.submit}
      submitting={submitting || uploading}
    />
  );
}

/** Page « nouvelle » conservée (même URL) : la liste s'affiche avec la modale de dépôt ouverte d'emblée. */
export function NewProblemForm({ basePath, variant = "default" }: { basePath: string; variant?: OwnProblemsVariant }) {
  return <OwnProblemList basePath={basePath} variant={variant} defaultFormOpen />;
}

// --- Detail ------------------------------------------------------------------------------

interface OwnProblemDetailData {
  id: string;
  title: string;
  description: string;
  challenge: string;
  constraints: string | null;
  requiredSkills: string[] | null;
  deliverables: string | null;
  location: string | null;
  budgetIndicative: string | number | null;
  deadline: string | null;
  status: string;
  confidentiality: string;
  isAnonymous?: boolean;
  isPublicInstitution?: boolean;
  createdAt: string;
  guichet: { id: string; code: string; name: string; sector?: string };
  company?: { name?: string } | null;
  documents: { document: { id: string; originalName: string; mimeType: string } }[];
  /** Present pour l'entreprise proprietaire : candidatures validees par le programme qui visent cette problematique. */
  candidatures?: RetainedCandidate[];
}

interface RetainedCandidate {
  studentName: string;
  university: string | null;
  faculty: string | null;
  program: string | null;
  level: string | null;
  motivation: string | null;
  validatedAt: string | null;
}

const LEVEL_LABELS: Record<string, string> = {
  LICENCE: "Licence",
  MASTER: "Master",
  DOCTORAT: "Doctorat",
};

function RetainedCandidates({ candidates }: { candidates: RetainedCandidate[] }) {
  return (
    <Card data-testid="retained-candidates">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-primary" />
          Candidats retenus
        </CardTitle>
      </CardHeader>
      <CardContent>
        {candidates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun candidat retenu pour l&apos;instant. Les étudiants qui proposent leur mémoire sur cette problématique
            apparaissent ici une fois leur candidature validée par l&apos;équipe du programme ; vous serez prévenu{" "}
            {COURRIEL_BRANCHE ? "par notification et par email." : "par notification dans la plateforme."}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {candidates.map((candidate, index) => {
              const studies = [candidate.faculty, candidate.program, candidate.level ? (LEVEL_LABELS[candidate.level] ?? candidate.level) : null]
                .filter(Boolean)
                .join(" · ");
              return (
                <li key={`${candidate.studentName}-${candidate.validatedAt ?? index}`} className="min-w-0 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-display font-semibold text-foreground">{candidate.studentName}</p>
                      {candidate.university && (
                        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                          <GraduationCap className="h-4 w-4 shrink-0" />
                          <span className="min-w-0">{candidate.university}</span>
                        </p>
                      )}
                      {studies && <p className="mt-0.5 text-sm text-muted-foreground">{studies}</p>}
                    </div>
                    {candidate.validatedAt && (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        Retenu le {new Date(candidate.validatedAt).toLocaleDateString("fr-FR")}
                      </span>
                    )}
                  </div>
                  {candidate.motivation && (
                    <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-surface-muted/60 px-4 py-3 text-sm text-foreground">
                      {candidate.motivation}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
          Pour échanger avec un candidat, passez par l&apos;équipe du programme : ses coordonnées et ses documents ne
          sont pas communiqués ici.
        </p>
      </CardContent>
    </Card>
  );
}

/** Detail d'une problematique de l'appelant, avec les candidats retenus. */
export function OwnProblemDetail({ basePath, variant = "default" }: { basePath: string; variant?: OwnProblemsVariant }) {
  const t = TEXTS[variant];
  const params = useParams<{ id: string }>();
  const id = params.id;

  const { data: problem, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["problematique", id],
    queryFn: async () => {
      const res = await apiClient.get<OwnProblemDetailData>(`/problematiques/${id}`);
      return res.data ?? null;
    },
    enabled: !!id,
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href={basePath}
        className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {t.back}
      </Link>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : isError && !problem && !isRefusal(error) ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : !problem ? (
        <EmptyState
          title="Problématique introuvable"
          description="Elle n'existe pas, vous n'y avez pas accès, ou le chargement a échoué. Retournez à la liste puis réessayez."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-xs font-semibold text-kicker">{problem.guichet.code}</span>
              <h1 className="mt-1 font-display text-2xl font-bold text-foreground">{problem.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">{problem.guichet.name}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <ProblemStatusBadge status={problem.status} />
              <ConfidentialityBadge value={problem.confidentiality} />
              {problem.isPublicInstitution && <PublicInstitutionBadge />}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Publiée le {new Date(problem.createdAt).toLocaleDateString("fr-FR")}
            </span>
            {problem.deadline && (
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                Échéance : {new Date(problem.deadline).toLocaleDateString("fr-FR")}
              </span>
            )}
            {problem.budgetIndicative != null && (
              <span className="flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5" />
                Budget indicatif : {Number(problem.budgetIndicative).toLocaleString("fr-FR")} USD
              </span>
            )}
            {problem.location && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                {problem.location}
              </span>
            )}
          </div>

          <ProblemLifecycle problem={problem as unknown as Parameters<typeof ProblemLifecycle>[0]["problem"]} />

          <Card data-testid="confidentiality-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lock className="h-4 w-4 text-primary" />
                Niveau de confidentialité : {confidentialityLabel(problem.confidentiality)}
              </CardTitle>
              <CardDescription>
                Le niveau se choisit au dépôt. Pour le modifier, contactez l&apos;équipe du programme.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ConfidentialityGuide />
            </CardContent>
          </Card>

          <AnonymitySettings problemId={problem.id} isAnonymous={!!problem.isAnonymous} />

          {problem.candidatures && <RetainedCandidates candidates={problem.candidatures} />}

          <Card>
            <CardHeader>
              <CardTitle>Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{problem.description}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Le défi à résoudre</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{problem.challenge}</p>
            </CardContent>
          </Card>

          {problem.constraints && (
            <Card>
              <CardHeader>
                <CardTitle>Contraintes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{problem.constraints}</p>
              </CardContent>
            </Card>
          )}

          {problem.requiredSkills && problem.requiredSkills.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Compétences requises</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {problem.requiredSkills.map((skill) => (
                    <Badge key={skill} tone="accent">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {problem.deliverables && (
            <Card>
              <CardHeader>
                <CardTitle>Livrables attendus</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{problem.deliverables}</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Pièces jointes</CardTitle>
            </CardHeader>
            <CardContent>
              {problem.documents.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun document joint.</p>
              ) : (
                <ul className="space-y-2">
                  {problem.documents.map(({ document }) => (
                    <li key={document.id} className="flex items-center gap-2 text-sm text-foreground">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      {document.originalName}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
