import Link from "next/link";
import { CalendarDays, CheckCircle2, CircleDashed, Flag, LogIn, Mail, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BulletList, Callout, CtaLink, CtaRow, DataTable, H3, Note, Prose, Section } from "@/components/public/ui";
import { contactHref } from "@/lib/public-links";
import { catalogueHref, formatDateFr, guichetShort, signalerHref, type Besoin, type GuichetChaine } from "@/lib/fiches";

/**
 * Fiche d'un guichet présentée comme une chaîne « du besoin à la capacité » (analyse du 9 novembre 2026, §3) :
 * besoins des acheteurs, exigences, offre locale, écart à combler, actions de développement, opportunités.
 *
 * Sources : réponses de GET /fiches/guichets/<slug> (problématiques publiées, catalogue des sujets, TDR du guichet).
 * Chaque besoin indique sa source, son statut, sa date de mise à jour et distingue « Besoin confirmé par un acheteur »
 * de « Piste à confirmer ». Module Sujets fermé : aucun lien vers /sujets. Guichet DSEC : informations générales.
 */

const LINK = "focus-ring rounded font-semibold text-primary underline-offset-4 hover:underline";

/** Bandeau de gouvernance : date de mise à jour, responsable (fonction seulement), contact et signalement. */
export function FicheGovernanceBar({ chaine, page }: { chaine: GuichetChaine; page: string }) {
  return (
    <div
      data-testid="fiche-gouvernance"
      className="flex max-w-5xl flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <dl className="grid min-w-0 gap-1 text-sm">
        <div className="flex flex-wrap gap-x-2">
          <dt className="font-semibold text-foreground">Mis à jour le</dt>
          <dd className="text-muted-foreground">{chaine.misAJourLe ? formatDateFr(chaine.misAJourLe) : "date non disponible"}</dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="font-semibold text-foreground">Responsable de la fiche</dt>
          <dd className="min-w-0 text-muted-foreground">{chaine.responsable.fonction}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-3">
        <Link
          href={chaine.responsable.contactPath}
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-cta px-4 text-sm font-semibold text-cta-foreground hover:bg-cta-hover"
        >
          <Mail aria-hidden className="h-4 w-4" /> Écrire au responsable du guichet
        </Link>
        <Link
          href={signalerHref(page)}
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-foreground/25 px-4 text-sm font-semibold hover:border-foreground/60"
        >
          <Flag aria-hidden className="h-4 w-4" /> Signaler une fiche obsolète ou erronée
        </Link>
      </div>
    </div>
  );
}

function ConfirmationBadge({ besoin }: { besoin: Besoin }) {
  return besoin.confirmation === "CONFIRME" ? (
    <Badge tone="success">
      <CheckCircle2 aria-hidden className="h-3.5 w-3.5" /> {besoin.confirmationLabel}
    </Badge>
  ) : (
    <Badge tone="accent">
      <CircleDashed aria-hidden className="h-3.5 w-3.5" /> {besoin.confirmationLabel}
    </Badge>
  );
}

