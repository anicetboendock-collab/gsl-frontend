"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardEdit, Globe2, RotateCcw, Send, ShieldCheck, Undo2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { isLsoPublicationOpen, lsoTotal, pillarNotesComplete, validatePillarNote, validateReason } from "@/lib/arbitrage-forms";
import {
  ATTESTATION_STATUS_LABELS,
  LSO_PILLARS,
  LSO_SECTORS,
  LSO_STAGE_LABELS,
  PROVINCES,
  formatDateFr,
  type LsoDecision,
} from "@/lib/arbitrage";
import { FormDialog } from "./form-dialog";
import { errorMessage } from "./queries";

/**
 * - committee : Comite d'evaluation LSO du Programme (saisie, notification, decision motivee, validation, retours) ;
 * - coordination : Coordination Generale (publication, retrait, reevaluation) ;
 * - entity : entreprise evaluee (observations pendant la contradiction) ;
 * - readonly : lecture seule.
 */
export type LsoPanelMode = "committee" | "coordination" | "entity" | "readonly";

function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kinshasa" }).format(new Date());
}

function daysLeft(until: string | null): number | null {
  if (!until) return null;
  return Math.ceil((new Date(`${until}T00:00:00+01:00`).getTime() - Date.now()) / 86_400_000);
}

