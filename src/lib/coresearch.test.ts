import { describe, expect, it } from "vitest";
import { capitalErrors } from "./coresearch";

const base = { candidateShare: "40", localCoowner: "INCUBATOR", localCoownerShare: "11", foreignShare: "49" };

describe("capital : règle des 51 / 49", () => {
  it("accepte la limite exacte, virgule décimale comprise", () => {
    expect(capitalErrors(base)).toEqual([]);
    expect(capitalErrors({ ...base, candidateShare: "25,5", localCoownerShare: "25,5" })).toEqual([]);
    expect(capitalErrors({ candidateShare: "51", localCoowner: "NONE", localCoownerShare: "", foreignShare: "49" })).toEqual([]);
  });

  it("demande les trois parts", () => {
    expect(capitalErrors({ ...base, foreignShare: " " })).toHaveLength(1);
    expect(capitalErrors({ ...base, candidateShare: "abc" })).toHaveLength(1);
    expect(capitalErrors({ ...base, localCoownerShare: "" })).toHaveLength(1);
  });

  it("refuse moins de 51 % congolais et plus de 49 % étranger", () => {
    const errors = capitalErrors({ candidateShare: "50", localCoowner: "NONE", localCoownerShare: "", foreignShare: "50" });
    expect(errors).toHaveLength(2);
  });

  it("refuse un total différent de 100 et une part de copropriétaire incohérente", () => {
    expect(capitalErrors({ ...base, foreignShare: "48" }).join(" ")).toContain("100 %");
    expect(capitalErrors({ candidateShare: "51", localCoowner: "NONE", localCoownerShare: "9", foreignShare: "40" })).toHaveLength(1);
    expect(capitalErrors({ candidateShare: "60", localCoowner: "INCUBATOR", localCoownerShare: "0", foreignShare: "40" })).toHaveLength(1);
  });

  it("un apport en industrie suppose une part étrangère", () => {
    const local = { candidateShare: "100", localCoowner: "NONE", localCoownerShare: "", foreignShare: "0" };
    expect(capitalErrors(local)).toEqual([]);
    expect(capitalErrors({ ...local, contributionType: "INDUSTRY_CONTRIBUTION" })).toHaveLength(1);
  });
});
