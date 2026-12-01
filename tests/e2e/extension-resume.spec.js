import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

// Runs the real extension scripts (generated picker + content.js) on a fake
// application page with a stubbed chrome API — no browser extension install needed.
const b64 = (s) => Buffer.from(s).toString("base64");
const RESUMES = [
  { id: 1, name: "Full Stack Resume", target_role: null, content: "React TypeScript Next.js Tailwind CSS HTML Node.js Express PostgreSQL",
    file: { name: "fullstack.pdf", mime: "application/pdf", data: b64("%PDF-fullstack") } },
  { id: 2, name: "Backend Resume", target_role: null, content: "Java Spring Boot microservices Kafka PostgreSQL Redis Docker Kubernetes AWS distributed systems",
    file: { name: "backend.pdf", mime: "application/pdf", data: b64("%PDF-backend") } },
];

async function loadExtension(page, html, resumes) {
  await page.setContent(html);
  await page.evaluate((rs) => {
    window.chrome = { runtime: { id: "test", onMessage: { addListener() {} },
      sendMessage: async (m) => (m.type === "getResumes" ? { ok: true, data: rs } : { ok: true, data: {} }) } };
  }, resumes);
  await page.addScriptTag({ content: readFileSync("extension/resumePicker.js", "utf8") });
  await page.addScriptTag({ content: readFileSync("extension/content.js", "utf8") });
}

const FORM = (title, description) => `<h1>${title}</h1><div class="job-description">${description}</div>
  <label for="cl">Cover Letter</label><input type="file" id="cl" name="cover_letter">
  <label for="rs">Resume/CV</label><input type="file" id="rs" name="resume">`;

test("extension attaches the best-fitting résumé file, not into the cover letter field", async ({ page }) => {
  await loadExtension(page, FORM("Software Engineer Intern",
    "Build Java microservices with Spring Boot, Kafka, PostgreSQL and Redis on AWS and Kubernetes."), RESUMES);
  const r = await page.evaluate(async () => {
    const res = await attachResume();
    const f = document.getElementById("rs").files[0];
    return { res, name: f?.name, text: f ? await f.text() : null, cover: document.getElementById("cl").files.length };
  });
  expect(r.res.status).toBe("attached");
  expect(r.name).toBe("backend.pdf");
  expect(r.text).toBe("%PDF-backend");
  expect(r.cover).toBe(0);
  expect((await page.evaluate(() => attachResume())).status).toBe("already");
});

test("extension picks the full-stack résumé for a full-stack role", async ({ page }) => {
  await loadExtension(page, FORM("Full Stack Engineer Intern", "React and Node.js"), RESUMES);
  expect(await page.evaluate(async () => (await attachResume()).fileName)).toBe("fullstack.pdf");
});

test("extension explains when no résumé has a file", async ({ page }) => {
  await loadExtension(page, FORM("Software Engineer Intern", "Java"), RESUMES.map((r) => ({ ...r, file: null })));
  const line = await page.evaluate(async () => resumeLine(await attachResume()));
  expect(line).toMatch(/attach one in InternPilot/);
});
