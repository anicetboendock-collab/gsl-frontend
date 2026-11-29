import { describe, expect, it } from "vitest";
import { equipeRuns, type EquipeGroupe } from "@/lib/equipe";

const personne = (nom: string) => ({ nom, presentation: "", photoUrl: null });

describe("equipeRuns", () => {
  it("intitulés seuls sans doublon tant qu'aucun nom n'est publiable", () => {
    const groupe: EquipeGroupe = {
      titre: "",
      fiches: [
        { id: "1", fonction: "Président du Conseil d'Administration", personne: null },
        { id: "2", fonction: "Membre du Conseil d'Administration", personne: null },
        { id: "3", fonction: "Membre du Conseil d'Administration", personne: null },
      ],
    };
    expect(equipeRuns(groupe)).toEqual([
      { kind: "intitules", fonctions: ["Président du Conseil d'Administration", "Membre du Conseil d'Administration"] },
    ]);
  });

  it("garde l'ordre de l'administration entre cartes et intitulés", () => {
    const groupe: EquipeGroupe = {
      titre: "Les pôles",
      fiches: [
        { id: "1", fonction: "A", personne: personne("Nom A") },
        { id: "2", fonction: "B", personne: null },
        { id: "3", fonction: "C", personne: personne("Nom C") },
      ],
    };
    expect(equipeRuns(groupe).map((r) => r.kind)).toEqual(["cartes", "intitules", "cartes"]);
  });
});
