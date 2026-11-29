"use client";

import { useParams } from "next/navigation";
import { ReviewDossierView } from "@/components/kyu/review/dossier-view";

export default function KyuReviewDossierPage() {
  const { id } = useParams<{ id: string }>();
  return <ReviewDossierView id={id} />;
}
