/**
 * The original file (PDF/DOCX) behind each résumé version, stored base64 so it
 * works the same in SQLite and Supabase. The browser extension attaches it when
 * autofilling — see bridge/pushResumesToBridge.
 */
import { getDb } from "./index";
import { cloudMode, supabase, throwIfSupabaseError } from "../cloud/supabase";
import { E2E_SMOKE, e2eRead, e2eWrite } from "../lib/e2e";

export interface ResumeFile {
  resume_version_id: number;
  file_name: string;
  mime_type: string;
  data_base64: string;
}

/** Larger than any real résumé; keeps the bridge payload and DB rows sane. */
export const MAX_RESUME_FILE_BYTES = 5 * 1024 * 1024;

export async function listResumeFiles(): Promise<ResumeFile[]> {
  if (E2E_SMOKE) return e2eRead<ResumeFile[]>("resumeFiles", []);
  if (cloudMode()) {
    const { data, error } = await supabase.from("resume_files").select("resume_version_id, file_name, mime_type, data_base64");
    throwIfSupabaseError(error);
    return (data ?? []) as ResumeFile[];
  }
  const db = await getDb();
  return db.select<ResumeFile[]>("SELECT resume_version_id, file_name, mime_type, data_base64 FROM resume_files");
}

/** Which versions have a file attached, without downloading the files. */
export async function listResumeFileNames(): Promise<Map<number, string>> {
  let rows: { resume_version_id: number; file_name: string }[];
  if (E2E_SMOKE) rows = e2eRead<ResumeFile[]>("resumeFiles", []);
  else if (cloudMode()) {
    const { data, error } = await supabase.from("resume_files").select("resume_version_id, file_name");
    throwIfSupabaseError(error);
    rows = data ?? [];
  } else {
    const db = await getDb();
    rows = await db.select("SELECT resume_version_id, file_name FROM resume_files");
  }
  return new Map(rows.map((r) => [r.resume_version_id, r.file_name]));
}

export async function saveResumeFile(f: ResumeFile): Promise<void> {
  if (E2E_SMOKE) {
    e2eWrite("resumeFiles", [...e2eRead<ResumeFile[]>("resumeFiles", []).filter((r) => r.resume_version_id !== f.resume_version_id), f]);
    return;
  }
  if (cloudMode()) {
    const { error } = await supabase.from("resume_files").upsert(f, { onConflict: "resume_version_id" });
    throwIfSupabaseError(error);
    return;
  }
  const db = await getDb();
  await db.execute(
    `INSERT INTO resume_files (resume_version_id, file_name, mime_type, data_base64) VALUES (?, ?, ?, ?)
     ON CONFLICT(resume_version_id) DO UPDATE SET file_name = excluded.file_name, mime_type = excluded.mime_type, data_base64 = excluded.data_base64`,
    [f.resume_version_id, f.file_name, f.mime_type, f.data_base64],
  );
}

export async function deleteResumeFile(resumeVersionId: number): Promise<void> {
  if (E2E_SMOKE) {
    e2eWrite("resumeFiles", e2eRead<ResumeFile[]>("resumeFiles", []).filter((r) => r.resume_version_id !== resumeVersionId));
    return;
  }
  if (cloudMode()) {
    const { error } = await supabase.from("resume_files").delete().eq("resume_version_id", resumeVersionId);
    throwIfSupabaseError(error);
    return;
  }
  const db = await getDb();
  await db.execute("DELETE FROM resume_files WHERE resume_version_id = ?", [resumeVersionId]);
}

/** Read a picked file into a ResumeFile for `resumeVersionId`. */
export async function fileToResumeFile(file: File, resumeVersionId: number): Promise<ResumeFile> {
  if (file.size > MAX_RESUME_FILE_BYTES) throw new Error("That file is over 5 MB — export a smaller PDF.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return {
    resume_version_id: resumeVersionId,
    file_name: file.name,
    mime_type: file.type || (/\.docx$/i.test(file.name) ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf"),
    data_base64: btoa(bin),
  };
}
