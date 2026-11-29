"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

/**
 * Messagerie entre l'etudiant ou le chercheur et son professeur referent (API /messagerie).
 * Une conversation par paire, ouverte a l'acceptation de l'encadrement, en lecture seule a sa fin ;
 * historique en ajout seul, texte chiffre au repos, aucun acces de l'administration.
 */

export const THREAD_POLL_MS = 10_000;
export const BADGE_POLL_MS = 30_000;

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ChatConversation {
  id: string;
  kind: "REFERENT" | "BINOME"; // BINOME : Lot 2b (jeune chercheur et MPME, module Sujets)
  status: "OPEN" | "CLOSED";
  subject: string;
  closedReason: string;
  closedAt: string | null;
  other: { id: string; fullName: string; roleLabel: string };
  unreadCount: number;
  lastMessageAt: string | null;
  lastMessagePreview: string;
  lastMessageMine: boolean;
}

export interface ChatMessage {
  id: string;
  authorId: string;
  authorName: string;
  mine: boolean;
  body: string;
  attachment: ChatAttachment | null;
  createdAt: string;
  readByOther: boolean;
}

export interface ChatThread {
  conversation: ChatConversation;
  messages: ChatMessage[];
  hasMore: boolean;
  otherLastReadAt: string | null;
  canWrite: boolean;
  reportCategories: string[];
}

export interface ChatUnread {
  total: number;
  conversations: number;
}

export const CHAT_REPORT_CATEGORY_LABELS: Record<string, string> = {
  HARASSMENT: "Harcèlement ou propos humiliants",
  CORRUPTION: "Corruption, demande d'argent ou de faveur",
  DATA: "Données personnelles",
  NUISANCE: "Propos inappropriés ou nuisance",
};

export function useConversations(enabled = true) {
  return useQuery({
    queryKey: ["messagerie", "conversations"],
    enabled,
    queryFn: async () => (await apiClient.get<ChatConversation[]>("/messagerie/conversations")).data ?? [],
    refetchInterval: THREAD_POLL_MS,
  });
}

export function useUnreadMessages() {
  return useQuery({
    queryKey: ["messagerie", "non-lus"],
    queryFn: async () => (await apiClient.get<ChatUnread>("/messagerie/non-lus")).data ?? { total: 0, conversations: 0 },
    refetchInterval: BADGE_POLL_MS,
    // Un compte sans messagerie (403) n'affiche simplement pas de badge.
    retry: false,
  });
}

export function formatChatTime(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}
