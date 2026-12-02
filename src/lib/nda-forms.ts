import { z } from "zod";

/**
 * Contrôle d'interface d'une nouvelle version de l'accord de confidentialité. Le schéma ne transforme rien : le texte
 * envoyé est celui saisi.
 */
export const NDA_TITLE_MIN = 5;
export const NDA_BODY_MIN = 50;

const atLeast = (min: number, message: string) => z.string().refine((value) => value.trim().length >= min, message);

export const ndaTextSchema = z.object({
  title: atLeast(NDA_TITLE_MIN, `Le titre doit comporter au moins ${NDA_TITLE_MIN} caractères.`),
  body: atLeast(NDA_BODY_MIN, `Le texte de l'accord doit comporter au moins ${NDA_BODY_MIN} caractères.`),
});
