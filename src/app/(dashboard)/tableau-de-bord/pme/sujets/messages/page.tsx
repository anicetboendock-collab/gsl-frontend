"use client";

import { MessagesWorkspace } from "@/components/messagerie/messages-workspace";
import { BINOME_EMPTY, BINOME_INTRO, MESSAGES_BASE } from "@/components/sujets-mpme/messages";

/** Messagerie de la MPME : conversations avec les jeunes chercheurs qui ont accepté une invitation de binôme. */
export default function MessagesMpmePage() {
  return <MessagesWorkspace basePath={MESSAGES_BASE} intro={BINOME_INTRO} emptyDescription={BINOME_EMPTY} />;
}
