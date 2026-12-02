"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, CheckCheck, Settings } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsCenterPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [inAppEnabled, setInAppEnabled] = useState(true);
  const [busyAll, setBusyAll] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["notifications", "center"],
    queryFn: async () => {
      const res = await apiClient.get<NotificationItem[]>("/notifications?pageSize=50");
      return res as unknown as { data: NotificationItem[]; unreadCount: number };
    },
  });

  const items = data?.data ?? [];
  const filtered = filter === "unread" ? items.filter((n) => !n.isRead) : items;
  const unreadCount = data?.unreadCount ?? items.filter((n) => !n.isRead).length;

  async function markRead(id: string) {
    try {
      await apiClient.post(`/notifications/${id}/read`);
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
    }
  }

  async function markAllRead() {
    setBusyAll(true);
    try {
      await apiClient.post("/notifications/read-all");
      push({ title: "Toutes les notifications ont été marquées comme lues", variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusyAll(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Centre de notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Consultez vos alertes internes et gérez leur statut de lecture.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setPrefsOpen(true)}>
            <Settings className="h-4 w-4" aria-hidden /> Préférences
          </Button>
          {unreadCount > 0 && (
            <Button type="button" onClick={() => void markAllRead()} loading={busyAll}>
              <CheckCheck className="h-4 w-4" aria-hidden /> Tout marquer comme lu ({unreadCount})
            </Button>
          )}
        </div>
      </div>

      <div className="flex gap-2">
        <Button type="button" size="sm" variant={filter === "all" ? "primary" : "outline"} onClick={() => setFilter("all")}>
          Toutes ({items.length})
        </Button>
        <Button type="button" size="sm" variant={filter === "unread" ? "primary" : "outline"} onClick={() => setFilter("unread")}>
          Non lues ({unreadCount})
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={filter === "unread" ? "Aucune notification non lue" : "Aucune notification"}
          description="Vos nouvelles notifications internes apparaîtront ici."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-primary" aria-hidden />
              Notifications
            </CardTitle>
            <CardDescription>Les courriels externes ne sont pas envoyés en mode démonstration (catégorie C).</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border p-0">
            {filtered.map((item) => (
              <div
                key={item.id}
                className={`flex items-start justify-between gap-4 px-5 py-4 ${!item.isRead ? "bg-primary-50/40" : ""}`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">{item.title}</p>
                    {!item.isRead && <Badge tone="accent">Non lu</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">{item.body}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(item.createdAt).toLocaleString("fr-FR")}
                  </p>
                </div>
                {!item.isRead && (
                  <Button type="button" size="sm" variant="outline" onClick={() => void markRead(item.id)}>
                    <Check className="h-4 w-4" aria-hidden /> Marquer lu
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Modal
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        title="Préférences de notifications"
        description="Paramètres d'affichage interne."
        size="sm"
        footer={
          <Button type="button" onClick={() => setPrefsOpen(false)}>
            Fermer
          </Button>
        }
      >
        <div className="space-y-4 text-sm">
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4"
              checked={inAppEnabled}
              onChange={(e) => setInAppEnabled(e.target.checked)}
            />
            <span>
              Afficher les alertes dans le centre de notifications interne
            </span>
          </label>
          <p className="rounded-xl border border-border bg-surface-muted/50 p-3 text-xs text-muted-foreground">
            Les notifications par courriel externe relèvent de la catégorie C (service SMTP non branché) et ne sont pas actives.
          </p>
        </div>
      </Modal>
    </div>
  );
}
