"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Pencil } from "lucide-react";
import { z } from "zod";
import { apiClient, errorMessage } from "@/lib/api-client";
import { GUICHET_STATUS_LABELS, statusInfo } from "@/lib/admin-programme";
import { useToast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { Skeleton } from "@/components/ui/misc";
import { Field, FormError } from "@/components/admin-programme/kit";
import { GuichetResourcesAdmin, type AdminGuichetResource } from "@/components/guichets/guichet-resources-admin";
import { GuichetPublicContentAdmin } from "@/components/guichets/guichet-public-content-admin";

interface Guichet {
  id: string;
  code: string;
  name: string;
  slug: string;
  description: string;
  objectives: string | null;
  sector: string;
  status: "DRAFT" | "ACTIVE" | "INACTIVE" | "ARCHIVED";
  order: number;
  isSensitive: boolean;
  // Le detail ne compte pas les sous-guichets : ils sont fournis en liste (`subGuichets`).
  _count: { applications: number; projects: number; problems: number };
  subGuichets: { id: string }[];
  resources: AdminGuichetResource[];
}

const editGuichetSchema = z.object({
  name: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(5000),
  objectives: z.string().trim().max(3000).optional(),
  sector: z.string().trim().min(2).max(200),
  order: z.number().int().min(0).max(999),
  isSensitive: z.boolean(),
  status: z.enum(["DRAFT", "ACTIVE", "INACTIVE", "ARCHIVED"]),
});
type EditGuichetInput = z.infer<typeof editGuichetSchema>;

const STATUS_OPTIONS: { value: EditGuichetInput["status"]; label: string }[] = [
  { value: "DRAFT", label: "Brouillon" },
  { value: "ACTIVE", label: "Actif" },
  { value: "INACTIVE", label: "Inactif" },
  { value: "ARCHIVED", label: "Archivé" },
];

/**
 * Fiche d'un guichet : synthèse en lecture, modification dans une modale à trois étapes. Cette page regroupe aussi la
 * présentation publique et les ressources : la modale d'édition s'ouvre au clic, ou d'emblée avec `?modifier=1`.
 */
export default function EditGuichetPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [open, setOpen] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("modifier") === "1");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const queryKey = ["admin", "guichets", params.id] as const;
  const { data: guichet, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const res = await apiClient.get<Guichet>(`/guichets/${params.id}`);
      return res.data ?? null;
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<EditGuichetInput>({ resolver: zodResolver(editGuichetSchema) });

  function openEdit() {
    setSubmitError(null);
    setOpen(true);
  }

  const seeded = useRef(false);
  // Le formulaire reprend les valeurs de la fiche à chaque ouverture (y compris l'ouverture automatique ?modifier=1).
  useEffect(() => {
    if (!open) {
      seeded.current = false;
      return;
    }
    if (!guichet || seeded.current) return;
    seeded.current = true;
    reset({
      name: guichet.name,
      description: guichet.description,
      objectives: guichet.objectives ?? undefined,
      sector: guichet.sector,
      order: guichet.order,
      isSensitive: guichet.isSensitive,
      status: guichet.status,
    });
  }, [open, guichet, reset]);

  async function onSubmit(values: EditGuichetInput) {
    setSubmitError(null);
    try {
      await apiClient.patch(`/guichets/${params.id}`, values);
      push({ title: "Guichet mis à jour", variant: "success" });
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey });
      router.refresh();
    } catch (err) {
      setSubmitError(errorMessage(err));
      push({ title: "Mise à jour impossible", description: errorMessage(err), variant: "error" });
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-2xl space-y-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="max-w-2xl space-y-3 rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm">
        <p className="font-medium text-danger">Impossible de charger ce guichet.</p>
        <p className="text-muted-foreground">{errorMessage(error)}</p>
        <Button size="sm" variant="outline" onClick={() => void refetch()}>
          Réessayer
        </Button>
      </div>
    );
  }

  if (!guichet) {
    return (
      <div className="max-w-2xl space-y-3">
        <p className="text-sm text-muted-foreground">Guichet introuvable.</p>
        <Link href="/admin/guichets" className="focus-ring text-sm text-primary hover:underline">
          Retour aux guichets
        </Link>
      </div>
    );
  }

  const status = statusInfo(GUICHET_STATUS_LABELS, guichet.status);

  return (
    <div className="max-w-2xl space-y-6">
      <Link
        href="/admin/guichets"
        className="focus-ring inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Retour aux guichets
      </Link>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold text-kicker">{guichet.code}</span>
            <span className="text-xs text-muted-foreground">/{guichet.slug}</span>
          </div>
          <CardTitle>{guichet.name}</CardTitle>
          <CardDescription>
            {guichet._count.applications} candidature(s) · {guichet._count.problems} problématique(s) ·{" "}
            {guichet.subGuichets.length} sous-guichet(s)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Badge tone={status.tone}>{status.label}</Badge>
            {guichet.isSensitive && <Badge tone="warning">Sensible</Badge>}
          </div>
          <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-muted-foreground">Secteur</dt>
            <dd>{guichet.sector}</dd>
            <dt className="text-muted-foreground">Ordre d&apos;affichage</dt>
            <dd>{guichet.order}</dd>
            <dt className="text-muted-foreground">Description</dt>
            <dd className="whitespace-pre-line break-words">{guichet.description}</dd>
            <dt className="text-muted-foreground">Objectifs</dt>
            <dd className="whitespace-pre-line break-words">{guichet.objectives?.trim() ? guichet.objectives : "Non renseignés"}</dd>
          </dl>
          <div className="flex justify-end">
            <Button onClick={openEdit}>
              <Pencil className="h-4 w-4" aria-hidden /> Modifier le guichet
            </Button>
          </div>
        </CardContent>
      </Card>

      <GuichetPublicContentAdmin guichetId={guichet.id} queryKey={queryKey} />

      <GuichetResourcesAdmin guichetId={guichet.id} resources={guichet.resources} queryKey={queryKey} />

      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title={`Modifier ${guichet.code}`}
        description={guichet.name}
        size="lg"
        submitLabel="Enregistrer les modifications"
        submitting={isSubmitting}
        onSubmit={() => handleSubmit(onSubmit)()}
        steps={[
          {
            id: "identite",
            label: "Identification",
            validate: () => trigger(["name", "sector", "status"]),
            content: (
              <div className="space-y-5">
                <Field id="name" label="Nom" error={errors.name?.message}>
                  <Input id="name" {...register("name")} />
                </Field>
                <Field id="sector" label="Secteur" error={errors.sector?.message}>
                  <Input id="sector" {...register("sector")} />
                </Field>
                <Field id="status" label="Statut" error={errors.status?.message}>
                  <Select id="status" {...register("status")}>
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            ),
          },
          {
            id: "contenu",
            label: "Présentation",
            validate: () => trigger(["description", "objectives"]),
            content: (
              <div className="space-y-5">
                <Field id="description" label="Description" error={errors.description?.message}>
                  <Textarea id="description" rows={5} {...register("description")} />
                </Field>
                <Field id="objectives" label="Objectifs (optionnel)" error={errors.objectives?.message}>
                  <Textarea id="objectives" rows={4} {...register("objectives")} />
                </Field>
              </div>
            ),
          },
          {
            id: "parametres",
            label: "Paramètres",
            validate: () => trigger(["order", "isSensitive"]),
            content: (
              <div className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field id="order" label="Ordre d'affichage" error={errors.order?.message}>
                    <Input id="order" type="number" {...register("order", { valueAsNumber: true })} />
                  </Field>
                  <div className="flex items-center gap-2 pt-7">
                    <input id="isSensitive" type="checkbox" className="focus-ring h-4 w-4 rounded border-border" {...register("isSensitive")} />
                    <label htmlFor="isSensitive" className="cursor-pointer text-sm font-medium text-foreground">
                      Guichet sensible
                    </label>
                  </div>
                </div>
                <FormError message={submitError} />
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
