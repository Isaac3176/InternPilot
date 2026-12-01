/**
 * Résumé picker — which of your résumé versions fits a job best, and why.
 *
 * Two signals, both offline and explainable:
 *  1. Role focus. The job is classified (full stack, backend, frontend, …) from
 *     its title first, then from the mix of frontend vs backend skills in the
 *     description. Each résumé is classified from its name / target role, else
 *     from its content. Same focus scores highest; near focuses (a full-stack
 *     résumé for a backend role) score partially.
 *  2. Skill coverage. How many of the skills the posting names appear on the
 *     résumé (curated vocabulary from listings/match).
 *
 * Every result carries plain-language reasons and a confidence, so a close call
 * is shown as a close call instead of a confident guess.
 */
import type { ResumeVersion } from "../db/types";
import { jdSkillMatch } from "../listings/match";

export type RoleFamily = "fullstack" | "backend" | "frontend" | "ml" | "data" | "mobile" | "security" | "embedded" | "general";

export const FAMILY_LABEL: Record<RoleFamily, string> = {
  fullstack: "Full stack", backend: "Backend", frontend: "Frontend", ml: "Machine learning", data: "Data",
  mobile: "Mobile", security: "Security", embedded: "Embedded", general: "General software",
};

export interface JobForMatch { title: string; description?: string | null; skills?: string[] }

export interface ResumeFit {
  resume: ResumeVersion;
  family: RoleFamily;
  score: number; // 0-100 overall
  focusScore: number; // 0-100
  skillScore: number | null; // null when the posting names no known skills or the résumé has no text
  matched: string[];
  missing: string[];
  reasons: string[];
}

export interface ResumePick {
  best: ResumeFit | null;
  ranked: ResumeFit[];
  job: { family: RoleFamily; reason: string; fromTitle: boolean };
  confidence: "clear" | "close" | "guess";
}

// Title patterns, most specific first — "Full Stack" must win before "backend"/"frontend".
const TITLE_RULES: [RoleFamily, RegExp][] = [
  ["fullstack", /full[\s-]?stack/i],
  ["ml", /machine learning|\bml\b|\bai\b|artificial intelligence|deep learning|computer vision|\bnlp\b|data scien/i],
  ["data", /data engineer|analytics engineer|data platform|\betl\b/i],
  ["mobile", /\bios\b|android|mobile|react native|swift/i],
  ["security", /security|infosec|appsec|cyber/i],
  ["embedded", /embedded|firmware|hardware|robotics|fpga/i],
  ["frontend", /front[\s-]?end|\bui\b|ux engineer|web developer/i],
  ["backend", /back[\s-]?end|server[\s-]?side|platform|infrastructure|distributed|\bapi\b|cloud|devops|\bsre\b|reliability/i],
];

