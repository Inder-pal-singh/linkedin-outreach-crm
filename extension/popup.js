const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);

function dayKey(date, timeZone) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  }
}

function lastDays(today, n) {
  const out = [];
  const d = new Date(today + "T00:00:00Z");
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d);
    x.setUTCDate(d.getUTCDate() - i);
    out.push(x.toISOString().slice(0, 10));
  }
  return out;
}

function ago(ms) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

async function render() {
  const s = await chrome.storage.local.get(null);
  const tz = s.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const counts = s.counts || {};
  const today = dayKey(new Date(), tz);
  const n = counts[today] || 0;
  const target = s.dailyTarget;

  $("count").textContent = n;
  $("target").textContent = target ? `/ ${target}` : "";
  $("progress").style.width = target ? `${Math.min(100, (n / target) * 100)}%` : "0";
  $("who").textContent = s.userName || "";

  const days = lastDays(today, 7);
  const max = Math.max(1, target || 0, ...days.map((d) => counts[d] || 0));
  $("week").innerHTML = "";
  for (const d of days) {
    const v = counts[d] || 0;
    const el = document.createElement("div");
    el.className = "day" + (d === today ? " today" : "");
    const label = new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
    el.innerHTML = `<span class="n"></span><div class="col"></div><span class="d"></span>`;
    el.querySelector(".n").textContent = v;
    el.querySelector(".col").style.height = `${(v / max) * 52}px`;
    el.querySelector(".d").textContent = label;
    el.title = `${d}: ${v}`;
    $("week").appendChild(el);
  }

  const pending = (s.pending || []).reduce((a, p) => a + p.delta, 0);
  const status = $("status");
  status.className = "status";
  if (!s.crmUrl) {
    status.textContent = "Counting on this computer only. Add your CRM address below to log it for the team.";
    $("settings").open = true;
  } else if (s.lastSync && !s.lastSync.ok) {
    status.className = "status bad";
    status.textContent = s.lastSync.error + (pending ? ` · ${pending} waiting to sync` : "");
  } else if (s.lastSync?.ok) {
    status.className = "status ok";
    status.textContent = `Logged in CRM · synced ${ago(s.lastSync.at)}` + (pending ? ` · ${pending} waiting` : "");
  } else {
    status.textContent = "Not synced yet";
  }

  const log = s.debugLog || [];
  $("log").innerHTML = "";
  if (!log.length) $("log").innerHTML = "<li>Nothing yet. Send an invite on LinkedIn.</li>";
  for (const e of log) {
    const li = document.createElement("li");
    const tag = document.createElement("span");
    tag.className = e.matched ? "yes" : "no";
    tag.textContent = e.kind === "network" ? (e.matched ? `counted (${e.status})` : `not matched (${e.status})`) : e.kind;
    li.append(tag, ` ${new Date(e.at).toLocaleTimeString()} · ${e.path}`);
    $("log").appendChild(li);
  }

  if (document.activeElement !== $("crm")) $("crm").value = s.crmUrl || "";
  if (s.crmUrl) $("open").href = s.crmUrl;
  $("open").style.display = s.crmUrl ? "" : "none";
}

$("plus").onclick = async () => {
  await send({ type: "cc-adjust", delta: 1 });
  render();
};
$("minus").onclick = async () => {
  await send({ type: "cc-adjust", delta: -1 });
  render();
};
$("syncNow").onclick = async () => {
  $("status").textContent = "Syncing…";
  await send({ type: "cc-sync" });
  render();
};
$("save").onclick = async () => {
  let origin;
  try {
    const u = new URL($("crm").value.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    origin = u.origin;
  } catch {
    $("status").className = "status bad";
    $("status").textContent = "Enter the full CRM address, e.g. https://crm.example.com";
    return;
  }
  // Must run straight from the click so Chrome shows its permission prompt.
  const granted = await chrome.permissions.request({ origins: [origin + "/*"] });
  if (!granted) {
    $("status").className = "status bad";
    $("status").textContent = "The extension needs access to the CRM address to log your counts.";
    return;
  }
  $("status").textContent = "Connecting…";
  await send({ type: "cc-settings", crmUrl: origin });
  render();
};

chrome.storage.onChanged.addListener(render);
render();
send({ type: "cc-sync" });
