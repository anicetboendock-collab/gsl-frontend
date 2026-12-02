"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError, HelpText, Input, Label, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/arbitrage/badges";
import { errorMessage, useThresholds } from "@/components/arbitrage/queries";
import { formatDate, formatScore, type ThresholdSet } from "@/lib/arbitrage";

const NUMERIC: { key: keyof ThresholdSet; label: string; help?: string; step?: string }[] = [
  { key: "classAMin", label: "Classe A à partir de" },
  { key: "classBMin", label: "Classe B à partir de" },
  { key: "classCMin", label: "Classe C à partir de", help: "En deçà : classe D." },
  { key: "iiacRejectBelow", label: "IIAC : rejet en dessous de", help: "Disjoncteur : élimination d'office, compte bloqué." },
  { key: "iiacClearFrom", label: "IIAC : déblocage à partir de", help: "Entre les deux : instruction conditionnelle (audit forensic)." },
  { key: "iacVetoBelow", label: "IAC : veto en dessous de" },
  { key: "discordanceMinGap", label: "Discordance : écart PCL − IAC ≥" },
  { key: "lsoWeightPcl", label: "Pondération LSO du PCL", step: "0.001" },
  { key: "lsoWeightIac", label: "Pondération LSO de l'IAC", step: "0.001" },
];

type Form = Record<string, string>;

function validate(f: Form): string | null {
  const n = (k: string) => Number(f[k]);
  for (const { key } of NUMERIC) if (f[key] === "" || !Number.isFinite(n(key))) return "Toutes les valeurs numériques sont requises.";
  if (!(n("classCMin") < n("classBMin") && n("classBMin") < n("classAMin") && n("classAMin") <= 100)) return "Les paliers doivent vérifier C < B < A ≤ 100.";
  if (!(n("iiacRejectBelow") <= n("iiacClearFrom"))) return "Le seuil de déblocage IIAC doit être supérieur ou égal au seuil de rejet.";
  if (Math.abs(n("lsoWeightPcl") + n("lsoWeightIac") - 1) > 1e-9) return "Les pondérations LSO doivent totaliser 1.";
  const delay = Number(f.rseMaxDelayMonths);
  if (!Number.isInteger(delay) || delay < 1 || delay > 36) return "Le délai RSE doit être un nombre entier de mois entre 1 et 36.";
  if (!f.rseZeroedPclPillar?.trim()) return "Indiquez le pilier PCL ramené à zéro par le verrou RSE.";
  if ((f.note ?? "").trim().length < 10) return "Motivez la nouvelle version (10 caractères au moins).";
  return null;
}

export default function AdminSeuilsPage() {
  const { data, isLoading } = useThresholds();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Form>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const a = data?.active;
    if (!a) return;
    const next: Form = { rseMaxDelayMonths: String(a.rseMaxDelayMonths), rseZeroedPclPillar: a.rseZeroedPclPillar, note: "" };
    for (const { key } of NUMERIC) next[key] = String(a[key]);
    setForm(next);
  }, [data?.active]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validate(form);
    if (problem) return setError(problem);
    setError(undefined);
    setBusy(true);
    try {
      await apiClient.post("/arbitrage/seuils", {
        ...form,
        rseMaxDelayMonths: Number(form.rseMaxDelayMonths),
        note: form.note!.trim(),
      });
      push({ title: "Nouvelle version des seuils active", description: "Les décisions passées conservent leur version.", variant: "success" });
      setModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "seuils"] });
    } catch (err) {
      push({ title: "Enregistrement impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Seuils du moteur"
        description="Paliers unifiés 35 / 60 / 85 du MoU. Chaque modification crée une nouvelle version active ; les décisions rendues gardent la version qui les a produites."
        action={
          <Button type="button" onClick={() => setModalOpen(true)}>
            <Save className="h-4 w-4" /> Publier une nouvelle version
          </Button>
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Nouvelle version des seuils (actuelle : v${data?.active.version})`}
        size="lg"
        locked={busy}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" form="admin-seuils-form" loading={busy}>
              <Save className="h-4 w-4" /> Publier la version {(data?.active.version ?? 0) + 1}
            </Button>
          </>
        }
      >
        <form id="admin-seuils-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {NUMERIC.map(({ key, label, help, step }) => (
            <div key={key}>
              <Label htmlFor={`t-${key}`}>{label}</Label>
              <Input id={`t-${key}`} type="number" step={step ?? "0.01"} value={form[key] ?? ""} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
              {help && <HelpText>{help}</HelpText>}
            </div>
          ))}
          <div>
            <Label htmlFor="t-rse-delay">Retard RSE toléré (mois)</Label>
            <Input id="t-rse-delay" type="number" min={1} max={36} value={form.rseMaxDelayMonths ?? ""} onChange={(e) => setForm((f) => ({ ...f, rseMaxDelayMonths: e.target.value }))} />
          </div>
          <div>
            <Label htmlFor="t-rse-pillar">Pilier PCL ramené à zéro (verrou RSE)</Label>
            <Input id="t-rse-pillar" maxLength={8} value={form.rseZeroedPclPillar ?? ""} onChange={(e) => setForm((f) => ({ ...f, rseZeroedPclPillar: e.target.value }))} />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Label htmlFor="t-note">Motif de la nouvelle version</Label>
            <Textarea id="t-note" maxLength={2000} value={form.note ?? ""} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
            <FieldError message={error} />
          </div>
        </form>
      </Modal>

      <Card>
        <CardHeader>
          <CardTitle>Historique</CardTitle>
          <CardDescription>Toutes les versions, la plus récente en premier.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm table-stack">
            <thead className="text-xs uppercase text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-2 pr-3">Version</th>
                <th className="py-2 pr-3">A / B / C</th>
                <th className="py-2 pr-3">IIAC</th>
                <th className="py-2 pr-3">Veto / discordance</th>
                <th className="py-2 pr-3">Pondérations LSO</th>
                <th className="py-2 pr-3">Motif</th>
                <th className="py-2">Date</th>
              </tr>
            </thead>
            <tbody>
              {(data?.history ?? []).map((t) => (
                <tr key={t.id} className="border-b border-border/60 align-top">
                  <td data-primary className="py-2 pr-3">
                    v{t.version} {t.isActive && <Badge tone="success">Active</Badge>}
                  </td>
                  <td data-label="A / B / C" className="py-2 pr-3">
                    {formatScore(t.classAMin)} / {formatScore(t.classBMin)} / {formatScore(t.classCMin)}
                  </td>
                  <td data-label="IIAC" className="py-2 pr-3">
                    {formatScore(t.iiacRejectBelow)} – {formatScore(t.iiacClearFrom)}
                  </td>
                  <td data-label="Veto / discordance" className="py-2 pr-3">
                    {formatScore(t.iacVetoBelow)} / {formatScore(t.discordanceMinGap)}
                  </td>
                  <td data-label="Pondérations LSO" className="py-2 pr-3">
                    {formatScore(t.lsoWeightPcl, 3)} + {formatScore(t.lsoWeightIac, 3)}
                  </td>
                  <td data-label="Motif" className="py-2 pr-3 text-muted-foreground">{t.note}</td>
                  <td data-label="Date" className="py-2 text-muted-foreground">{formatDate(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
