"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiClientError } from "@/lib/api-client";
import { DCL_BASE, TRADITIONS, TRADITION_META, fmtDateTime, type EgliseResume, type Tradition } from "@/lib/dcl";
import { designationErrors, type Errors } from "@/lib/dcl-forms";
import { Button } from "@/components/ui/button";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { run } from "@/components/dcl/modals";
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

function DesignationModal({ d, open, onClose }: { d: DesignationState; open: boolean; onClose: () => void }) {
  const action = useDclAction<{ responsableId: string; reponses: string[] }>("post", "/dcl/moi/designation-bon-berger", "Désignation enregistrée. Merci.");
  const [choix, setChoix] = useState("");
  const [reponses, setReponses] = useState(["", "", ""]);
  const [errors, setErrors] = useState<Errors>({});
  const seul = d.responsables.length === 1 ? d.responsables[0] : undefined;
  const responsableId = choix || seul?.id || "";
  const nom = d.responsables.find((r) => r.id === responsableId)?.nom ?? "-";

  const validate = () => {
    const found = designationErrors(responsableId, reponses);
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  async function submit() {
    if (!validate()) return;
    if (await run(action, { responsableId, reponses: reponses.map((r) => r.trim()) })) onClose();
  }

  const answers = (
    <div role="form" aria-label="Désignation du responsable religieux" className="space-y-5">
      <Block title={d.eglise ? `${d.eglise.nom} (${d.eglise.ville})` : "Ma communauté"} description="Communauté qui vous a confirmé.">
        {seul ? (
          <p>
            Responsable religieux : <strong data-testid="responsable-propose">{seul.nom}</strong>
          </p>
        ) : (
          <Field label="Responsable religieux" htmlFor="designation-responsable" error={errors.responsableId}>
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
        <Field key={question} label={`${i + 1}. ${question}`} htmlFor={`designation-q${i + 1}`} error={errors[`q${i}`]}>
          <Textarea
            id={`designation-q${i + 1}`}
            required
            maxLength={2000}
            rows={4}
            aria-invalid={errors[`q${i}`] ? true : undefined}
            value={reponses[i]}
            onChange={(e) => setReponses(reponses.map((r, j) => (j === i ? e.target.value : r)))}
          />
        </Field>
      ))}
      <p className="text-sm text-muted-foreground">Les trois réponses sont obligatoires. {CONFIDENTIALITE}</p>
    </div>
  );

  const confirmation = (
    <div className="space-y-4 text-sm">
      <p>
        Responsable désigné : <strong>{nom}</strong>.
      </p>
      <dl className="space-y-2">
        {d.questions.map((question, i) => (
          <div key={question}>
            <dt className="font-medium">{question}</dt>
            <dd className="whitespace-pre-line text-foreground/85">{reponses[i]}</dd>
          </div>
        ))}
      </dl>
      <p className="rounded-lg bg-warning/10 p-3">Envoi définitif : chaque fidèle ne désigne qu&apos;une fois.</p>
      <ErrorNote error={action.error} />
    </div>
  );

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      title="Ma désignation"
      size="lg"
      submitLabel="Envoyer ma désignation"
      submitting={action.isPending}
      onSubmit={submit}
      steps={[
        { id: "reponses", label: "Mes réponses", validate, content: answers },
        { id: "confirmation", label: "Confirmation", content: confirmation },
      ]}
    />
  );
}

export function DesignationForm() {
  const q = useDcl<DesignationState>("/dcl/moi/designation-bon-berger");
  const [open, setOpen] = useState(true);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const d = q.data;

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
        <>
          <p className="text-sm text-muted-foreground">{CONFIDENTIALITE}</p>
          <Button type="button" size="lg" onClick={() => setOpen(true)}>
            Remplir ma désignation
          </Button>
          <DesignationModal d={d} open={open} onClose={() => setOpen(false)} />
        </>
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
        <ErrorNote error={q.error} onRetry={() => void q.refetch()} />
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
