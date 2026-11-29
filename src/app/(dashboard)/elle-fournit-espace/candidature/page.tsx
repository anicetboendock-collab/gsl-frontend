"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ExternalLink, FileCheck2, Lock, ShieldAlert } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { ELLE_FOURNIT_FORM_PATH } from "@/lib/elle-fournit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";

const CHECKLIST_PIECES = [
  "Statuts à jour et, le cas échéant, leurs modifications",
  "Extrait récent du RCCM",
  "Procès-verbal de nomination de la dirigeante",
  "Registre des associés ou liste certifiée des associés",
  "Attestation bancaire indiquant les signataires du compte",
  "Pièce d'identité de chaque associée et de la dirigeante",
  "Preuve des apports au capital (relevé, acte notarié)",
  "Pacte d'associés, procurations ou conventions de gestion, s'ils existent",
];

export default function ElleFournitCandidatureFormPage() {
  const { user } = useSession();
  const { push } = useToast();
  const [saved, setSaved] = useState(false);

  // Formulaire GCL-EF-FORM-2026-01 (7 chapitres)
  const [companyName, setCompanyName] = useState(
    user?.fullName.split("—")[1]?.trim() || "Katanga Protective Gear SARL",
  );
  const [legalForm, setLegalForm] = useState("SARL");
  const [rccm, setRccm] = useState("CD/KZI/RCCM/21-B-0148");
  const [nif, setNif] = useState("A2109482K");
  const [womenCapitalPct, setWomenCapitalPct] = useState(80);
  const [womenVotesPct, setWomenVotesPct] = useState(80);
  const [hasPortage, setHasPortage] = useState("Non");
  const [directorName, setDirectorName] = useState(user?.fullName.split("—")[0]?.trim() || "Chantal Kabange");
  const [directorSince, setDirectorSince] = useState("2021-04-12");
  const [directorTime, setDirectorTime] = useState("Plein temps");
  const [generalProxy, setGeneralProxy] = useState("Non");
  const [decisionsControl, setDecisionsControl] = useState("La dirigeante principale et l'assemblée des associées (majorité féminine)");
  const [sharesPremises, setSharesPremises] = useState("Non");
  const [checkedPieces, setCheckedPieces] = useState<string[]>([
    CHECKLIST_PIECES[0]!,
    CHECKLIST_PIECES[1]!,
    CHECKLIST_PIECES[3]!,
    CHECKLIST_PIECES[5]!,
  ]);
  const [honourSigned, setHonourSigned] = useState(true);
  const [zeroChildLabor, setZeroChildLabor] = useState(true);

  const isEligible = womenCapitalPct >= 51 && womenVotesPct >= 51 && hasPortage === "Non";

  const togglePiece = (p: string) => {
    setCheckedPieces((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!honourSigned || !zeroChildLabor) {
      push({ variant: "error", title: "Déclaration incomplète", description: "Veuillez cocher la déclaration sur l'honneur et l'engagement zéro travail des enfants." });
      return;
    }
    setSaved(true);
    push({ variant: "success", title: "Déclaration GCL-EF-FORM-2026-01 enregistrée", description: "Transmise à l'équipe de vérification Elle Fournit (strictement confidentielle)." });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Ma candidature & Propriété effective</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Dossier Bootcamp Elle Fournit 2027 et déclaration anti-prête-nom (référence <span className="font-mono font-semibold">GCL-EF-FORM-2026-01</span>).
          </p>
        </div>
        <Link
          href={ELLE_FOURNIT_FORM_PATH}
          className="focus-ring inline-flex h-9 items-center gap-2 rounded-lg bg-[#0C1B33] px-4 text-sm font-semibold text-white hover:bg-[#132647]"
        >
          <ExternalLink className="h-4 w-4 text-[#F0C000]" aria-hidden />
          Formulaire de candidature 8 étapes
        </Link>
      </div>

      {/* Note de confidentialité du formulaire GCL-EF-FORM-2026-01 */}
      <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="font-semibold text-foreground">Confidentialité stricte (GCL-EF-FORM-2026-01)</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Les informations de ce formulaire sont réservées à l&apos;équipe de vérification d&apos;Elle Fournit. Elles ne sont communiquées à aucun acheteur ni partenaire.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Chapitre 1 : Identification */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Chapitre 1 · Identification de l&apos;entreprise</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Raison sociale</label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Forme juridique</label>
              <select
                value={legalForm}
                onChange={(e) => setLegalForm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="SARL">SARL</option>
                <option value="SA">SA</option>
                <option value="SAS">SAS</option>
                <option value="Coopérative">Coopérative (y compris minière artisanale)</option>
                <option value="Établissement">Établissement individuel</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Numéro RCCM</label>
              <input
                value={rccm}
                onChange={(e) => setRccm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Numéro d&apos;impôt (NIF)</label>
              <input
                value={nif}
                onChange={(e) => setNif(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
              />
            </div>
          </CardContent>
        </Card>

        {/* Chapitre 2 : La propriété */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Chapitre 2 · La propriété (seuil minimum 51 %)</CardTitle>
                <CardDescription>Cohérent avec l&apos;ISO IWA 34 : capital et droits de vote détenus par des femmes.</CardDescription>
              </div>
              {isEligible ? (
                <Badge tone="success">Conforme (≥ 51 %)</Badge>
              ) : (
                <Badge tone="danger">Non conforme (&lt; 51 % ou portage)</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Part du capital détenue par des femmes (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={womenCapitalPct}
                onChange={(e) => setWomenCapitalPct(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Droits de vote détenus par des femmes (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={womenVotesPct}
                onChange={(e) => setWomenVotesPct(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Parts détenues pour le compte d&apos;un tiers (portage) ?</label>
              <select
                value={hasPortage}
                onChange={(e) => setHasPortage(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="Non">Non</option>
                <option value="Oui">Oui</option>
              </select>
            </div>
          </CardContent>
        </Card>

        {/* Chapitres 3, 4 & 5 : Direction, Contrôle & Indépendance */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Chapitres 3, 4 & 5 · Direction, Contrôle et Indépendance</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Nom de la dirigeante principale</label>
              <input
                value={directorName}
                onChange={(e) => setDirectorName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">En fonction depuis le</label>
              <input
                type="date"
                value={directorSince}
                onChange={(e) => setDirectorSince(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Temps consacré à l&apos;entreprise</label>
              <select
                value={directorTime}
                onChange={(e) => setDirectorTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="Plein temps">Plein temps</option>
                <option value="Mi-temps">Mi-temps</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Procuration générale donnée à une autre personne ?</label>
              <select
                value={generalProxy}
                onChange={(e) => setGeneralProxy(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="Non">Non</option>
                <option value="Oui">Oui</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Qui décide des investissements, emprunts et embauche des cadres ?</label>
              <input
                value={decisionsControl}
                onChange={(e) => setDecisionsControl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Partage de locaux, personnel ou équipements avec une autre entreprise ?</label>
              <select
                value={sharesPremises}
                onChange={(e) => setSharesPremises(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="Non">Non — entreprise totalement indépendante</option>
                <option value="Oui">Oui — avec contrat écrit déclaré</option>
              </select>
            </div>
          </CardContent>
        </Card>

        {/* Chapitre 6 : Pièces à joindre */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Chapitre 6 · Pièces justificatives ({checkedPieces.length} / {CHECKLIST_PIECES.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-2">
              {CHECKLIST_PIECES.map((piece) => {
                const checked = checkedPieces.includes(piece);
                return (
                  <li key={piece}>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-sm hover:bg-surface-muted/40">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePiece(piece)}
                        className="mt-0.5 h-4 w-4 accent-primary"
                      />
                      <span>{piece}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>

        {/* Chapitre 7 : Déclaration sur l'honneur */}
        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-5 w-5 text-amber-700" aria-hidden />
              Chapitre 7 · Déclaration sur l&apos;honneur et engagements
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={honourSigned}
                onChange={(e) => setHonourSigned(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                Je déclare sur l&apos;honneur que l&apos;entreprise est réellement détenue, dirigée et contrôlée par des femmes, et je m&apos;engage à informer l&apos;équipe Elle Fournit sous 30 jours de tout changement de propriété ou de direction.
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={zeroChildLabor}
                onChange={(e) => setZeroChildLabor(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span className="font-medium">
                Engagement « zéro travail des enfants » : je m&apos;engage à ne jamais faire travailler d&apos;enfants dans mon entreprise ni chez mes sous-traitants.
              </span>
            </label>

            {!isEligible && (
              <div className="flex items-center gap-2 rounded-lg bg-red-100 p-3 text-xs text-red-900">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
                Attention : la part de capital ou de droits de vote détenue par des femmes doit être d&apos;au moins 51 % sans portage pour la Catégorie A.
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit">
                <FileCheck2 className="h-4 w-4" aria-hidden />
                Enregistrer ma déclaration GCL-EF-FORM-2026-01
              </Button>
              {saved && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  Déclaration enregistrée
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
