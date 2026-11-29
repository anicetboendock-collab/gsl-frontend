// Lot 1 (Sujets) : administration du catalogue et vérification ; /admin/sujets/suivi appartient au Lot 3b.
import { AdminValidation } from "@/components/sujets/admin";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminValidation id={id} />;
}
