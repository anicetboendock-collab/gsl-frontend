/**
 * Logique pure de l'encadrement (sans React) : validation d'une décision, avancement des accords
 * côté candidat, filtrage et comptage des demandes côté professeur / expert / centre.
 */

export type EndorsementDecision = "ACCEPTED" | "DECLINED";

/** Longueur minimale du motif d'un refus (le candidat doit comprendre pourquoi). */
export const DECLINE_REASON_MIN = 10;
export const REASON_MAX = 2000;

/** Erreur de saisie d'une décision, ou `null` si elle peut être envoyée. Un refus exige un motif. */
export function validateDecision(decision: EndorsementDecision | null, comment: string): string | null {
  if (!decision) return "Choisissez d'abord : accepter ou décliner.";
  const text = comment.trim();
  if (text.length > REASON_MAX) return `Le message ne peut pas dépasser ${REASON_MAX} caractères.`;
  if (decision === "DECLINED" && text.length < DECLINE_REASON_MIN) {
    return `Indiquez le motif du refus (au moins ${DECLINE_REASON_MIN} caractères) : le candidat le verra.`;
  }
  return null;
}

interface EndorsementLike {
  kind: "SUPERVISOR" | "RESEARCH_CENTER";
  status: string;
}

interface RequirementsLike {
  supervisorRequired: boolean;
  researchCenterRequired: boolean;
}

export interface EndorsementProgress {
  /** Accords exigés pour pouvoir soumettre. */
  required: number;
  /** Accords exigés déjà obtenus. */
  accepted: number;
  /** Demandes en attente de réponse (exigées ou non). */
  pending: number;
  /** Demandes refusées : le candidat doit choisir quelqu'un d'autre. */
  declined: number;
  /** Éléments exigés pas encore désignés. */
  missing: ("SUPERVISOR" | "RESEARCH_CENTER")[];
  /** Tous les accords exigés sont obtenus : la soumission n'est plus bloquée par l'encadrement. */
  complete: boolean;
}

/**
 * Avancement des accords. Sans `requirements` (non fournies par l'API), le centre est exigé et
 * l'encadreur l'est aussi par prudence. Une demande annulée n'est pas comptée.
 */
export function endorsementProgress(endorsements: EndorsementLike[], requirements?: RequirementsLike | null): EndorsementProgress {
  const needSupervisor = requirements ? requirements.supervisorRequired : true;
  const needCenter = requirements ? requirements.researchCenterRequired : true;
  const live = endorsements.filter((e) => e.status !== "CANCELLED");
  const byKind = (kind: EndorsementLike["kind"]) => live.find((e) => e.kind === kind);
  const required: EndorsementLike["kind"][] = [];
  if (needSupervisor) required.push("SUPERVISOR");
  if (needCenter) required.push("RESEARCH_CENTER");

  let accepted = 0;
  const missing: EndorsementProgress["missing"] = [];
  for (const kind of required) {
    const found = byKind(kind);
    if (!found || found.status === "DECLINED") missing.push(kind);
    if (found?.status === "ACCEPTED") accepted += 1;
  }
  return {
    required: required.length,
    accepted,
    pending: live.filter((e) => e.status === "PENDING").length,
    declined: live.filter((e) => e.status === "DECLINED").length,
    missing,
    complete: accepted === required.length,
  };
}

/** Phrase d'état pour le candidat, honnête sur ce qui reste à faire. */
export function progressSentence(progress: EndorsementProgress): string {
  if (progress.required === 0) return "Aucun accord n'est exigé pour cette candidature.";
  if (progress.complete) return "Tous les accords sont obtenus : vous pouvez soumettre votre candidature.";
  const parts = [`${progress.accepted} accord${progress.accepted > 1 ? "s" : ""} sur ${progress.required} obtenu${progress.accepted > 1 ? "s" : ""}`];
  if (progress.declined > 0) parts.push(`${progress.declined} refus à remplacer`);
  const waiting = progress.pending;
  if (waiting > 0) parts.push(`${waiting} réponse${waiting > 1 ? "s" : ""} attendue${waiting > 1 ? "s" : ""}`);
  if (progress.missing.length > 0 && progress.declined === 0) parts.push(`${progress.missing.length} à désigner`);
  return `${parts.join(" · ")}.`;
}

export type RequestFilter = "PENDING" | "ACCEPTED" | "DECLINED" | "ALL";

interface RequestLike {
  status: string;
  createdAt: string;
  application: { candidate: { fullName: string }; problem: { title: string } | null; guichet: { name: string } };
}

export function countByStatus(requests: { status: string }[]): Record<RequestFilter, number> {
  const counts: Record<RequestFilter, number> = { PENDING: 0, ACCEPTED: 0, DECLINED: 0, ALL: requests.length };
  for (const r of requests) {
    if (r.status === "PENDING" || r.status === "ACCEPTED" || r.status === "DECLINED") counts[r.status] += 1;
  }
  return counts;
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Filtre par état et par texte (candidat, sujet, guichet), les plus récentes d'abord. */
export function filterRequests<T extends RequestLike>(requests: T[], filter: RequestFilter, query: string): T[] {
  const q = normalize(query.trim());
  return requests
    .filter((r) => filter === "ALL" || r.status === filter)
    .filter((r) => {
      if (!q) return true;
      const haystack = normalize([r.application.candidate.fullName, r.application.problem?.title ?? "", r.application.guichet.name].join(" "));
      return haystack.includes(q);
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
