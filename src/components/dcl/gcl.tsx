"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { Block, ErrorNote, Field, Frise, KeyValue, Loading, PageTitle, SimpleTable, StatutBadge, checkboxClass, useDcl, useDclAction } from "@/components/dcl/ui";

const gclHref = (tab = "") => `${DCL_BASE}/gcl${tab ? `/${tab}` : ""}`;

function Forbidden({ error }: { error: unknown }) {
  if (error instanceof ApiClientError && error.status === 403 && error.code !== "MFA_REQUIRED")
    return <p className="text-sm text-muted-foreground">Cette rubrique n&apos;est pas ouverte à votre rôle.</p>;
  return <ErrorNote error={error} />;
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
          <Forbidden error={q.error} />
          <Link href={gclHref("kit")} className="text-primary hover:underline">
            Bibliothèque du Kit Foi et Prospérité
          </Link>
        </>
      ) : (
        q.data && (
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

export function GclChurches() {
  const [statut, setStatut] = useState("EN_ATTENTE");
  const q = useDcl<(EgliseResume & { codeEglise: string | null; membresValides: number; inscritsDeclares: number; creeLe: string })[]>(
    `/dcl/gcl/eglises${statut ? `?statut=${statut}` : ""}`,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const detail = useDcl<Record<string, unknown> & { contactsDeclares?: Record<string, string>; fondsBanque?: string; roles?: { nom: string; role: string }[] }>(
    selected ? `/dcl/gcl/eglises/${selected}` : null,
  );
  const [motif, setMotif] = useState("");
  const act = useDclAction<{ id: string; statut: string; motif: string }>("post", (b) => `/dcl/eglises/${b.id}/activation`, "Statut mis à jour.");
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
      {q.error ? (
        <Forbidden error={q.error} />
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
        />
      )}
      {selected && detail.data && (
        <Block title={String(detail.data.nom)} description={`${String(detail.data.denomination)} · ${String(detail.data.ville)}`}>
          <KeyValue
            items={[
              ["Téléphone", String(detail.data.telephone || "-")],
              ["Courriel", String(detail.data.courriel || "-")],
              ["Compte « Fonds des Bâtisseurs »", detail.data.fondsBanque || "-"],
              ["Mobile Money", String(detail.data.fondsMobileRef || "-")],
              ["Contacts déclarés", Object.entries(detail.data.contactsDeclares ?? {}).map(([k, v]) => `${k} : ${v}`).join(" · ") || "-"],
              ["Rôles", (detail.data.roles ?? []).map((r) => `${r.nom} (${r.role})`).join(", ") || "-"],
            ]}
          />
          <Input aria-label="Motif" placeholder="Motif (obligatoire pour suspendre ou retirer)" value={motif} onChange={(e) => setMotif(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {(["ACTIVE", "SUSPENDUE", "RETIREE"] as const).map((s) => (
              <Button key={s} size="sm" variant={s === "ACTIVE" ? "primary" : "outline"} loading={act.isPending} onClick={() => act.mutate({ id: selected, statut: s, motif })}>
                {s === "ACTIVE" ? "Activer" : s === "SUSPENDUE" ? "Suspendre" : "Retirer"}
              </Button>
            ))}
          </div>
        </Block>
      )}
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
      {q.error ? (
        <Forbidden error={q.error} />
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

interface TrancheForm {
  rang: number;
  montantUsd: string;
  jalonRequis: string;
  beneficiairePaiement: string;
}

function AvisForm({ id }: { id: string }) {
  const [f, setF] = useState({ viabilite: "", marche: "", conformiteLoi: "", absencePreteNom: false, decision: "VALIDE", commentaire: "", montantCibleUsd: "" });
  const [postes, setPostes] = useState<{ libelle: string; montantUsd: string }[]>([{ libelle: "", montantUsd: "" }]);
  const [tranches, setTranches] = useState<TrancheForm[]>([{ rang: 1, montantUsd: "", jalonRequis: "", beneficiairePaiement: "Porteur du projet" }]);
  const avis = useDclAction<Record<string, unknown>>("post", `/dcl/projets/${id}/avis`, "Avis enregistré.");
  return (
    <Block title="Avis écrit de GCL">
      <div className="grid gap-3 sm:grid-cols-3">
        {(["viabilite", "marche", "conformiteLoi"] as const).map((k) => (
          <Field key={k} label={k === "viabilite" ? "Viabilité" : k === "marche" ? "Marché" : "Conformité à la loi"} htmlFor={`avis-${k}`}>
            <Textarea id={`avis-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
      <label className="flex items-start gap-2">
        <input type="checkbox" className={checkboxClass} checked={f.absencePreteNom} onChange={(e) => setF({ ...f, absencePreteNom: e.target.checked })} />
        Absence de prête-nom constatée
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Décision" htmlFor="avis-dec">
          <Select id="avis-dec" value={f.decision} onChange={(e) => setF({ ...f, decision: e.target.value })}>
            <option value="VALIDE">Validé</option>
            <option value="A_RETRAVAILLER">À retravailler</option>
          </Select>
        </Field>
        {f.decision === "VALIDE" && (
          <Field label="Montant cible (USD)" htmlFor="avis-cible">
            <Input id="avis-cible" value={f.montantCibleUsd} onChange={(e) => setF({ ...f, montantCibleUsd: e.target.value })} />
          </Field>
        )}
      </div>
      <Field label={f.decision === "VALIDE" ? "Commentaire" : "Retour écrit motivé (obligatoire)"} htmlFor="avis-com">
        <Textarea id="avis-com" value={f.commentaire} onChange={(e) => setF({ ...f, commentaire: e.target.value })} />
      </Field>
      {f.decision === "VALIDE" && (
        <>
          <p className="font-medium">Postes budgétaires</p>
          {postes.map((p, i) => (
            <div key={i} className="grid grid-cols-2 gap-2">
              <Input aria-label="Libellé" placeholder="Libellé" value={p.libelle} onChange={(e) => setPostes(postes.map((x, j) => (j === i ? { ...x, libelle: e.target.value } : x)))} />
              <Input aria-label="Montant USD" placeholder="USD" value={p.montantUsd} onChange={(e) => setPostes(postes.map((x, j) => (j === i ? { ...x, montantUsd: e.target.value } : x)))} />
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setPostes([...postes, { libelle: "", montantUsd: "" }])}>
            Ajouter un poste
          </Button>
          <p className="font-medium">Tranches et jalons (la première au financement, les suivantes après un jalon attesté)</p>
          {tranches.map((t, i) => (
            <div key={t.rang} className="grid grid-cols-4 gap-2">
              <span className="self-center">Tranche {t.rang}</span>
              <Input aria-label="Montant" placeholder="USD" value={t.montantUsd} onChange={(e) => setTranches(tranches.map((x, j) => (j === i ? { ...x, montantUsd: e.target.value } : x)))} />
              <Select aria-label="Jalon requis" disabled={t.rang === 1} value={t.jalonRequis} onChange={(e) => setTranches(tranches.map((x, j) => (j === i ? { ...x, jalonRequis: e.target.value } : x)))}>
                <option value="">{t.rang === 1 ? "Au financement" : "Jalon"}</option>
                {JALONS.map((jl) => (
                  <option key={jl}>{jl}</option>
                ))}
              </Select>
              <Input aria-label="Bénéficiaire" value={t.beneficiairePaiement} onChange={(e) => setTranches(tranches.map((x, j) => (j === i ? { ...x, beneficiairePaiement: e.target.value } : x)))} />
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setTranches([...tranches, { rang: tranches.length + 1, montantUsd: "", jalonRequis: "M3", beneficiairePaiement: "Fournisseur" }])}>
            Ajouter une tranche
          </Button>
        </>
      )}
      <Button
        loading={avis.isPending}
        onClick={() =>
          avis.mutate({
            ...f,
            montantCibleUsd: f.montantCibleUsd || null,
            postesBudget: postes.filter((p) => p.libelle && p.montantUsd),
            tranches: tranches.filter((t) => t.montantUsd).map((t) => ({ ...t, jalonRequis: t.rang === 1 ? null : t.jalonRequis || null })),
          })
        }
      >
        Enregistrer l&apos;avis
      </Button>
    </Block>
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

export function GclProject({ id }: { id: string }) {
  const q = useDcl<ProjetDetail>(`/dcl/projets/${id}`);
  const [motif, setMotif] = useState("");
  const [mentor, setMentor] = useState("");
  const [emplois, setEmplois] = useState({ periode: "", emplois: "" });
  const [attest, setAttest] = useState<Record<string, { attestationGclId: string; commentaire: string }>>({});
  const [msg, setMsg] = useState("");
  const statut = useDclAction<{ vers: string; motif: string }>("post", `/dcl/projets/${id}/statut`, "Statut modifié.");
  const envoi = useDclAction("post", `/dcl/projets/${id}/envoi-eglise`, "Fiche-projet envoyée à la communauté.");
  const setMentorA = useDclAction<{ email: string | null }>("post", `/dcl/projets/${id}/mentor`, "Mentor attribué.");
  const maturite = useDclAction<{ conditions: { code: string; remplie: boolean }[] }>("put", `/dcl/projets/${id}/maturite`, "Conditions enregistrées.");
  const emploisA = useDclAction<{ periode: string; emplois: number }>("post", `/dcl/projets/${id}/emplois`, "Emplois enregistrés.");
  const attestA = useDclAction<{ jalonId: string; attestationGclId?: string | null; commentaire: string }>("post", (b) => `/dcl/jalons/${b.jalonId}/attestation`, "Jalon attesté.");
  const messages = useDcl<{ id: string; auteur: string; deGcl: boolean; corps: string; le: string }[]>(`/dcl/projets/${id}/messages`);
  const sendMsg = useDclAction<{ corps: string }>("post", `/dcl/projets/${id}/messages`, "Message envoyé.");
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Forbidden error={q.error} />;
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
          <Input aria-label="Motif" placeholder="Motif" value={motif} onChange={(e) => setMotif(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {(NEXT_STATUS[p.statut] ?? []).map((s) => (
              <Button key={s} size="sm" variant={s === "ABANDONNE" ? "danger" : "outline"} onClick={() => statut.mutate({ vers: s, motif })}>
                {STATUT_PROJET_LABELS[s]}
              </Button>
            ))}
            {p.statut === "VALIDE" && (
              <Button size="sm" loading={envoi.isPending} onClick={() => envoi.mutate(undefined)}>
                Envoyer à l&apos;Église
              </Button>
            )}
          </div>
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
          <div className="lg:col-span-2">
            <AvisForm id={p.id} />
          </div>
        )}
        <Block title="Tranches et jalons">
          {p.tranches?.map((t) => (
            <p key={t.id}>
              Tranche {t.rang} : {fmtAmount(t.montantUsd)} · {TRANCHE_LABELS[t.statut] ?? t.statut}
              {t.jalonRequis ? ` (après ${t.jalonRequis})` : ""}
            </p>
          ))}
          {p.jalons?.map((jl) => (
            <div key={jl.id} className="rounded-lg border border-border p-2">
              <p>
                {jl.libelle} · échéance {fmtDate(jl.echeance)} {jl.attesteLe ? `· attesté le ${fmtDate(jl.attesteLe)}` : ""}
              </p>
              {!jl.attesteLe && p.statut === "EN_ACCOMPAGNEMENT" && (
                <div className="mt-1 flex flex-wrap gap-2">
                  {jl.code === "M12" && (
                    <Input
                      aria-label="Identifiant de l'Attestation GCL"
                      placeholder="Identifiant de l'Attestation GCL (obligatoire)"
                      value={attest[jl.id]?.attestationGclId ?? ""}
                      onChange={(e) => setAttest({ ...attest, [jl.id]: { commentaire: attest[jl.id]?.commentaire ?? "", attestationGclId: e.target.value } })}
                    />
                  )}
                  <Input
                    aria-label="Commentaire"
                    placeholder="Commentaire (pièces vérifiées)"
                    value={attest[jl.id]?.commentaire ?? ""}
                    onChange={(e) => setAttest({ ...attest, [jl.id]: { attestationGclId: attest[jl.id]?.attestationGclId ?? "", commentaire: e.target.value } })}
                  />
                  <Button
                    size="sm"
                    onClick={() =>
                      attestA.mutate({ jalonId: jl.id, attestationGclId: attest[jl.id]?.attestationGclId || null, commentaire: attest[jl.id]?.commentaire ?? "" })
                    }
                  >
                    Attester
                  </Button>
                </div>
              )}
            </div>
          ))}
        </Block>
        <Block title="Accompagnement">
          <p>Mentor : {p.mentor ?? "-"}</p>
          <div className="flex gap-2">
            <Input aria-label="Adresse du mentor" placeholder="Adresse du mentor" value={mentor} onChange={(e) => setMentor(e.target.value)} />
            <Button size="sm" onClick={() => setMentorA.mutate({ email: mentor || null })}>
              Attribuer
            </Button>
          </div>
          {/* Champs et bouton passent a la ligne sur une carte etroite : le libelle du bouton ne deborde jamais. */}
          <div className="flex flex-wrap items-center gap-2" data-testid="emplois-form">
            <Input
              aria-label="Trimestre (date)"
              type="date"
              className="min-w-0 flex-1 basis-40"
              value={emplois.periode}
              onChange={(e) => setEmplois({ ...emplois, periode: e.target.value })}
            />
            <Input
              aria-label="Emplois"
              placeholder="Emplois"
              inputMode="numeric"
              className="min-w-0 flex-1 basis-24"
              value={emplois.emplois}
              onChange={(e) => setEmplois({ ...emplois, emplois: e.target.value })}
            />
            <Button
              size="sm"
              className="shrink-0 whitespace-nowrap"
              disabled={!emplois.periode}
              onClick={() => emploisA.mutate({ periode: emplois.periode, emplois: Number(emplois.emplois || 0) })}
            >
              Déclarer les emplois
            </Button>
          </div>
          <p className="font-medium">Conditions de maturité</p>
          {p.maturite?.map((c) => (
            <label key={c.code} className="flex items-start gap-2">
              <input
                type="checkbox"
                className={checkboxClass}
                checked={c.remplie}
                onChange={(e) => maturite.mutate({ conditions: [{ code: c.code, remplie: e.target.checked }] })}
              />
              {c.libelle}
            </label>
          ))}
        </Block>
        <Block title="Messagerie du projet">
          <ul className="space-y-1">
            {(messages.data ?? []).map((m) => (
              <li key={m.id}>
                <span className="text-xs text-muted-foreground">
                  {m.auteur} · {fmtDate(m.le)} :
                </span>{" "}
                {m.corps}
              </li>
            ))}
          </ul>
          <Textarea aria-label="Message" value={msg} onChange={(e) => setMsg(e.target.value)} />
          <Button size="sm" disabled={!msg.trim()} onClick={() => sendMsg.mutate({ corps: msg }, { onSuccess: () => setMsg("") })}>
            Envoyer
          </Button>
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
      {q.error ? (
        <Forbidden error={q.error} />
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
  async function exportData(userId: string) {
    try {
      const res = await apiClient.get<unknown>(`/dcl/gcl/fideles/${userId}/export`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `donnees-fidele-${userId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      push({ title: errorMessage(e), variant: "error" });
    }
  }
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Fidèles inscrits" lead="Vérification de la pièce d'identité (palier 2) ; export des données personnelles sur demande adressée à protection.donnees@generationcontenulocal.cd." />
      <Select aria-label="Filtre" className="max-w-xs" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="a_verifier">Identité à vérifier</option>
        <option value="verifiee">Identité vérifiée</option>
      </Select>
      {q.error ? (
        <Forbidden error={q.error} />
      ) : (
        <SimpleTable
          headers={["Fidèle", "Communauté", "Identité", ""]}
          rows={(q.data ?? []).map((f) => [
            `${f.nom} (${f.email})`,
            f.communaute?.nom ?? f.communauteNonPartenaire ?? "-",
            f.identiteVerifieeLe ? `Vérifiée le ${fmtDate(f.identiteVerifieeLe)}` : "À vérifier",
            <div key={f.userId} className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => verify.mutate({ userId: f.userId, verifiee: !f.identiteVerifieeLe })}>
                {f.identiteVerifieeLe ? "Annuler la vérification" : "Identité vérifiée"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => exportData(f.userId)}>
                Exporter
              </Button>
            </div>,
          ])}
        />
      )}
    </div>
  );
}

export function GclSignalements() {
  const s = useDcl<{ id: string; reference: string; nature: string; statut: string; description: string; contact: string; projet: { titre: string } | null; eglise: EgliseResume | null; creeLe: string }[]>(
    "/dcl/gcl/signalements",
  );
  const r = useDcl<{ id: string; eglise: EgliseResume; membre: { nom: string }; motif: string; statut: string; creeLe: string }[]>("/dcl/gcl/retraits");
  const upd = useDclAction<{ id: string; statut: string }>("patch", (b) => `/dcl/gcl/signalements/${b.id}`, "Signalement mis à jour.");
  const dec = useDclAction<{ id: string; appliquer: boolean }>("post", (b) => `/dcl/gcl/retraits/${b.id}/decision`, "Décision enregistrée.");
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Signalements et retraits" />
      <Block title="Signalements « Signaler un abus »">
        {s.error ? (
          <Forbidden error={s.error} />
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
              <Select key={x.id} aria-label="Statut" value={x.statut} onChange={(e) => upd.mutate({ id: x.id, statut: e.target.value })}>
                <option value="OUVERT">Ouvert</option>
                <option value="EN_TRAITEMENT">En traitement</option>
                <option value="CLOS">Clos</option>
              </Select>,
            ])}
          />
        )}
      </Block>
      <Block title="Retraits de membres portant un projet en cours">
        <SimpleTable
          headers={["Communauté", "Membre", "Motif", "Statut", ""]}
          rows={(r.data ?? []).map((x) => [
            x.eglise.nom,
            x.membre.nom,
            x.motif,
            x.statut,
            x.statut === "SOUMIS_GCL" ? (
              <div key={x.id} className="flex gap-2">
                <Button size="sm" onClick={() => dec.mutate({ id: x.id, appliquer: true })}>
                  Appliquer
                </Button>
                <Button size="sm" variant="outline" onClick={() => dec.mutate({ id: x.id, appliquer: false })}>
                  Rejeter
                </Button>
              </div>
            ) : (
              "-"
            ),
          ])}
        />
      </Block>
    </div>
  );
}

// --- Calendrier et cycle des themes ------------------------------------------------------------------------------

export function GclCalendar() {
  const year = new Date().getFullYear();
  const [plan, setPlan] = useState({ annee: String(year), mois: "1", tradition: "CHRETIEN_DIMANCHE" as Tradition, type: "MENSUEL", egliseHoteId: "", theme: "", moisCycle: "" });
  const eglises = useDcl<EgliseResume[]>(`/dcl/eglises?tradition=${plan.tradition}`);
  const cycle = useDcl<{ tradition: Tradition; annee: number; mois: number; moisCycle: number }[]>(`/dcl/cycle-calendrier?tradition=${plan.tradition}&annee=${plan.annee}`);
  const [grid, setGrid] = useState<Record<number, string>>({});
  useEffect(() => {
    const g: Record<number, string> = {};
    for (const c of cycle.data ?? []) g[c.mois] = String(c.moisCycle);
    setGrid(g);
  }, [cycle.data]);
  const planA = useDclAction<Record<string, unknown>>("post", "/dcl/gcl/dimanches", "Rendez-vous planifié.");
  const cycleA = useDclAction<{ entrees: unknown[] }>("put", "/dcl/cycle-calendrier", "Calendrier des thèmes enregistré.");
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Planning annuel" lead="Communautés hôtes, thèmes et calendrier des thèmes (mois civil → mois du cycle), par tradition." />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Sous-entrée" htmlFor="cal-trad">
          <Select id="cal-trad" value={plan.tradition} onChange={(e) => setPlan({ ...plan, tradition: e.target.value as Tradition })}>
            {TRADITIONS.map((t) => (
              <option key={t} value={t}>
                {TRADITION_META[t].sousEntree}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Année" htmlFor="cal-an">
          <Input id="cal-an" value={plan.annee} onChange={(e) => setPlan({ ...plan, annee: e.target.value })} />
        </Field>
      </div>
      <Block title="Planifier un rendez-vous" description="La date est calculée : dernier jour de culte du mois selon la tradition.">
        <div className="grid gap-3 sm:grid-cols-3">
          <Select aria-label="Mois" value={plan.mois} onChange={(e) => setPlan({ ...plan, mois: e.target.value })}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                Mois {i + 1}
              </option>
            ))}
          </Select>
          <Select aria-label="Type" value={plan.type} onChange={(e) => setPlan({ ...plan, type: e.target.value })}>
            <option value="MENSUEL">Rendez-vous mensuel</option>
            <option value="LEVEE_FONDS">Levée de fonds</option>
          </Select>
          <Select aria-label="Communauté hôte" value={plan.egliseHoteId} onChange={(e) => setPlan({ ...plan, egliseHoteId: e.target.value })}>
            <option value="">Communauté hôte</option>
            {(eglises.data ?? []).map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom}
              </option>
            ))}
          </Select>
          <Input aria-label="Thème" placeholder="Thème" className="sm:col-span-2" value={plan.theme} onChange={(e) => setPlan({ ...plan, theme: e.target.value })} />
          <Input aria-label="Mois du cycle" placeholder="Mois du cycle (1-12)" value={plan.moisCycle} onChange={(e) => setPlan({ ...plan, moisCycle: e.target.value })} />
        </div>
        <Button
          loading={planA.isPending}
          onClick={() =>
            planA.mutate({
              annee: Number(plan.annee),
              mois: Number(plan.mois),
              tradition: plan.tradition,
              type: plan.type,
              egliseHoteId: plan.egliseHoteId || null,
              theme: plan.theme,
              moisCycle: plan.moisCycle ? Number(plan.moisCycle) : null,
            })
          }
        >
          Planifier
        </Button>
      </Block>
      <Block title="Calendrier des thèmes" description="Toutes les communautés d'une même tradition traitent le même thème le même mois.">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <Field key={m} label={`Mois ${m}`} htmlFor={`cyc-${m}`}>
              <Input id={`cyc-${m}`} value={grid[m] ?? ""} onChange={(e) => setGrid({ ...grid, [m]: e.target.value })} />
            </Field>
          ))}
        </div>
        <Button
          loading={cycleA.isPending}
          onClick={() =>
            cycleA.mutate({
              entrees: Object.entries(grid)
                .filter(([, v]) => v)
                .map(([mois, v]) => ({ tradition: plan.tradition, annee: Number(plan.annee), mois: Number(mois), moisCycle: Number(v) })),
            })
          }
        >
          Enregistrer le calendrier des thèmes
        </Button>
      </Block>
    </div>
  );
}

