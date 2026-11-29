import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const createArticleSchema = z.object({
  title: z.string().trim().min(5).max(220),
  excerpt: z.string().trim().max(400).optional().openapi({
    description: "Resume court affiche dans les listes d'articles. Si omis, aucun resume n'est affiche.",
  }),
  content: z.string().trim().min(20).max(50000).openapi({
    description: "Corps de l'article.",
  }),
  categoryId: z.string().uuid().optional(),
  tags: z.array(z.string().trim().max(50)).max(15).optional().openapi({
    description: "Mots-cles libres associes a l'article.",
  }),
  coverImageDocumentId: z.string().uuid().optional().openapi({
    description: "UUID d'un document (image) deja televerse via POST /documents, utilise comme visuel de couverture.",
  }),
});
export type CreateArticleInput = z.infer<typeof createArticleSchema>;

export const updateArticleSchema = createArticleSchema.partial();

export const articleStatusSchema = z.object({
  status: z.enum(["DRAFT", "SUBMITTED", "MODERATION", "PUBLISHED", "ARCHIVED"]).openapi({
    description: "Nouveau statut cible de l'article.",
  }),
});
