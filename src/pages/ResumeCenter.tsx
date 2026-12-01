import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  createResumeVersion,
  deleteResumeVersion,
  listResumeVersions,
  saveResumeBullet,
  updateResumeVersion,
} from "../db/resumes";
import type { ResumeVersion } from "../db/types";
import { fileToResumeFile, listResumeFileNames, saveResumeFile } from "../db/resumeFiles";
import { matchResume } from "../ai";
import type { ResumeMatchResult } from "../ai/types";
import { hasApiKey } from "../ai/settings";
import { ACCEPTED_RESUME_TYPES, extractTextFromFile } from "../lib/extractText";
import { userErrorMessage } from "../lib/errors";
import { isTauri } from "../lib/env";
import ConfirmAction from "../components/ConfirmAction";
import ResumePickResult from "../components/ResumePick";
import { pickResume } from "../apply/resumePicker";
import { EmptyState, LoadingState, PageNotice } from "../components/PageState";

const emptyForm = { name: "", targetRole: "", content: "" };

export default function ResumeCenter() {
  const [versions, setVersions] = useState<ResumeVersion[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [versionMsg, setVersionMsg] = useState("");
  const [versionMsgKind, setVersionMsgKind] = useState<"success" | "error">("success");
  const [loadingVersions, setLoadingVersions] = useState(true);
  // The imported file is kept so it can be stored with the version for the extension to upload.
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [fileNames, setFileNames] = useState<Map<number, string>>(new Map());
  const attachInput = useRef<HTMLInputElement>(null);
  const attachFor = useRef<number | null>(null);

  const [selectedId, setSelectedId] = useState<number | "">("");
  const [jobDescription, setJobDescription] = useState("");
  const [result, setResult] = useState<ResumeMatchResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [bulletMsg, setBulletMsg] = useState("");

  function load() {
    // Keep the extension's copy of your résumés current (desktop only).
    if (isTauri()) import("../bridge").then(({ pushResumesToBridge }) => pushResumesToBridge()).catch(() => {});
    setLoadingVersions(true);
    listResumeVersions()
      .then((rows) => { setVersions(rows); })
      .then(() => listResumeFileNames().then(setFileNames).catch(() => setFileNames(new Map())))
      .catch((e) => { setVersionMsgKind("error"); setVersionMsg(userErrorMessage(e, "Couldn't load resume versions.")); })
      .finally(() => setLoadingVersions(false));
  }
  useEffect(load, []);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setPendingFile(null);
  }

  function startEdit(v: ResumeVersion) {
    setEditingId(v.id);
    setForm({ name: v.name, targetRole: v.target_role ?? "", content: v.content ?? "" });
  }

  async function handleImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    setImporting(true);
    setImportError("");
    try {
      const text = await extractTextFromFile(file);
      setPendingFile(file);
      setForm((f) => ({
        ...f,
        content: text,
        name: f.name.trim() ? f.name : file.name.replace(/\.[^.]+$/, ""),
      }));
      setVersionMsgKind("success");
      setVersionMsg("Resume text imported. Review it, then save this version.");
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    } finally {
      setImporting(false);
    }
  }

  async function saveVersion() {
    if (!form.name.trim()) return;
    const payload = { name: form.name, target_role: form.targetRole, content: form.content };
    setVersionMsg("");
    try {
      let id = editingId;
      if (editingId) await updateResumeVersion(editingId, payload);
      else id = await createResumeVersion(payload);
      if (pendingFile && id != null) await saveResumeFile(await fileToResumeFile(pendingFile, id));
      setVersionMsgKind("success");
      setVersionMsg(editingId ? "Resume version updated." : "Resume version saved.");
      resetForm();
      load();
    } catch (e) {
      setVersionMsgKind("error");
      setVersionMsg(userErrorMessage(e, "Couldn't save this resume version."));
    }
  }

  async function attachFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const id = attachFor.current;
    if (!file || id == null) return;
    try {
      await saveResumeFile(await fileToResumeFile(file, id));
      setVersionMsgKind("success");
      setVersionMsg(`Attached ${file.name} — the extension will upload it when this résumé is the best fit.`);
      load();
    } catch (err) {
      setVersionMsgKind("error");
      setVersionMsg(userErrorMessage(err, "Couldn't attach that file."));
    }
  }

  async function removeVersion(id: number) {
    setVersionMsg("");
    try {
      await deleteResumeVersion(id);
      if (selectedId === id) setSelectedId("");
      if (editingId === id) resetForm();
      setVersionMsgKind("success");
      setVersionMsg("Resume version deleted.");
      load();
    } catch (e) {
      setVersionMsgKind("error");
      setVersionMsg(userErrorMessage(e, "Couldn't delete this resume version."));
    }
  }

  async function runMatch() {
    const resume = versions.find((v) => v.id === selectedId);
    if (!resume?.content?.trim() || !jobDescription.trim()) return;
    setRunning(true);
    setError("");
    setBulletMsg("");
    setResult(null);
    try {
      const r = await matchResume({
        resumeText: resume.content,
        jobDescription,
        targetRole: resume.target_role ?? undefined,
      });
      setResult(r);
    } catch (e) {
      setError(userErrorMessage(e, "Couldn't analyze this resume."));
    } finally {
      setRunning(false);
    }
  }

  async function saveBullet(before: string, after: string) {
    setError("");
    setBulletMsg("");
    try {
      await saveResumeBullet({
        experience_name: null,
        original_text: before,
        improved_text: after,
        tags: result?.source ?? null,
        application_id: null,
      });
      setBulletMsg("Saved to your bullet library.");
    } catch (e) {
      setError(userErrorMessage(e, "Couldn't save this bullet."));
    }
  }

  const selected = versions.find((v) => v.id === selectedId);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Resume Center</h1>
          <p>Manage targeted resume versions and match them to job descriptions.</p>
        </div>
      </div>

      {versions.length > 0 && <ResumePickerCard versions={versions} />}

      <div className="card">
        <h2>{editingId ? "Edit resume version" : "Add a resume version"}</h2>
        <div className="field-row">
          <div className="field">
            <label htmlFor="rv-name">Name *</label>
            <input id="rv-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Backend Resume" />
          </div>
          <div className="field">
            <label htmlFor="rv-role">Target role</label>
            <input id="rv-role" value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })} placeholder="Backend / API roles" />
          </div>
        </div>
        <div className="field">
          <div className="row-between mb-xs">
            <label htmlFor="rv-content">Resume text</label>
            <label className="import-link">
              {importing ? "Importing…" : "Import from file"}
              <input
                type="file"
                accept={ACCEPTED_RESUME_TYPES}
                onChange={handleImport}
                disabled={importing}
                hidden
              />
            </label>
          </div>
          <textarea id="rv-content" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="Paste your resume content, or import a PDF / DOCX file." />
          {importError && <p className="hint text-red">{importError}</p>}
        </div>
        <div className="actions">
          <button type="button" onClick={saveVersion} disabled={!form.name.trim()}>
            {editingId ? "Update version" : "Save version"}
          </button>
          {editingId && (
            <button type="button" className="secondary" onClick={resetForm}>Cancel</button>
          )}
        </div>
        {versionMsg && <PageNotice kind={versionMsgKind}>{versionMsg}</PageNotice>}
      </div>

      <div className="card">
        <h2>Resume versions</h2>
        <input ref={attachInput} type="file" accept=".pdf,.docx" hidden onChange={attachFile} />
        {loadingVersions ? (
          <LoadingState title="Loading resumes" detail="Getting your saved versions." />
        ) : versions.length === 0 ? (
          <EmptyState
            title="Add your first resume version"
            detail="Import a PDF or DOCX above, or paste resume text manually. Targeted versions make matching and application packets much stronger."
          />
        ) : (
          <table>
            <thead>
              <tr><th>Name</th><th>Target role</th><th>File</th><th>Saved</th><th aria-label="Actions"></th></tr>
            </thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.id}>
                  <td>{v.name}</td>
                  <td className="muted">{v.target_role ?? "—"}</td>
                  <td className={fileNames.has(v.id) ? "" : "muted"} title={fileNames.has(v.id) ? "Uploaded by the extension when this résumé fits best" : "No file — the extension can't upload this résumé"}>
                    {fileNames.get(v.id) ?? "—"}
                  </td>
                  <td className="muted">{v.created_at?.slice(0, 10)}</td>
                  <td>
                    <div className="actions">
                      <button type="button" className="secondary small" onClick={() => startEdit(v)}>Edit</button>
                      <button type="button" className="secondary small" onClick={() => { attachFor.current = v.id; attachInput.current?.click(); }}>
                        {fileNames.has(v.id) ? "Replace file" : "Attach file"}
                      </button>
                      <ConfirmAction className="danger small" message="Delete this resume version?" confirmLabel="Delete" onConfirm={() => removeVersion(v.id)}>
                        Delete
                      </ConfirmAction>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>AI resume match</h2>
        {!hasApiKey() && (
          <p className="hint">
            No OpenAI key set — using the offline keyword estimate. Add a key in Settings for a full analysis.
          </p>
        )}
        <div className="field">
          <label htmlFor="rv-select">Resume version</label>
          <select id="rv-select" value={selectedId} onChange={(e) => setSelectedId(e.target.value ? Number(e.target.value) : "")}>
            <option value="">— select a version —</option>
            {versions.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
          {selected && !selected.content?.trim() && (
            <p className="hint">This version has no resume text saved — use Edit above to add content.</p>
          )}
        </div>
        <div className="field">
          <label htmlFor="rv-jd">Job description</label>
          <textarea id="rv-jd" value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} placeholder="Paste the job description to compare against." />
        </div>
        <button type="button" onClick={runMatch} disabled={running || !selected?.content?.trim() || !jobDescription.trim()}>
          {running ? "Analyzing..." : "Run match"}
        </button>

        {error && <p className="hint text-red">{error}</p>}
        {bulletMsg && <PageNotice kind="success">{bulletMsg}</PageNotice>}

        {!result && !running && (
          <EmptyState
            title="Ready to compare a resume to a role"
            detail="Choose a saved resume, paste a job description, and run a match to see missing keywords and bullet rewrite ideas."
          />
        )}

        {result && (
          <div className="mt-lg">
            <div className="row-between">
              <div>
                <div className="label text-dim">Match score</div>
                <div className="pill-score">{result.matchScore}%</div>
              </div>
              <span className={`badge ${result.source === "openai" ? "offer" : "interested"}`}>
                {result.source === "openai" ? "OpenAI" : "Offline estimate"}
              </span>
            </div>

            <h3 className="mb-xs">Matching skills</h3>
            <div className="tag-list">
              {result.matchingSkills.map((s, i) => <span className="tag hit" key={i}>{s}</span>)}
            </div>

            <h3 className="result-h3">Missing skills / keywords</h3>
            <div className="tag-list">
              {result.missingSkills.map((s, i) => <span className="tag miss" key={i}>{s}</span>)}
            </div>

            <h3 className="mt-md">Suggested bullet rewrites</h3>
            {result.suggestedBullets.map((b, i) => (
              <div className="card card-inset" key={i}>
                <div className="muted text-sm">Before: {b.before}</div>
                <div className="mt-xs">After: {b.after}</div>
                <button type="button" className="secondary small mt-sm" onClick={() => saveBullet(b.before, b.after)}>
                  Save to library
                </button>
              </div>
            ))}

            <h3 className="mt-md">Strategy</h3>
            <p className="strategy">{result.strategy}</p>
          </div>
        )}
      </div>
    </>
  );
}

/** "Which résumé should I use?" — live ranking as you type a title or paste a posting. */
function ResumePickerCard({ versions }: { versions: ResumeVersion[] }) {
  const [title, setTitle] = useState("");
  const [jd, setJd] = useState("");
  const pick = useMemo(
    () => (title.trim() || jd.trim() ? pickResume({ title, description: jd }, versions) : null),
    [title, jd, versions],
  );
  return (
    <div className="card">
      <h2>Which résumé should I use?</h2>
      <p className="hint">Enter the job title, and paste the description for a skill-by-skill comparison. Works offline.</p>
      <div className="field">
        <label htmlFor="rp-title">Job title</label>
        <input id="rp-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Software Engineer Intern - Backend" />
      </div>
      <div className="field">
        <label htmlFor="rp-jd">Job description (optional)</label>
        <textarea id="rp-jd" value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Paste the posting to compare skills." />
      </div>
      {pick && <ResumePickResult pick={pick} />}
    </div>
  );
}
