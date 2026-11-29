// @vitest-environment jsdom
import { createElement, useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TalkToSomeoneButton, TalkToSomeonePanel } from "./talk-to-someone";
import { BENEFICIARY_SPACE_PREFIXES, CELLULE_ECOUTE, isBeneficiarySpace } from "@/lib/ecoute";

/**
 * Note GCL-SITE-2026-11-SM, règle de confidentialité technique : le bouton « Parler à quelqu'un » n'émet aucune
 * requête (ni fetch, ni XHR, ni balise), n'écrit rien (ni cookie, ni stockage local) et ses liens ne contiennent
 * aucune donnée du compte.
 */
function Harness() {
  const [open, setOpen] = useState(false);
  return createElement(
    "div",
    null,
    createElement(TalkToSomeoneButton, { open, onToggle: () => setOpen((v) => !v) }),
    createElement(TalkToSomeonePanel, { open, onClose: () => setOpen(false) }),
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Parler à quelqu'un", () => {
  it("affiche WhatsApp, l'appel et le courriel au clic, sans aucune requête réseau ni écriture", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const xhrOpen = vi.spyOn(XMLHttpRequest.prototype, "open");
    const beacon = vi.fn();
    Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const cookieBefore = document.cookie;

    render(createElement(Harness));
    const button = screen.getByRole("button", { name: "Parler à quelqu'un" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");

    const whatsapp = screen.getByRole("link", { name: /WhatsApp, 24 h\/24 : 0999 900 057/ });
    expect(whatsapp.getAttribute("href")).toBe("https://wa.me/243999900057");
    expect(whatsapp.getAttribute("rel")).toContain("noreferrer");
    expect(screen.getByRole("link", { name: /Appeler : \+243 999 900 057/ }).getAttribute("href")).toBe("tel:+243999900057");
    expect(screen.getByRole("link", { name: CELLULE_ECOUTE.email }).getAttribute("href")).toBe(`mailto:${CELLULE_ECOUTE.email}`);

    fireEvent.click(screen.getByRole("button", { name: "Masquer les coordonnées" }));
    expect(button.getAttribute("aria-expanded")).toBe("false");

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(xhrOpen).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    expect(document.cookie).toBe(cookieBefore);
    vi.unstubAllGlobals();
  });

  it("le lien WhatsApp ne transmet rien du compte (aucun paramètre)", () => {
    expect(new URL(CELLULE_ECOUTE.whatsappHref).search).toBe("");
  });
});

describe("espaces des bénéficiaires", () => {
  it("bouton présent chez les bénéficiaires, absent des espaces internes et des agents KYU", () => {
    for (const prefix of BENEFICIARY_SPACE_PREFIXES) {
      expect(isBeneficiarySpace(prefix)).toBe(true);
      expect(isBeneficiarySpace(`${prefix}/sous-page`)).toBe(true);
    }
    for (const path of ["/admin", "/espace-ecoute", "/kyu-revue", "/coordination", "/suivi-memoire", "/jury", "/entreprise", "/foi-et-prosperite/gcl", "/foi-et-prosperite/communaute", "/registre"]) {
      expect(isBeneficiarySpace(path)).toBe(false);
    }
  });
});
