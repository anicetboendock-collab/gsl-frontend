/**
 * Logique pure du centre de notifications (regroupement par jour, libellés, compteur).
 * Forme servie par GET /notifications : { id, title, body, isRead, createdAt } + unreadCount.
 */

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

/** Adresse du centre de notifications (page dédiée). */
export const NOTIFICATIONS_PATH = "/notifications";
/** Nombre de notifications demandées par la page dédiée (la cloche en demande 10). */
export const NOTIFICATIONS_PAGE_SIZE = 50;

export type NotificationFilter = "all" | "unread";

export interface NotificationGroup {
  key: string;
  label: string;
  items: NotificationItem[];
}

function dayKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

/** « Aujourd'hui », « Hier » ou la date longue. */
export function dayLabel(date: Date, now: Date = new Date()): string {
  const key = dayKey(date);
  if (key === dayKey(now)) return "Aujourd'hui";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (key === dayKey(yesterday)) return "Hier";
  return date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

/** Regroupe par jour (plus récent d'abord) ; ignore les dates invalides en les rangeant sous « Date inconnue ». */
export function groupNotificationsByDay(items: NotificationItem[], now: Date = new Date()): NotificationGroup[] {
  const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const groups: NotificationGroup[] = [];
  for (const item of sorted) {
    const date = new Date(item.createdAt);
    const valid = !Number.isNaN(date.getTime());
    const key = valid ? dayKey(date) : "inconnue";
    let group = groups.find((g) => g.key === key);
    if (!group) {
      group = { key, label: valid ? dayLabel(date, now) : "Date inconnue", items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

/** Compteur non lu : privilégie le total serveur, sinon compte les éléments chargés. Jamais négatif. */
export function unreadTotal(items: NotificationItem[], serverCount?: number | null): number {
  if (typeof serverCount === "number" && Number.isFinite(serverCount)) return Math.max(0, Math.floor(serverCount));
  return items.filter((i) => !i.isRead).length;
}

/** Filtre appliqué aux notifications déjà chargées (aucun paramètre n'est ajouté à l'appel). */
export function filterNotifications(items: NotificationItem[], filter: NotificationFilter): NotificationItem[] {
  return filter === "unread" ? items.filter((i) => !i.isRead) : items;
}

/**
 * Mention sous la liste quand elle peut être partielle : non lues annoncées par le serveur mais absentes de la liste,
 * ou liste arrivée à la taille demandée. Null quand tout est affiché.
 */
export function partialListNotice(items: NotificationItem[], unread: number, pageSize: number = NOTIFICATIONS_PAGE_SIZE): string | null {
  const hidden = unread - items.filter((i) => !i.isRead).length;
  if (hidden > 0) {
    return `${hidden} notification${hidden > 1 ? "s non lues plus anciennes ne sont pas affichées" : " non lue plus ancienne n'est pas affichée"} sur cette page.`;
  }
  if (items.length >= pageSize) return `Cette page affiche les ${pageSize} notifications les plus récentes.`;
  return null;
}

export function formatUnreadBadge(count: number): string {
  return count > 99 ? "99+" : count > 9 ? "9+" : String(count);
}

export function unreadAriaLabel(count: number): string {
  if (count <= 0) return "Notifications, aucune non lue";
  return `Notifications, ${count} non lue${count > 1 ? "s" : ""}`;
}

const KIND_RULES: { test: RegExp; label: string }[] = [
  { test: /candidature/i, label: "Candidature" },
  { test: /probl[ée]matique/i, label: "Problématique" },
  { test: /verrouill|bloqu/i, label: "Sécurité du compte" },
  { test: /appareil|connexion/i, label: "Sécurité du compte" },
  { test: /message/i, label: "Messagerie" },
];

/** Libellé d'événement déduit du titre (l'API ne fournit pas de type) ; null si inconnu. */
export function notificationKindLabel(title: string): string | null {
  return KIND_RULES.find((r) => r.test.test(title))?.label ?? null;
}

/* ---- Pièces jointes de la messagerie (contrôle côté interface) ---- */

export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const ATTACHMENT_EXTENSIONS = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "png", "jpg", "jpeg", "txt", "csv"];

/** Renvoie un message d'erreur en français, ou null si le fichier est acceptable. */
export function validateAttachment(file: { name: string; size: number }): string | null {
  const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
  if (!ATTACHMENT_EXTENSIONS.includes(ext)) {
    return `Format non accepté. Formats autorisés : ${ATTACHMENT_EXTENSIONS.join(", ")}.`;
  }
  if (file.size <= 0) return "Le fichier est vide.";
  if (file.size > ATTACHMENT_MAX_BYTES) return "La pièce jointe dépasse 10 Mo.";
  return null;
}
