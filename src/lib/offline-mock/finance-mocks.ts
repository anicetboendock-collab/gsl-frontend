import { NextResponse } from "next/server";
import type { MockProfileEntry } from "./profiles";
import type {
  Alert,
  ConventionBrief,
  ExpenseBrief,
  ExpenseDetail,
  FinanceContext,
  InternalDashboard,
  LineRow,
  MonthRow,
  Referentials,
  Row,
  Summary,
  TransparencyData,
} from "@/lib/finance";

/**
 * Données de démonstration du module financier (mode hors ligne uniquement).
 *
 * Toutes les valeurs sont FICTIVES et marquées « exemple » (`isExample: true`) : le badge « EXEMPLE » de l'interface
 * s'affiche, comme avec le connecteur comptable de démonstration. Aucune route nouvelle n'est créée : ce fichier ne
 * fait que répondre, hors ligne, aux routes que le front appelle déjà. Les types viennent de `@/lib/finance`, donc le
 * compilateur signale toute dérive entre ces données et ce que l'interface attend.
 */

const NOW = "2026-11-30T09:00:00.000Z";

const CONVENTION: ConventionBrief = {
  id: "conv-01",
  reference: "PTF-GCL-2026",
  title: "Protocole d'accord PTF - GCL 2026 (exemple)",
  partner: { id: "ptf-01", name: "Partenaire technique et financier (exemple)", kind: "PTF", isExample: true },
  currency: "USD",
  totalAmount: "1250000.00",
  accessLevel: 2,
  accessLevelLabel: "Niveau 2 : rubriques et lignes",
  status: "ACTIVE",
  isExample: true,
};

const PROJECT_A = { id: "proj-01", code: "PRJ-MIN", name: "Mines et métallurgie (exemple)" };
const PROJECT_B = { id: "proj-02", code: "PRJ-NUM", name: "Énergie et numérique (exemple)" };

function row(label: string, planned: number, committed: number, disbursed: number): Row {
  const available = planned - committed;
  return {
    label,
    planned: planned.toFixed(2),
    committed: committed.toFixed(2),
    pending: "0.00",
    disbursed: disbursed.toFixed(2),
    available: available.toFixed(2),
    executionRate: planned > 0 ? ((disbursed / planned) * 100).toFixed(1) : null,
  };
}

function line(id: string, code: string, label: string, rubrique: string, project: typeof PROJECT_A | null, planned: number, committed: number, disbursed: number): LineRow {
  return {
    ...row(label, planned, committed, disbursed),
    id,
    conventionId: CONVENTION.id,
    code,
    rubrique,
    dispositif: "Bourses et accompagnement",
    project,
    nature: null,
    currency: "USD",
    consumptionRate: planned > 0 ? ((committed / planned) * 100).toFixed(1) : null,
  };
}

const LINES: LineRow[] = [
  line("line-01", "B-01", "Bourses d'amorçage", "Bourses", PROJECT_A, 400000, 180000, 120000),
  line("line-02", "B-02", "Encadrement académique", "Encadrement", PROJECT_A, 150000, 60000, 45000),
  line("line-03", "A-01", "Accompagnement des MPME", "Accompagnement", PROJECT_B, 300000, 90000, 40000),
  line("line-04", "F-01", "Frais de fonctionnement", "Fonctionnement", null, 120000, 55000, 30000),
];

const SUMMARY: Summary = {
  received: "700000.00",
  committed: "385000.00",
  pending: "25000.00",
  disbursed: "235000.00",
  balance: "465000.00",
  budget: "970000.00",
  budgetAvailable: "585000.00",
  executionRate: "24.2",
};

const MONTHS: MonthRow[] = [
  { month: "2026-07", received: "300000.00", committed: "40000.00", disbursed: "25000.00" },
  { month: "2026-08", received: "0.00", committed: "85000.00", disbursed: "60000.00" },
  { month: "2026-09", received: "400000.00", committed: "110000.00", disbursed: "70000.00" },
  { month: "2026-10", received: "0.00", committed: "95000.00", disbursed: "50000.00" },
  { month: "2026-11", received: "0.00", committed: "55000.00", disbursed: "30000.00" },
];

