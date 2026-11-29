// Lot 1 (Sujets) : administration du catalogue et vérification ; /admin/sujets/suivi appartient au Lot 3b.
import { AdminProposition } from "@/components/sujets/admin";

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <AdminProposition code={decodeURIComponent(code)} />;
}
