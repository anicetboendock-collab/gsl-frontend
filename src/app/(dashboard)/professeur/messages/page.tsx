"use client";

import { MessagesWorkspace } from "@/components/messagerie/messages-workspace";

/** Messagerie d'encadrement : liste des conversations (sur telephone, ecran distinct du fil). */
export default function MessagesPage() {
  return <MessagesWorkspace basePath="/professeur/messages" />;
}
