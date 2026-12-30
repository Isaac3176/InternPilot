import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { openExternal } from "../lib/open";
import { createApplication, listApplications, updateApplication } from "../db/applications";
import { listContacts } from "../db/contacts";
import { listReferrals } from "../db/referrals";
import { listAllEmployment, type ContactEmployment } from "../db/contactHistory";
import { extractTeam } from "../networking/connections";
import { bestConnection } from "../networking/graph";
import { matchCompany } from "../ranking/companies";
import { resumeIdForCompany } from "../ranking/resumeTracks";
import { getPrefs } from "../ranking/prefs";
import { getProfile } from "../db/profile";
import { getFeed } from "../listings/service";
import { assessEligibility } from "../listings/eligibility";
import { getResumeVersion, listResumeVersions } from "../db/resumes";
import type { RankedListing } from "../listings/types";
import type { ApplicationRow, ContactRow, Profile, ReferralRow, ResumeVersion } from "../db/types";
import PeopleFinder from "../components/PeopleFinder";
import { PageNotice } from "../components/PageState";
import { STATUS_STAGE, jobTypeFromPref, type JobType } from "./internships/format";
import { computeSkillMatch, emptyStateCopy, filterListings, findTargetOpenings } from "./internships/derive";
import { useJobDescription } from "./internships/useJobDescription";
import { FilterBar } from "./internships/FilterBar";
import { TargetSummary } from "./internships/TargetSummary";
import { TargetOpenings } from "./internships/TargetOpenings";
import { ResultsPane } from "./internships/ResultsPane";
import { JobDetail } from "./internships/JobDetail";
import { DetailRail } from "./internships/DetailRail";

