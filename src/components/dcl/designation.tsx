"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ApiClientError } from "@/lib/api-client";
import { DCL_BASE, TRADITIONS, TRADITION_META, fmtDateTime, type EgliseResume, type Tradition } from "@/lib/dcl";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form-fields";
import { Block, ErrorNote, Field, Loading, PageTitle, useDcl, useDclAction } from "@/components/dcl/ui";

/**
 * Prix du Bon Berger : désignation du responsable religieux par le fidèle (note GCL-SITE-2026-11-COR 4.3 ; TDR du Prix,
 * section 5.3) et lecture des témoignages par le Comité du Prix. Toutes les règles (fidèle confirmé, une seule fois,
 * responsable de la communauté qui a confirmé le fidèle, trois réponses, clôture le 30 juillet 2027 à 23 h 59, heure de
 * Kinshasa) sont contrôlées par le serveur ; l'écran ne fait que les refléter.
 */
interface DesignationState {
  edition: number;
  ouverte: boolean;
  cloture: string;
  questions: string[];
  peutDesigner: boolean;
  motif: string | null;
  dejaDesigne: boolean;
  designeeLe: string | null;
  eglise: EgliseResume | null;
  responsables: { id: string; nom: string }[];
}

const CONFIDENTIALITE =
  "Votre désignation est confidentielle : votre responsable ne sait pas qui l'a désigné ni ce que vous avez écrit. Chaque fidèle ne désigne qu'une fois.";

