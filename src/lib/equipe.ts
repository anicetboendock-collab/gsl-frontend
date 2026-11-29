/**
 * Page Gouvernance (demande du client du 19 novembre 2026) : fiches « Le Conseil d'Administration » et « Rencontrer notre
 * équipe » (API /api/v1/equipe, backend/equipe). Nom, photo et présentation ne sont publiés qu'avec l'accord écrit de la
 * personne (case cochée et date) ; sinon seul l'intitulé de la fonction est affiché. Aucun numéro de téléphone ni aucune
 * adresse électronique personnelle ; seul contact : contact@generationcontenulocal.cd.
 */

export type EquipeSection = "CONSEIL" | "EQUIPE";

export interface EquipePersonne {
  nom: string;
  presentation: string;
  photoUrl: string | null;
}

export interface EquipeFichePublique {
  id: string;
  fonction: string;
  personne: EquipePersonne | null;
}

export interface EquipeGroupe {
  titre: string;
  fiches: EquipeFichePublique[];
}

export interface EquipePage {
  conseil: EquipeGroupe[];
  equipe: EquipeGroupe[];
  contact: string;
}

export interface EquipeFicheAdmin {
  id: string;
  section: EquipeSection;
  sectionLabel: string;
  groupe: string;
  fonction: string;
  nom: string;
  presentation: string;
  accordEcritRecu: boolean;
  accordEcritDate: string | null;
  estVisible: boolean;
  ordre: number;
  personnePubliee: boolean;
  photo: { nomFichier: string; tailleOctets: number; utilisable: boolean; publiee: boolean } | null;
  updatedAt: string;
}

export interface EquipeAdminList {
  items: EquipeFicheAdmin[];
  sections: { value: EquipeSection; label: string }[];
  groupes: Record<EquipeSection, string[]>;
  contact: string;
}

export const EQUIPE_CONTACT = "contact@generationcontenulocal.cd";

export type EquipeRun =
  | { kind: "cartes"; fiches: EquipeFichePublique[] }
  | { kind: "intitules"; fonctions: string[] };

/**
 * Découpe d'un groupe dans l'ordre fixé par l'administration : suites de fiches avec accord (cartes : photo, nom,
 * fonction, présentation) et suites d'intitulés seuls (fiches sans nom publiable). Un intitulé déjà affiché dans le groupe
 * n'est pas répété (plusieurs membres du Conseil sans nom transmis : un seul intitulé). Jamais de fiche vide.
 */
export function equipeRuns(groupe: EquipeGroupe): EquipeRun[] {
  const runs: EquipeRun[] = [];
  const seen = new Set<string>();
  for (const fiche of groupe.fiches) {
    const last = runs[runs.length - 1];
    if (fiche.personne) {
      if (last?.kind === "cartes") last.fiches.push(fiche);
      else runs.push({ kind: "cartes", fiches: [fiche] });
    } else if (!seen.has(fiche.fonction)) {
      seen.add(fiche.fonction);
      if (last?.kind === "intitules") last.fonctions.push(fiche.fonction);
      else runs.push({ kind: "intitules", fonctions: [fiche.fonction] });
    }
  }
  return runs;
}
