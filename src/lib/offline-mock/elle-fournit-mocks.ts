import { NextResponse } from "next/server";
import { STATUS_LABELS } from "@/lib/elle-fournit";
import type { MockProfileEntry } from "./profiles";

const EF_SECTORS = [
  { value: "ALIMENTATION", label: "Alimentation et restauration", examples: "Vivres frais, restauration du personnel, eau" },
  { value: "AGRICULTURE", label: "Agriculture et élevage", examples: "Produits agricoles, maraîchage, volaille, poisson" },
  { value: "TEXTILE_EPI", label: "Textile et équipements de protection", examples: "Uniformes, tenues de travail, équipements de protection individuelle" },
  { value: "NETTOYAGE_HYGIENE", label: "Nettoyage, entretien et hygiène", examples: "Nettoyage, gestion des déchets, blanchisserie" },
  { value: "TRANSPORT_LOGISTIQUE", label: "Transport et logistique", examples: "Transport du personnel et des marchandises, entreposage, transit" },
  { value: "BATIMENT_TRAVAUX", label: "Bâtiment et travaux", examples: "Petits travaux, menuiserie, matériaux" },
  { value: "FOURNITURES_EQUIPEMENTS", label: "Fournitures et équipements", examples: "Fournitures de bureau, quincaillerie, pièces, matériel électrique" },
  { value: "INDUSTRIE_TRANSFORMATION", label: "Industrie et transformation", examples: "Pièces usinées, produits transformés, emballages" },
  { value: "SANTE", label: "Santé", examples: "Médicaments, consommables, santé au travail" },
  { value: "SERVICES_ENTREPRISES", label: "Services aux entreprises", examples: "Numérique, comptabilité, communication, événementiel, traduction, formation" },
  { value: "ENERGIE_ENVIRONNEMENT", label: "Énergie et environnement", examples: "Solaire, maintenance électrique, reboisement, suivi environnemental" },
];