function expense(n: number, status: ExpenseBrief["status"], statusLabel: string, label: string, amount: number, extra: Partial<ExpenseBrief> = {}): ExpenseBrief {
  const ln = LINES[n % LINES.length]!;
  return {
    id: `dep-0${n}`,
    reference: `DEP-2026-00${n}`,
    convention: { id: CONVENTION.id, reference: CONVENTION.reference, currency: "USD" },
    line: { id: ln.id, code: ln.code, label: ln.label },
    project: ln.project,
    nature: { code: "SERV", label: "Prestation de service" },
    label,
    beneficiaryLabel: "Fournisseur fictif SARL",
    amount: amount.toFixed(2),
    currency: "USD",
    rate: { value: "2800.0000", date: "2026-11-01" },
    amountUsd: amount.toFixed(2),
    amountCdf: (amount * 2800).toFixed(2),
    amountConvention: amount.toFixed(2),
    paymentMeans: "VIREMENT",
    competitionOffers: amount > 10000 ? 3 : null,
    status,
    statusLabel,
    origin: "Engagement interne",
    committedBy: { id: "user-fin-1", fullName: "Gestionnaire financier (démonstration)" },
    committedAt: "2026-11-12T08:30:00.000Z",
    rejectionReason: null,
    isExample: true,
    hasSupportingDocument: true,
    needsSecondSignature: amount > 5000,
    needsCompetitionProof: amount > 10000,
    ...extra,
  };
}

const EXPENSES: ExpenseBrief[] = [
  expense(1, "ENGAGEE", "Engagée", "Atelier de formation des encadreurs (exemple)", 3200),
  expense(2, "A_CONTRESIGNER", "Seconde signature", "Équipement de laboratoire (exemple)", 18500),
  expense(3, "PAYEE", "Payée", "Frais de mission de terrain (exemple)", 1450),
  expense(4, "REJETEE", "Rejetée", "Dépense sans justificatif (exemple)", 900, { rejectionReason: "Pièce justificative manquante." }),
];

const ALERTS: Alert[] = [
  { level: "warning", code: "SEUIL_ENGAGEMENT", message: "La ligne « Bourses d'amorçage » a consommé 45 % de son budget (exemple)." },
  { level: "info", code: "DONNEES_EXEMPLE", message: "Connecteur comptable de démonstration : les montants sont fictifs." },
];

const DASHBOARD: InternalDashboard = {
  scope: "ALL",
  generatedAt: NOW,
  lastUpdate: NOW,
  sync: {
    connector: "demo",
    connectorLabel: "Connecteur de démonstration",
    lastRunAt: NOW,
    lastSuccessAt: NOW,
    lastStatus: "OK",
    concordance: { status: "CONCORDANT", reportDate: "2026-11-29", maxGap: "0.00", runAt: NOW },
  },
  conventions: [
    {
      convention: CONVENTION,
      summary: SUMMARY,
      rubriques: [
        row("Bourses", 400000, 180000, 120000),
        row("Encadrement", 150000, 60000, 45000),
        row("Accompagnement", 300000, 90000, 40000),
        row("Fonctionnement", 120000, 55000, 30000),
      ],
      thresholdsProvisional: true,
    },
  ],
  lines: LINES,
  projects: [row(PROJECT_A.name, 550000, 240000, 165000), row(PROJECT_B.name, 300000, 90000, 40000)],
  monthly: MONTHS,
  pending: EXPENSES.filter((e) => e.status === "ENGAGEE" || e.status === "A_CONTRESIGNER"),
  missingDocuments: [
    { id: "dep-01", reference: "DEP-2026-001", label: "Atelier de formation des encadreurs (exemple)", status: "ENGAGEE", amount: "3200.00", currency: "USD", missing: ["Contrat"] },
  ],
  alerts: ALERTS,
  treasury: [
    { id: "acc-01", code: "BQ-USD", name: "Compte bancaire USD (exemple)", kind: "BANQUE", institution: "Banque fictive", numberMasked: "••••1234", currency: "USD", balance: "465000.00", isExample: true },
    { id: "acc-02", code: "MM-CDF", name: "Mobile Money (exemple)", kind: "MOBILE_MONEY", institution: "Opérateur fictif", numberMasked: "••••5678", currency: "CDF", balance: "12500000.00", isExample: true },
  ],
  mobilisation: [
    {
      conventionId: CONVENTION.id,
      reference: CONVENTION.reference,
      partner: CONVENTION.partner.name,
      currency: "USD",
      total: "1250000.00",
      expectedToDate: "800000.00",
      received: "700000.00",
      mobilisationRate: "87.5",
      overdue: false,
      nextInstalment: { dueDate: "2027-01-15", amount: "250000.00" },
    },
  ],
  consolidatedUsd: { ...SUMMARY, currency: "USD" },
  awaitingDirection: EXPENSES.filter((e) => e.status === "A_CONTRESIGNER"),
  myExpenses: EXPENSES.slice(0, 2),
};

