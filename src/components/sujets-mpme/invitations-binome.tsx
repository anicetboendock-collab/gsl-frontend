"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Handshake } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { INVITATION_LABELS, useInvitationsRecues, type InvitationBinome } from "./api";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Côté étudiant-chercheur (doc 2 §6) : invitations des MPME et des start-up à former un binôme, acceptées ou refusées
 * en ligne. Acceptée, l'invitation ouvre une conversation dans la messagerie de l'espace (`messagesBase`).
 * Composant à monter dans la page « Sujets » des espaces étudiant et chercheur (Lot 2a).
 */
export function InvitationsBinomeRecues({ messagesBase }: { messagesBase: string }) {
  const { data, isLoading, isError, error, refetch } = useInvitationsRecues();
  const [busy, setBusy] = useState<string | null>(null);
  const qc = useQueryClient();
  const { push } = useToast();

  async function repondre(invitation: InvitationBinome, decision: "ACCEPT" | "DECLINE") {
    setBusy(invitation.id);
    try {
      await apiClient.post(`/binomes/invitations/${invitation.id}/reponse`, { decision });
      await qc.invalidateQueries({ queryKey: ["sujets-mpme", "invitations-recues"] });
      await qc.invalidateQueries({ queryKey: ["messagerie"] });
      push({
        title: decision === "ACCEPT" ? "Invitation acceptée" : "Invitation refusée",
        description: decision === "ACCEPT" ? "La conversation est ouverte dans vos messages." : undefined,
        variant: "success",
      });
    } catch (e) {
      push({ title: "Réponse impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(null);
    }
  }

  if (isError && !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isLoading || !data || data.length === 0) return null;
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6" data-testid="invitations-binome">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
        <Handshake className="h-5 w-5 text-primary-700" aria-hidden /> Invitations à former un binôme
      </h2>
      <ul className="mt-3 divide-y divide-border">
        {data.map((i) => (
          <li key={i.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium text-foreground">{i.entreprise.nom}</p>
              <p className="text-muted-foreground">
                <span className="font-mono text-xs">{i.sujet.code}</span> {i.sujet.titre}
              </p>
              {i.message && <p className="mt-1 whitespace-pre-line text-muted-foreground">{i.message}</p>}
            </div>
            {i.statut === "PENDING" ? (
              <div className="flex gap-2">
                <Button size="sm" loading={busy === i.id} onClick={() => repondre(i, "ACCEPT")}>
                  Accepter
                </Button>
                <Button size="sm" variant="outline" disabled={busy === i.id} onClick={() => repondre(i, "DECLINE")}>
                  Refuser
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Badge tone={i.statut === "ACCEPTED" ? "success" : "muted"}>{INVITATION_LABELS[i.statut]}</Badge>
                {i.conversationId && (
                  <Link href={`${messagesBase}/${i.conversationId}`} className="text-sm font-medium text-primary-700 hover:underline">
                    Ouvrir la conversation
                  </Link>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
