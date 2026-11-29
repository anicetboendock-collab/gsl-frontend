import type { EcouteChannel, EcouteStatus, EcouteTime } from "@/lib/ecoute";

export interface TeamRequest {
  id: string;
  reference: string;
  requesterName: string | null;
  space: string;
  purpose: "SELF" | "ADVICE";
  channel: EcouteChannel;
  preferredTime: EcouteTime;
  contact: string;
  status: EcouteStatus;
  theme: string | null;
  assignedTo: { id: string; fullName: string | null } | null;
  overdue: boolean;
  createdAt: string;
  takenInChargeAt: string | null;
  closedAt: string | null;
}

export interface OrientationResource {
  id: string;
  province: string;
  city: string;
  name: string;
  kind: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  active: boolean;
  referralsCount: number | null;
}

export interface TeamRequestDetail extends TeamRequest {
  requester: { full_name?: string; email?: string; phone?: string; fullName?: string };
  message: string;
  callbacks: { id: string; outcome: string; note: string; by: string | null; createdAt: string }[];
  notes: { id: string; kind: "INTERVIEW" | "PLAN"; content: string; author: string | null; createdAt: string }[];
  referrals: { id: string; resource: OrientationResource; note: string; by: string | null; createdAt: string }[];
}
