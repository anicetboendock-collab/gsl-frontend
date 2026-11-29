"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CampagneDetail } from "@/components/sujets-suivi/campagnes";

export default function CampagnePage() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="min-w-0 space-y-6">
      <Link
        href="/admin/sujets/suivi/campagnes"
        className="focus-ring inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Campagnes
      </Link>
      <CampagneDetail id={id} />
    </div>
  );
}
