"use client";

import { useState } from "react";
import { Calendar, CheckCircle2, Clock, ShieldCheck, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";

type DocStatus = "OBTENU" | "EN_COURS" | "MANQUANT";

interface ComplianceDoc {
  code: string;
  label: string;
  authority: string;
  status: DocStatus;
  refNumber?: string;
}

const INITIAL_DOCS: ComplianceDoc[] = [
  { code: "RCCM", label: "Registre du commerce et du crédit mobilier (RCCM)", authority: "Guichet Unique de Création d'Entreprise", status: "OBTENU", refNumber: "CD/KZI/RCCM/21-B-0148" },
  { code: "NIF", label: "Numéro d'impôt (NIF)", authority: "Direction Générale des Impôts (DGI)", status: "OBTENU", refNumber: "A2109482K" },
  { code: "CNSS", label: "Affiliation à la CNSS", authority: "Caisse Nationale de Sécurité Sociale", status: "OBTENU", refNumber: "CNSS-LUA-88412" },
  { code: "ARSP", label: "Attestation d'enregistrement ARSP", authority: "Autorité de Régulation de la Sous-Traitance dans le Secteur Privé", status: "EN_COURS" },
  { code: "QUITUS", label: "Quitus fiscal", authority: "DGI", status: "MANQUANT" },
  { code: "BANQUE", label: "Compte bancaire au nom de l'entreprise", authority: "Banque commerciale agréée", status: "OBTENU", refNumber: "Attestation RIB jointe" },
];

export default function ElleFournitConformitePage() {
  const { push } = useToast();
  const [docs, setDocs] = useState<ComplianceDoc[]>(INITIAL_DOCS);
  const [rdvDate, setRdvDate] = useState("2026-12-10");
  const [rdvSite, setRdvSite] = useState("Kolwezi (Clinique Lualaba)");
  const [rdvBooked, setRdvBooked] = useState(false);

  const cycleStatus = (code: string) => {
    setDocs((prev) =>
      prev.map((d) => {
        if (d.code !== code) return d;
        const next: DocStatus = d.status === "MANQUANT" ? "EN_COURS" : d.status === "EN_COURS" ? "OBTENU" : "OBTENU";
        return { ...d, status: next };
      }),
    );
    push({ variant: "success", title: "Pièce mise à jour", description: `Statut actualisé pour ${code}.` });
  };

  const obtainedCount = docs.filter((d) => d.status === "OBTENU").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Ma conformité & Clinique de conformité</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Obtenez les documents exigés par les grands acheteurs avec l&apos;appui de la Clinique de conformité Elle Fournit.
        </p>
      </div>

      <Card className="bg-[#0C1B33] text-white">
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-[#F0C000]">Progression conformité</p>
            <p className="mt-1 font-display text-2xl font-bold">
              {obtainedCount} / {docs.length} pièces obtenues
            </p>
          </div>
          <Badge tone={obtainedCount === docs.length ? "success" : "primary"}>
            {obtainedCount === docs.length ? "Dossier complet" : "Accompagnement clinique actif"}
          </Badge>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
            Documents de conformité légale et fiscale
          </CardTitle>
          <CardDescription>Statuts : Manquant, En cours ou Obtenu.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {docs.map((doc) => (
            <div key={doc.code} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-primary">{doc.code}</span>
                  <span className="text-sm font-medium text-foreground">{doc.label}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {doc.authority} {doc.refNumber ? `· Réf. ${doc.refNumber}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {doc.status === "OBTENU" ? (
                  <Badge tone="success">
                    <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden /> Obtenu
                  </Badge>
                ) : doc.status === "EN_COURS" ? (
                  <Badge tone="primary">
                    <Clock className="mr-1 h-3 w-3" aria-hidden /> En cours
                  </Badge>
                ) : (
                  <Badge tone="danger">Manquant</Badge>
                )}
                {doc.status !== "OBTENU" && (
                  <Button size="sm" variant="outline" onClick={() => cycleStatus(doc.code)}>
                    <Upload className="h-3.5 w-3.5" aria-hidden />
                    {doc.status === "MANQUANT" ? "Démarrer" : "Déposer pièce"}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Calendar className="h-4 w-4 text-primary" aria-hidden />
            Prendre rendez-vous avec la Clinique de conformité
          </CardTitle>
          <CardDescription>Appui personnalisé pour l&apos;immatriculation, la fiscalité, la CNSS, l&apos;ARSP et le quitus.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Date souhaitée</label>
            <input
              type="date"
              value={rdvDate}
              onChange={(e) => setRdvDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Modalité / Site</label>
            <select
              value={rdvSite}
              onChange={(e) => setRdvSite(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="Kolwezi (Clinique Lualaba)">Kolwezi (Clinique Lualaba)</option>
              <option value="Kinshasa (IGCL Lingwala)">Kinshasa (IGCL Lingwala)</option>
              <option value="À distance (Visio / WhatsApp)">À distance (Visio / WhatsApp)</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              onClick={() => {
                setRdvBooked(true);
                push({ variant: "success", title: "Rendez-vous confirmé", description: `${rdvDate} · ${rdvSite}` });
              }}
              className="w-full"
            >
              {rdvBooked ? "Rendez-vous confirmé" : "Demander un rendez-vous"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
