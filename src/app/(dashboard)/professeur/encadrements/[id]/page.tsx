"use client";

import { useParams } from "next/navigation";
import { EndorsementRequestDetail } from "@/components/supervision/endorsement-requests";

export default function ProfesseurEncadrementDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <EndorsementRequestDetail id={id} basePath="/professeur/encadrements" />;
}
