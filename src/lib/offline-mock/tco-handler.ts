import { NextResponse } from "next/server";
import tcoBundlesRaw from "./tco-bundles.json";
import type { MockProfileEntry } from "./profiles";

interface TcoBundleEntry {
  form: {
    tool: string;
    tab: string;
    schema: Record<string, unknown>;
    blank: Record<string, unknown>;
    examples: Record<string, Record<string, unknown>>;
    financesDefault: Record<string, unknown>;
    paramsVersion: number;
  };
  calcs: Record<
    string,
    {
      results: Record<string, unknown>;
      rows: unknown[][];
      report: unknown[];
    }
  >;
}

const TCO_BUNDLES = tcoBundlesRaw as unknown as Record<string, TcoBundleEntry>;

const MOCK_EXCHANGE_RATE = {
  id: "rate-bcc-2026-11",
  date: "2026-11-26",
  rate: "2850.00",
  source: "BCC",
  sourceLabel: "Banque Centrale du Congo",
  note: "Cours indicatif officiel BCC (mode hors-ligne)",
  createdAt: "2026-11-26T08:00:00Z",
};

const MOCK_DOSSIERS = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    tool: "ETU",
    tab: "etu",
    toolLabel: "Calculateur de viabilité : étudiants-chercheurs",
    tabLabel: "Fiche de viabilité",
    title: "Lixiviation douce des rejets cupro-cobaltifères (UNIKIN)",
    status: "DRAFT",
    ownerId: "mock-student-1",
    ownerName: "Grace Kalala Mukendi",
    applicationId: null,
    latestVersionNumber: 1,
    submittedAt: null,
    createdAt: "2026-10-12T09:00:00Z",
    updatedAt: "2026-11-20T14:30:00Z",
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    tool: "PME",
    tab: "equip",
    toolLabel: "Argumentaire TCO : MPME",
    tabLabel: "Équipement",
    title: "Fourniture pompes industrielles locales — Tshikala SARL",
    status: "SUBMITTED",
    ownerId: "mock-sme-1",
    ownerName: "Tshikala Services & Maintenance SARL",
    applicationId: null,
    latestVersionNumber: 1,
    submittedAt: "2026-11-18T16:00:00Z",
    createdAt: "2026-09-25T11:00:00Z",
    updatedAt: "2026-11-18T16:00:00Z",
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    tool: "DO",
    tab: "intrant",
    toolLabel: "Calculateur TCO : donneur d'ordre",
    tabLabel: "Intrant ou fourniture récurrente",
    title: "Comparatif chaux vive locale vs importée — Nzuri Cuivre SA",
    status: "ACCEPTED",
    ownerId: "mock-principal-1",
    ownerName: "Nzuri Cuivre & Cobalt SA",
    applicationId: null,
    latestVersionNumber: 1,
    submittedAt: "2026-10-30T12:00:00Z",
    createdAt: "2026-08-14T10:15:00Z",
    updatedAt: "2026-10-30T12:00:00Z",
  },
];

