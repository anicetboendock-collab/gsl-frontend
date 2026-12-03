"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Flag } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { CHAT_REPORT_CATEGORY_LABELS, formatChatTime, type ChatAttachment } from "@/lib/messagerie";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

interface ReportSummary {
  id: string;
  category: string;
  status: "RECEIVED" | "REVIEWED";
  createdAt: string;
  reviewedAt: string | null;
  reporterName: string;
  candidateName: string;
  professorName: string;
  subject: string;
  rupTrackingCode: string;
}

interface ReportDetail extends ReportSummary {
  reason: string;
  reviewNote: string;
  contextSize: number;
  messages: { id: string; authorName: string; body: string; attachment: ChatAttachment | null; createdAt: string; reported: boolean }[];
}

/**
 * Responsable du suivi du Mémoire-projet : messages signalés par un participant d'une messagerie d'encadrement.
 * Aucune autre conversation n'est lisible ; chaque ouverture d'un signalement est journalisée.
 */
export function ReportedMessagesPage() {
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["messagerie", "signalements"],
    queryFn: async () => (await apiClient.get<ReportSummary[]>("/messagerie/signalements")).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Messages signalés</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Les conversations entre étudiants ou chercheurs et professeurs référents sont privées. Vous ne lisez ici que les
          messages qu&apos;un participant a signalés, avec les 5 messages qui les précèdent. Chaque lecture est journalisée.
        </p>
      </div>
      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : isError && !data ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Aucun message signalé" description="Les signalements des participants apparaîtront ici." />
      ) : (
        <ul className="space-y-3">
          {data.map((r) => (
            <li key={r.id}>
              <Card>
                <CardContent className="p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {r.candidateName} et {r.professorName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {CHAT_REPORT_CATEGORY_LABELS[r.category] ?? r.category} · signalé par {r.reporterName} le{" "}
                        {formatChatTime(r.createdAt)} · RUP {r.rupTrackingCode}
                      </p>
                      {r.subject && <p className="truncate text-xs text-muted-foreground">{r.subject}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={r.status === "REVIEWED" ? "success" : "warning"}>{r.status === "REVIEWED" ? "Examiné" : "À examiner"}</Badge>
                      <Button size="sm" variant="outline" onClick={() => setOpenId(openId === r.id ? null : r.id)} aria-expanded={openId === r.id}>
                        {openId === r.id ? "Fermer" : "Lire"}
                      </Button>
                    </div>
                  </div>
                  {openId === r.id && <ReportDetailPanel id={r.id} />}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReportDetailPanel({ id }: { id: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["messagerie", "signalements", id],
    queryFn: async () => (await apiClient.get<ReportDetail>(`/messagerie/signalements/${id}`)).data ?? null,
  });
  const review = useMutation({
    mutationFn: async () => (await apiClient.post<ReportDetail>(`/messagerie/signalements/${id}/examen`, { note })).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messagerie", "signalements"] });
      push({ title: "Signalement marqué comme examiné", variant: "success" });
    },
    onError: (e) => push({ title: "Enregistrement impossible", description: errorMessage(e), variant: "error" }),
  });
  if (isError && !data) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isLoading || !data) {
    return (
      <div className="flex justify-center py-6">
        <Spinner />
      </div>
    );
  }
  return (
    <div className="mt-4 space-y-4 border-t border-border pt-4">
      {data.reason && (
        <p className="text-sm">
          <span className="font-medium">Motif indiqué : </span>
          {data.reason}
        </p>
      )}
      <ol className="space-y-2" aria-label="Message signalé et contexte">
        {data.messages.map((m) => (
          <li key={m.id} className={cn("rounded-lg border px-3 py-2 text-sm", m.reported ? "bg-danger/5" : "border-border bg-surface-muted/50")}>
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{m.authorName}</span>
              <time dateTime={m.createdAt}>{formatChatTime(m.createdAt)}</time>
              {m.reported && (
                <span className="inline-flex items-center gap-1 text-danger">
                  <Flag className="h-3 w-3" aria-hidden /> Message signalé
                </span>
              )}
            </p>
            {m.body && <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p>}
            {m.attachment && <p className="mt-1 text-xs text-muted-foreground">Pièce jointe : {m.attachment.name}</p>}
          </li>
        ))}
      </ol>
      {data.status === "REVIEWED" ? (
        <p className="text-sm text-muted-foreground">
          Examiné le {formatChatTime(data.reviewedAt)}
          {data.reviewNote ? ` : ${data.reviewNote}` : "."}
        </p>
      ) : (
        <div className="space-y-2">
          <Label htmlFor={`note-${id}`}>Note interne (facultatif, chiffrée)</Label>
          <Textarea id={`note-${id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={3000} />
          <Button size="sm" onClick={() => review.mutate()} loading={review.isPending}>
            Marquer comme examiné
          </Button>
        </div>
      )}
    </div>
  );
}
