"use client";

import { useParams } from "next/navigation";
import { FollowUpParticipantDetail } from "@/components/followup/participant-pages";

export default function SuiviDetailPage() {
  const params = useParams<{ id: string }>();
  return <FollowUpParticipantDetail id={params.id} space="centre-recherche" />;
}
