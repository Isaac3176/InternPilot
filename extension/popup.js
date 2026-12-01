const $ = (id) => document.getElementById(id);
const show = (id) => $(id).classList.remove("hidden");
const hide = (id) => $(id).classList.add("hidden");

let job = { company: "", title: "", url: "" };

function status(text, kind) {
  const el = $("status");
  el.textContent = text;
  el.className = "status" + (kind ? " " + kind : "");
}

const AVATAR = ["#1A1A1A", "#3E4C8C", "#33383D", "#4B4FD6", "#D6455E", "#157F5F", "#B03D2A", "#6B4A2F", "#7A5AF8", "#12509E"];
function avatarColor(name) {
  let h = 0;
  for (const c of name || "?") h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length];
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}
// After an update, Chrome keeps running the OLD background service worker until
// the extension is reloaded, while this popup is always read fresh from disk —
// so a new popup can ask the old worker for something it doesn't know
// ("unknown message"). Reload the extension (and this tab, whose content script
// goes stale with it) and say why the next time the popup opens.
async function reloadForUpdate() {
  await chrome.storage.local.set({ reloadedForUpdate: true });
  try { const tab = await activeTab(); if (tab && tab.id != null) await chrome.tabs.reload(tab.id); } catch { /* ignore */ }
  chrome.runtime.reload();
}
async function sendBg(msg) {
  const r = await chrome.runtime.sendMessage(msg);
  if (r && r.ok === false && r.error === "unknown message") await reloadForUpdate();
  return r;
}
async function sendTab(msg) {
  const tab = await activeTab();
  return chrome.tabs.sendMessage(tab.id, msg);
}

const REVIEW = {
  write: { flag: "✎", sub: "Long answer — draft it from your saved bullets." },
  guess: { flag: "?", sub: "Filled from your profile — verify the wording." },
  blank: { flag: "–", sub: "Left blank — add it if the form requires it." },
};

function onlyState(id) {
  ["detected", "result-state", "idle"].forEach((s) => (s === id ? show(s) : hide(s)));
}

function renderDetected(scan) {
  job = { company: scan.company || "", title: scan.title || "", url: scan.url || "" };
  const initial = (job.company || "?").trim().charAt(0).toUpperCase() || "?";
  $("job-logo").textContent = initial;
  $("job-logo").style.background = avatarColor(job.company);
  $("job-role").textContent = job.title || "Application";
  $("job-company").textContent = job.company || new URL(job.url || "https://x").hostname.replace(/^www\./, "");
  $("ats-name").textContent = scan.ats ? `${scan.ats} form` : "Application form";
  $("field-count").textContent = scan.count ? `${scan.count} fields` : "";
  $("fill-label").textContent = scan.count ? `Autofill ${scan.count} field${scan.count === 1 ? "" : "s"}` : "Autofill this page";
  onlyState("detected");
}

function renderResult(res) {
  $("result-count").textContent = `${res.filled} of ${res.total} field${res.total === 1 ? "" : "s"} filled`;
  const added = job.company ? `Added ${job.company} to your tracker` : "Added to your tracker";
  $("result-sub").textContent = res.resumeLine ? `${added} · ${res.resumeLine}` : added;
  const review = res.review || [];
  if (review.length) {
    $("review-n").textContent = String(review.length);
    $("review").innerHTML = review.map((r) => {
      const meta = REVIEW[r.kind] || REVIEW.blank;
      return `<li><span class="flag ${r.kind}">${meta.flag}</span><span class="bd"><b></b><span>${meta.sub}</span></span></li>`;
    }).join("");
    // set labels as text (avoid HTML injection from page content)
    $("review").querySelectorAll("li .bd b").forEach((b, i) => (b.textContent = review[i].label));
    show("review-wrap");
  } else {
    hide("review-wrap");
  }
  onlyState("result-state");
}

