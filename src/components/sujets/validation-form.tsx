"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Clock, Save, Send } from "lucide-react";
import { ApiClientError, apiClient, errorMessage } from "@/lib/api-client";
import { fieldKey, formatDate, type Accuse, type EspaceSujets, type Ouverture, type Question } from "@/lib/sujets";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { CahierView, HorsLigne, PROCEDURE_HORS_LIGNE, StatutBadge, SujetMeta, VerificationBadge } from "@/components/sujets/display";
import { Checks, ErrorNote, Fieldset, Radio, SujetsGate } from "@/components/sujets/common";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";
import { scrollToTop } from "@/lib/scroll";

/**
 * Formulaire de validation en ligne (GCL-SPEC-VAL-2026-01 §4.2 ; questionnaire GCL-VAL-CDC-2026-01 §3, blocs A à F),
 * ou validation institutionnelle (GCL-SPEC-DASH-2026-01 §4.6).
 *
 * Conformité au cahier des charges : l'ouverture enregistre côté serveur l'heure de l'affichage du cahier COMPLET de
 * la version courante ; l'envoi renvoie cet affichage et cette version (refus si la version a changé). Brouillon
 * enregistré automatiquement. Accusé de réception : texte de doc 2 §9.5, renvoyé par l'API.
 */

type Values = Record<string, unknown>;
const POSITIFS = ["VALIDE", "VALIDE_AVEC_MODIFICATIONS", "ACCORDEE"];

function QuestionField({ q, values, set }: { q: Question; values: Values; set: (k: string, v: unknown) => void }) {
  const key = fieldKey(q.cle);
  const id = `q-${key}`;
  const label = `${q.numero ? `${q.numero}. ` : ""}${q.libelle}${q.obligatoire ? " *" : ""}`;
  if (q.type === "texte") {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id}>{label}</Label>
        <Textarea id={id} rows={3} value={String(values[key] ?? "")} onChange={(e) => set(key, e.target.value)} />
      </div>
    );
  }
  if (q.type === "choix") {
    return (
      <div className="space-y-2" role="group" aria-labelledby={`${id}-l`}>
        <p id={`${id}-l`} className="text-sm font-medium">
          {label}
        </p>
        <Radio name={id} options={q.choix ?? {}} value={values[key] as string | undefined} onChange={(v) => set(key, v)} required={q.obligatoire} />
        {q.autre && values[key] === "AUTRE" && (
          <Input aria-label="Préciser" value={String(values[fieldKey(q.autre)] ?? "")} onChange={(e) => set(fieldKey(q.autre!), e.target.value)} />
        )}
      </div>
    );
  }
  if (q.type === "choix_multiple") {
    const current = (values[key] as string[] | undefined) ?? [];
    return (
      <div className="space-y-2" role="group" aria-labelledby={`${id}-l`}>
        <p id={`${id}-l`} className="text-sm font-medium">
          {label}
        </p>
        <Checks options={q.choix ?? {}} value={current} onChange={(v) => set(key, v)} />
        {q.autre && current.includes("AUTRE") && (
          <Input aria-label="Préciser" value={String(values[fieldKey(q.autre)] ?? "")} onChange={(e) => set(fieldKey(q.autre!), e.target.value)} />
        )}
      </div>
    );
  }
  // Liste des MPME capables (q. 15) : nom, province, contact ; puis relations existantes.
  const rows = ((values[key] as { nom: string; province: string; contact: string }[] | undefined) ?? []).slice();
  const update = (i: number, field: "nom" | "province" | "contact", v: string) => {
    const next = rows.slice();
    next[i] = { nom: "", province: "", contact: "", ...next[i], [field]: v };
    set(key, next);
  };
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      {rows.map((row, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-3">
          <Input aria-label={`MPME ${i + 1} : nom`} placeholder="Nom" value={row.nom} onChange={(e) => update(i, "nom", e.target.value)} />
          <Input aria-label={`MPME ${i + 1} : province`} placeholder="Province" value={row.province} onChange={(e) => update(i, "province", e.target.value)} />
          <Input aria-label={`MPME ${i + 1} : contact`} placeholder="Contact" value={row.contact} onChange={(e) => update(i, "contact", e.target.value)} />
        </div>
      ))}
      {rows.length < 10 && (
        <Button type="button" variant="outline" size="sm" onClick={() => set(key, [...rows, { nom: "", province: "", contact: "" }])}>
          Ajouter une MPME ou une start-up
        </Button>
      )}
      {q.complement && (
        <Textarea
          aria-label="Votre entreprise travaille-t-elle déjà avec certaines d'entre elles ?"
          placeholder="Votre entreprise travaille-t-elle déjà avec certaines d'entre elles ?"
          rows={2}
          value={String(values[fieldKey(q.complement)] ?? "")}
          onChange={(e) => set(fieldKey(q.complement!), e.target.value)}
        />
      )}
    </div>
  );
}

