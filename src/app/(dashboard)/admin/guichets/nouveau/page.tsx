"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft } from "lucide-react";
import { createGuichetSchema, type CreateGuichetInput } from "@/modules/guichets/schemas";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea, FieldError, HelpText } from "@/components/ui/form-fields";

export default function NouveauGuichetPage() {
  const router = useRouter();
  const { push } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateGuichetInput>({
    resolver: zodResolver(createGuichetSchema),
    defaultValues: { order: 0, isSensitive: false },
  });

  async function onSubmit(values: CreateGuichetInput) {
    setSubmitting(true);
    try {
      const res = await apiClient.post<{ id: string }>("/guichets", values);
      push({ title: "Guichet créé", variant: "success" });
      if (res.data?.id) router.push(`/admin/guichets/${res.data.id}`);
      else router.push("/admin/guichets");
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({ title: "Création impossible", description: error.message, variant: "error" });
      }
    } finally {
      setSubmitting(false);
    }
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
          <CardTitle>Créer un guichet</CardTitle>
          <CardDescription>Renseignez les informations du nouveau guichet sectoriel.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="code">Code</Label>
                <Input id="code" placeholder="GCL-AGRI" {...register("code")} />
                <FieldError message={errors.code?.message} />
                <HelpText>Format : GCL- suivi de 2 à 10 lettres majuscules.</HelpText>
              </div>
              <div>
                <Label htmlFor="slug">Slug</Label>
                <Input id="slug" placeholder="agro-industrie" {...register("slug")} />
                <FieldError message={errors.slug?.message} />
                <HelpText>Minuscules, chiffres et tirets uniquement.</HelpText>
              </div>
            </div>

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

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="order">Ordre d&apos;affichage</Label>
                <Input id="order" type="number" {...register("order", { valueAsNumber: true })} />
                <FieldError message={errors.order?.message} />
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
              <Link href="/admin/guichets">
                <Button type="button" variant="outline">
                  Annuler
                </Button>
              </Link>
              <Button type="submit" loading={submitting}>
                Créer le guichet
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
