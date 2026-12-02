import { describe, expect, it } from "vitest";
import {
  formatUnreadBadge,
  groupNotificationsByDay,
  notificationKindLabel,
  unreadAriaLabel,
  unreadTotal,
  validateAttachment,
  type NotificationItem,
} from "./notifications";

const now = new Date(2026, 10, 25, 12, 0, 0);
const n = (id: string, d: Date, isRead = false): NotificationItem => ({ id, title: id, body: "", isRead, createdAt: d.toISOString() });

describe("groupNotificationsByDay", () => {
  it("regroupe par jour avec Aujourd'hui et Hier, plus récent d'abord", () => {
    const groups = groupNotificationsByDay(
      [n("a", new Date(2026, 10, 24, 9)), n("b", new Date(2026, 10, 25, 8)), n("c", new Date(2026, 10, 25, 10)), n("d", new Date(2026, 10, 20, 10))],
      now,
    );
    expect(groups.map((g) => g.label)).toEqual(["Aujourd'hui", "Hier", expect.stringContaining("20")]);
    expect(groups[0]!.items.map((i) => i.id)).toEqual(["c", "b"]);
  });
  it("gère une date invalide et une liste vide", () => {
    expect(groupNotificationsByDay([], now)).toEqual([]);
    const g = groupNotificationsByDay([{ id: "x", title: "", body: "", isRead: true, createdAt: "nope" }], now);
    expect(g[0]!.label).toBe("Date inconnue");
  });
});

describe("compteur non lu", () => {
  it("préfère le total serveur, sinon compte localement", () => {
    expect(unreadTotal([n("a", now)], 7)).toBe(7);
    expect(unreadTotal([n("a", now), n("b", now, true)])).toBe(1);
    expect(unreadTotal([], -3)).toBe(0);
  });
  it("formate la pastille et le libellé d'accessibilité", () => {
    expect(formatUnreadBadge(3)).toBe("3");
    expect(formatUnreadBadge(12)).toBe("9+");
    expect(formatUnreadBadge(150)).toBe("99+");
    expect(unreadAriaLabel(0)).toContain("aucune");
    expect(unreadAriaLabel(1)).toBe("Notifications, 1 non lue");
    expect(unreadAriaLabel(2)).toBe("Notifications, 2 non lues");
  });
});

describe("notificationKindLabel", () => {
  it("déduit un libellé ou renvoie null", () => {
    expect(notificationKindLabel("Candidature validée")).toBe("Candidature");
    expect(notificationKindLabel("Nouvelle problématique publiée")).toBe("Problématique");
    expect(notificationKindLabel("Compte verrouillé")).toBe("Sécurité du compte");
    expect(notificationKindLabel("Bienvenue")).toBeNull();
  });
});

describe("validateAttachment", () => {
  it("accepte un PDF raisonnable", () => {
    expect(validateAttachment({ name: "cv.PDF", size: 1000 })).toBeNull();
  });
  it("refuse format, taille et fichier vide", () => {
    expect(validateAttachment({ name: "virus.exe", size: 10 })).toMatch(/Format/);
    expect(validateAttachment({ name: "noext", size: 10 })).toMatch(/Format/);
    expect(validateAttachment({ name: "a.pdf", size: 11 * 1024 * 1024 })).toMatch(/10 Mo/);
    expect(validateAttachment({ name: "a.pdf", size: 0 })).toMatch(/vide/);
  });
});
