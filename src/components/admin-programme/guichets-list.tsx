"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusCircle } from "lucide-react";
import { createGuichetSchema, type CreateGuichetInput } from "@/modules/guichets/schemas";
import { apiClient, errorMessage } from "@/lib/api-client";
import { GUICHET_STATUS_LABELS, statusInfo } from "@/lib/admin-programme";
import { useToast } from "@/components/ui/toast";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { Field, FormError, QueryState } from "@/components/admin-programme/kit";

interface Guichet {
  id: string;
  code: string;
  name: string;
  slug: string;
  sector: string;
  status: string;
  order: number;
  isSensitive: boolean;
  _count: { subGuichets: number; applications: number; projects: number; problems: number };
}

/**
 * Liste des guichets et création en modale (3 étapes). `autoOpenCreate` : la page /admin/guichets/nouveau garde son
 * URL et ouvre la modale d'emblée ; la fermer ramène à la liste.
 */
export function GuichetsAdminList({ autoOpenCreate = false }: { autoOpenCreate?: boolean }) {
  const router = useRouter();
  const { push } = useToast();
  const [open, setOpen] = useState(autoOpenCreate);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin", "guichets"],
    queryFn: async () => (await apiClient.get<Guichet[]>("/guichets")).data ?? [],
  });
  const sorted = [...(query.data ?? [])].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  const {
    register,
    handleSubmit,
    trigger,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateGuichetInput>({
    resolver: zodResolver(createGuichetSchema),
    defaultValues: { order: 0, isSensitive: false },
  });

  function openCreate() {
    reset({ order: 0, isSensitive: false });
    setSubmitError(null);
    setOpen(true);
  }
  function close() {
    setOpen(false);
    if (autoOpenCreate) router.replace("/admin/guichets");
  }

  async function onSubmit(values: CreateGuichetInput) {
    setSubmitError(null);
    try {
      const res = await apiClient.post<{ id: string }>("/guichets", values);
      push({ title: "Guichet créé", variant: "success" });
      setOpen(false);
      router.push(res.data?.id ? `/admin/guichets/${res.data.id}` : "/admin/guichets");
      void query.refetch();
    } catch (error) {
      setSubmitError(errorMessage(error));
      push({ title: "Création impossible", description: errorMessage(error), variant: "error" });
    }
  }

  const createButton = (
    <Button onClick={openCreate}>
      <PlusCircle className="h-4 w-4" />
      Créer un guichet
    </Button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Guichets</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gérez les guichets sectoriels du programme, leur statut et leurs paramètres.
          </p>
        </div>
        {createButton}
      </div>

      <QueryState
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        isEmpty={sorted.length === 0}
        emptyTitle="Aucun guichet pour le moment"
        emptyDescription="Créez le premier guichet sectoriel du programme."
        emptyAction={createButton}
      >
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="w-full min-w-[720px] text-left text-sm table-stack">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Code</th>
                  <th className="px-5 py-3 font-medium">Nom</th>
                  <th className="px-5 py-3 font-medium">Secteur</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                  <th className="px-5 py-3 font-medium">Candidatures</th>
                  <th className="px-5 py-3 font-medium">Projets</th>
                  <th className="px-5 py-3 font-medium">Problématiques</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sorted.map((guichet) => {
                  const status = statusInfo(GUICHET_STATUS_LABELS, guichet.status);
                  return (
                    <tr key={guichet.id} className="transition-colors hover:bg-surface-muted/60">
                      <td data-label="Code" className="px-5 py-4">
                        <Link href={`/admin/guichets/${guichet.id}`} className="focus-ring rounded">
                          <span className="font-mono text-xs font-semibold text-kicker">{guichet.code}</span>
                        </Link>
                      </td>
                      <td data-primary className="px-5 py-4">
                        <Link href={`/admin/guichets/${guichet.id}`} className="focus-ring rounded">
                          <span className="font-medium text-foreground">{guichet.name}</span>
                          {guichet.isSensitive && (
                            <Badge tone="warning" className="ml-2">
                              Sensible
                            </Badge>
                          )}
                        </Link>
                      </td>
                      <td data-label="Secteur" className="px-5 py-4 text-muted-foreground">{guichet.sector}</td>
                      <td data-label="Statut" className="px-5 py-4">
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                      <td data-label="Candidatures" className="px-5 py-4 text-muted-foreground">{guichet._count.applications}</td>
                      <td data-label="Projets" className="px-5 py-4 text-muted-foreground">{guichet._count.projects}</td>
                      <td data-label="Problématiques" className="px-5 py-4 text-muted-foreground">{guichet._count.problems}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </QueryState>

      <MultiStepModal
        open={open}
        onClose={close}
        title="Créer un guichet"
        description="Renseignez les informations du nouveau guichet sectoriel."
        size="lg"
        submitLabel="Créer le guichet"
        submitting={isSubmitting}
        onSubmit={() => handleSubmit(onSubmit)()}
        steps={[
          {
            id: "identite",
            label: "Identification",
            validate: () => trigger(["code", "slug", "name", "sector"]),
            content: (
              <div className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field id="code" label="Code" error={errors.code?.message} help="Format : GCL- suivi de 2 à 10 lettres majuscules.">
                    <Input id="code" placeholder="GCL-AGRI" {...register("code")} />
                  </Field>
                  <Field id="slug" label="Slug" error={errors.slug?.message} help="Minuscules, chiffres et tirets uniquement.">
                    <Input id="slug" placeholder="agro-industrie" {...register("slug")} />
                  </Field>
                </div>
                <Field id="name" label="Nom" error={errors.name?.message}>
                  <Input id="name" {...register("name")} />
                </Field>
                <Field id="sector" label="Secteur" error={errors.sector?.message}>
                  <Input id="sector" {...register("sector")} />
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
