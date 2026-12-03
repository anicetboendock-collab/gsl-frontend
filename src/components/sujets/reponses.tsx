"use client";

import { useSujetsReferentiels } from "@/components/sujets/use-sujets";
import type { QuestionLibelle } from "@/lib/sujets";
import { AnnexError } from "@/components/admin-programme/kit";

/**
 * Réponses d'une validation affichées par libellés : question (« 2. Comment y répondez-vous... ») et choix retenus
 * (« Oui, de façon fréquente »), d'après `questionnaire` des référentiels (`/sujets/referentiels`). Une clé inconnue
 * garde son nom ; les réponses vides ne sont pas affichées.
 */
function valeur(v: unknown, question: QuestionLibelle | undefined): string {
  const label = (x: unknown) => {
    if (x !== null && typeof x === "object") return Object.values(x as Record<string, unknown>).filter((y) => y !== "" && y !== null).join(", ");
    if (typeof x === "boolean") return x ? "Oui" : "Non";
    return question?.choix.find((c) => c.value === x)?.label ?? String(x);
  };
  return Array.isArray(v) ? v.map(label).join(" ; ") : label(v);
}

/** Les clés des réponses arrivent en camelCase (rendu de l'API) : « q12_autre » devient « q12Autre ». */
const camel = (cle: string) => cle.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());

export function ReponsesLibellees({ data }: { data: Record<string, unknown> | null | undefined }) {
  const referentiels = useSujetsReferentiels();
  const refs = referentiels.data;
  if (!data) return null;
  const questions = refs?.questionnaire ?? [];
  const parCle = new Map(questions.flatMap((q) => [[q.cle, q] as const, [camel(q.cle), q] as const]));
  const ordre = new Map(questions.flatMap((q, i) => [[q.cle, i] as const, [camel(q.cle), i] as const]));
  const entries = Object.entries(data)
    .filter(([, v]) => v !== "" && v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0))
    .sort(([a], [b]) => (ordre.get(a) ?? 999) - (ordre.get(b) ?? 999));
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">Aucune réponse.</p>;
  return (
    <>
      <AnnexError query={referentiels} message="Les libellés des questions n'ont pas pu être chargés." className="mb-2" />
      <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {entries.map(([k, v]) => {
          const question = parCle.get(k);
          return (
            <div key={k} className="contents">
              <dt className="font-medium text-foreground">{question?.libelle ?? k}</dt>
              <dd className="whitespace-pre-line break-words text-muted-foreground">{valeur(v, question)}</dd>
            </div>
          );
        })}
      </dl>
    </>
  );
}
