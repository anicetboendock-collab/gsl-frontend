import type { Metadata } from "next";
import { CourrielNote } from "@/components/public/service-notices";
import { BadgeCheck, Users } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { serverApi } from "@/lib/server-api";
import { MANIFESTE, verificationHref } from "@/lib/reference-documents";
import { BulletList, H3, PageHero, Prose, PullQuote, Section, STEP_ITEM, STEP_LIST, StepNumber } from "@/components/public/ui";
import { ReferenceDownload } from "@/components/public/reference-downloads";
import { ManifestoSignForm } from "@/components/manifeste/sign-form";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Manifeste des Transformateurs et Pionniers Industriels du Congo (GCL-MAN-2026-01, novembre 2026) : texte intégral
 * repris mot pour mot du PDF, téléchargement, signature en ligne (confirmation par courriel puis validation par
 * l'Incubateur) et liste publique des signataires par catégorie. La première signature (Henrys ZAWADI ZAGABE) est
 * permanente et comptée.
 */
export const metadata: Metadata = pageMetadata({
  title: "Le Manifeste des Transformateurs et Pionniers Industriels du Congo",
  description:
    "Lire et signer le Manifeste des Transformateurs et Pionniers Industriels du Congo : les quatre serments, l'appel aux bâtisseurs et la liste des signataires.",
  path: "/manifeste",
});

export const dynamic = "force-dynamic";

interface Signatory {
  fullName: string;
  quality: string;
  organisation: string | null;
  category: string;
  categoryLabel: string;
  province: string;
  validatedAt: string | null;
}

interface Signatories {
  manifesteRef: string;
  count: number;
  founder: { fullName: string; quality: string; organisation: string; group: string };
  groups: { category: string; title: string; signatories: Signatory[] }[];
}

const FOUNDER = {
  fullName: "Henrys ZAWADI ZAGABE",
  quality: "Président du Conseil d'Administration",
  organisation: "Incubateur Génération Contenu Local",
  group: "Les Pionniers Fondateurs (initiateurs du Programme GCL)",
};

async function loadSignatories(): Promise<Signatories | null> {
  try {
    return await serverApi<Signatories>("/manifeste/signataires");
  } catch {
    return null;
  }
}

const OATHS = [
  {
    name: "Le Serment de Propriété",
    text: "nous jurons de ne jamais nous contenter d'un actionnariat de façade. Le capital que la loi nous reconnaît, nous le tiendrons réellement dans la décision, dans la gestion, dans le risque assumé.",
  },
  {
    name: "Le Serment Anti-Prête-Nom",
    text: "nous jurons de démasquer et de rejeter toute sous-traitance de complaisance. Nous ne prêterons jamais notre nom à une richesse que nous ne produisons pas nous-mêmes.",
  },
  {
    name: "Le Serment de Compétence",
    text: "nous jurons d'opposer à la défiance qui nous entoure une rigueur technique irréprochable. Nos standards seront ceux du monde, appliqués depuis le Congo.",
  },
  {
    name: "Le Serment de Solidarité",
    text: "nous jurons que la valeur que nous créerons ne restera pas entre quelques mains. Elle irriguera nos familles, nos provinces, nos universités et les générations qui nous suivront.",
  },
];

const BUILDERS = [
  ["À la jeunesse", "cessez de solliciter un emploi, apprenez à en créer. Le prochain verrou technique d'une entreprise minière peut devenir votre mémoire-projet d'entreprise, puis votre entreprise."],
  ["Aux ingénieurs et chercheurs", "votre laboratoire n'est plus un lieu isolé de l'économie réelle. Il en est désormais le point de départ."],
  ["Aux entrepreneurs", "la commande ferme existe pour vous protéger du risque que vous ne pouviez porter seuls. Prenez-la."],
  [
    "Aux entreprises publiques et privées",
    "chaque verrou technique déposé est un pas de plus vers une chaîne d'approvisionnement qui vous appartient, à vous et à ce pays.",
  ],
  ["À l'État", "votre exemplarité est la condition de notre crédibilité collective. Ce que vous exigez du secteur privé, appliquez-le d'abord à vous-même."],
  ["Aux confessions religieuses", "votre autorité morale peut transformer l'épargne des fidèles en outils de production."],
  ["À la diaspora congolaise", "votre savoir-faire acquis ailleurs trouve désormais, chez nous, un guichet et une commande pour s'exercer."],
  ["Aux femmes entrepreneures", "les portes que l'on vous a trop souvent fermées s'ouvrent aujourd'hui sur la compétence, non sur le privilège."],
] as const;

function SignatoryLine({ s }: { s: { fullName: string; quality: string; organisation?: string | null; province?: string } }) {
  return (
    <li className="min-w-0 rounded-md border border-border bg-surface px-4 py-3">
      <p className="font-semibold text-foreground [overflow-wrap:anywhere]">{s.fullName}</p>
      <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
        {[s.quality, s.organisation, s.province].filter(Boolean).join(" · ")}
      </p>
    </li>
  );
}

export default async function ManifestePage() {
  const data = await loadSignatories();
  const founder = data?.founder ?? FOUNDER;
  // API injoignable : aucun compteur de remplacement.
  const compteur = data ? `${data.count} ${data.count > 1 ? "signatures validées" : "signature validée"}` : "Nombre de signatures momentanément indisponible";

  return (
    <>
      <PageHero
        eyebrow={`Document n° ${MANIFESTE.reference}`}
        title="Le Manifeste des Transformateurs et Pionniers Industriels du Congo"
        lead="Programme « Génération Contenu Local » (GCL), initiative portée par l'Incubateur Génération Contenu Local, République Démocratique du Congo"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start">
          <ReferenceDownload doc={{ ...MANIFESTE, label: "Télécharger le Manifeste (PDF)" }} />
          <a
            href="#signer"
            className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-foreground/25 px-5 py-2.5 text-[0.9375rem] font-semibold text-foreground hover:border-foreground/60 sm:w-auto"
          >
            Signer le Manifeste
          </a>
        </div>
        <p className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-foreground" data-testid="manifeste-compteur">
          <Users aria-hidden className="h-4 w-4 text-primary" />
          {compteur}
        </p>
      </PageHero>

      <Section title="I. Invocation">
        <Prose>
          <p>
            À la jeunesse qui hérite d&apos;un sol immense et d&apos;un avenir incertain. Aux ingénieurs formés chez nous et exilés ailleurs. Aux
            MPME qui signent des marchés sans jamais en tenir la maîtrise. Aux entreprises de l&apos;État qui achètent au loin ce qu&apos;elles
            pourraient produire ici. Aux femmes et aux hommes de foi qui portent, semaine après semaine, l&apos;espérance d&apos;un pays qui se
            relève. À chacun d&apos;entre vous, ce Manifeste s&apos;adresse.
          </p>
          <p>
            Il ne prétend pas raconter une histoire nouvelle. Il prétend y mettre fin, celle d&apos;un pays qui regarde passer sa propre richesse,
            et qui apprend à ses enfants la patience plutôt que la propriété.
          </p>
        </Prose>
      </Section>

      <Section title="II. Le Constat" muted illustration={<SideIllustration name="carte-rdc" />}>
        <Prose>
          <p>
            Depuis des décennies, la même scène se répète, sous des habillages différents. Un contrat se signe ; la valeur qu&apos;il génère part
            par le port, par l&apos;aéroport, par le virement bancaire vers un compte que nous ne verrons jamais.
          </p>
          <p>
            Un Congolais y figure parfois comme actionnaire, mais de nom seulement, sans voix dans la décision, sans part réelle dans le profit.
            Trop souvent, une loi se vote, avec la solennité que méritent nos espoirs ; puis elle s&apos;endort, faute d&apos;un dispositif pour la
            faire vivre, et personne n&apos;est jamais tout à fait responsable de son oubli.
          </p>
          <p>
            Nous avons appelé cela, tour à tour, le sous-développement, le manque de volonté politique, la malédiction des ressources. Ce sont
            des mots qui excusent. Le Manifeste que nous portons refuse ces mots. Ce qui nous a manqué n&apos;est ni la richesse, ni
            l&apos;intelligence, ni même la loi. Ce qui nous a manqué, c&apos;est l&apos;ingénierie de l&apos;exécution : la volonté de construire,
            brique après brique, ce qu&apos;une signature ne suffit jamais à créer. Les lois n° 26/017 sur la sous-traitance, n° 26/018 sur le
            contenu local et n° 26/031 sur la recherche scientifique, technologique et l&apos;innovation, promulguées en 2026, nous en donnent
            enfin le cadre : nous refusons qu&apos;elles rejoignent les tiroirs.
          </p>
        </Prose>
        <PullQuote className="mt-10">
          Nous ne sommes plus les spectateurs passifs de nos richesses géologiques, ni les signataires de courriers de sollicitation sans réponse.
          Nous sommes les Pionniers qui conquièrent les chaînes de valeur, et les Transformateurs qui changent un potentiel brut en usines
          souveraines, en brevets nationaux, en commandes fermes et en prospérité partagée pour chaque citoyen congolais.
        </PullQuote>
        <H3 className="mt-10">Ce que nous refusons</H3>
        <Prose className="mt-4">
          <p>
            Nous refusons l&apos;héritage de la main tendue. Nous refusons que nos enfants grandissent avec cette même phrase que nous avons trop
            entendue, que la richesse est sous nos pieds sans jamais en récolter la valeur au-dessus. Nous refusons le prête-nom, la sous-traitance
            de façade, la rente d&apos;intermédiation qui n&apos;enrichit personne durablement. Nous refusons qu&apos;une loi, une fois de plus,
            soit vouée à l&apos;oubli des tiroirs administratifs.
          </p>
          <p>
            Nous refusons que la compétence congolaise soit une hypothèse à prouver plutôt qu&apos;un fait à reconnaître. Nous refusons que nos
            universités forment des ingénieurs pour d&apos;autres pays. Nous refusons que nos entreprises publiques importent ce qu&apos;un atelier
            de Lubumbashi, de Kinshasa ou de Kisangani pourrait fabriquer, si seulement on lui en donnait la commande.
          </p>
        </Prose>
        <H3 className="mt-10">Ce que nous sommes</H3>
        <Prose className="mt-4">
          <p>
            Nous sommes ceux qui choisissent de bâtir plutôt que d&apos;attendre. Ingénieurs, chercheurs, chefs d&apos;entreprise, ouvriers
            qualifiés, étudiants, femmes et hommes de foi, serviteurs de l&apos;État : nous formons une même chaîne, de la requête industrielle
            jusqu&apos;à l&apos;usine debout. Nous ne demandons pas la charité des marchés ; nous en réclamons la juste part, gagnée par la
            compétence, garantie par le mérite, et protégée par la loi.
          </p>
          <p>
            Nous sommes une génération qui a décidé de ne plus séparer le patriotisme de la rigueur. Aimer son pays, pour nous, ce n&apos;est pas
            seulement le célébrer : c&apos;est tenir ses comptes, vérifier ses actionnariats, honorer ses délais de paiement, et rendre compte de
            chaque franc de valeur retenue ou perdue.
          </p>
        </Prose>
      </Section>

      <Section title="III. Notre Vision 2035">
        <Prose>
          <p>
            Nous voyons un Congo où une commande minière se traduit, en deux ans à peine, par un prototype conçu à l&apos;université, testé en
            usine, produit par une MPME dont le capital appartient réellement à ceux qui la dirigent. Nous voyons des entreprises publiques
            devenues les premiers clients de l&apos;innovation nationale, plutôt que les premiers importateurs de solutions étrangères. Nous voyons
            des communautés de foi devenues actionnaires prudentes d&apos;ateliers que fréquentent leurs propres fidèles.
          </p>
          <p>
            Nous voulons voir, à l&apos;horizon 2035 et avec l&apos;ensemble des forces du pays, cinq mille MPME et start-up sous-traitantes
            d&apos;élite, cinq cent mille emplois techniques qualifiés, et une part croissante de nos achats industriels retenue et réinvestie sur
            notre propre sol. Nous voyons, surtout, une jeunesse qui n&apos;écrit plus de lettres de sollicitation, mais des cahiers des charges,
            des brevets et des bilans.
          </p>
        </Prose>
      </Section>

      <Section title="IV. Le Serment des Quatre Piliers" tone="ink">
        <ol className={`grid gap-5 md:grid-cols-2 ${STEP_LIST}`} data-testid="manifeste-serments">
          {OATHS.map((oath) => (
            <li key={oath.name} className={`min-w-0 rounded-lg border border-current/15 p-5 sm:p-6 ${STEP_ITEM}`}>
              <StepNumber className="block font-sans text-sm font-semibold tabular-nums text-kicker" />
              <H3 className="mt-2">{oath.name}</H3>
              <p className="mt-3 leading-relaxed">
                {oath.text.charAt(0).toUpperCase() + oath.text.slice(1)}
              </p>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="V. Appel aux Bâtisseurs">
        <BulletList
          items={BUILDERS.map(([who, text]) => (
            <>
              <strong>{who} :</strong> {text}
            </>
          ))}
        />
      </Section>

      <Section title="VI. Notre Engagement dans le Temps" muted>
        <Prose>
          <p>
            Ce Manifeste n&apos;est pas un élan d&apos;un jour. Une usine ne se bâtit pas en un discours, ni une génération
            d&apos;ingénieurs-patrons en une saison. Nous nous engageons pour la durée qu&apos;exige une transformation réelle : celle d&apos;un
            premier prototype qui devient une MPME, d&apos;une MPME qui devient un fournisseur de rang, d&apos;un fournisseur de rang qui devient,
            un jour, un champion national capable de rivaliser au-delà de nos frontières.
          </p>
          <p>
            Nous savons que certains d&apos;entre nous ne verrons pas l&apos;aboutissement complet de cette chaîne. Nous la construisons malgré
            tout, comme on plante un arbre dont on sait qu&apos;il donnera son ombre à ceux qui viendront après nous. C&apos;est là, précisément,
            la différence entre une déclaration et un serment.
          </p>
        </Prose>
      </Section>

      <Section title="VII. Clôture" tone="ink">
        <PullQuote>
          L&apos;histoire ne retiendra pas ceux qui ont contemplé nos richesses, mais ceux qui se sont levés pour les posséder, les breveter et les
          transformer chez nous. L&apos;heure n&apos;est plus à la sollicitation passive, mais à l&apos;engagement patriotique et à l&apos;action
          industrielle.
        </PullQuote>
        <Prose className="mt-8">
          <p className="font-semibold">
            Ni mendicité, ni prête-nom : des compétences prouvées, des brevets maîtrisés, un actionnariat congolais réel, conformément à la
            réglementation en vigueur, pour forger la puissance industrielle du Congo.
          </p>
          <p className="text-sm">Génération Contenu Local est une initiative portée par l&apos;Incubateur Génération Contenu Local</p>
        </Prose>
      </Section>

      <Section id="signer" title="Pour signer ce Manifeste">
        <Prose>
          <p>
            Ce Manifeste n&apos;appartient à personne en particulier ; il appartient à quiconque choisit de s&apos;y reconnaître. Rejoindre les
            Transformateurs et Pionniers Industriels du Congo, c&apos;est accepter, à son échelle, de tenir les quatre serments qui précèdent :
            comme entrepreneur, comme institution, comme citoyen.
          </p>
        </Prose>
        <CourrielNote objet="manifeste" className="mt-6" />
        <div className="mt-8 max-w-3xl">
          <ManifestoSignForm />
        </div>
      </Section>

      <Section id="signataires" title="Les signataires" muted>
        <p className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <BadgeCheck aria-hidden className="h-5 w-5 text-primary" />
          {compteur}
        </p>
        <p className="mt-2 max-w-[65ch] text-sm text-muted-foreground">
          Chaque signature est confirmée par courriel puis validée par l&apos;Incubateur avant publication. Seuls le nom, la qualité,
          l&apos;organisation, la catégorie et la province sont publiés.
        </p>
        <div className="mt-8 space-y-8">
          <div>
            <H3>{founder.group}</H3>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2" data-testid="manifeste-premiere-signature">
              <SignatoryLine s={{ fullName: founder.fullName, quality: founder.quality, organisation: founder.organisation }} />
            </ul>
          </div>
          {data?.groups.map((group) => (
            <div key={group.category}>
              <H3>{group.title}</H3>
              {group.signatories.length > 0 ? (
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {group.signatories.map((s) => (
                    <SignatoryLine key={`${s.fullName}-${s.validatedAt}`} s={s} />
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Aucune signature publiée pour l&apos;instant.</p>
              )}
            </div>
          ))}
          {!data && <p className="text-sm text-muted-foreground">La liste des signataires est momentanément indisponible.</p>}
        </div>
        <p className="mt-10 text-xs text-muted-foreground">
          Document n° {MANIFESTE.reference} ({MANIFESTE.date}).{" "}
          <a href={verificationHref(MANIFESTE.reference)} className="font-medium text-primary-700 hover:underline">
            Vérifier l&apos;authenticité du document
          </a>
        </p>
      </Section>
    </>
  );
}
