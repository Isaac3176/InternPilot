import { httpFetch } from "../lib/http";
import { getValidAccessToken } from "./oauth";

const BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

/** Narrow query so we only ever read job-related mail (privacy by design). */
const JOB_QUERY =
  'newer_than:30d (interview OR "online assessment" OR "coding challenge" OR ' +
  '"thank you for applying" OR unfortunately OR offer OR "next round" OR recruiter)';

interface GmailHeader {
  name: string;
  value: string;
}

async function authedGet<T>(path: string): Promise<T> {
  const token = await getValidAccessToken();
  const res = await httpFetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Gmail API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}

export async function getProfileEmail(): Promise<string> {
  const data = await authedGet<{ emailAddress: string }>("/profile");
  return data.emailAddress;
}

export interface GmailMessage {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
}

export async function listJobMessageIds(max = 25): Promise<string[]> {
  const data = await authedGet<{ messages?: { id: string }[] }>(
    `/messages?maxResults=${max}&q=${encodeURIComponent(JOB_QUERY)}`,
  );
  return (data.messages ?? []).map((m) => m.id);
}

export async function getMessage(id: string): Promise<GmailMessage> {
  const data = await authedGet<{ threadId?: string; snippet?: string; payload?: { headers?: GmailHeader[] } }>(
    `/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Subject&metadataHeaders=Date`,
  );
  const headers = data.payload?.headers ?? [];
  const h = (name: string) =>
    headers.find((x) => x.name.toLowerCase() === name.toLowerCase())?.value ?? "";
  const to = [h("To"), h("Cc")].filter(Boolean).join(", ");
  return { id, threadId: data.threadId ?? "", from: h("From"), to, subject: h("Subject"), date: h("Date"), snippet: data.snippet ?? "" };
}

/**
 * Ids of mail you sent in the last `days` days, newest first. Only metadata and
 * the snippet are read later, and only emails that match a tracked application
 * are stored — the rest of your sent mail never leaves Gmail.
 */
export async function listSentMessageIds(days = 30, max = 100): Promise<string[]> {
  const q = `in:sent newer_than:${days}d -in:chats`;
  const ids: string[] = [];
  let pageToken = "";
  while (ids.length < max) {
    const n = Math.min(100, max - ids.length);
    const data = await authedGet<{ messages?: { id: string }[]; nextPageToken?: string }>(
      `/messages?maxResults=${n}&q=${encodeURIComponent(q)}${pageToken ? `&pageToken=${pageToken}` : ""}`,
    );
    ids.push(...(data.messages ?? []).map((m) => m.id));
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }
  return ids;
}

export interface ThreadMessage {
  from: string;
  /** Epoch ms Gmail received/sent it. */
  at: number;
}

/** Who wrote each message in a thread, and when — enough to spot a reply. */
export async function getThreadMessages(threadId: string): Promise<ThreadMessage[]> {
  const data = await authedGet<{ messages?: { internalDate?: string; payload?: { headers?: GmailHeader[] } }[] }>(
    `/threads/${threadId}?format=metadata&metadataHeaders=From`,
  );
  return (data.messages ?? []).map((m) => ({
    from: m.payload?.headers?.find((x) => x.name.toLowerCase() === "from")?.value ?? "",
    at: Number(m.internalDate ?? 0),
  }));
}