// --- Bibliotheque du kit -----------------------------------------------------------------------------------------

const EMPTY_RES = { code: "", categorie: "GUIDE_MENSUEL", tradition: "CHRETIEN_DIMANCHE", moisCycle: "", titre: "", referencesTxt: "", ideeCentrale: "", themeSession: "", contenuMd: "", visibleFidele: false };

export function GclKit() {
  const { hasRole } = useSession();
  const [filters, setFilters] = useState({ statut: "", categorie: "", tradition: "" });
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();
  const list = useDcl<Ressource[]>(`/dcl/gcl/ressources${qs ? `?${qs}` : ""}`);
  const stats = useDcl<{ parAction: Record<string, number> }>("/dcl/gcl/ressources/statistiques");
  const [edit, setEdit] = useState<(typeof EMPTY_RES & { id?: string }) | null>(null);
  const create = useDclAction<Record<string, unknown>>("post", "/dcl/gcl/ressources", "Ressource créée.");
  const update = useDclAction<Record<string, unknown> & { id: string }>("patch", (b) => `/dcl/gcl/ressources/${b.id}`, "Ressource modifiée (nouvelle version si elle était validée).");
  const validate = useDclAction<{ id: string; statut: string; validationReligieuse: boolean }>("post", (b) => `/dcl/ressources/${b.id}/validation`, "Statut mis à jour.");
  const validator = hasRole("DCL_RELIGIOUS_VALIDATOR");
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title="Bibliothèque du Kit Foi et Prospérité" lead="Contenu chargé et modifié ici, jamais codé en dur. Les guides du Vendredi restent « à valider » jusqu'à la validation religieuse." />
      {stats.data && (
        <p className="text-sm text-muted-foreground">
          Usage : {Object.entries(stats.data.parAction).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(" · ")}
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
      {list.error ? (
        <Forbidden error={list.error} />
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
                <Button size="sm" variant="outline" onClick={() => validate.mutate({ id: r.id, statut: "A_VALIDER", validationReligieuse: false })}>
                  À valider
                </Button>
              )}
              {r.statut === "A_VALIDER" && validator && r.tradition === "MUSULMAN_VENDREDI" && r.categorie === "GUIDE_MENSUEL" && !r.validationReligieuse && (
                <Button size="sm" variant="outline" onClick={() => validate.mutate({ id: r.id, statut: "A_VALIDER", validationReligieuse: true })}>
                  Validation religieuse obtenue
                </Button>
              )}
              {r.statut === "A_VALIDER" && !validator && (
                <Button size="sm" onClick={() => validate.mutate({ id: r.id, statut: "VALIDE", validationReligieuse: false })}>
                  Valider
                </Button>
              )}
              {r.statut === "VALIDE" && !validator && (
                <Button size="sm" variant="ghost" onClick={() => validate.mutate({ id: r.id, statut: "ARCHIVE", validationReligieuse: false })}>
                  Archiver
                </Button>
              )}
            </div>,
          ])}
        />
      )}
      {validator && (
        <p className="text-sm text-muted-foreground">
          Validateur religieux désigné par GCL : votre nom et la date sont enregistrés à chaque validation religieuse.
        </p>
      )}
      {edit && (
        <Block title={edit.id ? "Modifier la ressource" : "Nouvelle ressource"} description="Guides : sections « Textes », « Idée centrale », « Plan », « Illustration », « Appel à l'action », « Session » (Sabbat : « Pendant le sabbat », « Après le sabbat »).">
          <div className="grid gap-3 sm:grid-cols-4">
            <Input aria-label="Code" placeholder="GM-DIM-01" disabled={!!edit.id} value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })} />
            <Select aria-label="Catégorie" disabled={!!edit.id} value={edit.categorie} onChange={(e) => setEdit({ ...edit, categorie: e.target.value })}>
              {Object.entries(CATEGORIE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Select aria-label="Tradition" value={edit.tradition} onChange={(e) => setEdit({ ...edit, tradition: e.target.value })}>
              <option value="">Commune</option>
              {TRADITIONS.map((t) => (
                <option key={t} value={t}>
                  {TRADITION_META[t].sousEntree}
                </option>
              ))}
            </Select>
            <Input aria-label="Mois du cycle" placeholder="Mois du cycle" value={edit.moisCycle} onChange={(e) => setEdit({ ...edit, moisCycle: e.target.value })} />
          </div>
          <Input aria-label="Titre" placeholder="Titre" value={edit.titre} onChange={(e) => setEdit({ ...edit, titre: e.target.value })} />
          <Input aria-label="Références" placeholder="Textes ou références" value={edit.referencesTxt} onChange={(e) => setEdit({ ...edit, referencesTxt: e.target.value })} />
          <Input aria-label="Idée centrale" placeholder="Idée centrale (version fidèle)" value={edit.ideeCentrale} onChange={(e) => setEdit({ ...edit, ideeCentrale: e.target.value })} />
          <Input aria-label="Thème de la Session" placeholder="Thème de la Session" value={edit.themeSession} onChange={(e) => setEdit({ ...edit, themeSession: e.target.value })} />
          <Textarea aria-label="Contenu Markdown" rows={12} className="font-mono" value={edit.contenuMd} onChange={(e) => setEdit({ ...edit, contenuMd: e.target.value })} />
          <label className="flex items-start gap-2">
            <input type="checkbox" className={checkboxClass} checked={edit.visibleFidele} onChange={(e) => setEdit({ ...edit, visibleFidele: e.target.checked })} />
            Visible du fidèle (kit commun)
          </label>
          <div className="flex gap-2">
            <Button
              loading={create.isPending || update.isPending}
              onClick={() => {
                const body = { ...edit, tradition: edit.tradition || null, moisCycle: edit.moisCycle ? Number(edit.moisCycle) : null };
                if (edit.id) {
                  const { titre, referencesTxt, ideeCentrale, themeSession, contenuMd, visibleFidele } = body;
                  update.mutate({ id: edit.id, titre, referencesTxt, ideeCentrale, themeSession, contenuMd, visibleFidele }, { onSuccess: () => setEdit(null) });
                } else create.mutate(body, { onSuccess: () => setEdit(null) });
              }}
            >
              Enregistrer
            </Button>
            <Button variant="ghost" onClick={() => setEdit(null)}>
              Annuler
            </Button>
          </div>
        </Block>
      )}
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

