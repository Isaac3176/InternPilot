import { describe, it, expect } from "vitest";
import { classifyJob, classifyResume, focusFit, pickResume } from "./resumePicker";
import type { ResumeVersion } from "../db/types";

const mkResume = (id: number, name: string, content: string, target_role: string | null = null): ResumeVersion =>
  ({ id, name, content, target_role, file_path: null, created_at: "2026-09-01" });

const FULLSTACK = mkResume(1, "Full Stack Resume",
  "Built a React + TypeScript dashboard with Tailwind and Next.js. Node.js and Express REST APIs on PostgreSQL. HTML, CSS, Git, Docker.");
const BACKEND = mkResume(2, "Backend Resume",
  "Java and Spring Boot microservices. Go services with gRPC and Kafka. PostgreSQL, Redis, Docker, Kubernetes on AWS. Distributed systems, SQL, Linux.");

describe("classifyJob", () => {
  it("trusts an explicit title first", () => {
    expect(classifyJob({ title: "Full Stack Software Engineer Intern" }).family).toBe("fullstack");
    expect(classifyJob({ title: "Software Engineer Intern - Backend" }).family).toBe("backend");
    expect(classifyJob({ title: "Platform Engineering Intern" }).family).toBe("backend");
    expect(classifyJob({ title: "Machine Learning Engineer Intern" }).family).toBe("ml");
  });

  it("reads the skill mix when the title is generic", () => {
    const fe = "React, TypeScript, CSS and HTML; build UI with Next.js";
    const be = "Java, Spring, SQL, Kafka, microservices";
    expect(classifyJob({ title: "Software Engineer Intern", description: `${fe}. ${be}` }).family).toBe("fullstack");
    expect(classifyJob({ title: "Software Engineer Intern", description: be }).family).toBe("backend");
    expect(classifyJob({ title: "Software Engineer Intern", description: "Great culture, free snacks" }).family).toBe("general");
  });
});

describe("classifyResume", () => {
  it("uses the name, then the content", () => {
    expect(classifyResume(FULLSTACK)).toBe("fullstack");
    expect(classifyResume(BACKEND)).toBe("backend");
    expect(classifyResume(mkResume(3, "Resume v2", BACKEND.content!))).toBe("backend");
  });
});

describe("focusFit", () => {
  it("prefers an exact focus, then a near one", () => {
    expect(focusFit("backend", "backend")).toBe(100);
    expect(focusFit("fullstack", "backend")).toBeGreaterThan(focusFit("frontend", "backend"));
  });
});

describe("pickResume", () => {
  it("picks the backend résumé for a backend posting, with reasons", () => {
    const p = pickResume({
      title: "Software Engineer Intern",
      description: "Design Java microservices with Spring Boot, Kafka and PostgreSQL on AWS. Experience with distributed systems.",
    }, [FULLSTACK, BACKEND]);
    expect(p.best!.resume.id).toBe(2);
    expect(p.job.family).toBe("backend");
    expect(p.confidence).toBe("clear");
    expect(p.best!.matched).toContain("Kafka");
    expect(p.best!.reasons[0]).toMatch(/same focus/);
  });

  it("picks the full-stack résumé for a full-stack title", () => {
    const p = pickResume({ title: "Full Stack Engineer Intern", description: "React, Node.js, PostgreSQL" }, [BACKEND, FULLSTACK]);
    expect(p.best!.resume.id).toBe(1);
  });

  it("says it's a guess when there's nothing to go on", () => {
    const p = pickResume({ title: "Intern" }, [mkResume(1, "Resume A", ""), mkResume(2, "Resume B", "")]);
    expect(p.confidence).toBe("guess");
    expect(p.best!.reasons.join(" ")).toMatch(/No résumé text/);
  });

  it("handles no résumés", () => {
    expect(pickResume({ title: "SWE Intern" }, []).best).toBeNull();
  });
});

describe("skill symbols", () => {
  it("matches skills that start or end with a symbol", () => {
    const job = classifyJob({ title: "Software Engineer Intern", description: "Build C# and .NET services" });
    expect(job.family).toBe("backend");
    expect(job.reason).toMatch(/c#, \.net/);
    // "go" as an ordinary word isn't a skill.
    expect(classifyJob({ title: "Software Engineer Intern", description: "We go to great lengths" }).family).toBe("general");
  });
});
