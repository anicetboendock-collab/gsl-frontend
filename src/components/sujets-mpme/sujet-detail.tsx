"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, MessagesSquare, Send, ShieldCheck } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HelpText, Label, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import {
  APPLICATION_STATUS_LABELS,
  INVITATION_LABELS,
  MPME_SUJETS_BASE,
  formatUsd,
  useChercheurs,
  useMesSujets,
  useSujetMpme,
  type Cahier,
  type InvitationBinome,
  type Piece,
  type SujetMpmeDetail,
} from "./api";
import { HorsLigneNote, NiveauBadge, PiecesInput, Section, StatutBadge } from "./shared";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

const CAHIER_LABELS: [keyof Cahier, string][] = [
  ["verrou", "Verrou technologique"],
  ["problematique", "Problématique"],
  ["specifications", "Spécifications"],
  ["criteresTrl", "Critères de maturité (TRL)"],
  ["nomenclatureBom", "Nomenclature (BOM)"],
  ["protocoleEssai", "Protocole d'essai"],
  ["livrable", "Livrable"],
  ["methodeTerrain", "Méthode de terrain"],
  ["profilCandidats", "Profil des candidats"],
  ["porteursAdmis", "Porteurs admis"],
];

export function SujetMpmeDetailView({ code }: { code: string }) {
  const { data: sujet, isLoading, error, refetch } = useSujetMpme(code);
  const { data: mine } = useMesSujets();

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (error && !sujet && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (error || !sujet) return <EmptyState title="Sujet introuvable" description={errorMessage(error, "Ce sujet n'est pas disponible.")} />;
  const a = sujet.actionsMpme;
  const cahier = sujet.fiche.cahier;

  return (
    <div className="space-y-6">
      <Link href={MPME_SUJETS_BASE} className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Sujets pour votre entreprise
      </Link>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-muted-foreground">{sujet.code}</span>
          <StatutBadge statut={sujet.statutMpme} label={sujet.statutMpmeLabel} />
          <NiveauBadge niveau={sujet.niveau} accueil={sujet.entrepriseAccueil} />
        </div>
        <h1 className="font-display text-xl font-bold leading-snug text-foreground sm:text-2xl">{sujet.titre}</h1>
        <p className="text-sm text-muted-foreground">
          {sujet.guichet?.name ?? sujet.guichetCode} ; {sujet.province ?? "toutes provinces"} ; apport de l&apos;Incubateur {formatUsd(sujet.apportUsd)} ;{" "}
          <span data-testid="entreprises-capables">
            {sujet.entreprisesCapables} entreprise{sujet.entreprisesCapables > 1 ? "s" : ""} capable{sujet.entreprisesCapables > 1 ? "s" : ""} déclarée
            {sujet.entreprisesCapables > 1 ? "s" : ""}
          </span>
        </p>
      </header>

      {sujet.horsLigne && <HorsLigneNote />}

      {a.valider && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface-muted p-4 text-sm">
          <ShieldCheck className="h-5 w-5 text-primary-700" aria-hidden />
          <span className="min-w-0 flex-1">Votre compte est aussi donneur d&apos;ordre : vous pouvez valider ce sujet, conformément à son cahier des charges.</span>
          {mine?.donneurOrdre.lien && (
            <Link href={mine.donneurOrdre.lien} className="font-medium text-primary-700 underline underline-offset-2">
              Valider ce sujet
            </Link>
          )}
        </div>
      )}

      {!sujet.horsLigne && <CapaciteSection sujet={sujet} />}
      {!sujet.horsLigne && sujet.porteursMpme && <BinomeSection sujet={sujet} />}
      {!sujet.horsLigne && sujet.porteursMpme && (
        <Section title="Candidature" description="Les candidatures s'ouvrent quand le sujet est financé et ouvert.">
          {sujet.maCandidature ? (
            <p className="text-sm">
              Candidature déposée : <strong>{APPLICATION_STATUS_LABELS[sujet.maCandidature.status] ?? sujet.maCandidature.status}</strong>.{" "}
              <Link href={`${MPME_SUJETS_BASE}/${encodeURIComponent(sujet.code)}/candidater`} className="font-medium text-primary-700 underline underline-offset-2">
                Voir ma candidature
              </Link>
            </p>
          ) : a.candidater ? (
            <Link
              href={`${MPME_SUJETS_BASE}/${encodeURIComponent(sujet.code)}/candidater`}
              className="focus-ring inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-300"
            >
              Candidater
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">
              {sujet.statutMpme === "OUVERT"
                ? "Vous ne pouvez pas candidater sur ce sujet depuis votre compte."
                : "Déclarez dès maintenant votre capacité : vous serez prévenu en premier à l'ouverture."}
            </p>
          )}
        </Section>
      )}

      <Section title="Cahier des charges" description={cahier ? `Version ${cahier.numero}` : undefined}>
        {cahier ? (
          <dl className="space-y-4">
            {CAHIER_LABELS.filter(([k]) => cahier[k]).map(([k, label]) => (
              <div key={k}>
                <dt className="text-sm font-semibold text-foreground">{label}</dt>
                <dd className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{cahier[k]}</dd>
              </div>
            ))}
            {sujet.fiche.acheteurs && (
              <div>
                <dt className="text-sm font-semibold text-foreground">Acheteurs à consulter</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{sujet.fiche.acheteurs}</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Cahier des charges à paraître.</p>
        )}
      </Section>
    </div>
  );
}

function CapaciteSection({ sujet }: { sujet: SujetMpmeDetail }) {
  const a = sujet.actionsMpme;
  const current = sujet.maCapacite?.statut === "ACTIVE" ? sujet.maCapacite : null;
  const [editing, setEditing] = useState(false);
  const accueil = sujet.entrepriseAccueil;
  const title = accueil ? "Proposer d'accueillir le projet" : "Nous pouvons réaliser ce sujet";
  const qc = useQueryClient();
  const { push } = useToast();
  const [confirmation, setConfirmation] = useState<string | null>(null);

  async function retirer() {
    try {
      await apiClient.delete(`/pme/sujets/${encodeURIComponent(sujet.code)}/capacite`);
      setConfirmation(null);
      await qc.invalidateQueries({ queryKey: ["sujets-mpme"] });
      push({ title: "Déclaration retirée", variant: "success" });
    } catch (e) {
      push({ title: "Retrait impossible", description: errorMessage(e), variant: "error" });
    }
  }

  if (!current && !a.realiser && !a.accueillir) return null;
  return (
    <Section
      id="capacite"
      title={title}
      description={
        accueil
          ? "Sujet léger : déclarez-vous entreprise d'accueil ; l'étudiant retenu pourra vous choisir."
          : "Avant même la validation, signalez que vous avez la capacité de réaliser ce sujet. Les donneurs d'ordre voient combien d'entreprises capables se sont déclarées."
      }
    >
      {confirmation && (
        <p role="status" className="mb-4 flex items-start gap-2 rounded-xl bg-success/10 p-3 text-sm text-foreground" data-testid="confirmation-capacite">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
          {confirmation}
        </p>
      )}
      {current && !editing ? (
        <div className="space-y-3 text-sm">
          <p className="font-medium text-success">{accueil ? "Entreprise d'accueil déclarée." : "Capacité déclarée."}</p>
          <p className="whitespace-pre-line text-muted-foreground">{current.description}</p>
          <p className="text-muted-foreground">
            Transmission du profil aux valideurs : {current.accordTransmission ? "autorisée" : "non autorisée"}.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              Modifier
            </Button>
            {a.retirer && (
              <Button variant="ghost" size="sm" onClick={retirer}>
                Retirer ma déclaration
              </Button>
            )}
          </div>
        </div>
      ) : (
        <CapaciteForm
          sujet={sujet}
          onDone={(message) => {
            setEditing(false);
            setConfirmation(message);
          }}
        />
      )}
    </Section>
  );
}

function CapaciteForm({ sujet, onDone }: { sujet: SujetMpmeDetail; onDone: (message: string) => void }) {
  const current = sujet.maCapacite;
  const [form, setForm] = useState({
    description: current?.description ?? "",
    equipements: current?.equipements ?? "",
    personnel: current?.personnel ?? "",
    references: current?.references ?? "",
    accordTransmission: current?.accordTransmission ?? false,
  });
  const [pieces, setPieces] = useState<Piece[]>(current?.pieces ?? []);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const { push } = useToast();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiClient.put<{ message: string }>(`/pme/sujets/${encodeURIComponent(sujet.code)}/capacite`, {
        ...form,
        pieceIds: pieces.map((p) => p.id),
      });
      await qc.invalidateQueries({ queryKey: ["sujets-mpme"] });
      onDone(res.data?.message ?? sujet.messageCapacite);
    } catch (err) {
      push({ title: "Déclaration impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" data-testid="form-capacite">
      <div>
        <Label htmlFor="cap-description">Courte description de votre capacité</Label>
        <Textarea id="cap-description" required minLength={10} maxLength={3000} rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <Label htmlFor="cap-equipements">Équipements</Label>
          <Textarea id="cap-equipements" maxLength={3000} rows={3} value={form.equipements} onChange={(e) => setForm({ ...form, equipements: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="cap-personnel">Personnel</Label>
          <Textarea id="cap-personnel" maxLength={3000} rows={3} value={form.personnel} onChange={(e) => setForm({ ...form, personnel: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="cap-references">Références</Label>
          <Textarea id="cap-references" maxLength={3000} rows={3} value={form.references} onChange={(e) => setForm({ ...form, references: e.target.value })} />
        </div>
      </div>
      <PiecesInput label="Pièces facultatives" value={pieces} onChange={setPieces} />
      <label className="flex items-start gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4"
          checked={form.accordTransmission}
          onChange={(e) => setForm({ ...form, accordTransmission: e.target.checked })}
        />
        J&apos;accepte que l&apos;Incubateur transmette le profil de mon entreprise aux donneurs d&apos;ordre qui valident ce sujet.
      </label>
      <HelpText>Vos informations ne sont jamais publiées. Seul le nombre d&apos;entreprises capables est indiqué sur la fiche.</HelpText>
      <div>
        <Button type="submit" loading={busy}>
          {sujet.entrepriseAccueil ? "Proposer d'accueillir le projet" : "Nous pouvons réaliser ce sujet"}
        </Button>
      </div>
    </form>
  );
}

function BinomeSection({ sujet }: { sujet: SujetMpmeDetail }) {
  const enabled = sujet.actionsMpme.inviter;
  const { data: chercheurs, isLoading, isError, error, refetch } = useChercheurs(sujet.code, enabled);
  const [target, setTarget] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const { push } = useToast();

  async function invite(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    try {
      await apiClient.post(`/pme/sujets/${encodeURIComponent(sujet.code)}/invitations`, { chercheurId: target, message });
      setTarget(null);
      setMessage("");
      await qc.invalidateQueries({ queryKey: ["sujets-mpme"] });
      push({ title: "Invitation envoyée", description: "L'étudiant-chercheur est prévenu ; il accepte ou refuse en ligne.", variant: "success" });
    } catch (err) {
      push({ title: "Invitation impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function annuler(invitation: InvitationBinome) {
    try {
      await apiClient.post(`/pme/sujets/invitations/${invitation.id}/annulation`);
      await qc.invalidateQueries({ queryKey: ["sujets-mpme"] });
    } catch (err) {
      push({ title: "Annulation impossible", description: errorMessage(err), variant: "error" });
    }
  }

  return (
    <Section
      id="binome"
      title="Trouver un jeune chercheur"
      description="Un sujet moyen ou lourd se porte avec au moins un jeune chercheur associé (moins de 40 ans à la date du dépôt). Voici les étudiants-chercheurs qui suivent ce sujet : profil résumé, sans coordonnées. Une fois votre invitation acceptée, une conversation s'ouvre dans vos messages."
    >
      {sujet.mesInvitations.length > 0 && (
        <ul className="mb-4 divide-y divide-border rounded-xl border border-border" data-testid="mes-invitations">
          {sujet.mesInvitations.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
              <span className="min-w-0 flex-1 font-medium">{i.chercheur.fullName}</span>
              <Badge tone={i.statut === "ACCEPTED" ? "success" : i.statut === "PENDING" ? "warning" : "muted"}>{INVITATION_LABELS[i.statut]}</Badge>
              {i.conversationId && (
                <Link href={`${MPME_SUJETS_BASE}/messages/${i.conversationId}`} className="inline-flex items-center gap-1 font-medium text-primary-700 hover:underline">
                  <MessagesSquare className="h-4 w-4" aria-hidden /> Conversation
                </Link>
              )}
              {(i.statut === "PENDING" || i.statut === "ACCEPTED") && (
                <Button variant="ghost" size="sm" onClick={() => annuler(i)}>
                  {i.statut === "PENDING" ? "Annuler" : "Mettre fin"}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!enabled ? (
        <p className="text-sm text-muted-foreground">La mise en relation n&apos;est plus possible sur ce sujet.</p>
      ) : isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : isError && !chercheurs ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : !chercheurs || chercheurs.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun étudiant-chercheur ne suit encore ce sujet.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" data-testid="chercheurs">
          {chercheurs.map((c) => (
            <li key={c.id} className="rounded-xl border border-border p-3">
              <p className="font-medium text-foreground">{c.fullName}</p>
              <p className="text-sm text-muted-foreground">
                {[c.profil, c.niveau, c.filiere].filter(Boolean).join(" ; ")}
              </p>
              {c.domaines.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{c.domaines.join(", ")}</p>}
              <div className="mt-2">
                {c.invitation === "PENDING" || c.invitation === "ACCEPTED" ? (
                  <Badge tone={c.invitation === "ACCEPTED" ? "success" : "warning"}>{INVITATION_LABELS[c.invitation]}</Badge>
                ) : target === c.id ? (
                  <form onSubmit={invite} className="space-y-2">
                    <Label htmlFor={`msg-${c.id}`}>Message (facultatif)</Label>
                    <Textarea id={`msg-${c.id}`} rows={3} maxLength={1500} value={message} onChange={(e) => setMessage(e.target.value)} />
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" loading={busy}>
                        <Send className="h-4 w-4" aria-hidden /> Envoyer l&apos;invitation
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setTarget(null)}>
                        Annuler
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setTarget(c.id)}>
                    Inviter à former un binôme
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
