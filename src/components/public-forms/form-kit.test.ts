// @vitest-environment jsdom
import { createElement as h } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ErrorSummary, focusFirstError, TextField } from "./form-kit";

afterEach(cleanup);

const REQUIRED = "Ce champ est obligatoire.";
const field = (id: string, label: string) => h(TextField, { id, label, value: "", onChange: () => {} });

describe("ErrorSummary", () => {
  it("nomme chaque champ et y place le focus", () => {
    render(
      h(
        "form",
        null,
        h(ErrorSummary, { errors: { nom: REQUIRED, courriel: REQUIRED }, message: null }),
        field("nom", "Nom et prénom"),
        field("courriel", "Courriel"),
      ),
    );
    expect(screen.getByRole("link", { name: `Nom et prénom : ${REQUIRED}` })).toBeDefined();
    fireEvent.click(screen.getByRole("link", { name: `Courriel : ${REQUIRED}` }));
    expect(document.activeElement?.id).toBe("courriel");
  });

  it("nomme un groupe de choix par sa légende et évite un choix désactivé", () => {
    render(
      h(
        "form",
        null,
        h(ErrorSummary, { errors: { "voie-a": "Choisissez votre voie." }, message: null }),
        h(
          "fieldset",
          null,
          h("legend", null, "Votre voie"),
          h("label", null, h("input", { id: "voie-a", type: "radio", disabled: true }), "A"),
          h("label", null, h("input", { id: "voie-b", type: "radio" }), "B"),
        ),
      ),
    );
    expect(screen.getByRole("link", { name: "Votre voie : Choisissez votre voie." })).toBeDefined();
    focusFirstError({ "voie-a": "x" });
    expect(document.activeElement?.id).toBe("voie-b");
  });

  it("garde le message seul si le champ nomme déjà l'erreur ou n'a pas de libellé", () => {
    render(
      h(
        "form",
        null,
        h(ErrorSummary, { errors: { cv: "CV : pièce obligatoire.", inconnu: REQUIRED }, message: null }),
        field("cv", "CV"),
      ),
    );
    expect(screen.getByRole("link", { name: "CV : pièce obligatoire." })).toBeDefined();
    expect(screen.getByRole("link", { name: REQUIRED })).toBeDefined();
  });
});
