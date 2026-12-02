"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { useSession } from "@/hooks/use-session";
import {
  DCL_BASE,
  DCL_PHONE,
  NATURE_SIGNALEMENT,
  TRADITIONS,
  TRADITION_META,
  TRANCHE_LABELS,
  fmtAmount,
  fmtDate,
  type ProjetResume,
  type Tradition,
  type Transparence,
} from "@/lib/dcl";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { Callout, H3 } from "@/components/public/ui";
import { FormModal } from "@/components/admin/motif-modal";
import { ErrorNote, Field, StatutBadge } from "@/components/dcl/ui";

export function PublicProjects() {
  const [tradition, setTradition] = useState<Tradition | "">("");
  const query = useQuery({
    queryKey: ["dcl", "projets-publics", tradition],
    queryFn: async () => (await apiClient.get<ProjetResume[]>(`/dcl/projets-publics${tradition ? `?tradition=${tradition}` : ""}`)).data ?? [],
  });
  return (
    <div className="space-y-5">
      <div className="max-w-xs">
        <Field label="Sous-entrée" htmlFor="pp-trad">
          <Select id="pp-trad" value={tradition} onChange={(e) => setTradition(e.target.value as Tradition | "")}>
            <option value="">Toutes</option>
            {TRADITIONS.map((t) => (
              <option key={t} value={t}>
                {TRADITION_META[t].sousEntree}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {query.isLoading ? (
        <Skeleton className="h-40" />
      ) : query.isError ? (
        <ErrorNote error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data?.length ? (
        <p className="text-muted-foreground">Aucun projet n&apos;est encore présenté à une levée de fonds.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {query.data.map((p) => (
            <li key={p.id} className="rounded-lg border border-border bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2">
                <StatutBadge statut={p.statut} />
                {p.trimestreCollecte && <span className="text-xs text-muted-foreground">Levée de fonds {p.trimestreCollecte}</span>}
              </div>
              <H3 className="mt-2">
                <Link href={`${DCL_BASE}/projets/${p.id}`} className="hover:underline">
                  {p.titre}
                </Link>
              </H3>
              <p className="mt-1 text-sm text-muted-foreground">
                {p.eglise?.nom} · {p.eglise?.ville} · {p.secteur || "-"}
              </p>
              <p className="mt-3 text-sm">
                Montant réuni publié : <strong>{fmtAmount(p.montantReuniPublie?.equivalentUsd)}</strong> sur {fmtAmount(p.montantCibleUsd)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TransparencyView({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ["dcl", "transparence", id],
    queryFn: async () => (await apiClient.get<Transparence>(`/dcl/projets/${id}/transparence`)).data as Transparence,
    retry: false,
  });
  if (query.isLoading) return <Skeleton className="h-72" />;
  if (query.error && !(query.error instanceof ApiClientError && query.error.status === 404))
    return <ErrorNote error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data?.eglise) return <p className="text-muted-foreground">Projet introuvable.</p>;
  const p = query.data;
  const r = p.montantReuniPublie;
  return (
    <div className="space-y-10">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <StatutBadge statut={p.statut} />
          <span className="text-sm text-muted-foreground">{p.eglise.sousEntree}</span>
        </div>
        <h1 className="mt-3 font-display text-display-md font-bold text-heading">{p.titre}</h1>
        <p className="mt-2 text-muted-foreground">
          {p.eglise.nom} · {p.eglise.ville} · Secteur : {p.secteur || "-"}
        </p>
        {p.description && <p className="mt-4 max-w-[65ch] leading-relaxed">{p.description}</p>}
      </div>

      <section aria-labelledby="t-montant" className="max-w-3xl">
        <H3 id="t-montant">Montant réuni publié</H3>
        <div className="mt-3 h-3 rounded-full bg-surface-muted" aria-hidden>
          <div className="h-3 rounded-full bg-primary" style={{ width: `${p.progressionPourcent}%` }} />
        </div>
        <p className="mt-2 text-sm">
          <strong>{fmtAmount(r.equivalentUsd)}</strong> sur un montant cible de <strong>{fmtAmount(p.montantCibleUsd)}</strong> (
          {p.progressionPourcent} %), dont {fmtAmount(r.usd)} et {fmtAmount(r.cdf, "CDF")}
          {r.publieLe ? `, publié le ${fmtDate(r.publieLe)}` : ""}.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">Le montant réuni est mis à jour une semaine après chaque levée de fonds.</p>
      </section>

      <section aria-labelledby="t-contribuer" className="max-w-3xl">
        <H3 id="t-contribuer">Contribuer</H3>
        <p className="mt-2 text-sm">
          Référence de collecte du projet : <strong className="font-mono">{p.referenceCollecte ?? "-"}</strong>
          {p.fondsMobileRef ? (
            <>
              {" "}
              · Mobile Money du « Fonds des Bâtisseurs » : <strong className="font-mono">{p.fondsMobileRef}</strong>
            </>
          ) : null}
        </p>
        <Callout tone="primary">
          <p>{p.mention}</p>
          <p className="text-sm">{p.regleExcedent}</p>
          <p className="text-sm">
            La plateforme n&apos;effectue aucun paiement : les montants affichés sont des saisies de dons faits hors de la plateforme.
          </p>
        </Callout>
      </section>

      <div className="grid max-w-4xl gap-8 md:grid-cols-2">
        <section aria-labelledby="t-tranches">
          <H3 id="t-tranches">Tranches</H3>
          <ul className="mt-2 space-y-1 text-sm">
            {p.tranches.map((t) => (
              <li key={t.rang}>
                Tranche {t.rang} : {fmtAmount(t.montantUsd)} · {TRANCHE_LABELS[t.statut] ?? t.statut}
                {t.verseeLe ? ` le ${fmtDate(t.verseeLe)}` : ""}
              </li>
            ))}
            {!p.tranches.length && <li className="text-muted-foreground">Aucune tranche.</li>}
          </ul>
        </section>
        <section aria-labelledby="t-jalons">
          <H3 id="t-jalons">Jalons attestés par GCL</H3>
          <ul className="mt-2 space-y-1 text-sm">
            {p.jalons.map((j) => (
              <li key={j.code}>
                {j.code} · {fmtDate(j.attesteLe)}
              </li>
            ))}
            {!p.jalons.length && <li className="text-muted-foreground">Aucun jalon attesté pour le moment.</li>}
          </ul>
        </section>
      </div>

      <section aria-labelledby="t-donateurs" className="max-w-3xl">
        <H3 id="t-donateurs">Donateurs</H3>
        {p.donateursAffiches.length ? (
          <p className="mt-2 text-sm">{p.donateursAffiches.join(", ")}</p>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Seuls les donateurs ayant accepté l&apos;affichage de leur nom apparaissent ici.</p>
        )}
      </section>

      <ReportAbuse projetId={p.id} egliseId={p.eglise.id} />
    </div>
  );
}

function ReportAbuseModal({ projetId, egliseId, onClose, onSent }: { projetId?: string; egliseId?: string; onClose: () => void; onSent: (reference: string) => void }) {
  const { user } = useSession();
  const [nature, setNature] = useState("PRESSION");
  const [description, setDescription] = useState("");
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    try {
      const altcha = user ? undefined : await solveAltcha().catch(() => "");
      const res = await apiClient.post<{ reference: string }>("/dcl/signalements", { projetId, egliseId, nature, description, contact, altcha });
      onSent(res.data?.reference ?? "-");
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      open
      onClose={onClose}
      title="Signalement d'un abus"
      submitLabel="Envoyer le signalement"
      canSubmit={description.trim().length >= 5}
      onSubmit={submit}
    >
      <div className="grid gap-3">
        <Field label="Nature" htmlFor="sig-nature">
          <Select id="sig-nature" value={nature} onChange={(e) => setNature(e.target.value)}>
            {NATURE_SIGNALEMENT.map((n) => (
              <option key={n.value} value={n.value}>
                {n.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Description" htmlFor="sig-desc" hint="5 caractères au moins.">
          <Textarea id="sig-desc" required rows={5} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Contact (facultatif)" htmlFor="sig-contact">
          <Input id="sig-contact" value={contact} onChange={(e) => setContact(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </FormModal>
  );
}

export function ReportAbuse({ projetId, egliseId }: { projetId?: string; egliseId?: string }) {
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState<string | null>(null);

  return (
    <section aria-labelledby="t-signaler" className="max-w-3xl rounded-lg border border-border p-5">
      <H3 id="t-signaler">Signaler un abus</H3>
      <p className="mt-1 text-sm text-muted-foreground">
        Pression sur les fidèles, faux agent GCL, détournement : signalez-le ici ou au {DCL_PHONE}.
      </p>
      {reference ? (
        <p role="status" className="mt-3 text-sm font-medium text-success">
          Signalement enregistré (référence {reference}). L&apos;équipe GCL le traite.
        </p>
      ) : (
        <Button className="mt-3" variant="danger" onClick={() => setOpen(true)}>
          Signaler un abus
        </Button>
      )}
      {open && !reference && (
        <ReportAbuseModal
          projetId={projetId}
          egliseId={egliseId}
          onClose={() => setOpen(false)}
          onSent={(ref) => {
            setReference(ref);
            setOpen(false);
          }}
        />
      )}
    </section>
  );
}
