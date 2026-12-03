"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Lock } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import {
  APPLICATION_STATUS_LABELS,
  MESSAGE_PARTICIPATION,
  MPME_SUJETS_BASE,
  formatDate,
  useMaCandidature,
  useReferentiels,
  useSujetMpme,
  type CandidatureEntreprise,
  type Piece,
} from "./api";
import { HorsLigneNote, PiecesInput, Section } from "./shared";
import { LoadError, AnnexError } from "@/components/admin-programme/kit";

const EMPTY = {
  capitauxCongolais: false,
  implantationProvince: "",
  capaciteTechnique: "",
  programmeTravail: "",
  laboratoireEssai: "",
  motivation: "",
  participationMontant: "",
  participationNature: "",
  tresorerie: "",
};

/** « Candidater » après l'ouverture (doc 2 §5.3) : la candidature rejoint le circuit habituel du guichet. */
export function CandidatureMpme({ code }: { code: string }) {
  const sujetQuery = useSujetMpme(code);
  const candidatureQuery = useMaCandidature(code);
  const { data: sujet, isLoading } = sujetQuery;
  const { data: candidature, isLoading: loadingCandidature } = candidatureQuery;
  const back = `${MPME_SUJETS_BASE}/${encodeURIComponent(code)}`;
  // Message de depot garde ici : apres le depot, la vue de la candidature remplace le formulaire.
  const [confirmation, setConfirmation] = useState<string | null>(null);

  if (isLoading || loadingCandidature) return <Skeleton className="h-96 w-full" />;
  // Sans réponse sur la candidature existante, on ne propose pas le formulaire comme s'il n'y en avait aucune.
  const failed = [sujetQuery, candidatureQuery].find((q) => q.isError && q.data === undefined);
  if (failed) return <LoadError error={failed.error} onRetry={() => [sujetQuery, candidatureQuery].forEach((q) => void q.refetch())} />;
  if (!sujet) return <EmptyState title="Sujet introuvable" />;
  return (
    <div className="space-y-6">
      <Link href={back} className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Retour à la fiche du sujet
      </Link>
      <header>
        <p className="font-mono text-sm text-muted-foreground">{sujet.code}</p>
        <h1 className="font-display text-xl font-bold text-foreground sm:text-2xl">Candidater : {sujet.titre}</h1>
      </header>
      {confirmation && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-success/10 p-4 text-sm" data-testid="confirmation-candidature">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
          {confirmation}
        </p>
      )}
      {sujet.horsLigne ? (
        <HorsLigneNote />
      ) : candidature ? (
        <CandidatureView candidature={candidature} />
      ) : !sujet.actionsMpme.candidater ? (
        <EmptyState
          title="Candidature indisponible"
          description="Les candidatures sont reçues pour les sujets moyens et lourds, financés et ouverts, ouverts aux MPME. Déclarez votre capacité : vous serez prévenu en premier à l'ouverture."
        />
      ) : (
        <CandidatureForm
          code={sujet.code}
          province={sujet.province}
          binomes={sujet.mesInvitations.filter((i) => i.statut === "ACCEPTED")}
          onSubmitted={setConfirmation}
        />
      )}
    </div>
  );
}

