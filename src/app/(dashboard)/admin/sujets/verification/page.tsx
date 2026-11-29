// Lot 1 (Sujets) : administration du catalogue et vérification ; /admin/sujets/suivi appartient au Lot 3b.
import { Suspense } from "react";
import { AdminVerification } from "@/components/sujets/admin";

export default function Page() {
  return (
    <Suspense>
      <AdminVerification />
    </Suspense>
  );
}
