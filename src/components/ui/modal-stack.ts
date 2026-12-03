/**
 * Logique commune aux modales (`Modal`, `MultiStepModal`), hors rendu :
 * pile des modales ouvertes, piège de focus, confirmation avant fermeture et touche Entrée.
 */

/** Attribut posé sur un bandeau qui doit rester utilisable à côté d'une modale (bandeau des cookies). */
export const MODAL_COMPANION_SELECTOR = "[data-modal-companion]";

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export const FIELDS = 'input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled])';

export interface ModalEntry {
  panel: HTMLElement;
  /** Élément à qui rendre le focus à la fermeture. */
  trigger: HTMLElement | null;
  onEscape: () => void;
}

// Pile d'ouverture : la dernière entrée est la modale visible au-dessus des autres.
const stack: ModalEntry[] = [];
let previousOverflow = "";

export function topModal(): ModalEntry | undefined {
  return stack[stack.length - 1];
}

/** Rend le focus à la modale du dessus, s'il y en a une. */
export function focusTopModal(): boolean {
  const top = topModal();
  top?.panel.focus();
  return Boolean(top);
}

function focusables(root: Element | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.closest("[hidden]") && el.offsetParent !== null,
  );
}

/**
 * Élément à focaliser sur Tab / Maj+Tab, ou `null` pour laisser le navigateur avancer. Le cycle parcourt la modale
 * puis, s'il est affiché, le bandeau qui l'accompagne.
 */
export function trapTarget(
  panel: HTMLElement,
  inside: HTMLElement[],
  beside: HTMLElement[],
  active: Element | null,
  backwards: boolean,
): HTMLElement | null {
  const all = [...inside, ...beside];
  if (all.length === 0) return panel;
  const insideStart = inside[0] ?? beside[0]!;
  const overallEnd = all[all.length - 1]!;
  // Focus sur la boîte elle-même ou échappé de la modale (clic sur le fond) : on le ramène.
  if (active === panel) return backwards ? overallEnd : null;
  const index = all.indexOf(active as HTMLElement);
  if (index === -1) {
    if (active && panel.contains(active)) return null;
    return backwards ? overallEnd : insideStart;
  }
  // La modale et le bandeau ne se suivent pas dans le document : on gère leurs deux jonctions.
  const junction = backwards ? index === 0 || index === inside.length : index === all.length - 1 || index === inside.length - 1;
  if (!junction) return null;
  return all[(index + (backwards ? -1 : 1) + all.length) % all.length]!;
}

function onKeyDown(event: KeyboardEvent) {
  const top = topModal();
  if (!top) return;
  if (event.key === "Escape") {
    // Seule la modale du dessus réagit, même verrouillée (Échap ne « traverse » pas).
    event.preventDefault();
    top.onEscape();
    return;
  }
  if (event.key !== "Tab") return;
  const target = trapTarget(
    top.panel,
    focusables(top.panel),
    focusables(document.querySelector(MODAL_COMPANION_SELECTOR)),
    document.activeElement,
    event.shiftKey,
  );
  if (target) {
    event.preventDefault();
    target.focus();
  }
}

/** Empile une modale ouverte ; la fonction retournée la retire et rend le focus. */
export function pushModal(entry: ModalEntry): () => void {
  if (stack.length === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
  }
  stack.push(entry);

  return () => {
    const index = stack.indexOf(entry);
    if (index === -1) return;
    const wasTop = index === stack.length - 1;
    stack.splice(index, 1);
    if (stack.length === 0) {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    }
    if (!wasTop) {
      // Une modale du dessous se ferme : celle du dessus hérite de son déclencheur si le sien disparaît avec elle.
      const above = stack[index];
      if (above && (!above.trigger || entry.panel.contains(above.trigger))) above.trigger = entry.trigger;
      return;
    }
    const below = topModal();
    const { trigger } = entry;
    if (trigger?.isConnected && trigger !== document.body && (!below || below.panel.contains(trigger))) trigger.focus();
    else below?.panel.focus();
  };
}

/**
 * Faut-il confirmer avant de fermer ? `unsavedChanges` (donné par l'appelant) l'emporte sur la détection de saisie
 * activée par `guardUnsaved`.
 */
export function shouldConfirmClose({
  unsavedChanges,
  guardUnsaved,
  typed,
}: {
  unsavedChanges?: boolean;
  guardUnsaved: boolean;
  typed: boolean;
}): boolean {
  return unsavedChanges ?? (guardUnsaved && typed);
}

const NO_ENTER_TYPES = new Set(["button", "submit", "reset", "image", "file", "checkbox", "radio", "range", "color", "hidden"]);

/**
 * La touche Entrée sur cet élément doit-elle déclencher « Suivant » / « Envoyer » ? Oui pour un champ d'une ligne ;
 * non pour une zone de texte, une liste, un bouton, un champ à suggestions ou un champ d'un `<form>` (envoi natif).
 */
export function isEnterSubmitTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLInputElement)) return false;
  if (NO_ENTER_TYPES.has(target.type) || target.form) return false;
  return target.getAttribute("role") !== "combobox" && !target.hasAttribute("list");
}