function CandidatureForm({
  code,
  province,
  binomes,
  onSubmitted,
}: {
  code: string;
  province: string | null;
  binomes: { id: string; chercheur: { fullName: string } }[];
  onSubmitted: (message: string) => void;
}) {
  const storageKey = `gcl:sujets-mpme:candidature:${code}`;
  const [form, setForm] = useState(EMPTY);
  const [references, setReferences] = useState<Piece[]>([]);
  const [tresorerie, setTresorerie] = useState<Piece[]>([]);
  const [busy, setBusy] = useState(false);
  const referentiels = useReferentiels();
  const ref = referentiels.data;
  const qc = useQueryClient();
  const { push } = useToast();

  // Brouillon enregistré automatiquement sur l'appareil (doc 2 §10) ; jamais les pièces ni la trésorerie.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) setForm((f) => ({ ...f, ...JSON.parse(saved), participationMontant: "", tresorerie: "" }));
    } catch {
      /* brouillon illisible : ignoré */
    }
  }, [storageKey]);
  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify({ ...form, participationMontant: "", tresorerie: "" }));
  }, [form, storageKey]);

  const set = (key: keyof typeof EMPTY, value: string | boolean) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiClient.post<{ message: string }>(`/pme/sujets/${encodeURIComponent(code)}/candidature`, {
        ...form,
        participationMontant: form.participationMontant === "" ? null : form.participationMontant,
        invitationIds: binomes.map((b) => b.id),
        pieceReferenceIds: references.map((p) => p.id),
        pieceTresorerieIds: tresorerie.map((p) => p.id),
      });
      window.localStorage.removeItem(storageKey);
      onSubmitted(res.data?.message ?? "Candidature reçue.");
      await qc.invalidateQueries({ queryKey: ["sujets-mpme"] });
    } catch (err) {
      push({ title: "Candidature refusée", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }


  return (
    <form onSubmit={submit} className="space-y-6" data-testid="form-candidature">
      <Section title="Identité de l'entreprise" description="Reprise du profil de l'entreprise (RCCM, siège).">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4" required checked={form.capitauxCongolais} onChange={(e) => set("capitauxCongolais", e.target.checked)} />
          Je déclare que l&apos;entreprise est une société à capitaux congolais (Loi n° 26/017, art. 3, pt 24).
        </label>
        {province && (
          <div className="mt-4 max-w-sm">
            <Label htmlFor="c-province">Province d&apos;implantation (sujet provincial : {province})</Label>
            <Select id="c-province" required value={form.implantationProvince} onChange={(e) => set("implantationProvince", e.target.value)}>
              <option value="">Choisir</option>
              {ref?.provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <AnnexError query={referentiels} message="La liste des provinces n'a pas pu être chargée." />
          </div>
        )}
      </Section>

      <Section title="Jeune chercheur associé" description="Obligatoire : au moins un étudiant-chercheur, doctorant ou post-doctorant de moins de 40 ans à la date du dépôt, qui a accepté votre invitation.">
        {binomes.length === 0 ? (
          <p className="text-sm text-warning">
            Aucun jeune chercheur n&apos;a encore accepté votre invitation.{" "}
            <Link href={`${MPME_SUJETS_BASE}/${encodeURIComponent(code)}#binome`} className="font-medium underline underline-offset-2">
              Inviter un jeune chercheur
            </Link>
          </p>
        ) : (
          <ul className="list-inside list-disc text-sm">
            {binomes.map((b) => (
              <li key={b.id}>{b.chercheur.fullName}</li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Capacité technique et programme de travail">
        <div className="grid gap-4">
          <div>
            <Label htmlFor="c-capacite">Capacité technique : équipements, personnel, références ou commandes</Label>
            <Textarea id="c-capacite" required minLength={10} maxLength={5000} rows={5} value={form.capaciteTechnique} onChange={(e) => set("capaciteTechnique", e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-programme">Programme de travail : étapes, livrables, calendrier</Label>
            <Textarea id="c-programme" required minLength={10} maxLength={8000} rows={6} value={form.programmeTravail} onChange={(e) => set("programmeTravail", e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-labo">Laboratoire d&apos;essai</Label>
            <Input id="c-labo" maxLength={300} value={form.laboratoireEssai} onChange={(e) => set("laboratoireEssai", e.target.value)} />
          </div>
          <PiecesInput label="Références (pièces jointes)" value={references} onChange={setReferences} max={10} />
        </div>
      </Section>

      <Section
        title="Participation de l'entreprise"
        description={
          <span className="inline-flex items-start gap-1.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {MESSAGE_PARTICIPATION} Visible seulement du responsable du suivi ; jamais du Jury Spécial ni des évaluateurs.
          </span>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="c-montant">Montant proposé (USD)</Label>
            <Input id="c-montant" inputMode="decimal" type="number" min={0} step="0.01" value={form.participationMontant} onChange={(e) => set("participationMontant", e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-nature">Nature</Label>
            <Select id="c-nature" value={form.participationNature} onChange={(e) => set("participationNature", e.target.value)}>
              <option value="">Non précisée</option>
              <option value="NUMERAIRE">En numéraire</option>
              <option value="NATURE">En nature</option>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="c-tresorerie">Capacité de trésorerie déclarée</Label>
            <Textarea id="c-tresorerie" maxLength={2000} rows={2} value={form.tresorerie} onChange={(e) => set("tresorerie", e.target.value)} />
          </div>
          <div className="md:col-span-2">
            <PiecesInput label="États financiers ou relevés bancaires (confidentiels)" value={tresorerie} onChange={setTresorerie} max={10} />
          </div>
        </div>
      </Section>

      <HelpText>Brouillon enregistré automatiquement sur cet appareil (sans les montants ni les pièces).</HelpText>
      <Button type="submit" size="lg" loading={busy} disabled={binomes.length === 0} className="w-full sm:w-auto">
        Déposer ma candidature
      </Button>
    </form>
  );
}

function CandidatureView({ candidature }: { candidature: CandidatureEntreprise }) {
  return (
    <div className="space-y-6" data-testid="ma-candidature">
      <Section title="Ma candidature" description={`Guichet ${candidature.guichet.name}`}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-semibold">Statut</dt>
            <dd>{APPLICATION_STATUS_LABELS[candidature.status] ?? candidature.status}</dd>
          </div>
          <div>
            <dt className="font-semibold">Déposée le</dt>
            <dd>{formatDate(candidature.submittedAt)}</dd>
          </div>
          <div>
            <dt className="font-semibold">Jeunes chercheurs associés</dt>
            <dd>{candidature.jeunesChercheurs.map((c) => c.fullName).join(", ")}</dd>
          </div>
          <div>
            <dt className="font-semibold">Laboratoire d&apos;essai</dt>
            <dd>{candidature.laboratoireEssai || "Non précisé"}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-semibold">Capacité technique</dt>
            <dd className="whitespace-pre-line text-muted-foreground">{candidature.capaciteTechnique}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-semibold">Programme de travail</dt>
            <dd className="whitespace-pre-line text-muted-foreground">{candidature.programmeTravail}</dd>
          </div>
          {candidature.decisionComment && (
            <div className="sm:col-span-2">
              <dt className="font-semibold">Décision</dt>
              <dd>{candidature.decisionComment}</dd>
            </div>
          )}
        </dl>
      </Section>
      {candidature.participation && (
        <Section title="Participation de l'entreprise (confidentiel)" description={candidature.participation.mention}>
          <p className="text-sm">
            {candidature.participation.montant ? `${candidature.participation.montant} USD` : "Aucun montant proposé"}
            {candidature.participation.nature ? ` (${candidature.participation.nature === "NUMERAIRE" ? "en numéraire" : "en nature"})` : ""}
          </p>
        </Section>
      )}
    </div>
  );
}
