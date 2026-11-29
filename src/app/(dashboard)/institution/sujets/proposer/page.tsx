// Lot 1 (Sujets) : rubrique du donneur d'ordre ou de l'institution ; logique dans src/components/sujets/.
import { ProposerSujet } from "@/components/sujets/proposer-sujet";

export default function Page() {
  return <ProposerSujet base="/institution/sujets" />;
}
