"use client";

import { Pencil } from "lucide-react";
import { cn } from "@/lib/cn";
import { fmtMoney, type MonthRow } from "@/lib/plan-affaires/formulas";
import type { PlanDocument } from "@/lib/plan-affaires/api";
import { UI_FR as UI } from "@/lib/plan-affaires/texts.fr";

/** Section du plan -> question à corriger (« le fidèle peut corriger chaque section »). */
export const SECTION_QUESTION: Record<number, string> = {
  1: "metier_actuel",
  2: "phrase_projet",
  3: "types_clients",
  4: "produits",
  5: "lieu_travail",
  6: "materiel",
  7: "charges",
  8: "risques",
  9: "jalons",
};

function Table({ columns, rows, negatives }: { columns: string[]; rows: string[][]; negatives?: boolean[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[28rem] text-left text-sm">
        <thead className="bg-primary text-primary-foreground">
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col" className="px-3 py-2 font-semibold first-letter:uppercase">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className={cn("border-t border-border", negatives?.[i] && "bg-flame-50 text-flame-800")}>
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CashTable({ months, currency }: { months: MonthRow[]; currency: string }) {
  return (
    <div className="space-y-2">
      <Table
        columns={[UI.month, "Encaissements", "Décaissements", "Trésorerie fin de mois"]}
        rows={months.map((m) => [String(m.mois), fmtMoney(m.encaissements, currency), fmtMoney(m.decaissements, currency), fmtMoney(m.tresorerie_fin, currency)])}
        negatives={months.map((m) => m.negatif)}
      />
    </div>
  );
}

export function PlanPreview({ document, onCorrect }: { document: PlanDocument; onCorrect?: (questionId: string) => void }) {
  const h = document.header;
  return (
    <article className="space-y-5 rounded-2xl border border-border bg-surface p-4 sm:p-6" data-testid="plan-preview">
      <header className="border-b border-border pb-3">
        <h2 className="font-display text-lg font-bold text-primary-700">{h.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{[h.project, h.owner, h.community, h.city, h.date].filter(Boolean).join(" · ")}</p>
      </header>
      {document.sections.map((s) => (
        <section key={s.number} className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-primary-700">{s.title}</h3>
            {onCorrect && SECTION_QUESTION[s.number] && (
              <button
                type="button"
                onClick={() => onCorrect(SECTION_QUESTION[s.number]!)}
                className="focus-ring inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-primary-700 hover:bg-primary-50"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden /> {UI.correct}
              </button>
            )}
          </div>
          {s.table && <Table columns={s.table.columns} rows={s.table.rows} />}
          {(s.lines ?? []).map(([label, text], i) => (
            <p
              key={i}
              className={cn("text-sm text-foreground", s.highlightContribution && i === 0 && "rounded-xl bg-accent-50 p-3")}
            >
              {label && <span className="font-semibold">{label} : </span>}
              {text}
            </p>
          ))}
        </section>
      ))}
      <section className="space-y-3 border-t border-border pt-4">
        <h3 className="font-display text-base font-bold text-primary-700">{document.fiche.title}</h3>
        <h4 className="text-sm font-semibold">{document.fiche.s51.title}</h4>
        <Table columns={document.fiche.s51.columns} rows={document.fiche.s51.rows} />
        <h4 className="text-sm font-semibold">{document.fiche.s52.title}</h4>
        <Table columns={document.fiche.s52.columns} rows={document.fiche.s52.rows} />
        <h4 className="text-sm font-semibold">{document.fiche.s53.title}</h4>
        <Table
          columns={document.fiche.s53.columns}
          rows={document.fiche.s53.rows.map((r) => r.cells)}
          negatives={document.fiche.s53.rows.map((r) => r.negative)}
        />
        <p className="text-xs text-muted-foreground">{document.fiche.s53.note}</p>
      </section>
      <footer className="border-t border-border pt-3 text-xs text-muted-foreground">{document.footer}</footer>
    </article>
  );
}