// Lookarounds rather than \b so skills that start or end with a symbol (C#, .NET) still
// match. Bare "go" is left out — it's an everyday word; "golang" is the reliable signal.
const FRONTEND_SKILLS = /(?<![a-z0-9])(react|vue|angular|svelte|next\.js|redux|html|css|tailwind|sass|webpack|front[\s-]?end|user interface|ui|figma|javascript|typescript)(?![a-z0-9])/gi;
const BACKEND_SKILLS = /(?<![a-z0-9])(java|golang|c#|\.net|spring|django|flask|fastapi|express|node\.js|sql|postgres(?:ql)?|mysql|mongodb|redis|kafka|rabbitmq|grpc|rest(?:ful)? apis?|microservices|distributed systems|back[\s-]?end|server[\s-]?side|docker|kubernetes|aws|gcp|azure|databases?|scalab[a-z]+)(?![a-z0-9])/gi;

const uniqHits = (text: string, re: RegExp) => [...new Set((text.match(re) ?? []).map((m) => m.toLowerCase()))];

function familyFromTitle(text: string): RoleFamily | null {
  for (const [family, re] of TITLE_RULES) if (re.test(text)) return family;
  return null;
}

/** Classify from free text by the frontend/backend skill mix. */
function familyFromSkills(text: string): { family: RoleFamily; fe: string[]; be: string[] } {
  if (/full[\s-]?stack/i.test(text)) return { family: "fullstack", fe: uniqHits(text, FRONTEND_SKILLS), be: uniqHits(text, BACKEND_SKILLS) };
  const fe = uniqHits(text, FRONTEND_SKILLS);
  const be = uniqHits(text, BACKEND_SKILLS);
  const hi = Math.max(fe.length, be.length), lo = Math.min(fe.length, be.length);
  if (hi === 0) return { family: "general", fe, be };
  if (lo >= 2 && lo / hi >= 0.4) return { family: "fullstack", fe, be };
  return { family: fe.length > be.length ? "frontend" : "backend", fe, be };
}

export function classifyJob(job: JobForMatch): ResumePick["job"] {
  const fromTitle = familyFromTitle(job.title);
  if (fromTitle) return { family: fromTitle, reason: `Job title says "${FAMILY_LABEL[fromTitle]}"`, fromTitle: true };
  const text = `${job.description ?? ""} ${(job.skills ?? []).join(" ")}`;
  const { family, fe, be } = familyFromSkills(text);
  const show = (xs: string[]) => xs.slice(0, 3).join(", ");
  const reason = family === "fullstack"
    ? `Posting mixes frontend (${show(fe)}) and backend (${show(be)}) skills`
    : family === "backend" ? `Posting is mostly backend skills (${show(be)})`
    : family === "frontend" ? `Posting is mostly frontend skills (${show(fe)})`
    : "Not enough detail to tell the role's focus — add the job description for a better match";
  return { family, reason, fromTitle: false };
}

/** A résumé's focus: its name/target role says it best; otherwise read its content. */
export function classifyResume(r: ResumeVersion): RoleFamily {
  return familyFromTitle(`${r.name} ${r.target_role ?? ""}`) ?? familyFromSkills(r.content ?? "").family;
}

/** How well a résumé focus suits a job focus, 0-100. */
export function focusFit(resume: RoleFamily, job: RoleFamily): number {
  if (resume === job) return 100;
  if (job === "general" || resume === "general") return 55;
  const near: Record<string, number> = {
    "fullstack>backend": 65, "fullstack>frontend": 70, "backend>fullstack": 60, "frontend>fullstack": 55,
    "backend>data": 65, "data>backend": 60, "ml>data": 70, "data>ml": 65, "backend>ml": 45,
    "fullstack>mobile": 45, "frontend>mobile": 50, "backend>security": 50, "backend>embedded": 40,
  };
  return near[`${resume}>${job}`] ?? 30;
}

export function pickResume(job: JobForMatch, resumes: ResumeVersion[]): ResumePick {
  const jobInfo = classifyJob(job);
  const jdText = `${job.title} ${job.description ?? ""} ${(job.skills ?? []).join(", ")}`;
  // An explicit title is strong evidence, so focus weighs more; otherwise lean on skills.
  const focusWeight = jobInfo.fromTitle ? 0.6 : 0.45;

  const ranked: ResumeFit[] = resumes.map((resume) => {
    const family = classifyResume(resume);
    const focusScore = focusFit(family, jobInfo.family);
    const content = resume.content?.trim() ?? "";
    const m = content ? jdSkillMatch(jdText, content) : null;
    const skillScore = m && m.matched.length + m.missing.length > 0 ? m.score : null;
    const score = Math.round(skillScore == null ? focusScore : focusWeight * focusScore + (1 - focusWeight) * skillScore);

    const reasons = [
      family === jobInfo.family
        ? `${FAMILY_LABEL[family]} résumé — same focus as the role`
        : `${FAMILY_LABEL[family]} résumé for a ${FAMILY_LABEL[jobInfo.family].toLowerCase()} role`,
    ];
    if (skillScore != null) reasons.push(`Covers ${m!.matched.length} of ${m!.matched.length + m!.missing.length} skills the posting names`);
    else if (!content) reasons.push("No résumé text saved — add it in Resume Center to compare skills");
    return { resume, family, score, focusScore, skillScore, matched: m?.matched ?? [], missing: m?.missing ?? [], reasons };
  }).sort((a, b) => b.score - a.score || (b.skillScore ?? -1) - (a.skillScore ?? -1));

  const gap = ranked.length > 1 ? ranked[0].score - ranked[1].score : 100;
  const confidence: ResumePick["confidence"] =
    jobInfo.family === "general" && ranked.every((r) => r.skillScore == null) ? "guess"
    : gap < 8 ? "close"
    : "clear";

  return { best: ranked[0] ?? null, ranked, job: jobInfo, confidence };
}
