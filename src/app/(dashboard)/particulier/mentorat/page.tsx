"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Offer {
  domains: string;
  experience: string;
  availabilityLanguages: string;
  companyLink: string;
  confidentialitySignedAt: string;
  status: "SUBMITTED" | "ACCEPTED" | "DECLINED";
}
const STATUS: Record<string, string> = { SUBMITTED: "En examen", ACCEPTED: "Retenue", DECLINED: "Non retenue" };

/** « Mon mentorat » : engagement de confidentialité signé avant tout accès à un dossier ; aucune rémunération demandée. */
export default function ParticulierMentoratPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["particulier-mentorat"], queryFn: async () => (await apiClient.get<{ offer: Offer | null }>("/particulier/mentorat")).data });
  const [form, setForm] = useState({ domains: "", experience: "", availabilityLanguages: "", companyLink: "", confidentialityEngagement: false, noFeeEngagement: false });
  useEffect(() => {
    const o = query.data?.offer;
    if (o) setForm((f) => ({ ...f, domains: o.domains, experience: o.experience, availabilityLanguages: o.availabilityLanguages, companyLink: o.companyLink }));
  }, [query.data]);
  const save = useMutation({
    mutationFn: () => apiClient.put("/particulier/mentorat", form),
    onSuccess: () => {
      push({ title: "Proposition enregistrée", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["particulier-mentorat"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  if (!query.data) return <Spinner />;
  const offer = query.data.offer;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mon mentorat</h1>
      {offer && (
        <p className="text-sm">
          Proposition <Badge tone={offer.status === "ACCEPTED" ? "success" : "muted"}>{STATUS[offer.status]}</Badge> · engagement de confidentialité signé
          le {formatDate(offer.confidentialitySignedAt)}
        </p>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Proposer mes compétences</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            {(
              [
                ["domains", "Domaines de compétence"],
                ["experience", "Expérience (années, fonctions)"],
                ["availabilityLanguages", "Disponibilité mensuelle et langues"],
                ["companyLink", "Lien éventuel avec une entreprise accompagnée par le Programme"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <Label htmlFor={`mentor-${key}`}>{label}</Label>
                <Input id={`mentor-${key}`} required={key !== "companyLink"} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </div>
            ))}
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <input type="checkbox" className="mt-1 accent-primary" checked={form.confidentialityEngagement} onChange={(e) => setForm({ ...form, confidentialityEngagement: e.target.checked })} />
              Je signe l&apos;engagement de confidentialité avant tout accès à un dossier et je déclare tout lien avec une entreprise accompagnée.
            </label>
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <input type="checkbox" className="mt-1 accent-primary" checked={form.noFeeEngagement} onChange={(e) => setForm({ ...form, noFeeEngagement: e.target.checked })} />
              Je ne demande aucune rémunération aux MPME ni aux étudiants.
            </label>
            <div>
              <Button type="submit" loading={save.isPending} disabled={!form.confidentialityEngagement || !form.noFeeEngagement}>
                Enregistrer
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
