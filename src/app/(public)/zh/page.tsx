import { redirect } from "next/navigation";
import { EF_PATHS } from "@/lib/elle-fournit-public";

/** /zh : la seule rubrique en chinois est Elle Fournit (même principe que /en, redirigé vers le Guichet international). */
export default function Page() {
  redirect(EF_PATHS.zh.accueil);
}
