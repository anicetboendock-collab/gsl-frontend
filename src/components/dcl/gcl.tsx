"use client";

import Link from "next/link";
import { useState } from "react";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import {
  CATEGORIE_LABELS,
  DCL_BASE,
  EGLISE_STATUT_LABELS,
  JALONS,
  RESSOURCE_STATUT_LABELS,
  STATUT_PROJET_LABELS,
  TRADITIONS,
  TRADITION_META,
  TRANCHE_LABELS,
  apiFileHref,
  fmtAmount,
  fmtDate,
  fmtDepartage,
  type EgliseResume,
  type ProjetDetail,
  type ProjetResume,
  type Ressource,
  type StatutProjet,
  type Tradition,
} from "@/lib/dcl";
import {
  attestationErrors,
  avisBody,
  avisBudgetErrors,
  avisDecisionErrors,
  changedConditions,
  cycleEntries,
  cycleInvalidMonths,
  jobsErrors,
  parseParam,
  planErrors,
  resourceSchema,
  surveyErrors,
  zodErrors,
  type AvisDraft,
  type Errors,
  type PosteDraft,
  type TrancheDraft,
} from "@/lib/dcl-forms";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Select, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { FormModal, MotifModal } from "@/components/admin/motif-modal";
import { KyuConfirmModal } from "@/components/kyu/confirm-modal";
import { ConfirmButton, ModalTrigger, MotifButton, run } from "@/components/dcl/modals";
import { useToast } from "@/components/ui/toast";
import { Block, ErrorNote, Field, Frise, KeyValue, Loading, PageTitle, QueryBlock, SimpleTable, StatutBadge, checkboxClass, useDcl, useDclAction } from "@/components/dcl/ui";
import { AnnexError } from "@/components/admin-programme/kit";

const gclHref = (tab = "") => `${DCL_BASE}/gcl${tab ? `/${tab}` : ""}`;

const check = (set: (e: Errors) => void, found: Errors) => {
  set(found);
  return Object.keys(found).length === 0;
};

function Forbidden({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (error instanceof ApiClientError && error.status === 403 && error.code !== "MFA_REQUIRED")
    return <p className="text-sm text-muted-foreground">Cette rubrique n&apos;est pas ouverte à votre rôle.</p>;
  return <ErrorNote error={error} onRetry={onRetry} />;
}

// --- Suivi-evaluation ------------------------------------------------------------------------------------------

export function GclOverview() {
  const q = useDcl<Record<string, unknown> & { parTradition: Record<string, Record<string, number>> }>("/dcl/gcl/indicateurs");
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Foi et Prospérité · Suivi-évaluation" lead="Indicateurs du TDR, calculés à partir des données de la plateforme." />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <>
          <Forbidden error={q.error} onRetry={() => void q.refetch()} />
          <Link href={gclHref("kit")} className="text-primary hover:underline">
            Bibliothèque du Kit Foi et Prospérité
          </Link>
        </>
      ) : (
        q.data?.parTradition && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {(
                [
                  ["inscriptions", "Fidèles inscrits"],
                  ["participantsSessions", "Participants aux Sessions"],
                  ["projetsSoumis", "Projets soumis"],
                  ["projetsValides", "Projets validés"],
                  ["fichesProjetsEnvoyees", "Fiches-projets envoyées"],
                  ["projetsFinances", "Projets financés"],
                  ["jalonsM12Attestes", "Jalons M12 attestés"],
                  ["projetsMatures", "Projets matures"],
                ] as const
              ).map(([k, label]) => (
                <div key={k} className="rounded-2xl border border-border bg-surface p-4">
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="font-display text-2xl font-bold">{String(q.data[k] ?? 0)}</p>
                </div>
              ))}
            </div>
            <Block title="Par sous-entrée" action={<a className="text-sm text-primary hover:underline" href={apiFileHref("/dcl/gcl/indicateurs?export=csv")}>Export CSV</a>}>
              <SimpleTable
                headers={["Sous-entrée", "Communautés actives", "Inscrits", "Soumis", "Validés", "Financés"]}
                rows={Object.entries(q.data.parTradition).map(([t, v]) => [
                  TRADITION_META[t as Tradition]?.sousEntree ?? t,
                  v.communautesActives,
                  v.inscrits,
                  v.projetsSoumis,
                  v.projetsValides,
                  v.projetsFinances,
                ])}
              />
              <p>
                Part des femmes : {Math.round(Number(q.data.partFemmes ?? 0) * 100)} % · Part des jeunes : {Math.round(Number(q.data.partJeunes ?? 0) * 100)} %
              </p>
            </Block>
          </>
        )
      )}
    </div>
  );
}

// --- Communautes -----------------------------------------------------------------------------------------------

type ChurchStatus = "ACTIVE" | "SUSPENDUE" | "RETIREE";

const CHURCH_ACTIONS: Record<ChurchStatus, string> = { ACTIVE: "Activer", SUSPENDUE: "Suspendre", RETIREE: "Retirer" };

type ChurchDetail = Record<string, unknown> & { contactsDeclares?: Record<string, string>; fondsBanque?: string; roles?: { nom: string; role: string }[] };

/** Examen d'une communauté puis décision : la fiche et la décision sont deux fenêtres successives, jamais empilées. */
function ChurchReview({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useDcl<ChurchDetail>(`/dcl/gcl/eglises/${id}`);
  const act = useDclAction<{ id: string; statut: string; motif: string }>("post", (b) => `/dcl/eglises/${b.id}/activation`, "Statut mis à jour.");
  const [decision, setDecision] = useState<ChurchStatus | null>(null);
  const data = detail.data;
  const nom = String(data?.nom ?? "Communauté");

  async function decide(statut: ChurchStatus, motif: string) {
    if (await run(act, { id, statut, motif })) onClose();
  }

  if (decision === "ACTIVE") {
    return (
      <KyuConfirmModal
        open
        onClose={() => setDecision(null)}
        title={`Activation : ${nom}`}
        description="La communauté recevra son code, apparaîtra dans la liste des partenaires et pourra recevoir des projets."
        confirmLabel="Confirmer l'activation"
        onConfirm={() => decide("ACTIVE", "")}
      >
        <p className="text-sm text-muted-foreground">Confirmez que le responsable a été appelé et les pièces contrôlées.</p>
      </KyuConfirmModal>
    );
  }
  if (decision) {
    return (
      <MotifModal
        open
        onClose={() => setDecision(null)}
        title={`${decision === "SUSPENDUE" ? "Suspension" : "Retrait"} : ${nom}`}
        description="La communauté ne recevra plus de projets."
        confirmLabel={decision === "SUSPENDUE" ? "Confirmer la suspension" : "Confirmer le retrait"}
        help="Au moins 10 caractères. Le motif est enregistré avec la décision."
        danger
        onConfirm={(motif) => decide(decision, motif)}
      />
    );
  }
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={nom}
      description={data ? `${String(data.denomination ?? "")} · ${String(data.ville ?? "")}` : undefined}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Fermer
          </Button>
          {data &&
            (["SUSPENDUE", "RETIREE", "ACTIVE"] as const).map((statut) => (
              <Button key={statut} type="button" variant={statut === "ACTIVE" ? "primary" : "outline"} onClick={() => setDecision(statut)}>
                {CHURCH_ACTIONS[statut]}
              </Button>
            ))}
        </>
      }
    >
      <QueryBlock query={detail}>
        {(d) => (
          <div className="text-sm">
            <KeyValue
              items={[
                ["Téléphone", String(d.telephone || "-")],
                ["Courriel", String(d.courriel || "-")],
                ["Compte « Fonds des Bâtisseurs »", d.fondsBanque || "-"],
                ["Mobile Money", String(d.fondsMobileRef || "-")],
                ["Contacts déclarés", Object.entries(d.contactsDeclares ?? {}).map(([k, v]) => `${k} : ${v}`).join(" · ") || "-"],
                ["Rôles", (d.roles ?? []).map((r) => `${r.nom} (${r.role})`).join(", ") || "-"],
              ]}
            />
          </div>
        )}
      </QueryBlock>
    </Modal>
  );
}

