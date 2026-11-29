// Lot 1 (Sujets) : rubrique du donneur d'ordre ou de l'institution ; logique dans src/components/sujets/.
import { MaValidation } from "@/components/sujets/espace";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MaValidation id={decodeURIComponent(id)} base="/tableau-de-bord/donneur-ordre/sujets" />;
}