function expenseDetail(brief: ExpenseBrief): ExpenseDetail {
  return {
    ...brief,
    signatures: [
      { step: "VALIDATION", decision: "APPROVE", user: { fullName: "Validateur (démonstration)" }, roles: ["FINANCE_VALIDATOR"], noConflictDeclared: true, comment: "", createdAt: "2026-11-13T10:00:00.000Z" },
    ],
    documents: [
      { id: "pj-01", documentId: "doc-01", kind: "FACTURE", name: "facture-exemple.pdf", sha256: "9f2c0d6b1a8e44c7b3d5f6a7e8c9d0b1a2c3d4e5f60718293a4b5c6d7e8f9a0b", mimeType: "application/pdf", attachedAt: "2026-11-12T09:00:00.000Z" },
    ],
    payments:
      brief.status === "PAYEE"
        ? [{ id: "pay-01", kind: "PAIEMENT", amount: brief.amount, paidOn: "2026-11-20", means: "VIREMENT", account: "BQ-USD", reference: "VIR-2026-0042", paidBy: { fullName: "Gestionnaire financier (démonstration)" }, reason: "" }]
        : [],
    lineAvailable: "90000.00",
    thresholds: { doubleSignatureUsd: "5000.00", competitionUsd: "10000.00", cashCeilingUsd: "500.00", provisional: true },
    actions: {
      canEdit: brief.status === "ENGAGEE",
      canValidate: brief.status === "ENGAGEE" || brief.status === "A_CONTRESIGNER",
      canPay: brief.status === "VALIDEE",
      canReverse: brief.status === "PAYEE",
      canAttach: brief.status !== "PAYEE" && brief.status !== "REJETEE",
      separationBlocked: false,
    },
  };
}

const REFERENTIALS: Referentials = {
  conventions: [CONVENTION],
  projects: [
    { ...PROJECT_A, dispositif: "Bourses et accompagnement" },
    { ...PROJECT_B, dispositif: "Bourses et accompagnement" },
  ],
  lines: LINES.map((l) => ({ id: l.id, conventionId: l.conventionId, code: l.code, label: l.label, rubrique: l.rubrique, projectId: l.project?.id ?? null, nature: null, currency: "USD" })),
  natures: [
    { id: "nat-01", code: "SERV", label: "Prestation de service", aggregatedForPartner: false },
    { id: "nat-02", code: "BOURSE", label: "Bourse", aggregatedForPartner: true },
  ],
  dispositifs: [{ code: "BAA", name: "Bourses et accompagnement" }],
  accounts: [
    { id: "acc-01", code: "BQ-USD", name: "Compte bancaire USD (exemple)", kind: "BANQUE", currency: "USD", numberMasked: "••••1234" },
    { id: "acc-02", code: "MM-CDF", name: "Mobile Money (exemple)", kind: "MOBILE_MONEY", currency: "CDF", numberMasked: "••••5678" },
  ],
};

