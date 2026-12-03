import { describe, expect, it } from "vitest";
import { fileTypeLabel, formatFileSize } from "./file-format";
import { slugify } from "./slugify";

describe("fichiers et adresses", () => {
  it("nomme les types en mots simples", () => {
    expect(fileTypeLabel("application/pdf")).toBe("PDF");
    expect(fileTypeLabel("image/gif")).toBe("Image");
    expect(fileTypeLabel("application/x-inconnu")).toBe("Fichier");
    expect(fileTypeLabel(null)).toBe("Fichier");
  });

  it("donne une taille lisible en français", () => {
    expect(formatFileSize(500)).toBe("500 octets");
    expect(formatFileSize(2048)).toBe("2 Ko");
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe("1,5 Mo");
    expect(formatFileSize(null)).toBe("");
  });

  it("fabrique un slug sans accents ni séparateurs en bord", () => {
    expect(slugify("  Éducation & Santé : été ! ")).toBe("education-sante-ete");
  });
});
