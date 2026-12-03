import { describe, expect, it } from "vitest";
import { AUDIENCES, CONTACT_SLUGS, SUBJECTS } from "./public-forms";
import { contactHref, demandeInvitationHref } from "./public-links";

const subjects: string[] = SUBJECTS.map((s) => s.value);
const audiences: string[] = AUDIENCES.map((a) => a.value);

describe("formulaire de contact : pré-sélection", () => {
  it("chaque raccourci vise un public et un objet existants", () => {
    for (const [slug, preset] of Object.entries(CONTACT_SLUGS)) {
      expect(subjects, slug).toContain(preset.subject);
      if (preset.audience) expect(audiences, slug).toContain(preset.audience);
    }
    for (const audience of AUDIENCES) expect(subjects).toContain(audience.subject);
  });

  it("les liens publics vers le contact sont tous reconnus", () => {
    for (const objet of [
      "etudiant",
      "pme",
      "donneur-ordre",
      "detenteur",
      "universite",
      "investisseur",
      "contribution",
      "sponsoring",
      "convention-cash-flow-direct",
      "presse",
      "technique",
      "abus",
      "manquement",
      "autre",
    ] as const) {
      expect(contactHref(objet)).toBe(`/contact?objet=${objet}`);
      expect(CONTACT_SLUGS[objet], objet).toBeDefined();
    }
    expect(contactHref()).toBe("/contact");
  });

  it("encode l'événement d'une demande d'invitation", () => {
    expect(demandeInvitationHref("a&b c")).toBe("/formulaires/demande-invitation?evenement=a%26b%20c");
    expect(demandeInvitationHref()).toBe("/formulaires/demande-invitation");
  });
});
