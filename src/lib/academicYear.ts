/**
 * Graduation year from a class year ("Junior", "Senior", …).
 *
 * A school year runs August to July, so a junior in October 2026 and a junior
 * in March 2027 are the same class (graduating 2028). Counting from the
 * calendar year would push everyone signing up between January and July a
 * year too late.
 */
export function graduationYearFor(collegeYear: string, now: Date = new Date()): string {
  // The calendar year the current school year ends in (August starts a new one).
  const endYear = now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear();
  const map: Record<string, number> = {
    first_year: endYear + 3,
    sophomore: endYear + 2,
    junior: endYear + 1,
    senior: endYear,
    masters: endYear,
    new_grad: now.getFullYear(),
  };
  return map[collegeYear] ? String(map[collegeYear]) : "";
}
