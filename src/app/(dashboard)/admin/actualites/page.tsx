"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusCircle } from "lucide-react";
import { createArticleSchema, type CreateArticleInput } from "@/modules/articles/schemas";
import { apiClient, errorMessage } from "@/lib/api-client";
import { ARTICLE_STATUS_LABELS, statusInfo } from "@/lib/admin-programme";
import { useToast } from "@/components/ui/toast";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form-fields";
import { Badge } from "@/components/ui/badge";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { ConfirmModal, Field, FormError, QueryState } from "@/components/admin-programme/kit";

interface Article {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  status: string;
  category: string | null;
  tags: string[];
  publishedAt: string | null;
  createdAt: string;
  author: { fullName: string };
}

type ArticleFormInput = Omit<CreateArticleInput, "tags"> & { tags?: string };
type NextStatus = "PUBLISHED" | "ARCHIVED" | "MODERATION";

const STATUS_ACTIONS: Record<NextStatus, { title: string; description: string; confirm: string }> = {
  PUBLISHED: {
    title: "Publier cet article ?",
    description: "L'article devient visible par tous les visiteurs du site.",
    confirm: "Publier l'article",
  },
  MODERATION: {
    title: "Envoyer cet article en modération ?",
    description: "L'article est retiré de la diffusion le temps de sa relecture.",
    confirm: "Envoyer en modération",
  },
  ARCHIVED: {
    title: "Archiver cet article ?",
    description: "L'article n'est plus accessible sur le site public.",
    confirm: "Archiver l'article",
  },
};

export default function AdminActualitesPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ article: Article; status: NextStatus } | null>(null);

  const query = useQuery({
    queryKey: ["admin", "actualites"],
    queryFn: async () => {
      const res = await apiClient.get<Article[]>("/actualites?admin=true");
      return res.data ?? [];
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<ArticleFormInput>({
    resolver: zodResolver(createArticleSchema.omit({ tags: true, categoryId: true, coverImageDocumentId: true })),
  });

  function refetch() {
    void queryClient.invalidateQueries({ queryKey: ["admin", "actualites"] });
  }

  function openCreate() {
    reset({ title: "", excerpt: "", content: "", tags: "" });
    setSubmitError(null);
    setFormOpen(true);
  }

  async function onSubmit(values: ArticleFormInput) {
    setSubmitError(null);
    try {
      const tags = values.tags
        ? values.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : undefined;
      await apiClient.post("/actualites", {
        title: values.title,
        excerpt: values.excerpt || undefined,
        content: values.content,
        tags,
      });
      push({ title: "Article créé", description: "L'article a été enregistré en brouillon.", variant: "success" });
      reset();
      setFormOpen(false);
      refetch();
    } catch (error) {
      setSubmitError(errorMessage(error));
      push({ title: "Création impossible", description: errorMessage(error), variant: "error" });
    }
  }

  async function changeStatus(articleId: string, status: NextStatus) {
    setBusyId(articleId);
    try {
      await apiClient.post(`/actualites/${articleId}/status`, { status });
      push({ title: "Statut mis à jour", variant: "success" });
      setPending(null);
      refetch();
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusyId(null);
    }
  }

  const list = [...(query.data ?? [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const createButton = (
    <Button onClick={openCreate}>
      <PlusCircle className="h-4 w-4" />
      Créer un article
    </Button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Actualités</h1>
          <p className="mt-1 text-sm text-muted-foreground">Rédigez et modérez les articles publiés sur la plateforme.</p>
        </div>
        {createButton}
      </div>

      <MultiStepModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Nouvel article"
        description="L'article est créé en brouillon ; publiez-le ensuite depuis la liste."
        size="lg"
        submitLabel="Créer l'article"
        submitting={isSubmitting}
        onSubmit={() => handleSubmit(onSubmit)()}
        steps={[
          {
            id: "redaction",
            label: "Rédaction",
            validate: () => trigger(["title", "excerpt", "content"]),
            content: (
              <div className="space-y-5">
                <Field id="title" label="Titre" error={errors.title?.message}>
                  <Input id="title" {...register("title")} />
                </Field>
                <Field id="excerpt" label="Extrait (optionnel)" error={errors.excerpt?.message}>
                  <Textarea id="excerpt" rows={2} {...register("excerpt")} />
                </Field>
                <Field id="content" label="Contenu" error={errors.content?.message}>
                  <Textarea id="content" rows={10} {...register("content")} />
                </Field>
              </div>
            ),
          },
          {
            id: "classement",
            label: "Mots-clés",
            content: (
              <div className="space-y-5">
                <Field id="tags" label="Tags (séparés par des virgules, optionnel)">
                  <Input id="tags" placeholder="agriculture, innovation, formation" {...register("tags")} />
                </Field>
                <FormError message={submitError} />
              </div>
            ),
          },
        ]}
      />

      <ConfirmModal
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={() => (pending ? changeStatus(pending.article.id, pending.status) : undefined)}
        title={pending ? STATUS_ACTIONS[pending.status].title : ""}
        description={pending ? `« ${pending.article.title} » — ${STATUS_ACTIONS[pending.status].description}` : ""}
        confirmLabel={pending ? STATUS_ACTIONS[pending.status].confirm : "Confirmer"}
        danger={pending?.status === "ARCHIVED"}
      />

      <QueryState
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        isEmpty={list.length === 0}
        emptyTitle="Aucun article pour le moment"
        emptyDescription="Créez le premier article de la plateforme."
        emptyAction={createButton}
      >
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="w-full min-w-[820px] text-left text-sm table-stack">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Titre</th>
                  <th className="px-5 py-3 font-medium">Auteur</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                  <th className="px-5 py-3 font-medium">Créé le</th>
                  <th className="px-5 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {list.map((article) => {
                  const status = statusInfo(ARTICLE_STATUS_LABELS, article.status);
                  const busy = busyId === article.id;
                  return (
                    <tr key={article.id} className="transition-colors hover:bg-surface-muted/60">
                      <td data-primary className="px-5 py-4">
                        <p className="font-medium text-foreground">{article.title}</p>
                        {article.tags.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {article.tags.map((tag) => (
                              <Badge key={tag} tone="default">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td data-label="Auteur" className="px-5 py-4 text-muted-foreground">{article.author.fullName}</td>
                      <td data-label="Statut" className="px-5 py-4">
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                      <td data-label="Créé le" className="px-5 py-4 text-muted-foreground">
                        {new Date(article.createdAt).toLocaleDateString("fr-FR")}
                      </td>
                      <td data-label="Actions" className="px-5 py-4">
                        <div className="flex flex-wrap gap-2 max-sm:justify-end">
                          {article.status !== "PUBLISHED" && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => setPending({ article, status: "PUBLISHED" })}>
                              Publier
                            </Button>
                          )}
                          {article.status !== "MODERATION" && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => setPending({ article, status: "MODERATION" })}>
                              Envoyer en modération
                            </Button>
                          )}
                          {article.status !== "ARCHIVED" && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => setPending({ article, status: "ARCHIVED" })}>
                              Archiver
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </QueryState>
    </div>
  );
}
