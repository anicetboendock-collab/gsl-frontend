"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, PlusCircle } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { CampaignStatusBadge, PageHeader } from "@/components/arbitrage/badges";
import { PolygonEditor, type GeoPolygon } from "@/components/arbitrage/polygon-editor";
import { errorMessage, useCampaigns, useEntities } from "@/components/arbitrage/queries";
import { currentPeriod, formatDate, type CampaignDetail } from "@/lib/arbitrage";

export default function AdminCampagnesPage() {
  const campaigns = useCampaigns();
  const [creating, setCreating] = useState(false);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Campagnes IAC"
        description="Baromètre citoyen d'acceptabilité communautaire : périmètre de la concession, chefferies, brigades et règles de recevabilité. L'IAC n'est jamais saisi : il est calculé sur une campagne close et recevable."
        action={
          <Button onClick={() => setCreating(true)}>
            <PlusCircle className="h-4 w-4" /> Nouvelle campagne
          </Button>
        }
      />
      {creating && <CreateCampaign onCancel={() => setCreating(false)} />}
      {campaigns.isError && (
        <div role="alert" className="space-y-2 rounded-xl border border-danger/40 bg-surface p-4 text-sm">
          <p className="font-medium text-foreground">Impossible de charger les campagnes.</p>
          <Button variant="outline" size="sm" onClick={() => void campaigns.refetch()}>
            Réessayer
          </Button>
        </div>
      )}
      <Card>
        <CardContent className="pt-5">
          {campaigns.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (campaigns.data ?? []).length === 0 ? (
            <EmptyState title="Aucune campagne" />
          ) : (
            <ul className="divide-y divide-border">
              {campaigns.data!.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/admin/arbitrage/campagnes/${c.id}`}
                    className="focus-ring flex items-center justify-between gap-4 py-4 transition-colors hover:bg-surface-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{c.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {c.entityName} · période {c.period} · {c.chefferies.length} chefferie(s) · créée le {formatDate(c.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <CampaignStatusBadge status={c.status} />
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function CreateCampaign({ onCancel }: { onCancel: () => void }) {
  const { push } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const entities = useEntities();
  const principals = (entities.data ?? []).filter((e) => e.kind === "PRINCIPAL");
  const [polygon, setPolygon] = useState<GeoPolygon | null>(null);
  const [form, setForm] = useState({
    entityId: "",
    title: "",
    period: currentPeriod(),
    territory: "",
    chefferies: "",
    minHouseholds: "100",
    minChefferies: "3",
    maxGpsAccuracyM: "10",
    minPhotos: "2",
    supervisorOrganization: "",
  });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const chefferiesList = () =>
    form.chefferies
      .split(/[\n,;]/)
      .map((c) => c.trim())
      .filter(Boolean);
  const check = (message: string | null) => {
    setError(message ?? undefined);
    return message === null;
  };
  const checkIdentity = () => {
    if (!form.entityId) return check("Choisissez la concession (donneur d'ordre).");
    if (form.title.trim().length < 5) return check("Intitulé : 5 caractères au moins.");
    return check(null);
  };
  const checkPerimeter = () => {
    if (!polygon) return check("Le périmètre de la campagne est requis.");
    if (chefferiesList().length === 0) return check("Au moins une chefferie est requise.");
    return check(null);
  };

  async function submit() {
    const chefferies = chefferiesList();
    if (!checkIdentity() || !checkPerimeter()) return;
    setError(undefined);
    setBusy(true);
    try {
      const res = await apiClient.post<CampaignDetail>("/collecte/campagnes", {
        entityId: form.entityId,
        title: form.title.trim(),
        period: form.period.trim(),
        territory: form.territory,
        polygon,
        chefferies,
        minHouseholds: Number(form.minHouseholds),
        minChefferies: Number(form.minChefferies),
        maxGpsAccuracyM: form.maxGpsAccuracyM,
        minPhotos: Number(form.minPhotos),
        supervisorOrganization: form.supervisorOrganization,
      });
      push({ title: "Campagne créée (brouillon)", description: "Affectez les brigades puis ouvrez la collecte.", variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "campagnes"] });
      if (res.data) router.push(`/admin/arbitrage/campagnes/${res.data.id}`);
    } catch (err) {
      push({ title: "Création impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const grid = (children: React.ReactNode) => (
    <div className="grid gap-4 sm:grid-cols-2">
      {error && (
        <div className="sm:col-span-2">
          <FieldError message={error} />
        </div>
      )}
      {children}
    </div>
  );

  return (
    <MultiStepModal
      open
      onClose={onCancel}
      size="lg"
      title="Nouvelle campagne"
      description="Les formulaires hors périmètre, trop imprécis (GPS), sans photos ou en doublon sont refusés à la synchronisation."
      submitLabel="Créer la campagne"
      submitting={busy}
      onSubmit={submit}
      steps={[
        {
          id: "identite",
          label: "Concession et période",
          validate: checkIdentity,
          content: grid(
            <>
          <div>
            <Label htmlFor="c-entity">Concession (donneur d&apos;ordre)</Label>
            <Select id="c-entity" value={form.entityId} onChange={set("entityId")}>
              <option value="">Choisir…</option>
              {principals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="c-period">Période</Label>
            <Input id="c-period" value={form.period} onChange={set("period")} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="c-title">Intitulé</Label>
            <Input id="c-title" value={form.title} onChange={set("title")} placeholder="Baromètre IAC Kolwezi 2026" />
          </div>
          <div>
            <Label htmlFor="c-territory">Territoire</Label>
            <Input id="c-territory" value={form.territory} onChange={set("territory")} />
          </div>
          <div>
            <Label htmlFor="c-supervisor">Organisme superviseur indépendant</Label>
            <Input id="c-supervisor" value={form.supervisorOrganization} onChange={set("supervisorOrganization")} />
          </div>
            </>,
          ),
        },
        {
          id: "perimetre",
          label: "Périmètre",
          validate: checkPerimeter,
          content: grid(
            <>
          <div className="sm:col-span-2">
            <Label htmlFor="c-chefferies">Chefferies</Label>
            <Textarea id="c-chefferies" className="min-h-[64px]" value={form.chefferies} onChange={set("chefferies")} placeholder="Kawama, Musompo, Mutshatsha" />
            <HelpText>Une par ligne ou séparées par des virgules (50 au plus).</HelpText>
          </div>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium text-foreground">Périmètre de la concession</p>
            <PolygonEditor onChange={setPolygon} />
          </div>
            </>,
          ),
        },
        {
          id: "regles",
          label: "Règles de recevabilité",
          content: grid(
            <>
          <div>
            <Label htmlFor="c-households">Ménages minimum</Label>
            <Input id="c-households" type="number" min={1} value={form.minHouseholds} onChange={set("minHouseholds")} />
          </div>
          <div>
            <Label htmlFor="c-minchef">Chefferies minimum</Label>
            <Input id="c-minchef" type="number" min={1} value={form.minChefferies} onChange={set("minChefferies")} />
          </div>
          <div>
            <Label htmlFor="c-gps">Précision GPS maximale (m)</Label>
            <Input id="c-gps" type="number" min={1} step="0.5" value={form.maxGpsAccuracyM} onChange={set("maxGpsAccuracyM")} />
          </div>
          <div>
            <Label htmlFor="c-photos">Photos minimum par formulaire</Label>
            <Input id="c-photos" type="number" min={0} max={10} value={form.minPhotos} onChange={set("minPhotos")} />
          </div>
            </>,
          ),
        },
      ]}
    />
  );
}
