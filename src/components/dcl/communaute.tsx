"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiClientError } from "@/lib/api-client";
import {
  CATEGORIE_LABELS,
  DCL_BASE,
  DEMANDE_LABELS,
  EGLISE_STATUT_LABELS,
  ROLE_EGLISE_LABELS,
  STATUT_PROJET_LABELS,
  TRANCHE_LABELS,
  apiFileHref,
  fmtAmount,
  fmtDate,
  fmtDateTime,
  todayKinshasa,
  type Dimanche,
  type EgliseResume,
  type Libelles,
  type MaCommunaute,
  type ProjetResume,
  type PvItem,
  type Ressource,
  type StatutProjet,
  type TrancheItem,
} from "@/lib/dcl";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState } from "@/components/ui/misc";
import { Block, ErrorNote, Field, KeyValue, Loading, PageTitle, SimpleTable, StatutBadge, checkboxClass, useDcl, useDclAction } from "@/components/dcl/ui";

export const communityHref = (id: string, tab = "") => `${DCL_BASE}/communaute/${id}${tab ? `/${tab}` : ""}`;

interface ChurchDashboard {
  eglise: EgliseResume;
  libelles: Libelles;
  mesRoles: string[];
  codeEglise?: string | null;
  rendezVous?: {
    prochainRendezVous: string;
    egliseHote: EgliseResume | null;
    theme: string;
    prochaineLeveeFonds: string;
    trimestre: string;
    clotureSoumissions: string;
    hoteCeMois: boolean;
  };
  fidelesInscrits?: number;
  membresValides?: number;
  presencesDerniereSession?: number;
  membresParDepartement?: Record<string, number>;
  demandesEnAttente?: number;
  demandesHorsDelai?: number;
  projetsParStatut?: Record<string, number>;
  fichesAPresenter?: ProjetResume[];
  pvEnAttenteSignature?: PvItem[];
  pvASigner?: PvItem[];
  tranchesDeblocables?: TrancheItem[];
  entreprisesCreees?: { formaliseesM3: number; matures: number; jalonsAttestes: Record<string, number> };
  transparence?: { dernierRapport: { trimestre: string; afficheLe: string | null } | null; donsParDevise: Record<string, string> };
  scoreBonBerger?: { edition: number; critere: string; dateArret: string; rang: number | null; valeur: number; sur: number } | null;
  /** Responsable religieux seul (TDR du Prix 5.3) : nombre de désignations reçues, visible après la clôture seulement. */
  designationsBonBerger?: { edition: number; cloture: string; visible: boolean; nombre: number | null } | null;
  guideDuMois?: Ressource | null;
}

const has = (roles: string[] | undefined, ...wanted: string[]) => !!roles?.some((r) => wanted.includes(r));

// --- Selecteur ------------------------------------------------------------------------------------------------

