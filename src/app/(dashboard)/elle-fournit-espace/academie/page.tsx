"use client";

import { useState } from "react";
import { Award, CalendarDays, CheckCircle2, HeartHandshake, Mail, QrCode, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoEntryModal } from "@/components/elle-fournit/espace/demo-entry-modal";
import { useToast } from "@/components/ui/toast";

const MODULES = [
  { code: "MOD-01", title: "Qualité et contrôle des livrables", duration: "4 h", status: "VALIDÉ", qr: "EF27-ATT-Q01" },
  { code: "MOD-02", title: "Hygiène, sécurité et environnement (HSE)", duration: "4 h", status: "VALIDÉ", qr: "EF27-ATT-HSE02" },
  { code: "MOD-03", title: "Réponse aux appels d'offres (privés & publics)", duration: "6 h", status: "EN COURS" },
  { code: "MOD-04", title: "Calcul du prix de revient et marges", duration: "4 h", status: "EN COURS" },
  { code: "MOD-05", title: "Comptabilité et gestion de trésorerie", duration: "6 h", status: "PLANIFIÉ" },
  { code: "MOD-06", title: "Présence numérique et catalogue fournisseuse", duration: "3 h", status: "PLANIFIÉ" },
  { code: "MOD-07", title: "Santé et sécurité des femmes sur les sites", duration: "3 h", status: "VALIDÉ", qr: "EF27-ATT-SSF07" },
];

export default function ElleFournitAcademiePage() {
  const { push } = useToast();
  const [notes, setNotes] = useState([
    { id: "n1", date: "2026-11-25", summary: "Revue du dossier de conformité ARSP et préparation de la fiche de prix de revient." },
    { id: "n2", date: "2026-12-02", summary: "Préparation des rencontres d'affaires B2B du Bootcamp Kolwezi (8–12 mars 2027)." },
  ]);
  const addNote = (summary: string) => {
    setNotes((prev) => [{ id: String(Date.now()), date: new Date().toISOString().slice(0, 10), summary }, ...prev]);
    push({ variant: "warning", title: "Compte rendu affiché (démonstration)", description: "Rien n'est enregistré." });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Académie Elle Fournit & Mentorat</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Formations courtes et pratiques avec attestations vérifiables par QR code, et accompagnement par une femme cadre d&apos;une grande entreprise.
        </p>
      </div>

      {/* Académie */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="h-5 w-5 text-primary" aria-hidden />
            Modules de l&apos;Académie Elle Fournit (7 modules)
          </CardTitle>
          <CardDescription>Présence validée et attestations téléchargeables avec code QR de vérification.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {MODULES.map((m) => (
            <div key={m.code} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-primary">{m.code}</span>
                  <span className="text-sm font-medium text-foreground">{m.title}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">Durée : {m.duration}</p>
              </div>
              <div className="flex items-center gap-2">
                {m.status === "VALIDÉ" ? (
                  <>
                    <Badge tone="success">
                      <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden /> Validé
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => push({ variant: "success", title: "Attestation vérifiable", description: `Code QR : ${m.qr}` })}
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden /> Attestation
                    </Button>
                  </>
                ) : m.status === "EN COURS" ? (
                  <Badge tone="primary">En cours</Badge>
                ) : (
                  <Badge tone="muted">Planifié</Badge>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Ma mentore */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-3xl border-[#f3c4d7] bg-white/95 shadow-[0_6px_20px_rgba(214,51,108,0.08)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-[#a61e55]">
              <UserCheck className="h-5 w-5 text-[#d6336c]" aria-hidden />
              Ma mentore désignée
            </CardTitle>
            <CardDescription className="text-[#7a4a64]">Femme cadre des achats ou des opérations d&apos;une entreprise signataire.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="rounded-3xl border border-[#f3a6c2] bg-gradient-to-br from-[#fde4ee] to-[#f3e8fd] p-4 text-[#3d1b32]">
              <p className="font-display text-base font-bold text-[#a61e55]">✿ Mme Béatrice Ilunga</p>
              <p className="text-xs text-[#7a4a64]">Directrice Adjointe des Approvisionnements · Secteur Minier (Lualaba)</p>
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#3d1b32]/85">
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5 text-[#d6336c]" aria-hidden />
                  mentorat@ellefournit.demo.cd
                </span>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5 text-[#8a3fb8]" aria-hidden />
                  Prochaine rencontre : 12 déc. 2026 à 14 h 00
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#e0d0f7] bg-[#f6efff] p-3 text-xs text-[#7a4a64]">
              <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-[#8a3fb8]" aria-hidden />
              <span>
                Rappel (chapitre 10) : votre mentore peut vous orienter vers la Cellule d&apos;écoute du Programme (0999 900 057, WhatsApp 24 h/24) si besoin, en toute confidentialité.
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Comptes rendus de mentorat</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <DemoEntryModal
              id="ef-note"
              trigger="Ajouter un compte rendu"
              title="Ajouter un compte rendu de séance"
              submitLabel="Ajouter"
              fields={[{ name: "summary", label: "Compte rendu", type: "textarea", required: true }]}
              onSubmit={(v) => addNote(v.summary!)}
            />
            <ul className="divide-y divide-border text-sm">
              {notes.map((n) => (
                <li key={n.id} className="py-2.5">
                  <p className="font-mono text-xs text-muted-foreground">{n.date}</p>
                  <p className="mt-0.5 text-foreground">{n.summary}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
