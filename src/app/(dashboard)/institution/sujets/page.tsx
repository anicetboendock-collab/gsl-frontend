// Lot 1 (Sujets) : rubrique du donneur d'ordre ou de l'institution ; logique dans src/components/sujets/.
import { SujetsAValider } from "@/components/sujets/sujets-a-valider";

export default function Page() {
  return <SujetsAValider base="/institution/sujets" mode="institution" />;
}