export function CommunitySelector() {
  const q = useDcl<MaCommunaute[]>("/dcl/mes-communautes");
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  const rows = q.data ?? [];
  return (
    <div className="space-y-6">
      <PageTitle title="Mes communautés" lead="Compte « Foi et Prospérité » des communautés où vous avez un rôle." />
      {rows.length === 0 ? (
        <EmptyState
          title="Aucune communauté"
          description="Inscrivez votre communauté : après vérification par l'Incubateur, elle reçoit son code."
          action={
            <Link className="font-semibold text-primary hover:underline" href={`${DCL_BASE}/dimanche-du-contenu-local/inscrire-ma-communaute`}>
              Je représente une communauté
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((c) => (
            <li key={c.id} className="rounded-2xl border border-border bg-surface p-5">
              <Link href={communityHref(c.id)} className="font-display text-lg font-semibold hover:underline">
                {c.nom}
              </Link>
              <p className="text-sm text-muted-foreground">
                {c.libelles.sousEntree} · {c.ville} · {EGLISE_STATUT_LABELS[c.statut] ?? c.statut}
              </p>
              <p className="mt-2 text-sm">{c.roles.map((r) => ROLE_EGLISE_LABELS[r] ?? r).join(", ")}</p>
              {c.roles.includes("AMBASSADEUR") && c.charteAcceptee === false && (
                <p className="mt-1 text-sm text-warning">Acceptez la charte de l&apos;Ambassadeur GCL depuis l&apos;onglet « Compte ».</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// --- Tableau de bord ---------------------------------------------------------------------------------------------

function PvSignList({ pvs }: { pvs: PvItem[] }) {
  const sign = useDclAction<{ id: string }>("post", (b) => `/dcl/pv-comptage/${b.id}/signatures`, "Signature enregistrée.");
  if (!pvs.length) return <p className="text-muted-foreground">Aucun PV en attente de signature.</p>;
  return (
    <ul className="space-y-3">
      {pvs.map((pv) => (
        <li key={pv.id} className="rounded-lg border border-border p-3">
          <p className="font-medium">
            Levée de fonds du {fmtDate(pv.dimanche.date)} · {pv.signatures.length}/{pv.signaturesRequises} signatures
            {pv.verrouilleLe ? " · PV verrouillé" : ""}
          </p>
          <ul className="mt-1 text-xs text-muted-foreground">
            {pv.lignes.map((l) => (
              <li key={`${l.projetId}-${l.devise}`}>
                {l.referenceCollecte ?? l.titre} : {fmtAmount(l.montant, l.devise)}
              </li>
            ))}
          </ul>
          {!pv.verrouilleLe && !pv.signeParMoi && (
            <Button size="sm" className="mt-2" loading={sign.isPending} onClick={() => sign.mutate({ id: pv.id })}>
              Signer le PV
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function CommunityDashboard({ id }: { id: string }) {
  const q = useDcl<ChurchDashboard>(`/dcl/eglises/${id}/tableau-de-bord`);
  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorNote error={q.error} />;
  const d = q.data;
  const L = d.libelles;
  if (d.pvASigner) {
    return (
      <div className="space-y-6">
        <PageTitle title={d.eglise.nom} lead="Membre extérieur du comité de comptage : PV à signer." />
        <Block title="PV de comptage à signer">
          <PvSignList pvs={d.pvASigner} />
        </Block>
      </div>
    );
  }
  const statuts = Object.entries(d.projetsParStatut ?? {}).filter(([, n]) => n > 0);
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title={d.eglise.nom} lead={`${L.sousEntree} · ${d.mesRoles.map((r) => ROLE_EGLISE_LABELS[r] ?? r).join(", ")}`} />
      {d.eglise.statut !== "ACTIVE" && (
        <p className="rounded-xl bg-warning/10 p-3 text-sm">
          Statut : {EGLISE_STATUT_LABELS[d.eglise.statut] ?? d.eglise.statut}. Seules les communautés actives reçoivent des projets et
          participent à la levée de fonds.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Block title="Prochains rendez-vous">
          <KeyValue
            items={[
              ["Rendez-vous mensuel", `${fmtDate(d.rendezVous?.prochainRendezVous)}${d.rendezVous?.egliseHote ? ` · hôte : ${d.rendezVous.egliseHote.nom}` : ""}`],
              ["Levée de fonds", `${fmtDate(d.rendezVous?.prochaineLeveeFonds)} (${d.rendezVous?.trimestre ?? ""})`],
              ["Clôture des soumissions", fmtDate(d.rendezVous?.clotureSoumissions)],
            ]}
          />
        </Block>
        <Block title="Mes fidèles">
          <KeyValue
            items={[
              ["Inscrits déclarés", d.fidelesInscrits ?? 0],
              ["Membres validés", d.membresValides ?? 0],
              ["Présences à la dernière Session", d.presencesDerniereSession ?? 0],
            ]}
          />
          {d.membresParDepartement && Object.keys(d.membresParDepartement).length > 0 && (
            <p className="text-xs text-muted-foreground">
              {Object.entries(d.membresParDepartement)
                .map(([k, v]) => `${k} : ${v}`)
                .join(" · ")}
            </p>
          )}
        </Block>
        {has(d.mesRoles, "PASTEUR", "AMBASSADEUR") && (
          <Block
            title="Membres à valider (dépôts de projets)"
            action={
              <Link href={communityHref(id, "membres")} className="text-sm text-primary hover:underline">
                Ouvrir
              </Link>
            }
          >
            <p>
              {d.demandesEnAttente ?? 0} demande(s) en attente
              {d.demandesHorsDelai ? <span className="font-semibold text-danger"> dont {d.demandesHorsDelai} hors délai</span> : null}.
            </p>
          </Block>
        )}
        {d.codeEglise !== undefined && d.codeEglise !== null && <CodeBlock id={id} code={d.codeEglise} roles={d.mesRoles} />}
        <Block title="Projets de mes fidèles" action={<Link href={communityHref(id, "projets")} className="text-sm text-primary hover:underline">Ouvrir</Link>}>
          {statuts.length ? (
            <ul className="flex flex-wrap gap-2">
              {statuts.map(([s, n]) => (
                <li key={s} className="rounded-full bg-surface-muted px-3 py-1 text-xs">
                  {STATUT_PROJET_LABELS[s as StatutProjet] ?? s} : {n}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Aucun projet déposé.</p>
          )}
        </Block>
        <Block title="À présenter">
          {d.fichesAPresenter?.length ? (
            <ul className="space-y-1">
              {d.fichesAPresenter.map((p) => (
                <li key={p.id}>
                  {p.titre} ({p.referenceCollecte}) ·{" "}
                  <a href={apiFileHref(`/dcl/projets/${p.id}/fiche-projet.pdf`)} className="text-primary hover:underline">
                    fiche PDF
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Aucune fiche-projet à présenter.</p>
          )}
        </Block>
        <Block title="Collectes" action={<Link href={communityHref(id, "collectes")} className="text-sm text-primary hover:underline">Ouvrir</Link>}>
          <p>
            Dons enregistrés :{" "}
            {Object.entries(d.transparence?.donsParDevise ?? {})
              .map(([dev, m]) => fmtAmount(m, dev))
              .join(" · ") || "-"}
          </p>
          <p>{d.pvEnAttenteSignature?.length ?? 0} PV en attente de signature.</p>
        </Block>
        <Block title="Tranches">
          <TranchesList tranches={d.tranchesDeblocables ?? []} roles={d.mesRoles} />
        </Block>
        <Block title="Transparence">
          <p>
            Dernier rapport trimestriel :{" "}
            {d.transparence?.dernierRapport
              ? `${d.transparence.dernierRapport.trimestre} · ${d.transparence.dernierRapport.afficheLe ? `affiché le ${fmtDate(d.transparence.dernierRapport.afficheLe)}` : "affichage à confirmer"}`
              : "aucun"}
          </p>
        </Block>
        <Block title="Entreprises créées">
          <KeyValue
            items={[
              ["Formalisées (jalon M3 attesté)", d.entreprisesCreees?.formaliseesM3 ?? 0],
              ["Entreprises matures", d.entreprisesCreees?.matures ?? 0],
              [
                "Jalons attestés",
                Object.entries(d.entreprisesCreees?.jalonsAttestes ?? {})
                  .map(([k, v]) => `${k} : ${v}`)
                  .join(" · ") || "-",
              ],
            ]}
          />
        </Block>
        <Block title="Prix du Bon Berger" description="Lecture seule, calculé à partir des données de la plateforme.">
          {d.scoreBonBerger ? (
            <KeyValue
              items={[
                ["Édition", d.scoreBonBerger.edition],
                ["Règle", d.scoreBonBerger.critere === "FIDELES_INSCRITS" ? "Fidèles inscrits et validés" : "Entreprises créées"],
                ["Valeur", d.scoreBonBerger.valeur],
                ["Position", d.scoreBonBerger.rang ? `${d.scoreBonBerger.rang} sur ${d.scoreBonBerger.sur}` : "Hors classement"],
                ["Date d'arrêt des chiffres", fmtDate(d.scoreBonBerger.dateArret)],
              ]}
            />
          ) : (
            <p className="text-muted-foreground">-</p>
          )}
          {d.designationsBonBerger && (
            <p data-testid="designations-bon-berger">
              {d.designationsBonBerger.visible
                ? `Désignations reçues de vos fidèles (édition ${d.designationsBonBerger.edition}) : ${d.designationsBonBerger.nombre ?? 0}`
                : `Le nombre de désignations reçues de vos fidèles sera visible après la clôture du ${fmtDateTime(d.designationsBonBerger.cloture)} (heure de Kinshasa).`}
            </p>
          )}
        </Block>
        <Block title="Ressources" action={<Link href={communityHref(id, "ressources")} className="text-sm text-primary hover:underline">{L.kit}</Link>}>
          {d.guideDuMois ? <p>Guide du mois : {d.guideDuMois.titre}</p> : <p className="text-muted-foreground">Guide du mois non encore publié.</p>}
        </Block>
        <Block title="Messages et signalement">
          <p>
            Signaler un abus : <a href="tel:+243829990005" className="text-primary hover:underline">+243 82 999 0005</a>
          </p>
        </Block>
      </div>
    </div>
  );
}

function CodeBlock({ id, code, roles }: { id: string; code: string; roles: string[] }) {
  const renew = useDclAction("post", `/dcl/eglises/${id}/code`, "Nouveau code attribué.");
  return (
    <Block title="Code de l'Église" description="À remettre aux fidèles qui veulent déposer un projet ; jamais affiché publiquement.">
      <p className="font-mono text-lg tracking-wide">{code}</p>
      {has(roles, "PASTEUR", "AMBASSADEUR") && (
        <Button size="sm" variant="outline" loading={renew.isPending} onClick={() => renew.mutate(undefined)}>
          Renouveler le code
        </Button>
      )}
    </Block>
  );
}

function TranchesList({ tranches, roles }: { tranches: TrancheItem[]; roles: string[] }) {
  const sign = useDclAction<{ id: string }>("post", (b) => `/dcl/tranches/${b.id}/signature`, "Tranche signée.");
  const pay = useDclAction<{ id: string }>("post", (b) => `/dcl/tranches/${b.id}/versement`, "Versement enregistré.");
  const pastor = roles.includes("PASTEUR");
  const treasurer = roles.includes("TRESORIER");
  // « Signer » seulement s'il reste une signature que l'appelant peut apposer : jamais apres sa propre signature ni
  // une fois les deux signatures (pasteur + tresorier) reunies.
  const canSign = (t: TrancheItem) =>
    !t.signeParMoi && !(t.signePasteurLe && t.signeTresorierLe) && ((pastor && !t.signePasteurLe) || (treasurer && !t.signeTresorierLe));
  const canAct = has(roles, "PASTEUR", "TRESORIER");
  if (!tranches.length) return <p className="text-muted-foreground">Aucune tranche déblocable.</p>;
  return (
    <ul className="space-y-2">
      {tranches.map((t) => (
        <li key={t.id} className="rounded-lg border border-border p-2">
          {t.projet ? `${t.projet} · ` : ""}Tranche {t.rang} : {fmtAmount(t.montantUsd)} ({TRANCHE_LABELS[t.statut] ?? t.statut}) · bénéficiaire :{" "}
          {t.beneficiairePaiement}
          <p className="text-xs text-muted-foreground">
            Pasteur : {t.signePasteurLe ? fmtDate(t.signePasteurLe) : "à signer"} · Trésorier : {t.signeTresorierLe ? fmtDate(t.signeTresorierLe) : "à signer"}
          </p>
          {canAct && t.statut === "DEBLOCABLE" && (
            <div className="mt-1 flex gap-2">
              {canSign(t) && (
                <Button size="sm" variant="outline" loading={sign.isPending} onClick={() => sign.mutate({ id: t.id })}>
                  Signer
                </Button>
              )}
              {t.signePasteurLe && t.signeTresorierLe && (
                <Button size="sm" loading={pay.isPending} onClick={() => pay.mutate({ id: t.id })}>
                  Marquer versée
                </Button>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

// --- Membres -------------------------------------------------------------------------------------------------

interface Demande {
  id: string;
  statut: string;
  fidele: { userId: string; nom: string; responsabilite: string; responsabiliteAutre: string; departements: string[]; membreDepuisAnnee: number };
  projet: { id: string; titre: string };
  echeanceLe: string;
  joursRestants: number;
  horsDelai: boolean;
  motifRefus: string;
  decideRole: string;
}

interface Membres {
  inscritsDeclares: number;
  declaresParResponsabilite: Record<string, number>;
  declaresParDepartement: Record<string, number>;
  membresValides: { userId: string; nom: string; depuis: string; identiteVerifiee: boolean }[];
  aRelancer: { userId: string; nom: string; projet: string }[];
}

function DemandeRow({ id, d }: { id: string; d: Demande }) {
  const [motif, setMotif] = useState("");
  const decide = useDclAction<{ decision: string; motifRefus?: string }>("post", `/dcl/eglises/${id}/demandes/${d.id}/decision`, "Décision enregistrée.");
  const abstain = useDclAction("post", `/dcl/eglises/${id}/demandes/${d.id}/abstention`, "Abstention enregistrée.");
  const pending = d.statut === "EN_ATTENTE" || d.statut === "ESCALADE";
  return (
    <li className={`rounded-lg border p-3 ${d.horsDelai ? "bg-danger/5" : "border-border"}`}>
      <p className="font-medium">
        {d.fidele.nom} · « {d.projet.titre} »
      </p>
      <p className="text-xs text-muted-foreground">
        {d.fidele.responsabiliteAutre || d.fidele.responsabilite} · {d.fidele.departements.join(", ") || "-"} · membre depuis {d.fidele.membreDepuisAnnee} ·{" "}
        {DEMANDE_LABELS[d.statut] ?? d.statut}
        {pending ? ` · ${d.horsDelai ? "hors délai" : `${d.joursRestants} jour(s) restant(s)`} (échéance ${fmtDate(d.echeanceLe)})` : ""}
      </p>
      {d.motifRefus && <p className="text-xs">Motif : {d.motifRefus}</p>}
      {pending && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={decide.isPending} onClick={() => decide.mutate({ decision: "RECOMMANDER" })}>
              J&apos;atteste que cette personne est membre de notre communauté
            </Button>
            <Button size="sm" variant="outline" onClick={() => abstain.mutate(undefined)}>
              Conflit d&apos;intérêts : je m&apos;abstiens
            </Button>
          </div>
          <div className="flex gap-2">
            <Input aria-label="Motif du refus" placeholder="Motif du refus (obligatoire)" value={motif} onChange={(e) => setMotif(e.target.value)} />
            <Button size="sm" variant="danger" disabled={!motif.trim()} onClick={() => decide.mutate({ decision: "REFUSER", motifRefus: motif })}>
              Refuser
            </Button>
          </div>
        </div>
      )}
      {d.statut === "RECOMMANDE" && (
        <a href={apiFileHref(`/dcl/eglises/${id}/demandes/${d.id}/lettre.pdf`)} className="mt-1 inline-block text-sm text-primary hover:underline">
          Lettre de recommandation (PDF)
        </a>
      )}
    </li>
  );
}

export function CommunityMembers({ id }: { id: string }) {
  const demandes = useDcl<Demande[]>(`/dcl/eglises/${id}/demandes`);
  const membres = useDcl<Membres>(`/dcl/eglises/${id}/membres`);
  const [motifs, setMotifs] = useState<Record<string, string>>({});
  const retrait = useDclAction<{ userId: string; motif: string }>("post", (b) => `/dcl/eglises/${id}/adherents/${b.userId}/retrait`, "Retrait enregistré.");
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Membres" lead="Validation sous 5 jours de la qualité de membre des fidèles qui déposent un projet. Jamais de validation automatique." />
      <Block title="Membres à valider (dépôts de projets)">
        {demandes.isLoading ? (
          <Loading />
        ) : demandes.error instanceof ApiClientError && demandes.error.status === 403 ? (
          <p className="text-muted-foreground">Réservé au responsable religieux et à l&apos;Ambassadeur GCL.</p>
        ) : (demandes.data ?? []).length ? (
          <ul className="space-y-2">
            {(demandes.data ?? []).map((d) => (
              <DemandeRow key={d.id} id={id} d={d} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Aucune demande.</p>
        )}
      </Block>
      {membres.data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Block title="Inscrits déclarés (non vérifiés)">
            <p>{membres.data.inscritsDeclares} inscrit(s)</p>
            <p className="text-xs text-muted-foreground">
              {Object.entries(membres.data.declaresParDepartement)
                .map(([k, v]) => `${k} : ${v}`)
                .join(" · ")}
            </p>
          </Block>
          <Block title="Fidèles à relancer (projets en brouillon)">
            <SimpleTable headers={["Fidèle", "Projet"]} rows={membres.data.aRelancer.map((r) => [r.nom, r.projet])} />
          </Block>
          <Block title="Membres validés" className="lg:col-span-2">
            <SimpleTable
              headers={["Membre", "Depuis", "Identité vérifiée", "Retrait"]}
              rows={membres.data.membresValides.map((m) => [
                m.nom,
                fmtDate(m.depuis),
                m.identiteVerifiee ? "Oui" : "Non",
                <div key={m.userId} className="flex gap-1">
                  <Input
                    aria-label={`Motif du retrait de ${m.nom}`}
                    className="h-8"
                    value={motifs[m.userId] ?? ""}
                    onChange={(e) => setMotifs((x) => ({ ...x, [m.userId]: e.target.value }))}
                  />
                  <Button size="sm" variant="outline" disabled={!motifs[m.userId]?.trim()} onClick={() => retrait.mutate({ userId: m.userId, motif: motifs[m.userId] ?? "" })}>
                    Retirer
                  </Button>
                </div>,
              ])}
            />
          </Block>
        </div>
      )}
    </div>
  );
}

// --- Projets --------------------------------------------------------------------------------------------------

export function CommunityProjects({ id }: { id: string }) {
  const q = useDcl<{ parStatut: Record<string, number>; projets: (ProjetResume & { tranches?: TrancheItem[] })[] }>(`/dcl/eglises/${id}/projets`);
  const dash = useDcl<ChurchDashboard>(`/dcl/eglises/${id}/tableau-de-bord`);
  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorNote error={q.error} />;
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Projets de mes fidèles" lead="La fiche complète est visible après l'envoi par GCL." />
      <ul className="space-y-3">
        {q.data.projets.map((p) => (
          <li key={p.id} className="rounded-2xl border border-border bg-surface p-4 text-sm">
            <p className="font-medium">
              {p.titre} <StatutBadge statut={p.statut} />
            </p>
            <p className="text-muted-foreground">
              {p.porteur} {p.referenceCollecte ? `· ${p.referenceCollecte}` : ""} {p.montantCibleUsd ? `· cible ${fmtAmount(p.montantCibleUsd)}` : ""}
              {p.montantReuniPublie ? ` · réuni publié ${fmtAmount(p.montantReuniPublie.equivalentUsd)}` : ""}
            </p>
            {p.tranches?.length ? <TranchesList tranches={p.tranches} roles={dash.data?.mesRoles ?? []} /> : null}
          </li>
        ))}
        {!q.data.projets.length && <p className="text-muted-foreground">Aucun projet déposé.</p>}
      </ul>
    </div>
  );
}

// --- Collectes : PV, dons, presences ----------------------------------------------------------------------------

export function CommunityCollections({ id }: { id: string }) {
  const dash = useDcl<ChurchDashboard>(`/dcl/eglises/${id}/tableau-de-bord`);
  const tradition = dash.data?.eglise.tradition;
  const year = new Date().getFullYear();
  const cal = useDcl<Dimanche[]>(tradition ? `/dcl/dimanches?tradition=${tradition}&annee=${year}` : null);
  // Le PV d'une levee de fonds de decembre se saisit encore en janvier : l'annee precedente est aussi chargee.
  const calPrev = useDcl<Dimanche[]>(tradition ? `/dcl/dimanches?tradition=${tradition}&annee=${year - 1}` : null);
  const pvs = useDcl<PvItem[]>(`/dcl/eglises/${id}/pv-comptage`);
  const dons = useDcl<{ id: string; projet: string; montant: string; devise: string; canal: string; referenceOperateur: string; donateurNom: string; recuLe: string; affichageNomAutorise: boolean }[]>(
    `/dcl/eglises/${id}/dons`,
  );
  const projets = (dash.data?.fichesAPresenter ?? []) as ProjetResume[];
  const roles = dash.data?.mesRoles ?? [];
  const treasurer = roles.includes("TRESORIER");
  // §6.2 : le PV se saisit le jour meme de la levee de fonds, jamais avant (heure de Kinshasa) ; les plus recentes d'abord.
  const today = todayKinshasa();
  const levees = [...(calPrev.data ?? []), ...(cal.data ?? [])]
    .filter((d) => d.type === "LEVEE_FONDS" && d.id && d.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));
  const sessions = (cal.data ?? []).filter((d) => d.id && (d.type === "LEVEE_FONDS" || d.egliseHote?.id === id));

  const [dimancheId, setDimancheId] = useState("");
  const [lines, setLines] = useState<Record<string, { USD: string; CDF: string }>>({});
  const createPv = useDclAction<unknown>("post", "/dcl/pv-comptage", "PV enregistré : faites-le signer.");
  const [don, setDon] = useState({ projetId: "", canal: "MOBILE_MONEY", devise: "USD", montant: "", referenceOperateur: "", donateurNom: "", donateurContact: "", affichageNomAutorise: false });
  const recordDon = useDclAction<typeof don>("post", (b) => `/dcl/projets/${b.projetId}/dons`, "Don enregistré.");
  const [csv, setCsv] = useState({ projetId: "", contenuCsv: "" });
  const importCsv = useDclAction<typeof csv, { importees: number; rejetees: { ligne: number; motif: string }[] }>("post", (b) => `/dcl/projets/${b.projetId}/dons/import`, "Relevé importé.");
  const [scan, setScan] = useState({ dimancheId: "", qrCode: "", inscritSurPlace: false });
  const presence = useDclAction<typeof scan & { egliseId: string }, { fidele: string; dejaEnregistre: boolean }>("post", (b) => `/dcl/dimanches/${b.dimancheId}/presences`, "Présence enregistrée.");

  if (dash.isLoading) return <Loading />;
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Collectes" lead="GCL ne reçoit jamais l'argent : la plateforme enregistre les montants comptés et les dons déclarés sur le compte « Fonds des Bâtisseurs »." />
      <Block title="PV de comptage">
        <PvSignList pvs={pvs.data ?? []} />
      </Block>
      {treasurer && (
        <Block
          title="Saisir le PV de comptage"
          description="Le jour même de la levée de fonds, après la collecte : une ligne par projet présenté, montant en USD et en CDF. Verrouillage automatique à 3 signatures dont 1 membre extérieur."
        >
          <Field label="Levée de fonds" htmlFor="pv-dim" hint={levees.length ? undefined : "Aucune levée de fonds n'a encore eu lieu : le PV se saisit le jour même de la levée, pas avant."}>
            <Select id="pv-dim" value={dimancheId} onChange={(e) => setDimancheId(e.target.value)}>
              <option value="">Choisir</option>
              {levees.map((d) => (
                <option key={d.id!} value={d.id!}>
                  {fmtDate(d.date)} ({d.trimestre})
                </option>
              ))}
            </Select>
          </Field>
          {projets.map((p) => (
            <div key={p.id} className="grid gap-2 sm:grid-cols-3">
              <span className="self-center">{p.referenceCollecte ?? p.titre}</span>
              {(["USD", "CDF"] as const).map((dev) => (
                <Input
                  key={dev}
                  aria-label={`${p.titre} ${dev}`}
                  placeholder={dev}
                  inputMode="decimal"
                  value={lines[p.id]?.[dev] ?? ""}
                  onChange={(e) => setLines((x) => ({ ...x, [p.id]: { USD: x[p.id]?.USD ?? "", CDF: x[p.id]?.CDF ?? "", [dev]: e.target.value } }))}
                />
              ))}
            </div>
          ))}
          <Button
            disabled={!dimancheId}
            loading={createPv.isPending}
            onClick={() =>
              createPv.mutate({
                dimancheId,
                egliseId: id,
                lignes: Object.entries(lines).flatMap(([projetId, v]) =>
                  (["USD", "CDF"] as const).filter((dev) => v[dev]).map((dev) => ({ projetId, devise: dev, montant: v[dev] })),
                ),
              })
            }
          >
            Enregistrer le PV
          </Button>
          <ErrorNote error={createPv.error} />
        </Block>
      )}
      {treasurer && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Block title="Enregistrer un don Mobile Money ou un virement" description="Le nom du donateur n'est jamais affiché sans son accord.">
            <Select aria-label="Projet" value={don.projetId} onChange={(e) => setDon({ ...don, projetId: e.target.value })}>
              <option value="">Projet</option>
              {projets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.referenceCollecte ?? p.titre}
                </option>
              ))}
            </Select>
            <div className="grid grid-cols-3 gap-2">
              <Select aria-label="Canal" value={don.canal} onChange={(e) => setDon({ ...don, canal: e.target.value })}>
                <option value="MOBILE_MONEY">Mobile Money</option>
                <option value="VIREMENT">Virement</option>
              </Select>
              <Select aria-label="Devise" value={don.devise} onChange={(e) => setDon({ ...don, devise: e.target.value })}>
                <option>USD</option>
                <option>CDF</option>
              </Select>
              <Input aria-label="Montant" placeholder="Montant" value={don.montant} onChange={(e) => setDon({ ...don, montant: e.target.value })} />
            </div>
            <Input aria-label="Référence de l'opérateur" placeholder="Référence de l'opérateur" value={don.referenceOperateur} onChange={(e) => setDon({ ...don, referenceOperateur: e.target.value })} />
            <Input aria-label="Nom du donateur" placeholder="Nom du donateur (facultatif)" value={don.donateurNom} onChange={(e) => setDon({ ...don, donateurNom: e.target.value })} />
            <Input aria-label="Contact du donateur" placeholder="Téléphone du donateur (facultatif)" value={don.donateurContact} onChange={(e) => setDon({ ...don, donateurContact: e.target.value })} />
            <label className="flex items-start gap-2">
              <input type="checkbox" className={checkboxClass} checked={don.affichageNomAutorise} onChange={(e) => setDon({ ...don, affichageNomAutorise: e.target.checked })} />
              « J&apos;accepte que mon nom soit affiché »
            </label>
            <Button disabled={!don.projetId || !don.montant} loading={recordDon.isPending} onClick={() => recordDon.mutate(don)}>
              Enregistrer le don
            </Button>
          </Block>
          <Block title="Importer un relevé Mobile Money (CSV)" description="Colonnes : date;reference_collecte;reference_operateur;montant;devise;nom;contact;affichage_nom">
            <Select aria-label="Projet" value={csv.projetId} onChange={(e) => setCsv({ ...csv, projetId: e.target.value })}>
              <option value="">Projet</option>
              {projets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.referenceCollecte ?? p.titre}
                </option>
              ))}
            </Select>
            <Input
              type="file"
              accept=".csv,text/csv"
              aria-label="Fichier CSV"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  const text = await f.text();
                  setCsv((x) => ({ ...x, contenuCsv: text }));
                }
              }}
            />
            <Button disabled={!csv.projetId || !csv.contenuCsv} loading={importCsv.isPending} onClick={() => importCsv.mutate(csv)}>
              Importer
            </Button>
            {importCsv.data && (
              <p>
                {importCsv.data.importees} ligne(s) importée(s) ; {importCsv.data.rejetees.length} rejetée(s)
                {importCsv.data.rejetees.length ? ` : ${importCsv.data.rejetees.map((r) => `ligne ${r.ligne} (${r.motif})`).join(", ")}` : ""}.
              </p>
            )}
          </Block>
        </div>
      )}
      <Block title="Dons enregistrés">
        {dons.error ? (
          <p className="text-muted-foreground">Réservé au pasteur et au trésorier.</p>
        ) : (
          <SimpleTable
            headers={["Date", "Projet", "Montant", "Référence", "Donateur", "Reçu"]}
            rows={(dons.data ?? []).map((d) => [
              fmtDate(d.recuLe),
              d.projet,
              fmtAmount(d.montant, d.devise),
              d.referenceOperateur || "-",
              `${d.donateurNom || "Anonyme"}${d.affichageNomAutorise ? " (affichage accepté)" : ""}`,
              <a key={d.id} href={apiFileHref(`/dcl/dons/${d.id}/recu.pdf`)} className="text-primary hover:underline">
                PDF
              </a>,
            ])}
          />
        )}
      </Block>
      <Block title="Présences à la Session" description="Saisissez le code du QR code présenté par le fidèle. Un fidèle n'est compté qu'une fois par rendez-vous.">
        <Select aria-label="Rendez-vous" value={scan.dimancheId} onChange={(e) => setScan({ ...scan, dimancheId: e.target.value })}>
          <option value="">Rendez-vous</option>
          {sessions.map((d) => (
            <option key={d.id!} value={d.id!}>
              {fmtDate(d.date)} · {d.type === "LEVEE_FONDS" ? "levée de fonds" : "rendez-vous mensuel"}
            </option>
          ))}
        </Select>
        <Input aria-label="Code du QR" placeholder="Code du QR code" value={scan.qrCode} onChange={(e) => setScan({ ...scan, qrCode: e.target.value })} />
        <label className="flex items-start gap-2">
          <input type="checkbox" className={checkboxClass} checked={scan.inscritSurPlace} onChange={(e) => setScan({ ...scan, inscritSurPlace: e.target.checked })} />
          Inscrit sur place
        </label>
        <Button disabled={!scan.dimancheId || !scan.qrCode} loading={presence.isPending} onClick={() => presence.mutate({ ...scan, egliseId: id })}>
          Enregistrer la présence
        </Button>
        {presence.data && <p>{presence.data.fidele} {presence.data.dejaEnregistre ? "était déjà enregistré(e)." : "est enregistré(e)."}</p>}
        {presence.error instanceof ApiClientError && presence.error.code === "QR_INVALIDE" && (
          <p className="text-sm text-danger">
            QR code invalide : proposez l&apos;inscription sur place (
            <Link href={`${DCL_BASE}/${dash.data?.libelles.slug ?? "dimanche-du-contenu-local"}/inscription`} className="underline">
              formulaire d&apos;inscription
            </Link>
            ), puis scannez à nouveau.
          </p>
        )}
      </Block>
    </div>
  );
}

// --- Ressources --------------------------------------------------------------------------------------------------

export function CommunityResources({ id }: { id: string }) {
  const dash = useDcl<ChurchDashboard>(`/dcl/eglises/${id}/tableau-de-bord`);
  const tradition = dash.data?.eglise.tradition;
  const list = useDcl<Ressource[]>(tradition ? `/dcl/ressources?tradition=${tradition}` : null);
  const guide = useDcl<Ressource>(`/dcl/eglises/${id}/guide-du-mois`);
  const usage = useDclAction<{ rid: string; action: string; egliseId: string }>("post", (b) => `/dcl/ressources/${b.rid}/usages`, "Partage enregistré.");
  const share = (r: Ressource) => {
    usage.mutate({ rid: r.id, action: "PARTAGE_WHATSAPP", egliseId: id });
    window.open(`https://wa.me/?text=${encodeURIComponent(`${r.titre} · ${dash.data?.eglise.nom ?? ""}`)}`, "_blank", "noopener");
  };
  const groups: Record<string, Ressource[]> = {};
  for (const r of list.data ?? []) (groups[r.categorie] ??= []).push(r);
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title={`Ressources · ${dash.data?.libelles.kit ?? "Kit Foi et Prospérité"}`} />
      <Block title="Guide du mois">
        {guide.data ? (
          <GuideView r={guide.data} />
        ) : (
          <p className="text-muted-foreground">Aucun guide validé pour ce mois.</p>
        )}
      </Block>
      {Object.entries(groups).map(([cat, rows]) => (
        <Block key={cat} title={CATEGORIE_LABELS[cat] ?? cat}>
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  {r.moisCycle ? `${r.moisCycle}. ` : ""}
                  {r.titre}
                </span>
                {r.categorie === "MODELE" && (
                  <a href={apiFileHref(`/dcl/ressources/${r.id}/modele.pdf?egliseId=${id}`)} className="text-primary hover:underline">
                    PDF pré-rempli
                  </a>
                )}
                <button type="button" className="text-primary hover:underline" onClick={() => share(r)}>
                  Partager sur WhatsApp
                </button>
              </li>
            ))}
          </ul>
        </Block>
      ))}
    </div>
  );
}

function GuideView({ r }: { r: Ressource }) {
  return (
    <div className="space-y-2">
      <p className="font-semibold">{r.titre}</p>
      <p className="text-muted-foreground">{r.referencesTxt}</p>
      {r.sections?.map((s) => (
        <div key={s.titre}>
          <p className="font-medium">{s.titre}</p>
          <p className="whitespace-pre-line">{s.contenu}</p>
          {s.titre.toLowerCase().startsWith("après le sabbat") && r.apresSabbatHoraire && <p className="text-xs text-muted-foreground">Horaire retenu : {r.apresSabbatHoraire}</p>}
        </div>
      ))}
    </div>
  );
}

// --- Compte : roles, Ambassadeurs, charte, rapports, journal -------------------------------------------------------

interface EgliseDetail extends EgliseResume {
  libelles: Libelles;
  mesRoles: string[];
  roles: { id: string; userId: string; nom: string; email: string; role: string; rang: string; charteAcceptee: boolean }[];
}

export function CommunityAccount({ id }: { id: string }) {
  const q = useDcl<EgliseDetail>(`/dcl/eglises/${id}`);
  const membres = useDcl<Membres>(`/dcl/eglises/${id}/membres`);
  const journal = useDcl<{ entrees: { id: string; auteur: string; auteurRole: string; action: string; le: string }[]; recapHebdomadaireAmbassadeur: unknown[] }>(
    `/dcl/eglises/${id}/journal`,
  );
  const rapports = useDcl<{ id: string; trimestre: string; afficheLe: string | null; indicateurs: Record<string, unknown> }[]>(`/dcl/eglises/${id}/rapports`);
  const [rolesText, setRolesText] = useState<string | null>(null);
  const [amb, setAmb] = useState({ titulaireId: "", suppleantId: "" });
  const [trimestre, setTrimestre] = useState("");
  const saveRoles = useDclAction<{ roles: { email: string; role: string }[] }>("put", `/dcl/eglises/${id}/roles`, "Rôles enregistrés.");
  const saveAmb = useDclAction<{ titulaireId: string | null; suppleantId: string | null }>("put", `/dcl/eglises/${id}/ambassadeurs`, "Désignation enregistrée.");
  const charte = useDclAction("post", `/dcl/eglises/${id}/charte-ambassadeur`, "Charte acceptée.");
  const genRapport = useDclAction<{ trimestre: string }>("post", `/dcl/eglises/${id}/rapports`, "Rapport généré.");
  const affichage = useDclAction<{ rid: string }>("post", (b) => `/dcl/eglises/${id}/rapports/${b.rid}/affichage`, "Affichage confirmé.");
  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorNote error={q.error} />;
  const d = q.data;
  const pastor = d.mesRoles.includes("PASTEUR");
  const myAmb = d.roles.find((r) => r.role === "AMBASSADEUR" && !r.charteAcceptee);
  const editable = d.roles.filter((r) => r.role !== "AMBASSADEUR");
  const text = rolesText ?? editable.map((r) => `${r.email};${r.role}`).join("\n");
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Compte de la communauté" lead={`${d.nom} · ${d.libelles.sousEntree}`} />
      {myAmb && (
        <Block title="Charte de l'Ambassadeur GCL" description="Vos droits d'Ambassadeur s'ouvrent après l'acceptation de la charte (validation des membres sous 5 jours, code, calendrier, annonces, rapports ; jamais de signature financière).">
          <Button onClick={() => charte.mutate(undefined)} loading={charte.isPending}>
            J&apos;accepte la charte de l&apos;Ambassadeur GCL
          </Button>
        </Block>
      )}
      <Block title="Rôles du compte">
        <SimpleTable headers={["Personne", "Rôle", "Rang"]} rows={d.roles.map((r) => [`${r.nom} (${r.email})`, ROLE_EGLISE_LABELS[r.role] ?? r.role, r.rang || "-"])} />
        {pastor && (
          <>
            <Field label="Rôles (une ligne par personne : adresse;RÔLE, où RÔLE vaut PASTEUR, REFERENT, TRESORIER ou COMPTEUR_EXTERNE)" htmlFor="roles-txt">
              <Textarea id="roles-txt" value={text} onChange={(e) => setRolesText(e.target.value)} />
            </Field>
            <Button
              size="sm"
              loading={saveRoles.isPending}
              onClick={() =>
                saveRoles.mutate({
                  roles: text
                    .split("\n")
                    .map((l) => l.split(";").map((x) => x.trim()))
                    .filter(([e, r]) => e && r)
                    .map(([email, role]) => ({ email: email ?? "", role: (role ?? "").toUpperCase() })),
                })
              }
            >
              Enregistrer les rôles
            </Button>
          </>
        )}
      </Block>
      {pastor && (
        <Block title="Ambassadeur GCL" description="Titulaire et suppléant au plus, choisis parmi les membres validés dont l'identité est vérifiée. Révocable à tout moment.">
          {(["titulaireId", "suppleantId"] as const).map((k) => (
            <Field key={k} label={k === "titulaireId" ? "Titulaire" : "Suppléant"} htmlFor={`amb-${k}`}>
              <Select id={`amb-${k}`} value={amb[k]} onChange={(e) => setAmb({ ...amb, [k]: e.target.value })}>
                <option value="">Aucun (révocation)</option>
                {(membres.data?.membresValides ?? [])
                  .filter((m) => m.identiteVerifiee)
                  .map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.nom}
                    </option>
                  ))}
              </Select>
            </Field>
          ))}
          <Button size="sm" loading={saveAmb.isPending} onClick={() => saveAmb.mutate({ titulaireId: amb.titulaireId || null, suppleantId: amb.suppleantId || null })}>
            Enregistrer la désignation
          </Button>
        </Block>
      )}
      <Block title="Rapports trimestriels">
        <ul className="space-y-1">
          {(rapports.data ?? []).map((r) => (
            <li key={r.id}>
              {r.trimestre} · {r.afficheLe ? `affiché le ${fmtDate(r.afficheLe)}` : "affichage à confirmer"}
              {pastor && !r.afficheLe && (
                <Button size="sm" variant="outline" className="ml-2" onClick={() => affichage.mutate({ rid: r.id })}>
                  Confirmer l&apos;affichage
                </Button>
              )}
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <Input aria-label="Trimestre" placeholder="2027T1" value={trimestre} onChange={(e) => setTrimestre(e.target.value)} />
          <Button size="sm" disabled={!/^20\d{2}T[1-4]$/.test(trimestre)} onClick={() => genRapport.mutate({ trimestre })}>
            Générer le rapport
          </Button>
        </div>
      </Block>
      {journal.data && (
        <Block title="Journal des décisions" description={`Récapitulatif de la semaine (Ambassadeur) : ${journal.data.recapHebdomadaireAmbassadeur.length} décision(s).`}>
          <SimpleTable
            headers={["Date", "Auteur", "Rôle", "Action"]}
            rows={journal.data.entrees.slice(0, 50).map((e) => [fmtDate(e.le), e.auteur, ROLE_EGLISE_LABELS[e.auteurRole] ?? e.auteurRole, e.action])}
          />
        </Block>
      )}
    </div>
  );
}