export function GclChurches() {
  const [statut, setStatut] = useState("EN_ATTENTE");
  const q = useDcl<(EgliseResume & { codeEglise: string | null; membresValides: number; inscritsDeclares: number; creeLe: string })[]>(
    `/dcl/gcl/eglises${statut ? `?statut=${statut}` : ""}`,
  );
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Administration des communautés" lead="Vérification (appel du responsable, contrôle des pièces), activation, suspension." />
      <Select aria-label="Statut" className="max-w-xs" value={statut} onChange={(e) => setStatut(e.target.value)}>
        <option value="">Tous</option>
        {Object.entries(EGLISE_STATUT_LABELS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <Forbidden error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <SimpleTable
          headers={["Communauté", "Sous-entrée", "Statut", "Code", "Membres validés / inscrits", ""]}
          rows={(q.data ?? []).map((e) => [
            `${e.nom} (${e.ville})`,
            e.sousEntree,
            EGLISE_STATUT_LABELS[e.statut] ?? e.statut,
            e.codeEglise ?? "-",
            `${e.membresValides} / ${e.inscritsDeclares}`,
            <Button key={e.id} size="sm" variant="outline" onClick={() => setSelected(e.id)}>
              Examiner
            </Button>,
          ])}
          empty="Aucune communauté pour ce statut."
        />
      )}
      {selected && <ChurchReview id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

// --- File d'etude --------------------------------------------------------------------------------------------------

export function GclQueue() {
  const [statut, setStatut] = useState("SOUMIS");
  const q = useDcl<(ProjetResume & { alerteJ10: boolean })[]>(`/dcl/gcl/projets${statut ? `?statut=${statut}` : ""}`);
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="File d'étude des projets" lead="Viabilité, marché, conformité, absence de prête-nom." />
      <Select aria-label="Statut" className="max-w-xs" value={statut} onChange={(e) => setStatut(e.target.value)}>
        <option value="">Tous</option>
        {Object.entries(STATUT_PROJET_LABELS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <Forbidden error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <SimpleTable
          headers={["Projet", "Communauté", "Statut", "Soumis le", "Trimestre visé"]}
          rows={(q.data ?? []).map((p) => [
            <Link key={p.id} href={gclHref(`projets/${p.id}`)} className="font-medium text-primary hover:underline">
              {p.titre}
            </Link>,
            p.eglise ? `${p.eglise.nom} (${p.eglise.ville})` : "-",
            <span key="s" className="flex items-center gap-1">
              <StatutBadge statut={p.statut} />
              {p.alerteJ10 && <span className="text-xs font-semibold text-danger">J-10</span>}
            </span>,
            fmtDate(p.soumisLe),
            p.trimestreCollecte || "-",
          ])}
        />
      )}
    </div>
  );
}

const AVIS_LABELS = { viabilite: "Viabilité", marche: "Marché", conformiteLoi: "Conformité à la loi" } as const;

/** Avis écrit en modale à étapes ; les étapes « Budget » ne sont présentées que pour une validation. */
function AvisModal({ id, onClose }: { id: string; onClose: () => void }) {
  const [f, setF] = useState<AvisDraft>({ viabilite: "", marche: "", conformiteLoi: "", absencePreteNom: false, decision: "VALIDE", commentaire: "", montantCibleUsd: "" });
  const [postes, setPostes] = useState<PosteDraft[]>([{ libelle: "", montantUsd: "" }]);
  const [tranches, setTranches] = useState<TrancheDraft[]>([{ rang: 1, montantUsd: "", jalonRequis: "", beneficiairePaiement: "Porteur du projet" }]);
  const [errors, setErrors] = useState<Errors>({});
  const avis = useDclAction<Record<string, unknown>>("post", `/dcl/projets/${id}/avis`, "Avis enregistré.");
  const valide = f.decision === "VALIDE";

  const analysis = (
    <div className="space-y-3 text-sm">
      {(["viabilite", "marche", "conformiteLoi"] as const).map((k) => (
        <Field key={k} label={AVIS_LABELS[k]} htmlFor={`avis-${k}`}>
          <Textarea id={`avis-${k}`} rows={3} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
        </Field>
      ))}
      <label className="flex items-start gap-2">
        <input type="checkbox" className={checkboxClass} checked={f.absencePreteNom} onChange={(e) => setF({ ...f, absencePreteNom: e.target.checked })} />
        Absence de prête-nom constatée
      </label>
    </div>
  );

  const decision = (
    <div className="space-y-3">
      <Field label="Décision" htmlFor="avis-dec">
        <Select id="avis-dec" value={f.decision} onChange={(e) => setF({ ...f, decision: e.target.value })}>
          <option value="VALIDE">Validé</option>
          <option value="A_RETRAVAILLER">À retravailler</option>
        </Select>
      </Field>
      {valide && (
        <Field label="Montant cible (USD)" htmlFor="avis-cible" error={errors.montantCibleUsd}>
          <Input id="avis-cible" inputMode="decimal" value={f.montantCibleUsd} onChange={(e) => setF({ ...f, montantCibleUsd: e.target.value })} />
        </Field>
      )}
      <Field label={valide ? "Commentaire" : "Retour écrit motivé (obligatoire, 10 caractères au moins)"} htmlFor="avis-com" error={errors.commentaire}>
        <Textarea id="avis-com" rows={4} value={f.commentaire} onChange={(e) => setF({ ...f, commentaire: e.target.value })} />
      </Field>
    </div>
  );

  const budget = (
    <div className="space-y-3 text-sm">
      <p className="font-medium">Postes budgétaires</p>
      {postes.map((p, i) => (
        <div key={i} className="grid grid-cols-2 gap-2">
          <Input aria-label="Libellé" placeholder="Libellé" value={p.libelle} onChange={(e) => setPostes(postes.map((x, j) => (j === i ? { ...x, libelle: e.target.value } : x)))} />
          <Input aria-label="Montant USD" placeholder="USD" inputMode="decimal" value={p.montantUsd} onChange={(e) => setPostes(postes.map((x, j) => (j === i ? { ...x, montantUsd: e.target.value } : x)))} />
        </div>
      ))}
      <FieldError message={errors.postes} />
      <Button type="button" size="sm" variant="ghost" onClick={() => setPostes([...postes, { libelle: "", montantUsd: "" }])}>
        Ajouter un poste
      </Button>
      <p className="font-medium">Tranches et jalons (la première au financement, les suivantes après un jalon attesté)</p>
      {tranches.map((t, i) => (
        <div key={t.rang} className="grid gap-2 sm:grid-cols-4">
          <span className="self-center">Tranche {t.rang}</span>
          <Input aria-label="Montant" placeholder="USD" inputMode="decimal" value={t.montantUsd} onChange={(e) => setTranches(tranches.map((x, j) => (j === i ? { ...x, montantUsd: e.target.value } : x)))} />
          <Select aria-label="Jalon requis" disabled={t.rang === 1} value={t.jalonRequis} onChange={(e) => setTranches(tranches.map((x, j) => (j === i ? { ...x, jalonRequis: e.target.value } : x)))}>
            <option value="">{t.rang === 1 ? "Au financement" : "Jalon"}</option>
            {JALONS.map((jl) => (
              <option key={jl}>{jl}</option>
            ))}
          </Select>
          <Input aria-label="Bénéficiaire" value={t.beneficiairePaiement} onChange={(e) => setTranches(tranches.map((x, j) => (j === i ? { ...x, beneficiairePaiement: e.target.value } : x)))} />
        </div>
      ))}
      <FieldError message={errors.tranches} />
      <Button type="button" size="sm" variant="ghost" onClick={() => setTranches([...tranches, { rang: tranches.length + 1, montantUsd: "", jalonRequis: "M3", beneficiairePaiement: "Fournisseur" }])}>
        Ajouter une tranche
      </Button>
    </div>
  );

  const body = avisBody(f, postes, tranches);
  const recap = (
    <div className="space-y-3 text-sm">
      <KeyValue
        items={[
          ["Décision", valide ? "Validé" : "À retravailler"],
          ["Prête-nom", f.absencePreteNom ? "Absence constatée" : "Absence non constatée"],
          ["Montant cible", valide ? fmtAmount(body.montantCibleUsd) : "-"],
          ["Postes / tranches", valide ? `${body.postesBudget.length} / ${body.tranches.length}` : "-"],
        ]}
      />
      {f.commentaire && <p className="whitespace-pre-line">{f.commentaire}</p>}
      <p className="rounded-lg bg-warning/10 p-3">L&apos;avis écrit est communiqué au porteur et ne peut pas être retiré.</p>
      <ErrorNote error={avis.error} />
    </div>
  );

  return (
    <MultiStepModal
      open
      onClose={onClose}
      title="Avis écrit de GCL"
      size="lg"
      submitLabel="Enregistrer l'avis"
      submitting={avis.isPending}
      onSubmit={async () => {
        if (await run(avis, avisBody(f, postes, tranches))) onClose();
      }}
      steps={[
        { id: "analyse", label: "Analyse", content: analysis },
        { id: "decision", label: "Décision", validate: () => check(setErrors, avisDecisionErrors(f)), content: decision },
        ...(valide ? [{ id: "budget", label: "Budget et tranches", validate: () => check(setErrors, avisBudgetErrors(postes, tranches)), content: budget }] : []),
        { id: "confirmation", label: "Confirmation", content: recap },
      ]}
    />
  );
}

const NEXT_STATUS: Partial<Record<StatutProjet, StatutProjet[]>> = {
  SOUMIS: ["EN_ETUDE", "ABANDONNE"],
  EN_ETUDE: ["EN_STRUCTURATION", "ABANDONNE"],
  EN_STRUCTURATION: ["EN_ETUDE", "ABANDONNE"],
  VALIDE: ["ABANDONNE"],
  ENVOYE_EGLISE: ["EN_COLLECTE", "ABANDONNE"],
  EN_COLLECTE: ["FINANCE", "PARTIELLEMENT_FINANCE", "ABANDONNE"],
  PARTIELLEMENT_FINANCE: ["ENVOYE_EGLISE", "FINANCE", "ABANDONNE"],
  FINANCE: ["ABANDONNE"],
  EN_ACCOMPAGNEMENT: ["MATURE", "ABANDONNE"],
};

function StatusModal({ id, vers, onClose }: { id: string; vers: StatutProjet; onClose: () => void }) {
  const [motif, setMotif] = useState("");
  const statut = useDclAction<{ vers: string; motif: string }>("post", `/dcl/projets/${id}/statut`, "Statut modifié.");
  return (
    <FormModal
      open
      onClose={onClose}
      size="sm"
      title={`Passage au statut « ${STATUT_PROJET_LABELS[vers]} »`}
      description="Le changement est inscrit dans l'historique du projet."
      submitLabel="Confirmer le changement"
      onSubmit={async () => {
        if (await run(statut, { vers, motif })) onClose();
      }}
    >
      <div className="space-y-3">
        <Field label="Motif (facultatif)" htmlFor="statut-motif">
          <Textarea id="statut-motif" rows={3} value={motif} onChange={(e) => setMotif(e.target.value)} />
        </Field>
        <ErrorNote error={statut.error} />
      </div>
    </FormModal>
  );
}

function StatusButtons({ projet }: { projet: ProjetDetail }) {
  const statut = useDclAction<{ vers: string; motif: string }>("post", `/dcl/projets/${projet.id}/statut`, "Statut modifié.");
  const envoi = useDclAction("post", `/dcl/projets/${projet.id}/envoi-eglise`, "Fiche-projet envoyée à la communauté.");
  return (
    <div className="flex flex-wrap gap-2">
      {(NEXT_STATUS[projet.statut] ?? []).map((s) =>
        s === "ABANDONNE" ? (
          <MotifButton
            key={s}
            label={STATUT_PROJET_LABELS[s]}
            variant="danger"
            title="Abandon du projet"
            description="Décision définitive : le projet sort du parcours."
            confirmLabel="Confirmer l'abandon"
            danger
            onConfirm={(motif) => run(statut, { vers: s, motif })}
          />
        ) : (
          <ModalTrigger key={s} label={STATUT_PROJET_LABELS[s]}>
            {(close) => <StatusModal id={projet.id} vers={s} onClose={close} />}
          </ModalTrigger>
        ),
      )}
      {projet.statut === "VALIDE" && (
        <ConfirmButton
          label="Envoyer à l'Église"
          variant="primary"
          title="Envoi de la fiche-projet"
          description="La communauté verra la fiche complète du projet. L'envoi ne peut pas être repris."
          confirmLabel="Confirmer l'envoi"
          onConfirm={() => run(envoi, undefined)}
        />
      )}
    </div>
  );
}

function MentorModal({ id, onClose }: { id: string; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const setMentor = useDclAction<{ email: string | null }>("post", `/dcl/projets/${id}/mentor`, "Mentor attribué.");
  return (
    <FormModal
      open
      onClose={onClose}
      size="sm"
      title="Mentor du projet"
      description="Un champ vide retire le mentor en place."
      submitLabel="Attribuer"
      onSubmit={async () => {
        if (await run(setMentor, { email: email || null })) onClose();
      }}
    >
      <div className="space-y-3">
        <Field label="Adresse du mentor" htmlFor="mentor-email">
          <Input id="mentor-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <ErrorNote error={setMentor.error} />
      </div>
    </FormModal>
  );
}

function JobsModal({ id, onClose }: { id: string; onClose: () => void }) {
  const [emplois, setEmplois] = useState({ periode: "", emplois: "" });
  const [errors, setErrors] = useState<Errors>({});
  const save = useDclAction<{ periode: string; emplois: number }>("post", `/dcl/projets/${id}/emplois`, "Emplois enregistrés.");
  return (
    <FormModal
      open
      onClose={onClose}
      size="sm"
      title="Déclaration des emplois"
      submitLabel="Enregistrer les emplois"
      onSubmit={async () => {
        if (!check(setErrors, jobsErrors(emplois.periode, emplois.emplois))) return;
        if (await run(save, { periode: emplois.periode, emplois: Number(emplois.emplois) })) onClose();
      }}
    >
      <div className="space-y-3">
        <Field label="Trimestre (date)" htmlFor="emp-periode" error={errors.periode}>
          <Input id="emp-periode" type="date" value={emplois.periode} onChange={(e) => setEmplois({ ...emplois, periode: e.target.value })} />
        </Field>
        <Field label="Emplois" htmlFor="emp-nombre" error={errors.emplois}>
          <Input id="emp-nombre" inputMode="numeric" value={emplois.emplois} onChange={(e) => setEmplois({ ...emplois, emplois: e.target.value })} />
        </Field>
        <ErrorNote error={save.error} />
      </div>
    </FormModal>
  );
}

function MaturityModal({ id, conditions, onClose }: { id: string; conditions: NonNullable<ProjetDetail["maturite"]>; onClose: () => void }) {
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const save = useDclAction<{ conditions: { code: string; remplie: boolean }[] }>("put", `/dcl/projets/${id}/maturite`, "Conditions enregistrées.");
  const changed = changedConditions(conditions, draft);
  return (
    <FormModal
      open
      onClose={onClose}
      title="Conditions de maturité"
      description="Cochez uniquement les conditions vérifiées sur pièces."
      submitLabel="Enregistrer les conditions"
      canSubmit={changed.length > 0}
      onSubmit={async () => {
        if (await run(save, { conditions: changed })) onClose();
      }}
    >
      <div className="space-y-2 text-sm">
        {conditions.map((c) => (
          <label key={c.code} className="flex items-start gap-2">
            <input type="checkbox" className={checkboxClass} checked={draft[c.code] ?? c.remplie} onChange={(e) => setDraft({ ...draft, [c.code]: e.target.checked })} />
            {c.libelle}
          </label>
        ))}
        <ErrorNote error={save.error} />
      </div>
    </FormModal>
  );
}

function AttestModal({ jalon, onClose }: { jalon: NonNullable<ProjetDetail["jalons"]>[number]; onClose: () => void }) {
  const [attestationGclId, setAttestationGclId] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const attest = useDclAction<{ jalonId: string; attestationGclId?: string | null; commentaire: string }>("post", (b) => `/dcl/jalons/${b.jalonId}/attestation`, "Jalon attesté.");
  return (
    <FormModal
      open
      onClose={onClose}
      title={`Attestation du jalon ${jalon.code}`}
      description="L'attestation est définitive et peut rendre une tranche déblocable."
      submitLabel="Confirmer l'attestation"
      onSubmit={async () => {
        if (!check(setErrors, attestationErrors(jalon.code, attestationGclId, commentaire))) return;
        if (await run(attest, { jalonId: jalon.id, attestationGclId: attestationGclId || null, commentaire })) onClose();
      }}
    >
      <div className="space-y-3">
        {jalon.code === "M12" && (
          <Field label="Identifiant de l'Attestation GCL (obligatoire)" htmlFor="att-id" error={errors.attestationGclId}>
            <Input id="att-id" value={attestationGclId} onChange={(e) => setAttestationGclId(e.target.value)} />
          </Field>
        )}
        <Field label="Commentaire (pièces vérifiées)" htmlFor="att-com" hint="10 caractères au moins." error={errors.commentaire}>
          <Textarea id="att-com" rows={4} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
        </Field>
        <ErrorNote error={attest.error} />
      </div>
    </FormModal>
  );
}

function ProjectMessageModal({ id, onClose }: { id: string; onClose: () => void }) {
  const [msg, setMsg] = useState("");
  const send = useDclAction<{ corps: string }>("post", `/dcl/projets/${id}/messages`, "Message envoyé.");
  return (
    <FormModal
      open
      onClose={onClose}
      title="Message au porteur du projet"
      submitLabel="Envoyer"
      canSubmit={!!msg.trim()}
      onSubmit={async () => {
        if (await run(send, { corps: msg })) onClose();
      }}
    >
      <div className="space-y-3">
        <Textarea aria-label="Message" rows={6} value={msg} onChange={(e) => setMsg(e.target.value)} />
        <ErrorNote error={send.error} />
      </div>
    </FormModal>
  );
}

export function GclProject({ id }: { id: string }) {
  const q = useDcl<ProjetDetail>(`/dcl/projets/${id}`);
  const messages = useDcl<{ id: string; auteur: string; deGcl: boolean; corps: string; le: string }[]>(`/dcl/projets/${id}/messages`);
  if (q.isLoading) return <Loading />;
  if (!q.data?.statut) return <Forbidden error={q.error} onRetry={() => void q.refetch()} />;
  const p = q.data;
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title={p.titre} lead={<StatutBadge statut={p.statut} />} />
      <Frise statut={p.statut} historique={p.historique} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Block title="Projet">
          <KeyValue
            items={[
              ["Porteur", `${p.porteur ?? ""} (${p.porteurFiche?.email ?? ""})`],
              ["Identité vérifiée", p.porteurFiche?.identiteVerifiee ? "Oui" : "Non"],
              ["Communauté", p.eglise ? `${p.eglise.nom} · ${p.eglise.sousEntree}` : "-"],
              ["Secteur", p.secteur || "-"],
              ["Besoin estimé", fmtAmount(p.besoinEstimeUsd)],
              ["Plan d'affaires joint", p.businessPlanId ?? "-"],
              ["Montant cible", fmtAmount(p.montantCibleUsd)],
              ["Référence de collecte", p.referenceCollecte ?? "-"],
              ["Montant réuni (total compté)", fmtAmount(p.montantReuniTotal?.equivalentUsd)],
            ]}
          />
          <p className="whitespace-pre-line">{p.description}</p>
          <p className="whitespace-pre-line text-muted-foreground">{p.marcheVise}</p>
          {p.pieces?.map((pc) => (
            <p key={pc.id}>Pièce : {pc.libelle}</p>
          ))}
        </Block>
        <Block title="Statut et envoi">
          <StatusButtons projet={p} />
          {["VALIDE", "ENVOYE_EGLISE", "EN_COLLECTE", "FINANCE", "PARTIELLEMENT_FINANCE", "EN_ACCOMPAGNEMENT", "MATURE"].includes(p.statut) && (
            <a className="text-primary hover:underline" href={apiFileHref(`/dcl/projets/${p.id}/fiche-projet.pdf`)}>
              Fiche-projet (PDF)
            </a>
          )}
          <ul className="text-xs text-muted-foreground">
            {p.historique?.map((h, i) => (
              <li key={i}>
                {fmtDate(h.le)} : {STATUT_PROJET_LABELS[h.vers] ?? h.vers} · {h.par}
                {h.motif ? ` (${h.motif})` : ""}
              </li>
            ))}
          </ul>
        </Block>
        {["SOUMIS", "EN_ETUDE", "EN_STRUCTURATION"].includes(p.statut) && (
          <Block title="Avis écrit de GCL" description="Viabilité, marché, conformité, absence de prête-nom, puis décision." className="lg:col-span-2">
            <ModalTrigger label="Rédiger l'avis" variant="primary" size="md">
              {(close) => <AvisModal id={p.id} onClose={close} />}
            </ModalTrigger>
          </Block>
        )}
        <Block title="Tranches et jalons" description="La plateforme n'effectue aucun versement : elle suit les statuts.">
          {p.tranches?.map((t) => (
            <p key={t.id}>
              Tranche {t.rang} : {fmtAmount(t.montantUsd)} · {TRANCHE_LABELS[t.statut] ?? t.statut}
              {t.jalonRequis ? ` (après ${t.jalonRequis})` : ""}
            </p>
          ))}
          {!p.tranches?.length && !p.jalons?.length && <p className="text-muted-foreground">Aucune tranche ni jalon pour le moment.</p>}
          {p.jalons?.map((jl) => (
            <div key={jl.id} className="rounded-lg border border-border p-2">
              <p>
                {jl.libelle} · échéance {fmtDate(jl.echeance)} {jl.attesteLe ? `· attesté le ${fmtDate(jl.attesteLe)}` : ""}
              </p>
              {!jl.attesteLe && p.statut === "EN_ACCOMPAGNEMENT" && (
                <ModalTrigger label="Attester" className="mt-1">
                  {(close) => <AttestModal jalon={jl} onClose={close} />}
                </ModalTrigger>
              )}
            </div>
          ))}
        </Block>
        <Block title="Accompagnement">
          <div className="flex flex-wrap items-center gap-2">
            <p>Mentor : {p.mentor ?? "-"}</p>
            <ModalTrigger label="Attribuer un mentor">{(close) => <MentorModal id={p.id} onClose={close} />}</ModalTrigger>
          </div>
          {/* Le libelle du bouton tient dans la carte, quelle que soit sa largeur. */}
          <div className="flex flex-wrap items-center gap-2" data-testid="emplois-form">
            <ModalTrigger label="Déclarer les emplois" className="shrink-0 whitespace-nowrap">
              {(close) => <JobsModal id={p.id} onClose={close} />}
            </ModalTrigger>
          </div>
          <p className="font-medium">Conditions de maturité</p>
          <ul className="space-y-1">
            {p.maturite?.map((c) => (
              <li key={c.code}>
                {c.libelle} : <strong>{c.remplie ? "remplie" : "non remplie"}</strong>
              </li>
            ))}
          </ul>
          {!!p.maturite?.length && (
            <ModalTrigger label="Mettre à jour les conditions">{(close) => <MaturityModal id={p.id} conditions={p.maturite ?? []} onClose={close} />}</ModalTrigger>
          )}
        </Block>
        <Block title="Messagerie du projet">
          <QueryBlock query={messages}>
            {(rows) =>
              rows.length ? (
                <ul className="space-y-1">
                  {rows.map((m) => (
                    <li key={m.id}>
                      <span className="text-xs text-muted-foreground">
                        {m.auteur} · {fmtDate(m.le)} :
                      </span>{" "}
                      {m.corps}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">Aucun message.</p>
              )
            }
          </QueryBlock>
          <ModalTrigger label="Écrire un message">{(close) => <ProjectMessageModal id={p.id} onClose={close} />}</ModalTrigger>
        </Block>
      </div>
    </div>
  );
}

// --- Accompagnement, fideles, signalements, retraits ----------------------------------------------------------------

export function GclAccompaniment() {
  const q = useDcl<(ProjetResume & { mentor: string | null; jalon: string | null; echeance: string | null; retardJours: number })[]>("/dcl/gcl/accompagnement");
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Suivi de l'accompagnement" lead="24 mois, jalons M3, M6, M12, M18, M24." />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <Forbidden error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <SimpleTable
          headers={["Projet", "Prochain jalon", "Échéance", "Retard", "Mentor"]}
          rows={(q.data ?? []).map((p) => [
            <Link key={p.id} href={gclHref(`projets/${p.id}`)} className="text-primary hover:underline">
              {p.titre}
            </Link>,
            p.jalon ?? "-",
            fmtDate(p.echeance),
            p.retardJours ? <span className="font-semibold text-danger">{p.retardJours} j</span> : "-",
            p.mentor ?? "-",
          ])}
        />
      )}
    </div>
  );
}

export function GclFideles() {
  const [filter, setFilter] = useState("a_verifier");
  const q = useDcl<{ userId: string; nom: string; email: string; ville: string; identiteVerifieeLe: string | null; communaute: EgliseResume | null; communauteNonPartenaire: string }[]>(
    `/dcl/gcl/fideles?identite=${filter}`,
  );
  const verify = useDclAction<{ userId: string; verifiee: boolean }>("post", (b) => `/dcl/gcl/fideles/${b.userId}/identite`, "Identité mise à jour.");
  const { push } = useToast();
  async function exportData(userId: string): Promise<boolean> {
    try {
      const res = await apiClient.get<unknown>(`/dcl/gcl/fideles/${userId}/export`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `donnees-fidele-${userId}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return true;
    } catch (e) {
      push({ title: errorMessage(e), variant: "error" });
      return false;
    }
  }
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Fidèles inscrits" lead="Vérification de la pièce d'identité (palier 2) ; export des données personnelles sur demande adressée à protection.donnees@generationcontenulocal.cd." />
      <Select aria-label="Filtre" className="max-w-xs" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="a_verifier">Identité à vérifier</option>
        <option value="verifiee">Identité vérifiée</option>
      </Select>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <Forbidden error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <SimpleTable
          headers={["Fidèle", "Communauté", "Identité", ""]}
          rows={(q.data ?? []).map((f) => [
            `${f.nom} (${f.email})`,
            f.communaute?.nom ?? f.communauteNonPartenaire ?? "-",
            f.identiteVerifieeLe ? `Vérifiée le ${fmtDate(f.identiteVerifieeLe)}` : "À vérifier",
            <div key={f.userId} className="flex flex-wrap gap-2">
              <ConfirmButton
                label={f.identiteVerifieeLe ? "Annuler la vérification" : "Identité vérifiée"}
                title={f.identiteVerifieeLe ? `Annulation de la vérification : ${f.nom}` : `Vérification d'identité : ${f.nom}`}
                description={f.identiteVerifieeLe ? "Le fidèle ne pourra plus déposer de projet tant que son identité n'est pas revérifiée." : "Confirmez avoir contrôlé la pièce d'identité."}
                confirmLabel={f.identiteVerifieeLe ? "Confirmer l'annulation" : "Confirmer la vérification"}
                onConfirm={() => run(verify, { userId: f.userId, verifiee: !f.identiteVerifieeLe })}
              />
              <ConfirmButton
                label="Exporter"
                variant="ghost"
                title={`Export des données : ${f.nom}`}
                description="Le fichier contient des données personnelles, dont l'appartenance religieuse. À ne faire que sur demande de la personne."
                confirmLabel="Télécharger le fichier"
                onConfirm={() => exportData(f.userId)}
              />
            </div>,
          ])}
          empty="Aucun fidèle pour ce filtre."
        />
      )}
    </div>
  );
}

