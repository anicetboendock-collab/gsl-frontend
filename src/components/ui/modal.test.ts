// @vitest-environment jsdom
import { createElement as h, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FieldError } from "./form-fields";
import { Modal, type ModalProps } from "./modal";
import { isEnterSubmitTarget, shouldConfirmClose, trapTarget } from "./modal-stack";
import { MultiStepModal, type MultiStepModalProps } from "./multi-step-modal";
import { CookieBanner } from "@/components/cookies/cookie-banner";

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  document.body.style.overflow = "";
});

const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
const enter = (element: Element, init: object = {}) => fireEvent.keyDown(element, { key: "Enter", ...init });
const dialog = (name: string) => screen.queryByRole("dialog", { name });
const CONFIRM = "Fermer sans enregistrer ?";

function Stacked({ innerLocked = false }: { innerLocked?: boolean }) {
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  return h(
    "div",
    null,
    h("button", { onClick: () => setOuter(true) }, "Ouvrir"),
    h(Modal, {
      open: outer,
      onClose: () => setOuter(false),
      title: "Dessous",
      children: [
        h("button", { key: "b", onClick: () => setInner(true) }, "Empiler"),
        h(Modal, { key: "m", open: inner, onClose: () => setInner(false), title: "Dessus", locked: innerLocked, children: "Contenu" }),
      ],
    }),
  );
}

function click(name: string) {
  const button = screen.getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
}