function cleaned(values: Values): Values {
  const out: Values = {};
  for (const [k, v] of Object.entries(values)) {
    if (v === "" || v === undefined || v === null) continue;
    if (k === "q15") {
      const list = (v as { nom: string }[]).filter((r) => r.nom?.trim());
      if (list.length) out[k] = list;
      continue;
    }
    out[k] = v;
  }
  return out;
}

export function ValidationForm({ code, base, institution = false }: { code: string; base: EspaceSujets; institution?: boolean }) {
  const type = institution ? "INSTITUTIONNELLE" : "DONNEUR_ORDRE";
  const [form, setForm] = useState<Ouverture | null>(null);
  const [openError, setOpenError] = useState<unknown>(null);
  const [essai, setEssai] = useState(0);
  const [values, setValues] = useState<Values>({});
  const [lu, setLu] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<unknown>(null);
  const [accuse, setAccuse] = useState<Accuse | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    apiClient
      .post<Ouverture>(`/sujets/${encodeURIComponent(code)}/validation/ouverture`, { type })
      .then((r) => {
        setForm(r.data!);
        if (r.data!.brouillon) setValues(r.data!.brouillon.reponses);
      })
      .catch(setOpenError);
  }, [code, type, essai]);

  function rouvrir() {
    opened.current = false;
    setOpenError(null);
    setEssai((n) => n + 1);
  }

  function saveDraft(current: Values) {
    const draft = cleaned(current);
    delete draft.absenceConflit;
    delete draft.engagementAccepte;
    delete draft.societesGroupe;
    apiClient
      .put<{ modifieLe: string }>(`/sujets/${encodeURIComponent(code)}/validation/brouillon`, { ...draft, type })
      .then((r) => {
        setSaved(r.data?.modifieLe ?? null);
        setDraftError(null);
      })
      .catch((error: unknown) => {
        setSaved(null);
        setDraftError(error);
      });
  }

  const set = (k: string, v: unknown) => {
    setValues((prev) => {
      const next = { ...prev, [k]: v };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => saveDraft(next), 1500);
      return next;
    });
  };

  const submit = useMutation({
    mutationFn: async () => {
      const body = cleaned(values);
      if (typeof body.societesGroupe === "string") {
        body.societesGroupe = (body.societesGroupe as string)
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean);
      }
      const payload = { ...body, versionId: form!.affichage.versionId, affichageId: form!.affichage.id, absenceConflit: Boolean(values.absenceConflit) };
      if (institution) {
        for (const k of Object.keys(payload)) {
          if (!["versionId", "affichageId", "avis", "motif", "fondement", "nomAutorise", "absenceConflit", "engagementAccepte", "signataireNom", "signataireFonction"].includes(k)) {
            delete (payload as Values)[k];
          }
        }
      }
      const path = institution ? "validation-institutionnelle" : "validation";
      return (await apiClient.post<Accuse>(`/sujets/${encodeURIComponent(code)}/${path}`, payload)).data!;
    },
    onSuccess: (data) => {
      if (timer.current) clearTimeout(timer.current);
      setAccuse(data);
      scrollToTop();
    },
  });

  if (openError) {
    const err = openError as ApiClientError;
    return (
      <SujetsGate>
        <div className="space-y-4">
          <Link href={base} className="focus-ring rounded text-sm text-primary hover:underline">
            Retour à la liste
          </Link>
          {err instanceof ApiClientError && err.code === "SUJET_HORS_LIGNE" ? <HorsLigne texte={err.message || PROCEDURE_HORS_LIGNE} /> : <ErrorNote error={openError} onRetry={rouvrir} />}
        </div>
      </SujetsGate>
    );
  }
  if (!form) {
    return (
      <SujetsGate>
        <Skeleton className="h-96 w-full" />
      </SujetsGate>
    );
  }

  if (accuse) {
    return (
      <div className="space-y-5">
        <div role="status" className="flex items-start gap-3 rounded-lg bg-success/5 p-5">
          <CheckCircle2 aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-success" />
          <div className="space-y-2">
            <p className="font-display text-lg font-semibold">Validation n° {accuse.numero}</p>
            <p className="text-sm">{accuse.message}</p>
            <p className="text-xs text-muted-foreground">
              {COURRIEL_BRANCHE
                ? "Un accusé de réception vous a aussi été envoyé par courriel."
                : "L'envoi de courriels n'est pas encore actif : aucun accusé de réception ne vous est envoyé. Conservez le numéro de validation."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          {accuse.validation.lettrePossible && (
            <Link href={`${base}/validations/${accuse.validation.id}`} className="focus-ring inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-700">
              Signer la lettre d&apos;intérêt
            </Link>
          )}
          <Link href={`${base}/mes-validations`} className="focus-ring inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface-muted">
            Mes validations et mes sujets
          </Link>
          <Link href={base} className="focus-ring inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface-muted">
            Autres sujets à valider
          </Link>
        </div>
      </div>
    );
  }

  const q = form.questionnaire;
  const avis = values.avis as string | undefined;
  const pending = form.mesValidations.filter((v) => v.statutVerification === "EN_ATTENTE" || v.statutVerification === "CONFIRMEE");

  return (
    <div className="space-y-6">
      <Link href={base} className="focus-ring rounded text-sm text-primary hover:underline">
        Retour à la liste
      </Link>
      <header className="space-y-3">
        <SujetMeta sujet={form.sujet} />
        <h1 className="font-display text-2xl font-bold leading-tight">{form.sujet.titre}</h1>
        <div className="flex flex-wrap gap-2">
          <StatutBadge sujet={form.sujet} />
        </div>
        {!form.compteVerifie && (
          <p role="note" className="rounded-lg bg-warning/5 p-3 text-sm">
            Votre compte est en cours de vérification par l&apos;Incubateur. Votre validation sera conservée et ne comptera qu&apos;après
            cette vérification (fiche d&apos;enregistrement FE-GCL-DONNEUR-ORDRES-2026 recevable).
          </p>
        )}
        {form.mesValidations.length > 0 && (
          <ul className="space-y-1 text-sm">
            {form.mesValidations.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-2">
                Validation n° {v.numero} (version {v.version}) <VerificationBadge statut={v.statutVerification} />
              </li>
            ))}
          </ul>
        )}
      </header>

      <CahierView cahier={form.cahier} heading="Cahier des charges à valider (intégral)" />
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Clock aria-hidden className="h-3.5 w-3.5" />
        Cahier affiché le {formatDate(form.affichage.afficheLe, true)} ; votre réponse porte sur cette version précise.
      </p>

      {pending.length > 0 ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-sm">
          Vous avez déjà envoyé une validation pour ce sujet. Vous pouvez la compléter dans « Mes validations et mes sujets ».
        </p>
      ) : (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit.mutate();
          }}
        >
          <label className="flex items-start gap-2 rounded-lg bg-primary-50 p-4 text-sm font-medium">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={lu} onChange={(e) => setLu(e.target.checked)} required />
            J&apos;ai lu l&apos;intégralité du cahier des charges ci-dessus (version {form.cahier.numero}).
          </label>

          {institution ? (
            <Fieldset legend="Validation institutionnelle">
              <div className="space-y-2" role="group" aria-labelledby="inst-avis">
                <p id="inst-avis" className="text-sm font-medium">
                  Votre décision *
                </p>
                <Radio name="avis" options={q.avisInstitution} value={avis} onChange={(v) => set("avis", v)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inst-motif">Motif *</Label>
                <Textarea id="inst-motif" rows={3} required minLength={3} value={String(values.motif ?? "")} onChange={(e) => set("motif", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inst-fondement">Règles applicables (texte, référence)</Label>
                <Input id="inst-fondement" value={String(values.fondement ?? "")} onChange={(e) => set("fondement", e.target.value)} />
              </div>
            </Fieldset>
          ) : (
            q.blocs.map((bloc) => (
              <Fieldset
                key={bloc.bloc}
                legend={`${bloc.bloc}. ${bloc.titre}`}
                note={bloc.confidentiel ? <p className="text-xs text-muted-foreground">Réponses confidentielles : visibles par l&apos;Incubateur seulement, publiées sous forme agrégée.</p> : null}
              >
                {bloc.questions.map((question) => (
                  <QuestionField key={question.cle} q={question} values={values} set={set} />
                ))}
              </Fieldset>
            ))
          )}

          <Fieldset legend="Signature et déclarations">
            <div className="space-y-2" role="group" aria-labelledby="anonymat">
              <p id="anonymat" className="text-sm font-medium">
                Mention du nom de votre organisation
              </p>
              <Radio
                name="nomAutorise"
                options={{ oui: q.anonymat.autorise, non: q.anonymat.anonyme }}
                value={values.nomAutorise === true ? "oui" : "non"}
                onChange={(v) => set("nomAutorise", v === "oui")}
              />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={Boolean(values.absenceConflit)} onChange={(e) => set("absenceConflit", e.target.checked)} />
              <span>{q.conflitTexte} *</span>
            </label>
            {!institution && (
              <div className="space-y-1.5">
                <Label htmlFor="groupe">Sociétés de votre groupe (facultatif, séparées par des virgules)</Label>
                <Input id="groupe" value={String(values.societesGroupe ?? "")} onChange={(e) => set("societesGroupe", e.target.value)} />
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sig-nom">Nom du signataire *</Label>
                <Input id="sig-nom" required value={String(values.signataireNom ?? "")} onChange={(e) => set("signataireNom", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sig-fonction">Fonction *</Label>
                <Input id="sig-fonction" required value={String(values.signataireFonction ?? "")} onChange={(e) => set("signataireFonction", e.target.value)} />
              </div>
            </div>
            {avis && POSITIFS.includes(avis) && (
              <label className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted p-3 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4" required checked={Boolean(values.engagementAccepte)} onChange={(e) => set("engagementAccepte", e.target.checked)} />
                <span>{form.engagementTexte}</span>
              </label>
            )}
          </Fieldset>

          {submit.error && <ErrorNote error={submit.error} />}
          {draftError !== null && (
            <div role="alert" data-testid="brouillon-echec" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-danger/5 p-3 text-sm text-danger">
              <span className="min-w-0 flex-1 break-words">
                Le brouillon n&apos;a pas pu être enregistré : vos dernières réponses ne sont pas sauvegardées. {errorMessage(draftError, "")}
              </span>
              <button type="button" className="focus-ring rounded font-medium underline underline-offset-2" onClick={() => saveDraft(values)}>
                Réessayer
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
              <Save aria-hidden className="h-3.5 w-3.5" />
              {draftError !== null
                ? "Brouillon non enregistré"
                : saved
                  ? `Brouillon enregistré à ${new Date(saved).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
                  : "Brouillon enregistré automatiquement"}
            </p>
            <Button type="submit" loading={submit.isPending} disabled={!lu || !values.absenceConflit} className="w-full sm:w-auto">
              <Send aria-hidden className="h-4 w-4" />
              Envoyer ma réponse
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
