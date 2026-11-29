// Lot 1 (Sujets) : rubrique du donneur d'ordre ou de l'institution ; logique dans src/components/sujets/.
import { MaProposition } from "@/components/sujets/espace";

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <MaProposition code={decodeURIComponent(code)} base="/tableau-de-bord/donneur-ordre/sujets" />;
}
