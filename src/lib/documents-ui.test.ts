import { describe, expect, it } from "vitest";
import {
  apiPathFromHref,
  describeDownloadFailure,
  fileNameFromDisposition,
  formatVerificationCode,
  scanNotice,
  verificationUrl,
} from "@/lib/documents-ui";

describe("apiPathFromHref", () => {
  it("retire le préfixe /api/v1", () => {
    expect(apiPathFromHref("/api/v1/documents-officiels/3/pdf")).toBe("/documents-officiels/3/pdf");
  });
  it("refuse les liens externes ou traversants", () => {
    expect(apiPathFromHref("https://exemple.org/x.pdf")).toBeNull();
    expect(apiPathFromHref("/files/x.pdf")).toBeNull();
    expect(apiPathFromHref("/api/v1/../admin")).toBeNull();
  });
});

describe("describeDownloadFailure", () => {
  it("propose de redemander le lien quand il a expiré", () => {
    const p = describeDownloadFailure(410);
    expect(p.kind).toBe("expired");
    expect(p.canRetry).toBe(true);
    expect(describeDownloadFailure(403, "LINK_EXPIRED").kind).toBe("expired");
  });
  it("distingue refus, absence et réseau", () => {
    expect(describeDownloadFailure(403)).toMatchObject({ kind: "forbidden", canRetry: false });
    expect(describeDownloadFailure(404)).toMatchObject({ kind: "not-found", canRetry: false });
    expect(describeDownloadFailure(null)).toMatchObject({ kind: "network", canRetry: true });
    expect(describeDownloadFailure(500).kind).toBe("other");
  });
});

describe("fileNameFromDisposition", () => {
  it("lit filename et filename*", () => {
    expect(fileNameFromDisposition('attachment; filename="a.pdf"', "x")).toBe("a.pdf");
    expect(fileNameFromDisposition("attachment; filename*=UTF-8''rapport%20%C3%A9t%C3%A9.pdf", "x")).toBe("rapport été.pdf");
  });
  it("replie sur le nom par défaut", () => {
    expect(fileNameFromDisposition(null, "defaut.pdf")).toBe("defaut.pdf");
    expect(fileNameFromDisposition("attachment", "defaut.pdf")).toBe("defaut.pdf");
  });
});

describe("scanNotice", () => {
  it("n'affirme jamais qu'un fichier est sain", () => {
    for (const s of ["CLEAN", "PENDING", "", null, undefined]) expect(scanNotice(s).label).toBe("Non analysé");
  });
  it("relaie un signalement explicite", () => {
    expect(scanNotice("INFECTED").tone).toBe("danger");
  });
});

describe("vérification", () => {
  it("groupe le code par quatre", () => {
    expect(formatVerificationCode("abcd1234efgh")).toBe("ABCD-1234-EFGH");
    expect(formatVerificationCode("court")).toBe("court");
  });
  it("construit l'adresse de vérification", () => {
    expect(verificationUrl("ABCD-1234-EFGH", "https://gcl.cd")).toBe("https://gcl.cd/verifier/ABCD-1234-EFGH");
    expect(verificationUrl("ABCD-1234-EFGH")).toBe("/verifier/ABCD-1234-EFGH");
  });
});
