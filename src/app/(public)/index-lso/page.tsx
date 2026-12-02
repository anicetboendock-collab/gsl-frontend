import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { BulletList, DataTable, H2, H3, PageHero, Prose, Section } from "@/components/public/ui";
import { IndexAlertForm } from "@/components/arbitrage/index-alert-form";
import { AttestationTable, LsoFooterMention, VerifyForm } from "@/components/arbitrage/lso-public";
import { serverApi } from "@/lib/server-api";
import { LSO_SECTORS, PROVINCES, type PublicIndexPage } from "@/lib/arbitrage";
import { SideIllustration } from "@/components/public/visuels";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

// Titre exact de la specification (section 9), sans le gabarit « · Génération Contenu Local » ni tiret long.
export const metadata: Metadata = {
  title: { absolute: "Index public des Licences Sociales d'Opérer · Génération Contenu Local" },
  description:
    "Décisions LSO du Programme Génération Contenu Local, publiées après contradiction et vérifiables en ligne. Premier index le 30 juin 2028.",
};


type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const FILTER_KEYS = ["q", "province", "secteur", "classe", "statut", "historique", "tri", "page"] as const;

function pick(params: Record<string, string | string[] | undefined>) {
  const out: Record<string, string> = {};
  for (const key of FILTER_KEYS) {
    const v = params[key];
    const value = Array.isArray(v) ? v[0] : v;
    if (value) out[key] = value.slice(0, 120);
  }
  return out;
}

/**
 * Index public des Licences Sociales d'Operer (specification GCL-LSO-2026-01-DEV). Deux etats commandes par l'API :
 * « avant publication » tant que la Coordination Generale n'a pas ouvert l'index (activation manuelle a double
 * validation, jamais automatique, jamais avant le 30 juin 2028) ; « index publié » ensuite. Textes de la section 3.
 */
