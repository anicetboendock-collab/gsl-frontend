"use client";

import { useParams } from "next/navigation";
import { CandidatureMpme } from "@/components/sujets-mpme/candidature";

export default function CandidaterPage() {
  const { code } = useParams<{ code: string }>();
  return <CandidatureMpme code={decodeURIComponent(code)} />;
}
