"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea, FieldError } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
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

export default function EditGuichetPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { push } = useToast();

  const queryKey = ["admin", "guichets", params.id] as const;
  const { data: guichet, isLoading } = useQuery({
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
    formState: { errors, isSubmitting },
  } = useForm<EditGuichetInput>({ resolver: zodResolver(editGuichetSchema) });

  useEffect(() => {
    if (guichet) {
      reset({
        name: guichet.name,
        description: guichet.description,
        objectives: guichet.objectives ?? undefined,
        sector: guichet.sector,
        order: guichet.order,
        isSensitive: guichet.isSensitive,
        status: guichet.status,
      });
    }
  }, [guichet, reset]);

  async function onSubmit(values: EditGuichetInput) {
    try {
      await apiClient.patch(`/guichets/${params.id}`, values);
      push({ title: "Guichet mis à jour", variant: "success" });
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({ title: "Mise à jour impossible", description: error.message, variant: "error" });
      }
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

  if (!guichet) {
    return <p className="text-sm text-muted-foreground">Guichet introuvable.</p>;
  }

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
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div>
              <Label htmlFor="name">Nom</Label>
              <Input id="name" {...register("name")} />
              <FieldError message={errors.name?.message} />
            </div>

            <div>
              <Label htmlFor="sector">Secteur</Label>
              <Input id="sector" {...register("sector")} />
              <FieldError message={errors.sector?.message} />
            </div>

            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" rows={5} {...register("description")} />
              <FieldError message={errors.description?.message} />
            </div>

            <div>
              <Label htmlFor="objectives">Objectifs (optionnel)</Label>
              <Textarea id="objectives" rows={4} {...register("objectives")} />
              <FieldError message={errors.objectives?.message} />
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <Label htmlFor="order">Ordre d&apos;affichage</Label>
                <Input id="order" type="number" {...register("order", { valueAsNumber: true })} />
                <FieldError message={errors.order?.message} />
              </div>
              <div>
                <Label htmlFor="status">Statut</Label>
                <Select id="status" {...register("status")}>
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-center gap-2 pt-7">
                <input
                  id="isSensitive"
                  type="checkbox"
                  className="focus-ring h-4 w-4 rounded border-border"
                  {...register("isSensitive")}
                />
                <Label htmlFor="isSensitive" className="mb-0 cursor-pointer">
                  Guichet sensible
                </Label>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button type="submit" loading={isSubmitting}>
                Enregistrer les modifications
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <GuichetPublicContentAdmin guichetId={guichet.id} queryKey={queryKey} />

      <GuichetResourcesAdmin guichetId={guichet.id} resources={guichet.resources} queryKey={queryKey} />
    </div>
  );
}
