"use client";

import { useParams } from "next/navigation";
import { EndorsementRequestDetail } from "@/components/supervision/endorsement-requests";

export default function CentreDemandeDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <EndorsementRequestDetail id={id} basePath="/centre-recherche/demandes" />;
}
