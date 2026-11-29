"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  BINOME_STATUS_LABELS,
  BINOME_STEPS,
  CASHFLOW_STATUSES,
  CONTRIBUTION_TYPES,
  formatUsd,
  GRANT_STATUSES,
  labelOf,
  LOCAL_COOWNERS,
  MANAGEMENT_OPTIONS,
  MEMOIR_STATUSES,
  MILESTONE_STATUSES,
  PACKAGE_STATUSES,
  type Binome,
  type BinomeEvent,
  type BinomeMilestone,
  type BinomePackageItem,
  type BinomeWork,
} from "@/lib/coresearch";
import { formatDate, formatDateTime, PATENT_STATUS_LABELS, SECTOR_LABELS } from "@/lib/technologies";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ReadOnlyField } from "@/components/technologies/shared";

export function BinomeStatusBadge({ status }: { status: string }) {
  const meta = BINOME_STATUS_LABELS[status] ?? { label: status, tone: "default" as const };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

/** Les cinq étapes du parcours d'incubation ; l'étape 1 (verrou publié) est acquise dès la constitution du binôme. */
export function BinomeStepper({ step, status }: { step: string; status: string }) {
  const current = BINOME_STEPS.findIndex((s) => s.value === step);
  return (
    <ol className="grid gap-3 sm:grid-cols-5" aria-label="Parcours d'incubation du binôme">
      {BINOME_STEPS.map((s, index) => {
        const done = index < current || (status === "COMPLETED" && index === current);
        const active = index === current && status === "ACTIVE";
        return (
          <li
            key={s.value}
            aria-current={active ? "step" : undefined}
            className={cn(
              "flex min-w-0 items-start gap-3 rounded-lg border p-3 text-sm sm:flex-col sm:gap-2",
              active ? "border-primary bg-primary-50" : done ? "border-success/40 bg-success/5" : "border-border bg-surface",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                active ? "bg-primary text-primary-foreground" : done ? "bg-success text-white" : "bg-muted text-muted-foreground",
              )}
            >
              {done ? <Check className="h-4 w-4" /> : index + 1}
            </span>
            <span className="min-w-0">
              <span className="sr-only">Étape {index + 1}{done ? " (terminée)" : active ? " (en cours)" : ""} : </span>
              <span className={cn("block break-words font-medium", active ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Répartition du capital : barre empilée + légende textuelle (la barre est décorative). */
export function CapitalBar({ candidate, coowner, foreign, coownerLabel }: { candidate: number; coowner: number; foreign: number; coownerLabel: string }) {
  const parts = [
    { label: "Membre congolais", value: candidate, className: "bg-primary" },
    { label: coownerLabel, value: coowner, className: "bg-primary/50" },
    { label: "Chercheur étranger", value: foreign, className: "bg-accent" },
  ].filter((p) => p.value > 0);
  return (
    <div className="space-y-2">
      <div aria-hidden className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
        {parts.map((p) => (
          <span key={p.label} className={p.className} style={{ width: `${Math.min(100, Math.max(0, p.value))}%` }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        {parts.map((p) => (
          <li key={p.label} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn("h-2.5 w-2.5 rounded-sm", p.className)} />
            {p.label} : <span className="font-semibold text-foreground">{p.value} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function MilestoneList({ milestones }: { milestones: BinomeMilestone[] }) {
  if (milestones.length === 0) return <p className="text-sm text-muted-foreground">Aucun jalon défini pour le moment.</p>;
  return (
    <ol className="divide-y divide-border">
      {milestones.map((m) => {
        const meta = MILESTONE_STATUSES.find((s) => s.value === m.status);
        return (
          <li key={m.id} className="flex min-w-0 flex-wrap items-start justify-between gap-2 py-3 text-sm">
            <div className="min-w-0">
              <p className="break-words font-medium text-foreground">
                Mois {m.month} : {m.title}
              </p>
              {m.description && <p className="mt-0.5 break-words text-xs text-muted-foreground">{m.description}</p>}
              {m.completedOn && <p className="text-xs text-muted-foreground">Atteint le {formatDate(m.completedOn)}</p>}
            </div>
            <Badge tone={meta?.tone ?? "default"}>{meta?.label ?? m.status}</Badge>
          </li>
        );
      })}
    </ol>
  );
}

export function PackageList({ items }: { items: BinomePackageItem[] }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => {
        const meta = PACKAGE_STATUSES.find((s) => s.value === item.status);
        return (
          <li key={item.key} className="flex min-w-0 flex-wrap items-start justify-between gap-2 py-3 text-sm">
            <div className="min-w-0">
              <p className="break-words font-medium text-foreground">{item.label}</p>
              {item.note && <p className="mt-0.5 break-words text-xs text-muted-foreground">{item.note}</p>}
            </div>
            <Badge tone={meta?.tone ?? "default"}>{meta?.label ?? item.status}</Badge>
          </li>
        );
      })}
    </ul>
  );
}

export function EventList({ events }: { events: BinomeEvent[] }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">Aucun événement.</p>;
  return (
    <ol className="space-y-3">
      {[...events].reverse().map((e) => (
        <li key={e.id} className="min-w-0 border-l-2 border-border pl-3 text-sm">
          <p className="break-words text-foreground">{e.message}</p>
          <p className="text-xs text-muted-foreground">
            {formatDateTime(e.createdAt)} · {e.actorLabel}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function capitalNumbers(work: BinomeWork) {
  return {
    candidate: Number(work.candidateShare ?? 0),
    coowner: Number(work.localCoownerShare ?? 0),
    foreign: Number(work.foreignShare ?? 0),
    coownerLabel: work.localCoowner === "NONE" ? "Copropriétaire congolais" : labelOf(LOCAL_COOWNERS, work.localCoowner),
  };
}

/** Lecture complète du binôme pour ses deux membres (et en tête de la fiche d'administration). */
export function BinomeReadOnly({ binome }: { binome: Binome }) {
  const work = binome.work;
  if (!work) return null;
  const tech = binome.technology;
  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-2">
      <Section title="Le binôme">
        <dl className="grid gap-4 sm:grid-cols-2">
          <ReadOnlyField label="Détenteur de la technologie">
            {binome.holder ? (
              <>
                {binome.holder.fullName}
                {binome.holder.organization ? ` · ${binome.holder.organization}` : ""}
                {binome.holder.country ? ` (${binome.holder.country})` : ""}
                {binome.holder.email ? `\n${binome.holder.email}` : ""}
              </>
            ) : null}
          </ReadOnlyField>
          <ReadOnlyField label="Membre congolais">
            <>
              {binome.candidate.fullName}
              {binome.candidate.institution ? ` · ${binome.candidate.institution}` : ""}
              {binome.candidate.email ? `\n${binome.candidate.email}` : ""}
            </>
          </ReadOnlyField>
          <ReadOnlyField label="Verrou d'origine">
            {binome.problem ? `${binome.problem.title} · ${binome.problem.company.name} (${binome.problem.guichet.name})` : null}
          </ReadOnlyField>
          <ReadOnlyField label="Technologie">
            {tech
              ? [
                  tech.title,
                  tech.trl ? `TRL ${tech.trl}` : null,
                  tech.sectors.map((s) => SECTOR_LABELS[s] ?? s).join(", "),
                  tech.patentStatus ? PATENT_STATUS_LABELS[tech.patentStatus] : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : null}
          </ReadOnlyField>
        </dl>
      </Section>

      <Section title="Immersion & co-création" description="Bootcamp et mémoire d'entreprise appliqué, rédigé en commun.">
        <dl className="grid gap-4 sm:grid-cols-2">
          <ReadOnlyField label="Lieu">{work.immersionLocation || "-"}</ReadOnlyField>
          <ReadOnlyField label="Période">
            {work.immersionStartDate ? `${formatDate(work.immersionStartDate)}${work.immersionEndDate ? ` → ${formatDate(work.immersionEndDate)}` : ""}` : "-"}
          </ReadOnlyField>
          <ReadOnlyField label="Mémoire d'entreprise appliqué">{work.memoirTitle || "-"}</ReadOnlyField>
          <ReadOnlyField label="État du mémoire">{labelOf(MEMOIR_STATUSES, work.memoirStatus)}</ReadOnlyField>
        </dl>
      </Section>

      <Section title="Capital et gouvernance de la MPME" description="51 % au moins pour la partie congolaise, 49 % au plus pour le partenaire étranger.">
        {work.capitalValidatedAt ? (
          <div className="space-y-4">
            <CapitalBar {...capitalNumbers(work)} />
            <dl className="grid gap-4 sm:grid-cols-2">
              <ReadOnlyField label="Gouvernance">{labelOf(MANAGEMENT_OPTIONS, work.management)}</ReadOnlyField>
              <ReadOnlyField label="Apport de la technologie">{labelOf(CONTRIBUTION_TYPES, work.contributionType)}</ReadOnlyField>
              <ReadOnlyField label="Valorisation de l'apport">{formatUsd(work.contributionValueUsd)}</ReadOnlyField>
              <ReadOnlyField label="Précisions">{work.contributionDescription}</ReadOnlyField>
            </dl>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Répartition du capital en préparation.</p>
        )}
      </Section>

      <Section title="Plan de compagnonnage technique" description="Transfert de compétences sur 12 à 24 mois.">
        <dl className="mb-4 grid gap-4 sm:grid-cols-2">
          <ReadOnlyField label="Durée">{work.planDurationMonths ? `${work.planDurationMonths} mois` : "-"}</ReadOnlyField>
          <ReadOnlyField label="Début">{formatDate(work.planStartDate) ?? "-"}</ReadOnlyField>
          <ReadOnlyField label="Objectifs">{work.planObjectives}</ReadOnlyField>
        </dl>
        <MilestoneList milestones={binome.milestones} />
      </Section>

      <Section title="MPME et bourse de R&D">
        <dl className="grid gap-4 sm:grid-cols-2">
          <ReadOnlyField label="MPME">{work.pmeName ? `${work.pmeName}${work.pmeLegalForm ? ` (${work.pmeLegalForm})` : ""}` : "À immatriculer"}</ReadOnlyField>
          <ReadOnlyField label="Immatriculée le">{formatDate(work.pmeRegisteredOn)}</ReadOnlyField>
          <ReadOnlyField label="RCCM">{work.pmeRccm}</ReadOnlyField>
          <ReadOnlyField label="NIF">{work.pmeNif}</ReadOnlyField>
          <ReadOnlyField label="ARSP">{work.pmeArsp}</ReadOnlyField>
          <ReadOnlyField label="Bourse de R&D">
            {`${labelOf(GRANT_STATUSES, work.grantStatus)}${work.grantAmountUsd ? ` · ${formatUsd(work.grantAmountUsd)}` : ""}`}
          </ReadOnlyField>
        </dl>
      </Section>

      <Section title="Contrat de sous-traitance">
        <dl className="grid gap-4 sm:grid-cols-2">
          <ReadOnlyField label="Donneur d'ordres">{work.contractPrincipal || "-"}</ReadOnlyField>
          <ReadOnlyField label="Référence">{work.contractReference}</ReadOnlyField>
          <ReadOnlyField label="Signé le">{formatDate(work.contractSignedOn)}</ReadOnlyField>
          <ReadOnlyField label="Objet">{work.contractObject}</ReadOnlyField>
          <ReadOnlyField label="Escompte du bon à payer">{labelOf(CASHFLOW_STATUSES, work.cashflowStatus)}</ReadOnlyField>
        </dl>
        {work.cashflowStatus !== "NOT_REQUESTED" && (
          <p className="mt-3 text-sm">
            <Link href="/cash-flow-direct" className="focus-ring rounded font-medium text-primary underline-offset-2 hover:underline">
              En savoir plus sur Cash-Flow Direct
            </Link>
          </p>
        )}
      </Section>

      <Section title="Welcoming Package" description="Accompagnement du chercheur étranger, suivi par le Guichet.">
        <PackageList items={binome.welcomePackage} />
      </Section>

      <div className="lg:col-span-2">
        <Section title="Historique">
          <EventList events={binome.events} />
        </Section>
      </div>
    </div>
  );
}
