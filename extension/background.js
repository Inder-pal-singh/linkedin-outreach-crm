// Connect Counter: service worker.
//
// How a request gets counted:
//  1. Primary: LinkedIn's own "create invitation" API call finishes with a 2xx
//     status (seen through chrome.webRequest). That only happens when the
//     invite really went out, whichever page or button you used.
//  2. Button flip: content.js reports when a Connect button turns into
//     "Pending, click to withdraw invitation sent to NAME". The new profile
//     page sends invites to scrambled URLs that (1) can't match, so this is
//     what counts there. If (1) already counted the invite, it is not counted again.
//
// Counts are kept locally per day and queued for the CRM, so nothing is lost
// while offline or signed out. The CRM's number wins once a sync succeeds.

const INVITE_URL_PATTERNS = [
  /voyagerRelationshipsDashMemberRelationships\?.*action=verifyQuotaAndCreate/i,
  /\/voyager\/api\/growth\/normInvitations/i,
  /\/sales-api\/salesApiConnection\?.*action=connect/i,
];
// A network-counted invite leaves a "credit" that the matching Pending button
// claims, so the same invite is never counted by both checks.
const PENDING_WAIT_MS = 2500;
const CREDIT_TTL_MS = 20000;
let networkCredits = [];
const SYNC_ALARM = "cc-sync";
const ORANGE = "#E86521";

/* ---------------- storage (serialised so events never overwrite each other) ---------------- */

const DEFAULTS = {
  crmUrl: "",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  dailyTarget: null,
  userName: "",
  counts: {}, // { "YYYY-MM-DD": number }
  pending: [], // [{ id, date, delta }] not yet in the CRM
  lastSync: null, // { at, ok, error }
  lastNetworkInviteAt: 0,
  debugLog: [], // recent invite-looking requests and clicks, newest first
};

let chain = Promise.resolve();
function withState(fn) {
  const run = chain.then(async () => {
    const state = { ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) };
    const result = await fn(state);
    await chrome.storage.local.set(state);
    return result;
  });
  chain = run.catch(() => {});
  return run;
}

const getState = async () => ({ ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) });

function dayKey(date, timeZone) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  }
}

/* ---------------- counting ---------------- */

async function record(delta, { source, tabId } = {}) {
  const { today, total } = await withState((s) => {
    const today = dayKey(new Date(), s.timezone);
    const total = Math.max(0, (s.counts[today] || 0) + delta);
    s.counts[today] = total;
    s.pending.push({ id: crypto.randomUUID(), date: today, delta });
    if (source === "network") s.lastNetworkInviteAt = Date.now();
    pruneOldDays(s, today);
    return { today, total };
  });
  await updateBadge();
  if (tabId !== undefined && tabId >= 0 && delta > 0) {
    chrome.tabs.sendMessage(tabId, { type: "cc-counted", total }).catch(() => {});
  }
  sync();
  return { today, total };
}

function pruneOldDays(s, today) {
  const cutoff = new Date(today + "T00:00:00Z");
  cutoff.setUTCDate(cutoff.getUTCDate() - 60);
  const cut = cutoff.toISOString().slice(0, 10);
  for (const k of Object.keys(s.counts)) if (k < cut) delete s.counts[k];
}

// Diagnostics: any LinkedIn POST that looks invite-related is logged to the
// service worker console and kept (last 15) so the popup can show it. This is
// how you spot a renamed endpoint: it shows up here as "not matched".
const LOOKS_LIKE_INVITE = /invit|relationship|connect/i;
async function logDetection(entry) {
  console.log("[ConnectCounter]", entry);
  await withState((s) => {
    s.debugLog = [entry, ...(s.debugLog || [])].slice(0, 15);
  });
}

chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (details.method !== "POST") return;
    const matched = INVITE_URL_PATTERNS.some((re) => re.test(details.url));
    if (matched || LOOKS_LIKE_INVITE.test(details.url)) {
      const u = new URL(details.url);
      logDetection({ at: Date.now(), kind: "network", path: u.pathname + u.search.slice(0, 120), status: details.statusCode, matched });
    }
    if (!matched || details.statusCode < 200 || details.statusCode >= 300) return;
    networkCredits.push(Date.now());
    record(1, { source: "network", tabId: details.tabId });
  },
  { urls: ["https://www.linkedin.com/*"], types: ["xmlhttprequest"] }
);

/* ---------------- badge ---------------- */

async function updateBadge() {
  const s = await getState();
  const n = s.counts[dayKey(new Date(), s.timezone)] || 0;
  await chrome.action.setBadgeBackgroundColor({ color: ORANGE });
  await chrome.action.setBadgeTextColor?.({ color: "#FFFFFF" });
  await chrome.action.setBadgeText({ text: n ? String(n) : "" });
}

