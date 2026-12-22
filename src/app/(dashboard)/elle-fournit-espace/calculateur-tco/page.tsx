"use client";

import { useMemo, useState } from "react";
import { Calculator, RotateCcw, TrendingDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface OptionInputs {
  unitPrice: number;
  intlTransportPct: number;
  customsPct: number;
  localTransportUsd: number;
  leadTimeDays: number;
  rejectPct: number;
  delaysCount: number;
  delayCostUsd: number;
  mgmtHours: number;
  hourlyRateUsd: number;
  fxSharePct: number;
  fxCostPct: number;
  advancePct: number;
  advanceDays: number;
  supportTotalUsd: number;
}

const EXAMPLE_A: OptionInputs = {
  unitPrice: 18,
  intlTransportPct: 12,
  customsPct: 15,
  localTransportUsd: 6000,
  leadTimeDays: 90,
  rejectPct: 2,
  delaysCount: 1,
  delayCostUsd: 8000,
  mgmtHours: 80,
  hourlyRateUsd: 25,
  fxSharePct: 100,
  fxCostPct: 3,
  advancePct: 30,
  advanceDays: 90,
  supportTotalUsd: 0,
};

const EXAMPLE_B: OptionInputs = {
  unitPrice: 21,
  intlTransportPct: 0,
  customsPct: 0,
  localTransportUsd: 3000,
  leadTimeDays: 21,
  rejectPct: 4,
  delaysCount: 1,
  delayCostUsd: 8000,
  mgmtHours: 120,
  hourlyRateUsd: 25,
  fxSharePct: 0,
  fxCostPct: 0,
  advancePct: 0,
  advanceDays: 0,
  supportTotalUsd: 12000,
};

const INDICE_COMPONENTS = [
  { id: 1, label: "1. Achats auprès d'entreprises de femmes", max: 25, target: "20 % des achats" },
  { id: 2, label: "2. Femmes des communautés riveraines", max: 15, target: "5 % des achats (70 %) & 10 fournisseuses (30 %)" },
  { id: 3, label: "3. Diversité sectorielle", max: 10, target: "8 catégories sur 11" },
  { id: 4, label: "4. Fournisseuses actives", max: 10, target: "30 actives & 10 nouvelles/an" },
  { id: 5, label: "5. Emploi des femmes", max: 10, target: "40 % effectif, 30 % encadrement, 30 % riveraines" },
  { id: 6, label: "6. Transfert de technologies et de compétences", max: 10, target: "50 formées, 5 ing./tech., 2 transferts, 20 stages" },
  { id: 7, label: "7. Pratiques d'achat inclusives et responsables", max: 10, target: "Paiement ≤ 30 j, lots, mentorat, zéro travail enfants" },
  { id: 8, label: "8. Transparence", max: 10, target: "8 pièces justificatives + déclaration signée" },
];

function computeOption(opt: OptionInputs, qty: number, years: number, stockHoldingRate: number, capitalCostRate: number) {
  const purchase = qty * opt.unitPrice;
  const intlTransport = purchase * (opt.intlTransportPct / 100);
  const customs = purchase * (opt.customsPct / 100);
  const localTransport = opt.localTransportUsd;
  const safetyStock = purchase * (opt.leadTimeDays / 365) * stockHoldingRate;
  const nonQuality = purchase * (opt.rejectPct / 100);
  const delays = opt.delaysCount * opt.delayCostUsd;
  const mgmt = opt.mgmtHours * opt.hourlyRateUsd;
  const fx = purchase * (opt.fxSharePct / 100) * (opt.fxCostPct / 100);
  const advanceFinancing = purchase * (opt.advancePct / 100) * (opt.advanceDays / 365) * capitalCostRate;
  const supportAnnual = years > 0 ? opt.supportTotalUsd / years : 0;

  const totalAnnual =
    purchase +
    intlTransport +
    customs +
    localTransport +
    safetyStock +
    nonQuality +
    delays +
    mgmt +
    fx +
    advanceFinancing +
    supportAnnual;

  return {
    purchase,
    intlTransport,
    customs,
    localTransport,
    safetyStock,
    nonQuality,
    delays,
    mgmt,
    fx,
    advanceFinancing,
    supportAnnual,
    totalAnnual,
    unitTco: qty > 0 ? totalAnnual / qty : 0,
    contractTco: totalAnnual * years,
  };
}

export default function ElleFournitTcoPage() {
  const [description, setDescription] = useState("Uniformes de travail (site minier)");
  const [qty, setQty] = useState(6000);
  const [years, setYears] = useState(3);
  const [totalBuyerSpend, setTotalBuyerSpend] = useState(20000000);
  const [isRiveraine, setIsRiveraine] = useState(true);
  const [jobsTotal, setJobsTotal] = useState(25);
  const [jobsWomen, setJobsWomen] = useState(18);
  const [optA, setOptA] = useState<OptionInputs>(EXAMPLE_A);
  const [optB, setOptB] = useState<OptionInputs>(EXAMPLE_B);

  const stockHoldingRate = 0.2;
  const capitalCostRate = 0.15;

  const res = useMemo(() => {
    const a = computeOption(optA, qty, years, stockHoldingRate, capitalCostRate);
    const b = computeOption(optB, qty, years, stockHoldingRate, capitalCostRate);
    const diffAnnual = b.totalAnnual - a.totalAnnual;
    const diffPct = a.totalAnnual > 0 ? (diffAnnual / a.totalAnnual) * 100 : 0;

    // Effet sur l'Indice Genre (GCL-EF-CL-2026-01, cibles validées le 18 nov. 2026)
    const shareOfSpend = totalBuyerSpend > 0 ? b.purchase / totalBuyerSpend : 0;
    const ptsComp1 = Math.min(25, (shareOfSpend / 0.2) * 25);
    const ptsComp2 = isRiveraine ? Math.min(10.5, (shareOfSpend / 0.05) * (15 * 0.7)) : 0;
    const totalIndicePts = ptsComp1 + ptsComp2;

    return { a, b, diffAnnual, diffPct, shareOfSpend, ptsComp1, ptsComp2, totalIndicePts };
  }, [optA, optB, qty, years, totalBuyerSpend, isRiveraine]);

  const resetExample = () => {
    setDescription("Uniformes de travail (site minier)");
    setQty(6000);
    setYears(3);
    setTotalBuyerSpend(20000000);
    setIsRiveraine(true);
    setJobsTotal(25);
    setJobsWomen(18);
    setOptA(EXAMPLE_A);
    setOptB(EXAMPLE_B);
  };

  const rows: { label: string; a: number; b: number }[] = [
    { label: "1. Prix d'achat", a: res.a.purchase, b: res.b.purchase },
    { label: "2. Transport international et assurance", a: res.a.intlTransport, b: res.b.intlTransport },
    { label: "3. Droits, taxes et dédouanement", a: res.a.customs, b: res.b.customs },
    { label: "4. Transport local", a: res.a.localTransport, b: res.b.localTransport },
    { label: "5. Coût du stock de sécurité", a: res.a.safetyStock, b: res.b.safetyStock },
    { label: "6. Non-qualité", a: res.a.nonQuality, b: res.b.nonQuality },
    { label: "7. Ruptures et retards", a: res.a.delays, b: res.b.delays },
    { label: "8. Gestion du fournisseur", a: res.a.mgmt, b: res.b.mgmt },
    { label: "9. Change", a: res.a.fx, b: res.b.fx },
    { label: "10. Coût du financement de l'avance", a: res.a.advanceFinancing, b: res.b.advanceFinancing },
    { label: "11. Accompagnement de la fournisseuse (annuel)", a: res.a.supportAnnual, b: res.b.supportAnnual },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Calculateur TCO Elle Fournit & Indice Genre</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Fidèle aux classeurs <span className="font-mono font-semibold">GCL-EF-CL-2026-03</span> (11 postes TCO) et <span className="font-mono font-semibold">GCL-EF-CL-2026-01</span> (Indice Genre sur 100).
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={resetExample}>
          <RotateCcw className="h-4 w-4" aria-hidden /> Charger l&apos;exemple chiffré (Uniformes)
        </Button>
      </div>

      {/* Résumé TCO & Indice Genre */}
      <div className="grid auto-rows-fr gap-4 md:grid-cols-3">
        <Card className="h-full rounded-3xl border-[#f3a6c2] bg-gradient-to-br from-[#fde4ee] via-[#fff4f8] to-[#f3e8fd] text-[#3d1b32] shadow-[0_6px_20px_rgba(214,51,108,0.10)]">
          <CardContent className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#a61e55]">✿ Écart de TCO annuel (B − A)</p>
            <p className="mt-1 flex items-center gap-2 font-display text-3xl font-extrabold tabular-nums text-[#d6336c]">
              <TrendingDown className="h-6 w-6 text-emerald-600" aria-hidden />
              {res.diffAnnual.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} USD
            </p>
            <p className="mt-1 text-xs text-[#7a4a64]">
              Soit {res.diffPct.toFixed(2)} % · Économie sur {years} ans : {(res.diffAnnual * years).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} USD
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Coût total par unité (TCO)</p>
            <p className="mt-1 font-display text-2xl font-bold text-foreground">
              B : {res.b.unitTco.toFixed(2)} USD <span className="text-sm font-normal text-muted-foreground">vs A : {res.a.unitTco.toFixed(2)} USD</span>
            </p>
            <Badge className="mt-2" tone={res.diffAnnual <= 0 ? "success" : "warning"}>
              {res.diffAnnual <= 0 ? "Gain net avec Elle Fournit" : "Surcoût annuel"}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Gain estimé à l&apos;Indice Genre</p>
            <p className="mt-1 font-display text-3xl font-bold text-primary">+{res.totalIndicePts.toFixed(3)} pts</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Comp. 1 : +{res.ptsComp1.toFixed(3)} · Comp. 2 (riveraine) : +{res.ptsComp2.toFixed(3)} · {jobsTotal} emplois (dont {jobsWomen} femmes)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Paramètres de l'achat */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Calculator className="h-4 w-4 text-primary" aria-hidden />
            Description de l&apos;achat et paramètres comparés
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <div className="sm:col-span-2">
            <label className="text-xs font-medium text-muted-foreground">Description de l&apos;achat</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Quantité annuelle</label>
            <input type="number" value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Durée contrat (ans)</label>
            <input type="number" value={years} onChange={(e) => setYears(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Achats totaux acheteur (USD)</label>
            <input type="number" value={totalBuyerSpend} onChange={(e) => setTotalBuyerSpend(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Prix unitaire Option A (USD)</label>
            <input type="number" value={optA.unitPrice} onChange={(e) => setOptA({ ...optA, unitPrice: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Prix unitaire Option B (USD)</label>
            <input type="number" value={optB.unitPrice} onChange={(e) => setOptB({ ...optB, unitPrice: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Délai Option A (jours)</label>
            <input type="number" value={optA.leadTimeDays} onChange={(e) => setOptA({ ...optA, leadTimeDays: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Délai Option B (jours)</label>
            <input type="number" value={optB.leadTimeDays} onChange={(e) => setOptB({ ...optB, leadTimeDays: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
              <input type="checkbox" checked={isRiveraine} onChange={(e) => setIsRiveraine(e.target.checked)} className="h-4 w-4 accent-primary" />
              Communauté riveraine
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Tableau des 11 postes TCO */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Comparaison des 11 postes de coût annuel (USD)</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-[#fde4ee] text-xs uppercase text-[#a61e55]">
              <tr>
                <th className="rounded-tl-xl px-3 py-2.5">Poste de coût annuel (USD)</th>
                <th className="px-3 py-2.5 text-right">Option A — Actuel</th>
                <th className="px-3 py-2.5 text-right">Option B — Elle Fournit</th>
                <th className="rounded-tr-xl px-3 py-2.5 text-right">Écart (B − A)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => {
                const diff = r.b - r.a;
                return (
                  <tr key={r.label}>
                    <td className="py-2 pr-3">{r.label}</td>
                    <td className="py-2 pr-3 text-right font-mono">{r.a.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</td>
                    <td className="py-2 pr-3 text-right font-mono">{r.b.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</td>
                    <td className={`py-2 text-right font-mono ${diff < 0 ? "text-emerald-700" : diff > 0 ? "text-amber-700" : ""}`}>
                      {diff.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-surface-muted/60 font-bold">
                <td className="py-2.5 pr-3">COÛT TOTAL ANNUEL (TCO)</td>
                <td className="py-2.5 pr-3 text-right font-mono">{res.a.totalAnnual.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</td>
                <td className="py-2.5 pr-3 text-right font-mono">{res.b.totalAnnual.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</td>
                <td className={`py-2.5 text-right font-mono ${res.diffAnnual < 0 ? "text-emerald-700" : "text-amber-700"}`}>
                  {res.diffAnnual.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}
                </td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Référentiel Indice Genre (GCL-EF-CL-2026-01) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Indice Genre du Contenu Local (GCL-EF-CL-2026-01)</CardTitle>
          <CardDescription>
            8 composantes sur 100 points · Classes : A (≥ 75), B (60–74), C (40–59), D (&lt; 40 ou travail des enfants non corrigé). Première édition publique : 30 juin 2028.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-[#fde4ee] text-xs uppercase text-[#a61e55]">
              <tr>
                <th className="rounded-tl-xl px-3 py-2.5">Composante</th>
                <th className="px-3 py-2.5">Cible validée (18 nov. 2026)</th>
                <th className="rounded-tr-xl px-3 py-2.5 text-right">Points max</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {INDICE_COMPONENTS.map((c) => (
                <tr key={c.id}>
                  <td className="py-2 pr-3 font-medium">{c.label}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{c.target}</td>
                  <td className="py-2 text-right font-mono font-semibold">{c.max}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
