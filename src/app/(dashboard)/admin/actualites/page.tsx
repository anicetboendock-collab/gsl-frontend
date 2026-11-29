"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusCircle, X } from "lucide-react";
import { createArticleSchema, type CreateArticleInput } from "@/modules/articles/schemas";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea, FieldError } from "@/components/ui/form-fields";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";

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

type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

const ARTICLE_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  SUBMITTED: { label: "Soumis", tone: "primary" },
  MODERATION: { label: "En modération", tone: "accent" },
  PUBLISHED: { label: "Publié", tone: "success" },
  ARCHIVED: { label: "Archivé", tone: "muted" },
};

type ArticleFormInput = Omit<CreateArticleInput, "tags"> & { tags?: string };

export default function AdminActualitesPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: articles, isLoading } = useQuery({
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
    formState: { errors, isSubmitting },
  } = useForm<ArticleFormInput>({
    resolver: zodResolver(createArticleSchema.omit({ tags: true, categoryId: true, coverImageDocumentId: true })),
  });

  function refetch() {
    queryClient.invalidateQueries({ queryKey: ["admin", "actualites"] });
  }

  async function onSubmit(values: ArticleFormInput) {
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
      if (error instanceof ApiClientError) {
        push({ title: "Création impossible", description: error.message, variant: "error" });
      }
    }
  }

  async function changeStatus(articleId: string, status: "PUBLISHED" | "ARCHIVED" | "MODERATION") {
    setBusyId(articleId);
    try {
      await apiClient.post(`/actualites/${articleId}/status`, { status });
      push({ title: "Statut mis à jour", variant: "success" });
      refetch();
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({ title: "Action impossible", description: error.message, variant: "error" });
      }
    } finally {
      setBusyId(null);
    }
  }

  const list = [...(articles ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Actualités</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Rédigez et modérez les articles publiés sur la plateforme.
          </p>
        </div>
        <Button onClick={() => setFormOpen((v) => !v)}>
          {formOpen ? <X className="h-4 w-4" /> : <PlusCircle className="h-4 w-4" />}
          {formOpen ? "Fermer" : "Créer un article"}
        </Button>
      </div>

      {formOpen && (
        <Card>
          <CardHeader>
            <CardTitle>Nouvel article</CardTitle>
            <CardDescription>L&apos;article est créé en brouillon ; publiez-le ensuite depuis la liste.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
              <div>
                <Label htmlFor="title">Titre</Label>
                <Input id="title" {...register("title")} />
                <FieldError message={errors.title?.message} />
              </div>

              <div>
                <Label htmlFor="excerpt">Extrait (optionnel)</Label>
                <Textarea id="excerpt" rows={2} {...register("excerpt")} />
                <FieldError message={errors.excerpt?.message} />
              </div>

              <div>
                <Label htmlFor="content">Contenu</Label>
                <Textarea id="content" rows={10} {...register("content")} />
                <FieldError message={errors.content?.message} />
              </div>

              <div>
                <Label htmlFor="tags">Tags (séparés par des virgules, optionnel)</Label>
                <Input id="tags" placeholder="agriculture, innovation, formation" {...register("tags")} />
              </div>

              <div className="flex justify-end">
                <Button type="submit" loading={isSubmitting}>
                  Créer l&apos;article
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState title="Aucun article pour le moment" description="Créez le premier article de la plateforme." />
      ) : (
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
                  const status = ARTICLE_STATUS_LABELS[article.status] ?? {
                    label: article.status,
                    tone: "default" as const,
                  };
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
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => changeStatus(article.id, "PUBLISHED")}
                            >
                              Publier
                            </Button>
                          )}
                          {article.status !== "MODERATION" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => changeStatus(article.id, "MODERATION")}
                            >
                              Envoyer en modération
                            </Button>
                          )}
                          {article.status !== "ARCHIVED" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => changeStatus(article.id, "ARCHIVED")}
                            >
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
      )}
    </div>
  );
}
