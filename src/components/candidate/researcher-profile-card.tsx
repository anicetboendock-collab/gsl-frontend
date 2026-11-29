"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useInvalidateSession } from "@/hooks/use-session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

/** Profil chercheur (GET/PATCH /auth/profil-chercheur) : affiliation et parcours scientifique. */
interface ResearcherProfile {
  institution: string | null;
  researchCenterId: string | null;
  researchCenter: { id: string; name: string; acronym: string | null } | null;
  grade: string | null;
  highestDegree: string | null;
  researchDomains: string[] | null;
  orcid: string | null;
  yearsOfExperience: number | null;
  bio: string | null;
}

interface CenterResult {
  id: string;
  name: string;
  acronym: string | null;
  universityName: string | null;
}

export const RESEARCHER_GRADES: { value: string; label: string }[] = [
  { value: "ASSISTANT", label: "Assistant" },
  { value: "CHEF_DE_TRAVAUX", label: "Chef de travaux" },
  { value: "PROFESSEUR", label: "Professeur" },
  { value: "CHERCHEUR", label: "Chercheur" },
  { value: "CHERCHEUR_INDEPENDANT", label: "Chercheur indépendant" },
  { value: "AUTRE", label: "Autre" },
];

export const RESEARCHER_DEGREES: { value: string; label: string }[] = [
  { value: "LICENCE", label: "Licence" },
  { value: "MASTER", label: "Master" },
  { value: "DEA", label: "DEA" },
  { value: "DOCTORAT", label: "Doctorat" },
  { value: "POST_DOCTORAT", label: "Post-doctorat" },
];

const ORCID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

