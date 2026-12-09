"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bell, BellOff, ChevronLeft, ChevronRight, Info, Layers, MapPin, Search, WifiOff } from "lucide-react";
import { errorMessage } from "@/lib/api-client";
import {
  APPUI_LABELS,
  APPUIS_PAR_ESPACE,
  CONTRIBUTION_LABELS,
  MODULE_CLOSED,
  NATURE_LABELS,
  NIVEAU_ETUDES_LABELS,
  NIVEAU_LABELS,
  candidater,
  isModuleClosed,
  proposerAppui,
  retirerAppui,
  suivre,
  useRoutage,
  type Contribution,
  type Espace,
  type NatureAppui,
  type RoutageProfil,
  type SujetCard,
} from "@/lib/sujets-routage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { LoadError } from "@/components/admin-programme/kit";

const PAGE_SIZE = 24;

function phaseTone(phase: string) {
  if (phase === "FINANCE_OUVERT") return "success" as const;
  if (phase === "VALIDE" || phase === "PORTE" || phase === "EN_COURS") return "primary" as const;
  if (phase === "NON_CONFIRME" || phase === "CLOTURE") return "muted" as const;
  return "warning" as const;
}

function ProfileLine({ profil }: { profil: RoutageProfil }) {
  return (
    <div className="space-y-2 text-sm">
      {profil.domaines.length > 0 && (
        <p className="text-muted-foreground">
          Vos domaines : <strong className="text-foreground">{profil.domaines.map((d) => d.label).join(", ")}</strong>
          {profil.source === "profil" && " (déduits de votre profil)"}
        </p>
      )}
      {profil.niveaux.length > 0 && (
        <p className="text-muted-foreground">
          Votre niveau : <strong className="text-foreground">{profil.niveaux.map((n) => n.label).join(", ")}</strong>
        </p>
      )}
      {profil.manquants.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg bg-accent-100/60 px-3 py-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-foreground" aria-hidden />
          <div>
            {profil.manquants.map((m) => (
              <p key={m}>{m}</p>
            ))}
            <Link href={profil.ficheHref} className="focus-ring mt-1 inline-flex items-center gap-1 rounded font-medium text-primary hover:underline">
              Compléter ma fiche d&apos;enregistrement <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function ContributionPicker({ onSubmit, busy }: { onSubmit: (values: Contribution[]) => void; busy: boolean }) {
  const [values, setValues] = useState<Contribution[]>([]);
  const toggle = (v: Contribution) => setValues((cur) => (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]));
  return (
    <fieldset className="mt-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-xs font-medium text-muted-foreground">Votre contribution</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {(Object.keys(CONTRIBUTION_LABELS) as Contribution[]).map((v) => (
          <label key={v} className="inline-flex min-h-8 items-center gap-2 text-sm">
            <input type="checkbox" checked={values.includes(v)} onChange={() => toggle(v)} className="h-4 w-4 accent-primary" />
            {CONTRIBUTION_LABELS[v]}
          </label>
        ))}
      </div>
      <Button size="sm" className="mt-3" disabled={values.length === 0} loading={busy} onClick={() => onSubmit(values)}>
        Envoyer ma proposition
      </Button>
    </fieldset>
  );
}

function SujetCardView({ sujet, espace, onChanged }: { sujet: SujetCard; espace: Espace; onChanged: () => void }) {
  const { push } = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const run = async (key: string, fn: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try {
      await fn();
      push({ title: success, variant: "success" });
      onChanged();
    } catch (e) {
      push({ title: "Action impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(null);
    }
  };
  const apply = async () => {
    setBusy("candidater");
    try {
      const res = await candidater(sujet.code);
      push({ title: "Candidature créée", description: "Complétez-la puis soumettez-la dans « Mes candidatures ».", variant: "success" });
      if (res?.href) router.push(res.href);
    } catch (e) {
      push({ title: "Candidature impossible", description: errorMessage(e), variant: "error" });
      setBusy(null);
    }
  };
  const appuis = APPUIS_PAR_ESPACE[espace];
  const candidature = sujet.etat.candidature;
  const base = espace === "chercheur" ? "/chercheur" : "/etudiant";
  return (
    <li>
      <Card
        className={cn(
          "flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
          !sujet.eligible && "border-dashed bg-surface-muted/50",
        )}
        aria-disabled={!sujet.eligible || undefined}
      >
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs",
            sujet.eligible ? "dash-table-head" : "bg-surface-muted text-muted-foreground",
          )}
        >
          <span className="font-mono font-bold tracking-wide">{sujet.code}</span>
          <div className="flex items-center gap-2">
            {sujet.score !== null && sujet.eligible && (
              <span
                className="rounded-full bg-white/15 px-2 py-0.5 font-semibold tabular-nums text-white"
                title="Score de correspondance sur 100"
              >
                {sujet.score}
                <span aria-hidden>/100</span>
                <span className="sr-only"> sur 100</span>
              </span>
            )}
            <span className={cn("font-medium", sujet.eligible ? "text-white/90" : "text-muted-foreground")}>
              {sujet.phaseLabel}
            </span>
          </div>
        </div>
        <CardContent className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={phaseTone(sujet.phase)}>{sujet.phaseLabel}</Badge>
            {sujet.institutionRequise && <Badge tone="accent">Validation institutionnelle requise</Badge>}
          </div>
          <h3 className={cn("font-display text-base font-semibold leading-snug", !sujet.eligible ? "text-muted-foreground" : "text-foreground")}>
            <Link href={`/sujets/${encodeURIComponent(sujet.code)}`} className="focus-ring rounded hover:underline">
              {sujet.titre}
            </Link>
          </h3>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
            <div>
              <dt className="sr-only">Guichet</dt>
              <dd className="flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {sujet.guichet ? sujet.guichet.name : sujet.guichetCode}
              </dd>
            </div>
            <div>
              <dt className="sr-only">Province</dt>
              <dd className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {sujet.province ?? "Toutes provinces"}
              </dd>
            </div>
            <div>
              <dt className="inline">Niveau : </dt>
              <dd className="inline">
                {NIVEAU_LABELS[sujet.niveau]} ({sujet.apportUsd.toLocaleString("fr-FR")} USD)
              </dd>
            </div>
            <div>
              <dt className="inline">Nature : </dt>
              <dd className="inline">{NATURE_LABELS[sujet.nature]}</dd>
            </div>
            {sujet.niveauxAdmis.length > 0 && (
              <div className="sm:col-span-2">
                <dt className="inline">Niveaux admis : </dt>
                <dd className="inline">{sujet.niveauxAdmis.map((n) => NIVEAU_ETUDES_LABELS[n] ?? n).join(", ")}</dd>
              </div>
            )}
          </dl>
          {sujet.trl && (
            <p className="rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Critères TRL : </span>
              {sujet.trl}
            </p>
          )}
          {!sujet.eligible && sujet.motif && (
            <p className="flex items-start gap-2 rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {sujet.motif}
            </p>
          )}
          {sujet.horsLigneMessage && (
            <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
              <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {sujet.horsLigneMessage}
            </p>
          )}
          {sujet.eligible && sujet.raisons.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Pourquoi ce sujet vous est proposé">
              {sujet.raisons
                .filter((r) => r.points > 0)
                .map((r) => (
                  <li key={r.code + r.label}>
                    <Badge tone="primary" className="font-normal">
                      {r.label}
                    </Badge>
                  </li>
                ))}
            </ul>
          )}
          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            {candidature ? (
              <Link
                href={`${base}/candidatures/${candidature.id}`}
                className="focus-ring inline-flex h-8 items-center gap-1 rounded-lg px-3 text-sm font-medium text-primary hover:underline"
              >
                Voir ma candidature <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            ) : (
              sujet.actions.candidater && (
                <Button size="sm" loading={busy === "candidater"} onClick={apply}>
                  Candidater
                </Button>
              )
            )}
            {sujet.actions.suivre && (
              <Button
                size="sm"
                variant="outline"
                loading={busy === "suivre"}
                onClick={() =>
                  run("suivre", () => suivre(sujet.code, !sujet.etat.suivi), sujet.etat.suivi ? "Vous ne suivez plus ce sujet" : "Sujet suivi : vous serez prévenu de son ouverture")
                }
              >
                {sujet.etat.suivi ? <BellOff className="h-4 w-4" aria-hidden /> : <Bell className="h-4 w-4" aria-hidden />}
                {sujet.etat.suivi ? "Ne plus suivre" : "Suivre"}
              </Button>
            )}
            {appuis.map((nature: NatureAppui) => {
              const done = sujet.etat.appuis.includes(nature);
              if (done)
                return (
                  <Button
                    key={nature}
                    size="sm"
                    variant="secondary"
                    loading={busy === nature}
                    onClick={() => run(nature, () => retirerAppui(sujet.code, nature), "Proposition retirée")}
                    title="Retirer ma proposition"
                  >
                    {APPUI_LABELS[nature].done} (retirer)
                  </Button>
                );
              if (!sujet.actions[nature]) return null;
              if (nature === "CONTRIBUER")
                return (
                  <Button key={nature} size="sm" variant="outline" onClick={() => setPicker((v) => !v)} aria-expanded={picker}>
                    {APPUI_LABELS[nature].action}
                  </Button>
                );
              return (
                <Button
                  key={nature}
                  size="sm"
                  variant={nature === "PORTER" || nature === "ENCADRER" ? "primary" : "outline"}
                  loading={busy === nature}
                  onClick={() => run(nature, () => proposerAppui(sujet.code, nature), "Proposition envoyée au responsable de suivi")}
                >
                  {APPUI_LABELS[nature].action}
                </Button>
              );
            })}
          </div>
          {picker && sujet.actions.CONTRIBUER && !sujet.etat.appuis.includes("CONTRIBUER") && (
            <ContributionPicker
              busy={busy === "CONTRIBUER"}
              onSubmit={(values) => run("CONTRIBUER", () => proposerAppui(sujet.code, "CONTRIBUER", { contributions: values }), "Contribution proposée")}
            />
          )}
        </CardContent>
      </Card>
    </li>
  );
}

/** Liste des sujets routés vers un tableau de bord : même composant pour chaque espace, règle propre à l'espace. */
export function SujetsDashboard({ espace, title, intro }: { espace: Espace; title: string; intro: string }) {
  const queryClient = useQueryClient();
  const [elargir, setElargir] = useState(false);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [guichet, setGuichet] = useState("");
  const { data, isLoading, error, refetch } = useRoutage(espace, { elargir, q: term, guichet, page, pageSize: PAGE_SIZE });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["sujets-routage", espace] });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTerm(q.trim());
    setPage(1);
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="min-w-0 space-y-6">
      <header className="space-y-3">
        <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{intro}</p>
        {data && (
          <div className="dash-filter-pill inline-flex max-w-full flex-wrap items-center gap-2 rounded-lg px-3.5 py-2 text-xs">
            <span className="font-semibold uppercase tracking-wide opacity-80">Filtré automatiquement par :</span>
            <span className="font-semibold">{elargir ? "Tout le catalogue publié est affiché." : data.regle}</span>
          </div>
        )}
      </header>

      {isModuleClosed(error) ? (
        <EmptyState title={MODULE_CLOSED} description="Les sujets de recherche du Programme seront proposés ici dès l'ouverture du module." />
      ) : (
        <>
          {data?.profil && <ProfileLine profil={data.profil} />}
          <div className="flex flex-col gap-3 md:flex-row md:items-end">
            <form onSubmit={submit} className="flex min-w-0 flex-1 gap-2" role="search">
              <label htmlFor={`sujets-q-${espace}`} className="sr-only">
                Rechercher un sujet
              </label>
              <Input id={`sujets-q-${espace}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code ou mot du titre" className="min-w-0" />
              <Button type="submit" variant="outline" size="icon" aria-label="Rechercher">
                <Search className="h-4 w-4" aria-hidden />
              </Button>
            </form>
            {espace === "guichet" && data && data.guichets.length > 1 && (
              <div className="md:w-64">
                <label htmlFor="sujets-guichet" className="sr-only">
                  Guichet
                </label>
                <Select
                  id="sujets-guichet"
                  value={guichet}
                  onChange={(e) => {
                    setGuichet(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Tous mes guichets</option>
                  {data.guichets.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {espace !== "guichet" && (
              <Button
                variant={elargir ? "secondary" : "outline"}
                onClick={() => {
                  setElargir((v) => !v);
                  setPage(1);
                }}
                aria-pressed={elargir}
              >
                {elargir ? "Revenir aux sujets proposés" : "Élargir à tout le catalogue"}
              </Button>
            )}
          </div>

          {isLoading ? (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <li key={i}>
                  <Skeleton className="h-56" />
                </li>
              ))}
            </ul>
          ) : error && !data ? (
            <LoadError error={error} onRetry={() => void refetch()} />
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              title="Aucun sujet proposé pour le moment"
              description={
                term ? "Aucun sujet ne correspond à cette recherche." : "Complétez votre profil ou élargissez la recherche à tout le catalogue."
              }
            />
          ) : (
            <>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {data.total} sujet{data.total > 1 ? "s" : ""}
              </p>
              <ul className="grid auto-rows-fr gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.items.map((s) => (
                  <SujetCardView key={s.sujetId} sujet={s} espace={espace} onChanged={refresh} />
                ))}
              </ul>
              {pages > 1 && (
                <nav className="flex items-center justify-center gap-3" aria-label="Pagination des sujets">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    <ChevronLeft className="h-4 w-4" aria-hidden /> Précédents
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {page} sur {pages}
                  </span>
                  <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                    Suivants <ChevronRight className="h-4 w-4" aria-hidden />
                  </Button>
                </nav>
              )}
            </>
          )}

          {data && data.autresNiveaux.length > 0 && (
            <section aria-labelledby={`autres-niveaux-${espace}`} className="space-y-3">
              <h2 id={`autres-niveaux-${espace}`} className="font-display text-lg font-semibold text-foreground">
                Sujets de votre formation ouverts à un autre niveau
              </h2>
              <p className="text-sm text-muted-foreground">Ces sujets correspondent à votre formation, mais pas à votre niveau d&apos;études actuel.</p>
              <ul className="grid auto-rows-fr gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.autresNiveaux.map((s) => (
                  <SujetCardView key={s.sujetId} sujet={s} espace={espace} onChanged={refresh} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