export function GclSettings() {
  const q = useDcl<Param[]>("/dcl/parametres");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const save = useDclAction<{ valeurs: Record<string, unknown> }>("put", "/dcl/parametres", "Paramètres enregistrés.");
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Forbidden error={q.error} />;
  const parse = (p: Param, raw: string): unknown => {
    if (p.kind === "int") return Number(raw);
    if (p.kind === "bool") return raw === "true";
    if (p.kind === "json") return JSON.parse(raw);
    return raw;
  };
  return (
    <div className="min-w-0 max-w-3xl space-y-6">
      <PageTitle title="Paramètres du module" lead="Points encore ouverts du pack, modifiables sans redéploiement (administrateur GCL)." />
      <ul className="space-y-4">
        {q.data.map((p) => {
          const current = draft[p.key] ?? (p.kind === "json" ? JSON.stringify(p.value, null, 2) : String(p.value));
          return (
            <li key={p.key} className="rounded-xl border border-border p-4">
              <Field label={p.label} htmlFor={`par-${p.key}`} hint={p.isDefault ? "Valeur par défaut du pack." : `Défaut : ${typeof p.default === "object" ? "liste du pack" : String(p.default)}`}>
                {p.kind === "bool" || p.kind === "choice" ? (
                  <Select id={`par-${p.key}`} value={current} onChange={(e) => setDraft({ ...draft, [p.key]: e.target.value })}>
                    {(p.kind === "bool" ? ["true", "false"] : p.choices).map((c) => (
                      <option key={c} value={c}>
                        {c === "true" ? "Activé" : c === "false" ? "Désactivé" : c}
                      </option>
                    ))}
                  </Select>
                ) : p.kind === "json" ? (
                  <Textarea id={`par-${p.key}`} rows={8} className="font-mono" value={current} onChange={(e) => setDraft({ ...draft, [p.key]: e.target.value })} />
                ) : (
                  <Input id={`par-${p.key}`} value={current} onChange={(e) => setDraft({ ...draft, [p.key]: e.target.value })} />
                )}
              </Field>
            </li>
          );
        })}
      </ul>
      <Button
        loading={save.isPending}
        onClick={() => {
          try {
            const valeurs = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, parse(q.data!.find((p) => p.key === k)!, v)]));
            save.mutate({ valeurs }, { onSuccess: () => setDraft({}) });
          } catch {
            /* JSON invalide : rien n'est envoye */
          }
        }}
        disabled={!Object.keys(draft).length}
      >
        Enregistrer
      </Button>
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