export function ResearcherProfileCard() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const invalidateSession = useInvalidateSession();
  const { data: profile, isLoading } = useQuery({
    queryKey: ["researcher-profile"],
    queryFn: async () => (await apiClient.get<ResearcherProfile>("/auth/profil-chercheur")).data ?? null,
  });
  const [form, setForm] = useState({ institution: "", grade: "", highestDegree: "", domains: "", orcid: "", years: "", bio: "" });
  const [center, setCenter] = useState<{ id: string; label: string } | null>(null);
  const [centerQuery, setCenterQuery] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setForm({
      institution: profile.institution ?? "",
      grade: profile.grade ?? "",
      highestDegree: profile.highestDegree ?? "",
      domains: (profile.researchDomains ?? []).join(", "),
      orcid: profile.orcid ?? "",
      years: profile.yearsOfExperience?.toString() ?? "",
      bio: profile.bio ?? "",
    });
    setCenter(
      profile.researchCenter
        ? {
            id: profile.researchCenter.id,
            label: profile.researchCenter.acronym
              ? `${profile.researchCenter.name} (${profile.researchCenter.acronym})`
              : profile.researchCenter.name,
          }
        : null,
    );
  }, [profile]);

  const trimmedQuery = centerQuery.trim();
  const { data: centers } = useQuery({
    queryKey: ["centres-recherche", trimmedQuery],
    queryFn: async () => (await apiClient.get<CenterResult[]>(`/centres-recherche?q=${encodeURIComponent(trimmedQuery)}`)).data ?? [],
    enabled: trimmedQuery.length >= 2,
    staleTime: 30_000,
  });

  const orcidInvalid = form.orcid.trim() !== "" && !ORCID_RE.test(form.orcid.trim());

  async function save() {
    setSaving(true);
    try {
      const domains = form.domains
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean);
      await apiClient.patch("/auth/profil-chercheur", {
        institution: form.institution.trim() || null,
        researchCenterId: center?.id ?? null,
        grade: form.grade || null,
        highestDegree: form.highestDegree || null,
        researchDomains: domains.length ? domains : null,
        orcid: form.orcid.trim() || null,
        yearsOfExperience: form.years === "" ? null : Number(form.years),
        bio: form.bio.trim() || null,
      });
      push({ title: "Profil chercheur enregistré", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["researcher-profile"] });
      invalidateSession();
    } catch (error) {
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="researcher-profile">
      <CardHeader>
        <CardTitle>Profil chercheur</CardTitle>
        <CardDescription>
          Votre affiliation et votre parcours scientifique, présentés à votre encadreur et au centre de recherche avec vos
          candidatures.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <Label htmlFor="researcher-institution">Institution de rattachement</Label>
              <Input
                id="researcher-institution"
                value={form.institution}
                onChange={(e) => setForm((f) => ({ ...f, institution: e.target.value }))}
              />
            </div>
            <div className="min-w-0 sm:col-span-2">
              <Label htmlFor="researcher-center">Centre de recherche</Label>
              {center ? (
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                  <span className="min-w-0 break-words text-sm text-foreground">{center.label}</span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setCenter(null)}>
                    Changer
                  </Button>
                </div>
              ) : (
                <>
                  <Input
                    id="researcher-center"
                    placeholder="Rechercher un centre vérifié"
                    value={centerQuery}
                    onChange={(e) => setCenterQuery(e.target.value)}
                    autoComplete="off"
                  />
                  {trimmedQuery.length >= 2 && centers && (
                    <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                      {centers.length === 0 ? (
                        <li className="p-2 text-sm text-muted-foreground">Aucun centre trouvé.</li>
                      ) : (
                        centers.map((c) => (
                          <li key={c.id}>
                            <button
                              type="button"
                              className="focus-ring w-full p-2 text-left text-sm hover:bg-surface-muted"
                              onClick={() => {
                                setCenter({ id: c.id, label: c.acronym ? `${c.name} (${c.acronym})` : c.name });
                                setCenterQuery("");
                              }}
                            >
                              {c.name}
                              {c.acronym ? ` (${c.acronym})` : ""}
                              {c.universityName && <span className="block text-xs text-muted-foreground">{c.universityName}</span>}
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </>
              )}
            </div>
            <div className="min-w-0">
              <Label htmlFor="researcher-grade">Grade ou fonction</Label>
              <Select id="researcher-grade" value={form.grade} onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value }))}>
                <option value="">Non renseigné</option>
                {RESEARCHER_GRADES.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor="researcher-degree">Diplôme le plus élevé</Label>
              <Select
                id="researcher-degree"
                value={form.highestDegree}
                onChange={(e) => setForm((f) => ({ ...f, highestDegree: e.target.value }))}
              >
                <option value="">Non renseigné</option>
                {RESEARCHER_DEGREES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0 sm:col-span-2">
              <Label htmlFor="researcher-domains">Domaines de recherche</Label>
              <Input
                id="researcher-domains"
                value={form.domains}
                onChange={(e) => setForm((f) => ({ ...f, domains: e.target.value }))}
                placeholder="Hydrogéologie, traçabilité des minerais"
              />
              <HelpText>Séparés par des virgules (15 au plus).</HelpText>
            </div>
            <div className="min-w-0">
              <Label htmlFor="researcher-orcid">ORCID (facultatif)</Label>
              <Input
                id="researcher-orcid"
                value={form.orcid}
                onChange={(e) => setForm((f) => ({ ...f, orcid: e.target.value }))}
                placeholder="0000-0002-1825-0097"
              />
              {orcidInvalid && <p className="mt-1 text-sm text-danger">Format attendu : 0000-0000-0000-0000.</p>}
            </div>
            <div className="min-w-0">
              <Label htmlFor="researcher-years">Années d&apos;expérience (facultatif)</Label>
              <Input
                id="researcher-years"
                type="number"
                min={0}
                max={70}
                value={form.years}
                onChange={(e) => setForm((f) => ({ ...f, years: e.target.value }))}
              />
            </div>
            <div className="min-w-0 sm:col-span-2">
              <Label htmlFor="researcher-bio">Présentation</Label>
              <Textarea id="researcher-bio" rows={4} value={form.bio} onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))} />
            </div>
            <div className="sm:col-span-2">
              <Button onClick={save} loading={saving} disabled={orcidInvalid}>
                Enregistrer mon profil chercheur
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
