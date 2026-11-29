"use client";

import { PageHeader } from "@/components/arbitrage/badges";
import { ProfilCapaciteForm } from "@/components/sujets-mpme/profil-form";

export default function ProfilCapacitePage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Services et compétences" description="Ce que votre entreprise sait faire, où elle intervient : les sujets vous sont proposés en conséquence." />
      <ProfilCapaciteForm />
    </div>
  );
}
