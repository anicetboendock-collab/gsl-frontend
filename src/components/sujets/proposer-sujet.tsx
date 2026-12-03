"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, FileQuestion, PenLine } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ENGAGEMENTS_PROPOSES, PROBLEM_PATHS, sujetQuery, type EspaceSujets, type Proposition, type SujetSummary } from "@/lib/sujets";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { SujetCard } from "@/components/sujets/display";
import { Checks, ErrorNote, Fieldset, SujetsGate } from "@/components/sujets/common";
import { useSujetsReferentiels } from "@/components/sujets/use-sujets";
import { AnnexError } from "@/components/admin-programme/kit";
import { scrollToTop } from "@/lib/scroll";

/**
 * « Proposer un sujet ou déposer une problématique » (GCL-SPEC-VAL-2026-01 §4.3). Deux voies : 1, « Je rédige mon
 * sujet » (formulaire guidé ; seuls l'intitulé, la problématique et le livrable sont obligatoires) ; 2, « Je décris mon
 * problème » : le dépôt de verrou existant, inchangé (aucun second circuit de dépôt). Dès la saisie, sujets proches ;
 * après l'envoi, invitation à valider les sujets du secteur.
 */

type Created = { proposition: Proposition; sujetsProches: SujetSummary[]; sujetsSecteur: SujetSummary[] };

const EXEMPLES = {
  titre: "Exemple : Boulets de broyage en acier au chrome coulés localement",
  problematique: "Exemple : nos broyeurs consomment des boulets importés ; les délais dépassent quatre mois et les ruptures arrêtent l'usine.",
  livrable: "Exemple : prototype conforme, rapport d'essais sur site et dossier d'industrialisation.",
};

