// Lot 1 (Sujets) : rubrique du donneur d'ordre ou de l'institution ; logique dans src/components/sujets/.
import { ValidationForm } from "@/components/sujets/validation-form";

export default async function Page({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ type?: string }> }) {
  const { code } = await params;
  const { type } = await searchParams;
  return <ValidationForm key={`${code}-${type ?? ""}`} code={decodeURIComponent(code)} base="/tableau-de-bord/donneur-ordre/sujets" institution={type === "INSTITUTIONNELLE"} />;
}
