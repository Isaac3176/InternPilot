import { useEffect, useState } from "react";
import { fetchJobDescription } from "../../listings/description";

/** Job description state for the selected posting: fetched per URL and cached,
 * with a re-fetch for a JD that looks stale or mis-parsed. */
export function useJobDescription(selectedUrl: string | null) {
  const [descByUrl, setDescByUrl] = useState<Map<string, string>>(new Map());
  const [descErrByUrl, setDescErrByUrl] = useState<Map<string, string>>(new Map());
  const [descLoading, setDescLoading] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);

  // Fetch the job description for the selected posting (cached per URL).
  useEffect(() => {
    setDescExpanded(false); // collapse the long-description clamp when switching postings
    if (!selectedUrl || descByUrl.has(selectedUrl)) return;
    let cancelled = false;
    setDescLoading(true);
    fetchJobDescription(selectedUrl)
      .then((txt) => { if (!cancelled) { setDescByUrl((m) => new Map(m).set(selectedUrl, txt)); setDescErrByUrl((m) => { const n = new Map(m); n.delete(selectedUrl); return n; }); } })
      .catch((e) => { console.error("description fetch failed", e); if (!cancelled) setDescErrByUrl((m) => new Map(m).set(selectedUrl, e instanceof Error ? e.message : String(e))); })
      .finally(() => { if (!cancelled) setDescLoading(false); });
    return () => { cancelled = true; };
  }, [selectedUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drop the cached description and re-fetch it — for a JD that looks stale or mis-parsed.
  async function redescribe(url: string) {
    setDescByUrl((m) => { const n = new Map(m); n.delete(url); return n; });
    setDescLoading(true);
    try {
      const txt = await fetchJobDescription(url);
      setDescByUrl((m) => new Map(m).set(url, txt));
      setDescErrByUrl((m) => { const n = new Map(m); n.delete(url); return n; });
    } catch (e) {
      console.error("description re-fetch failed", e);
      setDescErrByUrl((m) => new Map(m).set(url, e instanceof Error ? e.message : String(e)));
    } finally {
      setDescLoading(false);
    }
  }

  const selDesc = selectedUrl ? descByUrl.get(selectedUrl) : undefined;
  const descErr = selectedUrl ? descErrByUrl.get(selectedUrl) : undefined;
  return { selDesc, descErr, descLoading, descExpanded, expandDescription: () => setDescExpanded(true), redescribe };
}
