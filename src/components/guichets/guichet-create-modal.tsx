"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createGuichetSchema, type CreateGuichetInput } from "@/modules/guichets/schemas";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea, FieldError, HelpText } from "@/components/ui/form-fields";

interface GuichetCreateModalProps {
  open: boolean;
  onClose: () => void;
}

/** Modale de création d'un guichet sectoriel (réutilisée par /admin/guichets et /admin/guichets/nouveau). */
export function GuichetCreateModal({ open, onClose }: GuichetCreateModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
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
      reset({ order: 0, isSensitive: false });
      await queryClient.invalidateQueries({ queryKey: ["admin", "guichets"] });
      onClose();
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
    <Modal
      open={open}
      onClose={onClose}
      title="Créer un guichet"
      description="Renseignez les informations du nouveau guichet sectoriel."
      size="lg"
      locked={submitting}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Annuler
          </Button>
          <Button type="submit" form="create-guichet-form" loading={submitting}>
            Créer le guichet
          </Button>
        </>
      }
    >
      <form id="create-guichet-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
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
      </form>
    </Modal>
  );
}
