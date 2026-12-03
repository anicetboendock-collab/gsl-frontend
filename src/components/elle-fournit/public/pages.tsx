import Image from "next/image";
import Link from "next/link";
import { MessageCircle, Phone } from "lucide-react";
import { AGENDA_PAGES, PARTENAIRES_CONFIRMES } from "@/lib/agenda-programme";
import { CELLULE_ECOUTE } from "@/lib/ecoute";
import {
  EF_CANDIDATURE_PATH,
  EF_CONTACT,
  EF_DEADLINE,
  EF_FORM_ANCHOR,
  EF_PATHS,
  elleFournitWindow,
  withCanal,
  type EfLang,
} from "@/lib/elle-fournit-public";
import {
  BulletList,
  Callout,
  CtaLink,
  CtaRow,
  DataTable,
  EF_LINK,
  Faq,
  H3,
  Note,
  PageHero,
  Prose,
  Section,
  Steps,
} from "./ef-ui";
import { ElleFournitCountdown } from "./countdown";
import { ElleFournitPartnerForm } from "./partner-form";
import { ElleFournitShell } from "./shell";
import { EF_TEXTS, type EfTexts } from "./texts";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Pages publiques Elle Fournit (note GCL-SITE-2026-11-EF, phase 1) : /elle-fournit (annexe A, blocs 1 à 10),
 * /elle-fournit/partenaires (annexe B), /elle-fournit/acheteurs (bloc 6 et annexe C.2) et /elle-fournit/indice (bloc 7,
 * annexe C.3, chapitre 7 et classeur GCL-EF-CL-2026-01), en français, anglais et chinois. Aucun montant, aucun partenaire
 * non confirmé (ARMP masquée tant que PARTENAIRES_CONFIRMES.elleFournitArmp est faux), jamais l'adresse interne ellefournit@.
 *
 * Habillage : voir ./ef-ui.tsx (palette rose et lilas). Contenu, liens et logique inchangés.
 */

const LINK = EF_LINK;

