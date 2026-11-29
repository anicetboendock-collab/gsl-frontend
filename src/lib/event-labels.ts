import type { EventAudience } from "@/lib/server-api";

/** Rendez-vous du Programme (fiche B10, « Nos rendez-vous »). */
export const EVENT_TYPE_LABELS: Record<string, string> = {
  LANCEMENT: "Lancement",
  CAMPUS_TOUR: "Campus Tour",
  JOURNEE_FOURNISSEURS: "Journées fournisseurs",
  JURY_SPECIAL: "Sessions du Jury Spécial",
  BOOTCAMP: "Bootcamps",
  ATELIER: "Ateliers contenu local",
  CONFERENCE_SANTE: "Conférence Nationale du Financement Participatif de la Recherche en Santé",
  LOCAL_CONTENT_SHARE_AWARD: "Local Content Share Award — Trophées du Contenu Local",
  CAP_CONTENU_LOCAL: "Cap Contenu Local",
  AUTRE: "Événement",
};

/** Filtre « par public » de l'agenda (note d'integration de la fiche B10). */
export const AUDIENCE_LABELS: Record<EventAudience, string> = {
  ETUDIANTS: "Étudiants",
  PME: "MPME",
  ENTREPRISES: "Entreprises",
};
