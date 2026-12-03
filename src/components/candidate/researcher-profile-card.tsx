"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useInvalidateSession } from "@/hooks/use-session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { Skeleton } from "@/components/ui/misc";
import {
  buildResearcherPayload,
  validateResearcherStep,
  isOrcidInvalid,
} from "@/components/candidate/researcher-profile-logic";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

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


const EMPTY_FORM = { institution: "", grade: "", highestDegree: "", domains: "", orcid: "", years: "", bio: "" };

function labelOf(options: { value: string; label: string }[], value: string | null): string | null {
  if (!value) return null;
  return options.find((o) => o.value === value)?.label ?? value;
}

export function ResearcherProfileCard() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const invalidateSession = useInvalidateSession();
  const {
    data: profile,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["researcher-profile"],
    queryFn: async () => (await apiClient.get<ResearcherProfile>("/auth/profil-chercheur")).data ?? null,
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [center, setCenter] = useState<{ id: string; label: string } | null>(null);
  const [centerQuery, setCenterQuery] = useState("");
  const [saving, setSaving] = useState(false);

  // Les champs sont rechargés depuis le profil à chaque ouverture de la modale.
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setCenterQuery("");
    setForm({
      institution: profile?.institution ?? "",
      grade: profile?.grade ?? "",
      highestDegree: profile?.highestDegree ?? "",
      domains: (profile?.researchDomains ?? []).join(", "),
      orcid: profile?.orcid ?? "",
      years: profile?.yearsOfExperience?.toString() ?? "",
      bio: profile?.bio ?? "",
    });
    setCenter(
      profile?.researchCenter
        ? {
            id: profile.researchCenter.id,
            label: profile.researchCenter.acronym
              ? `${profile.researchCenter.name} (${profile.researchCenter.acronym})`
              : profile.researchCenter.name,
          }
        : null,
    );
    // Rechargé seulement à l'ouverture : une mise à jour du profil en arrière-plan ne doit pas écraser la saisie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const trimmedQuery = centerQuery.trim();
  const { data: centers, isError: centersFailed, error: centersError, refetch: reloadCenters } = useQuery({
    queryKey: ["centres-recherche", trimmedQuery],
    queryFn: async () => (await apiClient.get<CenterResult[]>(`/centres-recherche?q=${encodeURIComponent(trimmedQuery)}`)).data ?? [],
    enabled: open && trimmedQuery.length >= 2,
    staleTime: 30_000,
  });

  function checkStep(step: "affiliation" | "parcours" | "presentation") {
    const found = validateResearcherStep(step, form);
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  async function save() {
    setSaving(true);
    try {
      await apiClient.patch("/auth/profil-chercheur", buildResearcherPayload(form, center?.id ?? null));
      push({ title: "Profil chercheur enregistré", variant: "success" });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["researcher-profile"] });
      invalidateSession();
    } catch (error) {
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  const summary: [string, string | null][] = [
    ["Institution de rattachement", profile?.institution ?? null],
    [
      "Centre de recherche",
      profile?.researchCenter
        ? profile.researchCenter.acronym
          ? `${profile.researchCenter.name} (${profile.researchCenter.acronym})`
          : profile.researchCenter.name
        : null,
    ],
    ["Grade ou fonction", labelOf(RESEARCHER_GRADES, profile?.grade ?? null)],
    ["Diplôme le plus élevé", labelOf(RESEARCHER_DEGREES, profile?.highestDegree ?? null)],
    ["ORCID", profile?.orcid ?? null],
    ["Années d'expérience", profile?.yearsOfExperience != null ? String(profile.yearsOfExperience) : null],
  ];
  const domains = profile?.researchDomains ?? [];
  const filled = summary.some(([, v]) => v) || domains.length > 0 || !!profile?.bio;

  const set = (key: keyof typeof EMPTY_FORM) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <Card data-testid="researcher-profile">
      <CardHeader>
        <CardTitle>Profil chercheur</CardTitle>
        <CardDescription>
          Votre affiliation et votre parcours scientifique, présentés à votre encadreur et au centre de recherche avec vos
          candidatures.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : isError ? (
          <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-foreground">
            <p>Impossible de charger votre profil chercheur.</p>
            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => void refetch()}>
              Réessayer
            </Button>
          </div>
        ) : (
          <>
            {!filled && (
              <p className="rounded-xl bg-warning/10 p-3 text-sm text-foreground" role="status">
                Votre profil chercheur n&apos;est pas encore renseigné : complétez-le avant de déposer une candidature.
              </p>
            )}
            <dl className="grid gap-4 sm:grid-cols-2">
              {summary.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-medium text-foreground">{value || "Non renseigné"}</dd>
                </div>
              ))}
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Domaines de recherche</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {domains.length > 0 ? (
                    domains.map((d) => (
                      <Badge key={d} tone="accent">
                        {d}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-sm text-muted-foreground">Non renseigné</span>
                  )}
                </dd>
              </div>
              {profile?.bio && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Présentation</dt>
                  <dd className="mt-1 whitespace-pre-line break-words text-sm text-foreground">{profile.bio}</dd>
                </div>
              )}
            </dl>
            <Button type="button" onClick={() => setOpen(true)}>
              Modifier mon profil chercheur
            </Button>
          </>
        )}
      </CardContent>

      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Mon profil chercheur"
        description="Trois étapes : affiliation, parcours, présentation."
        submitLabel="Enregistrer mon profil chercheur"
        submitting={saving}
        onSubmit={save}
        steps={[
          {
            id: "affiliation",
            label: "Affiliation",
            validate: () => checkStep("affiliation"),
            content: (
              <div className="grid gap-4">
                <div className="min-w-0">
                  <Label htmlFor="researcher-institution">Institution de rattachement</Label>
                  <Input id="researcher-institution" value={form.institution} onChange={(e) => set("institution")(e.target.value)} />
                </div>
                <div className="min-w-0">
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
                      {trimmedQuery.length >= 2 && centersFailed && !centers && (
                        <div className="mt-2">
                          <LoadError error={centersError} onRetry={() => void reloadCenters()} />
                        </div>
                      )}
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
                      <HelpText>Facultatif : seuls les centres vérifiés par l&apos;administration apparaissent.</HelpText>
                    </>
                  )}
                </div>
              </div>
            ),
          },
          {
            id: "parcours",
            label: "Parcours",
            validate: () => checkStep("parcours"),
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label htmlFor="researcher-grade">Grade ou fonction</Label>
                  <Select id="researcher-grade" value={form.grade} onChange={(e) => set("grade")(e.target.value)}>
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
                  <Select id="researcher-degree" value={form.highestDegree} onChange={(e) => set("highestDegree")(e.target.value)}>
                    <option value="">Non renseigné</option>
                    {RESEARCHER_DEGREES.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="min-w-0">
                  <Label htmlFor="researcher-orcid">ORCID (facultatif)</Label>
                  <Input
                    id="researcher-orcid"
                    value={form.orcid}
                    onChange={(e) => set("orcid")(e.target.value)}
                    placeholder="0000-0002-1825-0097"
                    aria-invalid={isOrcidInvalid(form.orcid) || undefined}
                  />
                  {errors.orcid && (
                    <p className="mt-1 text-sm text-danger" role="alert">
                      {errors.orcid}
                    </p>
                  )}
                </div>
                <div className="min-w-0">
                  <Label htmlFor="researcher-years">Années d&apos;expérience (facultatif)</Label>
                  <Input
                    id="researcher-years"
                    type="number"
                    min={0}
                    max={70}
                    value={form.years}
                    onChange={(e) => set("years")(e.target.value)}
                  />
                  {errors.years && (
                    <p className="mt-1 text-sm text-danger" role="alert">
                      {errors.years}
                    </p>
                  )}
                </div>
              </div>
            ),
          },
          {
            id: "presentation",
            label: "Présentation",
            validate: () => checkStep("presentation"),
            content: (
              <div className="grid gap-4">
                <div className="min-w-0">
                  <Label htmlFor="researcher-domains">Domaines de recherche</Label>
                  <Input
                    id="researcher-domains"
                    value={form.domains}
                    onChange={(e) => set("domains")(e.target.value)}
                    placeholder="Hydrogéologie, traçabilité des minerais"
                  />
                  <HelpText>Séparés par des virgules (15 au plus).</HelpText>
                  {errors.domains && (
                    <p className="mt-1 text-sm text-danger" role="alert">
                      {errors.domains}
                    </p>
                  )}
                </div>
                <div className="min-w-0">
                  <Label htmlFor="researcher-bio">Présentation</Label>
                  <Textarea id="researcher-bio" rows={4} value={form.bio} onChange={(e) => set("bio")(e.target.value)} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
}
