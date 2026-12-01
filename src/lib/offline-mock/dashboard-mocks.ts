import { NextResponse } from "next/server";
import type { MockProfileEntry } from "./profiles";
import registrationFichesRaw from "./registration-fiches.json";
import { handleFinanceMockRequest } from "./finance-mocks";

const REGISTRATION_FICHES = registrationFichesRaw as unknown as Record<string, Record<string, unknown>>;

/**
 * Reponses simulees fideles au backend pour l'ensemble des tableaux de bord
 * par profil lorsque le serveur Django est hors-ligne.
 */
export function handleDashboardMockRequest(
  norm: string,
  _method: string,
  activeProfile: MockProfileEntry,
): NextResponse | null {
  // 1. Encadre d'accueil, outils et documents des tableaux de bord (/tableau-de-bord/<space>/...)
  const spaceMatch = norm.match(/^\/tableau-de-bord\/([^/]+)\/(accueil|outils|documents)$/);
  if (spaceMatch) {
    const [, space, section] = spaceMatch;
    if (section === "accueil") {
      return NextResponse.json({
        data: {
          space,
          firstLogin: false,
          firstSeenAt: "2026-09-15T10:00:00Z",
          presentation: {
            heading: "Programme GÃ©nÃ©ration Contenu Local",
            title: `Bienvenue dans votre espace ${activeProfile.label}`,
            paragraphs: [
              activeProfile.description,
              "Cet espace fonctionne actuellement avec des donnÃ©es de dÃ©monstration fidÃ¨les au backend (mode hors-ligne).",
            ],
            itemsIntro: "Dans cet espace, vous pouvez :",
            items: [
              "Consulter vos indicateurs et dossiers en cours",
              "AccÃ©der aux outils de calcul et d'Ã©valuation du Programme",
              "TÃ©lÃ©charger ou dÃ©poser les piÃ¨ces officielles",
            ],
            closing: "Ensemble, bÃ¢tissons la souverainetÃ© industrielle de la RDC.",
            signature: "La Coordination Nationale du Programme GCL",
          },
          welcome: null,
          short: {
            text: `Bon retour, ${activeProfile.fullName}.`,
            stage: "Actif",
            action: "Consulter vos dossiers en cours",
            link: { label: "Voir mon espace", href: activeProfile.dashboardPath },
          },
        },
      });
    }

    if (section === "outils") {
      const isEtu = space === "etudiant" || space === "chercheur";
      const isPme = space === "pme";
      const isDo = space === "donneur-ordre";
      return NextResponse.json({
        data: {
          space,
          profile: activeProfile.role,
          welcome: {
            title: "Vos outils du Programme Génération Contenu Local",
            paragraphs: [
              "Retrouvez ici les calculateurs, grilles et référentiels officiels adaptés à votre profil.",
            ],
            rule: "Les résultats indicatifs générés en mode hors ligne restent à valider dans le parcours officiel.",
          },
          glossary: [
            {
              sigle: "TCO",
              meaning: "Coût Total de Possession (Total Cost of Ownership)",
              measures: "Coût complet d'acquisition, d'exploitation, de logistique, de douane et de maintenance.",
              audience: "Donneurs d'ordre, MPME, Étudiants et Chercheurs",
            },
            {
              sigle: "IVP",
              meaning: "Indice de Valeur ajoutée Locale et de Performance",
              measures: "Part de valeur ajoutée produite localement et niveau de maturité industrielle.",
              audience: "MPME, Donneurs d'ordre et Auditeurs",
            },
            {
              sigle: "DTI",
              meaning: "Dossier Technique d'Industrialisation",
              measures: "Maturité technique, économique et réglementaire d'une solution locale.",
              audience: "Étudiants, Chercheurs, Encadreurs et Laboratoires",
            },
          ],
          cards: [
            ...(isEtu
              ? [
                  {
                    code: "TCO-ETU",
                    title: "TCO Étudiant / Chercheur",
                    subtitle: "Calculateur de viabilité technico-économique",
                    fullTitle: "Calculateur de viabilité technico-économique",
                    integrated: true,
                    isNew: true,
                    href: `/${space}/viabilite`,
                    hrefLabel: "Ouvrir le calculateur",
                    status: "Disponible",
                    updatedOn: "2026-10-01",
                    sigles: ["TCO", "DTI"],
                    indicativeNotice: "Moteur conforme au Cahier d'Orientation Technique.",
                    rubriques: [
                      { label: "Objet", text: "Évaluer la viabilité financière d'un projet de mémoire." },
                      { label: "Usage", text: "Simulez les coûts, le seuil de rentabilité et le taux de valeur locale." },
                    ],
                    downloads: [],
                  },
                ]
              : []),
            ...(isPme
              ? [
                  {
                    code: "TCO-PME",
                    title: "TCO MPME",
                    subtitle: "Argumentaire Coût Total de Possession",
                    fullTitle: "Argumentaire TCO pour MPME",
                    integrated: true,
                    isNew: false,
                    href: "/tableau-de-bord/pme/tco",
                    hrefLabel: "Ouvrir le calculateur",
                    status: "Disponible",
                    updatedOn: "2026-10-01",
                    sigles: ["TCO", "IVP"],
                    indicativeNotice: "Outil indicatif, en attente de revue indépendante",
                    rubriques: [
                      { label: "Objet", text: "Démontrer la compétitivité en coût total de possession face aux importations." },
                      { label: "Usage", text: "Comparez votre offre locale avec les offres importées sur 5 ans." },
                    ],
                    downloads: [],
                  },
                ]
              : []),
            ...(isDo
              ? [
                  {
                    code: "TCO-DO",
                    title: "TCO Donneur d'Ordre",
                    subtitle: "Arbitrage local vs import",
                    fullTitle: "Calculateur TCO Donneur d'Ordre",
                    integrated: true,
                    isNew: false,
                    href: "/tableau-de-bord/donneur-ordre/tco",
                    hrefLabel: "Ouvrir le calculateur",
                    status: "Disponible",
                    updatedOn: "2026-10-01",
                    sigles: ["TCO", "IVP"],
                    indicativeNotice: "Outil indicatif, en attente de revue indépendante",
                    rubriques: [
                      { label: "Objet", text: "Arbitrer les achats entre fournisseurs locaux et importateurs." },
                      { label: "Usage", text: "Intégrez les coûts cachés de douane, fret, délais et bonus IVP." },
                    ],
                    downloads: [],
                  },
                ]
              : []),
          ],
        },
      });
    }

    if (section === "documents") {
      return NextResponse.json({
        data: {
          space,
          profile: activeProfile.role,
          onceMessage: null,
          purposeSheet: null,
          consult: [
            {
              code: "GUIDE-GCL-2026",
              title: "Guide du Programme GCL 2026",
              kind: "library",
              status: "AVAILABLE",
              href: "/guichets",
              version: "2026.10",
              description: "Présentation complète du programme, des critères d'éligibilité et des étapes.",
              companion: null,
              purpose: null,
            },
          ],
          pieces: [],
          official: {
            sections: [
              {
                kind: "ATTESTATION",
                label: "Attestations",
                purpose: ["Justifier votre participation au programme GCL"],
                documents: [
                  {
                    id: "off-doc-01",
                    number: "ATT-2026-0042",
                    verificationCode: "GCL-VRF-A1B2C3",
                    kind: "ATTESTATION",
                    kindLabel: "Attestation",
                    title: "Attestation de participation au Programme GCL",
                    object: "Participation programme GCL 2026",
                    holderName: activeProfile.fullName,
                    issuedAt: "2026-09-15T00:00:00Z",
                    validUntil: "2027-09-15T00:00:00Z",
                    status: "VALID",
                    statusLabel: "Valide",
                    revokedAt: null,
                    revocationReason: null,
                    hasAttachment: true,
                    sourceType: null,
                  },
                ],
              },
            ],
            others: [],
          },
          studentWorks: null,
        },
      });
    }
  }

  // 2. Messagerie (/messagerie/*)
  if (norm.startsWith("/messagerie/non-lus")) {
    return NextResponse.json({ data: { total: 1, conversations: 1 } });
  }
  if (norm.startsWith("/messagerie/conversations")) {
    const conv = {
      id: "conv-msg-01",
      kind: "REFERENT",
      status: "OPEN",
      subject: "Encadrement MÃ©moire-Projet â€” Lixiviation douce",
      closedReason: "",
      closedAt: null,
      other: {
        id: "prof-ref-01",
        fullName: "Prof. LÃ©onard Mabiala",
        roleLabel: "Professeur rÃ©fÃ©rent",
      },
      unreadCount: 1,
      lastMessageAt: new Date().toISOString(),
      lastMessagePreview: "Bonjour, votre note de cadrage a bien Ã©tÃ© relue.",
      lastMessageMine: false,
    };

    const threadMatch = norm.match(/^\/messagerie\/conversations\/([^/?]+)/);
    if (threadMatch) {
      return NextResponse.json({
        data: {
          conversation: conv,
          messages: [
            {
              id: "msg-01",
              authorId: activeProfile.id,
              authorName: activeProfile.fullName,
              mine: true,
              body: "Bonjour Professeur, je vous ai transmis la version rÃ©visÃ©e de la note de cadrage.",
              attachment: null,
              createdAt: new Date(Date.now() - 3600_000).toISOString(),
              readByOther: true,
            },
            {
              id: "msg-02",
              authorId: "prof-ref-01",
              authorName: "Prof. LÃ©onard Mabiala",
              mine: false,
              body: "Bonjour, votre note de cadrage a bien Ã©tÃ© relue. Nous pouvons passer Ã  la phase d'essais.",
              attachment: null,
              createdAt: new Date().toISOString(),
              readByOther: false,
            },
          ],
          hasMore: false,
          otherLastReadAt: new Date().toISOString(),
          canWrite: true,
          reportCategories: ["HARASSMENT", "CORRUPTION", "DATA", "NUISANCE"],
        },
      });
    }

    return NextResponse.json({ data: [conv] });
  }
  if (norm.startsWith("/messagerie")) {
    return NextResponse.json({ data: [] });
  }

  // 3. Encadrements, Suivis, Co-Research, Centres de recherche
  if (
    norm.startsWith("/encadrements") ||
    norm.startsWith("/suivis") ||
    norm.startsWith("/binomes") ||
    norm.startsWith("/co-research")
  ) {
    return NextResponse.json({ data: [] });
  }
  if (norm.startsWith("/centres-recherche")) {
    return NextResponse.json({
      data: [
        {
          id: "cr-01",
          name: "CRGM â€” Centre de Recherches GÃ©ologiques et MiniÃ¨res",
          city: "Kinshasa",
          province: "Kinshasa",
          status: "VALIDATED",
        },
        {
          id: "cr-02",
          name: "INERA â€” Institut National pour l'Ã‰tude et la Recherche Agronomiques",
          city: "Yangambi",
          province: "Tshopo",
          status: "VALIDATED",
        },
      ],
    });
  }
  if (norm === "/auth/profil-chercheur") {
    return NextResponse.json({
      data: {
        institution: "CRGM Kinshasa",
        grade: "Chercheur Senior",
        domains: ["HydromÃ©tallurgie", "MinÃ©raux critiques"],
        bio: "Recherche appliquÃ©e en valorisation locale.",
      },
    });
  }

  // 4. Arbitrage, RÃ©gulateur, Auditeur, Brigade, Collecte, DolÃ©ances
  if (norm === "/arbitrage/tableau-de-bord") {
    return NextResponse.json({
      data: {
        counts: { entities: 3, principals: 2, smes: 1, lsoValidated: 1, alerts: 2 },
        entities: [
          {
            id: "ent-nzuri",
            name: "Nzuri Cuivre & Cobalt SA",
            kind: "PRINCIPAL",
            territory: "Kolwezi, Lualaba",
            pclScore: 92,
            iiacScore: 92,
            lsoClass: "A",
            lsoStatus: "VALIDATED",
          },
          {
            id: "ent-kitoko",
            name: "Kitoko Mining Resources SA",
            kind: "PRINCIPAL",
            territory: "Likasi, Haut-Katanga",
            pclScore: 82,
            iiacScore: 71,
            lsoClass: "B",
            lsoStatus: "CONDITIONAL",
          },
          {
            id: "ent-tshikala",
            name: "Tshikala Services & Maintenance SARL",
            kind: "SME",
            territory: "Kolwezi, Lualaba",
            ivpScore: 84,
            lsoClass: "A",
            lsoStatus: "VALIDATED",
          },
        ],
        alerts: [],
      },
    });
  }
  if (norm.startsWith("/arbitrage/entites")) {
    return NextResponse.json({
      data: [
        {
          id: "ent-nzuri",
          name: "Nzuri Cuivre & Cobalt SA",
          rccm: "CD/KZI/RCCM/19-B-00412",
          kind: "PRINCIPAL",
          sector: "Extraction et hydromÃ©tallurgie cuivre-cobalt",
          territory: "Kolwezi, Lualaba",
          evaluations: [
            { id: "ev-1", gridCode: "PCL", status: "VALIDATED", totalScore: 92, period: "2026" },
            { id: "ev-2", gridCode: "IIAC", status: "VALIDATED", totalScore: 92, period: "2026" },
          ],
        },
        {
          id: "ent-tshikala",
          name: "Tshikala Services & Maintenance SARL",
          rccm: "CD/KZI/RCCM/21-B-00890",
          kind: "SME",
          sector: "Maintenance industrielle & usinage",
          territory: "Kolwezi, Lualaba",
          evaluations: [{ id: "ev-3", gridCode: "IVP", status: "VALIDATED", totalScore: 84, period: "2026" }],
        },
      ],
    });
  }
  if (norm === "/arbitrage/seuils") {
    return NextResponse.json({
      data: {
        active: {
          id: "thresh-01",
          version: "v1.0",
          lsoMinPcl: 70,
          lsoMinIiac: 70,
          lsoMinIac: 65,
          createdAt: "2026-01-15T00:00:00Z",
        },
        history: [],
      },
    });
  }
  if (norm.startsWith("/arbitrage/index/apercu") || norm.startsWith("/arbitrage/index/activation")) {
    return NextResponse.json({
      data: { active: true, publishedCount: 12, entries: [] },
    });
  }
  if (norm.startsWith("/arbitrage") || norm.startsWith("/collecte")) {
    return NextResponse.json({ data: [] });
  }
  if (norm === "/doleances/statistiques") {
    return NextResponse.json({ data: { total: 14, open: 3, inProgress: 4, resolved: 7 } });
  }
  if (norm.startsWith("/doleances")) {
    return NextResponse.json({ data: [] });
  }

  // 5. KYU (Demandeur, Revue, Supervision, Admin)
  if (norm.startsWith("/kyu/demandeur/statut") || norm.startsWith("/kyu/demandeur/dossier")) {
    return NextResponse.json({
      data: {
        id: "kyu-dossier-mock-001",
        status: "VALIDATED",
        required: false,
        submittedAt: "2026-09-10T10:00:00Z",
        validatedAt: "2026-09-12T15:00:00Z",
        pieces: [],
        checklist: [],
      },
    });
  }
  if (norm.startsWith("/kyu/tableau-de-bord")) {
    return NextResponse.json({
      data: { pending: 12, inReview: 5, validated: 148, rejected: 7, daily: [] },
    });
  }
  if (norm.startsWith("/kyu")) {
    return NextResponse.json({ data: [] });
  }

  // 6. Suivi Incubateur & Jurys (/suivi-memoire, /suivi-pme, /suivi-jurys, /jurys)
  if (norm.startsWith("/suivi-memoire/indicateurs") || norm.startsWith("/admin/suivis/indicateurs")) {
    return NextResponse.json({
      data: {
        activeFollowUps: 84,
        conventionsSigned: 76,
        deliverablesSubmitted: 192,
        deliverablesValidated: 142,
        disbursedUsd: 320000,
        overdueCount: 4,
        // Champs FollowUpKpis attendus par /admin/suivi
        running: 84,
        lateDeliverables: 4,
        deliverablesToReview: 12,
        tranchesToPay: 7,
        tranchesToValidate: 9,
        eligibleApplications: 6,
        amounts: [
          { currency: "USD", committed: "504000", paid: "320000", remaining: "184000" },
        ],
        facets: {
          guichets: [
            { value: "GCL-MIN", label: "GCL-MIN — Mines & Métallurgie" },
            { value: "GCL-CEIDA", label: "GCL-CEIDA — Énergies & Numérique" },
          ],
          funders: [
            { value: "FPI", label: "FPI" },
            { value: "IGCL", label: "IGCL" },
          ],
        },
      },
    });
  }
  if (norm.startsWith("/suivi-pme/indicateurs")) {
    return NextResponse.json({
      data: { totalPme: 46, activePlans: 32, attestationsIssued: 18, pendingAttestations: 9, alertsCount: 3 },
    });
  }
  if (norm.startsWith("/suivi-jurys/apercu")) {
    return NextResponse.json({
      data: { totalSessions: 6, upcomingSessions: 2, dossiersToReview: 24, completedDecisions: 41 },
    });
  }
  if (
    norm.startsWith("/suivi-memoire") ||
    norm.startsWith("/suivi-pme") ||
    norm.startsWith("/suivi-jurys") ||
    norm.startsWith("/jurys")
  ) {
    return NextResponse.json({ data: [] });
  }

  // 7. Finance & Gouvernance (/finances)
  const financeResponse = handleFinanceMockRequest(norm, _method, activeProfile);
  if (financeResponse) return financeResponse;
  if (norm === "/finances/contexte") {
    return NextResponse.json({
      data: {
        role: activeProfile.role,
        canConfigure: true,
        canValidate: true,
        canAudit: true,
        budgetTotalUsd: 12500000,
        committedUsd: 4850000,
        disbursedUsd: 2940000,
      },
    });
  }
  if (norm === "/finances/referentiels") {
    return NextResponse.json({ data: { categories: [], accounts: [], guichets: [] } });
  }
  if (norm === "/finances/synchronisation") {
    return NextResponse.json({ data: { status: "OK", lastSyncAt: new Date().toISOString() } });
  }
  if (norm.startsWith("/finances")) {
    return NextResponse.json({ data: [] });
  }

  // 8. Registre de PropriÃ©tÃ© RÃ©elle (/registre)
  if (norm === "/registre/contexte") {
    return NextResponse.json({
      data: { role: activeProfile.role, canValidate: true, canManageAgents: true },
    });
  }
  if (norm === "/registre/tableau-de-bord" || norm === "/registre/statistiques") {
    return NextResponse.json({
      data: {
        totalDeclarations: 64,
        verified: 41,
        pending: 15,
        rejected: 4,
        appealsOpen: 2,
      },
    });
  }
  if (norm.startsWith("/registre")) {
    return NextResponse.json({ data: [] });
  }

  // 9. Sujets, ComitÃ© Technique, DÃ©tenteur, RÃ©serve IngÃ©nieurs, Institution
  if (norm === "/tableau-de-bord/institution/indicateurs") {
    return NextResponse.json({
      data: { guichetsCount: 12, subjectsCount: 464, smesCount: 138, studentsCount: 860 },
    });
  }
  if (norm === "/institution/type") {
    return NextResponse.json({ data: { type: "MINISTERE", verified: true, label: activeProfile.fullName } });
  }
  if (norm === "/detenteur/profil" || norm === "/detenteur/vue-ensemble") {
    return NextResponse.json({
      data: {
        organization: activeProfile.fullName,
        ndaAccepted: true,
        patentsCount: 3,
        matchedProblemsCount: 5,
      },
    });
  }
  if (norm === "/detenteur/accord-confidentialite") {
    return NextResponse.json({ data: { accepted: true, acceptedAt: "2026-09-10T10:00:00Z", version: "2026.1" } });
  }
  if (norm === "/pme/sujets/profil") {
    return NextResponse.json({ data: { declaredCount: 2, maxAllowed: 5, capacities: [] } });
  }
  const routageMatch = norm.match(/^\/sujets-routage\/(etudiant|chercheur|professeur|centre-recherche|guichet|partenaire)/);
  if (routageMatch) {
    const espace = routageMatch[1]!;
    return NextResponse.json({
      data: {
        espace,
        elargi: false,
        regle: "Sujets alignÃ©s sur vos domaines et votre niveau d'Ã©tudes (mode hors-ligne).",
        profil: {
          domaines: [{ value: "mines", label: "Mines & HydromÃ©tallurgie" }],
          niveaux: [{ value: "M2", label: "Master 2" }],
          source: "profil",
          manquants: [],
          ficheHref: "/registration/fiche",
        },
        items: [
          {
            id: "suj-001",
            sujetId: "suj-001",
            code: "GCL-MIN-042",
            titre: "RÃ©cupÃ©ration hydromÃ©tallurgique du cobalt Ã  partir des rejets de Kolwezi",
            recueil: "Recueil 2026 â€” Mines & MÃ©tallurgie",
            filiere: "hydrometallurgie",
            filiereLabel: "HydromÃ©tallurgie",
            guichetCode: "GCL-MIN",
            guichet: { id: "g-min", code: "GCL-MIN", name: "Mines, MÃ©tallurgie & MatÃ©riaux", isSensitive: false },
            province: "Lualaba",
            nature: "PROTOTYPE_PILOTE",
            niveau: "MOYEN",
            apportUsd: 15000,
            porteursCode: "ETU-M2",
            domaines: ["HydromÃ©tallurgie", "GÃ©nie des ProcÃ©dÃ©s"],
            niveauxAdmis: ["M2", "ING5", "DOCTORANT"],
            institutionRequise: false,
            horsLigne: false,
            statut: "PUBLIE",
            statutLabel: "PubliÃ©",
            phase: "FINANCE_OUVERT",
            phaseLabel: "Financement ouvert",
            publie: true,
            score: 92,
            raisons: [
              { code: "domain", label: "Correspondance domaine", points: 50 },
              { code: "level", label: "Niveau Ã©ligible", points: 42 },
            ],
            eligible: true,
            motif: null,
            horsLigneMessage: null,
            trl: "TRL 4",
            actions: {
              candidater: true,
              suivre: true,
              ENCADRER: true,
              PORTER: true,
              CO_PORTER: true,
              ACCUEILLIR_ESSAIS: true,
              CONTRIBUER: true,
            },
            etat: { suivi: false, appuis: [], candidature: null },
          },
          {
            id: "suj-002",
            sujetId: "suj-002",
            code: "GCL-CEIDA-018",
            titre: "Micro-rÃ©seau solaire hybride pour unitÃ© artisanale de transformation agricole",
            recueil: "Recueil 2026 â€” Ã‰nergies & NumÃ©rique",
            filiere: "energie_solaire",
            filiereLabel: "Ã‰nergie Solaire",
            guichetCode: "GCL-CEIDA",
            guichet: { id: "g-ceida", code: "GCL-CEIDA", name: "Ã‰nergie, Ã‰lectrification & NumÃ©rique", isSensitive: false },
            province: "Haut-Katanga",
            nature: "ETUDE",
            niveau: "LEGER",
            apportUsd: 8500,
            porteursCode: "ETU-M2",
            domaines: ["Ã‰nergie", "GÃ©nie Ã‰lectrique"],
            niveauxAdmis: ["LICENCE", "M1", "M2"],
            institutionRequise: false,
            horsLigne: false,
            statut: "PUBLIE",
            statutLabel: "PubliÃ©",
            phase: "VALIDE",
            phaseLabel: "ValidÃ©",
            publie: true,
            score: 81,
            raisons: [{ code: "open", label: "Guichet ouvert", points: 81 }],
            eligible: true,
            motif: null,
            horsLigneMessage: null,
            trl: "TRL 3",
            actions: {
              candidater: true,
              suivre: true,
              ENCADRER: true,
              PORTER: true,
              CO_PORTER: true,
              ACCUEILLIR_ESSAIS: true,
              CONTRIBUER: true,
            },
            etat: { suivi: false, appuis: [], candidature: null },
          },
        ],
        total: 2,
        page: 1,
        pageSize: 24,
        autresNiveaux: [],
        guichets: [
          { value: "GCL-MIN", label: "GCL-MIN â€” Mines & MÃ©tallurgie" },
          { value: "GCL-CEIDA", label: "GCL-CEIDA â€” Ã‰nergies & NumÃ©rique" },
        ],
      },
    });
  }

  if (norm === "/sujets/referentiels") {
    return NextResponse.json({
      data: {
        filieres: [
          { value: "MINES", label: "Mines et Métallurgie" },
          { value: "ENERGIE", label: "Énergie et Numérique" },
        ],
        guichets: [
          { value: "GCL-MIN", label: "GCL-MIN — Mines & Métallurgie", isSensitive: false },
          { value: "GCL-CEIDA", label: "GCL-CEIDA — Énergies & Numérique", isSensitive: false },
        ],
        domaines: [
          { value: "hydrometallurgie", label: "Hydrométallurgie" },
          { value: "energie", label: "Énergie" },
        ],
        niveaux: [
          { value: "M2", label: "Master 2" },
          { value: "DOCTORANT", label: "Doctorat" },
        ],
        natures: [{ value: "APPLIQUE", label: "Recherche appliquée" }],
        porteurs: [{ value: "ETUDIANT", label: "Étudiant / Chercheur" }],
        recueils: [{ value: "RECUEIL_2026", label: "Recueil 2026" }],
        statuts: [
          { value: "PUBLIE", label: "Publié" },
          { value: "BROUILLON", label: "Brouillon" },
          { value: "EN_VALIDATION", label: "En validation" },
        ],
        phases: [{ value: "PHASE_1", label: "Phase 1" }],
        niveauxEtudes: [{ value: "M2", label: "Master 2" }],
        provinces: ["Kinshasa", "Lualaba", "Haut-Katanga"],
        questionnaire: [],
        echeances: [{ value: "2026-12-31", label: "Fin décembre 2026" }],
      },
    });
  }

  if (norm.startsWith("/comite-technique") || norm.startsWith("/sujets") || norm.startsWith("/pme/sujets") || norm.startsWith("/detenteur") || norm.startsWith("/reserve-ingenieurs")) {
    return NextResponse.json({ data: [] });
  }

  // 10. Ã‰coute, Signalements, Particuliers, Parrains, DCL, Documentaire
  if (norm === "/ecoute/espace") {
    return NextResponse.json({
      data: {
        line: {
          phone: "0999 900 057",
          phoneHref: "tel:+243999900057",
          email: "ecoute@generationcontenulocal.cd",
          availability: "du lundi au samedi de 8 h Ã  20 h (24 h/24 sur WhatsApp)",
          danger: "En cas de danger immÃ©diat, contactez les urgences locales ou un proche de confiance.",
          confidentiality: "Ã‰changes strictement confidentiels et cloisonnÃ©s : aucune information n'est transmise Ã  l'administration ou Ã  votre universitÃ©.",
        },
        space: "ETUDIANT",
        canAskAdvice: true,
        requests: [],
        workshops: [
          {
            id: "ws-ecoute-01",
            kind: "WORKSHOP",
            title: "GÃ©rer le stress et la charge de travail du mÃ©moire-projet",
            description: "Atelier animÃ© par les psychologues et assistants sociaux de la cellule d'Ã©coute.",
            startsAt: "2026-12-05T14:00:00Z",
            durationMinutes: 90,
            location: "En ligne (visioconfÃ©rence sÃ©curisÃ©e)",
            capacity: 30,
            status: "OPEN",
            registered: false,
            full: false,
            registeredCount: 12,
          },
        ],
        resources: [],
      },
    });
  }
  if (norm === "/ecoute/statistiques") {
    return NextResponse.json({ data: { openRequests: 4, workshopsCount: 3, counselorsCount: 8 } });
  }
  if (norm === "/signalements/bilan") {
    return NextResponse.json({ data: { total: 6, open: 2, closed: 4 } });
  }
  if (norm === "/particulier/tableau-de-bord" || norm === "/parrain/tableau-de-bord") {
    return NextResponse.json({ data: { activeProjects: 2, mentorships: 3, totalContributionsUsd: 1500 } });
  }
  if (
    norm.startsWith("/ecoute") ||
    norm.startsWith("/signalements") ||
    norm.startsWith("/particulier") ||
    norm.startsWith("/parrain") ||
    norm.startsWith("/dcl") ||
    norm.startsWith("/documentaire")
  ) {
    return NextResponse.json({ data: [] });
  }

  // 12. Fiches d'enregistrement (/fiches-enregistrement, /fiches-enregistrement/:slug)
  if (norm.startsWith("/fiches-enregistrement")) {
    const slugMatch = norm.match(/^\/fiches-enregistrement\/([^/?]+)/);
    if (slugMatch) {
      const slug = slugMatch[1]!;
      const definition = REGISTRATION_FICHES[slug] ?? REGISTRATION_FICHES["etudiant"]!;
      return NextResponse.json({
        data: {
          definition,
          fiche: {
            id: `fiche-mock-${slug}`,
            kind: definition.kind,
            formCode: definition.formCode,
            schemaVersion: definition.version,
            reference: `FE-GCL-${String(definition.kind)}-2026-0042`,
            status: "DRAFT",
            statusLabel: "Brouillon (mode hors-ligne)",
            candidateStatus: slug === "etudiant" ? "ETUDIANT" : null,
            source: null,
            sourcePrecision: null,
            applicationType: "FIRST",
            previousReference: null,
            signatoryName: activeProfile.fullName,
            signatoryFunction: "",
            answers: {},
            linkedAnswers: {
              nom_complet: activeProfile.fullName,
              email: activeProfile.email,
            },
            readonlyFields: [],
            linkedOrigins: [],
            kyuReference: slug === "etudiant" ? "KYU-2026-0042" : null,
            documents: [],
            reusedDocuments: [],
            progress: 35,
            missing: [],
            editable: true,
            canResubmit: false,
            submittedAt: null,
            decision: null,
            parcours: [],
            createdAt: "2026-10-01T10:00:00Z",
            updatedAt: new Date().toISOString(),
          },
        },
      });
    }

    return NextResponse.json({
      data: Object.values(REGISTRATION_FICHES).map((d) => ({
        kind: d.kind,
        slug: d.slug,
        formCode: d.formCode,
        title: d.title,
        status: "DRAFT",
        statusLabel: "Brouillon",
        reference: null,
        progress: 35,
      })),
    });
  }

  // 11. Classeurs numérotés (/classeurs/outils, /classeurs/exemplaires)
  if (norm === "/classeurs/outils") {
    return NextResponse.json({
      data: [
        {
          code: "DTI-PILOTE",
          reference: "GCL-DTI-2026",
          libelle: "Classeur DTI Pilote — Viabilité technico-économique",
          version: "2026.10",
          disponible: true,
        },
      ],
    });
  }
  if (norm === "/classeurs/exemplaires") {
    return NextResponse.json({ data: [] });
  }
  if (norm.startsWith("/classeurs/outils/") && norm.endsWith("/exemplaires") && _method === "POST") {
    return NextResponse.json({
      data: {
        identifiant: "CLS-2026-0001",
        outil: "DTI-PILOTE",
        outilLibelle: "Classeur DTI Pilote — Viabilité technico-économique",
        version: "2026.10",
        type: "TRAVAIL",
        typeLibelle: "Travail",
        statut: "DELIVRE",
        statutLibelle: "Délivré",
        delivreLe: new Date().toISOString(),
        derniereVersion: 1,
        dernierDepotLe: null,
        empreinteStructure: "demo-struct-hash",
        empreinteDonnees: "demo-data-hash",
        urlVerification: "/verifier/classeur/CLS-2026-0001",
        titulaireNom: activeProfile.fullName,
        estTitulaire: true,
        revoqueLe: null,
        motifRevocation: null,
      },
    });
  }
  if (norm.startsWith("/classeurs")) {
    return NextResponse.json({ data: [] });
  }

  // 12. Admin & Listes paginées (/admin/sujets, /admin/classeurs, etc.)
  if (norm.startsWith("/admin/sujets?") || norm === "/admin/sujets") {
    return NextResponse.json({ data: { items: [], total: 0, page: 1, pageSize: 50, parStatut: {} } });
  }
  if (norm.startsWith("/admin/sujets-suivi/synthese")) {
    return NextResponse.json({
      data: {
        synthese: {
          parStatut: [
            { statut: "VALIDE", libelle: "Validé", nombre: 5, part: 42 },
            { statut: "VALIDE_PROGRAMME", libelle: "Validé par le Programme", nombre: 3, part: 25 },
            { statut: "A_VALIDER", libelle: "À valider", nombre: 4, part: 33 },
          ],
          total: 12,
          partValideeProgramme: 67,
          lettresInteret: 5,
          parGuichet: [
            { guichet: "MIN", cahiers: 7, valides: 5, apportEngageUsd: 120000, apportTotalUsd: 160000 },
            { guichet: "CEIDA", cahiers: 5, valides: 3, apportEngageUsd: 60000, apportTotalUsd: 90000 },
          ],
          totauxGuichets: { cahiers: 12, valides: 8, apportEngageUsd: 180000, apportTotalUsd: 250000 },
          sujetsPortesEntreprise: 4,
          participationConvenueUsd: "180 000",
          portefeuilles: [],
        },
      },
    });
  }
  if (norm.startsWith("/admin/sujets-suivi/indicateurs")) {
    return NextResponse.json({
      data: {
        indicateurs: {
          total: 12,
          parStatut: [],
          parPhase: [],
          parStatutSuivi: [],
          parGuichet: [],
          parProvince: [],
          invitations: {
            destinataires: 25,
            aEnvoyer: 2,
            envoyees: 20,
            echecs: 0,
            opposition: 0,
            relances: 3,
            consultees: 14,
            utilisees: 8,
            repondues: 6,
            tauxConsultation: 70,
            tauxReponse: 30,
          },
        },
      },
    });
  }
  if (norm.startsWith("/admin/sujets-suivi")) {
    return NextResponse.json({ data: { items: [], total: 0 } });
  }
  if (norm.startsWith("/admin/sujets-campagnes")) {
    return NextResponse.json({ data: { items: [], total: 0 } });
  }
  if (norm.startsWith("/admin/manifeste/signatures")) {
    return NextResponse.json({ data: { counts: { PENDING: 0, VALIDATED: 12, REJECTED: 0 }, items: [] } });
  }
  if (norm.startsWith("/admin") || norm.startsWith("/actualites") || norm.startsWith("/technologies") || norm.startsWith("/universites")) {
    return NextResponse.json({ data: [] });
  }

  return null;
}

