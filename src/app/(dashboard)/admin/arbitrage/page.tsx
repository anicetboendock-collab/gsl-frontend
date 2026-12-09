"use client";

import Link from "next/link";
import { ArrowRight, Globe2, MapPinned, SlidersHorizontal, Table2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/arbitrage/badges";
import { useThresholds } from "@/components/arbitrage/queries";
import { formatScore } from "@/lib/arbitrage";
import { LoadError } from "@/components/admin-programme/kit";

const LINKS = [
  { href: "/admin/arbitrage/grilles", label: "Grilles d'évaluation", description: "IVP, PCL, IAC, IIAC, SIC : consultation et nouvelles versions.", icon: Table2 },
  { href: "/admin/arbitrage/seuils", label: "Seuils du moteur", description: "Paliers de classe, sas IIAC, veto, discordance, pondérations LSO.", icon: SlidersHorizontal },
  { href: "/admin/arbitrage/campagnes", label: "Campagnes IAC", description: "Périmètre, chefferies, brigades, ouverture, clôture et calcul de l'IAC.", icon: MapPinned },
  {
    href: "/admin/arbitrage/index-lso",
    label: "Index public des Licences Sociales d'Opérer",
    description: "Activation à double validation, répétition, publication et retrait des attestations LSO.",
    icon: Globe2,
  },
];

export default function AdminArbitragePage() {
  const { data: thresholds, isError, error, refetch } = useThresholds();
  const t = thresholds?.active;

  return (
    <div className="space-y-8">
      <PageHeader title="Moteur d'arbitrage" description="Paramétrage de la Coordination Générale : référentiels versionnés, collecte citoyenne et index public." />

      <div className="grid auto-rows-fr gap-5 md:grid-cols-2 xl:grid-cols-4">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="block h-full">
            <Card className="dash-card-accent h-full transition-all hover:-translate-y-0.5 hover:border-[var(--dash-soft-border)] hover:shadow-md">
              <CardContent className="flex items-start gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                  <l.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">{l.label}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{l.description}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {isError && !thresholds && <LoadError error={error} onRetry={() => void refetch()} />}

      {t && (
        <Card>
          <CardHeader>
            <CardTitle>Seuils actifs (version {t.version})</CardTitle>
            <CardDescription>{t.note}</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-4">
              <Item label="Classes A / B / C" value={`${formatScore(t.classAMin)} / ${formatScore(t.classBMin)} / ${formatScore(t.classCMin)}`} />
              <Item label="Sas IIAC (rejet / déblocage)" value={`< ${formatScore(t.iiacRejectBelow)} / ≥ ${formatScore(t.iiacClearFrom)}`} />
              <Item label="Veto IAC / discordance" value={`< ${formatScore(t.iacVetoBelow)} / ≥ ${formatScore(t.discordanceMinGap)}`} />
              <Item label="Pondérations LSO (PCL / IAC)" value={`${formatScore(t.lsoWeightPcl, 3)} / ${formatScore(t.lsoWeightIac, 3)}`} />
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium text-foreground">{value}</dd>
    </div>
  );
}
