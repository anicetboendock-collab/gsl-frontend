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
            heading: "Programme Génération Contenu Local",
            title: `Bienvenue dans votre espace ${activeProfile.label}`,
            paragraphs: [
              activeProfile.description,
              "Cet espace fonctionne actuellement avec des données de démonstration fidèles au backend (mode hors-ligne).",
            ],
            itemsIntro: "Dans cet espace, vous pouvez :",
            items: [
              "Consulter vos indicateurs et dossiers en cours",
              "Accéder aux outils de calcul et d'évaluation du Programme",
              "Télécharger ou déposer les pièces officielles",
            ],
            closing: "Ensemble, bâtissons la souveraineté industrielle de la RDC.",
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
      subject: "Encadrement Mémoire-Projet — Lixiviation douce",
      closedReason: "",
      closedAt: null,
      other: {
        id: "prof-ref-01",
        fullName: "Prof. Léonard Mabiala",
        roleLabel: "Professeur référent",
      },
      unreadCount: 1,
      lastMessageAt: new Date().toISOString(),
      lastMessagePreview: "Bonjour, votre note de cadrage a bien été relue.",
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
              body: "Bonjour Professeur, je vous ai transmis la version révisée de la note de cadrage.",
              attachment: null,
              createdAt: new Date(Date.now() - 3600_000).toISOString(),
              readByOther: true,
            },
            {
              id: "msg-02",
              authorId: "prof-ref-01",
              authorName: "Prof. Léonard Mabiala",
              mine: false,
              body: "Bonjour, votre note de cadrage a bien été relue. Nous pouvons passer à la phase d'essais.",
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
  if (norm === "/centres-recherche/mes-centres") {
    return NextResponse.json({
      data: [
        {
          id: "cr-ex-1",
          name: "Centre de recherche d'exemple",
          acronym: "CRE",
          city: "Kinshasa",
          province: "Kinshasa",
          contactEmail: "contact@exemple.cd",
          description: "Centre fictif de démonstration.",
          status: "ACTIVE",
          verifiedAt: "2026-09-01T08:00:00Z",
          createdAt: "2026-09-01T08:00:00Z",
          university: null,
          members: [{ id: "mb-ex-1", userId: activeProfile.id, fullName: activeProfile.fullName, roleLabel: "Responsable" }],
        },
      ],
    });
  }
  if (norm.startsWith("/centres-recherche")) {
    return NextResponse.json({
      data: [
        {
          id: "cr-01",
          name: "CRGM — Centre de Recherches Géologiques et Minières",
          city: "Kinshasa",
          province: "Kinshasa",
          status: "VALIDATED",
        },
        {
          id: "cr-02",
          name: "INERA — Institut National pour l'Étude et la Recherche Agronomiques",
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
        domains: ["Hydrométallurgie", "Minéraux critiques"],
        bio: "Recherche appliquée en valorisation locale.",
      },
    });
  }

  // 4. Arbitrage, Régulateur, Auditeur, Brigade, Collecte, Doléances
  if (norm === "/arbitrage/tableau-de-bord") {
    return NextResponse.json({
      data: { entities: 3, blockedEntities: 0, pendingValidations: 1, openContestations: 0, byClass: { A: 2, B: 1 }, byOutcome: {}, gapAnalysis: [] },
    });
  }
  const entityMatch = norm.match(/^\/arbitrage\/entites(?:\/([^/]+))?$/);
  if (entityMatch) {
    const entity = (id: string, kind: "PRINCIPAL" | "SME", name: string, sector: string) => ({
      id,
      kind,
      name: `${name} (exemple)`,
      rccm: "CD/KZI/RCCM/EXEMPLE",
      nif: "EXEMPLE",
      arspNumber: "",
      sector,
      territory: "Kolwezi, Lualaba",
      ownerId: activeProfile.id,
      isBlocked: false,
      blockedReason: "",
      createdAt: "2026-09-01T08:00:00Z",
      updatedAt: "2026-09-01T08:00:00Z",
    });
    const entities = [
      entity("ent-nzuri", "PRINCIPAL", "Nzuri Cuivre & Cobalt SA", "Extraction et hydrométallurgie cuivre-cobalt"),
      entity("ent-tshikala", "SME", "Tshikala Services & Maintenance SARL", "Maintenance industrielle & usinage"),
    ];
    if (!entityMatch[1]) return NextResponse.json({ data: entities });
    const found = entities.find((e) => e.id === entityMatch[1]) ?? entities[0]!;
    return NextResponse.json({ data: { ...found, beneficialOwners: [], rseDotations: [], evaluations: [], decisions: [] } });
  }
  if (norm === "/arbitrage/seuils") {
    const active = {
      id: "thresh-01",
      version: 1,
      isActive: true,
      classAMin: "80",
      classBMin: "60",
      classCMin: "40",
      iiacRejectBelow: "35",
      iiacClearFrom: "60",
      iacVetoBelow: "40",
      discordanceMinGap: "20",
      lsoWeightPcl: "0.6",
      lsoWeightIac: "0.4",
      rseMaxDelayMonths: 6,
      rseZeroedPclPillar: "",
      note: "Seuils d'exemple (mode hors-ligne), sans valeur officielle",
      createdById: null,
      createdAt: "2026-01-15T00:00:00Z",
    };
    return NextResponse.json({ data: { active, history: [active] } });
  }
  if (norm.startsWith("/arbitrage/index/apercu") || norm.startsWith("/arbitrage/index/activation")) {
    return NextResponse.json({
      data: { active: true, publishedCount: 12, entries: [] },
    });
  }
  if (norm.startsWith("/arbitrage") || norm.startsWith("/collecte")) {
    return NextResponse.json({ data: [] });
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
  if (norm.startsWith("/kyu")) {
    return NextResponse.json({ data: [] });
  }

  // 6. Suivi Incubateur & Jurys (/suivi-memoire, /suivi-pme, /suivi-jurys, /jurys)
  if (norm.startsWith("/admin/suivis/indicateurs")) {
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

  // 8. Registre de Propriété Réelle (/registre)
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

  // 9. Sujets, Comité Technique, Détenteur, Réserve Ingénieurs, Institution
  if (norm === "/institution/type") {
    const buyer = activeProfile.role === "PUBLIC_BUYER";
    return NextResponse.json({
      data: {
        institutionType: buyer ? "ACHETEUR_PUBLIC" : "AUTORITE",
        label: `${activeProfile.fullName} (exemple)`,
        validated: true,
        buyerTools: buyer,
        tools: ["Consultation des indicateurs (exemple)"],
        notice: "Le calculateur TCO est réservé aux acheteurs publics validés.",
      },
    });
  }
  if (norm === "/detenteur/profil") {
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
    // Forme réelle de l'API (NdaStatus) : version en vigueur, acceptation et historique.
    const acceptance = {
      id: "nda-acc-1",
      ndaVersionId: "nda-v1",
      version: 1,
      signatureName: activeProfile.fullName,
      organization: activeProfile.fullName,
      acceptedAt: "2026-09-10T10:00:00Z",
    };
    return NextResponse.json({
      data: {
        current: {
          id: "nda-v1",
          version: 1,
          title: "Accord de confidentialité — Guichet international",
          body: "Texte d'exemple (mode démonstration) : les informations techniques échangées restent confidentielles et ne sont utilisées que pour l'étude de la mise en relation.",
          note: null,
          isCurrent: true,
          createdAt: "2026-08-01T09:00:00Z",
        },
        accepted: true,
        acceptance,
        history: [acceptance],
      },
    });
  }
  if (norm.startsWith("/detenteur") || norm.startsWith("/reserve-ingenieurs")) {
    return NextResponse.json({ data: [] });
  }

  // 10. Écoute, Signalements, Particuliers, Parrains, DCL, Documentaire
  if (norm === "/ecoute/espace") {
    return NextResponse.json({
      data: {
        line: {
          phone: "0999 900 057",
          phoneHref: "tel:+243999900057",
          email: "ecoute@generationcontenulocal.cd",
          availability: "du lundi au samedi de 8 h à 20 h (24 h/24 sur WhatsApp)",
          danger: "En cas de danger immédiat, contactez les urgences locales ou un proche de confiance.",
          confidentiality: "Échanges strictement confidentiels et cloisonnés : aucune information n'est transmise à l'administration ou à votre université.",
        },
        space: "ETUDIANT",
        canAskAdvice: true,
        requests: [],
        workshops: [
          {
            id: "ws-ecoute-01",
            kind: "WORKSHOP",
            title: "Gérer le stress et la charge de travail du mémoire-projet",
            description: "Atelier animé par les psychologues et assistants sociaux de la cellule d'écoute.",
            startsAt: "2026-12-05T14:00:00Z",
            durationMinutes: 90,
            location: "En ligne (visioconférence sécurisée)",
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
  if (norm === "/signalements/bilan") {
    return NextResponse.json({ data: { total: 6, open: 2, closed: 4 } });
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

  // Admin & listes paginées
  if (norm.startsWith("/admin/manifeste/signatures")) {
    return NextResponse.json({ data: { counts: { PENDING: 0, VALIDATED: 12, REJECTED: 0 }, items: [] } });
  }
  if (norm.startsWith("/admin") || norm.startsWith("/actualites") || norm.startsWith("/technologies") || norm.startsWith("/universites")) {
    return NextResponse.json({ data: [] });
  }

  return null;
}

