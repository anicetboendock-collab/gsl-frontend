"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Flag, Phone, X } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { CELLULE_ECOUTE, formatDateTime } from "@/lib/ecoute";
import { RUP_CATEGORY_LABELS, RUP_MODE_LABELS, RUP_ORGAN_LABELS, RUP_STATUS_LABELS, type RupTracking } from "@/lib/signalements";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";

interface Submitted extends RupTracking {
  organLabel: string;
}

const EMPTY = { category: "HARASSMENT", identityMode: "NOMINATIVE", pseudonym: "", description: "", contact: "", concernsMinor: false };

/**
 * Rubrique « Signaler » (RUP), accessible en un clic depuis chaque tableau de bord : signalement nominatif, sous
 * pseudonyme ou anonyme, transmis au seul organe compétent ; accusé de réception sous 48 heures.
 */
export function ReportButton() {
  const [open, setOpen] = useState(false);
  // Lien direct depuis la carte « Signaler » de « Vos outils » : `?signaler=1` ouvre la fenetre.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("signaler") === "1") setOpen(true);
  }, []);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Flag className="h-4 w-4" /> Signaler
      </Button>
      {open && <ReportDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function ReportDialog({ onClose }: { onClose: () => void }) {
  const { push } = useToast();
  const [tab, setTab] = useState<"new" | "mine">("new");
  const [form, setForm] = useState(EMPTY);
  const [done, setDone] = useState<Submitted | null>(null);
  const [code, setCode] = useState("");
  const [tracked, setTracked] = useState<RupTracking | null>(null);
  const mine = useQuery({
    queryKey: ["rup-mine"],
    enabled: tab === "mine",
    queryFn: async () => (await apiClient.get<RupTracking[]>("/signalements/mes-signalements")).data ?? [],
  });
  const submit = useMutation({
    mutationFn: async () => (await apiClient.post<Submitted>("/signalements", form)).data,
    onSuccess: (data) => {
      setDone(data ?? null);
      setForm(EMPTY);
    },
    onError: (error) => push({ title: "Envoi impossible", description: errorMessage(error), variant: "error" }),
  });
  const track = useMutation({
    mutationFn: async () => (await apiClient.get<RupTracking>(`/signalements/suivi/${encodeURIComponent(code.trim())}`)).data,
    onSuccess: (data) => setTracked(data ?? null),
    onError: (error) => push({ title: "Code introuvable", description: errorMessage(error), variant: "error" }),
  });
  const organ = form.category === "HARASSMENT" ? "ETHICS" : form.category === "CORRUPTION" ? "ANTICORRUPTION" : "INCUBATOR";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-foreground/40 p-4" role="dialog" aria-modal="true" aria-labelledby="rup-title">
      <div className="mt-10 w-full max-w-2xl rounded-2xl bg-surface p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="rup-title" className="font-display text-xl font-bold">
              Signaler
            </h2>
            <p className="text-sm text-muted-foreground">Registre unique des plaintes et signalements (RUP)</p>
          </div>
          <button onClick={onClose} className="focus-ring rounded-lg p-1" aria-label="Fermer">
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm">
          {/* Cellule d'écoute (note GCL-SITE-2026-11-SM) : numéro dédié, distinct du numéro général du Programme. */}
          <Phone className="h-4 w-4 text-primary" /> Cellule d&apos;écoute, WhatsApp 24 h/24 :{" "}
          <a className="font-semibold text-primary" href={CELLULE_ECOUTE.whatsappHref} target="_blank" rel="noopener noreferrer">
            {CELLULE_ECOUTE.phone}
          </a>{" "}
          ·{" "}
          <a className="text-primary" href={CELLULE_ECOUTE.mailtoHref}>
            {CELLULE_ECOUTE.email}
          </a>
        </p>
        <div className="mt-4 flex gap-2 border-b border-border" role="tablist">
          <button role="tab" aria-selected={tab === "new"} className={`px-3 py-2 text-sm ${tab === "new" ? "border-b-2 border-primary font-semibold" : ""}`} onClick={() => setTab("new")}>
            Nouveau signalement
          </button>
          <button role="tab" aria-selected={tab === "mine"} className={`px-3 py-2 text-sm ${tab === "mine" ? "border-b-2 border-primary font-semibold" : ""}`} onClick={() => setTab("mine")}>
            Suivre mes signalements
          </button>
        </div>
        {tab === "new" &&
          (done ? (
            <div className="mt-4 space-y-2 text-sm">
              <p className="font-semibold text-success">Votre signalement a été transmis à : {done.organLabel}.</p>
              <p>
                Code de suivi : <strong className="font-mono">{done.trackingCode}</strong>. Notez-le : il permet de suivre un signalement anonyme.
              </p>
              <p>Accusé de réception attendu au plus tard le {formatDateTime(done.acknowledgeDueAt)} (48 heures).</p>
              <Button onClick={() => setDone(null)} variant="outline">
                Faire un autre signalement
              </Button>
            </div>
          ) : (
            <form
              className="mt-4 grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit.mutate();
              }}
            >
              <div>
                <Label htmlFor="rup-category">Catégorie</Label>
                <Select id="rup-category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {Object.entries(RUP_CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
                <HelpText>Transmis à la seule {RUP_ORGAN_LABELS[organ]}{organ === "ANTICORRUPTION" ? " (anticorruption@generationcontenulocal.cd)" : ""}.</HelpText>
              </div>
              <fieldset>
                <legend className="mb-1 text-sm font-medium">Je signale</legend>
                <div className="flex flex-wrap gap-4 text-sm">
                  {Object.entries(RUP_MODE_LABELS).map(([value, label]) => (
                    <label key={value} className="flex items-center gap-2">
                      <input type="radio" name="rup-mode" value={value} checked={form.identityMode === value} onChange={() => setForm({ ...form, identityMode: value })} className="accent-primary" />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              {form.identityMode === "PSEUDONYM" && (
                <div>
                  <Label htmlFor="rup-pseudonym">Pseudonyme</Label>
                  <Input id="rup-pseudonym" required minLength={2} value={form.pseudonym} onChange={(e) => setForm({ ...form, pseudonym: e.target.value })} />
                </div>
              )}
              <div>
                <Label htmlFor="rup-description">Ce qui s&apos;est passé</Label>
                <Textarea id="rup-description" required minLength={10} rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              {form.identityMode !== "NOMINATIVE" && (
                <div>
                  <Label htmlFor="rup-contact">Comment vous répondre (facultatif)</Label>
                  <Input id="rup-contact" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
                </div>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1 accent-primary" checked={form.concernsMinor} onChange={(e) => setForm({ ...form, concernsMinor: e.target.checked })} />
                Un mineur est concerné (les faits sont alors signalés aux autorités).
              </label>
              <p className="text-xs text-muted-foreground">
                Aucun nom n&apos;apparaît dans le registre. Seul l&apos;organe compétent connaît votre identité ; vous pouvez signaler anonymement. Pour une
                personne majeure victime de harcèlement, la plainte pénale reste à son choix.
              </p>
              <div>
                <Button type="submit" loading={submit.isPending}>
                  Envoyer le signalement
                </Button>
              </div>
            </form>
          ))}
        {tab === "mine" && (
          <div className="mt-4 space-y-4 text-sm">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                track.mutate();
              }}
            >
              <div>
                <Label htmlFor="rup-code">Code de suivi</Label>
                <Input id="rup-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="RUP-XXXX-XXXX" />
              </div>
              <Button type="submit" variant="outline" loading={track.isPending}>
                Suivre
              </Button>
            </form>
            {[...(tracked ? [tracked] : []), ...(mine.data ?? []).filter((r) => r.trackingCode !== tracked?.trackingCode)].map((r) => (
              <div key={r.trackingCode} className="rounded-lg border border-border p-3">
                <p className="font-medium">
                  {r.trackingCode} · {RUP_CATEGORY_LABELS[r.category]} · {RUP_STATUS_LABELS[r.status]}
                </p>
                <p className="text-muted-foreground">
                  Reçu le {formatDateTime(r.createdAt)} · accusé de réception {r.acknowledgedAt ? `le ${formatDateTime(r.acknowledgedAt)}` : `attendu avant le ${formatDateTime(r.acknowledgeDueAt)}`}
                </p>
                {r.response && <p className="mt-1">Réponse : {r.response}</p>}
              </div>
            ))}
            {!tracked && mine.data?.length === 0 && <p className="text-muted-foreground">Aucun signalement nominatif ou sous pseudonyme.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
