"use client";

import { useId, useState } from "react";
import { Send, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { OPINION_ROLE_LABELS, RECOMMENDATIONS, type Deliverable, type FollowUpDetail, type Recommendation } from "@/lib/followup";
import { Button } from "@/components/ui/button";
import { HelpText, Label, Select, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";

const MAX_BYTES = 50 * 1024 * 1024;

/** Depot d'une version par le boursier : televersement (POST /documents) puis rattachement au livrable. */
export function DepositForm({
  deliverable,
  onDone,
  defaultOpen = true,
}: {
  deliverable: Deliverable;
  onDone: (detail: FollowUpDetail) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const { push } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    if (file.size > MAX_BYTES) {
      push({ variant: "error", title: "Fichier trop volumineux", description: "50 Mo au plus." });
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("confidentiality", "CONFIDENTIAL");
      const uploaded = await apiClient.upload<{ id: string }>("/documents", form);
      const res = await apiClient.post<FollowUpDetail>(`/suivis/livrables/${deliverable.id}/depots`, {
        documentId: uploaded.data!.id,
        note: note.trim(),
      });
      push({ variant: "success", title: "Livrable déposé", description: "Votre encadreur et le Programme sont prévenus." });
      setFile(null);
      setNote("");
      onDone(res.data!);
    } catch (error) {
      push({ variant: "error", title: "Dépôt impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Upload className="h-4 w-4" aria-hidden /> {deliverable.versions.length ? "Déposer une nouvelle version" : "Déposer ce livrable"}
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl bg-primary-50/40 p-3" data-testid={`deposit-form-${deliverable.order}`}>
      <p className="text-sm font-medium text-foreground">
        {deliverable.versions.length ? "Déposer une nouvelle version" : "Déposer ce livrable"}
      </p>
      <div>
        <Label htmlFor={`${id}-file`}>Fichier (PDF, Word…)</Label>
        <input
          id={`${id}-file`}
          type="file"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full min-w-0 text-sm"
        />
        <HelpText>Le fichier est vérifié (type réel, antivirus) et chiffré avant d&apos;être transmis aux évaluateurs.</HelpText>
      </div>
      <div>
        <Label htmlFor={`${id}-note`}>Note aux évaluateurs (facultatif)</Label>
        <Textarea id={`${id}-note`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={3000} className="min-h-[60px]" />
      </div>
      <Button type="submit" size="sm" loading={busy} disabled={!file}>
        <Upload className="h-4 w-4" aria-hidden /> Déposer
      </Button>
    </form>
  );
}

/** Avis d'un evaluateur (encadreur, tuteur industriel, laboratoire) : grille du dossier, commentaire, recommandation. */
export function OpinionForm({
  followUp,
  deliverable,
  onDone,
}: {
  followUp: FollowUpDetail;
  deliverable: Deliverable;
  onDone: (detail: FollowUpDetail) => void;
}) {
  const id = useId();
  const { push } = useToast();
  const criteria = followUp.grid.criteria;
  const [scores, setScores] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [recommendation, setRecommendation] = useState<Recommendation | "">("");
  const [busy, setBusy] = useState(false);
  const role = followUp.viewer.opinionRole;
  const complete = criteria.every((c) => scores[c.code] !== undefined && scores[c.code] !== "") && comment.trim().length >= 5 && recommendation;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete) return;
    setBusy(true);
    try {
      const res = await apiClient.post<FollowUpDetail>(`/suivis/livrables/${deliverable.id}/avis`, {
        scores: Object.fromEntries(criteria.map((c) => [c.code, Number(scores[c.code])])),
        comment: comment.trim(),
        recommendation,
      });
      push({ variant: "success", title: "Avis enregistré", description: "Le Programme en tiendra compte pour sa décision." });
      onDone(res.data!);
    } catch (error) {
      push({ variant: "error", title: "Avis impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl bg-accent-50/40 p-3" data-testid={`opinion-form-${deliverable.order}`}>
      <p className="text-sm font-medium text-foreground">
        Votre avis{role ? ` (${OPINION_ROLE_LABELS[role].toLowerCase()})` : ""} sur la version {deliverable.versions[deliverable.versions.length - 1]?.number ?? 1}
      </p>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Grille d&apos;évaluation (version {followUp.grid.version})</legend>
        {criteria.map((c) => (
          <div key={c.code} className="min-w-0">
            <Label htmlFor={`${id}-${c.code}`}>
              {c.label} (sur {c.max})
            </Label>
            <Select id={`${id}-${c.code}`} value={scores[c.code] ?? ""} onChange={(e) => setScores({ ...scores, [c.code]: e.target.value })} required>
              <option value="">Note…</option>
              {Array.from({ length: c.max + 1 }, (_, n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </div>
        ))}
      </fieldset>
      <div>
        <Label htmlFor={`${id}-comment`}>Commentaire</Label>
        <Textarea id={`${id}-comment`} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={5000} required />
      </div>
      <div className="sm:max-w-xs">
        <Label htmlFor={`${id}-recommendation`}>Recommandation</Label>
        <Select id={`${id}-recommendation`} value={recommendation} onChange={(e) => setRecommendation(e.target.value as Recommendation)} required>
          <option value="">Choisir…</option>
          {RECOMMENDATIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" size="sm" variant="accent" loading={busy} disabled={!complete}>
        <Send className="h-4 w-4" aria-hidden /> Envoyer mon avis
      </Button>
    </form>
  );
}
