"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, FileCheck2 } from "lucide-react";
import {
  CHECKLIST_PIECES,
  EMPTY_OWNERSHIP,
  isOwnershipEligible,
  ownershipStepErrors,
  type OwnershipDraft,
  type OwnershipStep,
} from "@/lib/elle-fournit-ownership";
import type { FormErrors } from "@/lib/parrain-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";

const YES_NO = ["Non", "Oui"];

/**
 * Déclaration de propriété effective GCL-EF-FORM-2026-01, en modale à étapes. Aucun appel d'API n'existe pour ce
 * formulaire : rien n'est enregistré ni transmis, et l'écran le dit. Aucune case n'est pré-cochée.
 */
export function OwnershipDeclarationModal() {
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<OwnershipDraft>(EMPTY_OWNERSHIP);
  const [errors, setErrors] = useState<FormErrors>({});
  const [complete, setComplete] = useState(false);
  const set = (patch: Partial<OwnershipDraft>) => {
    setForm((f) => ({ ...f, ...patch }));
    setComplete(false);
  };
  const check = (step: OwnershipStep) => () => {
    const next = ownershipStepErrors(step, form);
    setErrors(next);
    return Object.keys(next).length === 0;
  };
  const eligible = isOwnershipEligible(form);

  const input = (key: "companyName" | "rccm" | "nif" | "womenCapitalPct" | "womenVotesPct" | "directorName" | "directorSince" | "decisionsControl", label: string, type = "text") => (
    <div className="min-w-0">
      <Label htmlFor={`own-${key}`}>{label}</Label>
      <Input
        id={`own-${key}`}
        type={type}
        {...(type === "number" ? { min: 0, max: 100 } : {})}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `own-${key}-error` : undefined}
        value={form[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
      <FieldError id={`own-${key}-error`} message={errors[key]} />
    </div>
  );
  const select = (key: "legalForm" | "hasPortage" | "directorTime" | "generalProxy" | "sharesPremises", label: string, options: string[]) => (
    <div className="min-w-0">
      <Label htmlFor={`own-${key}`}>{label}</Label>
      <Select id={`own-${key}`} aria-invalid={errors[key] ? true : undefined} value={form[key]} onChange={(e) => set({ [key]: e.target.value })}>
        <option value="">Choisir…</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </Select>
      <FieldError id={`own-${key}-error`} message={errors[key]} />
    </div>
  );
  const consent = (key: "honourSigned" | "zeroChildLabor", label: string) => (
    <div>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={form[key]} onChange={(e) => set({ [key]: e.target.checked })} />
        <span>{label}</span>
      </label>
      <FieldError id={`own-${key}-error`} message={errors[key]} />
    </div>
  );

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" onClick={() => setOpen(true)}>
        <FileCheck2 className="h-4 w-4" aria-hidden />
        Remplir la déclaration GCL-EF-FORM-2026-01
      </Button>
      {complete && (
        <span role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
          Déclaration complète à l&apos;écran, non transmise
        </span>
      )}
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="Déclaration de propriété effective"
        description="GCL-EF-FORM-2026-01 · démonstration : rien n'est enregistré ni transmis."
        submitLabel="Terminer (démonstration)"
        onSubmit={() => {
          setComplete(true);
          setOpen(false);
          push({ variant: "warning", title: "Démonstration : rien n'a été transmis", description: "La candidature réelle se dépose avec le formulaire en huit étapes." });
        }}
        steps={[
          {
            id: "identification",
            label: "Identification",
            validate: check("identification"),
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                {input("companyName", "Raison sociale")}
                {select("legalForm", "Forme juridique", ["SARL", "SA", "SAS", "Coopérative", "Établissement"])}
                {input("rccm", "Numéro RCCM")}
                {input("nif", "Numéro d'impôt (NIF)")}
              </div>
            ),
          },
          {
            id: "propriete",
            label: "Propriété",
            validate: check("propriete"),
            content: (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">Seuil minimum de 51 % (capital et droits de vote détenus par des femmes, ISO IWA 34).</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {input("womenCapitalPct", "Part du capital détenue par des femmes (%)", "number")}
                  {input("womenVotesPct", "Droits de vote détenus par des femmes (%)", "number")}
                  {select("hasPortage", "Parts détenues pour le compte d'un tiers (portage) ?", YES_NO)}
                </div>
                {form.womenCapitalPct && form.womenVotesPct && form.hasPortage && (
                  <Badge tone={eligible ? "success" : "danger"}>{eligible ? "Conforme (≥ 51 %)" : "Non conforme (< 51 % ou portage)"}</Badge>
                )}
              </div>
            ),
          },
          {
            id: "direction",
            label: "Direction et contrôle",
            validate: check("direction"),
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                {input("directorName", "Nom de la dirigeante principale")}
                {input("directorSince", "En fonction depuis le", "date")}
                {select("directorTime", "Temps consacré à l'entreprise", ["Plein temps", "Mi-temps"])}
                {select("generalProxy", "Procuration générale donnée à une autre personne ?", YES_NO)}
                {input("decisionsControl", "Qui décide des investissements, emprunts et embauche des cadres ?")}
                {select("sharesPremises", "Partage de locaux, personnel ou équipements avec une autre entreprise ?", YES_NO)}
              </div>
            ),
          },
          {
            id: "pieces",
            label: "Pièces",
            content: (
              <fieldset>
                <legend className="mb-2 text-sm font-medium">
                  Pièces justificatives réunies ({form.pieces.length} / {CHECKLIST_PIECES.length})
                </legend>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {CHECKLIST_PIECES.map((piece) => (
                    <li key={piece}>
                      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-sm">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 accent-primary"
                          checked={form.pieces.includes(piece)}
                          onChange={(e) => set({ pieces: e.target.checked ? [...form.pieces, piece] : form.pieces.filter((x) => x !== piece) })}
                        />
                        <span>{piece}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            ),
          },
          {
            id: "declaration",
            label: "Déclaration",
            validate: check("declaration"),
            content: (
              <div className="space-y-3 text-sm">
                {consent(
                  "honourSigned",
                  "Je déclare sur l'honneur que l'entreprise est réellement détenue, dirigée et contrôlée par des femmes, et je m'engage à informer l'équipe Elle Fournit sous 30 jours de tout changement de propriété ou de direction.",
                )}
                {consent("zeroChildLabor", "Engagement « zéro travail des enfants » : je m'engage à ne jamais faire travailler d'enfants dans mon entreprise ni chez mes sous-traitants.")}
                {!eligible && (
                  <p className="flex items-start gap-2 rounded-lg bg-danger/5 p-3 text-danger">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    La part de capital ou de droits de vote détenue par des femmes doit être d&apos;au moins 51 % sans portage pour la Catégorie A.
                  </p>
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
