import { Suspense } from "react";
import { AdminBinomeList } from "@/components/technologies/coresearch-admin";

/** Binômes Co-Research du Guichet international : constitution, suivi des cinq étapes, paramètres. */
export default function AdminBinomesPage() {
  return (
    <Suspense>
      <AdminBinomeList />
    </Suspense>
  );
}