function BesoinCard({ besoin, guichetSlug }: { besoin: Besoin; guichetSlug: string }) {
  const page = besoin.lien ?? `/guichets/${guichetSlug}`;
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-5" data-besoin={besoin.confirmation}>
      <div className="flex flex-wrap items-center gap-2">
        <ConfirmationBadge besoin={besoin} />
        <span className="text-xs text-muted-foreground">{besoin.sourceLabel}</span>
      </div>
      <h4 className="font-display text-lg font-semibold leading-snug text-foreground">
        {besoin.lien ? (
          <Link href={besoin.lien} className="focus-ring rounded hover:underline">
            {besoin.titre}
          </Link>
        ) : (
          besoin.titre
        )}
      </h4>
      <dl className="grid gap-1 text-sm text-muted-foreground">
        {besoin.source === "SUJET" && (
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-medium text-foreground">Sujet</dt>
            <dd className="font-mono">{besoin.reference}</dd>
          </div>
        )}
        {besoin.acheteur && (
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-medium text-foreground">Acheteur</dt>
            <dd className="min-w-0 break-words">{besoin.acheteur}</dd>
          </div>
        )}
        <div className="flex flex-wrap gap-x-2">
          <dt className="font-medium text-foreground">Statut</dt>
          <dd>{besoin.statutLabel}</dd>
        </div>
        {(besoin.nature || besoin.niveau) && (
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-medium text-foreground">Nature et niveau</dt>
            <dd>{[besoin.nature, besoin.niveau, besoin.province ?? (besoin.source === "SUJET" ? "Toutes provinces" : null)].filter(Boolean).join(" · ")}</dd>
          </div>
        )}
        {besoin.echeance && (
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-medium text-foreground">Échéance</dt>
            <dd>{formatDateFr(besoin.echeance)}</dd>
          </div>
        )}
        <div className="flex flex-wrap gap-x-2">
          <dt className="font-medium text-foreground">Mis à jour le</dt>
          <dd>{besoin.misAJourLe ? formatDateFr(besoin.misAJourLe) : "non communiqué"}</dd>
        </div>
      </dl>
      <div className="mt-auto flex flex-wrap gap-x-5 gap-y-2 pt-1 text-sm">
        {besoin.source === "PROBLEME" && besoin.ouvert && (
          <Link href={`/connexion?next=${encodeURIComponent(`/etudiant/problematiques/${besoin.reference}`)}`} className={`${LINK} inline-flex items-center gap-1.5`}>
            <LogIn aria-hidden className="h-4 w-4" /> Se connecter pour répondre
          </Link>
        )}
        <Link
          href={signalerHref(page, besoin.source === "PROBLEME" ? { problemId: besoin.reference } : {})}
          className="focus-ring inline-flex items-center gap-1.5 rounded text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <Flag aria-hidden className="h-3.5 w-3.5" /> Signaler une erreur
        </Link>
      </div>
    </li>
  );
}

function BesoinList({ items, empty, guichetSlug }: { items: Besoin[]; empty: string; guichetSlug: string }) {
  if (items.length === 0) return <p className="max-w-3xl text-base text-foreground/85">{empty}</p>;
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {items.map((b) => (
        <BesoinCard key={`${b.source}-${b.reference}`} besoin={b} guichetSlug={guichetSlug} />
      ))}
    </ul>
  );
}