/** Dossier LSO d'un site et son cycle (specification GCL-LSO-2026-01-DEV, sections 5 et 8). */
export function LsoDossierPanel({ decision, mode }: { decision: LsoDecision; mode: LsoPanelMode }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const stage = LSO_STAGE_LABELS[decision.stage];
  const remaining = daysLeft(decision.contradictionEndsOn);
  const inContradiction = decision.stage === "NOTIFIED" && remaining !== null && remaining > 0;
  const publicationOpen = isLsoPublicationOpen();

  async function run(key: string, path: string, body?: unknown, success = "Enregistré") {
    setBusy(key);
    try {
      await (path.endsWith("dossier-lso") ? apiClient.patch(path, body) : apiClient.post(path, body));
      push({ title: success, variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["arbitrage"] });
      return true;
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
      return false;
    } finally {
      setBusy(null);
    }
  }
  const base = `/arbitrage/decisions/${decision.id}`;

  return (
    <Card data-testid="lso-dossier">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Dossier LSO {decision.fileNumber}</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Badge tone={stage.tone}>{stage.label}</Badge>
            {decision.attestationStatus && (
              <Badge tone={ATTESTATION_STATUS_LABELS[decision.attestationStatus].tone}>
                {ATTESTATION_STATUS_LABELS[decision.attestationStatus].label}
              </Badge>
            )}
          </div>
        </div>
        <CardDescription>
          Classe {decision.classification} ({decision.degree}) : {decision.decisionLabel}.
          {decision.classification === "C" || decision.classification === "D"
            ? " Les décisions des classes C et D ne sont jamais publiées : elles restent dans le tableau de bord de l'entreprise."
            : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 text-sm">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Item label="Site" value={decision.site || "–"} />
          <Item label="Province" value={decision.province || "–"} />
          <Item label="Secteur" value={LSO_SECTORS.find((s) => s.value === decision.lsoSector)?.label ?? "–"} />
          <Item label="Note totale" value={decision.eliminatoryClause ? "Clause éliminatoire" : `${decision.totalNote ?? "–"} / 100`} />
          <Item label="Projet notifié le" value={formatDateFr(decision.projectNotifiedOn)} />
          <Item
            label="Fin de la contradiction"
            value={decision.contradictionEndsOn ? `${formatDateFr(decision.contradictionEndsOn)}${inContradiction ? ` (J-${remaining})` : ""}` : "–"}
          />
          <Item label="Décision du Comité" value={formatDateFr(decision.committeeDecidedOn)} />
          <Item label="Validée le" value={formatDateFr(decision.committeeValidatedAt)} />
          <Item label="Attestation" value={decision.attestationNumber ?? "Non attribuée"} />
        </dl>
        {decision.pillarNotes.length === 5 && (
          <ul className="grid gap-2 sm:grid-cols-5">
            {decision.pillarNotes.map((note, i) => (
              <li key={i} className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">{LSO_PILLARS[i]}</p>
                <p className="mt-1 font-semibold text-foreground">{note} / 20</p>
              </li>
            ))}
          </ul>
        )}
        {(mode === "committee" || mode === "coordination") && !publicationOpen && (
          <p className="rounded-md bg-surface-muted p-3 text-xs text-muted-foreground" data-testid="lso-no-publication">
            Aucune publication avant le 30 juin 2028 : la décision du Comité et sa validation restent internes à la Coordination Générale
            et à l&apos;entreprise évaluée.
          </p>
        )}
        {decision.gclGroupLink && <p className="text-foreground">Lien déclaré avec GCL Group SAS : évaluation confiée à une équipe distincte.</p>}
        {decision.committeeReasons && (
          <div>
            <p className="text-xs text-muted-foreground">Motifs de la décision du Comité</p>
            <p className="mt-1 whitespace-pre-line text-foreground">{decision.committeeReasons}</p>
          </div>
        )}
        {decision.withdrawalReason && (
          <p className="text-danger">
            Attestation retirée le {formatDateFr(decision.withdrawnAt)}, motif : {decision.withdrawalReason}
          </p>
        )}

        {mode === "committee" && decision.stage === "DRAFT" && (
          <DossierForm decision={decision} busy={busy === "dossier"} onSave={(body) => run("dossier", `${base}/dossier-lso`, body)} />
        )}
        {mode === "committee" && decision.stage === "DRAFT" && (
          <InlineAction
            label="Notifier le projet de décision"
            icon={<Send className="h-4 w-4" />}
            busy={busy === "notify"}
            field={{ type: "date", label: "Date de notification", initial: today() }}
            onSubmit={(value) => run("notify", `${base}/notifier-projet`, { notifiedOn: value }, "Projet notifié : la contradiction de 30 jours est ouverte")}
          />
        )}
        {mode === "committee" && decision.stage === "NOTIFIED" && (
          <InlineAction
            label="Enregistrer la décision motivée du Comité"
            icon={<ShieldCheck className="h-4 w-4" />}
            busy={busy === "decide"}
            disabled={inContradiction}
            hint={inContradiction ? `Délai de contradiction non écoulé : encore ${remaining} jour(s).` : undefined}
            field={{ type: "date", label: "Date de la décision", initial: today() }}
            textarea="Motifs de la décision (tenant compte des observations reçues)"
            onSubmit={(value, text) =>
              run("decide", `${base}/decision-comite`, { decidedOn: value, reasons: text }, "Décision motivée enregistrée")
            }
          />
        )}
        {mode === "committee" && decision.stage === "DECIDED" && !decision.committeeValidatedAt && (
          <Button onClick={() => run("validate", `${base}/valider-comite`, undefined, "Décision validée")} loading={busy === "validate"}>
            <ShieldCheck className="h-4 w-4" /> Valider la décision (Président du Comité)
          </Button>
        )}
        {mode === "committee" && (decision.stage === "NOTIFIED" || decision.stage === "DECIDED") && (
          <InlineAction
            label="Revenir à l'étape précédente"
            icon={<Undo2 className="h-4 w-4" />}
            variant="outline"
            busy={busy === "back"}
            textarea="Motif (journalisé)"
            onSubmit={(_, text) => run("back", `${base}/retour-arriere`, { reason: text }, "Retour à l'étape précédente")}
          />
        )}
        {(mode === "committee" || mode === "entity") && inContradiction && (
          <InlineAction
            label={mode === "entity" ? "Déposer mes observations" : "Enregistrer des observations reçues"}
            icon={<Send className="h-4 w-4" />}
            variant="outline"
            busy={busy === "obs"}
            textarea="Observations"
            onSubmit={(_, text) => run("obs", `${base}/observations`, { body: text }, "Observations enregistrées")}
          />
        )}

        {mode === "coordination" && decision.stage === "DECIDED" && (
          <div className="space-y-2 border-t border-border pt-4">
            <Button
              onClick={() => run("publish", `${base}/publier`, undefined, "Attestation inscrite à l'index public")}
              loading={busy === "publish"}
              disabled={decision.publicationBlockers.length > 0 || !publicationOpen}
            >
              <Globe2 className="h-4 w-4" /> Publier dans l&apos;index public
            </Button>
            {!publicationOpen && (
              <p className="text-xs text-warning">
                L&apos;index public n&apos;ouvre pas avant le 30 juin 2028 : seule la répétition est possible, aucune attestation n&apos;est publiée.
              </p>
            )}
            {decision.publicationBlockers.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-muted-foreground">
                {decision.publicationBlockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {mode === "coordination" && decision.attestationStatus === "IN_FORCE" && (
          <InlineAction
            label="Engager une réévaluation"
            icon={<RotateCcw className="h-4 w-4" />}
            variant="outline"
            busy={busy === "reeval"}
            textarea="Motif"
            onSubmit={(_, text) => run("reeval", `${base}/reevaluer`, { reason: text }, "Réévaluation engagée")}
          />
        )}
        {mode === "coordination" && (decision.attestationStatus === "IN_FORCE" || decision.attestationStatus === "UNDER_REVIEW" || decision.attestationStatus === "EXPIRED") && (
          <InlineAction
            label="Retirer l'attestation"
            icon={<Undo2 className="h-4 w-4" />}
            variant="outline"
            busy={busy === "withdraw"}
            textarea="Motif du retrait (affiché à l'index et sur la page de vérification)"
            onSubmit={(_, text) => run("withdraw", `${base}/retirer`, { reason: text }, "Attestation retirée")}
          />
        )}

        {decision.observations.length > 0 && (
          <div>
            <p className="text-xs font-medium uppercase text-muted-foreground">Observations reçues</p>
            <ul className="mt-2 space-y-2">
              {decision.observations.map((o) => (
                <li key={o.id} className="rounded-md border border-border p-3">
                  <p className="text-xs text-muted-foreground">
                    {formatDateFr(o.createdAt, true)} · {o.authorName ?? "Compte supprimé"}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-foreground">{o.body}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {decision.history.length > 0 && (
          <div>
            <p className="text-xs font-medium uppercase text-muted-foreground">Historique public</p>
            <ul className="mt-2 space-y-1">
              {decision.history.map((h, i) => (
                <li key={i}>
                  {formatDateFr(h.date)} · {h.label} : {h.summary}
                  {h.reason ? ` Motif : ${h.reason}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium text-foreground">{value}</dd>
    </div>
  );
}

function DossierForm({ decision, busy, onSave }: { decision: LsoDecision; busy: boolean; onSave: (body: unknown) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [site, setSite] = useState(decision.site);
  const [province, setProvince] = useState(decision.province);
  const [sector, setSector] = useState<string>(decision.lsoSector);
  const [clause, setClause] = useState(decision.eliminatoryClause);
  const [gcl, setGcl] = useState(decision.gclGroupLink);
  const [pillars, setPillars] = useState<string[]>(
    decision.pillarNotes.length === 5 ? decision.pillarNotes.map(String) : ["", "", "", "", ""],
  );
  const [pillarErrors, setPillarErrors] = useState<string[]>(["", "", "", "", ""]);
  const notes = pillars.map((p) => Number(p));
  const complete = pillarNotesComplete(pillars);
  const total = lsoTotal(pillars);

  async function save() {
    const body: Record<string, unknown> = { site, province, lsoSector: sector, eliminatoryClause: clause, gclGroupLink: gcl };
    if (complete) Object.assign(body, { pillarNotes: notes, totalNote: total });
    if (await onSave(body)) setOpen(false);
  }

  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="font-medium text-foreground">Saisie du dossier (brouillon)</p>
      <p className="text-xs text-muted-foreground">
        Site, province, secteur, notes des cinq piliers et mentions. Le dossier reste un brouillon tant que le projet n&apos;est pas notifié.
      </p>
      <Button type="button" onClick={() => setOpen(true)}>
        <ClipboardEdit className="h-4 w-4" /> Saisir le dossier
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title={`Dossier LSO ${decision.fileNumber}`}
        description="Trois étapes : site évalué, notes des piliers, mentions. Les notes ne sont requises qu'avant la notification."
        icon={<ClipboardEdit />}
        submitLabel="Enregistrer le dossier"
        submitting={busy}
        onSubmit={save}
        steps={[
          {
            id: "site",
            label: "Site",
            content: (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="lso-site">Site évalué</Label>
                  <Input id="lso-site" value={site} maxLength={200} onChange={(e) => setSite(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="lso-province">Province</Label>
                  <Select id="lso-province" value={province} onChange={(e) => setProvince(e.target.value)}>
                    <option value="">Choisir</option>
                    {PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="lso-secteur">Secteur</Label>
                  <Select id="lso-secteur" value={sector} onChange={(e) => setSector(e.target.value)}>
                    <option value="">Choisir</option>
                    {LSO_SECTORS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            ),
          },
          {
            id: "piliers",
            label: "Notes des piliers",
            validate: () => {
              const errs = pillars.map((p) => validatePillarNote(p) ?? "");
              setPillarErrors(errs);
              return errs.every((e) => e === "");
            },
            content: (
              <fieldset>
                <legend className="text-sm font-medium text-foreground">Notes des piliers (0 à 20)</legend>
                <div className="mt-2 grid gap-3 sm:grid-cols-5">
                  {LSO_PILLARS.map((label, i) => (
                    <div key={label}>
                      <Label htmlFor={`lso-p${i + 1}`}>{label}</Label>
                      <Input
                        id={`lso-p${i + 1}`}
                        type="number"
                        min={0}
                        max={20}
                        value={pillars[i]}
                        aria-invalid={pillarErrors[i] ? true : undefined}
                        onChange={(e) => setPillars((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
                      />
                      <FieldError message={pillarErrors[i]} />
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-sm font-medium text-foreground">Note totale calculée : {total ?? "–"} / 100</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Classe A : 85 et plus, aucun pilier sous 10 ; classe B : 60 et plus, aucun pilier sous 6.
                </p>
              </fieldset>
            ),
          },
          {
            id: "mentions",
            label: "Mentions",
            content: (
              <div className="space-y-4">
                <label className="flex items-center gap-3">
                  <input type="checkbox" checked={clause} onChange={(e) => setClause(e.target.checked)} className="h-5 w-5 accent-primary" />
                  Clause éliminatoire établie (classe D, aucune publication)
                </label>
                <label className="flex items-center gap-3">
                  <input type="checkbox" checked={gcl} onChange={(e) => setGcl(e.target.checked)} className="h-5 w-5 accent-primary" />
                  Lien déclaré avec GCL Group SAS (évaluation confiée à une équipe distincte)
                </label>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

/**
 * Action du cycle du dossier (notification, décision motivée, retour arrière, observations, réévaluation, retrait) :
 * un bouton ouvre une modale avec, selon l'action, une date et un motif obligatoire (10 caractères au moins).
 */
function InlineAction({
  label,
  icon,
  busy,
  onSubmit,
  field,
  textarea,
  disabled,
  hint,
  variant = "primary",
}: {
  label: string;
  icon: ReactNode;
  busy: boolean;
  onSubmit: (value: string, text: string) => Promise<boolean>;
  field?: { type: "date"; label: string; initial: string };
  textarea?: string;
  disabled?: boolean;
  hint?: string;
  variant?: "primary" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(field?.initial ?? "");
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<{ date?: string; text?: string }>({});
  const id = label.toLowerCase().replace(/[^a-z]+/g, "-");

  async function submit() {
    const next: { date?: string; text?: string } = {};
    if (field && (!value || value > today())) next.date = value ? "La date ne peut pas être dans le futur." : "Date requise.";
    if (textarea) next.text = validateReason(text);
    if (!next.date && !next.text) {
      setErrors({});
      if (await onSubmit(value, text.trim())) {
        setText("");
        setOpen(false);
      }
      return;
    }
    setErrors(next);
  }

  return (
    <div className="space-y-1">
      <Button type="button" variant={variant} onClick={() => setOpen(true)} disabled={disabled}>
        {icon} {label}
      </Button>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <FormDialog
        open={open}
        onClose={() => {
          setOpen(false);
          setErrors({});
        }}
        title={label}
        submitLabel="Confirmer"
        submitting={busy}
        onSubmit={submit}
      >
        {field && (
          <div className="max-w-xs">
            <Label htmlFor={`${id}-date`}>{field.label}</Label>
            <Input
              id={`${id}-date`}
              type="date"
              value={value}
              max={today()}
              aria-invalid={errors.date ? true : undefined}
              onChange={(e) => setValue(e.target.value)}
            />
            <FieldError message={errors.date} />
          </div>
        )}
        {textarea && (
          <div>
            <Label htmlFor={`${id}-texte`}>{textarea}</Label>
            <Textarea
              id={`${id}-texte`}
              rows={4}
              value={text}
              aria-invalid={errors.text ? true : undefined}
              onChange={(e) => setText(e.target.value)}
            />
            <HelpText>10 caractères au moins.</HelpText>
            <FieldError message={errors.text} />
          </div>
        )}
      </FormDialog>
    </div>
  );
}
