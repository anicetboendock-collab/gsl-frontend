"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { CELLULE_ECOUTE } from "@/lib/ecoute";
import {
  DCL_BASE,
  GRATUITE,
  PLAN_AFFAIRES_HREF,
  RESPONSABILITES,
  TRADITIONS,
  TRADITION_META,
  TRANCHE_LABELS,
  apiFileHref,
  fmtAmount,
  fmtDate,
  type EgliseResume,
  type Libelles,
  type ProjetDetail,
  type Ressource,
  type Tradition,
} from "@/lib/dcl";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState } from "@/components/ui/misc";
import {
  Block,
  ErrorNote,
  Field,
  Frise,
  GratuiteBanner,
  KeyValue,
  Loading,
  PageTitle,
  StatutBadge,
  checkboxClass,
  useDcl,
  useDclAction,
} from "@/components/dcl/ui";

interface FideleDashboard {
  fidele: { nom: string; identiteVerifiee: boolean };
  libelles: Libelles;
  communaute: {
    declaration: { tradition: Tradition; egliseNonPartenaire: string } | null;
    eglise: EgliseResume | null;
    responsableReligieux: string | null;
    statut: "MEMBRE_VALIDE" | "DECLAREE";
    membreValideDepuis: string | null;
    prochainRendezVous: string;
    egliseHote: EgliseResume | null;
    theme: string;
    prochaineLeveeFonds: string;
    trimestre: string;
    clotureSoumissions: string;
  };
  qrCodeSession: string;
  parcoursGcl: { code: string; libelle: string; lien: string }[];
  projets: ProjetDetail[];
  mentor: string | null;
  sosDirigeant: string;
  contributions: { id: string; projet: string; montant: string; devise: string; recuLe: string; canal: string }[];
  projetsASoutenir: { id: string; titre: string; statut: ProjetDetail["statut"]; montantCibleUsd: string | null; referenceCollecte: string | null }[];
  enseignementDuMois: (Ressource & { rendezVous?: string }) | null;
  lienPlanAffaires: string;
  mentionGratuite: string;
}

function NotRegistered() {
  return (
    <EmptyState
      title="Vous n'êtes pas encore inscrit au parcours « Foi et Prospérité »"
      description="Inscrivez-vous librement en indiquant votre communauté : vous aurez aussitôt votre tableau de bord."
      action={
        <Link className="font-semibold text-primary hover:underline" href={`${DCL_BASE}/inscription`}>
          Je suis fidèle, je m&apos;inscris
        </Link>
      }
    />
  );
}

