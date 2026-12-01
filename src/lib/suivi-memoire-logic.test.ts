import { describe, expect, it } from "vitest";
import type { DirectoryEntry } from "@/lib/followup";
import { EMPTY_OFFICER_FILTER, activeOfficerFilters, filterDirectory, officerQuery } from "@/lib/suivi-memoire-logic";

const entry = (over: Partial<DirectoryEntry>): DirectoryEntry => ({
  kind: "ENTREPRISE",
  id: "1",
  name: "AgroCongo",
  contacts: [{ name: "Éloïse Kabila", role: "Tutrice", email: "eloise@agro.cd" }],
  projects: [{ id: "p1", title: "Micro-assurance", scholarName: "Jean Mbuyi", status: "EN_COURS", step: "CONVENTION", stepLabel: "Convention", promotion: null }],
  projectCount: 1,
  ...over,
} as DirectoryEntry);

describe("officerQuery", () => {
  it("n'envoie que les filtres renseignés", () => {
    expect(officerQuery(EMPTY_OFFICER_FILTER)).toBe("");
    expect(officerQuery({ ...EMPTY_OFFICER_FILTER, guichet: " g1 ", late: true, search: "  " })).toBe("guichet=g1&late=1");
  });
  it("compte les filtres actifs", () => {
    expect(activeOfficerFilters(EMPTY_OFFICER_FILTER)).toBe(0);
    expect(activeOfficerFilters({ ...EMPTY_OFFICER_FILTER, etape: "X", toValidate: true })).toBe(2);
  });
});

describe("filterDirectory", () => {
  const list = [entry({}), entry({ id: "2", name: "Université de Kinshasa", kind: "UNIVERSITE", contacts: [], projects: [] })];
  it("renvoie tout sans recherche", () => expect(filterDirectory(list, "  ")).toHaveLength(2));
  it("ignore accents et casse, cherche dans contacts et projets", () => {
    expect(filterDirectory(list, "ELOISE")).toHaveLength(1);
    expect(filterDirectory(list, "micro")).toHaveLength(1);
    expect(filterDirectory(list, "kinshasa")[0]?.id).toBe("2");
    expect(filterDirectory(list, "zzz")).toHaveLength(0);
  });
});
