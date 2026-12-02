"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { GuichetCreateModal } from "@/components/guichets/guichet-create-modal";

export default function NouveauGuichetPage() {
  const router = useRouter();

  return (
    <div className="max-w-2xl space-y-6">
      <Link
        href="/admin/guichets"
        className="focus-ring inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Retour aux guichets
      </Link>
      <GuichetCreateModal open={true} onClose={() => router.push("/admin/guichets")} />
    </div>
  );
}
