"use client";

import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, FileText, MessagesSquare, Send } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import type { FollowUpDetail, ProjectMessage } from "@/lib/followup";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

const KIND_TONE: Record<ProjectMessage["kind"], "default" | "primary" | "warning"> = {
  MESSAGE: "default",
  COMPTE_RENDU: "primary",
  RELANCE: "warning",
};

/** Issue publiee par le Jury Special (creation d'entreprise, embauche, Bootcamp de renforcement). */
export function OutcomeBanner({ followUp }: { followUp: FollowUpDetail }) {
  if (!followUp.outcome) return null;
  return (
    <div className="flex items-start gap-3 rounded-xl bg-success/10 px-4 py-3 text-sm text-foreground" role="status">
      <Award className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
      <p>
        <span className="font-semibold">Décision du Jury Spécial : {followUp.outcome.label}</span>
        {followUp.outcome.decidedAt ? ` (${formatDate(followUp.outcome.decidedAt)})` : ""}.
      </p>
    </div>
  );
}

async function uploadFile(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("confidentiality", "CONFIDENTIAL");
  return (await apiClient.upload<{ id: string }>("/documents", form)).data!.id;
}

/**
 * Fil d'echanges du projet (dossier v3.1) : etudiant, directeur de memoire, tuteur ou entreprise,
 * laboratoire et responsable du suivi ; comptes rendus de reunion et relances automatiques.
 */
export function ProjectThread({ followUp, allowAttachments = false }: { followUp: FollowUpDetail; allowAttachments?: boolean }) {
  const id = useId();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const key = ["suivis", followUp.id, "messages"];
  const { data, isLoading, isError } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<ProjectMessage[]>(`/suivis/${followUp.id}/messages`)).data ?? [],
    retry: false,
  });
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<"MESSAGE" | "COMPTE_RENDU">("MESSAGE");
  const [meetingDate, setMeetingDate] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const attachmentDocumentId = file ? await uploadFile(file) : undefined;
      await apiClient.post(`/suivis/${followUp.id}/messages`, {
        body: body.trim(),
        kind,
        ...(kind === "COMPTE_RENDU" ? { meetingDate } : {}),
        ...(attachmentDocumentId ? { attachmentDocumentId } : {}),
      });
      setBody("");
      setFile(null);
      setMeetingDate("");
      setOpen(false);
      push({ variant: "success", title: "Message envoyé", description: "Les autres participants du projet sont prévenus." });
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (error) {
      push({ variant: "error", title: "Message non envoyé", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessagesSquare className="h-5 w-5 shrink-0 text-primary" aria-hidden /> Fil d&apos;échanges du projet
        </CardTitle>
        <CardDescription>Étudiant, directeur de mémoire, tuteur industriel, laboratoire et responsable du suivi.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : isError ? (
          <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
            Le fil d&apos;échanges n&apos;a pas pu être chargé. Actualisez la page ou réessayez plus tard.
          </p>
        ) : !data || data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun échange pour le moment.</p>
        ) : (
          <ol className="space-y-3" aria-label="Messages du projet" data-testid="project-thread">
            {data.map((m) => (
              <li key={m.id} className="min-w-0 rounded-xl border border-border bg-surface p-3">
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{m.authorName}</span>
                  <span>{m.authorRoleLabel}</span>
                  <span aria-hidden>·</span>
                  <time dateTime={m.createdAt}>{formatDate(m.createdAt)}</time>
                  {m.kind !== "MESSAGE" && <Badge tone={KIND_TONE[m.kind]}>{m.kindLabel}</Badge>}
                </p>
                {m.meetingDate && <p className="mt-1 text-xs text-muted-foreground">Réunion du {formatDate(m.meetingDate)}</p>}
                <p className="mt-1 whitespace-pre-line text-sm text-foreground [overflow-wrap:anywhere]">{m.body}</p>
                {m.attachment && (
                  <a href={m.attachment.href} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline">
                    <FileText className="h-4 w-4" aria-hidden /> {m.attachment.fileName}
                  </a>
                )}
              </li>
            ))}
          </ol>
        )}
        {followUp.viewer.canMessage && (
          <div className="border-t border-border pt-4">
            <Button type="button" size="sm" onClick={() => setOpen(true)} data-testid="thread-compose-open">
              <Send className="h-4 w-4" aria-hidden /> Écrire un message
            </Button>
            <Modal
              open={open}
              onClose={() => setOpen(false)}
              locked={busy}
              title="Nouveau message"
              description="Les autres participants du projet sont prévenus."
              footer={
                <>
                  <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy} className="text-muted-foreground">
                    Annuler
                  </Button>
                  <Button type="submit" form={`${id}-form`} loading={busy} disabled={body.trim().length < 2 || (kind === "COMPTE_RENDU" && !meetingDate)}>
                    <Send className="h-4 w-4" aria-hidden /> Envoyer
                  </Button>
                </>
              }
            >
              <form id={`${id}-form`} onSubmit={submit} className="space-y-3">
                {allowAttachments && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="min-w-0">
                      <Label htmlFor={`${id}-kind`}>Type</Label>
                      <Select id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                        <option value="MESSAGE">Message</option>
                        <option value="COMPTE_RENDU">Compte rendu de réunion</option>
                      </Select>
                    </div>
                    {kind === "COMPTE_RENDU" && (
                      <div className="min-w-0">
                        <Label htmlFor={`${id}-date`}>Date de la réunion</Label>
                        <Input id={`${id}-date`} type="date" value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} required />
                      </div>
                    )}
                  </div>
                )}
                <div>
                  <Label htmlFor={`${id}-body`}>Votre message</Label>
                  <Textarea id={`${id}-body`} rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} required />
                </div>
                {allowAttachments && (
                  <div>
                    <Label htmlFor={`${id}-file`}>Pièce jointe (facultatif)</Label>
                    <input
                      id={`${id}-file`}
                      type="file"
                      accept="application/pdf,image/*"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      className="block w-full min-w-0 text-sm"
                    />
                    <HelpText>Compte rendu signé, feuille de présence… (PDF ou image).</HelpText>
                  </div>
                )}
              </form>
            </Modal>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
