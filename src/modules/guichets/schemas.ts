import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const createGuichetSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^GCL-[A-Z]{2,10}$/, "Le code doit suivre le format GCL-XXXX.")
    .openapi({ description: "Code unique du guichet, format GCL-XXXX (2 a 10 lettres majuscules).", example: "GCL-AGRI" }),
  name: z.string().trim().min(3).max(200),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug invalide (minuscules, chiffres, tirets).")
    .max(220)
    .openapi({ description: "Identifiant URL du guichet, utilise dans GET /guichets/{id}.", example: "agri-tech" }),
  description: z.string().trim().min(10).max(5000).openapi({
    description: "Presentation publique du guichet, affichee sur sa page dediee.",
  }),
  objectives: z.string().trim().max(3000).optional().openapi({
    description: "Objectifs sectoriels du guichet.",
  }),
  sector: z.string().trim().min(2).max(200).openapi({ example: "Agriculture" }),
  order: z.number().int().min(0).max(999).default(0).openapi({
    description: "Ordre d'affichage relatif entre guichets (croissant).",
  }),
  isSensitive: z.boolean().default(false).openapi({
    description: "GCL-DSEC (33.5) : si vrai, le guichet n'est jamais liste publiquement.",
  }),
});
export type CreateGuichetInput = z.infer<typeof createGuichetSchema>;

export const updateGuichetSchema = createGuichetSchema.partial().extend({
  status: z.enum(["DRAFT", "ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
});
export type UpdateGuichetInput = z.infer<typeof updateGuichetSchema>;

export const createSubGuichetSchema = z.object({
  name: z.string().trim().min(3).max(200),
  description: z.string().trim().max(3000).optional(),
});

export const createGuichetResourceSchema = z.object({
  title: z.string().trim().min(3).max(200),
  documentId: z.string().uuid().openapi({
    description: "UUID d'un document deja televerse via POST /documents.",
  }),
});