export default function Internships() {
  const navigate = useNavigate();
  const [listings, setListings] = useState<RankedListing[]>([]);
  const [appByUrl, setAppByUrl] = useState<Map<string, ApplicationRow>>(new Map());
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [employment, setEmployment] = useState<ContactEmployment[]>([]);
  const [preferredResumeId, setPreferredResumeId] = useState<number | null>(null);
  const [resumeVersions, setResumeVersions] = useState<ResumeVersion[]>([]);
  const [mySkills, setMySkills] = useState<string[]>([]);
  const [resumeHay, setResumeHay] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [hasRoles, setHasRoles] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [selectedTypes, setSelectedTypes] = useState<JobType[]>(() => {
    const types = getPrefs().employmentTypes.map(jobTypeFromPref).filter((x): x is JobType => !!x);
    return [...new Set(types)];
  });
  const [location, setLocation] = useState("");
  const [onlyNew, setOnlyNew] = useState(false);
  const [matchesMyRoles, setMatchesMyRoles] = useState(false);
  const [hideIneligible, setHideIneligible] = useState(false);
  const [sort, setSort] = useState<"relevance" | "recent">("relevance");
  const [listView, setListView] = useState<"browse" | "saved" | "queue">("browse");
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [openingsDismissed, setOpeningsDismissed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [total, setTotal] = useState(0);

  async function refreshApps() {
    const apps = await listApplications();
    const map = new Map<string, ApplicationRow>();
    for (const a of apps) if (a.job_link) map.set(a.job_link, a);
    setAppByUrl(map);
  }
  async function refreshNetwork() {
    const [cts, refs, emp] = await Promise.all([listContacts(), listReferrals(), listAllEmployment()]);
    setContacts(cts); setReferrals(refs); setEmployment(emp);
  }

  async function load(force = false) {
    setLoading(true);
    setError("");
    try {
      const [feed, profile, cts, refs, emp] = await Promise.all([getFeed(force), getProfile(), listContacts(), listReferrals(), listAllEmployment()]);
      setReferrals(refs);
      setEmployment(emp);
      setListings(feed.listings);
      setTotal(feed.listings.length);
      // Honor a hand-off from Fast Apply's "Prepare" so we open that exact role.
      const pending = localStorage.getItem("internpilot.pendingSelect");
      if (pending) {
        localStorage.removeItem("internpilot.pendingSelect");
        if (feed.listings.some((l) => l.id === pending)) setSelectedId(pending);
      }
      setContacts(cts);
      setProfile(profile);
      const preferredId = profile?.preferred_resume_id ?? null;
      setPreferredResumeId(preferredId);
      listResumeVersions().then(setResumeVersions).catch(() => {});
      setMySkills((profile?.skills ?? "").split(",").map((s) => s.trim()).filter(Boolean));
      const resumeContent = preferredId ? (await getResumeVersion(preferredId))?.content ?? "" : "";
      setResumeHay(`${resumeContent} ${profile?.skills ?? ""}`.toLowerCase());
      const roles = (profile?.target_roles ?? "").split(",").map((r) => r.trim()).filter(Boolean);
      setHasRoles(roles.length > 0);
      if (roles.length > 0) setMatchesMyRoles(true);
      await refreshApps();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  const filtered = useMemo(
    () => filterListings(listings, { search, selectedTypes, location, onlyNew, matchesMyRoles, hideIneligible, sort }, profile),
    [listings, search, selectedTypes, location, onlyNew, matchesMyRoles, hideIneligible, profile, sort],
  );

  // Browse / Saved / Queue views over the filtered feed.
  const savedList = useMemo(() => filtered.filter((l) => appByUrl.has(l.url)), [filtered, appByUrl]);
  const queueList = useMemo(() => filtered.filter((l) => !appByUrl.has(l.url) && l.score >= 70).sort((a, b) => b.score - a.score), [filtered, appByUrl]);
  const shown = listView === "saved" ? savedList : listView === "queue" ? queueList : filtered;


  const selected = filtered.find((l) => l.id === selectedId) ?? filtered[0] ?? null;
  const selectedUrl = selected?.url ?? null;

  const { selDesc, descErr, descLoading, descExpanded, expandDescription, redescribe } = useJobDescription(selectedUrl);


  function toggleType(t: JobType) {
    setSelectedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }
  function clearAll() {
    setSearch(""); setSearchResetKey((k) => k + 1); setSelectedTypes([]); setLocation(""); setOnlyNew(false); setMatchesMyRoles(false); setHideIneligible(false);
  }
  const moreCount = (onlyNew ? 1 : 0) + (hasRoles && matchesMyRoles ? 1 : 0) + (hideIneligible ? 1 : 0);
  const anyActive = !!(search.trim() || selectedTypes.length || location.trim() || onlyNew || matchesMyRoles || hideIneligible);

  async function addToTracker(l: RankedListing, notes?: string): Promise<number | null> {
    const existing = appByUrl.get(l.url);
    if (existing) {
      if (notes !== undefined && notes !== (existing.notes ?? "")) {
        await updateApplication(existing.id, {
          company_name: existing.company_name ?? l.company,
          role_title: existing.role_title,
          job_link: existing.job_link,
          location: existing.location,
          status: existing.status,
          date_applied: existing.date_applied,
          resume_version_id: existing.resume_version_id,
          job_description: existing.job_description,
          referral: existing.referral,
          notes,
        });
        await refreshApps();
      }
      return existing.id;
    }
    const id = await createApplication({
      company_name: l.company, role_title: l.title, job_link: l.url,
      location: l.locations.join(", "), status: "interested",
      resume_version_id: resumeIdForCompany(l.company) ?? preferredResumeId,
      notes: notes ?? null,
      // Diagnostics signals captured at the moment you engage the listing.
      match_score: l.score,
      eligibility: assessEligibility(profile, l).level,
      source: l.source,
      company_priority: matchCompany(l.company)?.priority ?? null,
      posting_posted_at: l.datePosted ? new Date(l.datePosted * 1000).toISOString() : null,
    });
    await refreshApps();
    return id;
  }
  async function apply(l: RankedListing) {
    try {
      const id = await addToTracker(l);
      // Opening the posting is best-effort — don't let it block adding + navigating.
      openExternal(l.url).catch((e) => console.error("open posting failed", e));
      if (id) navigate(`/apply?app=${id}`);
      else setError("Couldn't add this application. Try again.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const selApp = selected ? appByUrl.get(selected.url) : undefined;
  const selStage = selApp ? STATUS_STAGE[selApp.status] : -1;

  async function saveNote(text: string) {
    if (!selected) return;
    try {
      await addToTracker(selected, text);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  const employmentByContact = useMemo(() => {
    const m = new Map<number, ContactEmployment[]>();
    for (const e of employment) { const a = m.get(e.contact_id) ?? []; a.push(e); m.set(e.contact_id, a); }
    return m;
  }, [employment]);
  const companyLc = selected?.company.toLowerCase() ?? "";
  const histContactIds = useMemo(() => new Set(employment.filter((e) => e.company.toLowerCase() === companyLc).map((e) => e.contact_id)), [employment, companyLc]);
  // Warm contacts here = current company matches OR they've worked here before (history).
  const selContacts = useMemo(
    () => selected ? contacts.filter((c) => (c.company_name ?? "").toLowerCase() === companyLc || histContactIds.has(c.id)) : [],
    [selected, contacts, companyLc, histContactIds],
  );
  const selTarget = selected ? matchCompany(selected.company) : null;
  const resumeNameForCompany = (company: string) => resumeVersions.find((v) => v.id === resumeIdForCompany(company))?.name ?? null;

  const targetOpenings = useMemo(() => findTargetOpenings(listings, appByUrl), [listings, appByUrl]);
  const matchedSkills = useMemo(
    () => selected ? mySkills.filter((s) => selected.title.toLowerCase().includes(s.toLowerCase())) : [],
    [selected, mySkills],
  );

  // Skill match: prefer the fetched JD; else use source-extracted skills; else title-based score.
  // Memoized so typing elsewhere on the page (search, notes) doesn't re-run this
  // regex/vocabulary scan on every keystroke — only a change to the actual inputs does.
  const effMatch = useMemo(() => computeSkillMatch(selDesc, resumeHay, selected), [selDesc, resumeHay, selected]);
  const hasRealMatch = effMatch != null && effMatch.matched.length + effMatch.missing.length > 0;
  const gaugeValue = effMatch && hasRealMatch ? effMatch.score : selected?.score ?? 0;
  const selElig = useMemo(() => selected ? assessEligibility(profile, selected, selDesc) : null, [profile, selected, selDesc]);
  const selReferrals = selected ? referrals.filter((r) => (r.company_name ?? "").toLowerCase() === selected.company.toLowerCase()) : [];
  const selTeam = useMemo(
    () => selected ? extractTeam(selected.title, selDesc) : { areas: [], keywords: [] },
    [selected, selDesc],
  );
  const bestPath = useMemo(() => bestConnection(selContacts, selTeam, profile), [selContacts, selTeam, profile]);
  const prefs = getPrefs();
  const targetRoles = (profile?.target_roles ?? prefs.targetRoles.join(", ")).split(",").map((r) => r.trim()).filter(Boolean);
  const targetLocations = (profile?.locations ?? "").split(",").map((r) => r.trim()).filter(Boolean);
  const targetChips = [
    ...targetRoles.slice(0, 3),
    prefs.targetSeason,
    ...selectedTypes,
    ...targetLocations.slice(0, 2),
  ].filter(Boolean);
  const activeFilterLabels = [
    search.trim() ? `search "${search.trim()}"` : "",
    selectedTypes.length ? selectedTypes.join(" / ") : "",
    location.trim() ? `location "${location.trim()}"` : "",
    onlyNew ? "new postings only" : "",
    matchesMyRoles ? "matches my roles" : "",
    hideIneligible ? "hide likely ineligible" : "",
  ].filter(Boolean);
  const { title: emptyTitle, detail: emptyDetail } = emptyStateCopy(listView, listings.length, activeFilterLabels);

  return (
    <>
      <FilterBar
        searchResetKey={searchResetKey}
        onSearchChange={setSearch}
        selectedTypes={selectedTypes}
        onToggleType={toggleType}
        location={location}
        onLocationChange={setLocation}
        onlyNew={onlyNew}
        onOnlyNewChange={setOnlyNew}
        matchesMyRoles={matchesMyRoles}
        onMatchesMyRolesChange={setMatchesMyRoles}
        hideIneligible={hideIneligible}
        onHideIneligibleChange={setHideIneligible}
        hasRoles={hasRoles}
        moreCount={moreCount}
        anyActive={anyActive}
        loading={loading}
        onClearAll={clearAll}
        onRefresh={() => load(true)}
      />

      {error && listings.length > 0 && <PageNotice kind="error">{error}</PageNotice>}

      <TargetSummary chips={targetChips} />

      {targetOpenings.length > 0 && !openingsDismissed && (
        <TargetOpenings
          openings={targetOpenings}
          resumeNameForCompany={resumeNameForCompany}
          onApply={apply}
          onDismiss={() => setOpeningsDismissed(true)}
        />
      )}

      <div className="workspace">
        <ResultsPane
          shown={shown}
          total={total}
          listingsCount={listings.length}
          sort={sort}
          onSortChange={setSort}
          listView={listView}
          onListViewChange={setListView}
          savedCount={savedList.length}
          queueCount={queueList.length}
          loading={loading}
          error={error}
          emptyTitle={emptyTitle}
          emptyDetail={emptyDetail}
          anyActive={anyActive}
          onClearAll={clearAll}
          onRetry={() => load(true)}
          appByUrl={appByUrl}
          selectedId={selected?.id ?? null}
          onSelect={setSelectedId}
        />

        <JobDetail
          selected={selected}
          isSaved={selected ? appByUrl.has(selected.url) : false}
          tracked={!!selApp}
          selStage={selStage}
          selElig={selElig}
          descLoading={descLoading}
          selDesc={selDesc}
          descErr={descErr}
          descExpanded={descExpanded}
          effMatch={effMatch}
          onExpandDescription={expandDescription}
          onSave={addToTracker}
          onApply={apply}
          onRedescribe={redescribe}
        />

        <DetailRail
          selected={selected}
          selTarget={selTarget}
          resumeNameForCompany={resumeNameForCompany}
          gaugeValue={gaugeValue}
          hasRealMatch={hasRealMatch}
          effMatch={effMatch}
          matchedSkills={matchedSkills}
          bestPath={bestPath}
          selContacts={selContacts}
          notes={selApp?.notes ?? ""}
          onSaveNote={saveNote}
          onApply={apply}
          onFindPeople={() => setPeopleOpen(true)}
        />
      </div>

      {peopleOpen && selected && (
        <PeopleFinder
          company={selected.company}
          title={selected.title}
          jd={selDesc}
          profile={profile}
          contacts={selContacts}
          applicationId={selApp?.id ?? null}
          referrals={selReferrals}
          employment={employmentByContact}
          onSaved={refreshNetwork}
          onClose={() => setPeopleOpen(false)}
        />
      )}
    </>
  );
}
