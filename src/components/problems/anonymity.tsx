"use client";

import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeOff, Lock } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Verrou publie sans le nom de l'entreprise (fiche B7 « Déposer un verrou en toute confidentialité »,
 * charte de confidentialite §2). L'identification aupres du Programme reste obligatoire : le
 * verrou appartient toujours a l'entreprise ; seul l'affichage public est anonymise.
 */
export const ANONYMITY_LABEL = "Publier sans le nom de l'entreprise";
const ANONYMITY_HELP =
  "Votre besoin apparaît sur la plateforme sans le nom de votre entreprise. L'identité de l'entreprise doit toutefois être déclarée au Programme lors du dépôt. Elle reste confidentielle et n'est communiquée qu'aux personnes qui en ont besoin pour traiter le verrou, sous engagement de confidentialité.";

export function AnonymousBadge() {
  return (
    <Badge tone="warning" data-testid="anonymous-badge">
      <EyeOff className="h-3 w-3" />
      Publié sans le nom
    </Badge>
  );
}

/** Case du formulaire de depot (non cochee par defaut). */
export const AnonymityField = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type">>(
  function AnonymityField(props, ref) {
    return (
      <div className="rounded-xl border border-border p-4">
        <label className="flex items-start gap-2 text-sm font-medium text-foreground" htmlFor="isAnonymous">
          <input ref={ref} id="isAnonymous" type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-primary" {...props} />
          <span>{ANONYMITY_LABEL}</span>
        </label>
        <HelpText>{ANONYMITY_HELP}</HelpText>
      </div>
    );
  },
);

interface IdentityAccessLogItem {
  id: string;
  userId: string;
  fullName: string | null;
  capacity: string;
  accessedAt: string;
}

const CAPACITY_LABELS: Record<string, string> = {
  SUPERVISOR: "Encadreur du candidat retenu",
  RESEARCH_CENTER: "Centre de recherche du candidat retenu",
};

/** Detail d'un verrou, cote proprietaire : choix de l'anonymat et journal des acces a l'identite. */
export function AnonymitySettings({ problemId, isAnonymous }: { problemId: string; isAnonymous: boolean }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const { data: log, isError, error, refetch } = useQuery({
    queryKey: ["problematique", problemId, "acces-identite", "journal"],
    queryFn: async () => (await apiClient.get<IdentityAccessLogItem[]>(`/problematiques/${problemId}/acces-identite/journal`)).data ?? [],
    enabled: isAnonymous,
  });

  async function toggle(next: boolean) {
    setSaving(true);
    try {
      await apiClient.patch(`/problematiques/${problemId}`, { isAnonymous: next });
      push({
        title: next ? "Verrou publié sans le nom de l'entreprise" : "Le nom de l'entreprise est affiché",
        variant: "success",
      });
      void queryClient.invalidateQueries({ queryKey: ["problematique", problemId] });
      void queryClient.invalidateQueries({ queryKey: ["problematiques"] });
    } catch (error) {
      push({ title: "Modification impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="anonymity-settings">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Lock className="h-4 w-4 text-primary" />
          Confidentialité du verrou
        </CardTitle>
        <CardDescription>{ANONYMITY_HELP}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="flex items-start gap-2 text-sm font-medium text-foreground" htmlFor="isAnonymousToggle">
          <input
            id="isAnonymousToggle"
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
            checked={isAnonymous}
            disabled={saving}
            onChange={(e) => void toggle(e.target.checked)}
          />
          <span>{ANONYMITY_LABEL}</span>
        </label>
        {isAnonymous && (
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Accès à l&apos;identité de l&apos;entreprise</p>
            {isError && !log ? (
              <LoadError error={error} onRetry={() => void refetch()} />
            ) : !log ? (
              <p className="mt-1 text-sm text-muted-foreground" role="status">Chargement…</p>
            ) : log.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">Aucun accès enregistré.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm text-foreground">
                {(log ?? []).map((entry) => (
                  <li key={entry.id}>
                    {entry.fullName ?? "Compte"} · {CAPACITY_LABELS[entry.capacity] ?? entry.capacity},{" "}
                    {new Date(entry.accessedAt).toLocaleString("fr-FR")}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
