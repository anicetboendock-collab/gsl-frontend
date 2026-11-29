"use client";

import { useParams } from "next/navigation";
import { MessagesWorkspace } from "@/components/messagerie/messages-workspace";

/** Messagerie d'encadrement : fil d'une conversation. */
export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  return <MessagesWorkspace basePath="/professeur/messages" conversationId={id} />;
}
