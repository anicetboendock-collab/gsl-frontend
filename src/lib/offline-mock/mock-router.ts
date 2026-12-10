import { NextResponse, type NextRequest } from "next/server";
import {
  findMockProfile,
  findMockProfileByEmail,
  buildMockSessionUser,
  type MockProfileEntry,
} from "./profiles";
import { MOCK_PROFILE_COOKIE_NAME } from "./backend-probe";
import { handleTcoMockRequest } from "./tco-handler";
import { handleDashboardMockRequest } from "./dashboard-mocks";
import { handleElleFournitMockRequest } from "./elle-fournit-mocks";
import { dclMockData } from "./dcl-mocks";
import { MOCK_PROBLEMS } from "./problems-mocks";
import { hasNoOfflineData, unavailableBody } from "./unavailable";
import { isSujetsPath, sujetsClosedBody } from "./sujets-closed";

export function getSelectedMockProfile(req: NextRequest): MockProfileEntry {
  const cookieVal = req.cookies.get(MOCK_PROFILE_COOKIE_NAME)?.value;
  return findMockProfile(cookieVal);
}

/**
 * Genere des reponses fideles au backend pour `/api/v1/*` lorsque Django est eteint.
 */
export function handleMockApiRequest(
  pathname: string,
  method: string,
  req: NextRequest,
  activeProfile: MockProfileEntry,
  bodyText?: string,
): NextResponse {
  const norm = pathname.replace(/^\/api\/v1/, "");

  const query = req.nextUrl?.searchParams ?? new URLSearchParams();

  // Module Sujets fermé : même réponse que l'API quand SUJETS_ENABLED est faux.
  if (isSujetsPath(norm)) return NextResponse.json(sujetsClosedBody, { status: 404 });

  if (method === "GET" && hasNoOfflineData(norm)) return NextResponse.json(unavailableBody, { status: 503 });

  // Foi et Prospérité : lectures `/dcl/*` (données d'exemple) ; une route inconnue répond « introuvable ».
  if (norm.startsWith("/dcl/") && method === "GET") {
    const data = dclMockData(norm, query, activeProfile.role, activeProfile.fullName);
    return data === null
      ? NextResponse.json({ error: { code: "NOT_FOUND", message: "Donnée non disponible en mode hors ligne." } }, { status: 404 })
      : NextResponse.json({ data });
  }

  // Health
  if (norm === "/health") {
    return NextResponse.json({
      status: "degraded",
      mode: "offline_mock",
      message: "Backend Django hors-ligne. Mode démonstration simulé actif.",
      timestamp: new Date().toISOString(),
    });
  }

  // Anti-robot ALTCHA
  if (norm === "/anti-robot/defi") {
    return NextResponse.json({
      algorithm: "SHA-256",
      challenge: "mock-altcha-challenge-0123456789abcdef",
      salt: "mock-salt-1234567890",
      signature: "mock-altcha-signature",
    });
  }

  // Session courante (/auth/me)
  if (norm === "/auth/me") {
    const user = buildMockSessionUser(activeProfile);
    return NextResponse.json({ data: user });
  }

  // Connexion (/auth/login)
  if (norm === "/auth/login" && method === "POST") {
    let email: string | undefined;
    try {
      if (bodyText) {
        const parsed = JSON.parse(bodyText);
        email = parsed.email;
      }
    } catch {}

    const matched = findMockProfileByEmail(email) ?? activeProfile;
    const user = buildMockSessionUser(matched);

    const res = NextResponse.json({
      data: user,
      message: `Connexion réussie (mode hors-ligne : profil ${matched.label})`,
    });

    res.cookies.set(MOCK_PROFILE_COOKIE_NAME, matched.id, {
      path: "/",
      maxAge: 86400 * 7,
      sameSite: "lax",
    });

    return res;
  }

  // Deconnexion (/auth/logout)
  if (norm === "/auth/logout") {
    const res = NextResponse.json({ data: { success: true } });
    return res;
  }

  // Switch de profil direct via API
  if (norm === "/auth/switch-profile" && method === "POST") {
    let roleOrId: string | undefined;
    try {
      if (bodyText) {
        const parsed = JSON.parse(bodyText);
        roleOrId = parsed.role || parsed.id;
      }
    } catch {}

    const matched = roleOrId ? findMockProfile(roleOrId) : activeProfile;
    const user = buildMockSessionUser(matched);

    const res = NextResponse.json({
      data: user,
      message: `Profil basculé vers ${matched.label}`,
    });

    res.cookies.set(MOCK_PROFILE_COOKIE_NAME, matched.id, {
      path: "/",
      maxAge: 86400 * 7,
      sameSite: "lax",
    });

    return res;
  }

  // Politiques (PolicyGate)
  if (norm === "/politiques/acceptation") {
    if (method === "POST") {
      return NextResponse.json({
        data: {
          required: false,
          engagementText: "Acte d'engagement individuel accepté.",
          policies: [],
        },
      });
    }
    return NextResponse.json({
      data: {
        required: false,
        engagementText: "Acceptation validée.",
        policies: [
          {
            code: "GCL-POL-COR-2026-05",
            version: "1.0",
            title: "Politique anticorruption",
            href: "/politiques",
            acceptedAt: "2026-09-01T08:00:00Z",
          },
          {
            code: "GCL-POL-ETH-2026-02",
            version: "1.0",
            title: "Politique de tolérance zéro",
            href: "/politiques",
            acceptedAt: "2026-09-01T08:00:00Z",
          },
        ],
      },
    });
  }

  // Notifications
  if (norm.startsWith("/notifications")) {
    if (norm.endsWith("/read")) {
      return NextResponse.json({ data: { success: true } });
    }
    return NextResponse.json({
      data: [
        {
          id: "notif-01",
          title: "Bienvenue sur la plateforme GCL",
          body: `Votre espace ${activeProfile.label} est prêt en mode hors-ligne.`,
          isRead: false,
          createdAt: new Date().toISOString(),
        },
        {
          id: "notif-02",
          title: "Rappel jalons & calendrier 2026",
          body: "Consultez les dates clés et les publications du Programme.",
          isRead: true,
          createdAt: new Date(Date.now() - 86400000).toISOString(),
        },
      ],
      unreadCount: 1,
    });
  }

  // Tableaux de bord / Welcome panels
  if (norm.startsWith("/dashboards/welcome")) {
    return NextResponse.json({
      data: {
        title: `Espace ${activeProfile.label}`,
        subtitle: "Bienvenue sur la plateforme Génération Contenu Local.",
        guideUrl: "/docs/user-guide",
        actions: [
          { label: "Consulter mes documents", href: "/documentaire" },
          { label: "Suivi des activités", href: activeProfile.dashboardPath },
        ],
      },
    });
  }

  // Arbitrage / IVP / PCL / IIAC / Entities
  if (norm.startsWith("/arbitrage/entities/me") || norm.startsWith("/arbitrage/entities")) {
    const isPme = activeProfile.role === "SME";
    const isPrincipal = activeProfile.role === "PRINCIPAL";

    return NextResponse.json({
      data: {
        id: "ent-mock-001",
        name: isPrincipal ? "Nzuri Cuivre & Cobalt SA" : "Tshikala Services & Maintenance SARL",
        rccm: isPrincipal ? "CD/KZI/RCCM/19-B-00412" : "CD/KZI/RCCM/21-B-00890",
        nif: "A1900412N",
        arspNumber: "ARSP/DO/2026/0112",
        sector: "Industrie minière et transformation locale",
        territory: "Kolwezi, Lualaba",
        kind: isPrincipal ? "PRINCIPAL" : "SME",
        status: "ACTIVE",
        evaluations: [
          {
            id: "eval-01",
            gridCode: isPrincipal ? "PCL" : "IVP",
            status: "VALIDATED",
            totalScore: isPrincipal ? 92 : 84,
            period: "2026",
            createdAt: "2026-06-15T09:00:00Z",
          },
          {
            id: "eval-02",
            gridCode: isPrincipal ? "IIAC" : "IVP",
            status: "VALIDATED",
            totalScore: isPrincipal ? 92 : 78,
            period: "2025",
            createdAt: "2025-11-20T10:00:00Z",
          },
        ],
        summary: {
          ivpScore: isPme ? 84 : null,
          pclScore: isPrincipal ? 92 : null,
          iiacScore: isPrincipal ? 92 : null,
          lsoClass: "A",
          lsoStatus: "VALIDATED",
        },
      },
    });
  }

  if (norm.startsWith("/arbitrage/grids")) {
    return NextResponse.json({
      data: {
        code: "IVP",
        name: "Indice de Valeur Partagée",
        version: "1.0",
        pillars: [
          { code: "P1", name: "Approvisionnement local", weight: 30 },
          { code: "P2", name: "Emploi & compétences nationales", weight: 25 },
          { code: "P3", name: "Transfert technologique", weight: 25 },
          { code: "P4", name: "RSE & investissements communautaires", weight: 20 },
        ],
      },
    });
  }

  // Reporting KPI (Dashboard Admin)
  if (norm === "/reporting/kpi") {
    return NextResponse.json({
      data: {
        pipeline: {
          applicationsReceived: 1420,
          applicationsValidated: 860,
          projectsSubmitted: 420,
          projectsValidated: 295,
        },
        entrepreneurship: {
          smesCreated: 138,
          jobsCreated: 1240,
        },
        finance: {
          fundingApproved: 3750000,
        },
        impact: {
          projectsFunded: 180,
        },
        byGuichet: [
          { guichet: { id: "g1", code: "GCL-CEIDA", name: "Énergies & Numérique" }, projectsCount: 78 },
          { guichet: { id: "g2", code: "GCL-MIN", name: "Mines & Métallurgie" }, projectsCount: 112 },
          { guichet: { id: "g3", code: "GCL-AGRO", name: "Agro-industrie" }, projectsCount: 65 },
          { guichet: { id: "g4", code: "GCL-BTP", name: "Infrastructures & BTP" }, projectsCount: 40 },
        ],
      },
    });
  }

  // Matching explicable (candidats et professeurs)
  if (norm.startsWith("/matching/recommandations")) {
    return NextResponse.json({
      data: {
        profile: {
          domains: {
            principal: "hydrometallurgie",
            principalLabel: "Hydrométallurgie & Génie des Procédés",
            others: ["chimie_industrielle", "environnement_minier"],
            othersLabels: ["Chimie Industrielle", "Environnement Minier"],
            source: "profil",
          },
          university: "Université de Kinshasa (UNIKIN)",
          filiere: "Faculté Polytechnique",
          level: "Master 2",
          missing: [],
          ficheHref: "/registration/fiche",
        },
        referents: [
          {
            id: "prof-ref-01",
            fullName: "Prof. Léonard Mabiala",
            title: "Professeur Ordinaire",
            organization: "Université de Kinshasa",
            domains: ["Hydrométallurgie", "Génie des Procédés"],
            capacity: 5,
            capacityDeclared: true,
            currentLoad: 2,
            score: 95,
            reasons: [
              { code: "same_univ", label: "Même université (UNIKIN)", points: 40 },
              { code: "domain_match", label: "Affinité thématique directe", points: 35 },
              { code: "available", label: "Capacité d'encadrement disponible", points: 20 },
            ],
          },
        ],
        professors: [
          {
            id: "prof-sug-02",
            fullName: "Prof. Odon Kabeya",
            title: "Professeur Ordinaire",
            organization: "Université de Lubumbashi",
            domains: ["Génie Minier", "Mécanique des Roches"],
            capacity: 6,
            capacityDeclared: true,
            currentLoad: 3,
            score: 82,
            reasons: [
              { code: "domain_match", label: "Affinité secteur minier", points: 50 },
              { code: "available", label: "Places disponibles", points: 32 },
            ],
          },
        ],
        problems: [
          {
            id: "prob-sug-01",
            title: "Traitement et valorisation des rejets cupro-cobaltifères par hydrométallurgie douce",
            isAnonymous: false,
            company: { name: "Nzuri Cuivre & Cobalt SA" },
            guichet: { id: "g-min", code: "GCL-MIN", name: "Mines et Métallurgie" },
            deadline: "2026-12-31",
            requiredSkills: ["Hydrométallurgie", "Lixiviation", "Chimie minérale"],
            score: 94,
            reasons: [
              { code: "direct_match", label: "Correspondance exacte avec votre spécialité", points: 60 },
              { code: "guichet_active", label: "Guichet prioritaire ouvert", points: 34 },
            ],
          },
        ],
        guichets: [
          {
            id: "g-min",
            code: "GCL-MIN",
            name: "Mines, Métallurgie & Matériaux",
            slug: "gcl-min",
            callStatus: "OPEN",
            domains: ["Hydrométallurgie", "Mines"],
            score: 96,
            reasons: [
              { code: "filiere_match", label: "Guichet naturel de votre filière", points: 60 },
              { code: "open_call", label: "Appel à mémoires ouvert", points: 36 },
            ],
          },
          {
            id: "g-ceida",
            code: "GCL-CEIDA",
            name: "Énergie, Électrification & Numérique",
            slug: "gcl-ceida",
            callStatus: "OPEN",
            domains: ["Énergie", "Automatisme"],
            score: 75,
            reasons: [{ code: "complementary", label: "Domaine complémentaire", points: 75 }],
          },
        ],
        method: "Algorithme d'appariement multicritère GCL (score sur 100)",
      },
    });
  }

  if (norm.startsWith("/matching/professeur")) {
    return NextResponse.json({
      data: {
        profile: {
          domains: {
            principal: "hydrometallurgie",
            principalLabel: "Hydrométallurgie",
            others: [],
            othersLabels: [],
            source: "profil",
          },
          capacity: 5,
          capacityDeclared: true,
          currentLoad: 2,
          missing: [],
          ficheHref: "/registration/fiche",
        },
        students: [
          {
            id: "cand-stu-01",
            fullName: "Grace Kalala Mukendi",
            profileType: "STUDENT",
            university: "Université de Kinshasa",
            filiere: "Faculté Polytechnique",
            level: "Master 2",
            domains: ["Hydrométallurgie"],
            target: "Mémoire-projet valorisation rejets",
            interestSent: false,
            score: 95,
            reasons: [
              { code: "same_univ", label: "Étudiante de votre faculté", points: 50 },
              { code: "domain_match", label: "Sujet aligné sur vos recherches", points: 45 },
            ],
          },
        ],
        problems: [],
        method: "Appariement basé sur votre fiche encadreur et vos domaines de spécialité",
      },
    });
  }

  // Calculateurs TCO & Viabilité (schémas et résultats exacts du moteur Python backend)
  const tcoResponse = handleTcoMockRequest(norm, method, activeProfile, bodyText, query);
  if (tcoResponse) return tcoResponse;

  // Candidatures (liste et détail)
  if (norm.startsWith("/candidatures")) {
    const mockCandidatures = [
      {
        id: "cand-01",
        guichetId: "g-min",
        title: "Optimisation de l'extraction par lixiviation acide douce",
        motivation: "Contribuer à la réduction des pertes de cobalt dans les rejets miniers du Lualaba.",
        formData: {},
        status: "VALIDATED",
        score: 88,
        decisionComment: "Dossier solide, problématique industrielle prioritaire.",
        guichet: { id: "g-min", code: "GCL-MIN", name: "Mines et Métallurgie", slug: "gcl-min" },
        problem: { id: "prob-01", title: "Traitement et valorisation des boues résiduelles de cobalt", company: { name: "Nzuri Cuivre & Cobalt SA" } },
        user: { id: "mock-student-1", fullName: "Grace Kalala Mukendi", email: "grace.kalala@etu.unikin.ac.cd" },
        student: { fullName: "Grace Kalala Mukendi", university: "UNIKIN" },
        submittedAt: "2026-03-10T14:30:00Z",
        createdAt: "2026-03-01T09:00:00Z",
      },
      {
        id: "cand-02",
        guichetId: "g-ceida",
        title: "Micro-centrale hydroélectrique à turbine Kaplan locale",
        motivation: "Electrification rurale décentralisée par fabrication locale de turbines.",
        formData: {},
        status: "SUBMITTED",
        score: null,
        decisionComment: null,
        guichet: { id: "g-ceida", code: "GCL-CEIDA", name: "Énergies & Numérique", slug: "gcl-ceida" },
        problem: null,
        user: { id: "mock-student-2", fullName: "Alain Mutombo", email: "alain.mutombo@etu.unilu.ac.cd" },
        student: { fullName: "Alain Mutombo", university: "UNILU" },
        submittedAt: "2026-04-02T11:00:00Z",
        createdAt: "2026-03-25T10:00:00Z",
      },
    ];
    const candDetailMatch = norm.match(/^\/candidatures\/([^/]+)$/);
    if (candDetailMatch) {
      const found = mockCandidatures.find((c) => c.id === candDetailMatch[1]) ?? mockCandidatures[0]!;
      return NextResponse.json({ data: found });
    }
    return NextResponse.json({ data: mockCandidatures });
  }

  // Problématiques (liste et détail)
  if (norm.startsWith("/problematiques")) {
    const probDetailMatch = norm.match(/^\/problematiques\/([^/]+)$/);
    if (probDetailMatch) {
      const found = MOCK_PROBLEMS.find((p) => p.id === probDetailMatch[1]) ?? MOCK_PROBLEMS[0]!;
      return NextResponse.json({ data: found });
    }
    return NextResponse.json({ data: MOCK_PROBLEMS });
  }

  // Guichets
  if (norm.startsWith("/guichets")) {
    const guichets = [
        {
          id: "g-ceida",
          code: "GCL-CEIDA",
          slug: "gcl-ceida",
          name: "Énergie, Électrification & Numérique",
          description: "Développement des solutions locales d'énergie et systèmes informatiques.",
          callStatus: "OPEN",
          _count: { applications: 120, projects: 45, problems: 18 },
        },
        {
          id: "g-min",
          code: "GCL-MIN",
          slug: "gcl-min",
          name: "Mines, Métallurgie & Matériaux",
          description: "Valorisation locale des minerais stratégiques et sous-traitance industrielle.",
          callStatus: "OPEN",
          _count: { applications: 240, projects: 88, problems: 34 },
        },
        {
          id: "g-agro",
          code: "GCL-AGRO",
          slug: "gcl-agro",
          name: "Agro-industrie & Sécurité Alimentaire",
          description: "Transformation des filières agricoles locales et chaînes de valeur.",
          callStatus: "OPEN",
          _count: { applications: 95, projects: 32, problems: 12 },
        },
    ];
    const wanted = norm.split("/")[2];
    if (!wanted) return NextResponse.json({ data: guichets });
    const found = guichets.find((g) => g.id === wanted || g.slug === wanted);
    return found
      ? NextResponse.json({ data: { ...found, subGuichets: [], resources: [], problems: [] } })
      : NextResponse.json(unavailableBody, { status: 503 });
  }

  // Registre de la propriété réelle (Partie F)
  if (norm.startsWith("/propriete-reelle") || norm.startsWith("/registre")) {
    return NextResponse.json({
      data: {
        id: "rpr-mock-001",
        declarationNumber: "GCL-RPR-2026-00412",
        status: "VERIFIEE",
        companyName: "Tshikala Services & Maintenance SARL",
        nextDeadline: "2027-03-31",
        owners: [
          {
            fullName: "Jean-Baptiste Kalenga Mukendi",
            nationality: "RD Congo",
            sharePercent: 51,
            isPep: false,
            isResident: true,
          },
          {
            fullName: "Sarah Otieno",
            nationality: "Kenya",
            sharePercent: 29,
            isPep: false,
            isResident: false,
          },
        ],
      },
    });
  }

  // Suivi des boursiers & livrables
  if (norm.startsWith("/followup")) {
    return NextResponse.json({
      data: {
        convention: {
          id: "conv-001",
          status: "SIGNEE",
          montantTotalUsd: 6000,
          tranches: [
            { numero: 1, label: "Note de cadrage & TDR", montantUsd: 1500, status: "DECAISSE" },
            { numero: 2, label: "Essais expérimentaux & prototype", montantUsd: 2500, status: "VALIDE" },
            { numero: 3, label: "Soutenance & mémoire final", montantUsd: 2000, status: "EN_ATTENTE" },
          ],
        },
        kpis: {
          dossiersActifs: 84,
          tranchesValidees: 142,
          montantDecaisseUsd: 320000,
        },
      },
    });
  }

  // Documents du Programme : forme réelle de l'API (`code`, `available`, `href`…) ; aucun fichier en démonstration.
  if (norm === "/documents-du-programme" && method === "GET") {
    return NextResponse.json({
      data: [
        { code: "GCL-COT-2026-01", title: "Cadre d'Orientation Technique GCL 2026", description: "Document d'exemple : le fichier n'est pas disponible en démonstration.", version: "2.0", available: false, href: null, fileName: null, sizeBytes: null, updatedAt: null },
        { code: "GCL-IVP-2026-03", title: "Guide de l'Indice de Valeur Partagée (IVP)", description: "Document d'exemple : le fichier n'est pas disponible en démonstration.", version: "1.2", available: false, href: null, fileName: null, sizeBytes: null, updatedAt: null },
      ],
    });
  }

  // Documents
  if (norm.startsWith("/documents") || norm.startsWith("/gestion-documentaire")) {
    return NextResponse.json({
      data: [
        {
          id: "doc-01",
          title: "Cadre d'Orientation Technique GCL 2026",
          reference: "GCL-COT-2026-01",
          status: "OFFICIEL",
          version: "2.0",
          downloadUrl: "#",
        },
        {
          id: "doc-02",
          title: "Guide de l'Indice de Valeur Partagée (IVP)",
          reference: "GCL-IVP-2026-03",
          status: "OFFICIEL",
          version: "1.2",
          downloadUrl: "#",
        },
      ],
    });
  }

  // Elle Fournit 2027 (candidatures, comite, espace participante)
  const elleFournitResponse = handleElleFournitMockRequest(norm, method, activeProfile, bodyText);
  if (elleFournitResponse) return elleFournitResponse;

  // Tableaux de bord par profil (accueil, outils, arbitrage, KYU, suivi, finances, RPR, etc.)
  const dashboardResponse = handleDashboardMockRequest(norm, method, activeProfile);
  if (dashboardResponse) return dashboardResponse;

  // Lecture sans données de démonstration : « indisponible » plutôt qu'un objet qui n'a pas la forme attendue.
  if (method === "GET") return NextResponse.json(unavailableBody, { status: 503 });

  // Écritures : accusé de réception fictif.
  return NextResponse.json({
    data: {
      success: true,
      message: "Données fictives de démonstration (mode hors-ligne actif).",
      profile: activeProfile.role,
      path: norm,
    },
  });
}