export function handleTcoMockRequest(
  norm: string,
  method: string,
  activeProfile: MockProfileEntry,
  bodyText?: string,
): NextResponse | null {
  if (!norm.startsWith("/tco")) return null;

  // 1. Liste des outils accessibles selon le profil
  if (norm === "/tco/outils") {
    return NextResponse.json({
      data: [
        {
          tool: "ETU",
          label: "Calculateur de viabilité : étudiants-chercheurs",
          tabs: [{ tab: "etu", label: "Fiche de viabilité" }],
        },
        {
          tool: "PME",
          label: "Argumentaire TCO : MPME",
          tabs: [
            { tab: "equip", label: "Équipement" },
            { tab: "intrant", label: "Intrant ou fourniture récurrente" },
            { tab: "service", label: "Service ou consultance" },
            { tab: "imp", label: "MPME importatrice" },
          ],
        },
        {
          tool: "DO",
          label: "Calculateur TCO : donneur d'ordre",
          tabs: [
            { tab: "equip", label: "Équipement" },
            { tab: "intrant", label: "Intrant ou fourniture récurrente" },
            { tab: "service", label: "Service ou consultance" },
          ],
        },
      ],
    });
  }

  // 2. Schema + blank + examples exacts du moteur Python backend
  const formMatch = norm.match(/^\/tco\/formulaires\/(DO|PME|ETU)\/(equip|intrant|service|imp|etu)$/);
  if (formMatch) {
    const [, tool, tab] = formMatch;
    const bundle = TCO_BUNDLES[`${tool}/${tab}`];
    if (bundle) {
      return NextResponse.json({ data: bundle.form });
    }
  }

  // 3. Calcul TCO / Viabilité en direct (fidèle au moteur backend)
  if (norm === "/tco/calcul" && method === "POST") {
    let payload: {
      tool?: string;
      tab?: string;
      hypotheses?: { settings?: { nat?: string } };
      finances?: Record<string, unknown>;
      currency?: string;
    } = {};
    try {
      if (bodyText) payload = JSON.parse(bodyText);
    } catch {}

    const tool = payload.tool ?? "ETU";
    const tab = payload.tab ?? "etu";
    const bundle = TCO_BUNDLES[`${tool}/${tab}`] ?? TCO_BUNDLES["ETU/etu"]!;
    const variantKey =
      tool === "ETU" && tab === "etu" && payload.hypotheses?.settings?.nat === "serv"
        ? "serv"
        : tool === "ETU" && tab === "etu"
          ? "bien"
          : "default";

    const calc = bundle.calcs[variantKey] ?? Object.values(bundle.calcs)[0]!;

    return NextResponse.json({
      data: {
        results: calc.results,
        rows: calc.rows,
        report: calc.report,
        hypotheses: payload.hypotheses ?? bundle.form.examples[variantKey] ?? bundle.form.blank,
        finances: payload.finances ?? bundle.form.financesDefault,
        currency: payload.currency ?? "USD",
        paramsVersion: bundle.form.paramsVersion,
        exchangeRate: MOCK_EXCHANGE_RATE,
      },
    });
  }

  // 4. Taux de change BCC
  if (norm === "/tco/taux-change") {
    return NextResponse.json({
      data: {
        latest: MOCK_EXCHANGE_RATE,
        items: [MOCK_EXCHANGE_RATE],
      },
    });
  }

  // 5. Paramètres de référence
  if (norm === "/tco/parametres") {
    return NextResponse.json({
      data: {
        active: {
          id: "params-v1",
          version: 1,
          isActive: true,
          createdAt: "2026-09-01T00:00:00Z",
          note: "Paramètres officiels v1 (mode hors-ligne)",
          values: {
            ivp_threshold: 0.7,
            ivp_bonus_coefficient: 5,
            non_resident_withholding: 14,
            default_uncertainty: 10,
            default_learning_rate: 90,
          },
        },
        history: [],
      },
    });
  }

  // 6. Liste des dossiers TCO
  if (norm.startsWith("/tco/dossiers")) {
    const idMatch = norm.match(/^\/tco\/dossiers\/([^/]+)(\/.*)?$/);
    if (!idMatch) {
      if (method === "POST") {
        let body: Record<string, unknown> = {};
        try {
          if (bodyText) body = JSON.parse(bodyText);
        } catch {}
        const tool = (body.tool as string) ?? "ETU";
        const tab = (body.tab as string) ?? "etu";
        const bundle = TCO_BUNDLES[`${tool}/${tab}`] ?? TCO_BUNDLES["ETU/etu"]!;
        const calc = Object.values(bundle.calcs)[0]!;
        return NextResponse.json({
          data: {
            ...MOCK_DOSSIERS[0],
            id: "11111111-1111-4111-8111-111111111199",
            tool,
            tab,
            title: (body.title as string) ?? "Nouveau dossier TCO (hors-ligne)",
            ownerId: activeProfile.id,
            ownerName: activeProfile.fullName,
            versionsCount: 1,
            latestVersion: {
              id: "ver-01",
              number: 1,
              createdAt: new Date().toISOString(),
              createdBy: activeProfile.id,
              authorName: activeProfile.fullName,
              authorOrganisation: activeProfile.fullName,
              note: "Version initiale (hors-ligne)",
              currency: (body.currency as string) ?? "USD",
              exchangeRate: MOCK_EXCHANGE_RATE,
              paramsVersion: 1,
              fingerprint: "mock-sha256-fingerprint-001",
              changesCount: 0,
              signature: null,
              hypotheses: body.hypotheses ?? bundle.form.blank,
              finances: body.finances ?? bundle.form.financesDefault,
              results: {
                ...calc,
                hypotheses: body.hypotheses ?? bundle.form.blank,
                finances: body.finances ?? bundle.form.financesDefault,
                currency: (body.currency as string) ?? "USD",
                paramsVersion: 1,
                exchangeRate: MOCK_EXCHANGE_RATE,
              },
              changes: [],
            },
            signatures: [],
            reviews: [],
            canEdit: true,
            canSubmit: true,
            canComment: true,
            canDecide: activeProfile.role === "JURY" || activeProfile.role === "ADMIN",
            canShare: tool === "PME",
            shares: [],
          },
        });
      }
      return NextResponse.json({ data: MOCK_DOSSIERS });
    }

    const dossierId = idMatch[1]!;
    const subPath = idMatch[2] ?? "";
    const dossier = MOCK_DOSSIERS.find((d) => d.id === dossierId) ?? MOCK_DOSSIERS[0]!;
    const bundle = TCO_BUNDLES[`${dossier.tool}/${dossier.tab}`] ?? TCO_BUNDLES["ETU/etu"]!;
    const vKey = dossier.tool === "ETU" ? "bien" : "default";
    const calc = bundle.calcs[vKey] ?? Object.values(bundle.calcs)[0]!;
    const ex = bundle.form.examples[vKey] ?? bundle.form.blank;

    const fullVersion = {
      id: `ver-${dossier.id}-1`,
      number: 1,
      createdAt: dossier.createdAt,
      createdBy: dossier.ownerId,
      authorName: dossier.ownerName,
      authorOrganisation: dossier.ownerName,
      note: "Version de démonstration hors-ligne",
      currency: "USD",
      exchangeRate: MOCK_EXCHANGE_RATE,
      paramsVersion: 1,
      fingerprint: "a1b2c3d4e5f60708090a0b0c0d0e0f10",
      changesCount: 0,
      signature: null,
      hypotheses: ex,
      finances: bundle.form.financesDefault,
      results: {
        ...calc,
        hypotheses: ex,
        finances: bundle.form.financesDefault,
        currency: "USD",
        paramsVersion: 1,
        exchangeRate: MOCK_EXCHANGE_RATE,
      },
      changes: [],
    };

    if (subPath === "/versions") {
      return NextResponse.json({ data: [fullVersion] });
    }
    if (subPath.startsWith("/versions/")) {
      return NextResponse.json({ data: fullVersion });
    }
    if (subPath === "/historique" || subPath === "/commentaires" || subPath === "/partages") {
      return NextResponse.json({ data: [] });
    }

    return NextResponse.json({
      data: {
        ...dossier,
        ownerId: activeProfile.id,
        versionsCount: 1,
        latestVersion: fullVersion,
        signatures: [],
        reviews: [],
        canEdit: true,
        canSubmit: true,
        canComment: true,
        canDecide: activeProfile.role === "JURY" || activeProfile.role === "ADMIN",
        canShare: dossier.tool === "PME",
        shares: [],
      },
    });
  }

  if (norm.startsWith("/tco/destinataires")) {
    return NextResponse.json({ data: [] });
  }

  return NextResponse.json({ data: [] });
}
