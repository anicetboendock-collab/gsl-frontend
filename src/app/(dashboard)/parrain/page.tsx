"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate, formatDateTime } from "@/lib/ecoute";
import { MANDATE_STATUS_LABELS } from "@/lib/parrains";
import { RUP_CATEGORY_LABELS } from "@/lib/signalements";
import { useParrainDashboard } from "@/components/parrains/use-parrain";
import { QueryState } from "@/components/parrains/query-state";
import { KyuConfirmModal } from "@/components/kyu/confirm-modal";
import { NationalIndicators } from "@/components/dashboard/institution-indicators";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Bilan {
  year: number;
  maskedBelow: number;
  total: number | null;
  byCategory: { value: string; count: number | null }[];
  acknowledgedWithin48h: number | null;
  medianAcknowledgementHours: number | null;
}

export default function ParrainHomePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useParrainDashboard();
  const [confirming, setConfirming] = useState(false);
  const bilan = useQuery({ queryKey: ["rup-bilan"], queryFn: async () => (await apiClient.get<Bilan>("/signalements/bilan")).data });
  const sign = useMutation({
    mutationFn: () => apiClient.post("/parrain/acte-acceptation"),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["parrain-dashboard"] }),
    onError: (error) => push({ title: "Signature impossible", description: errorMessage(error), variant: "error" }),
  });
  if (!query.data) return <QueryState query={query} />;
  const d = query.data;
  const m = d.mandate;
  if (d.archived) return <Card><CardContent className="pt-6">Votre mandat est archivé.</CardContent></Card>;
  const show = (v: number | null) => (v === null ? `< ${bilan.data?.maskedBelow ?? 5}` : String(v));
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-3 pt-6 text-sm">
          <p className="font-display text-xl font-bold">
            Bienvenue, {m.title} {m.fullName}.
          </p>
          <p>
            Génération Contenu Local est une initiative privée d&apos;intérêt public, portée par l&apos;Incubateur Génération Contenu Local. Le
            Collège des Parrains institutionnels en est le gardien moral : il veille à son éthique, lui ouvre des portes et assure sa
            continuité, à titre personnel et sans aucun pouvoir de décision sur les dossiers.
          </p>
          <p>Conformément à la Charte du Collège, vous n&apos;avez accès à aucun dossier individuel : cette règle protège les personnes accompagnées comme elle vous protège vous-même.</p>
          <p className="font-semibold">Ouvrir les portes, jamais les forcer.</p>
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mon mandat</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <Badge tone={d.readOnly ? "warning" : "success"}>{MANDATE_STATUS_LABELS[m.status]}</Badge>
            <p>
              Du {formatDate(m.startDate)} au {formatDate(m.endDate)}
            </p>
            <p>Fronts : {m.fronts.join(", ") || "-"}</p>
            {m.acceptanceSignedAt ? (
              <p className="text-muted-foreground">Acte d&apos;acceptation signé le {formatDate(m.acceptanceSignedAt)}</p>
            ) : (
              !d.readOnly && (
                <Button size="sm" loading={sign.isPending} onClick={() => setConfirming(true)}>
                  Signer l&apos;acte d&apos;acceptation
                </Button>
              )
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Prochaine réunion du Collège</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {d.nextMeeting ? (
              <p>
                {d.nextMeeting.title} · {formatDateTime(d.nextMeeting.startsAt)} · {d.nextMeeting.location}
              </p>
            ) : (
              <p className="text-muted-foreground">Aucune réunion programmée.</p>
            )}
            {d.lastBoardReplyAt && <p className="mt-2">Dernière réponse du Conseil d&apos;administration : {formatDate(d.lastBoardReplyAt)}</p>}
            <Link href="/parrain/college" className="mt-2 inline-block font-medium text-primary hover:underline">
              Ordres du jour et comptes rendus
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Déclaration d&apos;intérêts</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p>À renouveler avant le {formatDate(d.declarationDueOn)}.</p>
            <Link href="/parrain/declarations" className="mt-2 inline-block font-medium text-primary hover:underline">
              Déclarer mes intérêts
            </Link>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bilan anonymisé du RUP : Registre unique des plaintes ({bilan.data?.year})</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {bilan.data ? (
            <>
              <p>
                Total : {show(bilan.data.total)} · accusés de réception sous 48 h : {show(bilan.data.acknowledgedWithin48h)}
              </p>
              <ul className="mt-2 grid gap-1 sm:grid-cols-3">
                {bilan.data.byCategory.map((c) => (
                  <li key={c.value}>
                    {RUP_CATEGORY_LABELS[c.value]} : {show(c.count)}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">Aucun dossier individuel ; aucun résultat portant sur moins de 5 personnes ou entreprises.</p>
            </>
          ) : bilan.isError ? (
            <QueryState query={bilan} />
          ) : (
            <Spinner />
          )}
        </CardContent>
      </Card>
      {d.indicators && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold">Le Programme en chiffres (données agrégées)</h2>
          <NationalIndicators data={d.indicators} />
        </section>
      )}
      <KyuConfirmModal
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Signer l'acte d'acceptation"
        description="La signature est horodatée ; aucune annulation en ligne n'est proposée."
        confirmLabel="Confirmer la signature"
        onConfirm={async () => {
          try {
            await sign.mutateAsync();
            setConfirming(false);
          } catch {
            // L'échec est signalé par la mutation ; la modale reste ouverte.
          }
        }}
      >
        <p className="text-sm text-muted-foreground">
          Vous acceptez le mandat de membre du Collège des Parrains institutionnels, du {formatDate(m.startDate)} au {formatDate(m.endDate)}.
        </p>
      </KyuConfirmModal>
    </div>
  );
}
