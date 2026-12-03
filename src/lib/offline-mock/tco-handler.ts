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

/** Empreinte fictive de 64 caractères hexadécimaux (forme d'un SHA-256), stable pour un dossier d'exemple. */
const exampleFingerprint = (id: string) => `e${id.slice(-3)}`.padEnd(8, "0").repeat(8);

/** Porteurs possibles d'un dossier selon l'outil. */
const OWNER_ROLES: Record<string, string[]> = {
  ETU: ["STUDENT", "RESEARCHER"],
  PME: ["SME"],
  DO: ["PRINCIPAL", "COMPANY"],
};

const MOCK_PARAMETERS = {
  id: "params-v1",
  version: 1,
  isActive: true,
  createdBy: null,
  createdByName: "Administration (exemple)",
  createdAt: "2026-09-01T00:00:00Z",
  note: "Paramètres d'exemple (mode hors-ligne), sans valeur officielle",
  values: {
    factors: Array.from({ length: 10 }, (_, i) => ({ key: `f${i + 1}`, label: `Surcoût d'importation f${i + 1} (exemple)`, lo: 1, hi: 5, source: "Exemple", note: "" })),
    localRisks: Array.from({ length: 4 }, (_, i) => ({ key: `r${i + 1}`, label: `Risque local r${i + 1} (exemple)`, lo: 1, hi: 4, source: "Exemple", note: "" })),
    ivpThreshold: 0.7,
    ivpBonusCoefficient: 5,
    nonResidentWithholding: 14,
    defaultUncertainty: 10,
    defaultLearningRate: 90,
    etuRiskDiscount: { lo: 10, hi: 30 },
  },
};

/** Vérification publique d'une empreinte : `null` si elle ne correspond à aucun dossier d'exemple. */
export function findTcoMockVerification(fingerprint: string) {
  const d = MOCK_DOSSIERS.find((x) => exampleFingerprint(x.id) === fingerprint.toLowerCase());
  if (!d) return null;
  const signed = d.status !== "DRAFT";
  return {
    fingerprint: exampleFingerprint(d.id),
    tool: d.tool,
    toolLabel: d.toolLabel,
    tab: d.tab,
    tabLabel: d.tabLabel,
    version: 1,
    signed,
    signedAt: d.submittedAt,
    signerName: signed ? `${d.ownerName} (exemple)` : null,
    status: d.status,
  };
}

/** Droits d'un profil sur un dossier : le porteur modifie un brouillon, le Jury Spécial décide d'un dossier soumis. */
function dossierRights(dossier: { tool: string; status: string }, role: string) {
  const owner = (OWNER_ROLES[dossier.tool] ?? []).includes(role);
  const editable = owner && (dossier.status === "DRAFT" || dossier.status === "CHANGES_REQUESTED");
  return {
    canEdit: editable,
    canSubmit: editable,
    canComment: true,
    canDecide: role === "JURY" && dossier.status === "SUBMITTED",
    canShare: owner && dossier.tool === "PME",
    sharedWithMe: !owner && dossier.tool === "PME" && (OWNER_ROLES.DO ?? []).includes(role),
  };
}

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
  query: URLSearchParams = new URLSearchParams(),
): NextResponse | null {
  if (!norm.startsWith("/tco")) return null;

  // 1. Liste des outils accessibles selon le profil
  if (norm === "/tco/outils") {
    const allowed = Object.keys(OWNER_ROLES).filter((tool) => (OWNER_ROLES[tool] ?? []).includes(activeProfile.role));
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
      ].filter((t) => activeProfile.role === "ADMIN" || allowed.includes(t.tool)),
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

  // 5. Paramètres de référence (liste des versions, la première est active)
  if (norm === "/tco/parametres") {
    return NextResponse.json({ data: method === "POST" ? MOCK_PARAMETERS : [MOCK_PARAMETERS] });
  }

  const verification = norm.match(/^\/tco\/verification\/([^/]+)$/);
  if (verification) {
    const found = findTcoMockVerification(verification[1]!);
    return found
      ? NextResponse.json({ data: found })
      : NextResponse.json({ error: { code: "NOT_FOUND", message: "Empreinte inconnue du mode hors ligne." } }, { status: 404 });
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
              fingerprint: exampleFingerprint("11111111-1111-4111-8111-111111111199"),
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
            canDecide: false,
            canShare: tool === "PME",
            shares: [],
          },
        });
      }
      const scope = query.get("scope") ?? "own";
      const status = query.get("status");
      const role = activeProfile.role;
      if (scope === "jury" && role !== "JURY" && role !== "ADMIN") {
        return NextResponse.json({ error: { code: "FORBIDDEN", message: "Réservé au Jury Spécial et à l'administration." } }, { status: 403 });
      }
      const visible = MOCK_DOSSIERS.filter((d) => {
        if (scope === "jury") return d.status !== "DRAFT";
        if (scope === "supervised") return d.tool === "ETU";
        if (scope === "shared") return d.tool === "PME" && (OWNER_ROLES.DO ?? []).includes(role);
        return (OWNER_ROLES[d.tool] ?? []).includes(role);
      }).filter((d) => !status || d.status === status);
      return NextResponse.json({ data: visible });
    }

    const dossierId = idMatch[1]!;
    const subPath = idMatch[2] ?? "";
    const dossier = MOCK_DOSSIERS.find((d) => d.id === dossierId) ?? MOCK_DOSSIERS[0]!;
    const bundle = TCO_BUNDLES[`${dossier.tool}/${dossier.tab}`] ?? TCO_BUNDLES["ETU/etu"]!;
    const vKey = dossier.tool === "ETU" ? "bien" : "default";
    const calc = bundle.calcs[vKey] ?? Object.values(bundle.calcs)[0]!;
    const ex = bundle.form.examples[vKey] ?? bundle.form.blank;

    const signature = dossier.submittedAt
      ? {
          versionNumber: 1,
          signerName: `${dossier.ownerName} (exemple)`,
          signerOrganisation: dossier.ownerName,
          signedAt: dossier.submittedAt,
          fingerprint: exampleFingerprint(dossier.id),
          declaration: "Déclaration d'exemple (mode hors-ligne).",
        }
      : null;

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
      fingerprint: exampleFingerprint(dossier.id),
      changesCount: 0,
      signature,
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

    if (subPath === "/versions" && method === "GET") {
      return NextResponse.json({ data: [fullVersion] });
    }
    if (subPath === "/comparer") {
      const side = { number: 1, createdAt: dossier.createdAt, authorName: dossier.ownerName, note: fullVersion.note, paramsVersion: 1, fingerprint: fullVersion.fingerprint };
      return NextResponse.json({ data: { a: side, b: side, hypotheses: [], unchangedCount: 0, results: [] } });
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
        ownerId: (OWNER_ROLES[dossier.tool] ?? []).includes(activeProfile.role) ? activeProfile.id : dossier.ownerId,
        versionsCount: 1,
        latestVersion: fullVersion,
        signatures: signature ? [signature] : [],
        reviews:
          dossier.status === "ACCEPTED"
            ? [{ versionNumber: 1, decision: "ACCEPT", comment: "Avis d'exemple.", decidedByName: "Jury Spécial (exemple)", createdAt: dossier.updatedAt }]
            : [],
        ...dossierRights(dossier, activeProfile.role),
        shares: [],
      },
    });
  }

  if (norm.startsWith("/tco/destinataires")) {
    return NextResponse.json({ data: [] });
  }

  return NextResponse.json({ data: [] });
}