/* ---------------- CRM sync ---------------- */

function crmOrigin(url) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

let syncing = null;
function sync() {
  if (!syncing) syncing = doSync().finally(() => (syncing = null));
  return syncing;
}

async function doSync() {
  const s = await getState();
  const origin = crmOrigin(s.crmUrl);
  if (!origin) return { ok: false, error: "Add your CRM address in the extension" };
  if (!(await chrome.permissions.contains({ origins: [origin + "/*"] }))) {
    return setSync(false, "Allow access to the CRM (open the extension and click Connect)");
  }

  try {
    // Push queued counts, one request per day.
    const batch = s.pending.slice();
    const byDate = new Map();
    for (const p of batch) byDate.set(p.date, (byDate.get(p.date) || 0) + p.delta);

    const done = new Set();
    let latest = null;
    for (const [date, delta] of byDate) {
      const ids = batch.filter((p) => p.date === date).map((p) => p.id);
      if (delta === 0) {
        ids.forEach((id) => done.add(id));
        continue;
      }
      const res = await fetch(origin + "/api/daily-logs/increment", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, delta: Math.max(-100, Math.min(200, delta)) }),
      });
      if (res.status === 401) return setSync(false, "Sign in to the CRM in this browser", true);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Too old or invalid: drop it rather than retrying forever.
        if (res.status === 400) ids.forEach((id) => done.add(id));
        else throw new Error(data.error || `CRM answered ${res.status}`);
        continue;
      }
      ids.forEach((id) => done.add(id));
      if (date === data.today) latest = data;
    }

    // Refresh today's number from the CRM (it also has hand-entered numbers).
    if (!latest) {
      const res = await fetch(origin + "/api/daily-logs/increment", { credentials: "include" });
      if (res.status === 401) return setSync(false, "Sign in to the CRM in this browser", true);
      if (!res.ok) throw new Error(`CRM answered ${res.status}`);
      latest = await res.json();
      latest.today = latest.date;
    }

    await withState((st) => {
      st.pending = st.pending.filter((p) => !done.has(p.id));
      if (latest.timezone) st.timezone = latest.timezone;
      st.dailyTarget = latest.dailyTarget ?? st.dailyTarget;
      if (latest.user?.name) st.userName = latest.user.name;
      // Keep any clicks that arrived while we were syncing on top of the CRM's figure.
      const stillPending = st.pending.filter((p) => p.date === latest.today).reduce((a, p) => a + p.delta, 0);
      st.counts[latest.today] = Math.max(0, latest.requestsSent + stillPending);
    });
    await updateBadge();
    return setSync(true, null);
  } catch (e) {
    return setSync(false, "Couldn't reach the CRM: " + (e && e.message ? e.message : e));
  }
}

async function setSync(ok, error, signedOut = false) {
  await withState((s) => {
    s.lastSync = { at: Date.now(), ok, error, signedOut };
  });
  return { ok, error };
}

/* ---------------- messages from popup / content script ---------------- */

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg?.type) {
      case "cc-invite-pending": {
        // A Connect button flipped to "Pending". Give the network check a moment:
        // if it already counted this invite (search / My Network pages), claim
        // that count instead of adding another one.
        const tabId = sender.tab?.id;
        setTimeout(() => {
          const now = Date.now();
          networkCredits = networkCredits.filter((t) => now - t < CREDIT_TTL_MS);
          if (networkCredits.length) {
            networkCredits.shift();
            logDetection({ at: now, kind: "pending", path: `${msg.name}: already counted from network`, matched: true });
          } else {
            logDetection({ at: now, kind: "pending", path: `${msg.name}: counted from button`, matched: true });
            record(1, { source: "pending", tabId });
          }
        }, PENDING_WAIT_MS);
        return { ok: true };
      }
      case "cc-adjust":
        return record(msg.delta === -1 ? -1 : 1, { source: "manual" });
      case "cc-sync":
        return sync();
      case "cc-settings": {
        await withState((s) => {
          s.crmUrl = msg.crmUrl || "";
        });
        return sync();
      }
      default:
        return null;
    }
  })().then(sendResponse, (e) => sendResponse({ ok: false, error: String(e) }));
  return true;
});

/* ---------------- lifecycle ---------------- */

function setup() {
  chrome.alarms.create(SYNC_ALARM, { periodInMinutes: 5 });
  updateBadge();
  sync();
}
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name !== SYNC_ALARM) return;
  updateBadge(); // also clears the badge after midnight
  sync();
});
