"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Flag, Lock, MessagesSquare, Paperclip, Send, X } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import {
  CHAT_REPORT_CATEGORY_LABELS,
  THREAD_POLL_MS,
  formatChatTime,
  formatSize,
  useConversations,
  type ChatConversation,
  type ChatMessage,
  type ChatThread,
} from "@/lib/messagerie";
import { validateAttachment } from "@/lib/notifications";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HelpText, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

const MAX_BODY = 4000;

/**
 * Messagerie d'encadrement (etudiant ou chercheur et professeur referent), mobile d'abord :
 * sur telephone, la liste et le fil sont deux ecrans (`/messages` puis `/messages/[id]`) ;
 * a partir de 1024 px, la liste reste affichee a cote du fil. Rafraichissement toutes les 10 secondes.
 */
export function MessagesWorkspace({
  basePath,
  conversationId,
  intro,
  emptyDescription,
}: {
  basePath: string;
  conversationId?: string;
  // Lot 2b (module Sujets) : texte d'accueil et liste vide propres a la messagerie de la MPME (conversations BINOME).
  intro?: string;
  emptyDescription?: string;
}) {
  const list = useConversations();
  const { data: conversations, isLoading } = list;
  const hasThread = !!conversationId;

  return (
    <div className="min-w-0">
      <div className={cn("mb-4", hasThread && "hidden lg:block")}>
        <h1 className="font-display text-2xl font-bold text-foreground">Messages</h1>
        {intro ? (
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{intro}</p>
        ) : (
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Vos échanges avec votre professeur référent ou vos étudiants encadrés. Une conversation s&apos;ouvre dès que
          l&apos;encadrement est accepté. Seuls les deux participants la lisent ; l&apos;historique est conservé et ne peut
          être ni modifié ni supprimé.
        </p>
        )}
      </div>
      <div className="grid gap-4 lg:h-[calc(100dvh-14rem)] lg:min-h-[32rem] lg:grid-cols-[20rem_minmax(0,1fr)]">
        <section
          aria-label="Conversations"
          className={cn("min-w-0 rounded-2xl border border-border bg-surface lg:flex lg:flex-col lg:overflow-hidden", hasThread && "hidden lg:flex")}
        >
          {list.isError && !conversations ? (
            <div className="p-4">
              <LoadError error={list.error} onRetry={() => void list.refetch()} />
            </div>
          ) : (
            <ConversationList basePath={basePath} conversations={conversations} loading={isLoading} activeId={conversationId} emptyDescription={emptyDescription} />
          )}
        </section>
        <section
          aria-label="Conversation"
          className={cn("min-w-0 rounded-2xl border border-border bg-surface", !hasThread && "hidden lg:flex lg:items-center lg:justify-center")}
        >
          {conversationId ? (
            <ThreadView key={conversationId} basePath={basePath} conversationId={conversationId} />
          ) : (
            <div className="p-8 text-center text-sm text-muted-foreground">
              <MessagesSquare className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden />
              Choisissez une conversation dans la liste.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function ConversationList({
  basePath,
  conversations,
  loading,
  activeId,
  emptyDescription,
}: {
  basePath: string;
  conversations: ChatConversation[] | undefined;
  loading: boolean;
  activeId?: string;
  emptyDescription?: string;
}) {
  if (loading) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  if (!conversations || conversations.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          title="Aucune conversation pour l'instant"
          description={
            emptyDescription ??
            "Votre conversation s'ouvre automatiquement lorsque votre professeur référent accepte d'encadrer votre mémoire (ou lorsque vous acceptez un encadrement)."
          }
        />
      </div>
    );
  }
  return (
    <ul className="divide-y divide-border lg:overflow-y-auto" data-testid="conversation-list">
      {conversations.map((c) => {
        const active = c.id === activeId;
        return (
          <li key={c.id}>
            <Link
              href={`${basePath}/${c.id}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "focus-ring flex min-h-[4.5rem] items-start gap-3 px-4 py-3 transition-colors hover:bg-surface-muted",
                active && "bg-primary-50",
              )}
            >
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700"
              >
                {c.other.fullName.replace(/^Prof\.?\s+/, "").slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cn("truncate text-sm text-foreground", c.unreadCount > 0 ? "font-semibold" : "font-medium")}>
                    {c.other.fullName}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatChatTime(c.lastMessageAt)}</span>
                </span>
                <span className="block truncate text-xs text-muted-foreground">{c.other.roleLabel}</span>
                <span className="mt-0.5 flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                    {c.lastMessagePreview ? `${c.lastMessageMine ? "Vous : " : ""}${c.lastMessagePreview}` : "Aucun message"}
                  </span>
                  {c.status === "CLOSED" && <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Lecture seule" />}
                  {c.unreadCount > 0 && (
                    <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold leading-5 text-accent-foreground">
                      <span className="sr-only">Non lus : </span>
                      {c.unreadCount}
                    </span>
                  )}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function ThreadView({ basePath, conversationId }: { basePath: string; conversationId: string }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const messagesRef = useRef<ChatMessage[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, []);

  const markRead = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    await apiClient.post(`/messagerie/conversations/${conversationId}/lu`).catch(() => undefined);
    queryClient.invalidateQueries({ queryKey: ["messagerie"] });
  }, [conversationId, queryClient]);

  // Chargement initial.
  useEffect(() => {
    let cancelled = false;
    apiClient
      .get<ChatThread>(`/messagerie/conversations/${conversationId}`)
      .then((res) => {
        if (cancelled || !res.data) return;
        setThread(res.data);
        setMessages(res.data.messages);
        setHasMore(res.data.hasMore);
        lastRef.current = res.data.messages.at(-1)?.createdAt ?? null;
        scrollToEnd();
        if (res.data.conversation.unreadCount > 0) void markRead();
      })
      .catch((e) => !cancelled && setError(errorMessage(e, "Conversation introuvable.")));
    return () => {
      cancelled = true;
    };
  }, [conversationId, markRead, scrollToEnd, attempt]);

  // Rafraichissement toutes les 10 secondes tant que la conversation est ouverte a l'ecran.
  const loaded = thread !== null;
  useEffect(() => {
    if (!loaded) return;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      const query = lastRef.current ? `?apres=${encodeURIComponent(lastRef.current)}` : "";
      try {
        const res = await apiClient.get<ChatThread>(`/messagerie/conversations/${conversationId}${query}`);
        const data = res.data;
        if (!data) return;
        setThread((t) => (t ? { ...t, conversation: data.conversation, canWrite: data.canWrite, otherLastReadAt: data.otherLastReadAt } : data));
        const known = new Set(messagesRef.current.map((m) => m.id));
        const fresh = data.messages.filter((m) => !known.has(m.id));
        if (fresh.length) setMessages((current) => mergeMessages(current, fresh));
        const newest = data.messages.at(-1);
        if (newest) lastRef.current = newest.createdAt;
        const fromOther = fresh.filter((m) => !m.mine);
        const first = fromOther[0];
        if (first) {
          setAnnouncement(
            fromOther.length === 1
              ? `Nouveau message de ${first.authorName} : ${first.body.slice(0, 120)}`
              : `${fromOther.length} nouveaux messages`,
          );
          scrollToEnd();
          void markRead();
        }
      } catch {
        /* reseau intermittent : nouvel essai au prochain passage */
      }
    };
    const timer = window.setInterval(tick, THREAD_POLL_MS);
    return () => window.clearInterval(timer);
  }, [loaded, conversationId, markRead, scrollToEnd]);

  async function loadOlder() {
    const first = messages[0];
    if (!first) return;
    setLoadingOlder(true);
    try {
      const res = await apiClient.get<ChatThread>(
        `/messagerie/conversations/${conversationId}?avant=${encodeURIComponent(first.createdAt)}`,
      );
      if (res.data) {
        setMessages((current) => mergeMessages(current, res.data!.messages));
        setHasMore(res.data.hasMore);
      }
    } catch (e) {
      push({ title: "Chargement impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setLoadingOlder(false);
    }
  }

  function onSent(message: ChatMessage) {
    setMessages((current) => mergeMessages(current, [message]));
    lastRef.current = message.createdAt;
    queryClient.invalidateQueries({ queryKey: ["messagerie", "conversations"] });
    scrollToEnd();
  }

  const otherReadAt = thread?.otherLastReadAt ?? null;
  const lastMineId = useMemo(() => [...messages].reverse().find((m) => m.mine)?.id, [messages]);

  if (error) {
    return (
      <div className="p-6">
        <BackLink basePath={basePath} />
        <EmptyState
          title="Conversation indisponible"
          description={error}
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
            >
              Réessayer
            </Button>
          }
        />
      </div>
    );
  }
  if (!thread) {
    return (
      <div className="flex justify-center p-10">
        <Spinner />
      </div>
    );
  }
  const conversation = thread.conversation;

  return (
    <div className="flex h-[calc(100dvh-8rem)] min-h-[28rem] flex-col lg:h-full">
      <header className="flex items-start gap-3 border-b border-border px-4 py-3">
        <BackLink basePath={basePath} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-base font-semibold text-foreground">{conversation.other.fullName}</h2>
          <p className="truncate text-xs text-muted-foreground">
            {conversation.other.roleLabel}
            {conversation.subject ? ` · ${conversation.subject}` : ""}
          </p>
        </div>
        {conversation.status === "CLOSED" ? <Badge tone="muted">Lecture seule</Badge> : <Badge tone="success">Ouverte</Badge>}
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-4 sm:px-5" role="log" aria-label="Messages de la conversation">
        {hasMore && (
          <div className="mb-3 text-center">
            <Button variant="ghost" size="sm" onClick={loadOlder} loading={loadingOlder}>
              Afficher les messages précédents
            </Button>
          </div>
        )}
        {messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Aucun message pour l&apos;instant. Présentez-vous et convenez d&apos;un premier rendez-vous.
          </p>
        ) : (
          <ol className="space-y-3">
            {messages.map((m) => (
              <MessageBubble
                key={m.id}
                message={m}
                read={m.mine && !!otherReadAt && otherReadAt >= m.createdAt}
                showReceipt={m.id === lastMineId}
                onReport={() => setReporting(m)}
              />
            ))}
          </ol>
        )}
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      {thread.canWrite ? (
        <Composer conversationId={conversationId} onSent={onSent} />
      ) : (
        <p className="flex items-center gap-2 border-t border-border bg-surface-muted/60 px-4 py-3 text-sm text-muted-foreground">
          <Lock className="h-4 w-4 shrink-0" aria-hidden />
          {conversation.closedReason || "Cette conversation est en lecture seule."}
        </p>
      )}
      {reporting && <ReportMessageDialog message={reporting} onClose={() => setReporting(null)} />}
    </div>
  );
}

function BackLink({ basePath }: { basePath: string }) {
  return (
    <Link href={basePath} className="focus-ring -ml-1 rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted lg:hidden" aria-label="Retour aux conversations">
      <ArrowLeft className="h-5 w-5" />
    </Link>
  );
}

function MessageBubble({
  message,
  read,
  showReceipt,
  onReport,
}: {
  message: ChatMessage;
  read: boolean;
  showReceipt: boolean;
  onReport: () => void;
}) {
  return (
    <li className={cn("flex", message.mine ? "justify-end" : "justify-start")}>
      <div className={cn("group max-w-[85%] sm:max-w-[75%]")}>
        <div
          className={cn(
            "rounded-2xl px-3.5 py-2.5 text-sm shadow-sm",
            message.mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-surface-muted text-foreground",
          )}
        >
          <p className="sr-only">{message.mine ? "Vous" : message.authorName} :</p>
          {message.body && <p className="whitespace-pre-wrap break-words">{message.body}</p>}
          {message.attachment && <AttachmentLink messageId={message.id} attachment={message.attachment} mine={message.mine} />}
        </div>
        <div className={cn("mt-1 flex items-center gap-2 px-1 text-[11px] text-muted-foreground", message.mine && "justify-end")}>
          <time dateTime={message.createdAt}>{formatChatTime(message.createdAt)}</time>
          {message.mine && showReceipt && <span>{read ? "Lu" : "Envoyé"}</span>}
          {!message.mine && (
            <button
              type="button"
              onClick={onReport}
              className="focus-ring inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-danger"
              aria-label={`Signaler ce message de ${message.authorName}`}
            >
              <Flag className="h-3 w-3" aria-hidden /> Signaler
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

function AttachmentLink({ messageId, attachment, mine }: { messageId: string; attachment: NonNullable<ChatMessage["attachment"]>; mine: boolean }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const { blob } = await apiClient.getBlob(`/messagerie/messages/${messageId}/piece-jointe`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = attachment.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      push({ title: "Téléchargement impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={download}
      disabled={busy}
      className={cn(
        "focus-ring mt-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs",
        mine ? "bg-primary-700/40 hover:bg-primary-700/60" : "bg-surface hover:bg-muted",
      )}
    >
      <Download className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
      <span className="shrink-0 opacity-80">{formatSize(attachment.sizeBytes)}</span>
    </button>
  );
}

interface Uploaded {
  id: string;
  originalName: string;
  sizeBytes: number;
}

function Composer({ conversationId, onSent }: { conversationId: string; onSent: (m: ChatMessage) => void }) {
  const { push } = useToast();
  const [body, setBody] = useState("");
  const [attachment, setAttachment] = useState<Uploaded | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textId = `composer-${conversationId}`;

  async function pickFile(file: File | undefined) {
    if (!file) return;
    const problem = validateAttachment(file);
    if (problem) {
      push({ title: "Pièce jointe refusée", description: problem, variant: "error" });
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("confidentiality", "CONFIDENTIAL");
      const res = await apiClient.upload<Uploaded>("/documents", form);
      if (res.data) setAttachment(res.data);
    } catch (e) {
      push({ title: "Pièce jointe refusée", description: errorMessage(e), variant: "error" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (sending || (!body.trim() && !attachment)) return;
    setSending(true);
    try {
      const res = await apiClient.post<ChatMessage>(`/messagerie/conversations/${conversationId}/messages`, {
        body: body.trim(),
        attachmentDocumentId: attachment?.id ?? null,
      });
      if (res.data) onSent(res.data);
      setBody("");
      setAttachment(null);
    } catch (e) {
      push({ title: "Message non envoyé", description: errorMessage(e), variant: "error" });
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="border-t border-border px-3 py-3 sm:px-4">
      {attachment && (
        <p className="mb-2 flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-1.5 text-xs text-primary-700">
          <Paperclip className="h-3.5 w-3.5" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{attachment.originalName}</span>
          <button type="button" onClick={() => setAttachment(null)} className="focus-ring rounded p-0.5" aria-label="Retirer la pièce jointe">
            <X className="h-3.5 w-3.5" />
          </button>
        </p>
      )}
      <label htmlFor={textId} className="sr-only">
        Votre message
      </label>
      <div className="flex items-end gap-2">
        <input
          ref={fileRef}
          id={`${textId}-file`}
          type="file"
          className="sr-only"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.txt,.csv"
          onChange={(e) => pickFile(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="shrink-0"
          onClick={() => fileRef.current?.click()}
          loading={uploading}
          aria-label="Joindre un fichier"
          title="Joindre un fichier (confidentiel, 10 Mo maximum)"
        >
          {!uploading && <Paperclip className="h-4 w-4" />}
        </Button>
        <Textarea
          id={textId}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void submit();
          }}
          rows={2}
          maxLength={MAX_BODY}
          placeholder="Écrivez votre message..."
          className="min-h-[2.75rem] flex-1 resize-none"
        />
        <Button type="submit" size="icon" className="shrink-0" loading={sending} aria-label="Envoyer le message" disabled={!body.trim() && !attachment}>
          {!sending && <Send className="h-4 w-4" />}
        </Button>
      </div>
      <p className="mt-1 hidden text-[11px] text-muted-foreground sm:block">
        Ctrl + Entrée pour envoyer. Les messages ne peuvent être ni modifiés ni supprimés.
      </p>
    </form>
  );
}

function ReportMessageDialog({ message, onClose }: { message: ChatMessage; onClose: () => void }) {
  const { push } = useToast();
  const [category, setCategory] = useState("HARASSMENT");
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ trackingCode: string; organLabel: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    try {
      const res = await apiClient.post<{ trackingCode: string; organLabel: string }>(`/messagerie/messages/${message.id}/signalement`, {
        category,
        reason,
      });
      setDone(res.data ?? null);
    } catch (e) {
      push({ title: "Signalement impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Signaler ce message"
      size="sm"
      locked={sending}
      footer={
        done ? (
          <Button onClick={onClose}>Fermer</Button>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={onClose} disabled={sending}>
              Annuler
            </Button>
            <Button type="submit" form="report-message-form" variant="danger" loading={sending}>
              Envoyer le signalement
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="space-y-3 text-sm">
          <p>
            Votre signalement a été enregistré au registre unique des plaintes et signalements (RUP) et transmis à :{" "}
            <strong>{done.organLabel}</strong>.
          </p>
          <p>
            Code de suivi : <strong className="font-mono">{done.trackingCode}</strong>. Conservez-le : il vous permet de suivre le
            traitement depuis la rubrique « Signaler ».
          </p>
        </div>
      ) : (
        <form id="report-message-form" onSubmit={submit} className="space-y-4">
          <blockquote className="rounded-lg bg-surface-muted px-3 py-2 text-sm">
            <span className="block text-xs text-muted-foreground">{message.authorName}</span>
            <span className="line-clamp-4 whitespace-pre-wrap">{message.body || message.attachment?.name}</span>
          </blockquote>
          <div>
            <Label htmlFor="report-category">Motif</Label>
            <Select id="report-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {Object.entries(CHAT_REPORT_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="report-reason">Précisions (facultatif)</Label>
            <Textarea id="report-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} rows={3} />
          </div>
          <HelpText>
            Le signalement est nominatif. Le message signalé et les 5 messages qui le précèdent pourront être lus par le
            responsable du suivi du Mémoire-projet de l&apos;Incubateur, et le signalement est transmis à l&apos;organe compétent du
            RUP (Cellule Éthique et Équité pour un harcèlement). Le reste de la conversation reste privé.
          </HelpText>
        </form>
      )}
    </Modal>
  );
}