export function handleElleFournitMockRequest(
  norm: string,
  method: string,
  activeProfile: MockProfileEntry,
  bodyText?: string,
): NextResponse | null {
  // 1. Formulaire de candidature en ligne (/elle-fournit/2027)
  if (norm === "/elle-fournit/2027" && method === "GET") {
    const isCoop = activeProfile.id === "mock-elle-fournit-2";
    const isCatB = activeProfile.id === "mock-elle-fournit-3";
    return NextResponse.json({
      data: {
        campaign: "2027",
        title: "Bootcamp Elle Fournit 2027",
        window: {
          phase: "OPEN",
          isOpen: true,
          forced: false,
          opensAt: "2026-11-20T00:00:00+01:00",
          closesAt: "2027-02-05T23:59:59+01:00",
          opensLabel: "20 novembre 2026",
          closesLabel: "5 février 2027 à 23 h 59 (heure de Kinshasa)",
          resultsLabel: "février 2027",
        },
        account: {
          fullName: activeProfile.fullName,
          email: activeProfile.email,
          phone: "+243 829 990 005",
        },
        catalog: {
          categories: [
            {
              value: "A",
              label: "Catégorie A — Entreprise de femmes",
              description: "Entreprise de droit congolais détenue à ≥ 51 % par une ou plusieurs femmes, qui la dirigent et la contrôlent de manière indépendante (coopératives incluses).",
            },
            {
              value: "B",
              label: "Catégorie B — Jeune entrepreneure (18 à 35 ans)",
              description: "Femme âgée de 18 à 35 ans au 8 mars 2027 portant une entreprise ou un projet d'entreprise de fourniture ou de sous-traitance.",
            },
          ],
          editions: [
            { value: "KOLWEZI", label: "Kolwezi (Lualaba) — 8 au 12 mars 2027" },
            { value: "KINSHASA", label: "Kinshasa — 29 au 31 mars 2027" },
            { value: "LES_DEUX", label: "Kolwezi et Kinshasa" },
          ],
          sectors: EF_SECTORS,
          slots: [
            { code: "RCCM", label: "Registre du commerce (RCCM)", sensitive: false, requiredAlways: false, requiredCategoryA: true, requiredCategoryAIfStaff: false, engageable: true, engagementText: "Je m'engage à l'obtenir avec la clinique de conformité" },
            { code: "NIF", label: "Numéro d'impôt (NIF)", sensitive: false, requiredAlways: false, requiredCategoryA: true, requiredCategoryAIfStaff: false, engageable: true, engagementText: "Je m'engage à l'obtenir avec la clinique de conformité" },
            { code: "CNSS", label: "Affiliation CNSS", sensitive: false, requiredAlways: false, requiredCategoryA: false, requiredCategoryAIfStaff: true, engageable: true, engagementText: "Je m'engage à l'obtenir avec la clinique de conformité" },
            { code: "ARSP", label: "Attestation d'enregistrement ARSP", sensitive: false, requiredAlways: false, requiredCategoryA: true, requiredCategoryAIfStaff: false, engageable: true, engagementText: "Je m'engage à l'obtenir avec la clinique de conformité" },
            { code: "QUITUS", label: "Quitus fiscal", sensitive: false, requiredAlways: false, requiredCategoryA: false, requiredCategoryAIfStaff: false, engageable: true, engagementText: "Je m'engage à l'obtenir avec la clinique de conformité" },
            { code: "ID_CARD", label: "Pièce d'identité de la dirigeante", sensitive: true, requiredAlways: true, requiredCategoryA: true, requiredCategoryAIfStaff: false, engageable: false, engagementText: "" },
          ],
          maxFilesPerSlot: 2,
          maxPieceBytes: 10 * 1024 * 1024,
          allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
          ageReferenceDate: "2027-03-08",
          ageReferenceLabel: "8 mars 2027",
          declarationProprieteHref: "/elle-fournit-espace/candidature",
          statuses: [
            { value: "DRAFT", label: "Brouillon" },
            { value: "SUBMITTED", label: "Soumise" },
            { value: "INCOMPLETE", label: "Incomplète" },
            { value: "ELIGIBLE", label: "Éligible" },
            { value: "DIAGNOSED", label: "Diagnostiquée" },
            { value: "SELECTED", label: "Sélectionnée" },
            { value: "WAITLIST", label: "Liste d’attente" },
            { value: "NOT_RETAINED", label: "Non retenue" },
            { value: "EXCLUDED", label: "Exclue" },
          ],
        },
        application: {
          id: "ef-app-2027-001",
          campaign: "2027",
          status: isCatB ? "ELIGIBLE" : isCoop ? "DIAGNOSED" : "SELECTED",
          statusLabel: isCatB ? "Éligible" : isCoop ? "Diagnostiquée" : "Sélectionnée",
          editable: true,
          reference: isCatB ? "EF27-000218" : isCoop ? "EF27-000189" : "EF27-000142",
          category: isCatB ? "B" : "A",
          edition: isCatB ? "KINSHASA" : "KOLWEZI",
          answers: {
            companyName: activeProfile.fullName.split("—")[1]?.trim() ?? "Katanga Protective Gear SARL",
            sector: isCatB ? "ALIMENTATION" : isCoop ? "TRANSPORT_LOGISTIQUE" : "TEXTILE_EPI",
            province: isCatB ? "Kinshasa" : "Lualaba",
            city: isCatB ? "Kinshasa" : isCoop ? "Fungurume" : "Kolwezi",
            womenCapitalPct: isCatB ? 100 : 80,
            zeroChildLabor: true,
          },
          pieces: [],
          issues: [],
          submittedAt: "2026-11-24T14:30:00Z",
          updatedAt: new Date().toISOString(),
        },
      },
    });
  }

  if (norm.startsWith("/elle-fournit/2027")) {
    let parsed: Record<string, unknown> = {};
    try {
      if (bodyText) parsed = JSON.parse(bodyText);
    } catch {
      // ignore
    }
    return NextResponse.json({
      data: {
        id: "ef-app-2027-001",
        campaign: "2027",
        status: norm.endsWith("/soumettre") ? "SUBMITTED" : "DRAFT",
        statusLabel: norm.endsWith("/soumettre") ? "Soumise" : "Brouillon",
        editable: true,
        reference: "EF27-000142",
        category: (parsed.category as string) ?? "A",
        edition: (parsed.edition as string) ?? "KOLWEZI",
        answers: parsed,
        pieces: [],
        issues: [],
        submittedAt: norm.endsWith("/soumettre") ? new Date().toISOString() : null,
        updatedAt: new Date().toISOString(),
      },
    });
  }

  // 2. Comité de sélection & back-office Elle Fournit (/comite/elle-fournit/2027/candidatures)
  if (norm.startsWith("/comite/elle-fournit/2027/candidatures")) {
    return NextResponse.json({
      data: {
        campaign: "2027",
        title: "Bootcamp Elle Fournit 2027",
        window: {
          phase: "OPEN",
          isOpen: true,
          forced: false,
          opensAt: "2026-11-20T00:00:00+01:00",
          closesAt: "2027-02-05T23:59:59+01:00",
          opensLabel: "20 novembre 2026",
          closesLabel: "5 février 2027 à 23 h 59 (heure de Kinshasa)",
          resultsLabel: "février 2027",
        },
        canSeeSensitive: false,
        statuses: Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })),
        counts: {
          submitted: 38,
          drafts: 14,
          categoryA: 20,
          categoryB: 18,
          kolwezi: 22,
          kinshasa: 16,
          lesDeux: 4,
          byStatus: { SUBMITTED: 20, DIAGNOSED: 8, ELIGIBLE: 6, SELECTED: 4 },
          byCategorySite: [
            { category: "A", kolwezi: 12, kinshasa: 6, lesDeux: 2, total: 20 },
            { category: "B", kolwezi: 10, kinshasa: 10, lesDeux: 2, total: 18 },
          ],
          inclusion: { riveraine: 9, cooperativeMiniere: 5, zoneRurale: 11 },
        },
        items: [
          {
            id: "ef-app-2027-001",
            reference: "EF27-000142",
            status: "SELECTED",
            statusLabel: "Sélectionnée",
            category: "A",
            edition: "KOLWEZI",
            leaderName: "Chantal Kabange",
            companyName: "Katanga Protective Gear SARL",
            province: "Lualaba",
            sector: "TEXTILE_EPI",
            sectorLabel: "Textile et équipements de protection",
            inclusion: ["Femme riveraine (site minier)"],
            engagements: ["Zéro travail des enfants"],
            submittedAt: "2026-11-24T14:30:00Z",
            piecesCount: 5,
            possibleDuplicate: false,
          },
          {
            id: "ef-app-2027-002",
            reference: "EF27-000189",
            status: "DIAGNOSED",
            statusLabel: "Diagnostiquée",
            category: "A",
            edition: "KOLWEZI",
            leaderName: "Mireille Ngalula",
            companyName: "Coopérative Femmes de Fungurume",
            province: "Lualaba",
            sector: "TRANSPORT_LOGISTIQUE",
            sectorLabel: "Transport et logistique",
            inclusion: ["Coopérative minière artisanale", "Femme riveraine"],
            engagements: ["Zéro travail des enfants"],
            submittedAt: "2026-11-26T09:15:00Z",
            piecesCount: 4,
            possibleDuplicate: false,
          },
          {
            id: "ef-app-2027-003",
            reference: "EF27-000218",
            status: "ELIGIBLE",
            statusLabel: "Éligible",
            category: "B",
            edition: "KINSHASA",
            leaderName: "Clarisse Mwamba",
            companyName: "Kivu & Kin Agro-Services",
            province: "Kinshasa",
            sector: "ALIMENTATION",
            sectorLabel: "Alimentation et restauration",
            inclusion: ["Jeune entrepreneure (26 ans)"],
            engagements: ["Zéro travail des enfants"],
            submittedAt: "2026-11-27T11:00:00Z",
            piecesCount: 3,
            possibleDuplicate: false,
          },
        ],
      },
    });
  }

  // 3. Espace Participante Elle Fournit (/elle-fournit-espace/*)
  if (norm.startsWith("/elle-fournit-espace")) {
    return NextResponse.json({
      data: {
        success: true,
        profile: activeProfile.fullName,
        reference: activeProfile.id === "mock-elle-fournit-3" ? "EF27-000218" : activeProfile.id === "mock-elle-fournit-2" ? "EF27-000189" : "EF27-000142",
        updatedAt: new Date().toISOString(),
      },
    });
  }

  return null;
}