export default async function IndexLsoPage({ searchParams }: { searchParams: SearchParams }) {
  const params = pick(await searchParams);
  const query = new URLSearchParams(params).toString();
  // `null` : l'API n'a pas répondu ; la page n'affirme alors ni « publié » ni « avant publication ».
  const index = await serverApi<PublicIndexPage>(`/arbitrage/index${query ? `?${query}` : ""}`).catch(() => null);
  const published = Boolean(index?.published);

  return (
    <>
      <PageHero
        title="Index public des Licences Sociales d'Opérer"
        lead="Décisions LSO rendues par le Comité d'évaluation du Programme et publiées après un délai de contradiction de 30 jours. Chaque ligne renvoie à la page de vérification de l'attestation."
      />

      {!index ? (
        <Section tone="white" layout="stack">
          <ServiceUnavailable>L&apos;état de l&apos;index est momentanément indisponible.</ServiceUnavailable>
        </Section>
      ) : published ? (
        <PublishedIndex index={index} params={params} />
      ) : (
        <>
          <Section tone="white" layout="stack">
            <div className="max-w-3xl rounded-lg bg-primary/[0.06] p-6 sm:p-8" data-testid="index-before-publication">
              <H2 className="text-display-sm">Premier index : 30 juin 2028</H2>
              <Prose className="mt-4">
                <p>
                  L&apos;index public sera ouvert le 30 juin 2028, jour du deuxième anniversaire de la loi n° 26/018 relative au contenu
                  local.
                </p>
                <p>
                  D&apos;ici là, les évaluations sont en cours. Aucune décision ne sera publiée avant d&apos;avoir été instruite, vérifiée et
                  soumise à la contradiction.
                </p>
              </Prose>
              <div className="mt-6">
                <IndexAlertForm />
              </div>
            </div>
          </Section>
          <Section title="Pourquoi le 30 juin 2028">
            <Prose>
              <p>
                Une décision publique engage la réputation d&apos;une entreprise, la confiance des communautés et la crédibilité du
                Programme. Elle ne se prend pas à la hâte.
              </p>
              <p>
                Nous prenons le temps nécessaire pour réunir des données vérifiables sur une période suffisante, pour les contrôler sur
                pièces et sur le terrain, et pour entendre chaque entreprise avant toute décision. Le premier index ne publiera que des
                résultats établis selon les règles de l&apos;art. Nous préférons publier plus tard des décisions solides que publier tôt
                des décisions fragiles.
              </p>
            </Prose>
          </Section>
        </>
      )}

      {published && <VerifySection published />}

      <Section title="Ce que mesure la LSO" muted illustration={<SideIllustration name="attestation" />}>
        <Prose>
          <p>
            Une entreprise peut détenir tous ses permis et ne pas être acceptée par les populations qui vivent autour de ses
            installations. La Licence Sociale d&apos;Opérer mesure cette acceptation : elle dit si une entreprise a gagné la confiance de
            son environnement humain, et où elle doit progresser.
          </p>
          <p>
            Elle est évaluée site par site (concession, usine, plantation, chantier), sur 100 points, répartis en cinq piliers de 20
            points :
          </p>
        </Prose>
        <div className="mt-8">
          <DataTable
            caption="Les cinq piliers de la LSO"
            headers={["Pilier", "La question posée"]}
            rows={[
              [
                "1. Retombées locales",
                "La présence de l'entreprise profite-t-elle réellement aux Congolais et à la zone d'implantation : emplois, achats aux MPME locales, formation, réalisations utiles ?",
              ],
              [
                "2. Dialogue et équité",
                "Les communautés sont-elles informées dans leurs langues, consultées avant les décisions qui les touchent et représentées dans une instance de dialogue permanente ? Les femmes, les jeunes et les plus vulnérables y ont-ils leur place ?",
              ],
              [
                "3. Respect des engagements",
                "L'entreprise fait-elle ce qu'elle a promis, dans les délais, avec un suivi auquel les communautés sont associées et des montants publiés ?",
              ],
              [
                "4. Plaintes et impacts",
                "Chacun peut-il se plaindre sans crainte et obtenir réparation ? Les impacts sur l'eau, les terres, l'air et la sécurité sont-ils prévenus et réparés ?",
              ],
              [
                "5. Confiance des parties prenantes",
                "Que pensent, en toute indépendance, les riverains, les travailleurs, les fournisseurs locaux et les autorités locales et coutumières ?",
              ],
            ]}
          />
        </div>
        <Prose className="mt-8">
          <p>
            Les quatre premiers piliers reposent sur des faits vérifiés : documents, données et visites du site. Le cinquième repose sur
            une enquête de perception indépendante, menée dans les langues locales, hors de la présence de l&apos;entreprise, auprès
            d&apos;un échantillon représentatif de la population.
          </p>
          <p>
            <strong>Pas de compensation.</strong> Une très bonne note sur un pilier ne peut pas cacher un échec sur un autre : un pilier
            trop faible empêche d&apos;atteindre les classes A ou B.
          </p>
          <p>
            <strong>Des clauses éliminatoires.</strong> Une atteinte grave aux droits humains non réparée, le travail des enfants, un
            déplacement de populations sans indemnisation, le recours au prête-nom ou l&apos;entrave à l&apos;évaluation excluent toute
            LSO, quelle que soit la note.
          </p>
        </Prose>
        <H3 className="mt-10 text-xl">Quatre degrés de la LSO</H3>
        <div className="mt-5">
          <DataTable
            caption="Les quatre degrés de la LSO"
            headers={["Classe", "Note", "Degré", "Décision"]}
            rows={[
              ["A", "85 et plus", "Confiance et approbation", "LSO attestée"],
              ["B", "60 à 84", "Acceptation", "LSO attestée, avec un plan d'amélioration suivi"],
              ["C", "35 à 59", "Acceptation fragile", "LSO non attestée ; plan d'action et nouvelle évaluation"],
              ["D", "Moins de 35", "Rejet", "LSO non attestée"],
            ]}
          />
        </div>
        <Prose className="mt-8">
          <p>L&apos;attestation LSO est valable deux ans, avec un suivi chaque année. Un événement grave peut entraîner une réévaluation anticipée.</p>
        </Prose>
        {/* Note GCL-LSO-2026-01 : version de travail avec deux « Point à valider » ; pas de mise en ligne avant confirmation. */}
        <p className="mt-6 text-sm text-muted-foreground">La note méthodologique de la LSO (GCL-LSO-2026-01) sera publiée ici après sa validation.</p>
      </Section>

      <Section title="Comment une décision LSO est établie">
        <ol className="max-w-[65ch] list-decimal space-y-3.5 pl-6 text-[1.0625rem] leading-[1.7] text-foreground/90 marker:font-semibold">
          <li>
            <strong>Le dossier.</strong> L&apos;entreprise transmet ses données et ses pièces justificatives par la plateforme.
          </li>
          <li>
            <strong>La vérification.</strong> Chaque donnée est contrôlée sur pièces et, si nécessaire, sur le terrain, auprès de
            l&apos;entreprise et des communautés concernées.
          </li>
          <li>
            <strong>L&apos;évaluation.</strong> Des évaluateurs indépendants, sans lien avec l&apos;entreprise évaluée, appliquent la méthode
            publiée du Programme.
          </li>
          <li>
            <strong>Le projet de décision.</strong> Il est notifié à l&apos;entreprise, avec ses motifs.
          </li>
          <li>
            <strong>La contradiction.</strong> L&apos;entreprise dispose de 30 jours pour présenter ses observations et produire des pièces
            nouvelles.
          </li>
          <li>
            <strong>La décision.</strong> Le Comité d&apos;évaluation rend une décision motivée, qui tient compte des observations reçues.
          </li>
          <li>
            <strong>La publication.</strong> Lorsque la LSO est attestée (classes A et B), la décision est inscrite à l&apos;index, avec un
            lien vers sa page de vérification. Les décisions des classes C et D ne sont pas publiées : elles sont communiquées à
            l&apos;entreprise, avec son plan d&apos;action, dans son tableau de bord.
          </li>
        </ol>
      </Section>

      <Section title="Notre engagement de rigueur" muted>
        <BulletList
          items={[
            <>
              <strong>Une méthode connue de tous.</strong> La méthode d&apos;évaluation est publiée avant la première évaluation. Elle
              s&apos;applique de la même manière à toutes les entreprises, quels que soient leur taille, leur secteur ou leur province.
            </>,
            <>
              <strong>Des preuves traçables.</strong> Chaque résultat repose sur des pièces identifiées et conservées, qui peuvent être
              examinées en cas de contestation.
            </>,
            <>
              <strong>L&apos;indépendance des évaluateurs.</strong> Les évaluateurs déclarent tout conflit d&apos;intérêts et se retirent des
              dossiers où un conflit existe.
            </>,
            <>
              <strong>Le droit de réponse.</strong> Aucune décision n&apos;est publiée sans que l&apos;entreprise ait pu présenter ses
              observations.
            </>,
            <>
              <strong>Des corrections publiques.</strong> Toute erreur constatée après publication est corrigée, datée et signalée à
              l&apos;index.
            </>,
            <>
              <strong>Des décisions vérifiables.</strong> Chaque décision porte un QR code et un numéro qui renvoient à sa page de
              vérification en ligne.
            </>,
          ]}
        />
      </Section>

      {index && !published && <VerifySection published={false} />}

      <Section tone="white" layout="stack" className="py-10 sm:py-12 lg:py-12">
        <LsoFooterMention />
      </Section>
    </>
  );
}

