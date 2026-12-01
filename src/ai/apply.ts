import type { ResumeVersion } from "../db/types";
import { pickResume } from "../apply/resumePicker";
import { hasApiKey } from "./settings";
import { openaiChat, parseJsonObject } from "./openai";

export interface ResumeRecommendation {
  id: number;
  name: string;
  score: number; // 0-100 fit: role focus + skill coverage (apply/resumePicker)
  reasons: string[];
}

/** Rank résumé versions for a job, best first (local, no API). */
export function recommendResume(jobDescription: string, versions: ResumeVersion[], title = ""): ResumeRecommendation[] {
  return pickResume({ title, description: jobDescription }, versions).ranked
    .map((f) => ({ id: f.resume.id, name: f.resume.name, score: f.score, reasons: f.reasons }));
}

export interface ApplyAssist {
  shortAnswers: { question: string; answer: string }[];
  checklist: string[];
  source: "openai" | "stub";
}

export interface ApplyInput {
  company: string;
  role: string;
  jobDescription?: string | null;
  resumeText?: string | null;
  customQuestion?: string | null;
}

const DEFAULT_QUESTIONS = [
  "Why are you interested in this role and company?",
  "What relevant experience or projects make you a strong fit?",
  "Describe a technical challenge you solved.",
  "Why should we select you for this internship?",
];

function stubAssist(input: ApplyInput): ApplyAssist {
  const questions = [...DEFAULT_QUESTIONS];
  if (input.customQuestion?.trim()) questions.push(input.customQuestion.trim());
  return {
    shortAnswers: questions.map((q) => ({
      question: q,
      answer: `Draft offline. Add an OpenAI key in Settings to generate a tailored answer for "${q}" grounded in your resume and the ${input.role || "role"} at ${input.company || "the company"}.`,
    })),
    checklist: [
      "Pick the best-matching resume version (see recommendation).",
      "Tailor the resume bullets to the job description.",
      "Proofread for typos and consistent formatting.",
      "Prepare links: GitHub, portfolio, LinkedIn.",
      "Draft answers to the application's short-answer questions.",
      "Note the application deadline.",
      "Review everything, then submit on the company site.",
    ],
    source: "stub",
  };
}

const SYSTEM_PROMPT =
  "You help a software engineering internship applicant prepare an application. Draft concise, " +
  "honest short-answer responses grounded ONLY in the provided resume and job description — never " +
  "fabricate experience. Also produce a tailored preparation checklist. Respond ONLY with JSON.";

function buildPrompt(input: ApplyInput): string {
  const extra = input.customQuestion?.trim() ? `\nAlso answer this custom question: "${input.customQuestion.trim()}"` : "";
  return `COMPANY: ${input.company || "(unknown)"}
ROLE: ${input.role || "(unknown)"}

JOB DESCRIPTION:
${input.jobDescription || "(none provided)"}

RESUME:
${input.resumeText || "(none provided)"}

Draft answers to these questions: ${JSON.stringify(DEFAULT_QUESTIONS)}${extra}

Return JSON with this exact shape:
{
  "shortAnswers": [{ "question": string, "answer": string }],
  "checklist": string[]
}`;
}

async function openaiAssist(input: ApplyInput): Promise<ApplyAssist> {
  const content = await openaiChat([
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: buildPrompt(input) },
  ], { json: true });
  const parsed = parseJsonObject(content);
  return {
    shortAnswers: parsed.shortAnswers ?? [],
    checklist: parsed.checklist ?? [],
    source: "openai",
  };
}

export async function generateApplyAssist(input: ApplyInput): Promise<ApplyAssist> {
  if (!hasApiKey()) return stubAssist(input);
  return openaiAssist(input);
}
