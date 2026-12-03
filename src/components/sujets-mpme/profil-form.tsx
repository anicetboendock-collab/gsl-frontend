"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Label, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { useProfilCapacite, useReferentiels } from "./api";
import { Section } from "./shared";
import { LoadError, AnnexError } from "@/components/admin-programme/kit";

/** Déclaration « Services et compétences » (facultative) : sert au routage des sujets vers l'entreprise. */
export function ProfilCapaciteForm() {
  const { data: profil, isLoading, isError, error, refetch } = useProfilCapacite();
  const referentiels = useReferentiels();
  const ref = referentiels.data;
  const [form, setForm] = useState({ domaines: [] as string[], guichets: [] as string[], provinces: [] as string[], services: "", equipements: "", effectif: "", references: "" });
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const { push } = useToast();

  useEffect(() => {
    if (!profil) return;
    setForm({
      domaines: profil.domaines,
      guichets: profil.guichets,
      provinces: profil.provinces,
      services: profil.services,
      equipements: profil.equipements,
      effectif: profil.effectif === null ? "" : String(profil.effectif),
      references: profil.references,
    });
  }, [profil]);

  const toggle = (key: "domaines" | "guichets" | "provinces", value: string) =>
    setForm((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value] }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiClient.put("/pme/sujets/profil", { ...form, effectif: form.effectif === "" ? null : Number(form.effectif) });
      await qc.invalidateQueries({ queryKey: ["sujets-mpme"] });
      push({ title: "Services et compétences enregistrés", description: "Les sujets proposés sont mis à jour.", variant: "success" });
    } catch (err) {
      push({ title: "Enregistrement impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (isError && !profil) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isLoading || !profil) return <Skeleton className="h-96 w-full" />;
  const source = profil.routage.source;

  return (
    <form onSubmit={submit} className="space-y-6" data-testid="form-profil-capacite">
      <p className="text-sm text-muted-foreground">
        {source === "DECLARATION"
          ? "Les sujets vous sont proposés selon cette déclaration."
          : source === "FICHE_ENTREPRISE"
            ? `En attendant votre déclaration, les sujets sont proposés selon le secteur de votre fiche entreprise (${profil.entreprise.secteur}).`
            : "Déclarez vos services et compétences pour recevoir les sujets qui vous correspondent."}{" "}
        Cette déclaration est facultative et se remplit une seule fois.
      </p>
      <AnnexError query={referentiels} message="Les listes (domaines, guichets, provinces) n'ont pas pu être chargées." />
      <Section title="Domaines de compétence" description="Mêmes domaines que les compétences requises par les sujets.">
        <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="sr-only">Domaines</legend>
          {ref?.domaines.map((d) => (
            <label key={d.value} className="flex min-h-[2.5rem] items-center gap-2 rounded-lg border border-border px-3 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={form.domaines.includes(d.value)} onChange={() => toggle("domaines", d.value)} />
              {d.label}
            </label>
          ))}
        </fieldset>
      </Section>
      <Section title="Guichets et secteurs" description="Les sujets des guichets cochés vous sont proposés.">
        <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="sr-only">Guichets</legend>
          {ref?.guichets
            .filter((g) => !g.isSensitive)
            .map((g) => (
              <label key={g.value} className="flex min-h-[2.5rem] items-center gap-2 rounded-lg border border-border px-3 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={form.guichets.includes(g.value)} onChange={() => toggle("guichets", g.value)} />
                {g.label}
              </label>
            ))}
        </fieldset>
      </Section>
      <Section title="Provinces d'intervention" description="Aucune case cochée : toutes provinces.">
        <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          <legend className="sr-only">Provinces</legend>
          {ref?.provinces.map((p) => (
            <label key={p} className="flex min-h-[2.5rem] items-center gap-2 rounded-lg border border-border px-3 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={form.provinces.includes(p)} onChange={() => toggle("provinces", p)} />
              {p}
            </label>
          ))}
        </fieldset>
      </Section>
      <Section title="Moyens de l'entreprise">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Label htmlFor="p-services">Services proposés</Label>
            <Textarea id="p-services" rows={3} maxLength={3000} value={form.services} onChange={(e) => setForm({ ...form, services: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="p-equipements">Équipements</Label>
            <Textarea id="p-equipements" rows={3} maxLength={3000} value={form.equipements} onChange={(e) => setForm({ ...form, equipements: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="p-references">Références</Label>
            <Textarea id="p-references" rows={3} maxLength={3000} value={form.references} onChange={(e) => setForm({ ...form, references: e.target.value })} />
          </div>
          <div className="max-w-xs">
            <Label htmlFor="p-effectif">Effectif</Label>
            <Input id="p-effectif" type="number" min={0} inputMode="numeric" value={form.effectif} onChange={(e) => setForm({ ...form, effectif: e.target.value })} />
          </div>
        </div>
      </Section>
      <HelpText>Ces informations servent seulement à vous proposer des sujets ; elles ne sont pas publiées.</HelpText>
      <Button type="submit" loading={busy} className="w-full sm:w-auto">
        Enregistrer
      </Button>
    </form>
  );
}