const SIGNALEMENT_STATUTS: Record<string, string> = { OUVERT: "Ouvert", EN_TRAITEMENT: "En traitement", CLOS: "Clos" };

export function GclSignalements() {
  const s = useDcl<{ id: string; reference: string; nature: string; statut: string; description: string; contact: string; projet: { titre: string } | null; eglise: EgliseResume | null; creeLe: string }[]>(
    "/dcl/gcl/signalements",
  );
  const r = useDcl<{ id: string; eglise: EgliseResume; membre: { nom: string }; motif: string; statut: string; creeLe: string }[]>("/dcl/gcl/retraits");
  const upd = useDclAction<{ id: string; statut: string }>("patch", (b) => `/dcl/gcl/signalements/${b.id}`, "Signalement mis à jour.");
  const dec = useDclAction<{ id: string; appliquer: boolean }>("post", (b) => `/dcl/gcl/retraits/${b.id}/decision`, "Décision enregistrée.");
  const [pending, setPending] = useState<{ id: string; reference: string; statut: string } | null>(null);
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Signalements et retraits" />
      <Block title="Signalements « Signaler un abus »">
        {s.isLoading ? (
          <Loading />
        ) : s.error ? (
          <Forbidden error={s.error} onRetry={() => void s.refetch()} />
        ) : (
          <SimpleTable
            headers={["Référence", "Nature", "Objet", "Description", "Statut"]}
            rows={(s.data ?? []).map((x) => [
              `${x.reference} (${fmtDate(x.creeLe)})`,
              x.nature,
              x.projet?.titre ?? x.eglise?.nom ?? "-",
              <span key="d" className="whitespace-pre-line">
                {x.description}
                {x.contact ? ` · contact : ${x.contact}` : ""}
              </span>,
              <Select key={x.id} aria-label="Statut" value={x.statut} onChange={(e) => setPending({ id: x.id, reference: x.reference, statut: e.target.value })}>
                {Object.entries(SIGNALEMENT_STATUTS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>,
            ])}
            empty="Aucun signalement."
          />
        )}
        {pending && (
          <KyuConfirmModal
            open
            onClose={() => setPending(null)}
            title={`Signalement ${pending.reference}`}
            description={`Passer au statut « ${SIGNALEMENT_STATUTS[pending.statut] ?? pending.statut} ».`}
            confirmLabel="Confirmer le statut"
            onConfirm={async () => {
              if (await run(upd, { id: pending.id, statut: pending.statut })) setPending(null);
            }}
          >
            <p className="text-sm text-muted-foreground">Le changement de statut est enregistré à votre nom.</p>
          </KyuConfirmModal>
        )}
      </Block>
      <Block title="Retraits de membres portant un projet en cours">
        {r.isLoading ? (
          <Loading />
        ) : r.error ? (
          <Forbidden error={r.error} onRetry={() => void r.refetch()} />
        ) : (
          <SimpleTable
            headers={["Communauté", "Membre", "Motif", "Statut", ""]}
            rows={(r.data ?? []).map((x) => [
              x.eglise.nom,
              x.membre.nom,
              x.motif,
              x.statut,
              x.statut === "SOUMIS_GCL" ? (
                <div key={x.id} className="flex flex-wrap gap-2">
                  <ConfirmButton
                    label="Appliquer"
                    variant="primary"
                    title={`Retrait de ${x.membre.nom}`}
                    description={`Motif avancé par ${x.eglise.nom} : ${x.motif}. La décision est définitive.`}
                    confirmLabel="Confirmer le retrait"
                    danger
                    onConfirm={() => run(dec, { id: x.id, appliquer: true })}
                  />
                  <ConfirmButton
                    label="Rejeter"
                    title={`Rejet de la demande de retrait : ${x.membre.nom}`}
                    description="Le membre reste validé. La décision est définitive."
                    confirmLabel="Confirmer le rejet"
                    onConfirm={() => run(dec, { id: x.id, appliquer: false })}
                  />
                </div>
              ) : (
                "-"
              ),
            ])}
            empty="Aucune demande de retrait."
          />
        )}
      </Block>
    </div>
  );
}

// --- Calendrier et cycle des themes ------------------------------------------------------------------------------

function PlanModal({ annee, tradition, onClose }: { annee: string; tradition: Tradition; onClose: () => void }) {
  const [plan, setPlan] = useState({ mois: "1", type: "MENSUEL", egliseHoteId: "", theme: "", moisCycle: "" });
  const [errors, setErrors] = useState<Errors>({});
  const eglises = useDcl<EgliseResume[]>(`/dcl/eglises?tradition=${tradition}`);
  const planA = useDclAction<Record<string, unknown>>("post", "/dcl/gcl/dimanches", "Rendez-vous planifié.");
  return (
    <FormModal
      open
      onClose={onClose}
      title={`Planification · ${TRADITION_META[tradition].sousEntree} ${annee}`}
      description="La date est calculée : dernier jour de culte du mois selon la tradition."
      submitLabel="Planifier"
      onSubmit={async () => {
        if (!check(setErrors, planErrors(plan.mois, plan.moisCycle))) return;
        const ok = await run(planA, {
          annee: Number(annee),
          mois: Number(plan.mois),
          tradition,
          type: plan.type,
          egliseHoteId: plan.egliseHoteId || null,
          theme: plan.theme,
          moisCycle: plan.moisCycle ? Number(plan.moisCycle) : null,
        });
        if (ok) onClose();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Mois" htmlFor="plan-mois" error={errors.mois}>
          <Select id="plan-mois" value={plan.mois} onChange={(e) => setPlan({ ...plan, mois: e.target.value })}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                Mois {i + 1}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type" htmlFor="plan-type">
          <Select id="plan-type" value={plan.type} onChange={(e) => setPlan({ ...plan, type: e.target.value })}>
            <option value="MENSUEL">Rendez-vous mensuel</option>
            <option value="LEVEE_FONDS">Levée de fonds</option>
          </Select>
        </Field>
        <Field label="Communauté hôte" htmlFor="plan-hote">
          <Select id="plan-hote" value={plan.egliseHoteId} onChange={(e) => setPlan({ ...plan, egliseHoteId: e.target.value })}>
            <option value="">Aucune</option>
            {(eglises.data ?? []).map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Mois du cycle (1-12)" htmlFor="plan-cycle" error={errors.moisCycle}>
          <Input id="plan-cycle" inputMode="numeric" value={plan.moisCycle} onChange={(e) => setPlan({ ...plan, moisCycle: e.target.value })} />
        </Field>
        <Field label="Thème" htmlFor="plan-theme" className="sm:col-span-2">
          <Input id="plan-theme" value={plan.theme} onChange={(e) => setPlan({ ...plan, theme: e.target.value })} />
        </Field>
        <div className="space-y-2 sm:col-span-2">
          <ErrorNote error={eglises.error} onRetry={() => void eglises.refetch()} />
          <ErrorNote error={planA.error} />
        </div>
      </div>
    </FormModal>
  );
}

function CycleModal({ annee, tradition, initial, onClose }: { annee: string; tradition: Tradition; initial: Record<number, string>; onClose: () => void }) {
  const [grid, setGrid] = useState(initial);
  const [error, setError] = useState<string>();
  const cycleA = useDclAction<{ entrees: unknown[] }>("put", "/dcl/cycle-calendrier", "Calendrier des thèmes enregistré.");
  return (
    <FormModal
      open
      onClose={onClose}
      title={`Calendrier des thèmes · ${TRADITION_META[tradition].sousEntree} ${annee}`}
      description="Mois civil vers mois du cycle (1 à 12)."
      submitLabel="Enregistrer le calendrier des thèmes"
      onSubmit={async () => {
        const invalid = cycleInvalidMonths(grid);
        if (invalid.length) return setError(`Valeur hors de 1 à 12 pour le(s) mois : ${invalid.join(", ")}.`);
        setError(undefined);
        if (await run(cycleA, { entrees: cycleEntries(grid, tradition, Number(annee)) })) onClose();
      }}
    >
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <Field key={m} label={`Mois ${m}`} htmlFor={`cyc-${m}`}>
              <Input id={`cyc-${m}`} inputMode="numeric" value={grid[m] ?? ""} onChange={(e) => setGrid({ ...grid, [m]: e.target.value })} />
            </Field>
          ))}
        </div>
        <FieldError message={error} />
        <ErrorNote error={cycleA.error} />
      </div>
    </FormModal>
  );
}

export function GclCalendar() {
  const year = new Date().getFullYear();
  const [annee, setAnnee] = useState(String(year));
  const [tradition, setTradition] = useState<Tradition>("CHRETIEN_DIMANCHE");
  const validYear = /^20\d{2}$/.test(annee);
  const cycle = useDcl<{ tradition: Tradition; annee: number; mois: number; moisCycle: number }[]>(validYear ? `/dcl/cycle-calendrier?tradition=${tradition}&annee=${annee}` : null);
  const grid: Record<number, string> = {};
  for (const c of cycle.data ?? []) grid[c.mois] = String(c.moisCycle);
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Planning annuel" lead="Communautés hôtes, thèmes et calendrier des thèmes (mois civil → mois du cycle), par tradition." />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Sous-entrée" htmlFor="cal-trad">
          <Select id="cal-trad" value={tradition} onChange={(e) => setTradition(e.target.value as Tradition)}>
            {TRADITIONS.map((t) => (
              <option key={t} value={t}>
                {TRADITION_META[t].sousEntree}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Année" htmlFor="cal-an" error={validYear ? undefined : "Année sur quatre chiffres."}>
          <Input id="cal-an" inputMode="numeric" value={annee} onChange={(e) => setAnnee(e.target.value)} />
        </Field>
      </div>
      <Block title="Planifier un rendez-vous" description="La date est calculée : dernier jour de culte du mois selon la tradition.">
        <ModalTrigger label="Planifier un rendez-vous" variant="primary" size="md" disabled={!validYear}>
          {(close) => <PlanModal annee={annee} tradition={tradition} onClose={close} />}
        </ModalTrigger>
      </Block>
      <Block title="Calendrier des thèmes" description="Toutes les communautés d'une même tradition traitent le même thème le même mois.">
        <QueryBlock query={cycle}>
          {() =>
            Object.keys(grid).length ? (
              <ul className="grid grid-cols-2 gap-1 sm:grid-cols-4">
                {Object.entries(grid).map(([mois, v]) => (
                  <li key={mois}>
                    Mois {mois} : thème {v}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Aucun calendrier des thèmes enregistré.</p>
            )
          }
        </QueryBlock>
        <ModalTrigger label="Modifier le calendrier des thèmes" disabled={!validYear || !cycle.data}>
          {(close) => <CycleModal annee={annee} tradition={tradition} initial={grid} onClose={close} />}
        </ModalTrigger>
      </Block>
    </div>
  );
}

// --- Bibliotheque du kit -----------------------------------------------------------------------------------------

const EMPTY_RES = { code: "", categorie: "GUIDE_MENSUEL", tradition: "CHRETIEN_DIMANCHE", moisCycle: "", titre: "", referencesTxt: "", ideeCentrale: "", themeSession: "", contenuMd: "", visibleFidele: false };

type ResourceDraft = typeof EMPTY_RES & { id?: string };

function ResourceModal({ initial, onClose }: { initial: ResourceDraft; onClose: () => void }) {
  const [edit, setEdit] = useState<ResourceDraft>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const create = useDclAction<Record<string, unknown>>("post", "/dcl/gcl/ressources", "Ressource créée.");
  const update = useDclAction<Record<string, unknown> & { id: string }>("patch", (b) => `/dcl/gcl/ressources/${b.id}`, "Ressource modifiée (nouvelle version si elle était validée).");

  async function save() {
    const body = { ...edit, tradition: edit.tradition || null, moisCycle: edit.moisCycle ? Number(edit.moisCycle) : null };
    let ok: boolean;
    if (edit.id) {
      const { titre, referencesTxt, ideeCentrale, themeSession, contenuMd, visibleFidele } = body;
      ok = await run(update, { id: edit.id, titre, referencesTxt, ideeCentrale, themeSession, contenuMd, visibleFidele });
    } else ok = await run(create, body);
    if (ok) onClose();
  }

  const identity = (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Code" htmlFor="res-code" error={errors.code}>
        <Input id="res-code" placeholder="GM-DIM-01" disabled={!!edit.id} value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })} />
      </Field>
      <Field label="Catégorie" htmlFor="res-cat">
        <Select id="res-cat" disabled={!!edit.id} value={edit.categorie} onChange={(e) => setEdit({ ...edit, categorie: e.target.value })}>
          {Object.entries(CATEGORIE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Tradition" htmlFor="res-trad" hint={edit.id ? "Fixée à la création." : undefined}>
        <Select id="res-trad" disabled={!!edit.id} value={edit.tradition} onChange={(e) => setEdit({ ...edit, tradition: e.target.value })}>
          <option value="">Commune</option>
          {TRADITIONS.map((t) => (
            <option key={t} value={t}>
              {TRADITION_META[t].sousEntree}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Mois du cycle" htmlFor="res-mois" error={errors.moisCycle} hint={edit.id ? "Fixé à la création." : undefined}>
        <Input id="res-mois" inputMode="numeric" disabled={!!edit.id} value={edit.moisCycle} onChange={(e) => setEdit({ ...edit, moisCycle: e.target.value })} />
      </Field>
      <Field label="Titre" htmlFor="res-titre" className="sm:col-span-2" error={errors.titre}>
        <Input id="res-titre" value={edit.titre} onChange={(e) => setEdit({ ...edit, titre: e.target.value })} />
      </Field>
    </div>
  );

  const messageStep = (
    <div className="space-y-3">
      <Field label="Textes ou références" htmlFor="res-ref">
        <Input id="res-ref" value={edit.referencesTxt} onChange={(e) => setEdit({ ...edit, referencesTxt: e.target.value })} />
      </Field>
      <Field label="Idée centrale (version fidèle)" htmlFor="res-idee">
        <Input id="res-idee" value={edit.ideeCentrale} onChange={(e) => setEdit({ ...edit, ideeCentrale: e.target.value })} />
      </Field>
      <Field label="Thème de la Session" htmlFor="res-session">
        <Input id="res-session" value={edit.themeSession} onChange={(e) => setEdit({ ...edit, themeSession: e.target.value })} />
      </Field>
    </div>
  );

  const content = (
    <div className="space-y-3 text-sm">
      <Field label="Contenu Markdown" htmlFor="res-md" hint="Guides : sections « Textes », « Idée centrale », « Plan », « Illustration », « Appel à l'action », « Session » (Sabbat : « Pendant le sabbat », « Après le sabbat »).">
        <Textarea id="res-md" rows={12} className="font-mono" value={edit.contenuMd} onChange={(e) => setEdit({ ...edit, contenuMd: e.target.value })} />
      </Field>
      <label className="flex items-start gap-2">
        <input type="checkbox" className={checkboxClass} checked={edit.visibleFidele} onChange={(e) => setEdit({ ...edit, visibleFidele: e.target.checked })} />
        Visible du fidèle (kit commun)
      </label>
      <ErrorNote error={create.error ?? update.error} />
    </div>
  );

  return (
    <MultiStepModal
      open
      onClose={onClose}
      size="lg"
      title={edit.id ? "Modifier la ressource" : "Nouvelle ressource"}
      submitLabel="Enregistrer"
      submitting={create.isPending || update.isPending}
      onSubmit={save}
      steps={[
        {
          id: "identification",
          label: "Identification",
          // La tradition et le mois d'une ressource existante ne sont pas modifiables : seul le titre reste à contrôler.
          validate: () => check(setErrors, zodErrors(resourceSchema, edit)),
          content: identity,
        },
        { id: "message", label: "Message", content: messageStep },
        { id: "contenu", label: "Contenu", content },
      ]}
    />
  );
}

export function GclKit() {
  const { hasRole } = useSession();
  const [filters, setFilters] = useState({ statut: "", categorie: "", tradition: "" });
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();
  const list = useDcl<Ressource[]>(`/dcl/gcl/ressources${qs ? `?${qs}` : ""}`);
  const stats = useDcl<{ parAction: Record<string, number> }>("/dcl/gcl/ressources/statistiques");
  const [edit, setEdit] = useState<ResourceDraft | null>(null);
  const validate = useDclAction<{ id: string; statut: string; validationReligieuse: boolean }>("post", (b) => `/dcl/ressources/${b.id}/validation`, "Statut mis à jour.");
  const validator = hasRole("DCL_RELIGIOUS_VALIDATOR");
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Bibliothèque du Kit Foi et Prospérité" lead="Contenu chargé et modifié ici, jamais codé en dur. Les guides du Vendredi restent « à valider » jusqu'à la validation religieuse." />
      <AnnexError query={stats} message="Les statistiques d'usage n'ont pas pu être chargées." hideRefusal />
      {stats.data?.parAction && (
        <p className="text-sm text-muted-foreground">
          Usage : {Object.entries(stats.data.parAction).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(" · ") || "aucun"}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Select aria-label="Statut" className="max-w-[12rem]" value={filters.statut} onChange={(e) => setFilters({ ...filters, statut: e.target.value })}>
          <option value="">Tous les statuts</option>
          {Object.entries(RESSOURCE_STATUT_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select aria-label="Catégorie" className="max-w-[12rem]" value={filters.categorie} onChange={(e) => setFilters({ ...filters, categorie: e.target.value })}>
          <option value="">Toutes catégories</option>
          {Object.entries(CATEGORIE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select aria-label="Tradition" className="max-w-[14rem]" value={filters.tradition} onChange={(e) => setFilters({ ...filters, tradition: e.target.value })}>
          <option value="">Toutes traditions</option>
          {TRADITIONS.map((t) => (
            <option key={t} value={t}>
              {TRADITION_META[t].sousEntree}
            </option>
          ))}
        </Select>
        {!validator && (
          <Button size="sm" onClick={() => setEdit({ ...EMPTY_RES })}>
            Nouvelle ressource
          </Button>
        )}
      </div>
      {list.isLoading ? (
        <Loading />
      ) : list.error ? (
        <Forbidden error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <SimpleTable
          headers={["Code", "Titre", "Catégorie", "Statut", "Actions"]}
          rows={(list.data ?? []).map((r) => [
            `${r.code} v${r.version}`,
            r.titre,
            `${CATEGORIE_LABELS[r.categorie]}${r.tradition ? ` · ${TRADITION_META[r.tradition].sousEntree}` : ""}${r.moisCycle ? ` n° ${r.moisCycle}` : ""}`,
            `${RESSOURCE_STATUT_LABELS[r.statut] ?? r.statut}${r.validationReligieuse ? " · validation religieuse" : ""}`,
            <div key={r.id} className="flex flex-wrap gap-1">
              {!validator && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setEdit({
                      id: r.id,
                      code: r.code,
                      categorie: r.categorie,
                      tradition: r.tradition ?? "",
                      moisCycle: r.moisCycle ? String(r.moisCycle) : "",
                      titre: r.titre,
                      referencesTxt: r.referencesTxt,
                      ideeCentrale: r.ideeCentrale,
                      themeSession: r.themeSession,
                      contenuMd: r.contenuMd ?? "",
                      visibleFidele: r.visibleFidele,
                    })
                  }
                >
                  Modifier
                </Button>
              )}
              {r.statut === "BROUILLON" && !validator && (
                <ConfirmButton
                  label="À valider"
                  title={`Soumission à validation : ${r.titre}`}
                  description="La ressource passe dans la file de validation."
                  confirmLabel="Soumettre à validation"
                  onConfirm={() => run(validate, { id: r.id, statut: "A_VALIDER", validationReligieuse: false })}
                />
              )}
              {r.statut === "A_VALIDER" && validator && r.tradition === "MUSULMAN_VENDREDI" && r.categorie === "GUIDE_MENSUEL" && !r.validationReligieuse && (
                <ConfirmButton
                  label="Validation religieuse obtenue"
                  title={`Validation religieuse : ${r.titre}`}
                  description="Votre nom et la date sont enregistrés."
                  confirmLabel="Confirmer la validation religieuse"
                  onConfirm={() => run(validate, { id: r.id, statut: "A_VALIDER", validationReligieuse: true })}
                />
              )}
              {r.statut === "A_VALIDER" && !validator && (
                <ConfirmButton
                  label="Valider"
                  variant="primary"
                  title={`Validation : ${r.titre}`}
                  description="La ressource devient visible des communautés."
                  confirmLabel="Confirmer la validation"
                  onConfirm={() => run(validate, { id: r.id, statut: "VALIDE", validationReligieuse: false })}
                />
              )}
              {r.statut === "VALIDE" && !validator && (
                <ConfirmButton
                  label="Archiver"
                  variant="ghost"
                  title={`Archivage : ${r.titre}`}
                  description="La ressource ne sera plus proposée aux communautés."
                  confirmLabel="Confirmer l'archivage"
                  onConfirm={() => run(validate, { id: r.id, statut: "ARCHIVE", validationReligieuse: false })}
                />
              )}
            </div>,
          ])}
          empty="Aucune ressource pour ces filtres."
        />
      )}
      {validator && (
        <p className="text-sm text-muted-foreground">
          Validateur religieux désigné par GCL : votre nom et la date sont enregistrés à chaque validation religieuse.
        </p>
      )}
      {edit && <ResourceModal initial={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

// --- Parametres --------------------------------------------------------------------------------------------------

interface Param {
  key: string;
  label: string;
  kind: "int" | "bool" | "text" | "choice" | "json";
  value: unknown;
  default: unknown;
  isDefault: boolean;
  choices: string[];
}

const paramText = (p: Param) => (p.kind === "json" ? JSON.stringify(p.value, null, 2) : String(p.value));

function ParamModal({ p, onClose }: { p: Param; onClose: () => void }) {
  const [raw, setRaw] = useState(paramText(p));
  const [error, setError] = useState<string>();
  const save = useDclAction<{ valeurs: Record<string, unknown> }>("put", "/dcl/parametres", "Paramètres enregistrés.");
  const id = `par-${p.key}`;
  return (
    <FormModal
      open
      onClose={onClose}
      size={p.kind === "json" ? "lg" : "sm"}
      title="Modification d'un paramètre"
      description="Appliqué à tout le module dès l'enregistrement."
      submitLabel="Enregistrer"
      canSubmit={raw !== paramText(p)}
      onSubmit={async () => {
        const parsed = parseParam(p.kind, raw);
        if (!parsed.ok) return setError(parsed.error);
        setError(undefined);
        if (await run(save, { valeurs: { [p.key]: parsed.value } })) onClose();
      }}
    >
      <div className="space-y-3">
        <Field label={p.label} htmlFor={id} hint={p.isDefault ? "Valeur par défaut du pack." : `Défaut : ${typeof p.default === "object" ? "liste du pack" : String(p.default)}`} error={error}>
          {p.kind === "bool" || p.kind === "choice" ? (
            <Select id={id} value={raw} onChange={(e) => setRaw(e.target.value)}>
              {(p.kind === "bool" ? ["true", "false"] : p.choices).map((c) => (
                <option key={c} value={c}>
                  {c === "true" ? "Activé" : c === "false" ? "Désactivé" : c}
                </option>
              ))}
            </Select>
          ) : p.kind === "json" ? (
            <Textarea id={id} rows={10} className="font-mono" value={raw} onChange={(e) => setRaw(e.target.value)} />
          ) : (
            <Input id={id} value={raw} onChange={(e) => setRaw(e.target.value)} />
          )}
        </Field>
        <ErrorNote error={save.error} />
      </div>
    </FormModal>
  );
}

export function GclSettings() {
  const q = useDcl<Param[]>("/dcl/parametres");
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Forbidden error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <div className="min-w-0 max-w-3xl space-y-6">
      <PageTitle title="Paramètres du module" lead="Points encore ouverts du pack, modifiables sans redéploiement (administrateur GCL)." />
      {!q.data.length && <p className="text-sm text-muted-foreground">Aucun paramètre.</p>}
      <ul className="space-y-4">
        {q.data.map((p) => (
          <li key={p.key} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border p-4 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{p.label}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">
                {p.kind === "bool" ? (p.value ? "Activé" : "Désactivé") : p.kind === "json" ? "Liste (à ouvrir pour la consulter)" : String(p.value)}
                {p.isDefault ? " · valeur par défaut du pack" : ""}
              </p>
            </div>
            <ModalTrigger label="Modifier">{(close) => <ParamModal p={p} onClose={close} />}</ModalTrigger>
          </li>
        ))}
      </ul>
    </div>
  );
}

// --- Prix du Bon Berger (back-office et jury) ------------------------------------------------------------------------

interface Classement {
  edition: number;
  critere: string;
  dateArret: string;
  seuilSondage: string;
  nomPrix: string;
  sousEntrees: {
    tradition: Tradition;
    sousEntree: string;
    classement: { rang: number; valeur: number; departage: Record<string, unknown>; eglise: EgliseResume; retiree: boolean }[];
    retirees: { valeur: number; eglise: EgliseResume }[];
  }[];
}

function SurveyModal({ edition, eglises, onClose }: { edition: number; eglises: EgliseResume[]; onClose: () => void }) {
  const [survey, setSurvey] = useState({ egliseId: "", echantillon: "", nonConfirmes: "" });
  const [errors, setErrors] = useState<Errors>({});
  const sondage = useDclAction<Record<string, unknown>>("post", `/dcl/prix-bon-berger/${edition}/sondages`, "Sondage enregistré.");
  return (
    <MultiStepModal
      open
      onClose={onClose}
      title={`Sondage de contrôle · édition ${edition}`}
      submitLabel="Enregistrer le sondage"
      submitting={sondage.isPending}
      onSubmit={async () => {
        if (await run(sondage, { egliseId: survey.egliseId, echantillon: Number(survey.echantillon), nonConfirmes: Number(survey.nonConfirmes || 0) })) onClose();
      }}
      steps={[
        {
          id: "saisie",
          label: "Résultat",
          validate: () => check(setErrors, surveyErrors(survey.egliseId, survey.echantillon, survey.nonConfirmes)),
          content: (
            <div className="space-y-3">
              <Field label="Communauté" htmlFor="sd-eglise" error={errors.egliseId}>
                <Select id="sd-eglise" value={survey.egliseId} onChange={(e) => setSurvey({ ...survey, egliseId: e.target.value })}>
                  <option value="">Choisir</option>
                  {eglises.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nom}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Échantillon" htmlFor="sd-ech" error={errors.echantillon}>
                <Input id="sd-ech" inputMode="numeric" value={survey.echantillon} onChange={(e) => setSurvey({ ...survey, echantillon: e.target.value })} />
              </Field>
              <Field label="Non confirmés" htmlFor="sd-non" error={errors.nonConfirmes}>
                <Input id="sd-non" inputMode="numeric" value={survey.nonConfirmes} onChange={(e) => setSurvey({ ...survey, nonConfirmes: e.target.value })} />
              </Field>
            </div>
          ),
        },
        {
          id: "confirmation",
          label: "Confirmation",
          content: (
            <div className="space-y-3 text-sm">
              <p>
                {eglises.find((e) => e.id === survey.egliseId)?.nom ?? "-"} : {survey.nonConfirmes || 0} cas non confirmé(s) sur {survey.echantillon || 0}.
              </p>
              <p className="rounded-lg bg-warning/10 p-3">Au-delà du seuil, la communauté est retirée du classement. Vérifiez avant d&apos;enregistrer.</p>
              <ErrorNote error={sondage.error} />
            </div>
          ),
        },
      ]}
    />
  );
}

export function PrizeRanking({ canSurvey }: { canSurvey?: boolean }) {
  const editions = useDcl<{ edition: number; critere: string }[]>("/dcl/prix-editions");
  const [edition, setEdition] = useState<number | null>(null);
  const current = edition ?? editions.data?.[0]?.edition ?? null;
  const q = useDcl<Classement>(current ? `/dcl/prix-bon-berger/${current}/classement` : null);
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title={q.data?.nomPrix ?? "Prix du Bon Berger du Contenu Local"} lead="Calculé uniquement à partir des données de la plateforme ; un classement par sous-entrée ; aucune saisie manuelle du score." />
      <Select aria-label="Édition" className="max-w-xs" value={current ?? ""} onChange={(e) => setEdition(Number(e.target.value))}>
        {(editions.data ?? []).map((e) => (
          <option key={e.edition} value={e.edition}>
            Édition {e.edition} · {e.critere === "FIDELES_INSCRITS" ? "fidèles inscrits et validés" : "entreprises créées"}
          </option>
        ))}
      </Select>
      {(editions.isLoading || q.isLoading) && <Loading />}
      {editions.error && <Forbidden error={editions.error} onRetry={() => void editions.refetch()} />}
      {editions.data && !editions.data.length && <p className="text-sm text-muted-foreground">Aucune édition du Prix.</p>}
      {q.error && <Forbidden error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.sousEntrees && current && (
        <>
          <p className="text-sm text-muted-foreground">
            Date d&apos;arrêt des chiffres : {fmtDate(q.data.dateArret)} · seuil du sondage : {Math.round(Number(q.data.seuilSondage) * 100)} % de cas non confirmés.
          </p>
          {q.data.sousEntrees.map((s) => (
            <Block key={s.tradition} title={s.sousEntree}>
              <SimpleTable
                headers={["Rang", "Communauté", "Valeur", "Départage"]}
                rows={s.classement.map((r) => [r.rang, `${r.eglise.nom} (${r.eglise.ville})`, r.valeur, fmtDepartage(r.departage)])}
                empty="Aucune communauté classée."
              />
              {s.retirees.length > 0 && <p className="text-xs text-danger">Retirées après sondage : {s.retirees.map((r) => r.eglise.nom).join(", ")}</p>}
            </Block>
          ))}
          {canSurvey && (
            <Block title="Résultat d'un sondage de contrôle">
              <ModalTrigger label="Saisir un sondage" variant="primary" size="md">
                {(close) => (
                  <SurveyModal edition={current} eglises={(q.data?.sousEntrees ?? []).flatMap((s) => [...s.classement, ...s.retirees]).map((r) => r.eglise)} onClose={close} />
                )}
              </ModalTrigger>
            </Block>
          )}
        </>
      )}
    </div>
  );
}