export function FideleOverview() {
  const q = useDcl<FideleDashboard>("/dcl/moi/tableau-de-bord");
  if (q.isLoading) return <Loading />;
  if (q.error instanceof ApiClientError && q.error.status === 404) return <NotRegistered />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const d = q.data;
  const c = d.communaute;
  const projet = d.projets[0];
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title={`Bonjour, ${d.fidele.nom}`} lead={`${d.libelles.sousEntree} · votre tableau de bord`} />
      {!d.fidele.identiteVerifiee && (
        <p className="rounded-xl bg-warning/10 p-3 text-sm">
          Votre identité n&apos;est pas encore vérifiée par GCL (palier 2) : elle l&apos;est avant le dépôt de votre projet.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Block title="Ma communauté">
          <KeyValue
            items={[
              ["Communauté", c.eglise ? `${c.eglise.nom} (${c.eglise.ville})` : c.declaration?.egliseNonPartenaire || "-"],
              ["Sous-entrée", d.libelles.sousEntree],
              [d.libelles.pasteur, c.responsableReligieux ?? "-"],
              ["Statut", c.statut === "MEMBRE_VALIDE" ? `Membre validé depuis le ${fmtDate(c.membreValideDepuis)}` : "Déclarée"],
              ["Prochain rendez-vous", `${fmtDate(c.prochainRendezVous)}${c.egliseHote ? ` · ${c.egliseHote.nom}` : ""}`],
              ["Prochaine levée de fonds", `${fmtDate(c.prochaineLeveeFonds)} (${c.trimestre})`],
              ["Clôture des soumissions", fmtDate(c.clotureSoumissions)],
            ]}
          />
          <Link href={`${DCL_BASE}/espace/profil`} className="inline-block text-primary hover:underline">
            Changer de communauté
          </Link>
        </Block>
        <Block title="Mon QR code" description={`Accès à la Session après le ${d.libelles.culte.toLowerCase()}. Présentez-le au stand.`}>
          <p className="break-all rounded-lg bg-surface-muted p-3 text-center font-mono text-base tracking-wide">{d.qrCodeSession}</p>
        </Block>
        <Block title="Mon projet" action={<Link href={`${DCL_BASE}/espace/projet/nouveau`} className="text-sm text-primary hover:underline">Soumettre mon projet</Link>}>
          {projet ? (
            <>
              <p className="font-medium">
                <Link href={`${DCL_BASE}/espace/projet/${projet.id}`} className="hover:underline">
                  {projet.titre}
                </Link>{" "}
                <StatutBadge statut={projet.statut} />
              </p>
              <Frise statut={projet.statut} historique={projet.historique} />
              {projet.motifRetour && <p className="text-sm text-warning">{projet.motifRetour}</p>}
              {d.projets.length > 1 && <p className="text-xs text-muted-foreground">{d.projets.length} projets au total.</p>}
            </>
          ) : (
            <p className="text-muted-foreground">Aucun projet pour le moment.</p>
          )}
          <GratuiteBanner text={d.mentionGratuite} />
          <Link href={PLAN_AFFAIRES_HREF} className="inline-block text-primary hover:underline">
            Préparer mon plan d&apos;affaires
          </Link>
        </Block>
        <Block title="Mon financement">
          {projet ? (
            <KeyValue
              items={[
                ["Montant visé", fmtAmount(projet.montantCibleUsd)],
                ["Montant réuni publié", fmtAmount(projet.montantReuniPublie?.equivalentUsd)],
                [
                  "Tranches",
                  projet.tranches?.length
                    ? projet.tranches.map((t) => `${t.rang} : ${fmtAmount(t.montantUsd)} (${TRANCHE_LABELS[t.statut] ?? t.statut})`).join(" · ")
                    : "-",
                ],
              ]}
            />
          ) : (
            <p className="text-muted-foreground">-</p>
          )}
        </Block>
        <Block title="Mon accompagnement">
          <KeyValue
            items={[
              ["Mentor", d.mentor ?? "-"],
              ["Prochain jalon", projet?.prochainJalon ? `${projet.prochainJalon.code} · ${fmtDate(projet.prochainJalon.echeance)}` : "-"],
              ["Pièces à déposer", projet?.prochainJalon?.pieces.join(", ") || "-"],
              ["Cellule SOS-Dirigeant", d.sosDirigeant],
            ]}
          />
        </Block>
        <Block title="Mon parcours">
          <ul className="space-y-1">
            {d.parcoursGcl.map((p) => (
              <li key={p.code}>
                <Link href={p.lien} className="text-primary hover:underline">
                  {p.libelle}
                </Link>
              </li>
            ))}
          </ul>
        </Block>
        <Block title="Mes contributions">
          {d.contributions.length ? (
            <ul className="space-y-1">
              {d.contributions.map((c2) => (
                <li key={c2.id}>
                  {c2.projet} · {fmtAmount(c2.montant, c2.devise)} le {fmtDate(c2.recuLe)} ·{" "}
                  <a href={apiFileHref(`/dcl/dons/${c2.id}/recu.pdf`)} className="text-primary hover:underline">
                    Reçu
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Aucune contribution enregistrée.</p>
          )}
        </Block>
        <Block title="Projets à soutenir">
          {d.projetsASoutenir.length ? (
            <ul className="space-y-1">
              {d.projetsASoutenir.map((p) => (
                <li key={p.id}>
                  <Link href={`${DCL_BASE}/projets/${p.id}`} className="text-primary hover:underline">
                    {p.titre}
                  </Link>{" "}
                  · {fmtAmount(p.montantCibleUsd)} {p.referenceCollecte ? `(${p.referenceCollecte})` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Aucun projet validé de votre communauté pour le moment.</p>
          )}
        </Block>
        <Block title="Enseignement du mois" className="lg:col-span-2">
          {d.enseignementDuMois ? (
            <KeyValue
              items={[
                ["Thème", d.enseignementDuMois.titre],
                ["Textes ou références", d.enseignementDuMois.referencesTxt || "-"],
                ["Idée centrale", d.enseignementDuMois.ideeCentrale || "-"],
                ["Thème de la Session", d.enseignementDuMois.themeSession || "-"],
              ]}
            />
          ) : (
            <p className="text-muted-foreground">L&apos;enseignement du mois sera bientôt publié.</p>
          )}
        </Block>
      </div>
    </div>
  );
}

// --- Soumettre mon projet ---------------------------------------------------------------------------------

const STEPS = ["Mon idée", "Mon marché", "Mon besoin", "Pièces", "Envoi"];

interface Prochaines {
  sousEntrees: { tradition: Tradition; prochaineLeveeFonds: string; clotureSoumissions: string }[];
}

async function uploadFile(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("confidentiality", "CONFIDENTIAL");
  return (await apiClient.upload<{ id: string }>("/documents", form)).data!.id;
}

export function ProjectWizard({ projetId }: { projetId?: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [id, setId] = useState<string | undefined>(projetId);
  const [form, setForm] = useState({ titre: "", secteur: "", description: "", marcheVise: "", besoinEstimeUsd: "", besoinDetail: "", businessPlanId: "" });
  const [pieceLabel, setPieceLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const existing = useDcl<ProjetDetail>(projetId ? `/dcl/projets/${projetId}` : null);
  const config = useDcl<Prochaines>("/dcl/configuration");
  const dashboard = useDcl<FideleDashboard>("/dcl/moi/tableau-de-bord");

  useEffect(() => {
    const p = existing.data;
    if (p)
      setForm({
        titre: p.titre ?? "",
        secteur: p.secteur ?? "",
        description: p.description ?? "",
        marcheVise: p.marcheVise ?? "",
        besoinEstimeUsd: p.besoinEstimeUsd ?? "",
        besoinDetail: p.besoinDetail ?? "",
        businessPlanId: p.businessPlanId ?? "",
      });
  }, [existing.data]);

  useEffect(() => {
    // Plan d'affaires finalisé dans l'assistant : `?plan=<uuid>` le pré-sélectionne (nouveau projet uniquement).
    if (projetId) return;
    const plan = new URLSearchParams(window.location.search).get("plan");
    if (plan) setForm((f) => ({ ...f, businessPlanId: plan }));
  }, [projetId]);

  const tradition = dashboard.data?.communaute.declaration?.tradition;
  const dates = config.data?.sousEntrees.find((s) => s.tradition === tradition);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(): Promise<string> {
    const body = {
      titre: form.titre,
      secteur: form.secteur,
      description: form.description,
      marcheVise: form.marcheVise,
      besoinDetail: form.besoinDetail,
      besoinEstimeUsd: form.besoinEstimeUsd ? form.besoinEstimeUsd : null,
      businessPlanId: form.businessPlanId.trim() || null,
    };
    if (id) {
      await apiClient.patch(`/dcl/projets/${id}`, body);
      return id;
    }
    const created = await apiClient.post<ProjetDetail>("/dcl/projets", body);
    setId(created.data!.id);
    return created.data!.id;
  }

  async function next(event?: FormEvent) {
    event?.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (step === 0 && (!form.titre.trim() || !form.description.trim())) throw new Error("Indiquez le titre et la description de votre idée.");
      const pid = await save();
      if (step === 3 && file) {
        const documentId = await uploadFile(file);
        await apiClient.post(`/dcl/projets/${pid}/pieces`, { documentId, libelle: pieceLabel || file.name });
        setFile(null);
        setPieceLabel("");
      }
      if (step === STEPS.length - 2) {
        router.push(`${DCL_BASE}/espace/projet/${pid}?depot=1`);
        return;
      }
      setStep((s) => s + 1);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 max-w-3xl space-y-6">
      <PageTitle title="Soumettre mon projet" />
      <GratuiteBanner text={GRATUITE} />
      {dates && (
        <p className="text-sm text-muted-foreground">
          Prochaine clôture des soumissions : <strong>{fmtDate(dates.clotureSoumissions)}</strong> ; prochain{" "}
          {TRADITION_META[dates.tradition].sousEntree.split(" ")[0]} de la levée de fonds : <strong>{fmtDate(dates.prochaineLeveeFonds)}</strong>.
        </p>
      )}
      <ol className="flex flex-wrap gap-2 text-sm" aria-label="Étapes">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={`rounded-full border px-3 py-1 ${i === step ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
            {i + 1}. {s}
          </li>
        ))}
      </ol>
      <form onSubmit={next} className="space-y-4">
        {step === 0 && (
          <>
            <Field label="Titre du projet" htmlFor="pw-titre">
              <Input id="pw-titre" required value={form.titre} onChange={set("titre")} />
            </Field>
            <Field label="Secteur d'activité" htmlFor="pw-secteur">
              <Input id="pw-secteur" value={form.secteur} onChange={set("secteur")} />
            </Field>
            <Field label="Mon idée" htmlFor="pw-desc">
              <Textarea id="pw-desc" required rows={6} value={form.description} onChange={set("description")} />
            </Field>
          </>
        )}
        {step === 1 && (
          <Field label="Mon marché : clients visés, concurrence, prix" htmlFor="pw-marche">
            <Textarea id="pw-marche" rows={6} value={form.marcheVise} onChange={set("marcheVise")} />
          </Field>
        )}
        {step === 2 && (
          <>
            <Field label="Besoin estimé (USD)" htmlFor="pw-besoin">
              <Input id="pw-besoin" inputMode="decimal" value={form.besoinEstimeUsd} onChange={set("besoinEstimeUsd")} />
            </Field>
            <Field label="Détail du besoin" htmlFor="pw-detail">
              <Textarea id="pw-detail" rows={4} value={form.besoinDetail} onChange={set("besoinDetail")} />
            </Field>
            <div className="rounded-lg border border-border p-4 text-sm">
              <Link href={PLAN_AFFAIRES_HREF} className="font-semibold text-primary hover:underline">
                Préparer mon plan d&apos;affaires
              </Link>
              <p className="mt-1 text-muted-foreground">Facultatif : joignez la référence du plan d&apos;affaires préparé avec l&apos;assistant.</p>
              <Field label="Référence du plan d'affaires (facultatif)" htmlFor="pw-bp" className="mt-3">
                <Input id="pw-bp" value={form.businessPlanId} onChange={set("businessPlanId")} />
              </Field>
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <p className="text-sm text-muted-foreground">Facultatif : devis, photos, pièces utiles à l&apos;étude.</p>
            <Field label="Libellé de la pièce" htmlFor="pw-plib">
              <Input id="pw-plib" value={pieceLabel} onChange={(e) => setPieceLabel(e.target.value)} />
            </Field>
            <Field label="Fichier (PDF ou image)" htmlFor="pw-file">
              <Input id="pw-file" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
            {existing.data?.pieces?.length ? (
              <ul className="text-sm">
                {existing.data.pieces.map((p) => (
                  <li key={p.id}>{p.libelle}</li>
                ))}
              </ul>
            ) : null}
          </>
        )}
        <ErrorNote error={error} />
        <div className="flex gap-2">
          {step > 0 && (
            <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)}>
              Précédent
            </Button>
          )}
          <Button type="submit" loading={busy}>
            {step === STEPS.length - 2 ? "Enregistrer et passer à l'envoi" : "Enregistrer et continuer"}
          </Button>
        </div>
      </form>
    </div>
  );
}

// --- Mon projet ----------------------------------------------------------------------------------------------

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const DEPOT_ERRORS: Record<string, string> = {
  IDENTITE_NON_VERIFIEE: "Votre identité doit être vérifiée par GCL (palier 2) avant le dépôt de votre projet.",
  PROJET_INCOMPLET: "Complétez votre projet avant de le déposer : idée, marché et besoin estimé.",
  CODE_TROP_ESSAIS: "Trop d'essais : réessayez dans 30 minutes.",
};

function DepotPanel({ projet }: { projet: ProjetDetail }) {
  // Libellés de la tradition (spécification §0.1) : communauté du projet, sinon sous-entrée déclarée du fidèle.
  const dashboard = useDcl<FideleDashboard>("/dcl/moi/tableau-de-bord");
  const meta = TRADITION_META[projet.eglise?.tradition ?? dashboard.data?.libelles.tradition ?? "CHRETIEN_DIMANCHE"];
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<{ eglise: EgliseResume; differeDeLaCommunauteDeclaree: boolean; dejaMembreValide: boolean } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const deposit = useDclAction<{ codeEglise?: string; confirmerChangementCommunaute: boolean }>("post", `/dcl/projets/${projet.id}/depot`, "Projet déposé.");

  function explain(e: unknown): string {
    if (e instanceof ApiClientError) {
      if (e.status === 404) return "Code inconnu, ou communauté non active dans votre sous-entrée.";
      if (e.status === 429) return DEPOT_ERRORS.CODE_TROP_ESSAIS ?? e.message;
      if (e.code === "CODE_EGLISE_REQUIS") return `Saisissez le code de ${meta.votreEglise}.`;
      return DEPOT_ERRORS[e.code] ?? e.message;
    }
    return errorMessage(e);
  }

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      const res = await apiClient.post<NonNullable<typeof preview>>("/dcl/adhesion/verification-code", { codeEglise: code });
      setPreview(res.data ?? null);
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Block title="Déposer mon projet" description="Identité vérifiée requise.">
      <Field label={`Code de ${meta.votreEglise}`} htmlFor="depot-code" hint={`Demandez-le à ${meta.votreResponsable} ou à l'Ambassadeur GCL de votre communauté.`}>
        <div className="flex gap-2">
          <Input id="depot-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="FP-DIM-KIN-0042" />
          <Button type="button" variant="outline" onClick={verify} loading={busy} disabled={code.length < 6}>
            Vérifier
          </Button>
        </div>
      </Field>
      <p className="text-xs text-muted-foreground">Déjà membre validé de {meta.votreEglise} ? Déposez sans code.</p>
      {preview && (
        <div className="rounded-lg bg-primary/5 p-3">
          <p>
            Votre projet sera rattaché à {preview.eglise.nom} ({preview.eglise.sousEntree}). {cap(meta.votreResponsable)} ou l&apos;Ambassadeur GCL confirmera sous 5
            jours que vous êtes membre de la communauté.
          </p>
          {preview.differeDeLaCommunauteDeclaree && (
            <label className="mt-2 flex items-start gap-2">
              <input type="checkbox" className={checkboxClass} checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
              Je confirme ce changement de communauté
            </label>
          )}
        </div>
      )}
      {(error || deposit.error) && (
        <p role="alert" className="text-sm text-danger">
          {error ?? explain(deposit.error)}
        </p>
      )}
      <Button
        onClick={() => deposit.mutate({ codeEglise: code || undefined, confirmerChangementCommunaute: confirm })}
        loading={deposit.isPending}
        disabled={!!preview?.differeDeLaCommunauteDeclaree && !confirm}
      >
        Déposer mon projet
      </Button>
    </Block>
  );
}

function Messages({ projetId }: { projetId: string }) {
  const q = useDcl<{ id: string; auteur: string; deGcl: boolean; corps: string; le: string }[]>(`/dcl/projets/${projetId}/messages`);
  const [corps, setCorps] = useState("");
  const post = useDclAction<{ corps: string }>("post", `/dcl/projets/${projetId}/messages`, "Message envoyé.");
  return (
    <Block title="Échanges avec l'équipe GCL">
      <ul className="space-y-2">
        {(q.data ?? []).map((m) => (
          <li key={m.id} className={`rounded-lg p-2 ${m.deGcl ? "bg-primary/5" : "bg-surface-muted"}`}>
            <span className="text-xs text-muted-foreground">
              {m.auteur} {m.deGcl ? "(GCL)" : ""} · {fmtDate(m.le)}
            </span>
            <p className="whitespace-pre-line">{m.corps}</p>
          </li>
        ))}
      </ul>
      <Textarea aria-label="Votre message" value={corps} onChange={(e) => setCorps(e.target.value)} />
      <Button size="sm" disabled={!corps.trim()} loading={post.isPending} onClick={() => post.mutate({ corps }, { onSuccess: () => setCorps("") })}>
        Envoyer
      </Button>
    </Block>
  );
}

export function MyProject({ id }: { id: string }) {
  const q = useDcl<ProjetDetail>(`/dcl/projets/${id}`);
  if (q.isLoading) return <Loading />;
  if (!q.data) return <ErrorNote error={q.error} />;
  const p = q.data;
  const editable = p.statut === "BROUILLON" || p.statut === "A_RETRAVAILLER";
  return (
    <div className="min-w-0 space-y-6">
      <PageTitle title={p.titre} lead={<StatutBadge statut={p.statut} />} />
      <Frise statut={p.statut} historique={p.historique} />
      {p.motifRetour && <p className="rounded-xl bg-warning/10 p-3 text-sm">{p.motifRetour}</p>}
      {p.demandeValidation?.statut === "EN_ATTENTE" && (
        <p className="rounded-xl bg-primary/5 p-3 text-sm">
          En attente de votre communauté ({p.demandeValidation.eglise.nom}), date limite : {fmtDate(p.demandeValidation.echeanceLe)}.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {editable && <DepotPanel projet={p} />}
        {editable && (
          <Block title="Modifier mon projet">
            <Link href={`${DCL_BASE}/espace/projet/nouveau?id=${p.id}`} className="text-primary hover:underline">
              Reprendre les étapes
            </Link>
          </Block>
        )}
        <Block title="Mon financement">
          <KeyValue
            items={[
              ["Montant visé", fmtAmount(p.montantCibleUsd)],
              ["Montant réuni publié", fmtAmount(p.montantReuniPublie?.equivalentUsd)],
              ["Référence de collecte", p.referenceCollecte ?? "-"],
              ["Présentation prévue", p.trimestreCollecte || "-"],
            ]}
          />
          {p.tranches?.map((t) => (
            <p key={t.id}>
              Tranche {t.rang} : {fmtAmount(t.montantUsd)} · {TRANCHE_LABELS[t.statut] ?? t.statut}
              {t.jalonRequis ? ` (après ${t.jalonRequis})` : ""}
            </p>
          ))}
          {["VALIDE", "ENVOYE_EGLISE", "EN_COLLECTE", "FINANCE", "PARTIELLEMENT_FINANCE", "EN_ACCOMPAGNEMENT", "MATURE"].includes(p.statut) && (
            <a className="text-primary hover:underline" href={apiFileHref(`/dcl/projets/${p.id}/fiche-projet.pdf`)}>
              Télécharger la fiche-projet (PDF)
            </a>
          )}
        </Block>
        <Block title="Mon accompagnement">
          <KeyValue items={[["Mentor", p.mentor ?? "-"], ["Cellule SOS-Dirigeant", `${CELLULE_ECOUTE.phoneIntl} (WhatsApp 24 h/24)`]]} />
          <ul className="space-y-1">
            {p.jalons?.map((j) => (
              <li key={j.id}>
                {j.code} · échéance {fmtDate(j.echeance)} {j.attesteLe ? `· attesté le ${fmtDate(j.attesteLe)}` : `· pièces : ${j.piecesAttendues.join(", ")}`}
              </li>
            ))}
          </ul>
        </Block>
        <Block title="Avis de GCL">
          {p.avis?.length ? (
            p.avis.map((a) => (
              <p key={a.le}>
                <strong>{a.decision === "VALIDE" ? "Validé" : "À retravailler"}</strong> ({fmtDate(a.le)}) : {a.commentaire || "-"}
              </p>
            ))
          ) : (
            <p className="text-muted-foreground">Pas encore d&apos;avis.</p>
          )}
        </Block>
        <Messages projetId={p.id} />
      </div>
    </div>
  );
}

// --- Profil : changer de communauté ---------------------------------------------------------------------------

interface Profil {
  declaration: { tradition: Tradition; eglise: EgliseResume | null; egliseNonPartenaire: string; membreDepuisAnnee: number; responsabilite: string; responsabiliteAutre: string; profession: string; departements: { id: string }[] } | null;
  membreValide: { eglise: EgliseResume; depuis: string } | null;
  identiteVerifiee: boolean;
}

export function ChangeCommunity() {
  const q = useDcl<Profil>("/dcl/moi/communaute");
  const [tradition, setTradition] = useState<Tradition>("CHRETIEN_DIMANCHE");
  const [egliseId, setEgliseId] = useState("");
  const [nonPart, setNonPart] = useState("");
  const [depuis, setDepuis] = useState("");
  const [resp, setResp] = useState("MEMBRE_SIMPLE");
  const eglises = useDcl<EgliseResume[]>(`/dcl/eglises?tradition=${tradition}`);
  const save = useDclAction<Record<string, unknown>>("put", "/dcl/moi/communaute", "Communauté mise à jour.");
  useEffect(() => {
    const d = q.data?.declaration;
    if (d) {
      setTradition(d.tradition);
      setEgliseId(d.eglise?.id ?? "");
      setNonPart(d.egliseNonPartenaire);
      setDepuis(String(d.membreDepuisAnnee));
      setResp(d.responsabilite);
    }
  }, [q.data]);
  if (q.isLoading) return <Loading />;
  if (q.error) return <NotRegistered />;
  return (
    <div className="max-w-2xl space-y-6">
      <PageTitle title="Ma communauté" lead="Changement libre à tout moment. Un membre validé devra être validé par sa nouvelle communauté au prochain dépôt." />
      {q.data?.membreValide && (
        <p className="text-sm">
          Membre validé de {q.data.membreValide.eglise.nom} depuis le {fmtDate(q.data.membreValide.depuis)}.
        </p>
      )}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({
            tradition,
            egliseId: egliseId || null,
            egliseNonPartenaire: egliseId ? "" : nonPart,
            membreDepuisAnnee: Number(depuis),
            responsabilite: resp,
            consentementDonnees: true,
          });
        }}
      >
        <Field label="Sous-entrée" htmlFor="cc-trad">
          <Select id="cc-trad" value={tradition} onChange={(e) => { setTradition(e.target.value as Tradition); setEgliseId(""); }}>
            {TRADITIONS.map((t) => (
              <option key={t} value={t}>
                {TRADITION_META[t].sousEntree}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Communauté" htmlFor="cc-eglise">
          <Select id="cc-eglise" value={egliseId} onChange={(e) => setEgliseId(e.target.value)}>
            <option value="">Ma communauté n&apos;est pas encore partenaire</option>
            {(eglises.data ?? []).map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom} · {e.ville}
              </option>
            ))}
          </Select>
        </Field>
        {!egliseId && (
          <Field label="Nom de ma communauté" htmlFor="cc-np">
            <Input id="cc-np" value={nonPart} onChange={(e) => setNonPart(e.target.value)} />
          </Field>
        )}
        <Field label="Membre depuis (année)" htmlFor="cc-depuis">
          <Input id="cc-depuis" value={depuis} onChange={(e) => setDepuis(e.target.value)} />
        </Field>
        <Field label="Responsabilité dans la communauté" htmlFor="cc-resp">
          <Select id="cc-resp" value={resp} onChange={(e) => setResp(e.target.value)}>
            {RESPONSABILITES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" loading={save.isPending}>
          Enregistrer
        </Button>
      </form>
    </div>
  );
}