export function PrizeRanking({ canSurvey }: { canSurvey?: boolean }) {
  const editions = useDcl<{ edition: number; critere: string }[]>("/dcl/prix-editions");
  const [edition, setEdition] = useState<number | null>(null);
  const current = edition ?? editions.data?.[0]?.edition ?? null;
  const q = useDcl<Classement>(current ? `/dcl/prix-bon-berger/${current}/classement` : null);
  const [survey, setSurvey] = useState({ egliseId: "", echantillon: "", nonConfirmes: "" });
  const sondage = useDclAction<Record<string, unknown>>("post", `/dcl/prix-bon-berger/${current}/sondages`, "Sondage enregistré.");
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
      {editions.error && <Forbidden error={editions.error} />}
      {q.data && (
        <>
          <p className="text-sm text-muted-foreground">
            Date d&apos;arrêt des chiffres : {fmtDate(q.data.dateArret)} · seuil du sondage : {Math.round(Number(q.data.seuilSondage) * 100)} % de cas non confirmés.
          </p>
          {q.data.sousEntrees.map((s) => (
            <Block key={s.tradition} title={s.sousEntree}>
              <SimpleTable
                headers={["Rang", "Communauté", "Valeur", "Départage"]}
                rows={s.classement.map((r) => [
                  r.rang,
                  `${r.eglise.nom} (${r.eglise.ville})`,
                  r.valeur,
                  fmtDepartage(r.departage),
                ])}
                empty="Aucune communauté classée."
              />
              {s.retirees.length > 0 && <p className="text-xs text-danger">Retirées après sondage : {s.retirees.map((r) => r.eglise.nom).join(", ")}</p>}
            </Block>
          ))}
          {canSurvey && (
            <Block title="Résultat d'un sondage de contrôle">
              <div className="grid gap-2 sm:grid-cols-3">
                <Select aria-label="Communauté" value={survey.egliseId} onChange={(e) => setSurvey({ ...survey, egliseId: e.target.value })}>
                  <option value="">Communauté</option>
                  {q.data.sousEntrees.flatMap((s) => [...s.classement, ...s.retirees]).map((r) => (
                    <option key={r.eglise.id} value={r.eglise.id}>
                      {r.eglise.nom}
                    </option>
                  ))}
                </Select>
                <Input aria-label="Échantillon" placeholder="Échantillon" value={survey.echantillon} onChange={(e) => setSurvey({ ...survey, echantillon: e.target.value })} />
                <Input aria-label="Non confirmés" placeholder="Non confirmés" value={survey.nonConfirmes} onChange={(e) => setSurvey({ ...survey, nonConfirmes: e.target.value })} />
              </div>
              <Button
                size="sm"
                disabled={!survey.egliseId || !survey.echantillon}
                onClick={() => sondage.mutate({ egliseId: survey.egliseId, echantillon: Number(survey.echantillon), nonConfirmes: Number(survey.nonConfirmes || 0) })}
              >
                Enregistrer le sondage
              </Button>
            </Block>
          )}
        </>
      )}
    </div>
  );
}
