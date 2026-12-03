"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Eye, PenLine, Trash2 } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { DATA_PROTECTION_EMAIL, ENGINEER_FORM_PATH, ENGINEER_SPACE_PATH, RESERVE_API, formatDateTime, type Overview } from "@/lib/reserve-ingenieurs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { downloadFromApi, useEngineerOverview } from "./use-engineer";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Droits de l'ingénieur sur ses données (note GCL-SITE-2026-11-RIT, chapitre 7) : consulter (tableau de bord et pièces),
 * corriger avant la vérification (formulaire), exporter (fichier JSON), demander la suppression (transmise à la protection
 * des données, traitée selon le registre des traitements du Programme).
 */
export function EngineerDataRights() {
  const { push } = useToast();
  const { data, isLoading, isError, error, refresh, refetch } = useEngineerOverview();
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);

  if (isLoading) return <Skeleton className="h-96" />;
  if (isError || !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  const dossier = data.dossier;

  async function exportData() {
    try {
      await downloadFromApi(`${RESERVE_API}/export`, "mes-donnees-reserve-ingenieurs.json");
    } catch (e) {
      push({ title: "Export impossible", description: errorMessage(e), variant: "error" });
    }
  }

  async function requestDeletion() {
    setSending(true);
    try {
      refresh((await apiClient.post<Overview>(`${RESERVE_API}/suppression`, { message: message.trim() })).data);
      setConfirming(false);
      push({ title: "Demande transmise", description: "La protection des données du Programme vous répondra par courriel.", variant: "success" });
    } catch (e) {
      push({ title: "Demande non transmise", description: errorMessage(e), variant: "error" });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="engineer-data-rights">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Mes données</h1>
        <p className="text-sm text-muted-foreground">
          Vos données sont traitées par l&apos;Incubateur Génération Contenu Local selon sa Politique de protection des données
          (GCL-PDS-2026-01). Les entreprises et les détenteurs de technologies ne voient qu&apos;un profil anonymisé tant que vous
          n&apos;acceptez pas d&apos;être présenté ; vos pièces ne sont lues que par l&apos;équipe de vérification.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-primary" aria-hidden />
            Consulter
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Votre fiche, vos pièces et l&apos;historique de votre dossier sont affichés dans votre{" "}
          <Link href={ENGINEER_SPACE_PATH} className="text-primary underline">
            tableau de bord
          </Link>{" "}
          et dans le formulaire.
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PenLine className="h-5 w-5 text-primary" aria-hidden />
            Corriger
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          {dossier && !dossier.editable ? (
            <p>
              La vérification de votre dossier a commencé : pour toute rectification, écrivez à{" "}
              <a href={`mailto:${DATA_PROTECTION_EMAIL}`} className="text-primary underline">
                {DATA_PROTECTION_EMAIL}
              </a>
              .
            </p>
          ) : (
            <>
              <p>Vous pouvez corriger votre fiche et vos pièces vous-même jusqu&apos;au début de la vérification.</p>
              <Link href={ENGINEER_FORM_PATH}>
                <Button variant="outline" size="sm">
                  Ouvrir ma fiche
                </Button>
              </Link>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="h-5 w-5 text-primary" aria-hidden />
            Exporter
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>Fichier JSON (format ouvert) : compte, réponses de la fiche, liste des pièces, historique des statuts, demandes.</p>
          <Button variant="outline" size="sm" onClick={exportData}>
            <Download className="h-4 w-4" aria-hidden />
            Exporter mes données
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trash2 className="h-5 w-5 text-danger" aria-hidden />
            Demander la suppression
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          {data.deletionRequest ? (
            <p className="text-foreground">
              Demande du {formatDateTime(data.deletionRequest.createdAt)} : {data.deletionRequest.statusLabel.toLowerCase()}.
            </p>
          ) : (
            <>
              <p>
                Votre demande est transmise à la protection des données du Programme ({DATA_PROTECTION_EMAIL}). Elle entraîne le retrait
                de votre candidature ; certaines traces peuvent être conservées si la loi l&apos;impose.
              </p>
              <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
                Demander la suppression de mes données
              </Button>
              <Modal
                open={confirming}
                onClose={() => setConfirming(false)}
                locked={sending}
                title="Demander la suppression de mes données"
                description="Une fois transmise, la demande ne peut pas être retirée en ligne. Elle entraîne le retrait de votre candidature."
                footer={
                  <>
                    <Button type="button" variant="ghost" onClick={() => setConfirming(false)} disabled={sending}>
                      Annuler
                    </Button>
                    <Button type="button" variant="danger" onClick={requestDeletion} loading={sending}>
                      Confirmer ma demande
                    </Button>
                  </>
                }
              >
                <Label htmlFor="deletion-message">Message (facultatif)</Label>
                <Textarea id="deletion-message" rows={4} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
              </Modal>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
