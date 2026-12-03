"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, FileSignature } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  PROPOSITION_TONES,
  formatDate,
  sujetQuery,
  type EspaceList,
  type EspaceSujets,
  type Invitation,
  type MesValidations,
  type Ouverture,
  type Proposition,
  type Validation,
} from "@/lib/sujets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { CahierView, StatutBadge, VerificationBadge } from "@/components/sujets/display";
import { ErrorNote, Fieldset, SujetsGate } from "@/components/sujets/common";
import { ReponsesLibellees } from "@/components/sujets/reponses";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Espace du valideur : validation groupée (doc 2 §4.2), « Mes validations et mes sujets » (§4.4), détail d'une
 * validation (compléments, lettre d'intérêt signée par code à usage unique), confirmation d'une nouvelle version du
 * cahier (§7.1), suivi d'un sujet proposé et réponse aux ajustements (§4.3).
 */

// --- Validation groupée ---------------------------------------------------------------------------------------------

interface Row {
  code: string;
  titre: string;
  ouverture?: Ouverture;
  avis?: string;
  q1?: string;
  q4?: string;
}

export function ValidationGroupee({ base }: { base: EspaceSujets }) {
  const list = useQuery({
    queryKey: ["sujets", "groupee"],
    queryFn: async () => (await apiClient.get<EspaceList>(`/sujets/espace/a-valider${sujetQuery({ pageSize: 30, statut: "A_VALIDER" })}`)).data!,
  });
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [sig, setSig] = useState({ nom: "", fonction: "", conflit: false, engagement: false, nomAutorise: false });
  const [result, setResult] = useState<{ code: string; ok: boolean; numero: string | null; erreur: string | null }[] | null>(null);
  const items = (list.data?.items ?? []).filter((s) => s.validable && !s.maValidation && !s.institutionRequise);

  const show = async (code: string, titre: string) => {
    setOpen(open === code ? null : code);
    if (!rows[code]?.ouverture) {
      const r = await apiClient.post<Ouverture>(`/sujets/${encodeURIComponent(code)}/validation/ouverture`, { type: "DONNEUR_ORDRE" });
      setRows((p) => ({ ...p, [code]: { ...p[code], code, titre, ouverture: r.data! } }));
    }
  };
  const set = (code: string, titre: string, k: "avis" | "q1" | "q4", v: string) => setRows((p) => ({ ...p, [code]: { ...p[code], code, titre, [k]: v } }));
  const ready = Object.values(rows).filter((r) => r.ouverture && r.avis && r.q1 && r.q4);

  const send = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<{ resultats: typeof result; envoyees: number }>("/sujets/espace/validation-groupee", {
          items: ready.map((r) => ({ code: r.code, versionId: r.ouverture!.affichage.versionId, affichageId: r.ouverture!.affichage.id, avis: r.avis, q1: r.q1, q4: r.q4 })),
          signataireNom: sig.nom,
          signataireFonction: sig.fonction,
          absenceConflit: sig.conflit,
          engagementAccepte: sig.engagement,
          nomAutorise: sig.nomAutorise,
        })
      ).data!,
    onSuccess: (d) => setResult(d.resultats),
  });

  return (
    <SujetsGate>
      <div className="space-y-5">
        <Link href={base} className="focus-ring rounded text-sm text-primary hover:underline">
          Retour aux sujets à valider
        </Link>
        <h1 className="font-display text-2xl font-bold">Validation groupée</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Donnez votre avis global sur plusieurs sujets de votre secteur dans un seul tableau, puis complétez les détails sujet par sujet depuis
          « Mes validations et mes sujets ». Le cahier de chaque sujet doit être affiché avant son envoi.
        </p>
        {result ? (
          <ul className="space-y-2">
            {result.map((r) => (
              <li key={r.code} className="text-sm">
                <span className="font-mono font-semibold">{r.code}</span> : {r.ok ? `validation n° ${r.numero} reçue` : r.erreur}
              </li>
            ))}
          </ul>
        ) : list.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : list.isError && !list.data ? (
          <LoadError error={list.error} onRetry={() => void list.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title="Aucun sujet à valider" />
        ) : (
          <ul className="space-y-3">
            {items.map((s) => {
              const row = rows[s.code];
              return (
                <li key={s.code} className="rounded-lg border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 text-sm">
                      <span className="font-mono text-xs font-semibold text-kicker">{s.code}</span>
                      <br />
                      {s.titre}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => show(s.code, s.titre)} aria-expanded={open === s.code}>
                      {open === s.code ? "Masquer le cahier" : "Afficher le cahier"}
                    </Button>
                  </div>
                  {open === s.code && row?.ouverture && (
                    <div className="mt-3">
                      <CahierView cahier={row.ouverture.cahier} />
                    </div>
                  )}
                  {row?.ouverture && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      {(
                        [
                          ["q1", "1. Le problème existe-t-il ?", row.ouverture.questionnaire.blocs[0]?.questions[0]?.choix],
                          ["q4", "4. Les spécifications correspondent-elles ?", row.ouverture.questionnaire.blocs[1]?.questions[0]?.choix],
                          ["avis", "Avis global", row.ouverture.questionnaire.blocs[5]?.questions[0]?.choix],
                        ] as const
                      ).map(([k, label, choix]) => (
                        <div key={k}>
                          <Label htmlFor={`${s.code}-${k}`}>{label}</Label>
                          <Select id={`${s.code}-${k}`} value={row[k] ?? ""} onChange={(e) => set(s.code, s.titre, k, e.target.value)}>
                            <option value="">Choisir</option>
                            {Object.entries(choix ?? {}).map(([v, l]) => (
                              <option key={v} value={v}>
                                {l}
                              </option>
                            ))}
                          </Select>
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!result && ready.length > 0 && (
          <Fieldset legend={`Signature (${ready.length} sujet${ready.length > 1 ? "s" : ""})`}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="g-nom">Nom du signataire</Label>
                <Input id="g-nom" value={sig.nom} onChange={(e) => setSig({ ...sig, nom: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="g-fonction">Fonction</Label>
                <Input id="g-fonction" value={sig.fonction} onChange={(e) => setSig({ ...sig, fonction: e.target.value })} />
              </div>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={sig.nomAutorise} onChange={(e) => setSig({ ...sig, nomAutorise: e.target.checked })} />
              J&apos;accepte que le nom de mon entreprise figure dans le cahier des charges.
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={sig.conflit} onChange={(e) => setSig({ ...sig, conflit: e.target.checked })} />
              Je déclare que ni mon organisation, ni une société de son groupe, ni l&apos;un de ses dirigeants n&apos;est candidat comme porteur de ces sujets.
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={sig.engagement} onChange={(e) => setSig({ ...sig, engagement: e.target.checked })} />
              Pour chaque avis favorable, mon organisation s&apos;engage à accueillir le sujet et à contribuer à sa réalisation, dans la limite des
              ressources de l&apos;exercice, conformément au cahier des charges affiché.
            </label>
            {send.error && <ErrorNote error={send.error} />}
            <Button onClick={() => send.mutate()} loading={send.isPending} disabled={!sig.nom || !sig.fonction || !sig.conflit}>
              Envoyer les avis
            </Button>
          </Fieldset>
        )}
      </div>
    </SujetsGate>
  );
}

// --- Mes validations et mes sujets ----------------------------------------------------------------------------------

export function MesValidationsView({ base }: { base: EspaceSujets }) {
  const q = useQuery({ queryKey: ["sujets", "mes-validations"], queryFn: async () => (await apiClient.get<MesValidations>("/sujets/espace/mes-validations")).data! });
  return (
    <SujetsGate>
      <div className="space-y-8">
        <h1 className="font-display text-2xl font-bold">Mes validations et mes sujets</h1>
        {q.isError && !q.data ? (
          <LoadError error={q.error} onRetry={() => void q.refetch()} />
        ) : !q.data ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <>
            {q.data.confirmations.some((c) => !c.reponse) && (
              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold">Nouvelles versions à confirmer</h2>
                <ul className="space-y-2">
                  {q.data.confirmations
                    .filter((c) => !c.reponse)
                    .map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warning/5 p-3 text-sm">
                        <span>
                          {c.sujetCode} : version {c.version} (avant le {formatDate(c.echeance)})
                        </span>
                        <Link href={`${base}/confirmations/${c.id}`} className="focus-ring rounded font-semibold text-primary hover:underline">
                          Lire et confirmer
                        </Link>
                      </li>
                    ))}
                </ul>
              </section>
            )}
            <section className="space-y-2">
              <h2 className="font-display text-lg font-semibold">Mes validations</h2>
              {q.data.validations.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune validation envoyée.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full min-w-[40rem] text-sm">
                    <thead className="bg-surface-muted text-left">
                      <tr>
                        <th className="p-3">N°</th>
                        <th className="p-3">Sujet</th>
                        <th className="p-3">Avis</th>
                        <th className="p-3">Version</th>
                        <th className="p-3">Vérification</th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.data.validations.map((v) => (
                        <tr key={v.id} className="border-t border-border">
                          <td className="p-3">
                            <Link href={`${base}/validations/${v.id}`} className="focus-ring rounded font-mono text-primary hover:underline">
                              {v.numero}
                            </Link>
                          </td>
                          <td className="p-3">
                            {v.sujet.code}
                            <span className="block text-xs text-muted-foreground">{v.sujet.titre}</span>
                          </td>
                          <td className="p-3">{v.avisLabel}</td>
                          <td className="p-3">{v.version}</td>
                          <td className="p-3">
                            <VerificationBadge statut={v.statutVerification} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-lg font-semibold">Sujets que j&apos;ai proposés</h2>
              {q.data.propositions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Aucun.{" "}
                  <Link href={`${base}/proposer`} className="focus-ring rounded text-primary hover:underline">
                    Proposer un sujet
                  </Link>
                </p>
              ) : (
                <ul className="space-y-2">
                  {q.data.propositions.map((p) => (
                    <li key={p.codeProvisoire} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3 text-sm">
                      <span className="min-w-0">
                        <span className="font-mono text-xs font-semibold">{p.code}</span> {p.sujet.titre}
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge tone={PROPOSITION_TONES[p.statut]}>{p.statutLabel}</Badge>
                        <Link href={`${base}/propositions/${encodeURIComponent(p.code)}`} className="focus-ring rounded text-primary hover:underline">
                          Ouvrir
                        </Link>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {q.data.verrous.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold">Sujets issus de mes verrous</h2>
                <ul className="space-y-2">
                  {q.data.verrous.map((v) => (
                    <li key={`${v.verrou.id}-${v.sujet.code}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3 text-sm">
                      <span className="min-w-0">
                        « {v.verrou.title} » {v.kind === "RAPPROCHE" ? "rapproché du sujet" : "transformé en sujet"} {v.sujet.code}
                      </span>
                      <span className="flex items-center gap-2">
                        <StatutBadge sujet={v.sujet} />
                        <Link href={`${base}/${encodeURIComponent(v.sujet.code)}`} className="focus-ring rounded text-primary hover:underline">
                          Valider en ligne
                        </Link>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {q.data.lettres.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-display text-lg font-semibold">Lettres d&apos;intérêt signées</h2>
                <ul className="space-y-1 text-sm">
                  {q.data.lettres.map((l) => (
                    <li key={l.numero}>
                      <a href={`/api/v1/sujets/espace/validations/${l.validationId}/lettre/pdf`} className="focus-ring inline-flex items-center gap-1.5 rounded text-primary hover:underline">
                        <Download aria-hidden className="h-4 w-4" />
                        {l.numero} ({l.sujetCode}, {formatDate(l.signeLe)})
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </SujetsGate>
  );
}

// --- Détail d'une validation ----------------------------------------------------------------------------------------

export function MaValidation({ id, base }: { id: string; base: EspaceSujets }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sujets", "validation", id], queryFn: async () => (await apiClient.get<Validation>(`/sujets/espace/validations/${id}`)).data! });
  const [complement, setComplement] = useState({ q2: "", q6: "", q9: "", q10: "" });
  const [canal, setCanal] = useState<"EMAIL" | "SMS">("EMAIL");
  const [codeInfo, setCodeInfo] = useState<{ destination: string; codeDemo?: string } | null>(null);
  const [sign, setSign] = useState({ nom: "", fonction: "", confirmation: false, code: "" });
  const refresh = () => qc.invalidateQueries({ queryKey: ["sujets", "validation", id] });
  const addComplement = useMutation({
    mutationFn: () => apiClient.post(`/sujets/espace/validations/${id}/complement`, Object.fromEntries(Object.entries(complement).filter(([, v]) => v))),
    onSuccess: () => {
      setComplement({ q2: "", q6: "", q9: "", q10: "" });
      refresh();
    },
  });
  const askCode = useMutation({
    mutationFn: async () => (await apiClient.post<{ destination: string; codeDemo?: string }>(`/sujets/espace/validations/${id}/lettre/code`, { canal })).data!,
    onSuccess: setCodeInfo,
  });
  const doSign = useMutation({
    mutationFn: () =>
      apiClient.post(`/sujets/espace/validations/${id}/lettre`, { signataireNom: sign.nom, signataireFonction: sign.fonction, confirmation: sign.confirmation, code: sign.code }),
    onSuccess: refresh,
  });
  if (q.isError && !q.data) return <LoadError error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const v = q.data;
  return (
    <SujetsGate>
      <div className="space-y-6">
        <Link href={`${base}/mes-validations`} className="focus-ring rounded text-sm text-primary hover:underline">
          Mes validations et mes sujets
        </Link>
        <header className="space-y-2">
          <h1 className="font-display text-2xl font-bold">Validation n° {v.numero}</h1>
          <p className="text-sm text-muted-foreground">
            {v.sujet.code} : {v.sujet.titre}. Version {v.version} du cahier (empreinte {v.empreinte.slice(0, 12)}), affichée le {formatDate(v.afficheLe, true)}, envoyée le{" "}
            {formatDate(v.creeLe, true)}.
          </p>
          <div className="flex flex-wrap gap-2">
            <Badge tone="primary">{v.avisLabel}</Badge>
            <VerificationBadge statut={v.statutVerification} />
          </div>
        </header>
        {v.verifications.length > 0 && (
          <ul className="space-y-1 text-sm">
            {v.verifications.map((d, i) => (
              <li key={i}>
                {formatDate(d.creeLe, true)} : {d.decisionLabel}
                {d.motif && ` (${d.motif})`}
              </li>
            ))}
          </ul>
        )}
        <Fieldset legend="Mes réponses">
          <ReponsesLibellees data={v.reponses} />
          {v.confidentiel && Object.keys(v.confidentiel).length > 0 && (
            <>
              <p className="text-xs text-muted-foreground">Réponses confidentielles (blocs C et D)</p>
              <ReponsesLibellees data={v.confidentiel} />
            </>
          )}
        </Fieldset>
        {v.type === "DONNEUR_ORDRE" && (
          <Fieldset legend="Compléter ma validation (facultatif)">
            <p className="text-xs text-muted-foreground">Ces réponses s&apos;ajoutent, datées, à votre validation ; elle-même n&apos;est jamais modifiée.</p>
            {(
              [
                ["q2", "2. Comment y répondez-vous aujourd'hui ?"],
                ["q6", "6. Normes et certifications exigées"],
                ["q9", "9. Prix maximal pour un produit local (confidentiel)"],
                ["q10", "10. Délais (confidentiel)"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <Label htmlFor={`c-${k}`}>{label}</Label>
                <Textarea id={`c-${k}`} rows={2} value={complement[k]} onChange={(e) => setComplement({ ...complement, [k]: e.target.value })} />
              </div>
            ))}
            {addComplement.error && <ErrorNote error={addComplement.error} />}
            <Button variant="outline" onClick={() => addComplement.mutate()} loading={addComplement.isPending} disabled={!Object.values(complement).some(Boolean)}>
              Ajouter ces réponses
            </Button>
          </Fieldset>
        )}
        {v.lettre ? (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <CheckCircle2 aria-hidden className="h-4 w-4 text-success" />
            Lettre d&apos;intérêt n° {v.lettre.numero} signée le {formatDate(v.lettre.signeLe, true)}.
            <a href={`/api/v1/sujets/espace/validations/${v.id}/lettre/pdf`} className="focus-ring rounded font-medium text-primary hover:underline">
              Télécharger (PDF)
            </a>
          </p>
        ) : (
          v.lettrePossible && (
            <Fieldset legend="Lettre d'intérêt (sans engagement d'achat)">
              <a href={`/api/v1/sujets/espace/validations/${v.id}/lettre/pdf`} className="focus-ring inline-flex items-center gap-1.5 rounded text-sm font-medium text-primary hover:underline">
                <Download aria-hidden className="h-4 w-4" />
                Lire le projet de lettre (PDF)
              </a>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="l-nom">Nom</Label>
                  <Input id="l-nom" value={sign.nom} onChange={(e) => setSign({ ...sign, nom: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="l-fonction">Fonction</Label>
                  <Input id="l-fonction" value={sign.fonction} onChange={(e) => setSign({ ...sign, fonction: e.target.value })} />
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <Label htmlFor="l-canal">Recevoir le code par</Label>
                  <Select id="l-canal" value={canal} onChange={(e) => setCanal(e.target.value as "EMAIL" | "SMS")}>
                    <option value="EMAIL">Courriel</option>
                    <option value="SMS">SMS</option>
                  </Select>
                </div>
                <Button variant="outline" onClick={() => askCode.mutate()} loading={askCode.isPending}>
                  Recevoir le code
                </Button>
              </div>
              {askCode.error && <ErrorNote error={askCode.error} />}
              {codeInfo && (
                <p className="text-sm text-muted-foreground">
                  Code envoyé à {codeInfo.destination}.{codeInfo.codeDemo ? ` Démonstration : ${codeInfo.codeDemo}` : ""}
                </p>
              )}
              <div className="max-w-xs">
                <Label htmlFor="l-code">Code reçu (6 chiffres)</Label>
                <Input id="l-code" inputMode="numeric" maxLength={6} value={sign.code} onChange={(e) => setSign({ ...sign, code: e.target.value })} />
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4" checked={sign.confirmation} onChange={(e) => setSign({ ...sign, confirmation: e.target.checked })} />
                Je suis habilité à signer cette lettre au nom de mon organisation et je confirme son contenu.
              </label>
              {doSign.error && <ErrorNote error={doSign.error} />}
              <Button onClick={() => doSign.mutate()} loading={doSign.isPending} disabled={!sign.nom || !sign.fonction || !sign.confirmation || sign.code.length !== 6}>
                <FileSignature aria-hidden className="h-4 w-4" />
                Signer la lettre
              </Button>
            </Fieldset>
          )
        )}
      </div>
    </SujetsGate>
  );
}

// --- Confirmation d'une nouvelle version ----------------------------------------------------------------------------

export function ConfirmationVersion({ id, base }: { id: string; base: EspaceSujets }) {
  const q = useQuery({
    queryKey: ["sujets", "confirmation", id],
    queryFn: async () =>
      (await apiClient.post<{ invitation: Invitation; cahier: Ouverture["cahier"]; precedente: Ouverture["cahier"]; affichage: Ouverture["affichage"] }>(`/sujets/espace/confirmations/${id}/ouverture`)).data!,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const [commentaire, setCommentaire] = useState("");
  const [done, setDone] = useState<Invitation | null>(null);
  const answer = useMutation({
    mutationFn: async (reponse: "ACCEPTEE" | "REFUSEE") =>
      (await apiClient.post<Invitation>(`/sujets/espace/confirmations/${id}`, { reponse, commentaire, affichageId: q.data!.affichage.id })).data!,
    onSuccess: setDone,
  });
  if (q.isError && !q.data) return <LoadError error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const inv = done ?? q.data.invitation;
  return (
    <SujetsGate>
      <div className="space-y-5">
        <Link href={`${base}/mes-validations`} className="focus-ring rounded text-sm text-primary hover:underline">
          Mes validations et mes sujets
        </Link>
        <h1 className="font-display text-2xl font-bold">
          {inv.sujetCode} : version {inv.version} à confirmer
        </h1>
        <p className="text-sm text-muted-foreground">
          Votre validation n° {inv.validationNumero} portait sur la version {inv.versionPrecedente}. Sans réponse avant le {formatDate(inv.echeance)}, la
          nouvelle version sera réputée acceptée.
        </p>
        <CahierView cahier={q.data.cahier} heading={`Nouvelle version ${q.data.cahier.numero}`} />
        <details className="rounded-lg border border-border bg-surface p-4 text-sm">
          <summary className="cursor-pointer font-medium">Version validée ({q.data.precedente.numero})</summary>
          <div className="mt-3">
            <CahierView cahier={q.data.precedente} heading={`Version ${q.data.precedente.numero}`} />
          </div>
        </details>
        {inv.reponse ? (
          <p role="status" className="rounded-lg bg-success/5 p-4 text-sm">
            Réponse enregistrée : {inv.reponse === "ACCEPTEE" ? "nouvelle version acceptée" : inv.reponse === "TACITE" ? "acceptation tacite" : "nouvelle version refusée"}.
          </p>
        ) : (
          <Fieldset legend="Votre réponse">
            <Label htmlFor="conf-commentaire">Commentaire (obligatoire en cas de refus)</Label>
            <Textarea id="conf-commentaire" rows={3} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
            {answer.error && <ErrorNote error={answer.error} />}
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => answer.mutate("ACCEPTEE")} loading={answer.isPending}>
                J&apos;accepte la nouvelle version
              </Button>
              <Button variant="outline" onClick={() => answer.mutate("REFUSEE")} disabled={commentaire.trim().length < 3}>
                Je refuse
              </Button>
            </div>
          </Fieldset>
        )}
      </div>
    </SujetsGate>
  );
}

// --- Suivi d'une proposition ----------------------------------------------------------------------------------------

export function MaProposition({ code, base }: { code: string; base: EspaceSujets }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sujets", "proposition", code], queryFn: async () => (await apiClient.get<Proposition>(`/sujets/espace/propositions/${encodeURIComponent(code)}`)).data! });
  const [commentaire, setCommentaire] = useState("");
  const answer = useMutation({
    mutationFn: (decision: "ACCEPTER" | "REFUSER") => apiClient.post(`/sujets/espace/propositions/${encodeURIComponent(code)}/ajustements`, { decision, commentaire }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sujets", "proposition", code] }),
  });
  if (q.isError && !q.data) return <LoadError error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton className="h-64 w-full" />;
  const p = q.data;
  return (
    <SujetsGate>
      <div className="space-y-5">
        <Link href={`${base}/mes-validations`} className="focus-ring rounded text-sm text-primary hover:underline">
          Mes validations et mes sujets
        </Link>
        <h1 className="font-display text-2xl font-bold">{p.sujet.titre}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-mono">{p.code}</span>
          <Badge tone={PROPOSITION_TONES[p.statut]}>{p.statutLabel}</Badge>
          <StatutBadge sujet={{ statut: p.sujetStatut, statutLabel: p.sujetStatutLabel }} />
        </div>
        <p className="text-sm text-muted-foreground">Revue de recevabilité attendue au plus tard le {formatDate(p.echeanceRevue)}.</p>
        {p.motif && <p className="text-sm">Motif : {p.motif}</p>}
        {p.statut === "AJUSTEMENTS_PROPOSES" && p.ajustements && (
          <Fieldset legend="Ajustements proposés par l'Incubateur">
            <p className="text-sm">{p.ajustementsMessage}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {Object.entries(p.ajustements.cahier ?? {}).map(([k, v]) => (
                <li key={k}>
                  <span className="font-medium">{k}</span> : {String(v)}
                </li>
              ))}
              {p.ajustements.niveau && <li>Niveau d&apos;investissement : {p.ajustements.niveau}</li>}
              {p.ajustements.nature && <li>Nature : {p.ajustements.nature}</li>}
              {p.ajustements.guichetCode && <li>Guichet : {p.ajustements.guichetCode}</li>}
            </ul>
            <Label htmlFor="aj-com">Commentaire</Label>
            <Textarea id="aj-com" rows={2} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
            {answer.error && <ErrorNote error={answer.error} />}
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => answer.mutate("ACCEPTER")} loading={answer.isPending}>
                J&apos;accepte les ajustements
              </Button>
              <Button variant="outline" onClick={() => answer.mutate("REFUSER")}>
                Je refuse
              </Button>
            </div>
          </Fieldset>
        )}
        {p.cahier && <CahierView cahier={p.cahier} />}
      </div>
    </SujetsGate>
  );
}
