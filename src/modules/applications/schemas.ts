import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const createApplicationSchema = z.object({
  guichetId: z.string().uuid().optional().openapi({
    description: "Guichet vise ; facultatif si problemId est fourni (le guichet est alors celui de la problematique).",
  }),
  problemId: z.string().uuid().optional().openapi({
    description: "Problematique publiee (PUBLISHED + PUBLIC) a laquelle le memoire repond ; absente pour une candidature libre.",
  }),
  motivation: z.string().trim().max(3000).optional().openapi({
    description: "Lettre de motivation ou message libre accompagnant la candidature.",
  }),
  formData: z.record(z.string(), z.unknown()).default({}).openapi({
    description:
      "Reponses au formulaire dynamique du guichet vise (voir GuichetDetail.applicationFormSchema). Structure libre, propre a chaque guichet.",
  }),
});
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;

export const updateApplicationDraftSchema = z.object({
  problemId: z.string().uuid().nullable().optional().openapi({
    description: "Problematique publiee du meme guichet ; null detache la problematique.",
  }),
  motivation: z.string().trim().max(3000).optional().openapi({
    description: "Lettre de motivation ou message libre accompagnant la candidature.",
  }),
  formData: z.record(z.string(), z.unknown()).optional().openapi({
    description: "Reponses au formulaire dynamique du guichet, remplace integralement la valeur existante si fourni.",
  }),
});

export const submitApplicationSchema = z.object({
  documentIds: z.array(z.string().uuid()).max(10).default([]).openapi({
    description:
      "UUID des documents deja televerses (via POST /documents) a joindre a la candidature ; doivent appartenir a l'appelant.",
  }),
});

export const reviewApplicationSchema = z.object({
  decision: z.enum(["UNDER_REVIEW", "INCOMPLETE", "VALIDATED", "REJECTED"]).openapi({
    description: "Nouveau statut de decision applique a la candidature.",
  }),
  decisionComment: z.string().trim().max(3000).optional().openapi({
    description: "Commentaire de decision, visible par le candidat.",
  }),
  score: z.number().int().min(0).max(100).optional().openapi({
    description: "Note sur 100, a la discretion de l'evaluateur.",
  }),
});
export type ReviewApplicationInput = z.infer<typeof reviewApplicationSchema>;
