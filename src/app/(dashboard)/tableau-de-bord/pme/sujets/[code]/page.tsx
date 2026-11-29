"use client";

import { useParams } from "next/navigation";
import { SujetMpmeDetailView } from "@/components/sujets-mpme/sujet-detail";

export default function SujetMpmePage() {
  const { code } = useParams<{ code: string }>();
  return <SujetMpmeDetailView code={decodeURIComponent(code)} />;
}
