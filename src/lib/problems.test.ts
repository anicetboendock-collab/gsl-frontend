import { describe, expect, it } from "vitest";
import {
  confidentialityInfo,
  confidentialityLabel,
  countByStatus,
  decisionReason,
  filterByStatus,
  isListedPublicly,
  lifecycleSteps,
  statusExplanation,
} from "./problems";

describe("confidentialité", () => {
  it("décrit les trois niveaux", () => {
    expect(confidentialityInfo("PUBLIC")?.label).toBe("Publique");
    expect(confidentialityInfo("RESTRICTED")?.label).toBe("Restreinte");
    expect(confidentialityInfo("CONFIDENTIAL")?.label).toBe("Confidentielle");
    expect(confidentialityInfo("X")).toBeNull();
  });
  it("retombe sur la valeur brute ou « Non précisée »", () => {
    expect(confidentialityLabel("X")).toBe("X");
    expect(confidentialityLabel(null)).toBe("Non précisée");
  });
  it("n'expose au catalogue public que publiée + publique", () => {
    expect(isListedPublicly("PUBLISHED", "PUBLIC")).toBe(true);
    expect(isListedPublicly("PUBLISHED", "RESTRICTED")).toBe(false);
    expect(isListedPublicly("SUBMITTED", "PUBLIC")).toBe(false);
  });
});

describe("cycle de revue", () => {
  const states = (status: string) => lifecycleSteps(status).map((s) => `${s.key}:${s.state}`);
  it("soumise : étape courante, suite à venir", () => {
    expect(states("SUBMITTED")).toEqual(["SUBMITTED:current", "UNDER_REVIEW:todo", "PUBLISHED:todo"]);
  });
  it("en revue", () => {
    expect(states("UNDER_REVIEW")).toEqual(["SUBMITTED:done", "UNDER_REVIEW:current", "PUBLISHED:todo"]);
  });
  it("publiée", () => {
    expect(states("PUBLISHED")).toEqual(["SUBMITTED:done", "UNDER_REVIEW:done", "PUBLISHED:current"]);
  });
  it("brouillon affiche l'étape brouillon", () => {
    expect(states("DRAFT")[0]).toBe("DRAFT:current");
  });
  it("rejetée remplace « publiée »", () => {
    expect(states("REJECTED")).toEqual(["SUBMITTED:done", "UNDER_REVIEW:done", "REJECTED:failed"]);
  });
  it("clôturée suit « publiée »", () => {
    expect(states("CLOSED")).toEqual(["SUBMITTED:done", "UNDER_REVIEW:done", "PUBLISHED:done", "CLOSED:current"]);
  });
});

describe("explication du statut", () => {
  it("signale une publication hors catalogue public", () => {
    expect(statusExplanation("PUBLISHED", "PUBLIC")).toContain("catalogue");
    expect(statusExplanation("PUBLISHED", "CONFIDENTIAL")).toContain("n'apparaît pas");
  });
  it("mentionne l'anonymat", () => {
    expect(statusExplanation("PUBLISHED", "PUBLIC", true)).toContain("pas affiché");
  });
  it("statut inconnu : chaîne vide", () => {
    expect(statusExplanation("???", "PUBLIC")).toBe("");
  });
});

describe("listes", () => {
  const items = [{ status: "PUBLISHED" }, { status: "REJECTED" }, { status: "PUBLISHED" }];
  it("filtre et compte par statut", () => {
    expect(filterByStatus(items, "PUBLISHED")).toHaveLength(2);
    expect(filterByStatus(items, "")).toHaveLength(3);
    expect(countByStatus(items)).toEqual({ PUBLISHED: 2, REJECTED: 1 });
  });
  it("lit le motif de décision quel que soit le champ", () => {
    expect(decisionReason({ reviewComment: "  Trop vague " })).toBe("Trop vague");
    expect(decisionReason({ rejectionReason: "Hors périmètre" })).toBe("Hors périmètre");
    expect(decisionReason({ reviewComment: "  " })).toBeNull();
  });
});
