import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const createProblemSchema = z.object({
  guichetId: z.string().uuid(),
  title: z.string().trim().min(5).max(220),
  description: z.string().trim().min(20).max(5000).openapi({
    description: "Description generale de la problematique.",
  }),
  challenge: z.string().trim().min(20).max(5000).openapi({
    description: "Defi technique ou metier a resoudre, formule a l'attention des candidats.",
  }),
  constraints: z.string().trim().max(3000).optional().openapi({
    description: "Contraintes techniques, reglementaires ou logistiques a respecter.",
  }),
  requiredSkills: z.array(z.string().trim().max(100)).max(30).optional().openapi({
    description: "Competences requises pour traiter la problematique.",
  }),
  deliverables: z.string().trim().max(3000).optional().openapi({
    description: "Livrables attendus.",
  }),
  location: z.string().trim().max(200).optional().openapi({
    description: "Localisation geographique concernee, si pertinente.",
  }),
  budgetIndicative: z.number().positive().max(100_000_000).optional().openapi({
    description: "Budget indicatif (montant numerique ; devise non typee par l'API).",
  }),
  deadline: z.string().datetime().optional().openapi({
    description: "Date limite de traitement souhaitee.",
  }),
  confidentiality: z.enum(["PUBLIC", "RESTRICTED", "CONFIDENTIAL"]).default("PUBLIC").openapi({
    description: "Niveau de confidentialite. PUBLIC : visible sur le portail public une fois PUBLISHED.",
  }),
  isAnonymous: z.boolean().default(false).openapi({
    description:
      "Publier sans le nom de l'entreprise : l'entreprise reste identifiee aupres du Programme, son nom n'est jamais affiche (« Entreprise confidentielle »).",
  }),
  isPublicInstitution: z.boolean().default(false).openapi({
    description:
      "Case « institution publique » de la fiche FE-GCL-DONNEUR-ORDRES-2026 (ministere, regulateur, organisme ou entreprise publics). Toujours vraie pour un compte INSTITUTION.",
  }),
  documentIds: z.array(z.string().uuid()).max(10).default([]).openapi({
    description: "UUID des documents deja televerses (via POST /documents) a joindre a la problematique.",
  }),
});
export type CreateProblemInput = z.infer<typeof createProblemSchema>;

export const reviewProblemSchema = z.object({
  decision: z.enum(["UNDER_REVIEW", "PUBLISHED", "REJECTED", "CLOSED"]).openapi({
    description: "Nouveau statut de decision applique a la problematique.",
  }),
  comment: z.string().trim().max(2000).optional().openapi({
    description: "Commentaire de decision.",
  }),
});
export type ReviewProblemInput = z.infer<typeof reviewProblemSchema>;