export function DesignationForm() {
  const q = useDcl<DesignationState>("/dcl/moi/designation-bon-berger");
  const action = useDclAction<{ responsableId: string; reponses: string[] }>("post", "/dcl/moi/designation-bon-berger", "Désignation enregistrée. Merci.");
  const [choix, setChoix] = useState("");
  const [reponses, setReponses] = useState(["", "", ""]);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const d = q.data;
  const seul = d.responsables.length === 1 ? d.responsables[0] : undefined;
  const responsableId = choix || seul?.id || "";
  const complete = !!responsableId && reponses.every((r) => r.trim());

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!complete) return;
    action.mutate({ responsableId, reponses: reponses.map((r) => r.trim()) });
  }

  return (
    <div className="min-w-0 max-w-3xl space-y-6">
      <PageTitle
        title="Désigner mon responsable religieux"
        lead={`Prix du Bon Berger ${d.edition} · désignations ouvertes jusqu'au ${fmtDateTime(d.cloture)} (heure de Kinshasa)`}
      />
      {d.dejaDesigne ? (
        <Block title="Votre désignation est enregistrée">
          <p data-testid="designation-faite">
            Vous avez désigné votre responsable religieux le {fmtDateTime(d.designeeLe)}. Chaque fidèle ne désigne qu&apos;une fois.
          </p>
          <p className="text-muted-foreground">Le Programme peut vous rappeler pour confirmer que vous l&apos;avez faite librement.</p>
        </Block>
      ) : !d.peutDesigner ? (
        <Block title="Désignation non disponible">
          <p role="status" data-testid="designation-motif">
            {d.motif}
          </p>
          {!d.eglise && d.ouverte && (
            <p className="text-muted-foreground">
              La confirmation intervient au dépôt de votre projet, avec le code de votre communauté.{" "}
              <Link href={`${DCL_BASE}/espace/projet/nouveau`} className="text-primary hover:underline">
                Soumettre mon projet
              </Link>
            </p>
          )}
        </Block>
      ) : (
        <form onSubmit={submit} className="space-y-6" aria-label="Désignation du responsable religieux">
          <Block title={d.eglise ? `${d.eglise.nom} (${d.eglise.ville})` : "Ma communauté"} description="Communauté qui vous a confirmé.">
            {seul ? (
              <p>
                Responsable religieux : <strong data-testid="responsable-propose">{seul.nom}</strong>
              </p>
            ) : (
              <Field label="Responsable religieux" htmlFor="designation-responsable">
                <Select id="designation-responsable" required value={choix} onChange={(e) => setChoix(e.target.value)}>
                  <option value="">Choisir</option>
                  {d.responsables.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nom}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </Block>
          {d.questions.map((question, i) => (
            <Field key={question} label={`${i + 1}. ${question}`} htmlFor={`designation-q${i + 1}`}>
              <Textarea
                id={`designation-q${i + 1}`}
                required
                maxLength={2000}
                rows={4}
                value={reponses[i]}
                onChange={(e) => setReponses(reponses.map((r, j) => (j === i ? e.target.value : r)))}
              />
            </Field>
          ))}
          <p className="text-sm text-muted-foreground">Les trois réponses sont obligatoires. {CONFIDENTIALITE}</p>
          <Button type="submit" disabled={!complete || action.isPending}>
            Envoyer ma désignation
          </Button>
        </form>
      )}
    </div>
  );
}

interface Temoignages {
  edition: number;
  cloture: string | null;
  ouverte: boolean;
  questions: string[];
  communautes: {
    eglise: EgliseResume;
    responsable: string;
    nombre: number;
    fidelesConfirmes: number;
    temoignages: { designeeLe: string; reponses: { question: string; reponse: string }[] }[];
  }[];
}

export function TemoignagesComite() {
  const [tradition, setTradition] = useState<Tradition | "">("");
  const q = useDcl<Temoignages>(`/dcl/prix-bon-berger/2027/temoignages${tradition ? `?tradition=${tradition}` : ""}`);
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle
        title="Témoignages des fidèles"
        lead="Désignations du responsable religieux par ses fidèles (Prix du Bon Berger 2027), sans l'identité de leurs auteurs. Réservé au Comité du Prix ; chaque lecture est journalisée."
      />
      <Select aria-label="Volet" className="max-w-xs" value={tradition} onChange={(e) => setTradition(e.target.value as Tradition | "")}>
        <option value="">Tous les volets</option>
        {TRADITIONS.map((t) => (
          <option key={t} value={t}>
            {TRADITION_META[t].sousEntree}
          </option>
        ))}
      </Select>
      {q.isLoading && <Loading />}
      {q.error instanceof ApiClientError && q.error.status === 403 && q.error.code !== "MFA_REQUIRED" ? (
        <p className="text-sm text-muted-foreground">Cette rubrique est réservée au Comité du Prix.</p>
      ) : (
        <ErrorNote error={q.error} />
      )}
      {q.data && (
        <>
          <p className="text-sm text-muted-foreground">
            {q.data.ouverte ? `Désignations ouvertes jusqu'au ${fmtDateTime(q.data.cloture)}.` : "Désignations closes."}
          </p>
          {q.data.communautes.length === 0 && <p className="text-sm text-muted-foreground">Aucune désignation.</p>}
          {q.data.communautes.map((c) => (
            <Block
              key={`${c.eglise.id}-${c.responsable}`}
              title={`${c.eglise.nom} (${c.eglise.ville}) · ${c.eglise.sousEntree}`}
              description={`Responsable désigné : ${c.responsable} · ${c.nombre} désignation(s) · ${c.fidelesConfirmes} fidèle(s) confirmé(s)`}
            >
              <ol className="space-y-4">
                {c.temoignages.map((t, i) => (
                  <li key={i} className="rounded-lg border border-border p-3">
                    <p className="text-xs text-muted-foreground">Témoignage {i + 1} · {fmtDateTime(t.designeeLe)}</p>
                    <dl className="mt-2 space-y-2">
                      {t.reponses.map((r) => (
                        <div key={r.question}>
                          <dt className="font-medium">{r.question}</dt>
                          <dd className="whitespace-pre-line text-foreground/85">{r.reponse}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ol>
            </Block>
          ))}
        </>
      )}
    </div>
  );
}
