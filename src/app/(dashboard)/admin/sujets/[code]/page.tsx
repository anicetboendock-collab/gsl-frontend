// Lot 1 (Sujets) : administration du catalogue et vérification ; /admin/sujets/suivi appartient au Lot 3b.
import { AdminFicheView } from "@/components/sujets/admin";

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <AdminFicheView code={decodeURIComponent(code)} />;
}
