// Connect Counter: runs on linkedin.com.
//
// Watches Connect buttons for the moment they flip from
//   "Invite NAME to connect"  →  "Pending, click to withdraw invitation sent to NAME"
// which is what LinkedIn shows once an invite has really gone out, on every
// page (profile, search, My Network). This matters on the new profile page,
// whose network requests have scrambled names the background can't match.
// background.js dedupes these against the network check, so nothing counts twice.
// Also shows a small toast when a request is counted.

(() => {
  const INVITE_RE = /^Invite (.+?) to connect$/i;
  const PENDING_RE = /^Pending,? click to withdraw invitation sent to (.+?)\.?$/i;

  const canInvite = new Set(); // names we've seen with a Connect button
  const reported = new Set(); // names already reported as pending

  function scan() {
    for (const el of document.querySelectorAll("[aria-label]")) {
      const label = el.getAttribute("aria-label").replace(/\s+/g, " ").trim();
      let m = INVITE_RE.exec(label);
      if (m) {
        canInvite.add(m[1]);
        reported.delete(m[1]); // withdrawn and offered again: a new invite can count
        continue;
      }
      m = PENDING_RE.exec(label);
      if (m && canInvite.has(m[1]) && !reported.has(m[1])) {
        reported.add(m[1]);
        canInvite.delete(m[1]);
        chrome.runtime.sendMessage({ type: "cc-invite-pending", name: m[1] }).catch(() => {});
      }
    }
  }

  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      scan();
    }, 300);
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-label"] });
  scan();

  let toast;
  let hideTimer;
  function showToast(total) {
    if (!toast) {
      toast = document.createElement("div");
      Object.assign(toast.style, {
        position: "fixed",
        left: "20px",
        bottom: "20px",
        zIndex: "2147483647",
        background: "#2A2726",
        color: "#fff",
        font: "600 13px/1.3 -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        padding: "10px 14px",
        borderRadius: "10px",
        borderLeft: "4px solid #E86521",
        boxShadow: "0 6px 20px rgba(0,0,0,.25)",
        transition: "opacity .2s, transform .2s",
        opacity: "0",
        transform: "translateY(8px)",
        pointerEvents: "none",
      });
      document.documentElement.appendChild(toast);
    }
    toast.textContent = `+1 connection request · ${total} today`;
    requestAnimationFrame(() => {
      toast.style.opacity = "1";
      toast.style.transform = "translateY(0)";
    });
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
    }, 2500);
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "cc-counted") showToast(msg.total);
  });
})();