/** Liens vers le catalogue des sujets, filtres pré-remplis (guichet, nature, niveau). */
export function CatalogueFilterLinks({ guichet, className }: { guichet?: string; className?: string }) {
  const links = [
    { label: "Tous les sujets", href: catalogueHref({ guichet }) },
    { label: "Études", href: catalogueHref({ guichet, nature: "ETUDE" }) },
    { label: "Prototypes ou pilotes", href: catalogueHref({ guichet, nature: "PROTOTYPE_PILOTE" }) },
    { label: "Niveau léger", href: catalogueHref({ guichet, niveau: "LEGER" }) },
    { label: "Niveau moyen", href: catalogueHref({ guichet, niveau: "MOYEN" }) },
    { label: "Niveau lourd", href: catalogueHref({ guichet, niveau: "LOURD" }) },
  ];
  return (
    <nav aria-label="Filtrer le catalogue des sujets" className={className}>
      <ul className="flex flex-wrap gap-2">
        {links.map((l) => (
          <li key={l.label}>
            <Link
              href={l.href}
              className="focus-ring inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-sm font-medium hover:border-primary hover:text-primary"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const ACTIONS = [
  {
    titre: "Bootcamp de renforcement des capacités et Bootcamp industriel NMVF",
    texte: "Après le Jury Spécial, les équipes peuvent suivre un Bootcamp ; les projets dont la technologie est validée peuvent rejoindre le Bootcamp industriel NMVF.",
    href: "/bootcamps",
    source: "TDR du guichet, §8 (étape 7)",
  },
  {
    titre: "Parcours MPME et Attestation GCL",
    texte: "Diagnostic IVP-MPME, plan de mise à niveau, Attestation GCL et accompagnement au référencement fournisseur.",
    href: "/pme",
    source: "Dossier des contenus v7.5, Parcours MPME",
  },
  {
    titre: "Commande ferme de 36 mois",
    texte: "La solution retenue peut déboucher sur une commande ferme de 36 mois et sur l'intégration de la MPME dans les circuits fournisseurs.",
    href: "/commande-ferme",
    source: "TDR du guichet, §8 (étape 8)",
  },
  {
    titre: "Cash-Flow Direct",
    texte: "Préfinancement et affacturage des commandes des MPME ; ouverture du service le 31 décembre 2027.",
    href: "/cash-flow-direct",
    source: "Dossier des contenus v7.5, fiche B17",
  },
  {
    titre: "Transfert de technologie (Guichet international)",
    texte: "Lorsqu'aucune solution n'existe localement, le besoin est mis en relation avec un détenteur de technologie étranger et une MPME congolaise qui produira sous licence.",
    href: "/guichet-international",
    source: "Dossier des contenus v7.5",
  },
];

/** Guichet à dispositions particulières (GCL-DSEC) : gouvernance renforcée, informations générales uniquement. */
function DsecSections({ chaine }: { chaine: GuichetChaine }) {
  const g = chaine.gouvernance;
  return (
    <Section id="gouvernance" title="Gouvernance renforcée" layout="stack">
      <div className="space-y-6">
        <Callout title="Accès maîtrisé" tone="accent">
          {(g?.dispositions ?? []).map((text) => (
            <p key={text}>{text}</p>
          ))}
          {g?.problematiques && <p>{g.problematiques}</p>}
          {g?.acheteurs && <p>{g.acheteurs}</p>}
        </Callout>
        <Note>
          Source : {chaine.tdr?.reference ?? "TDR du guichet"}, §6, §7 et §11 (dispositions particulières). Aucun besoin, aucune
          entreprise et aucun chiffre de ce guichet n&apos;est publié sur le site ; aucune candidature ni problématique n&apos;y est
          déposée en ligne.
        </Note>
        <CtaRow>
          <CtaLink href={contactHref("etudiant")}>Contacter l&apos;Incubateur avant toute candidature</CtaLink>
          <CtaLink href={contactHref("donneur-ordre")} variant="outline">
            Institution : contacter l&apos;Incubateur
          </CtaLink>
        </CtaRow>
      </div>
    </Section>
  );
}

export function GuichetChaineSections({ chaine }: { chaine: GuichetChaine }) {
  const slug = chaine.guichet.slug;
  const short = guichetShort(chaine.guichet.code);
  const page = `/guichets/${slug}`;

  if (chaine.guichet.isSensitive) {
    return (
      <>
        <Section layout="stack" tone="white">
          <FicheGovernanceBar chaine={chaine} page={page} />
        </Section>
        <DsecSections chaine={chaine} />
      </>
    );
  }

  const b = chaine.besoins!;
  const ex = chaine.exigences!;
  const ecart = chaine.ecart!;
  const actions = chaine.actions!;
  const opp = chaine.opportunites!;
  const tdrRef = chaine.tdr?.reference ?? `TDR-GCL-${short}-2026`;

  return (
    <>
      <Section id="besoins" title="Besoins des acheteurs" layout="stack">
        <div className="space-y-8">
          <FicheGovernanceBar chaine={chaine} page={page} />
          <Prose>
            <p>
              Un <strong>besoin confirmé par un acheteur</strong> est une problématique déposée par une entreprise donneuse
              d&apos;ordre, ou un sujet du catalogue validé par une entreprise et vérifié par l&apos;Incubateur. Une{" "}
              <strong>piste à confirmer</strong> est un sujet publié qu&apos;aucun acheteur n&apos;a encore validé : elle ne
              garantit pas qu&apos;un marché est ouvert.
            </p>
          </Prose>
          <div>
            <H3 className="mb-4 text-xl">Besoins confirmés par un acheteur ({b.totalConfirmes})</H3>
            <BesoinList items={b.confirmes} guichetSlug={slug} empty="Aucun besoin confirmé par un acheteur n'est publié pour ce guichet à ce jour." />
          </div>
          <div>
            <H3 className="mb-4 text-xl">Pistes à confirmer ({b.totalPistes})</H3>
            <BesoinList
              items={b.pistes}
              guichetSlug={slug}
              empty={chaine.sujetsActifs ? "Aucune piste publiée pour ce guichet à ce jour." : "Le catalogue des sujets n'est pas encore ouvert au public."}
            />
          </div>
          {b.pistesTdr.length > 0 && (
            <details className="max-w-4xl rounded-lg border border-border bg-surface p-5">
              <summary className="focus-ring cursor-pointer rounded font-semibold text-foreground">
                Problématiques indicatives du TDR ({b.pistesTdr.length}), pistes à confirmer
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">{b.pistesTdrIntro}</p>
              <ol className="mt-3 list-decimal space-y-2 pl-6 text-[0.9375rem] text-foreground/90">
                {b.pistesTdr.map((p) => (
                  <li key={p.reference}>{p.titre}</li>
                ))}
              </ol>
              <Note className="mt-3">Source : {tdrRef}, §6. Illustrations du secteur, non confirmées par un acheteur.</Note>
            </details>
          )}
          <CtaRow>
            {chaine.sujetsActifs && (
              <CtaLink href={catalogueHref({ guichet: short })} arrow>
                Trouver un besoin dans le catalogue
              </CtaLink>
            )}
            <CtaLink href={`/verrous?guichet=${slug}`} variant={chaine.sujetsActifs ? "outline" : "primary"}>
              Voir les verrous publiés du guichet
            </CtaLink>
          </CtaRow>
          {chaine.sujetsActifs && (
            <div>
              <p className="mb-3 text-sm font-medium text-foreground">Filtrer les sujets de ce guichet :</p>
              <CatalogueFilterLinks guichet={short} />
              <Note className="mt-3">La province se choisit dans le catalogue ; un sujet sans province est ouvert à toutes les provinces.</Note>
            </div>
          )}
        </div>
      </Section>

      <Section id="exigences" title="Exigences" muted>
        <div className="space-y-6">
          <div>
            <H3>Ce que le Programme exige d&apos;une solution</H3>
            <BulletList className="mt-3" items={ex.programme} />
          </div>
          <div>
            <H3>Ce que l&apos;acheteur s&apos;engage à préciser</H3>
            <Prose className="mt-3">
              <p>{ex.acheteurs}</p>
              {chaine.sujetsActifs && (
                <p>
                  Chaque sujet du catalogue publie son cahier des charges : verrou, spécifications, critères TRL 5/6,
                  nomenclature (BOM), protocole d&apos;essai et livrable.
                </p>
              )}
            </Prose>
          </div>
          <DataTable
            caption="Informations sur la demande"
            headers={["Information", "État"]}
            rows={[
              ["Volumes et prix", ex.volumesPrix],
              ["Lieux de livraison et calendrier", ex.livraisonCalendrier],
              ["Acheteurs publics", ex.commandePublique],
            ]}
          />
          <Note>Sources : {tdrRef}, §3, §8 et §10 ; cahiers des charges du catalogue des sujets.</Note>
        </div>
      </Section>

      {chaine.offreLocale && (
        <Section id="offre-locale" title="Offre locale">
          <div className="space-y-4">
            {chaine.offreLocale.mpmeDeclarees !== null ? (
              <p className="font-display text-display-sm font-bold text-heading">
                {chaine.offreLocale.mpmeDeclarees} <span className="text-lg font-semibold text-foreground">MPME et start-up</span>
              </p>
            ) : (
              <p className="text-base font-semibold text-foreground">
                {chaine.offreLocale.masque ? "Moins de 3 MPME (nombre non publié)" : "Données en cours de constitution."}
              </p>
            )}
            <Note>{chaine.offreLocale.note}</Note>
          </div>
        </Section>
      )}

      <Section id="ecart" title="Écart à combler" muted={!chaine.offreLocale}>
        <div className="space-y-6">
          {ecart.imports && (
            <div>
              <H3>Ce que les entreprises importent aujourd&apos;hui</H3>
              <Prose className="mt-3">
                <p>{ecart.imports}</p>
              </Prose>
            </div>
          )}
          {ecart.contexte.length > 0 && (
            <Prose>
              {ecart.contexte.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </Prose>
          )}
          {chaine.tdr && chaine.tdr.sousGuichets.length > 0 && (
            <DataTable
              caption={`Axes du guichet ${chaine.guichet.code}`}
              headers={["Axe", "Écart visé", "Exemples de sujets"]}
              rows={chaine.tdr.sousGuichets.map((s) => [s.nom, s.objectif, s.exemples])}
            />
          )}
          <DataTable
            caption="Capacités locales"
            headers={["Capacités locales", "État"]}
            rows={[["Fournisseurs, équipements, certifications et contraintes", ecart.capacitesLocales]]}
          />
          <Note>Sources : fiche B14 du guichet ; {tdrRef}, §2, §4 et §5. Les exemples de sujets sont des axes de recherche, non des débouchés confirmés.</Note>
        </div>
      </Section>

      <Section id="actions" title="Actions de développement">
        <div className="space-y-6">
          <ul className="grid gap-4 md:grid-cols-2">
            {ACTIONS.map((a) => (
              <li key={a.href} className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-surface p-5">
                <H3>
                  <Link href={a.href} className="focus-ring rounded hover:underline">
                    {a.titre}
                  </Link>
                </H3>
                <p className="text-[0.9375rem] text-foreground/85">{a.texte}</p>
                <p className="mt-auto text-xs text-muted-foreground">Source : {a.source}</p>
              </li>
            ))}
          </ul>
          <div>
            <H3>Ce que reçoivent les lauréats du guichet</H3>
            <BulletList className="mt-3" items={actions.laureats} />
            <Note className="mt-3">
              {actions.gratuite} Source : {tdrRef}, §9.
            </Note>
          </div>
        </div>
      </Section>

      <Section id="opportunites" title="Opportunités accessibles" muted>
        <div className="space-y-8">
          <DataTable
            caption="Appels du guichet"
            headers={["Appel", "Statut", "Comment répondre"]}
            rows={[
              [
                "Appel à candidatures (étudiants et chercheurs)",
                <>
                  {opp.appelCandidatures.ouvert ? "Ouvert" : "Fermé"}
                  {opp.appelCandidatures.periode ? ` · ${opp.appelCandidatures.periode}` : ""}
                </>,
                opp.participer.find((p) => p.profil.startsWith("Étudiant"))?.demarche ?? "",
              ],
              [
                "Appel à problématiques (entreprises et institutions)",
                opp.appelProblematiques,
                opp.participer.find((p) => p.profil.startsWith("Entreprise"))?.demarche ?? "",
              ],
            ]}
          />
          <div>
            <H3 className="mb-4 text-xl">Verrous ouverts aux candidatures</H3>
            <BesoinList items={opp.verrousOuverts} guichetSlug={slug} empty="Aucun verrou publié n'est ouvert aux candidatures pour ce guichet à ce jour." />
          </div>
          {chaine.sujetsActifs && (
            <div>
              <H3 className="mb-4 text-xl">Sujets financés et ouverts</H3>
              <BesoinList items={opp.sujetsOuverts} guichetSlug={slug} empty="Aucun sujet de ce guichet n'est encore financé et ouvert." />
            </div>
          )}
          <div>
            <H3 className="mb-4 text-xl">Rencontres et événements à venir</H3>
            {opp.evenements.length === 0 ? (
              <p className="text-base text-foreground/85">Aucun événement public n&apos;est annoncé à ce jour.</p>
            ) : (
              <ul className="space-y-3">
                {opp.evenements.map((e) => (
                  <li key={e.id} className="flex min-w-0 items-start gap-3">
                    <CalendarDays aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-kicker" />
                    <span className="min-w-0">
                      <Link href={`/agenda/${e.id}`} className={LINK}>
                        {e.nom}
                      </Link>
                      <span className="block text-sm text-muted-foreground">
                        {[e.type, e.ville, formatDateFr(e.debut)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Note className="mt-3">Événements du Programme ouverts à tous les guichets (Agenda des événements).</Note>
          </div>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
            Lorsqu&apos;une information manque (pièces, critères, date limite), elle est indiquée comme « à compléter » : une opportunité
            n&apos;est présentée comme ouverte que si son statut est confirmé.
          </p>
        </div>
      </Section>
    </>
  );
}