const PILL_BUTTON =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-[#f3c4d7] bg-white px-5 py-2 text-[0.9375rem] font-semibold text-[#a61e55] transition-colors hover:bg-[#fde4ee] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a61e55]";

/** Lien WhatsApp de la cellule d'écoute : simple lien, sans événement analytique ni paramètre de suivi (note, chapitre 10.2). */
function EcouteLink() {
  return (
    <a
      href={CELLULE_ECOUTE.whatsappHref}
      target="_blank"
      rel="noopener noreferrer"
      className={LINK}
      data-ecoute-link
    >
      {CELLULE_ECOUTE.phone}
    </a>
  );
}

function PhoneLink() {
  return (
    <a href={EF_CONTACT.telHref} className={LINK}>
      {EF_CONTACT.phone}
    </a>
  );
}

function WhatsAppButton({ t }: { t: EfTexts }) {
  return (
    <a
      href={EF_CONTACT.whatsappHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.buttons.whatsappAria}
      className={PILL_BUTTON}
    >
      <MessageCircle aria-hidden className="h-4 w-4 text-[#d6336c]" /> {t.buttons.whatsapp}
    </a>
  );
}

/** Ligne de contact des annexes A (bloc 10) et B (bloc 7). */
function ContactLine({ t, withEcoute }: { t: EfTexts; withEcoute?: boolean }) {
  const h = t.home;
  return (
    <div
      className="max-w-3xl space-y-4 text-[1.0625rem] leading-[1.7] text-[#3d1b32]/90"
      data-testid="ef-contacts"
    >
      <p>
        {h.contactPhone}
        {t.colon}
        <PhoneLink /> · {h.contactSocial}
        {t.colon}
        <span className="font-semibold text-[#a61e55]">{EF_CONTACT.social}</span>
      </p>
      {withEcoute && (
        <p>
          {h.contactEcoute}
          {t.colon}
          {h.contactEcouteValue(<EcouteLink />)}
        </p>
      )}
      <CtaRow>
        <a href={EF_CONTACT.telHref} className={PILL_BUTTON}>
          <Phone aria-hidden className="h-4 w-4 text-[#d6336c]" /> {EF_CONTACT.phone}
        </a>
        <WhatsAppButton t={t} />
      </CtaRow>
    </div>
  );
}

function Titled({ items }: { items: { title: string; text: string }[] }) {
  return (
    <ul className="grid max-w-4xl gap-5 md:grid-cols-2">
      {items.map((item, i) => (
        <li
          key={item.title}
          className={
            i % 2 === 0
              ? "rounded-3xl border border-[#f3c4d7] bg-white p-6 shadow-[0_6px_20px_rgba(214,51,108,0.08)]"
              : "rounded-3xl border border-[#e0d0f7] bg-[#f6efff] p-6 shadow-[0_6px_20px_rgba(124,77,196,0.08)]"
          }
        >
          <H3 className={i % 2 === 0 ? undefined : "text-[#8a3fb8]"}>{item.title}</H3>
          <p className="mt-2 text-base leading-relaxed text-[#3d1b32]/85">{item.text}</p>
        </li>
      ))}
    </ul>
  );
}

/** Affiche trilingue du Bootcamp (A3, version 2 du 24 novembre 2026), à la place du panneau graphique de l'en-tête. */
const EF_POSTER = {
  png: "/telechargements/affiches/Affiche_Elle_Fournit_2027_trilingue_web.webp",
  pdf: "/telechargements/affiches/Affiche_Elle_Fournit_2027_trilingue_A3.pdf",
  width: 900,
  height: 1273,
};

const EF_POSTER_TEXT: Record<EfLang, { alt: string; download: string }> = {
  fr: {
    alt: "Affiche trilingue du Bootcamp Elle Fournit 2027 : Kolwezi, du 8 au 12 mars 2027 ; clôture à Kinshasa, du 29 au 31 mars 2027 ; candidatures en ligne du 20 novembre 2026 au 5 février 2027.",
    download: "Télécharger l'affiche (PDF, A3)",
  },
  en: {
    alt: "Trilingual poster of the SheSupplies Bootcamp 2027: Kolwezi, 8–12 March 2027; closing in Kinshasa, 29–31 March 2027; online applications from 20 November 2026 to 5 February 2027.",
    download: "Download the poster (PDF, A3)",
  },
  zh: {
    alt: "“她供应”女性供应商训练营 2027 三语海报：科卢韦齐，2027年3月8日至12日；金沙萨闭幕，2027年3月29日至31日；在线报名：2026年11月20日至2027年2月5日。",
    download: "下载海报（PDF，A3）",
  },
};

function ElleFournitPoster({ lang }: { lang: EfLang }) {
  const text = EF_POSTER_TEXT[lang];
  return (
    <figure className="mx-auto max-w-sm lg:max-w-none" data-testid="ef-affiche">
      <a href={EF_POSTER.pdf} target="_blank" rel="noopener noreferrer" className="block">
        <Image
          src={EF_POSTER.png}
          alt={text.alt}
          width={EF_POSTER.width}
          height={EF_POSTER.height}
          sizes="(min-width: 1024px) 480px, 384px"
          quality={90}
          priority
          className="h-auto w-full rotate-[1.5deg] rounded-3xl border-4 border-white shadow-[0_18px_40px_rgba(166,30,85,0.22)]"
        />
      </a>
      <figcaption className="mt-4 text-center text-sm">
        <a
          href={EF_POSTER.pdf}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#a61e55] underline underline-offset-4 hover:text-[#d6336c]"
        >
          {text.download}
        </a>
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------------------------------------------- */
/* /elle-fournit : annexe A                                                                            */
/* ------------------------------------------------------------------------------------------------- */

export function ElleFournitHomePage({
  lang,
  canal,
}: {
  lang: EfLang;
  canal?: string | null;
}) {
  const t = EF_TEXTS[lang];
  const h = t.home;
  const paths = EF_PATHS[lang];
  const state = elleFournitWindow();
  const candidature = withCanal(EF_CANDIDATURE_PATH, canal);
  return (
    <ElleFournitShell lang={lang} page="accueil">
      {/* Bloc 1 : en-tête */}
      <PageHero
        title={h.title}
        lead={h.lead}
        intro={<p className="font-semibold text-[#a61e55]">{t.projectOf}</p>}
        art={<ElleFournitPoster lang={lang} />}
      >
        <CtaRow>
          {state !== "clos" && (
            <CtaLink href={candidature} arrow>
              {t.buttons.candidature}
            </CtaLink>
          )}
          <CtaLink href={paths.acheteurs} variant="outline">
            {t.buttons.acheteur}
          </CtaLink>
        </CtaRow>
        <div className="mt-8">
          {state === "clos" ? (
            <p className="text-base font-medium text-[#a61e55]">
              {t.countdown.closed}
            </p>
          ) : (
            <ElleFournitCountdown
              lang={lang}
              deadline={EF_DEADLINE.getTime()}
              serverNow={Date.now()}
            />
          )}
        </div>
      </PageHero>

      {/* Bloc 2 : introduction */}
      <Section id="introduction" title={h.introTitle}>
        <Prose>
          {h.intro.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Prose>
      </Section>

      {/* Bloc 3 : parcours en huit étapes */}
      <Section id="parcours" title={h.parcoursTitle} muted illustration={<SideIllustration name="femmes" />}>
        <Steps steps={h.parcours} columns={2} />
      </Section>

      {/* Bloc 4 : qui peut participer ? */}
      <Section id="qui-peut-participer" title={h.whoTitle}>
        <Titled items={h.categories} />
        <Prose className="mt-8">
          <p>{h.whoText[0]}</p>
          <p className="inline-block rounded-full bg-[#fde4ee] px-4 py-2 font-semibold text-[#a61e55]">
            {h.whoText[1]}
          </p>
        </Prose>
      </Section>

      {/* Bloc 5 : Bootcamp 2027 */}
      <Section
        id="bootcamp"
        title={h.bootcampTitle}
        muted
        illustration={<SideIllustration name="carte-rdc-villes" villes={["Kolwezi", "Kinshasa"]} />}
      >
        <BulletList items={h.bootcampSites} />
        <Prose className="mt-6">
          {h.bootcampText.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Prose>
        <Note className="mt-4">
          {t.organisedWith(PARTENAIRES_CONFIRMES.elleFournitArmp)}
        </Note>
        <CtaRow className="mt-8">
          {state !== "clos" && (
            <CtaLink href={candidature} arrow>
              {t.buttons.candidature}
            </CtaLink>
          )}
          <CtaLink href={AGENDA_PAGES.elleFournit} variant="ghost">
            {t.buttons.agenda}
          </CtaLink>
        </CtaRow>
      </Section>

      {/* Bloc 6 : acheteurs */}
      <Section id="acheteurs" title={h.buyersTitle}>
        <Prose>
          <p>{h.buyersIntro}</p>
        </Prose>
        <BulletList className="mt-4" items={h.engagements} />
        <Prose className="mt-6">
          <p className="font-semibold text-[#a61e55]">{h.buyersInvitation}</p>
        </Prose>
        <CtaRow className="mt-6">
          <CtaLink href={`${paths.acheteurs}#${EF_FORM_ANCHOR}`} arrow>
            {t.buttons.acheteurParticiper}
          </CtaLink>
        </CtaRow>
      </Section>

      {/* Bloc 7 : Indice Genre */}
      <Section id="indice" title={h.indexTitle} muted>
        <Prose>
          <p>{h.indexIntro}</p>
        </Prose>
        <BulletList className="mt-4" items={h.indexItems} />
        <Prose className="mt-6">
          <p>{h.indexText}</p>
          <p className="font-semibold text-[#a61e55]">{h.indexFirst}</p>
        </Prose>
        <CtaRow className="mt-6">
          <CtaLink href={paths.indice} variant="outline">
            {t.buttons.indice}
          </CtaLink>
        </CtaRow>
      </Section>

      {/* Bloc 8 : nos engagements (cellule d'écoute visible, chapitre 10.1) */}
      <Section id="engagements" title={h.oursTitle}>
        <BulletList
          items={h.ours.map((item, index) => (
            <span
              key={item.title}
              data-testid={index === 2 ? "ef-ecoute" : undefined}
            >
              <strong className="font-semibold text-[#a61e55]">
                {item.title}
              </strong>{" "}
              {index === 2 ? h.ecouteItem(<EcouteLink />) : item.text}
            </span>
          ))}
        />
      </Section>

      {/* Bloc 9 : questions fréquentes */}
      <Section id="questions" title={h.faqTitle} muted>
        <Faq items={h.faq} />
      </Section>

      {/* Bloc 10 : nous contacter */}
      <Section id="contact" title={h.contactTitle}>
        <ContactLine t={t} withEcoute />
      </Section>
    </ElleFournitShell>
  );
}

/* ------------------------------------------------------------------------------------------------- */
/* /elle-fournit/partenaires : annexe B                                                                */
/* ------------------------------------------------------------------------------------------------- */

export function ElleFournitPartnersPage({ lang }: { lang: EfLang }) {
  const t = EF_TEXTS[lang];
  const p = t.partners;
  return (
    <ElleFournitShell lang={lang} page="partenaires">
      <PageHero title={p.title} lead={p.lead} intro={<p>{p.intro}</p>}>
        <CtaRow>
          <CtaLink href={`#${EF_FORM_ANCHOR}`} arrow>
            {t.buttons.partenaire}
          </CtaLink>
        </CtaRow>
      </PageHero>

      <Section id="pourquoi" title={p.whyTitle}>
        <Titled items={p.why} />
      </Section>

      <Section id="formules" title={p.formulasTitle} muted illustration={<SideIllustration name="femmes" />}>
        <Steps
          steps={p.formulas.map((f) => ({ title: f.title, text: f.text }))}
          columns={2}
          numbered={false}
        />
        <Prose className="mt-10">
          <p className="font-semibold text-[#a61e55]">{p.formulasNote}</p>
        </Prose>
      </Section>

      <Section id="nos-engagements" title={p.commitmentsTitle}>
        <Titled items={p.commitments} />
      </Section>

      <Section id="qui" title={p.whoTitle} muted>
        <Prose>
          <p>{p.who}</p>
        </Prose>
      </Section>

      <Section id="comment" title={p.howTitle}>
        <ol className="max-w-[65ch] list-decimal space-y-3 pl-6 text-[1.0625rem] leading-[1.7] text-[#3d1b32]/90 marker:font-bold marker:text-[#d6336c]">
          {p.how.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </Section>

      <Section id={EF_FORM_ANCHOR} title={p.formTitle} muted>
        <ElleFournitPartnerForm lang={lang} kind="PARTENAIRE" />
        <div className="mt-10">
          <ContactLine t={t} />
        </div>
      </Section>
    </ElleFournitShell>
  );
}

/* ------------------------------------------------------------------------------------------------- */
/* /elle-fournit/acheteurs : bloc 6 et annexe C.2 (inscription et signature des Engagements : phase 2)  */
/* ------------------------------------------------------------------------------------------------- */

export function ElleFournitBuyersPage({ lang }: { lang: EfLang }) {
  const t = EF_TEXTS[lang];
  const b = t.buyers;
  return (
    <ElleFournitShell lang={lang} page="acheteurs">
      <PageHero title={b.title} lead={b.lead}>
        <CtaRow>
          <CtaLink href={`#${EF_FORM_ANCHOR}`} arrow>
            {t.buttons.acheteurParticiper}
          </CtaLink>
        </CtaRow>
      </PageHero>

      <Section id="engagements" title={b.engagementsTitle} muted>
        <Steps
          steps={b.engagements.map((e) => ({ title: e, text: "" }))}
          columns={3}
          numbered={false}
        />
        <Prose className="mt-10">
          <p className="font-semibold text-[#a61e55]">
            {t.home.buyersInvitation}
          </p>
        </Prose>
      </Section>

      <Section id={EF_FORM_ANCHOR} title={b.formTitle}>
        <Prose className="mb-8">
          <p>{b.formIntro}</p>
        </Prose>
        <ElleFournitPartnerForm lang={lang} kind="ACHETEUR" />
        <div className="mt-10">
          <ContactLine t={t} />
        </div>
      </Section>
    </ElleFournitShell>
  );
}

/* ------------------------------------------------------------------------------------------------- */
/* /elle-fournit/indice : méthode (résultats publiés à partir du 30 juin 2028)                          */
/* ------------------------------------------------------------------------------------------------- */

export function ElleFournitIndexPage({ lang }: { lang: EfLang }) {
  const t = EF_TEXTS[lang];
  const i = t.index;
  const total = i.components.reduce((sum, c) => sum + c.points, 0);
  return (
    <ElleFournitShell lang={lang} page="indice">
      <PageHero
        title={i.title}
        lead={i.lead}
        intro={
          <>
            <BulletList items={t.home.indexItems} />
            <p>{t.home.indexText}</p>
          </>
        }
      />

      <Section id="composantes" title={i.componentsTitle}>
        <DataTable
          caption={i.componentsTitle}
          headers={i.componentsHeaders}
          rows={[
            ...i.components.map((c) => [c.name, String(c.points), c.measure]),
            [i.total, String(total), ""],
          ]}
        />
      </Section>

      <Section id="classes" title={i.classesTitle} muted>
        <DataTable
          caption={i.classesTitle}
          headers={i.classesHeaders}
          rows={i.classes}
        />
        <Prose className="mt-6">
          <p>{i.classesNote}</p>
        </Prose>
      </Section>

      <Section id="regle-eliminatoire" title={i.ruleTitle}>
        <Callout tone="primary">
          <p>{i.rule}</p>
        </Callout>
      </Section>

      <Section id="publication" title={i.publicationTitle} muted>
        <Prose>
          {i.publication.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Prose>
        <Note className="mt-6">{i.source}</Note>
        <CtaRow className="mt-8">
          <CtaLink href={EF_PATHS[lang].acheteurs} variant="outline">
            {t.tabs.acheteurs}
          </CtaLink>
          <Link
            href={EF_PATHS[lang].accueil}
            className="inline-flex min-h-11 items-center px-2 font-semibold text-[#a61e55] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#a61e55]"
          >
            {t.buttons.retour}
          </Link>
        </CtaRow>
      </Section>
    </ElleFournitShell>
  );
}