const TRANSPARENCY: TransparencyData = {
  partner: { name: CONVENTION.partner.name, isExample: true },
  conventions: [CONVENTION],
  convention: CONVENTION,
  level: 2,
  levelNote: "Niveau 2 : rubriques et lignes (exemple).",
  generatedAt: NOW,
  lastUpdate: NOW,
  sync: { lastSuccessAt: NOW, connectorLabel: "Connecteur de démonstration" },
  filters: { from: null, to: null, project: null, line: null, nature: null },
  summary: SUMMARY,
  rubriques: DASHBOARD.conventions[0]!.rubriques,
  progress: {
    research: { available: true, projects: 12, deliverablesPlanned: 48, deliverablesValidated: 21, completed: 3, scope: "exemple" },
    pme: { available: true, accompanied: 9, diagnosed: 14 },
    results: { available: false },
  },
  pendingReallocations: [],
  lines: LINES,
  projects: DASHBOARD.projects,
  monthly: MONTHS,
};

function ok(data: unknown) {
  return NextResponse.json({ data });
}

/**
 * Répond aux routes financières. Retourne `null` si la route n'est pas financière : l'appelant poursuit alors son
 * routage habituel.
 */
export function handleFinanceMockRequest(norm: string, method: string, activeProfile: MockProfileEntry): NextResponse | null {
  const isFinance = norm.startsWith("/finances") || norm.startsWith("/partenaire/transparence");
  if (!isFinance) return null;

  // Écritures : l'interface attend la dépense mise à jour ; on renvoie l'exemple le plus proche, sans rien mémoriser.
  if (method !== "GET") {
    const m = norm.match(/^\/finances\/depenses\/([^/]+)\//);
    if (m) {
      const found = EXPENSES.find((e) => e.id === m[1]) ?? EXPENSES[0]!;
      return ok(expenseDetail(found));
    }
    if (norm === "/finances/depenses") return ok(expenseDetail(EXPENSES[0]!));
    if (norm === "/finances/journal/verification") return ok({ intact: true, brokenAtSequence: null, entriesCount: 6 });
    return ok({ ok: true });
  }

  if (norm === "/finances/contexte") {
    const ctx: FinanceContext = {
      roles: [activeProfile.role],
      permissions: ["finance.read", "finance.commit", "finance.validate", "finance.pay", "finance.configure", "finance.audit"],
      mfaEnabled: true,
      scope: "ALL",
      projects: [PROJECT_A, PROJECT_B],
      auditorAccess: null,
      partner: null,
      sync: DASHBOARD.sync,
    };
    return ok(ctx);
  }
  if (norm === "/finances/tableau-de-bord") return ok(DASHBOARD);
  if (norm === "/finances/referentiels") return ok(REFERENTIALS);
  if (norm === "/finances/depenses") return ok(EXPENSES);
  const exp = norm.match(/^\/finances\/depenses\/([^/]+)$/);
  if (exp) return ok(expenseDetail(EXPENSES.find((e) => e.id === exp[1]) ?? EXPENSES[0]!));
  if (norm === "/finances/recettes") {
    return ok([
      { id: "rec-01", reference: "REC-2026-001", convention: { reference: CONVENTION.reference }, account: { code: "BQ-USD" }, receivedOn: "2026-09-10", label: "Première tranche (exemple)", amount: "400000.00", currency: "USD", origin: "Partenaire", isReversed: false, isExample: true },
      { id: "rec-02", reference: "REC-2026-002", convention: { reference: CONVENTION.reference }, account: { code: "BQ-USD" }, receivedOn: "2026-07-05", label: "Avance de démarrage (exemple)", amount: "300000.00", currency: "USD", origin: "Partenaire", isReversed: false, isExample: true },
    ]);
  }
  if (norm === "/finances/releves/lignes") {
    return ok({
      rows: [
        { id: "rel-01", date: "2026-11-18", label: "VIR RECU PTF (exemple)", amount: "250000.00", currency: "USD", reference: "REL-0001", account: "BQ-USD" },
        { id: "rel-02", date: "2026-11-21", label: "FRAIS BANCAIRES (exemple)", amount: "-35.00", currency: "USD", reference: "REL-0002", account: "BQ-USD" },
      ],
    });
  }
  if (norm === "/finances/synchronisation") {
    return ok({
      status: DASHBOARD.sync,
      health: { ok: true, message: "Connecteur de démonstration : données fictives (EXEMPLE)." },
      runs: [{ id: "run-01", trigger: "MANUEL", status: "OK", startedAt: NOW, pulled: 24, pushed: 6, errors: [] }],
      reports: [{ id: "rep-01", date: "2026-11-29", status: "CONCORDANT", maxGap: "0.00", message: "Aucun écart (exemple).", lines: [] }],
    });
  }
  if (norm === "/finances/acces") {
    return ok({
      rows: {
        assignments: [{ id: "as-01", user: "Chef de projet (démonstration)", email: "chef.projet@demo.gcl.cd", project: PROJECT_A.name }],
        auditors: [{ id: "au-01", user: "Auditeur financier (démonstration)", email: "audit@demo.gcl.cd", validFrom: "2026-11-01", validUntil: "2026-12-31", active: true }],
        partnerMembers: [{ id: "pm-01", user: "Représentant du partenaire (démonstration)", email: "ptf@demo.gcl.cd", partner: CONVENTION.partner.name }],
        candidates: {
          projectManagers: [{ id: "u-10", fullName: "Futur chef de projet (démonstration)", email: "futur.chef@demo.gcl.cd" }],
          auditors: [{ id: "u-11", fullName: "Futur auditeur (démonstration)", email: "futur.auditeur@demo.gcl.cd" }],
          partners: [{ id: "u-12", fullName: "Futur représentant (démonstration)", email: "futur.ptf@demo.gcl.cd" }],
        },
        partners: [{ id: CONVENTION.partner.id, name: CONVENTION.partner.name }],
        projects: [PROJECT_A, PROJECT_B],
      },
    });
  }
  if (norm === "/finances/journal") {
    const actions = ["DEPENSE_ENGAGEE", "DEPENSE_VALIDEE", "PAIEMENT_SAISI", "RECETTE_ENREGISTREE", "SYNCHRONISATION", "ACCES_ACCORDE"];
    return ok({
      count: actions.length,
      entries: actions.map((action, i) => ({
        sequence: actions.length - i,
        createdAt: `2026-11-${String(20 - i).padStart(2, "0")}T09:00:00.000Z`,
        actor: { fullName: "Gestionnaire financier (démonstration)" },
        actorRoles: ["FINANCE_MANAGER"],
        action,
        objectType: "Expense",
        objectId: `dep-0${(i % 4) + 1}`,
        payload: { exemple: true },
        entryHash: `${(i + 1).toString(16).padStart(2, "0")}c4a9e17b2d8f03a6b5c1e9d47f2a8b60`,
      })),
      verifications: [{ verifiedAt: NOW, intact: true, brokenAtSequence: null, entriesCount: actions.length }],
    });
  }
  const conv = norm.match(/^\/finances\/conventions\/([^/]+)$/);
  if (conv) {
    return ok({
      convention: {
        ...CONVENTION,
        thresholds: { doubleSignatureUsd: "5000.00", competitionUsd: "10000.00", cashCeilingUsd: "500.00", alertPct: "80", reallocationPct: "10", managementFeePct: "7", provisional: true },
        committeeFrequency: "Mensuelle",
        financialContact: "Direction financière (démonstration)",
      },
      budget: {
        activeVersion: 2,
        versions: [
          { id: "ver-01", number: 1, status: "ARCHIVEE", reason: "Budget initial", total: "1250000.00", createdAt: "2026-06-01T09:00:00.000Z" },
          { id: "ver-02", number: 2, status: "EN_VIGUEUR", reason: "Réaffectation validée", total: "1250000.00", createdAt: "2026-09-15T09:00:00.000Z" },
        ],
        reallocations: [],
      },
      routes: [{ id: "rt-01", origin: "Mobile Money", projectRef: PROJECT_A.code, line: "B-01", nature: "Bourse" }],
    });
  }
  if (norm === "/finances/conventions") return ok([CONVENTION]);
  if (norm.startsWith("/partenaire/transparence")) return ok(TRANSPARENCY);

  // Route financière non prévue : liste vide, comme avant (aucune donnée inventée).
  return ok([]);
}
