/** Collège des Parrains institutionnels (dossier v7.5, p. 139-140, 151-152, 158-159). */
import type { InstitutionDashboardData } from "@/components/dashboard/institution-indicators";

export const COLLEGE_DOC_LABELS: Record<string, string> = {
  AGENDA: "Ordre du jour",
  MINUTES: "Compte rendu",
  OPINION: "Avis du Collège",
  BOARD_REPLY: "Réponse écrite du Conseil d'Administration",
  CHARTER: "Charte et textes du Collège",
  ACTIVITY_REPORT: "Rapport d'activité",
};
export const MANDATE_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Mandat en cours",
  READ_ONLY: "Fin de mandat : lecture seule",
  ARCHIVED: "Archivé",
};
export const EXPENSE_STATUS_LABELS: Record<string, string> = {
  SUBMITTED: "Soumis",
  APPROVED: "Approuvé",
  REIMBURSED: "Remboursé",
  REJECTED: "Refusé",
};

export interface ParrainMandate {
  id: string;
  title: string;
  fullName: string;
  email: string;
  designationDate: string;
  startDate: string;
  endDate: string;
  fronts: string[];
  status: string;
  acceptanceSignedAt: string | null;
}
export interface CollegeMeeting {
  id: string;
  title: string;
  startsAt: string;
  location: string;
}
export interface CollegeDocument {
  id: string;
  kind: string;
  title: string;
  meetingId: string | null;
  fileName: string;
  sizeBytes: number;
  publishedAt: string;
}
export interface ParrainDashboard {
  mandate: ParrainMandate;
  archived: boolean;
  readOnly?: boolean;
  nextMeeting?: CollegeMeeting | null;
  lastBoardReplyAt?: string | null;
  declarationDueOn?: string;
  indicators?: InstitutionDashboardData["national"];
}

export async function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