describe("Modales empilées", () => {
  it("Échap ferme seulement la dernière ouverte, rend le focus et débloque le défilement à la fin", async () => {
    render(h(Stacked));
    click("Ouvrir");
    click("Empiler");
    expect(dialog("Dessus")).not.toBeNull();

    escape();
    await waitFor(() => expect(dialog("Dessus")).toBeNull());
    expect(dialog("Dessous")).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Empiler" }));
    expect(document.body.style.overflow).toBe("hidden");

    escape();
    await waitFor(() => expect(dialog("Dessous")).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ouvrir" }));
    expect(document.body.style.overflow).toBe("");
  });

  it("Échap ne traverse pas une modale verrouillée", () => {
    render(h(Stacked, { innerLocked: true }));
    click("Ouvrir");
    click("Empiler");
    escape();
    expect(dialog("Dessus")).not.toBeNull();
    expect(dialog("Dessous")).not.toBeNull();
  });
});

describe("Piège de focus", () => {
  it("boucle sur la modale puis le bandeau compagnon, et ramène un focus échappé", () => {
    const panel = document.createElement("div");
    const [a, b, c, d, outside] = Array.from({ length: 5 }, () => document.createElement("button"));
    panel.append(a!, b!);
    const inside = [a!, b!];
    const beside = [c!, d!];
    expect(trapTarget(panel, inside, [], b!, false)).toBe(a);
    expect(trapTarget(panel, inside, [], a!, true)).toBe(b);
    expect(trapTarget(panel, inside, beside, b!, false)).toBe(c);
    expect(trapTarget(panel, inside, beside, c!, false)).toBeNull();
    expect(trapTarget(panel, inside, beside, d!, false)).toBe(a);
    expect(trapTarget(panel, inside, beside, c!, true)).toBe(b);
    expect(trapTarget(panel, inside, beside, a!, true)).toBe(d);
    expect(trapTarget(panel, inside, beside, outside!, false)).toBe(a);
    expect(trapTarget(panel, [], [], null, false)).toBe(panel);
  });

  it("le bandeau des cookies reste atteignable et le focus reste dans la modale après le choix", () => {
    render(
      h("div", null, h(CookieBanner, { initiallyOpen: true }), h(Modal, { open: true, onClose: () => {}, title: "Connexion", children: "x" })),
    );
    expect(document.documentElement.style.getPropertyValue("--cookie-banner-height")).toBe("0px");
    const accept = screen.getByRole("button", { name: "Accepter" });
    accept.focus();
    fireEvent.click(accept);
    expect(document.activeElement).toBe(dialog("Connexion"));
    expect(document.documentElement.style.getPropertyValue("--cookie-banner-height")).toBe("");
  });
});

function renderModal(props: Partial<ModalProps> = {}) {
  const onClose = vi.fn();
  render(h(Modal, { open: true, onClose, title: "Fiche", children: h("input", { "aria-label": "Nom" }), ...props }));
  return onClose;
}

describe("Modifications non enregistrées", () => {
  it("décide de la confirmation", () => {
    expect(shouldConfirmClose({ guardUnsaved: false, typed: true })).toBe(false);
    expect(shouldConfirmClose({ guardUnsaved: true, typed: false })).toBe(false);
    expect(shouldConfirmClose({ guardUnsaved: true, typed: true })).toBe(true);
    expect(shouldConfirmClose({ guardUnsaved: true, typed: true, unsavedChanges: false })).toBe(false);
    expect(shouldConfirmClose({ guardUnsaved: false, typed: false, unsavedChanges: true })).toBe(true);
  });

  it("ferme sans question une modale non modifiée", () => {
    const onClose = renderModal({ guardUnsaved: true });
    escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("demande confirmation après une saisie ; Échap sur la question revient au formulaire", async () => {
    const onClose = renderModal({ guardUnsaved: true });
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Ada" } });
    escape();
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog(CONFIRM)).not.toBeNull();
    escape();
    await waitFor(() => expect(dialog(CONFIRM)).toBeNull());
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText("Nom"));

    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    fireEvent.click(screen.getByRole("button", { name: "Fermer sans enregistrer" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("sans l'option, une saisie ne change rien", () => {
    const onClose = renderModal();
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Ada" } });
    escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

function renderSteps(props: Partial<MultiStepModalProps> = {}) {
  const onSubmit = vi.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
  const onClose = vi.fn();
  render(
    h(MultiStepModal, {
      open: true,
      onClose,
      onSubmit,
      title: "Dossier",
      steps: [
        { id: "a", label: "Un", content: h("div", null, h("input", { "aria-label": "Premier" }), h("textarea", { "aria-label": "Texte" })) },
        { id: "b", label: "Deux", content: h("input", { "aria-label": "Second" }) },
      ],
      ...props,
    }),
  );
  return { onSubmit, onClose };
}

const stepTitle = () => screen.getByText(/^Étape \d sur 2/).textContent;

describe("Touche Entrée dans MultiStepModal", () => {
  it("reconnaît les champs d'une ligne seulement", () => {
    const input = document.createElement("input");
    expect(isEnterSubmitTarget(input)).toBe(true);
    input.type = "checkbox";
    expect(isEnterSubmitTarget(input)).toBe(false);
    expect(isEnterSubmitTarget(document.createElement("textarea"))).toBe(false);
    expect(isEnterSubmitTarget(document.createElement("button"))).toBe(false);
    const inForm = document.createElement("input");
    document.createElement("form").append(inForm);
    expect(isEnterSubmitTarget(inForm)).toBe(false);
  });

  it("passe à l'étape suivante puis envoie une seule fois, sans toucher aux zones de texte", async () => {
    const { onSubmit } = renderSteps();
    enter(screen.getByLabelText("Texte"));
    enter(screen.getByLabelText("Premier"), { shiftKey: true });
    expect(stepTitle()).toContain("Étape 1");

    await act(async () => void enter(screen.getByLabelText("Premier")));
    expect(stepTitle()).toContain("Étape 2");
    const second = screen.getByLabelText("Second");
    expect(document.activeElement).toBe(second);
    expect(onSubmit).not.toHaveBeenCalled();

    await act(async () => {
      enter(second, { repeat: true });
      enter(second);
      enter(second);
      fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
      await new Promise((resolve) => setTimeout(resolve, 40));
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("respecte la validation de l'étape", async () => {
    const validate = vi.fn(() => false);
    const { onSubmit } = renderSteps({ steps: [{ id: "a", label: "Un", content: h("input", { "aria-label": "Seul" }), validate }] });
    await act(async () => void enter(screen.getByLabelText("Seul")));
    expect(validate).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("confirme « Annuler » après une saisie, sauf si l'appelant s'en passe", () => {
    const guarded = renderSteps();
    fireEvent.change(screen.getByLabelText("Premier"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(guarded.onClose).not.toHaveBeenCalled();
    expect(dialog(CONFIRM)).not.toBeNull();
    cleanup();

    const free = renderSteps({ guardUnsaved: false });
    fireEvent.change(screen.getByLabelText("Premier"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(free.onClose).toHaveBeenCalledTimes(1);
  });
});

describe("FieldError", () => {
  it("annonce l'erreur en français", () => {
    render(h(FieldError, { message: "Ce champ est obligatoire." }));
    expect(screen.getByRole("alert").textContent).toBe("Erreur : Ce champ est obligatoire.");
  });
});
