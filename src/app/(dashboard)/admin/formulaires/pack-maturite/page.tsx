"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { AdminHeading, formatDateTime } from "@/components/public-forms/admin-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Label } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { FormModal } from "@/components/admin/motif-modal";
import { LoadError } from "@/components/admin-programme/kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

interface PackStatus {
  release: { id: string; publishedAt: string; originalName: string; sizeBytes: number; scanStatus: string } | null;
  pendingRequests: number;
  sentRequests: number;
}

const SCAN_LABELS: Record<string, string> = {
  PENDING: "analyse antivirale en cours : l'envoi partira dès la fin de l'analyse",
  CLEAN: "analysé, sain",
  NOT_SCANNED: "disponible",
  INFECTED: "bloqué par l'antivirus",
  SCAN_ERROR: "échec de l'analyse antivirale",
};

export default function AdminPackMaturitePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "pack-maturite"],
    queryFn: async () => (await apiClient.get<PackStatus>("/admin/pack-maturite")).data!,
  });

  async function publish() {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      await apiClient.upload("/admin/pack-maturite", form);
      push({
        title: "Pack Maturité 2027 publié",
        description: COURRIEL_BRANCHE ? "Les demandes en attente reçoivent le lien par courriel." : "L'envoi de courriels n'est pas encore actif : les demandeurs ne reçoivent pas le lien.",
        variant: "success",
      });
      setFile(null);
      setConfirming(false);
      if (input.current) input.current.value = "";
      void queryClient.invalidateQueries({ queryKey: ["admin", "pack-maturite"] });
    } catch (error) {
      push({ title: "Publication impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Pack Maturité 2027">
        {COURRIEL_BRANCHE
          ? "Tant que le PDF n'est pas publié, les demandeurs voient « Le Pack Maturité 2027 vous sera envoyé par courriel dès sa publication ». Dès la publication, chaque demande en attente reçoit un lien de téléchargement valable 30 jours."
          : "Tant que le PDF n'est pas publié, les demandeurs voient qu'il n'est pas encore disponible au téléchargement. L'envoi de courriels n'est pas encore actif : à la publication, les demandes en attente ne reçoivent rien."}
      </AdminHeading>
      {isError ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <Skeleton className="h-32" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">Demandes en attente du PDF</p>
              <p className="mt-1 font-display text-3xl font-bold text-foreground" data-testid="pack-pending">
                {data.pendingRequests}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">PDF déjà envoyés</p>
              <p className="mt-1 font-display text-3xl font-bold text-foreground">{data.sentRequests}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">Version publiée</p>
              {data.release ? (
                <p className="mt-1 break-words text-sm text-foreground">
                  {data.release.originalName} · {formatDateTime(data.release.publishedAt)} (
                  {SCAN_LABELS[data.release.scanStatus] ?? data.release.scanStatus})
                </p>
              ) : (
                <p className="mt-1 text-sm text-foreground">Aucune</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{data?.release ? "Publier une nouvelle version" : "Publier le PDF"}</CardTitle>
          <CardDescription>Le fichier est vérifié, neutralisé et analysé comme tout document de la plateforme.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label htmlFor="pack-file">Fichier PDF</Label>
            <input
              ref={input}
              id="pack-file"
              type="file"
              accept="application/pdf"
              className="block w-full min-w-0 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-surface-muted file:px-3 file:py-2"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <HelpText>PDF uniquement, 50 Mo au plus.</HelpText>
          </div>
          <Button onClick={() => setConfirming(true)} disabled={!file || busy}>
            <Upload className="h-4 w-4" aria-hidden /> {COURRIEL_BRANCHE ? "Publier et envoyer aux demandes en attente" : "Publier la version"}
          </Button>
          <FormModal
            open={confirming}
            onClose={() => setConfirming(false)}
            title="Publier le Pack Maturité 2027"
            size="sm"
            submitLabel={COURRIEL_BRANCHE ? "Publier et envoyer" : "Publier"}
            onSubmit={publish}
          >
            <p className="text-sm text-foreground">
              Le fichier « {file?.name} » devient la version publiée.{" "}
              {COURRIEL_BRANCHE
                ? `${data?.pendingRequests ?? 0} demande(s) en attente reçoivent aussitôt un lien de téléchargement par courriel. Les courriels déjà partis ne peuvent pas être rappelés.`
                : `L'envoi de courriels n'est pas encore actif : les ${data?.pendingRequests ?? 0} demande(s) en attente ne reçoivent pas le lien.`}
            </p>
          </FormModal>
        </CardContent>
      </Card>
    </div>
  );
}
