"use client";

import { PageHeader } from "@/components/arbitrage/badges";
import { MesSujetsMpme } from "@/components/sujets-mpme/mes-sujets";

export default function MesSujetsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Mes sujets" description="Vos déclarations de capacité, vos candidatures comme porteur, vos invitations de binôme, et vos validations." />
      <MesSujetsMpme />
    </div>
  );
}
