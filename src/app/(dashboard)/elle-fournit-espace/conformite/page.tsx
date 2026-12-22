"use client";

import { useState } from "react";
import { Calendar, CheckCircle2, Clock, ShieldCheck, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoEntryModal } from "@/components/elle-fournit/espace/demo-entry-modal";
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
  const [rdv, setRdv] = useState<string | null>(null);

  const cycleStatus = (code: string) => {
    setDocs((prev) =>
      prev.map((d) => {
        if (d.code !== code) return d;
        const next: DocStatus = d.status === "MANQUANT" ? "EN_COURS" : d.status === "EN_COURS" ? "OBTENU" : "OBTENU";
        return { ...d, status: next };
      }),
    );
    push({ variant: "warning", title: "Démonstration : aucun fichier n'est déposé", description: `Seul l'affichage change pour ${code}.` });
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

      <Card className="rounded-3xl border-[#f3a6c2] bg-gradient-to-br from-[#fde4ee] via-[#fff4f8] to-[#f3e8fd] text-[#3d1b32] shadow-[0_6px_20px_rgba(214,51,108,0.10)]">
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#a61e55]">✿ Progression conformité</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#d6336c]">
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
        <CardContent className="space-y-3 text-sm">
          {rdv && <p role="status">Essai de démonstration ({rdv}) : aucune demande de rendez-vous n&apos;a été envoyée.</p>}
          <DemoEntryModal
            id="ef-rdv"
            trigger="Demander un rendez-vous"
            title="Demander un rendez-vous"
            submitLabel="Terminer (démonstration)"
            fields={[
              { name: "date", label: "Date souhaitée", type: "date", required: true },
              { name: "site", label: "Modalité / Site", options: ["Kolwezi (Clinique Lualaba)", "Kinshasa (IGCL Lingwala)", "À distance (Visio / WhatsApp)"], required: true },
            ]}
            onSubmit={(v) => {
              setRdv(`${v.date} · ${v.site}`);
              push({ variant: "warning", title: "Démonstration : aucun rendez-vous n'est réservé" });
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
