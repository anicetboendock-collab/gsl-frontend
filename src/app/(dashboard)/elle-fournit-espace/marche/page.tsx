"use client";

import { useState } from "react";
import { Briefcase, Building2, CheckCircle2, Eye, FileSpreadsheet, Landmark, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";

const OPPORTUNITIES = [
  {
    id: "OPP-EF-01",
    buyer: "Tenke Fungurume Mining (Signataire Engagements)",
    title: "Lot 3 — Uniformes de travail et équipements de protection (6 000 unités/an)",
    province: "Lualaba",
    deadline: "2027-03-20",
    reserved: true,
  },
  {
    id: "OPP-EF-02",
    buyer: "SNEL SA (Acheteur public)",
    title: "Fourniture de tenues de sécurité et nettoyage de postes HT (Kinshasa)",
    province: "Kinshasa",
    deadline: "2027-04-05",
    reserved: true,
  },
];

export default function ElleFournitMarchePage() {
  const { push } = useToast();
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [visibleInDirectory, setVisibleInDirectory] = useState(true);
  const [showCapacity, setShowCapacity] = useState(true);
  const [showCompliance, setShowCompliance] = useState(true);
  const [groupements, setGroupements] = useState([
    { id: "GRP-01", name: "Consortium Textile & EPI Lualaba", members: 4, capacity: "10 000 uniformes / an" },
  ]);
  const [newGroupName, setNewGroupName] = useState("");
  const [contracts, setContracts] = useState([
    { id: "CTR-2026-01", buyer: "Kamoa Copper SA", subject: "Tenues haute visibilité (lot pilote)", amountUsd: 42000, date: "2026-10-18" },
  ]);
  const [contractBuyer, setContractBuyer] = useState("");
  const [contractSubject, setContractSubject] = useState("");
  const [contractAmount, setContractAmount] = useState("");

  const addGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setGroupements((prev) => [{ id: `GRP-0${prev.length + 1}`, name: newGroupName.trim(), members: 1, capacity: "En constitution" }, ...prev]);
    setNewGroupName("");
    push({ variant: "success", title: "Groupement créé", description: "Fiche de groupement prête pour vos co-fournisseuses." });
  };

  const addContract = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractBuyer.trim() || !contractSubject.trim()) return;
    setContracts((prev) => [
      {
        id: `CTR-2027-0${prev.length + 1}`,
        buyer: contractBuyer.trim(),
        subject: contractSubject.trim(),
        amountUsd: Number(contractAmount) || 0,
        date: new Date().toISOString().slice(0, 10),
      },
      ...prev,
    ]);
    setContractBuyer("");
    setContractSubject("");
    setContractAmount("");
    push({ variant: "success", title: "Contrat déclaré", description: "Pris en compte pour les indicateurs du parcours Elle Fournit." });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Groupements, Opportunités & Répertoire</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Consultations réservées aux participantes, groupements de fournisseuses, financement et fiche publique au répertoire des acheteurs.
        </p>
      </div>

      {/* Opportunités réservées */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Briefcase className="h-4 w-4 text-primary" aria-hidden />
            Consultations réservées aux participantes Elle Fournit
          </CardTitle>
          <CardDescription>Publiées par les acheteurs privés et publics signataires des Engagements Elle Fournit.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {OPPORTUNITIES.map((opp) => {
            const done = appliedIds.includes(opp.id);
            return (
              <div key={opp.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">{opp.id}</span>
                    <Badge tone="primary">Lot réservé Elle Fournit</Badge>
                    <span className="text-xs text-muted-foreground">{opp.province}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-foreground">{opp.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {opp.buyer} · Clôture : {opp.deadline}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={done ? "outline" : "primary"}
                  onClick={() => {
                    if (!done) setAppliedIds((prev) => [...prev, opp.id]);
                    push({ variant: "success", title: "Manifestation d'intérêt enregistrée", description: opp.title });
                  }}
                >
                  {done ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden /> Offre déposée
                    </>
                  ) : (
                    "Manifester mon intérêt"
                  )}
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Groupements de fournisseuses */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-primary" aria-hidden />
              Groupements de fournisseuses
            </CardTitle>
            <CardDescription>Associez-vous à d&apos;autres entreprises de femmes pour atteindre les volumes demandés.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={addGroup} className="flex gap-2">
              <input
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Nom d'un nouveau groupement..."
                className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              <Button type="submit" size="sm">Créer</Button>
            </form>
            <ul className="divide-y divide-border text-sm">
              {groupements.map((g) => (
                <li key={g.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium text-foreground">{g.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {g.members} entreprise(s) · Capacité : {g.capacity}
                    </p>
                  </div>
                  <Badge tone="success">Actif</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Ma fiche au répertoire (Chapitre 4.1) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Eye className="h-4 w-4 text-primary" aria-hidden />
              Ma fiche au répertoire des fournisseuses
            </CardTitle>
            <CardDescription>
              Consultable uniquement par les acheteurs connectés et validés. Aucune donnée d&apos;inclusion n&apos;est affichée.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-lg bg-[#0C1B33] p-3 text-white">
              <span className="font-semibold">Badge « Elle Fournit »</span>
              <Badge tone="success">Activé</Badge>
            </div>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-3">
              <span>Rendre ma fiche visible aux acheteurs validés</span>
              <input type="checkbox" checked={visibleInDirectory} onChange={(e) => setVisibleInDirectory(e.target.checked)} className="h-4 w-4 accent-primary" />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-3">
              <span>Afficher mes capacités mensuelles de production</span>
              <input type="checkbox" checked={showCapacity} onChange={(e) => setShowCapacity(e.target.checked)} className="h-4 w-4 accent-primary" />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-3">
              <span>Afficher le statut « Documents de conformité à jour »</span>
              <input type="checkbox" checked={showCompliance} onChange={(e) => setShowCompliance(e.target.checked)} className="h-4 w-4 accent-primary" />
            </label>
          </CardContent>
        </Card>
      </div>

      {/* Mes contrats & Financement */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden />
              Mes contrats obtenus
            </CardTitle>
            <CardDescription>Déclarez vos contrats et bons de commande avec justificatif.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={addContract} className="grid gap-2 sm:grid-cols-3">
              <input
                value={contractBuyer}
                onChange={(e) => setContractBuyer(e.target.value)}
                placeholder="Acheteur"
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              <input
                value={contractSubject}
                onChange={(e) => setContractSubject(e.target.value)}
                placeholder="Objet du contrat"
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  value={contractAmount}
                  onChange={(e) => setContractAmount(e.target.value)}
                  placeholder="USD"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <Button type="submit" size="sm">Déclarer</Button>
              </div>
            </form>
            <ul className="divide-y divide-border text-sm">
              {contracts.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium text-foreground">{c.subject}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.buyer} · {c.date}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-foreground">{c.amountUsd.toLocaleString("fr-FR")} USD</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Landmark className="h-4 w-4 text-primary" aria-hidden />
              Financement & Cash-Flow Direct
            </CardTitle>
            <CardDescription>Accès aux banques, FOGEC, FPI, Fonds de mise à niveau et Cash-Flow Direct.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="rounded-lg border border-border p-3">
              <p className="font-semibold text-foreground">Banques & Fonds de garantie (FOGEC / FPI)</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Préfinancement de bons de commande et équipements de production.</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-foreground">Service Cash-Flow Direct</p>
                <Badge tone="warning">À partir du 31 déc. 2027</Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Affacturage et paiement accéléré sur factures validées par les donneurs d&apos;ordre signataires.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Building2 className="h-4 w-4 text-primary" aria-hidden />
              <span>Mise en relation accompagnée par votre mentore et l&apos;équipe Elle Fournit.</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
