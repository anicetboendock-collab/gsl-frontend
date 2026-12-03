/**
 * Note GCL-SITE-2026-11-TRA (12 novembre 2026), section 5 : le service Cash-Flow Direct ouvre le 31 décembre 2027.
 * Tant qu'il n'est pas ouvert, aucun formulaire de demande de préfinancement ou d'affacturage n'est actif ; ce texte exact
 * est affiché à la place (même texte côté API : `dashboards.catalog.CASH_FLOW_DIRECT_CLOSED`).
 */
export const CFD_CLOSED_MESSAGE = "Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture.";
/** Même message tant qu'aucun avis ne peut partir (courriel non branché, voir `service-notices`). */
export const CFD_CLOSED_MESSAGE_SANS_AVIS = "Le service Cash-Flow Direct ouvrira le 31 décembre 2027.";
