"use client";

import { useParams } from "next/navigation";
import { MessagesWorkspace } from "@/components/messagerie/messages-workspace";
import { BINOME_EMPTY, BINOME_INTRO, MESSAGES_BASE } from "@/components/sujets-mpme/messages";

export default function ConversationMpmePage() {
  const { id } = useParams<{ id: string }>();
  return <MessagesWorkspace basePath={MESSAGES_BASE} conversationId={id} intro={BINOME_INTRO} emptyDescription={BINOME_EMPTY} />;
}