function VerifySection({ published }: { published: boolean }) {
  return (
    <Section id="verifier" title="Vérifier une attestation LSO">
      <Prose>
        <p>Scannez le QR code de l&apos;attestation ou saisissez son numéro pour vérifier son authenticité, sa date et sa validité.</p>
      </Prose>
      <div className="mt-6">
        <VerifyForm disabled={!published} />
      </div>
    </Section>
  );
}

function PublishedIndex({ index, params }: { index: PublicIndexPage; params: Record<string, string> }) {
  const exportQuery = new URLSearchParams(Object.entries(params).filter(([k]) => k !== "page")).toString();
  const pages = Math.max(1, Math.ceil(index.total / index.pageSize));
  const pageHref = (page: number) => `/index-lso?${new URLSearchParams({ ...params, page: String(page) }).toString()}`;
  const select = "focus-ring h-10 w-full rounded-md border border-border bg-surface px-3 text-sm";

  return (
    <Section id="index" title="Index des décisions" layout="stack" tone="white">
      <form method="get" action="/index-lso" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="index-filters">
        <div className="sm:col-span-2">
          <label htmlFor="q" className="block text-sm font-medium text-foreground">
            Rechercher (entreprise, site, numéro d&apos;attestation)
          </label>
          <input id="q" name="q" defaultValue={params.q ?? ""} maxLength={120} className={`${select} mt-1.5`} />
        </div>
        <FilterSelect id="province" label="Province" value={params.province} options={PROVINCES.map((p) => ({ value: p, label: p }))} className={select} />
        <FilterSelect id="secteur" label="Secteur" value={params.secteur} options={LSO_SECTORS} className={select} />
        <FilterSelect
          id="classe"
          label="Classe"
          value={params.classe}
          options={[
            { value: "A", label: "A : Confiance et approbation" },
            { value: "B", label: "B : Acceptation" },
          ]}
          className={select}
        />
        <FilterSelect
          id="statut"
          label="Statut"
          value={params.statut}
          options={[
            { value: "IN_FORCE", label: "En vigueur" },
            { value: "UNDER_REVIEW", label: "En réévaluation" },
            { value: "EXPIRED", label: "Expirée" },
            { value: "WITHDRAWN", label: "Retirée" },
            { value: "REPLACED", label: "Remplacée" },
          ]}
          className={select}
        />
        <FilterSelect
          id="tri"
          label="Trier par"
          value={params.tri}
          all={false}
          options={[
            { value: "date", label: "Date de décision (plus récentes d'abord)" },
            { value: "entreprise", label: "Entreprise" },
            { value: "classe", label: "Classe" },
          ]}
          className={select}
        />
        <label className="flex items-center gap-3 text-sm text-foreground sm:col-span-2 lg:col-span-3">
          <input type="checkbox" name="historique" value="1" defaultChecked={!!params.historique} className="h-5 w-5 accent-primary" />
          Afficher aussi les décisions expirées, retirées et remplacées
        </label>
        <div className="flex flex-wrap items-end gap-3 lg:justify-end">
          <button type="submit" className="focus-ring inline-flex h-10 items-center rounded-md bg-cta px-5 text-sm font-semibold text-cta-foreground hover:bg-cta-hover">
            Filtrer
          </button>
        </div>
      </form>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {index.total} décision{index.total > 1 ? "s" : ""}
        </p>
        <a
          href={`/api/v1/arbitrage/index/export${exportQuery ? `?${exportQuery}` : ""}`}
          className="focus-ring inline-flex items-center gap-2 rounded-md border border-foreground/25 px-4 py-2 text-sm font-semibold text-foreground hover:border-foreground/60"
        >
          <Download className="h-4 w-4" aria-hidden /> Télécharger l&apos;index (CSV)
        </a>
      </div>

      <div className="mt-4">
        {index.items.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-6 text-sm text-foreground" data-testid="index-empty">
            Aucune décision ne correspond à votre recherche.
          </p>
        ) : (
          <AttestationTable items={index.items} />
        )}
      </div>

      {pages > 1 && (
        <nav aria-label="Pagination de l'index" className="mt-6 flex flex-wrap items-center gap-2 text-sm">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={pageHref(p)}
              aria-current={p === index.page ? "page" : undefined}
              className={`focus-ring rounded-md border px-3 py-1.5 ${p === index.page ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"}`}
            >
              {p}
            </Link>
          ))}
        </nav>
      )}
    </Section>
  );
}

function FilterSelect({
  id,
  label,
  value,
  options,
  className,
  all = true,
}: {
  id: string;
  label: string;
  value?: string;
  options: { value: string; label: string }[];
  className: string;
  all?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      <select id={id} name={id} defaultValue={value ?? ""} className={`${className} mt-1.5`}>
        {all && <option value="">Tous</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
