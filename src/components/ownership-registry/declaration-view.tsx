"use client";

import { CONTROL_KINDS, FLOW_KINDS, INTEREST_LABELS, countryLabel, formatDate, formatDateTime, pct, personName, type Detail } from "@/lib/ownership-registry";
import { Badge } from "@/components/ui/badge";
import { IndicatorsPanel, OutcomeBadge, Section, StatusBadge } from "./shared";

/**
 * Déclaration en lecture seule. `viewer = "PRINCIPAL"` (donneur d'ordres) : le serveur a déjà retiré les numéros de
 * pièce d'identité et les coordonnées ; les pièces d'identité n'apparaissent que par leur type et la mention
 * « vérifiée par la Cellule ».
 */
export function DeclarationReadView({ detail, viewer }: { detail: Detail; viewer: "OWNER" | "INTERNAL" | "PRINCIPAL" }) {
  const c = detail.content;
  const subject = c.entities.find((e) => e.isSubject);
  const name = (id: string) => c.entities.find((e) => e.id === id)?.name ?? (c.persons.find((p) => p.id === id) ? personName(c.persons.find((p) => p.id === id)!) : "-");
  const parts = new Map((detail.computation.pcrDetail ?? []).map((r) => [r.personId, r]));
  const company = c.company ?? {};
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={detail.status} />
        <OutcomeBadge outcome={detail.outcome} />
        {detail.gclGroup && <Badge tone="accent">Participation de GCL Group SAS{detail.gclGroupPct ? ` : ${pct(detail.gclGroupPct)}` : ""}</Badge>}
        {detail.pepMention && <Badge tone="primary">{detail.pepMention}</Badge>}
        {detail.isExample && <Badge tone="muted">EXEMPLE</Badge>}
      </div>
      {detail.reserve && (
        <p className="rounded-lg bg-warning/5 p-3 text-sm">
          Réserve : {detail.reserve.text}, à régulariser avant le {formatDate(detail.reserve.deadline)}.
        </p>
      )}
      <IndicatorsPanel computation={detail.computation} />
      <Section title="A. Entreprise">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          {(
            [
              ["Dénomination", company.name],
              ["Forme juridique", company.legalForm],
              ["RCCM", company.rccm],
              ["Identification nationale", company.idNat],
              ["Numéro Impôt", company.taxNumber],
              ["Siège social", company.headOffice],
              ["Activité principale", company.mainActivity],
              ["Secteur (Art. 22)", detail.computation.threshold?.label],
              ["Effectif total / dont Congolais", `${company.employeesTotal ?? "-"} / ${company.employeesCongolese ?? "-"}`],
              ["Capital social", `${company.shareCapital ?? "-"} ${company.capitalCurrency ?? ""}`],
            ] as [string, unknown][]
          ).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="text-foreground [overflow-wrap:anywhere]">{String(v ?? "-")}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="B et E. Structure de détention">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">Détentions déclarées</caption>
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1 font-medium">Société détenue</th>
                <th className="py-1 font-medium">Détenteur</th>
                <th className="py-1 font-medium">% capital</th>
                <th className="py-1 font-medium">% votes</th>
              </tr>
            </thead>
            <tbody>
              {c.holdings.map((h, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="py-1.5">{h.heldId === subject?.id ? "L'entreprise (associés directs)" : `${name(h.heldId)} (${countryLabel(c.entities.find((e) => e.id === h.heldId)?.country)})`}</td>
                  <td className="py-1.5">{name(h.holderId)}</td>
                  <td className="py-1.5 tabular-nums">{pct(h.capitalPct)}</td>
                  <td className="py-1.5 tabular-nums">{pct(h.votesPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="C. Bénéficiaires effectifs">
        <ul className="grid gap-3 md:grid-cols-2">
          {c.persons.map((p) => {
            const r = parts.get(p.id);
            const identity = detail.pieces.find((x) => x.kind === "PIECE_IDENTITE" && x.personId === p.id);
            return (
              <li key={p.id} className="rounded-xl border border-border p-3 text-sm">
                <p className="font-semibold">
                  {personName(p)} {p.nomineeEstablished && <Badge tone="danger">Prête-nom établi</Badge>}
                </p>
                <p className="text-muted-foreground">Nationalité(s) : {p.nationalities.map(countryLabel).join(", ") || "-"}</p>
                {r && (
                  <p>
                    Participation : directe {pct(r.direct)}, indirecte {pct(r.indirect)}, totale {pct(r.total)}
                  </p>
                )}
                <p>Intérêt : {p.interests.map((x) => INTEREST_LABELS[x] ?? x).join(", ") || "-"}</p>
                <p>Fonction : {p.function || "-"} · PPE : {p.isPep ? `oui (${p.pepFunction}, ${p.pepPeriod})` : "non"}</p>
                <p>
                  Pièce d&apos;identité : {p.idDocumentType || "-"}
                  {viewer === "PRINCIPAL" ? (identity?.mention ? ` · ${identity.mention}` : "") : p.idDocumentNumber ? ` n° ${p.idDocumentNumber}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      </Section>
      <Section title="D. Contrôle par d'autres moyens">
        {c.answers?.hasOtherControl ? (
          <ul className="list-disc pl-5 text-sm">
            {c.controls.map((x, i) => (
              <li key={i}>
                {CONTROL_KINDS[x.kind] ?? x.kind} · {x.parties} : {x.powers}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">Néant.</p>
        )}
      </Section>
      <Section title="F, F bis et F ter. Flux, travailleurs actionnaires, dividendes">
        <ul className="list-disc pl-5 text-sm">
          {c.flows.length ? c.flows.map((f, i) => <li key={i}>{`${FLOW_KINDS[f.kind] ?? f.kind} · ${f.counterparty} (${countryLabel(f.counterpartyCountry)}) : ${f.annualAmount ?? "-"} ${f.currency}`}</li>) : <li>Aucun flux déclaré.</li>}
          {c.employees.map((e, i) => (
            <li key={`e${i}`}>
              Salarié actionnaire : {e.fullName} ({e.function}) · {pct(e.capitalPct)}
            </li>
          ))}
          {c.dividends.map((d) => (
            <li key={d.fiscalYear}>
              Exercice {d.fiscalYear} :{" "}
              {d.distributed ? `${d.totalAmount} ${d.currency} distribués, dont ${d.congoleseAmount} aux associés congolais ; comptes en RDC : ${d.paidInRdcAccounts ? "oui" : "non"}` : `aucune distribution (${d.noDistributionReason === "PERTE" ? "perte" : "réinvestissement"})`}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="H. Pièces">
        <ul className="divide-y divide-border text-sm">
          {detail.pieces.map((p, i) => (
            <li key={p.id ?? i} className="flex flex-wrap justify-between gap-2 py-1.5">
              <span>
                {p.kindLabel}
                {p.fiscalYear ? ` · ${p.fiscalYear}` : ""}
                {p.mention ? ` · ${p.mention}` : ""}
              </span>
              {p.controlLabel && <Badge tone={p.controlStatus === "CONFORME" ? "success" : p.controlStatus === "NON_CONFORME" ? "danger" : "muted"}>{p.controlLabel}</Badge>}
            </li>
          ))}
        </ul>
      </Section>
      {viewer !== "PRINCIPAL" && !!detail.history?.length && (
        <Section title="Historique du dossier">
          <ol className="space-y-1 text-sm">
            {detail.history.map((h, i) => (
              <li key={i}>
                {formatDateTime(h.at)} · {h.toLabel}
                {h.note ? ` (${h.note})` : ""}
              </li>
            ))}
          </ol>
        </Section>
      )}
    </div>
  );
}