export function ProposerSujet({ base }: { base: EspaceSujets }) {
  const refs = useSujetsReferentiels();
  const [v, setV] = useState<Record<string, string>>({});
  const [engagements, setEngagements] = useState<string[]>([]);
  const [anonyme, setAnonyme] = useState(false);
  const [conflit, setConflit] = useState(false);
  const [proches, setProches] = useState<SujetSummary[]>([]);
  const [prochesEchec, setProchesEchec] = useState(false);
  const [prochesEssai, setProchesEssai] = useState(0);
  const [created, setCreated] = useState<Created | null>(null);
  const set = (k: string, value: string) => setV((p) => ({ ...p, [k]: value }));

  // Sujets proches dès la saisie (mots-clés, guichet, province), pour éviter les doublons.
  const texte = `${v.titre ?? ""} ${v.problematique ?? ""} ${v.produitActuel ?? ""}`.trim();
  useEffect(() => {
    if (texte.length < 8) return;
    const t = setTimeout(() => {
      apiClient
        .get<SujetSummary[]>(`/sujets/espace/proches${sujetQuery({ q: texte.slice(0, 500), guichet: v.guichetCode, province: v.province })}`)
        .then((r) => {
          setProches(r.data ?? []);
          setProchesEchec(false);
        })
        .catch(() => {
          setProches([]);
          setProchesEchec(true);
        });
    }, 700);
    return () => clearTimeout(t);
  }, [texte, v.guichetCode, v.province, prochesEssai]);

  const send = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<Created>("/sujets/espace/propositions", {
          ...Object.fromEntries(Object.entries(v).filter(([, x]) => x)),
          engagements,
          anonyme,
          absenceConflit: conflit,
        })
      ).data!,
    onSuccess: (d) => {
      setCreated(d);
      scrollToTop();
    },
  });

  if (created) {
    return (
      <SujetsGate>
        <div className="space-y-6">
          <div role="status" className="flex items-start gap-3 rounded-lg bg-success/5 p-5">
            <CheckCircle2 aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-success" />
            <div className="space-y-1 text-sm">
              <p className="font-display text-lg font-semibold">Votre sujet a bien été reçu</p>
              <p>
                Référence provisoire {created.proposition.code}. L&apos;Incubateur en fait la revue de recevabilité sous dix jours ouvrés ; il ne modifie
                pas le fond de votre besoin et vous soumettra ses éventuels ajustements.
              </p>
              <Link href={`${base}/propositions/${encodeURIComponent(created.proposition.code)}`} className="focus-ring rounded font-medium text-primary hover:underline">
                Suivre ma proposition
              </Link>
            </div>
          </div>
          {created.sujetsSecteur.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-lg font-semibold">Ces sujets ont été identifiés pour votre secteur ; correspondent-ils aussi à vos besoins ?</h2>
              <ul className="grid gap-4 lg:grid-cols-2">
                {created.sujetsSecteur.map((s) => (
                  <SujetCard key={s.code} sujet={s} href={`${base}/${encodeURIComponent(s.code)}`} />
                ))}
              </ul>
            </section>
          )}
        </div>
      </SujetsGate>
    );
  }

  return (
    <SujetsGate>
      <div className="space-y-6">
        <header className="space-y-2">
          <h1 className="font-display text-2xl font-bold">Proposer un sujet ou déposer une problématique</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            C&apos;est vous qui connaissez le mieux votre besoin. Deux voies, au choix : rédiger vous-même votre sujet, ou décrire simplement votre
            problème ; l&apos;Incubateur rédige alors le cahier des charges, que vous validez en ligne.
          </p>
        </header>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-primary-50 p-4">
            <p className="flex items-center gap-2 font-display font-semibold text-primary-700">
              <PenLine aria-hidden className="h-5 w-5" />
              Voie 1 : je rédige mon sujet
            </p>
            <p className="mt-1 text-sm">Formulaire guidé ci-dessous ; revue de recevabilité sous dix jours ouvrés.</p>
          </div>
          <Link href={PROBLEM_PATHS[base]} className="focus-ring block rounded-lg border border-border bg-surface p-4 hover:bg-surface-muted">
            <p className="flex items-center gap-2 font-display font-semibold">
              <FileQuestion aria-hidden className="h-5 w-5 text-primary" />
              Voie 2 : je décris mon problème
            </p>
            <p className="mt-1 text-sm text-muted-foreground">Dépôt d&apos;un verrou ; l&apos;Incubateur rédige le cahier sous quinze jours ouvrés environ.</p>
          </Link>
        </div>

        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate();
          }}
        >
          <Fieldset legend="Le besoin">
            <div>
              <Label htmlFor="p-titre">Intitulé *</Label>
              <Input id="p-titre" required minLength={5} maxLength={400} placeholder={EXEMPLES.titre} value={v.titre ?? ""} onChange={(e) => set("titre", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="p-pb">Problématique ou verrou *</Label>
              <Textarea id="p-pb" required minLength={20} rows={4} placeholder={EXEMPLES.problematique} value={v.problematique ?? ""} onChange={(e) => set("problematique", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="p-produit">Produit ou service acheté aujourd&apos;hui et son origine</Label>
              <Textarea id="p-produit" rows={2} value={v.produitActuel ?? ""} onChange={(e) => set("produitActuel", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="p-spec">Spécifications et normes exigées</Label>
              <Textarea id="p-spec" rows={3} value={v.specifications ?? ""} onChange={(e) => set("specifications", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="p-livrable">Livrable attendu *</Label>
              <Textarea id="p-livrable" required minLength={10} rows={2} placeholder={EXEMPLES.livrable} value={v.livrable ?? ""} onChange={(e) => set("livrable", e.target.value)} />
            </div>
          </Fieldset>

          {texte.length >= 8 && (
            <AnnexError
              query={{ isError: prochesEchec, error: null, data: undefined, refetch: () => setProchesEssai((n) => n + 1) }}
              message="La recherche des sujets proches n'a pas abouti."
            />
          )}

          {proches.length > 0 && (
            <section aria-live="polite" className="space-y-3 rounded-lg bg-accent-100/40 p-4">
              <h2 className="font-display text-base font-semibold">Sujets proches déjà au catalogue</h2>
              <p className="text-sm text-muted-foreground">Si l&apos;un d&apos;eux correspond à votre besoin, validez-le ou complétez-le plutôt que de créer un doublon.</p>
              <ul className="grid gap-3 lg:grid-cols-2">
                {proches.map((s) => (
                  <SujetCard key={s.code} sujet={s} href={`${base}/${encodeURIComponent(s.code)}`} />
                ))}
              </ul>
            </section>
          )}

          <Fieldset legend="Cadre">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="p-guichet">Guichet</Label>
                <Select id="p-guichet" value={v.guichetCode ?? ""} onChange={(e) => set("guichetCode", e.target.value)}>
                  <option value="">À déterminer par l&apos;Incubateur</option>
                  {refs.data?.guichets
                    .filter((g) => !g.isSensitive)
                    .map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.value} · {g.label}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="p-province">Province</Label>
                <Select id="p-province" value={v.province ?? ""} onChange={(e) => set("province", e.target.value)}>
                  <option value="">Toutes provinces</option>
                  {refs.data?.provinces.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="p-nature">Nature</Label>
                <Select id="p-nature" value={v.nature ?? ""} onChange={(e) => set("nature", e.target.value)}>
                  <option value="">Prototype ou pilote</option>
                  <option value="ETUDE">Étude</option>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="p-disc">Disciplines souhaitées (séparées par des virgules)</Label>
              <Input id="p-disc" value={v.disciplines ?? ""} onChange={(e) => set("disciplines", e.target.value)} />
            </div>
          </Fieldset>

          <Fieldset legend="Volume et prix (confidentiels)" note={<p className="text-xs text-muted-foreground">Visibles par l&apos;Incubateur seulement.</p>}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="p-vol">Volume annuel</Label>
                <Input id="p-vol" value={v.volume ?? ""} onChange={(e) => set("volume", e.target.value)} />
              </div>
              <div>
                <Label htmlFor="p-prix">Prix d&apos;achat actuel</Label>
                <Input id="p-prix" value={v.prix ?? ""} onChange={(e) => set("prix", e.target.value)} />
              </div>
            </div>
          </Fieldset>

          <Fieldset legend="Engagements proposés">
            <Checks options={ENGAGEMENTS_PROPOSES} value={engagements} onChange={setEngagements} />
          </Fieldset>

          <Fieldset legend="Déclarations">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={anonyme} onChange={(e) => setAnonyme(e.target.checked)} />
              Dépôt anonyme : notre identité n&apos;est déclarée qu&apos;au Programme, selon la charte de confidentialité des verrous.
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={conflit} onChange={(e) => setConflit(e.target.checked)} />
              Je déclare que ni mon organisation, ni une société de son groupe, ni l&apos;un de ses dirigeants ne sera candidat comme porteur de ce sujet. *
            </label>
          </Fieldset>
          {send.error && <ErrorNote error={send.error} />}
          <Button type="submit" loading={send.isPending} disabled={!conflit} className="w-full sm:w-auto">
            Envoyer mon sujet
          </Button>
        </form>
      </div>
    </SujetsGate>
  );
}