async function runScan() {
  // /ping is unauthenticated, so only an authenticated call proves the token works.
  let pr = null;
  try { pr = await sendBg({ type: "getProfile" }); } catch { /* handled below */ }
  if (!pr || !pr.ok) {
    status((pr && pr.error) || "Couldn't read your profile from the app.", "err");
    $("headnote").textContent = "Not synced";
    show("connect");
    onlyState("idle");
    return;
  }
  status("Connected to InternPilot ✓", "ok");
  $("headnote").textContent = "Profile synced";
  if (pr.data && pr.data.resumeName) {
    $("resume-name").textContent = pr.data.resumeName;
    show("resume");
  }
  // scan the page
  try {
    const scan = await sendTab({ type: "scan" });
    if (scan && scan.ok && scan.formLikely) renderDetected(scan);
    else onlyState("idle");
  } catch {
    onlyState("idle"); // content script not present (chrome:// etc.)
  }
}

async function init() {
  const { token = "", port = 8765, reloadedForUpdate = false } = await chrome.storage.local.get(["token", "port", "reloadedForUpdate"]);
  $("token").value = token;
  $("port").value = port;

  const ping = await sendBg({ type: "ping" });
  if (ping && ping.ok) {
    hide("connect");
    await runScan();
  } else {
    status("Not connected. Add your token below.", "err");
    $("headnote").textContent = "Offline";
    show("connect");
    onlyState("idle");
  }
  if (reloadedForUpdate) {
    await chrome.storage.local.remove("reloadedForUpdate");
    status("InternPilot was updated and reloaded — try that again.", "ok");
  }
}

// ---- actions ----
$("gear").onclick = () => $("connect").classList.toggle("hidden");

$("save-settings").onclick = async () => {
  await chrome.storage.local.set({ token: $("token").value.trim(), port: Number($("port").value) || 8765 });
  await init();
};
$("test").onclick = async () => {
  const r = await sendBg({ type: "ping" });
  if (!r || !r.ok) { status("Not connected: " + (r && r.error), "err"); return; }
  const p = await sendBg({ type: "getProfile" }); // checks the token, unlike /ping
  status(p && p.ok ? "Connected ✓" : (p && p.error) || "Token check failed.", p && p.ok ? "ok" : "err");
};

$("autofill").onclick = async () => {
  status("Autofilling…");
  try {
    const r = await sendTab({ type: "autofill" });
    if (r && r.ok) { status("Connected to InternPilot ✓", "ok"); renderResult(r); }
    else status("Autofill error: " + (r && r.error ? r.error : "unknown"), "err");
  } catch {
    status("Can't autofill this page.", "err");
  }
};

$("save-only").onclick = async () => {
  const r = await sendBg({ type: "recordApplication", payload: { ...job, status: "interested" } });
  status(r && r.ok ? "Saved to your tracker ✓" : "Error saving: " + ((r && r.error) || "unknown"), r && r.ok ? "ok" : "err");
};

$("log-applied").onclick = async () => {
  const r = await sendBg({ type: "recordApplication", payload: { ...job, status: "applied" } });
  status(r && r.ok ? "Logged as applied ✓" : "Error saving: " + ((r && r.error) || "unknown"), r && r.ok ? "ok" : "err");
};

$("scan").onclick = runScan;

$("read-email").onclick = async () => {
  status("Reading this email…");
  try {
    const scraped = await sendTab({ type: "scrapeEmail" });
    const email = scraped && scraped.email;
    if (!scraped || !scraped.ok || !email || (!email.subject && !email.body)) {
      status("No email found on this page.", "err");
      return;
    }
    const r = await sendBg({ type: "recordEmail", payload: email });
    status(r && r.ok ? "Sent to InternPilot ✓ — check the app" : "Error: " + (r && r.error ? r.error : "unknown"), r && r.ok ? "ok" : "err");
  } catch {
    status("Can't read this page.", "err");
  }
};

init();
