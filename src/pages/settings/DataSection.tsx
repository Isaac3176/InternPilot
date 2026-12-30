import type { Session } from "@supabase/supabase-js";
import { supabase, throwIfSupabaseError } from "../../cloud/supabase";
import { getDb } from "../../db";
import { isTauri } from "../../lib/env";
import ConfirmAction from "../../components/ConfirmAction";

const APP_DATA_TABLES = [
  "application_answers",
  "oa_attempts",
  "coding_problems",
  "resume_bullets",
  "emails",
  "tasks",
  "interviews",
  "interview_experiences",
  "contact_employment_history",
  "referrals",
  "contacts",
  "applications",
  "resume_versions",
  "companies",
  "profiles",
  "user_settings",
] as const;

const LOCAL_DATA_TABLES = APP_DATA_TABLES.filter((t) => t !== "profiles" && t !== "user_settings");

type Props = {
  cloud: Session | null;
  dataMsg: string;
  setDataMsg: (message: string) => void;
};

export function DataSection({ cloud, dataMsg, setDataMsg }: Props) {
  async function exportData() {
    setDataMsg("");
    const dump: Record<string, unknown[]> = {};
    if (cloud) {
      for (const t of APP_DATA_TABLES) {
        const { data, error } = await supabase.from(t).select("*");
        throwIfSupabaseError(error);
        dump[t] = data ?? [];
      }
    } else {
      if (!isTauri()) throw new Error("Local export is only available in the desktop app.");
      const db = await getDb();
      for (const t of LOCAL_DATA_TABLES) dump[t] = await db.select(`SELECT * FROM ${t}`);
      dump.profile = await db.select("SELECT * FROM profile");
    }
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "internpilot-export.json";
    a.click();
    URL.revokeObjectURL(url);
    setDataMsg("Export downloaded.");
  }

  async function deleteAll() {
    setDataMsg("");
    if (cloud) {
      const userId = cloud.user.id;
      for (const t of APP_DATA_TABLES) {
        const { error } = await supabase.from(t).delete().eq("user_id", userId);
        throwIfSupabaseError(error);
      }
    } else {
      if (!isTauri()) throw new Error("Local delete is only available in the desktop app.");
      const db = await getDb();
      for (const t of LOCAL_DATA_TABLES) await db.execute(`DELETE FROM ${t}`);
      await db.execute("DELETE FROM profile");
    }
    setDataMsg("All app data deleted.");
  }

  return (
    <div className="card">
      <h2>Your data</h2>
      <p className="hint mb-md">
        {cloud
          ? "Export or delete the app data stored in your cloud account. This does not delete your Supabase login."
          : "Export or delete the app data stored in this desktop app's local SQLite database."}
      </p>
      <button type="button" className="secondary" onClick={() => exportData().catch((e) => setDataMsg(e instanceof Error ? e.message : String(e)))}>Export data (JSON)</button>{" "}
      <ConfirmAction
        className="danger"
        confirmClassName="danger"
        message={`Delete ALL ${cloud ? "cloud app data for this account" : "local desktop app data"}? This cannot be undone.`}
        confirmLabel="Delete all"
        onConfirm={() => deleteAll().catch((e) => setDataMsg(e instanceof Error ? e.message : String(e)))}
      >
        Delete all data
      </ConfirmAction>
      {dataMsg && <p className="hint" style={{ marginTop: 10 }}>{dataMsg}</p>}
    </div>
  );
}
