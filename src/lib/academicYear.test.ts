import { describe, expect, it } from "vitest";
import { graduationYearFor } from "./academicYear";

const oct2026 = new Date(2026, 9, 15);
const jan2027 = new Date(2027, 0, 2);
const jul2027 = new Date(2027, 6, 31);
const aug2027 = new Date(2027, 7, 1);

describe("graduationYearFor", () => {
  it("counts from the school year in the fall", () => {
    expect(graduationYearFor("senior", oct2026)).toBe("2027");
    expect(graduationYearFor("junior", oct2026)).toBe("2028");
    expect(graduationYearFor("sophomore", oct2026)).toBe("2029");
    expect(graduationYearFor("first_year", oct2026)).toBe("2030");
  });

  it("gives the same class the same year after New Year", () => {
    for (const year of ["first_year", "sophomore", "junior", "senior", "masters"]) {
      expect(graduationYearFor(year, jan2027)).toBe(graduationYearFor(year, oct2026));
      expect(graduationYearFor(year, jul2027)).toBe(graduationYearFor(year, oct2026));
    }
  });

  it("moves to the next class when a new school year starts in August", () => {
    expect(graduationYearFor("junior", aug2027)).toBe("2029");
    expect(graduationYearFor("senior", aug2027)).toBe("2028");
  });

  it("uses the calendar year for new grads and blanks unknown values", () => {
    expect(graduationYearFor("new_grad", jan2027)).toBe("2027");
    expect(graduationYearFor("", jan2027)).toBe("");
  });
});
